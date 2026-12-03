/**
 * História no jogo: põe os contatos no mundo, começa e acompanha as missões
 * (a lógica de passo, falha e objetivo fica em missions.ts, que é pura) e
 * mostra marcadores, legendas, faixas e o objetivo na tela.
 */
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { CreatePolyhedron } from "@babylonjs/core/Meshes/Builders/polyhedronBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import type { InteractionSystem } from "../interaction/Interaction";
import type { PeopleSystem, Person } from "../npc/People";
import { FLOOR_Y, type PlaceSpec, doorWorld, serviceWorld, toWorld, worldYaw } from "../world/places/places";
import type { KioskSpec } from "../world/orla/layout";
import type { ParkingSpot } from "../world/roads";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import { CAR_SPECS } from "../vehicles/specs";
import { storage } from "../platform/storage";
import { CHAPTER_1, CONTACTS, MISSIONS } from "./chapter1";
import {
  type ContactDef,
  type GroupDef,
  type Line,
  type MissionDef,
  MissionRun,
  type Point,
  type RunEvent,
  type StepDef,
  StoryProgress,
  type TargetRef,
  type WorldView,
  dist,
  lineDuration,
} from "./missions";

const SAVE_KEY = "historia";
/** Contato aparece quando o jogador chega a esta distância (as pessoas da cidade somem a 125 m). */
const CONTACT_IN = 105;
/** Contato que morreu só volta quando o jogador está longe (não aparece do nada na frente dele). */
const CONTACT_BACK = 40;
/** Membro da turma que se afastou isto do lugar da missão conta como expulso. */
const GROUP_GONE = 60;
const YELLOW = new Color3(1, 0.82, 0.18);
type BannerSpec = NonNullable<GameEvents["story:banner"]>;
/** Quanto tempo cada faixa fica na tela (segundos de jogo). */
const BANNER_SECONDS: Record<BannerSpec["kind"], number> = { inicio: 3.6, concluida: 3.6, falhou: 5.2, capitulo: 6.5 };

export interface StoryHost {
  scene: Scene;
  bus: EventBus<GameEvents>;
  interaction: InteractionSystem;
  places: readonly PlaceSpec[];
  kiosks: readonly KioskSpec[];
  parking: readonly ParkingSpot[];
  vehicles: VehicleSystem;
  /** Carro novo passa a ter o aviso "Entrar no…". */
  registerVehicle(v: Vehicle): void;
  /** Tira um carro da cidade (com o aviso de entrar). */
  removeVehicle(v: Vehicle): void;
  people(): PeopleSystem | null;
  wallet: { money: number };
  wanted(): number;
  down(): "hospital" | "preso" | null;
  /** Pés do jogador (a pé). Dirigindo, a posição é a do carro. */
  playerFeet(): Vector3;
  groundAt(x: number, z: number): number;
}

interface ContactRt {
  def: ContactDef;
  home: Vector3;
  yaw: number;
  person: Person | null;
  /** Corpo de quando morreu (enquanto ainda está no chão ela não volta). */
  corpse: Person | null;
  dead: boolean;
  idle: number;
  anchor: { x: number; y: number; z: number };
  diamond: Mesh;
}

interface MemberRt {
  person: Person;
  gone: boolean;
}

interface GroupRt {
  def: GroupDef;
  anchor: Point;
  members: MemberRt[];
}

interface QueuedLine extends Line {
  /** Fala de conversa (segura o passo); as outras passam junto com o jogo. */
  block: boolean;
}

export class Story {
  readonly progress: StoryProgress;
  private run: MissionRun | null = null;
  private readonly contacts = new Map<string, ContactRt>();
  private readonly groups = new Map<string, GroupRt>();
  /** Carros das missões (ficam na cidade; numa nova tentativa voltam para a vaga). */
  private readonly cars = new Map<string, Vehicle>();
  /** Gente de uma tentativa anterior que ainda está por perto. */
  private leftovers: Person[] = [];
  private queue: QueuedLine[] = [];
  private line: QueuedLine | null = null;
  private lineLeft = 0;
  private interacted = false;
  private readonly action = { x: 0, y: -999, z: 0 };
  private actionPrompt: string | null = null;
  private objectiveKey = "";
  private objectiveTimer = 0;
  private bannerQueue: Array<BannerSpec & { delay: number }> = [];
  /** Quanto falta (tempo de jogo) para a faixa da tela sumir. */
  private bannerLeft = 0;
  private hinted = false;
  private readonly beam: Mesh;
  private readonly ring: Mesh;
  private readonly beamMat: StandardMaterial;
  private clock = 0;

  constructor(private readonly host: StoryHost) {
    this.progress = StoryProgress.load(storage.load(SAVE_KEY), MISSIONS);
    const { scene } = host;
    const glow = (name: string, alpha: number): StandardMaterial => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = YELLOW;
      m.diffuseColor = Color3.Black();
      m.specularColor = Color3.Black();
      m.alpha = alpha;
      m.fogEnabled = false;
      m.backFaceCulling = false;
      return m;
    };
    this.beamMat = glow("historia-feixe", 0.3);
    const ringMat = glow("historia-anel", 0.85);
    const diamondMat = glow("historia-losango", 1);
    this.beam = CreateCylinder("historia-feixe", { height: 60, diameterTop: 0.7, diameterBottom: 1.1, tessellation: 12, cap: 0 }, scene);
    this.beam.material = this.beamMat;
    this.ring = CreateTorus("historia-anel", { diameter: 2.6, thickness: 0.14, tessellation: 40 }, scene);
    this.ring.material = ringMat;
    const diamond = CreatePolyhedron("historia-losango", { type: 1, size: 0.2 }, scene);
    diamond.scaling.y = 1.5;
    diamond.material = diamondMat;
    for (const m of [this.beam, this.ring, diamond]) {
      m.isPickable = false;
      // prepara o material já na carga (sem engasgo quando o marcador aparece pela primeira vez)
      m.material!.forceCompilation(m);
      m.setEnabled(false);
    }

    for (const def of CONTACTS) {
      const { home, yaw } = this.contactHome(def);
      const c: ContactRt = {
        def,
        home,
        yaw,
        person: null,
        corpse: null,
        dead: false,
        idle: 0,
        anchor: { x: home.x, y: -999, z: home.z },
        diamond: def === CONTACTS[0] ? diamond : diamond.clone(`historia-losango-${def.id}`),
      };
      this.contacts.set(def.id, c);
      const story = this;
      host.interaction.register({
        id: `historia-${def.id}`,
        position: c.anchor,
        radius: 2.4,
        // com missão para dar, a conversa ganha do balcão do quiosque ao lado
        get priority() {
          return story.missionOf(c) ? 1 : 0;
        },
        getPrompt: () => this.contactPrompt(c),
        interact: () => this.talkTo(c),
      });
    }
    // ação da missão (ex.: depositar no caixa do banco): ganha do balcão comum
    host.interaction.register({
      id: "historia-acao",
      position: this.action,
      radius: 2.2,
      priority: 2,
      getPrompt: () => (this.run && this.run.step.kind === "interagir" && !this.interacted ? this.actionPrompt : null),
      interact: () => {
        this.interacted = true;
        return "";
      },
    });
  }

  // ------------------------------------------------------------ consultas

  /** Missão em andamento (para a tela de pausa). */
  get active(): MissionDef | null {
    return this.run?.def ?? null;
  }

  /** Uma conversa está na tela (E/Usar passa a fala em vez de interagir). */
  get talking(): boolean {
    return (this.line?.block ?? false) || this.queue.some((l) => l.block);
  }

  private here(): Vector3 {
    return this.host.vehicles.driven?.position ?? this.host.playerFeet();
  }

  private placeOf(t: Extract<TargetRef, { kind: "lugar" }>): PlaceSpec | null {
    return this.host.places.find((p) => p.kind === t.place && p.name === t.name && (t.row === undefined || p.row === t.row)) ?? null;
  }

  private contactHome(def: ContactDef): { home: Vector3; yaw: number } {
    const t = def.at;
    let x = 0;
    let z = 0;
    let yaw = typeof def.yaw === "number" ? def.yaw : 0;
    if (t.kind === "lugar") {
      const p = this.placeOf(t);
      if (p) {
        // ao lado da porta, por fora (não fica no caminho de quem entra)
        [x, z] = toWorld(p, p.door.u + p.door.w / 2 + 0.9, -1.1);
        if (def.yaw === "rua") yaw = worldYaw(p, Math.PI);
      }
    } else {
      const pt = this.where(t);
      if (pt) ({ x, z } = pt);
    }
    return { home: new Vector3(x, this.host.groundAt(x, z), z), yaw };
  }

  /** Posição de um lugar do mundo (null se não existe agora). */
  where(t: TargetRef): Point | null {
    switch (t.kind) {
      case "ponto":
        return { x: t.x, z: t.z };
      case "quiosque": {
        const k = this.host.kiosks.find((q) => q.name === t.name);
        return k ? { x: k.x + t.dx, z: k.z + t.dz } : null;
      }
      case "contato": {
        const c = this.contacts.get(t.id);
        if (!c) return null;
        const p = c.person;
        return p && p.alive ? { x: p.feet.x, z: p.feet.z } : { x: c.home.x, z: c.home.z };
      }
      case "lugar": {
        const p = this.placeOf(t);
        if (!p) return null;
        if (t.spot === "porta") return doorWorld(p, 0.6);
        if (t.spot === "balcao") return serviceWorld(p) ?? doorWorld(p, -1.5);
        const [x, z] = toWorld(p, p.door.u, -4);
        return { x, z };
      }
      case "carro": {
        const v = this.cars.get(t.id);
        return v && this.host.vehicles.vehicles.includes(v) ? { x: v.position.x, z: v.position.z } : null;
      }
    }
  }

  /** Altura do chão num alvo (dentro de loja é o piso da loja). */
  private heightOf(t: TargetRef, p: Point): number {
    if (t.kind === "lugar" && t.spot === "balcao") return FLOOR_Y;
    if (t.kind === "carro") return this.cars.get(t.id)?.position.y ?? 0;
    if (t.kind === "contato") return this.contacts.get(t.id)?.person?.feet.y ?? this.host.groundAt(p.x, p.z);
    return this.host.groundAt(p.x, p.z);
  }

  private missionOf(c: ContactRt): MissionDef | null {
    if (this.run) return null;
    return this.progress.available(MISSIONS).find((m) => m.giver === c.def.id) ?? null;
  }

  private present(p: Person | null, people: PeopleSystem): p is Person {
    return !!p && people.people.includes(p);
  }

  // ------------------------------------------------------------ contatos

  private contactPrompt(c: ContactRt): string | null {
    if (!c.person || !c.person.alive || this.host.vehicles.driven || this.run) return null;
    const m = this.missionOf(c);
    if (!m) return `Conversar com ${c.def.name}`;
    if (this.host.wanted() > 0) return `${c.def.name}: despiste a polícia antes`;
    return `Falar com ${c.def.name} (missão: ${m.title})`;
  }

  private talkTo(c: ContactRt): string {
    const m = this.missionOf(c);
    if (!m) {
      const line = c.def.idle[c.idle++ % c.def.idle.length];
      if (line) this.say([line], false);
      return "";
    }
    if (this.host.wanted() > 0) return "Com a polícia atrás não dá para conversar: despiste primeiro";
    this.start(m);
    return "";
  }

  private updateContacts(dt: number, people: PeopleSystem): void {
    const here = this.here();
    const onFoot = !this.host.vehicles.driven;
    for (const c of this.contacts.values()) {
      const d = Math.hypot(here.x - c.home.x, here.z - c.home.z);
      if (c.person && !this.present(c.person, people)) c.person = null;
      if (c.person && !c.person.alive) {
        c.dead = true;
        c.corpse = c.person;
        c.person = null;
      }
      if (c.corpse && !this.present(c.corpse, people)) c.corpse = null;
      // quem morreu volta quando o corpo já sumiu e o jogador está longe (não aparece na frente dele)
      if (!c.person && d < CONTACT_IN && (!c.dead || (!c.corpse && d > CONTACT_BACK))) {
        const p = people.spawn("contato", c.home.clone(), c.yaw, "rua", c.def.look);
        p.startInside(c.yaw, null, false, Math.random);
        c.person = p;
        c.dead = false;
        if (!this.hinted && c.def.id === CONTACTS[0]!.id && this.progress.done.size === 0) {
          this.hinted = true;
          this.host.bus.emit("ui:toast", { message: `${c.def.name} tem serviço para você no quiosque: siga o losango amarelo no minimapa` });
        }
      }
      const p = c.person;
      if (p) {
        // vira para quem chega para conversar; fala gesticulando
        const near = onFoot && Math.hypot(here.x - p.feet.x, here.z - p.feet.z) < 6;
        p.faceTo(near ? Math.atan2(here.x - p.feet.x, here.z - p.feet.z) : c.yaw);
        p.setTalking(this.line?.who === c.def.name);
        c.anchor.x = p.feet.x;
        c.anchor.y = p.feet.y + 1;
        c.anchor.z = p.feet.z;
      } else {
        c.anchor.y = -999;
      }
      // losango acima de quem tem missão
      const show = !!p && !!this.missionOf(c);
      c.diamond.setEnabled(show);
      if (show) {
        c.diamond.position.set(p.feet.x, p.feet.y + 2.35 + Math.sin(this.clock * 2.4) * 0.08, p.feet.z);
        c.diamond.rotation.y += dt * 1.6;
      }
    }
  }

  // ------------------------------------------------------------ falas

  private say(lines: readonly Line[], block: boolean): void {
    for (const l of lines) this.queue.push({ ...l, block });
    if (!this.line) this.nextLine();
  }

  private nextLine(): void {
    this.line = this.queue.shift() ?? null;
    this.lineLeft = this.line ? lineDuration(this.line.text) : 0;
    this.host.bus.emit("story:line", this.line ? { who: this.line.who, text: this.line.text, skip: this.line.block } : null);
  }

  /** E/Usar durante uma conversa: passa para a próxima fala. Devolve se usou a tecla. */
  skipLine(): boolean {
    if (!this.line?.block) return false;
    this.nextLine();
    return true;
  }

  private updateLines(dt: number): void {
    if (!this.line) return;
    this.lineLeft -= dt;
    if (this.lineLeft <= 0) this.nextLine();
  }

  // ------------------------------------------------------------ missão

  /** Começa uma missão (fala com o contato, ou pelos testes). */
  start(def: MissionDef): void {
    if (this.run) return;
    this.run = new MissionRun(def, (t) => this.where(t), (id) => this.contacts.get(id)?.def.name ?? id);
    this.objectiveKey = "";
    this.banner({ kind: "inicio", title: def.title, detail: def.chapter });
    this.enterStep(this.run.step);
  }

  private enterStep(s: StepDef): void {
    const run = this.run!;
    if (s.say) this.say(s.say, false);
    for (const id of s.spawn ?? []) {
      if (run.def.groups?.[id]) this.spawnGroup(id, run.def.groups[id]);
      else if (run.def.vehicles?.[id]) this.spawnCar(id, run.def);
    }
    if (s.kind === "conversa") this.say(s.lines, true);
    if (s.kind === "expulsar") {
      // quem já fugiu (ex.: com um tiro durante a conversa) não volta para a briga
      this.groupLeft(s.group);
      for (const m of this.groups.get(s.group)?.members ?? []) if (!m.gone) m.person.provoke();
    }
    this.interacted = false;
    if (s.kind === "interagir") {
      const p = this.where(s.target);
      if (p) {
        this.action.x = p.x;
        this.action.y = this.heightOf(s.target, p) + 1;
        this.action.z = p.z;
      }
      this.actionPrompt = s.prompt;
    } else {
      this.action.y = -999;
      this.actionPrompt = null;
    }
  }

  private spawnGroup(id: string, def: GroupDef): void {
    const people = this.host.people();
    const anchor = this.where(def.at);
    if (!people || !anchor) return;
    // quem sobrou de uma tentativa anterior sai de cena (não aparecem dois Cação)
    for (const p of this.leftovers) people.despawn(p);
    this.leftovers = [];
    const here = this.here();
    const g: GroupRt = { def, anchor, members: [] };
    for (const m of def.members) {
      const x = anchor.x + m.from.x;
      const z = anchor.z + m.from.z;
      const tx = anchor.x + m.to.x;
      const tz = anchor.z + m.to.z;
      const p = people.spawn("pedestre", new Vector3(x, this.host.groundAt(x, z), z), Math.atan2(tx - x, tz - z), "rua", m.look);
      if (def.behavior === "fugir") p.scare(here);
      else p.walkTo(tx, tz, Math.atan2(anchor.x - tx, anchor.z - tz), 1.9);
      g.members.push({ person: p, gone: false });
    }
    this.groups.set(id, g);
  }

  /** Quantos da turma ainda não foram expulsos (morto, fugindo, sumido ou longe conta como expulso). */
  private groupLeft(id: string): number {
    const g = this.groups.get(id);
    const people = this.host.people();
    if (!g || !people) return 0;
    let left = 0;
    for (const m of g.members) {
      const p = m.person;
      if (!m.gone && (!this.present(p, people) || !p.alive || p.state === "fugir" || dist(p.feet, g.anchor) > GROUP_GONE)) m.gone = true;
      if (!m.gone) left++;
    }
    return left;
  }

  private spawnCar(id: string, def: MissionDef): void {
    const vd = def.vehicles![id]!;
    const old = this.cars.get(id);
    if (old && this.host.vehicles.vehicles.includes(old)) {
      if (this.host.vehicles.driven === old) return;
      this.host.removeVehicle(old);
    }
    const near = this.where(vd.near);
    if (!near) return;
    // vaga livre mais perto do ponto pedido
    const taken = (s: ParkingSpot) => this.host.vehicles.vehicles.some((v) => Math.hypot(v.position.x - s.x, v.position.z - s.z) < 3.5);
    let best: ParkingSpot | null = null;
    let bd = Infinity;
    for (const s of this.host.parking) {
      const d = Math.hypot(s.x - near.x, s.z - near.z);
      if (d < bd && !taken(s)) {
        bd = d;
        best = s;
      }
    }
    if (!best) return;
    const spec = Math.max(0, CAR_SPECS.findIndex((s) => s.id === vd.spec));
    const v = this.host.vehicles.spawn(spec, vd.color, new Vector3(best.x, 0, best.z), best.yaw);
    this.host.registerVehicle(v);
    this.cars.set(id, v);
  }

  private view(): WorldView {
    const car = this.host.vehicles.driven;
    let vehicle: string | null = null;
    if (car) {
      vehicle = "outro";
      for (const [id, v] of this.cars) if (v === car) vehicle = id;
    }
    const here = this.here();
    const dead: string[] = [];
    for (const c of this.contacts.values()) if (c.dead) dead.push(c.def.id);
    return {
      player: { x: here.x, z: here.z },
      vehicle,
      speed: car ? car.speed : 0,
      wanted: this.host.wanted(),
      down: this.host.down(),
      talking: this.talking,
      interacted: this.interacted,
      dead,
      left: (g) => this.groupLeft(g),
    };
  }

  private onEvent(e: RunEvent): void {
    const run = this.run!;
    if (e.type === "step") return this.enterStep(run.step);
    if (e.type === "done") return this.finish(true, "");
    this.finish(false, e.reason);
  }

  private finish(ok: boolean, reason: string): void {
    const run = this.run!;
    const def = run.def;
    this.run = null;
    this.action.y = -999;
    this.actionPrompt = null;
    const people = this.host.people();
    const here = this.here();
    for (const g of this.groups.values()) {
      for (const m of g.members) {
        if (!people || !this.present(m.person, people)) continue;
        if (m.person.alive && m.person.hostile) m.person.calmDown(here);
        this.leftovers.push(m.person);
      }
    }
    this.groups.clear();
    this.host.bus.emit("story:objective", null);
    this.objectiveKey = "";
    if (!ok) {
      // a conversa da missão para; o motivo aparece na faixa
      this.queue = this.queue.filter((l) => !l.block);
      if (this.line?.block) this.nextLine();
      const giver = this.contacts.get(def.giver)?.def.name ?? "o contato";
      this.banner({ kind: "falhou", title: "Missão falhou", detail: `${reason}. Fale com ${giver} para tentar de novo.` });
      return;
    }
    // carro da missão fica na cidade como um carro qualquer
    for (const id of Object.keys(def.vehicles ?? {})) this.cars.delete(id);
    const first = this.progress.complete(def.id);
    if (first) {
      this.host.wallet.money += def.reward;
      storage.save(SAVE_KEY, this.progress.toJSON());
    }
    this.banner({ kind: "concluida", title: "Missão concluída", detail: first ? `${def.title}: + R$ ${def.reward}` : def.title });
    if (first && def.chapter === CHAPTER_1 && this.progress.chapterDone(MISSIONS, CHAPTER_1)) {
      this.bannerQueue.push({ kind: "capitulo", title: `${CHAPTER_1} concluído`, detail: "A história continua no capítulo 2, que ainda está sendo escrito.", delay: 4.5 });
    }
  }

  /** Desistir (tela de pausa). */
  abort(): void {
    if (!this.run) return;
    this.run.abort();
    this.finish(false, "Você desistiu da missão");
  }

  private updateObjective(dt: number): void {
    const run = this.run;
    if (!run) return;
    const w = { vehicle: this.view().vehicle };
    let text = run.objective(w).text;
    const s = run.step;
    if (s.kind === "expulsar") {
      const total = run.groupSize(s.group);
      text = `${text}: ${total - this.groupLeft(s.group)} de ${total}`;
    }
    const timer = run.timeLeft;
    const key = `${run.def.id}|${text}|${timer === null ? "" : Math.ceil(timer)}`;
    this.objectiveTimer -= dt;
    if (key === this.objectiveKey && this.objectiveTimer > 0) return;
    this.objectiveKey = key;
    this.objectiveTimer = 0.25;
    this.host.bus.emit("story:objective", { title: run.def.title, text, timer });
  }

  // ------------------------------------------------------------ marcadores

  private target(): { t: TargetRef; p: Point } | null {
    const run = this.run;
    if (!run) return null;
    const t = run.objective({ vehicle: this.view().vehicle }).target;
    if (!t) return null;
    const p = this.where(t);
    return p ? { t, p } : null;
  }

  private updateMarkers(): void {
    const tg = this.target();
    const on = !!tg;
    this.beam.setEnabled(on);
    this.ring.setEnabled(on);
    if (!tg) return;
    const y = this.heightOf(tg.t, tg.p);
    const here = this.here();
    const d = Math.hypot(here.x - tg.p.x, here.z - tg.p.z);
    // de perto (ou com o alvo dentro de uma loja, que tem teto) fica só o anel; de longe o feixe guia o caminho
    const indoor = tg.t.kind === "lugar" && tg.t.spot === "balcao";
    this.beam.setEnabled(!indoor && d > 12);
    this.beam.position.set(tg.p.x, y + 30, tg.p.z);
    this.beamMat.alpha = Math.min(0.32, Math.max(0.08, (d - 12) / 60));
    const big = tg.t.kind === "carro";
    this.ring.position.set(tg.p.x, y + (big ? 0.1 : 0.12) + Math.sin(this.clock * 3) * 0.04, tg.p.z);
    this.ring.scaling.setAll(big ? 2 : 1);
  }

  /** Para o minimapa: alvo, contatos com missão e a turma que ainda não foi expulsa. */
  minimap(): { target: Point | null; contacts: Point[]; enemies: Point[] } {
    const contacts: Point[] = [];
    for (const c of this.contacts.values()) if (this.missionOf(c)) contacts.push({ x: c.home.x, z: c.home.z });
    const enemies: Point[] = [];
    const s = this.run?.step;
    if (s?.kind === "expulsar") {
      for (const m of this.groups.get(s.group)?.members ?? []) if (!m.gone) enemies.push({ x: m.person.feet.x, z: m.person.feet.z });
    }
    return { target: this.target()?.p ?? null, contacts, enemies };
  }

  /**
   * Mostra a faixa grande. Ela some depois de um tempo contado no relógio do
   * jogo (parado na pausa; num aparelho lento, que roda em câmera lenta, ela
   * fica o mesmo número de quadros na tela).
   */
  private banner(b: BannerSpec): void {
    this.host.bus.emit("story:banner", b);
    this.bannerLeft = BANNER_SECONDS[b.kind];
  }

  // ------------------------------------------------------------ quadro

  update(dt: number): void {
    const people = this.host.people();
    if (!people) return;
    this.clock += dt;
    this.updateContacts(dt, people);
    this.updateLines(dt);
    if (this.run) {
      const e = this.run.update(dt, this.view());
      if (e) this.onEvent(e);
    }
    this.updateObjective(dt);
    this.updateMarkers();
    for (const b of this.bannerQueue) b.delay -= dt;
    const ready = this.bannerQueue.filter((b) => b.delay <= 0);
    if (ready.length) {
      this.bannerQueue = this.bannerQueue.filter((b) => b.delay > 0);
      for (const { kind, title, detail } of ready) this.banner({ kind, title, detail });
    }
    if (this.bannerLeft > 0) {
      this.bannerLeft -= dt;
      if (this.bannerLeft <= 0) this.host.bus.emit("story:banner", null);
    }
    // quem sobrou de tentativas anteriores e já saiu de cena
    if (this.leftovers.length) this.leftovers = this.leftovers.filter((p) => this.present(p, people));
  }

  // ------------------------------------------------------------ testes

  debug() {
    const run = this.run;
    const people = this.host.people();
    return {
      active: run?.def.id ?? null,
      step: run ? run.index : -1,
      kind: run?.step.kind ?? null,
      objective: run ? run.objective({ vehicle: this.view().vehicle }).text : null,
      timeLeft: run?.timeLeft ?? null,
      done: [...this.progress.done],
      available: this.progress.available(MISSIONS).map((m) => m.id),
      line: this.line ? { who: this.line.who, text: this.line.text, block: this.line.block } : null,
      queued: this.queue.length,
      talking: this.talking,
      target: this.target()?.p ?? null,
      minimap: this.minimap(),
      markers: { beam: this.beam.isEnabled(), ring: this.ring.isEnabled(), diamonds: [...this.contacts.values()].filter((c) => c.diamond.isEnabled()).map((c) => c.def.id) },
      contacts: [...this.contacts.values()].map((c) => ({
        id: c.def.id,
        name: c.def.name,
        home: { x: c.home.x, y: c.home.y, z: c.home.z },
        person: c.person && people && this.present(c.person, people) ? { id: c.person.id, x: c.person.feet.x, y: c.person.feet.y, z: c.person.feet.z, alive: c.person.alive } : null,
        dead: c.dead,
      })),
      groups: [...this.groups.entries()].map(([id, g]) => ({
        id,
        left: this.groupLeft(id),
        members: g.members.map((m) => ({ id: m.person.id, alive: m.person.alive, state: m.person.state, hostile: m.person.hostile, gone: m.gone, x: m.person.feet.x, z: m.person.feet.z, health: m.person.health })),
      })),
      cars: [...this.cars.entries()].map(([id, v]) => ({ id, car: v.id, x: v.position.x, z: v.position.z, driven: this.host.vehicles.driven === v })),
    };
  }

  /** Testes: passa a conversa inteira. */
  skipTalk(): void {
    this.queue = this.queue.filter((l) => !l.block);
    if (this.line?.block) this.nextLine();
  }

  /** Testes: começa uma missão pelo id (se estiver disponível). */
  startById(id: string): boolean {
    const m = this.progress.available(MISSIONS).find((x) => x.id === id);
    if (!m || this.run) return false;
    this.start(m);
    return true;
  }

  /** Testes: marca missões como feitas (ou zera com []). */
  setDone(ids: string[]): void {
    this.progress.done.clear();
    for (const id of ids) this.progress.done.add(id);
    storage.save(SAVE_KEY, this.progress.toJSON());
  }
}
