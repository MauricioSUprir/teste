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
import { type Lot, lotNames } from "../world/regiao/bairros";
import type { Aircraft } from "../air/AircraftSystem";
import type { Boat } from "../sea/BoatSystem";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import { storage } from "../platform/storage";
import { CHAPTERS, CONTACTS, HIDEOUT, MISSIONS, PROLOGUE } from "./book";
import { type FlyShot, flyAt, prologueShots } from "./prologue";
import {
  type Beat,
  DialogueRun,
  type DialogueView,
  type Effect,
  PLAYER,
  type Shot,
  type V3,
  test,
  holdTime,
  mixShot,
  overShoulder,
  revealCount,
  revealTime,
  sideOf,
  twoShot,
  wideShot,
} from "./dialogue";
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
/** A turma da missão entra em cena com o jogador a esta distância (a cidade tira quem passa de 125 m). */
const GROUP_NEAR = 100;
/** Vida de quem está armado numa missão (como os das facções). */
const ARMED_HEALTH = 110;
/** Barco que sobrou de uma missão sai do jogo com o jogador a esta distância (m). */
const BOAT_GONE = 200;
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
  wallet: { money: number; health: number };
  wanted(): number;
  /** A polícia é chamada (passo de missão com alerta): sobe para pelo menos `n`. */
  raiseWanted(n: number): void;
  /** Lotes dos bairros novos (os lugares com nome, como a borracharia, são achados por ele). */
  lots: readonly Lot[];
  down(): "hospital" | "preso" | null;
  /** Pés do jogador (a pé). Dirigindo, a posição é a do carro. */
  playerFeet(): Vector3;
  /** Para onde o jogador (e a câmera do jogo) olha: ângulo a partir de +Z. */
  playerYaw(): number;
  groundAt(x: number, z: number): number;
  /** A linha de `a` até `b` passa sem bater em parede ou prédio? (para a câmera da conversa não ficar atrás de uma parede) */
  lineClear?(a: V3, b: V3): boolean;
  /** Barcos das missões (v0.27.0). */
  boats?: StoryBoats;
  /** Esconderijo do sítio (v0.27.0): dormir e salvar, e o baú (o mesmo armário das casas compradas). */
  hideout?: { sleep(): string; stash(anchor: { x: number; z: number }): string };
  /** Carros da história com motorista (v0.34.0). */
  drive?: StoryDrive;
  /** Hora do relógio do jogo (0 a 24). */
  hour?(): number;
  /** Aviões parados que as missões usam (v0.35.0). */
  planes?: StoryPlanes;
  /** Pinta um carro como viatura, com o giroflex (v0.35.0). */
  policeLivery?(v: Vehicle): void;
}

/** O que a história faz com os aviões (v0.35.0). */
export interface StoryPlanes {
  /**
   * O avião do modelo `spec`, inteiro e parado, mais perto de (x, z) até `r` m.
   * Se não há, o que tem a vaga ali perto volta para ela (largado longe ou
   * caído); null só se nem esse dá (um amigo do online levou).
   */
  find(spec: string, x: number, z: number, r: number): Aircraft | null;
  /** Avião pilotado pelo jogador. */
  driven(): Aircraft | null;
  /** Inteiro (não caiu nem foi levado por um amigo do online). */
  alive(a: Aircraft): boolean;
  /** Altura acima do chão ou do mar (m). */
  altitude(a: Aircraft): number;
}

/** O que a história faz com os carros que têm motorista (v0.34.0). */
export interface StoryDrive {
  /** O carro parado sai pelas ruas até `goal`, no ritmo do trânsito (vezes `speed`). False se não há rua perto. */
  start(v: Vehicle, goal: { x: number; z: number }, speed: number): boolean;
  /** "indo"; "chegou" (parou no destino ou freou a pedido); "parou" (largou o volante: batida, motorista tirado). */
  state(v: Vehicle): "indo" | "chegou" | "parou";
  /** Freia até parar ali mesmo. */
  halt(v: Vehicle): void;
  /** Tira o motorista da IA: vira um carro parado qualquer (dá para entrar). */
  park(v: Vehicle): void;
  /** Testes: põe o carro na rua perto do destino (o fim do caminho e a freada são de verdade). */
  warp?(v: Vehicle): boolean;
}

/** O que a história faz com os barcos (v0.27.0). */
export interface StoryBoats {
  /** Põe um barco na água (`spec`: arraia, siri ou garoupa); com `flee`, é da IA e foge pelos pontos. */
  add(spec: string, color: [number, number, number], x: number, z: number, yaw: number, flee: { points: Array<[number, number]>; throttle: number } | null): Boat | null;
  remove(b: Boat): void;
  /** Barco pilotado pelo jogador. */
  driven(): Boat | null;
  /** Para o barco que foge (alcançado): fica solto e dá para passar para ele. */
  halt(b: Boat): void;
  /** O barco que foge chegou ao fim do caminho. */
  escaped(b: Boat): boolean;
  /** Ainda está no jogo e não afundou. */
  alive(b: Boat): boolean;
}

interface ContactRt {
  def: ContactDef;
  home: Vector3;
  yaw: number;
  person: Person | null;
  /** Corpo de quando morreu (enquanto ainda está no chão ela não volta). */
  corpse: Person | null;
  dead: boolean;
  anchor: { x: number; y: number; z: number };
  diamond: Mesh;
}

type MemberLook = GroupDef["members"][number]["look"];

interface MemberRt {
  person: Person;
  gone: boolean;
  /** Onde fica esperando (turma "parado"). */
  tx: number;
  tz: number;
}

interface GroupRt {
  id: string;
  def: GroupDef;
  anchor: Point;
  members: MemberRt[];
  /**
   * A turma ainda não entrou em cena: a cidade tira de cena quem fica a mais de
   * 125 m do jogador, então ela só aparece quando ele chega perto do lugar.
   */
  waiting: boolean;
  /** Quantos saíram antes de aparecer (não chegam a entrar em cena). */
  skip: number;
  /** Armados que já abriram fogo por um passo (`fire`): entram em cena atirando (v0.35.0). */
  hot?: boolean;
}

/** Com quem o jogador conversa: um contato ou alguém de uma turma da missão. */
interface Partner {
  id: string;
  name: string;
  readonly person: Person | null;
}

/** Conversa em andamento (fala, narração ou escolha na tela). */
interface TalkRt {
  run: DialogueRun;
  /** Com quem é a conversa (o contato perto do jogador, ou quem o passo pede), se houver. */
  partner: Partner | null;
  /** Cena de cinema: câmera da conversa, faixas e jogador parado. */
  cinema: boolean;
  /** Lado da câmera na linha jogador → contato (fica o mesmo a conversa toda). */
  side: 1 | -1;
  /** Tempo na fala atual e na conversa toda (s). */
  t: number;
  total: number;
  /** Fala atual: tempo até aparecer inteira e quanto fica na tela depois. */
  full: number;
  hold: number;
  shown: number;
  /** Opção destacada numa escolha (setas / direcional). */
  selected: number;
  /** Abertura da história: planos do sobrevoo, trecho atual e tempo nele (só para a câmera). */
  prologue: Record<string, FlyShot> | null;
  piece: number;
  camT: number;
}

/** Até onde o contato pode estar para a conversa virar cena (m). */
const SCENE_RANGE = 12;
/** Transição para a câmera da conversa e entre enquadramentos (s). */
const SCENE_IN = 0.7;
const SHOT_BLEND = 0.35;
const ease = (k: number): number => k * k * (3 - 2 * k);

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
  /** Aviões da missão (v0.35.0): os parados que ela usa. */
  private readonly planes = new Map<string, Aircraft>();
  /** Barcos das missões (v0.27.0) e os que sobraram de missões passadas (saem quando o jogador está longe). */
  private readonly boats = new Map<string, Boat>();
  private leftoverBoats: Boat[] = [];
  /** Carros com motorista a caminho do destino, os que chegaram, os que pararam antes e os que estão freando. */
  private readonly driving = new Map<string, Vehicle>();
  private readonly arrivedCars = new Set<string>();
  private readonly stoppedCars = new Set<string>();
  private braking: Vehicle[] = [];
  /** Nomes dos lotes (letreiro, portão do depósito, sítio). */
  private readonly lotName: Map<Lot, string>;
  /** Gente de uma tentativa anterior que ainda está por perto. */
  private leftovers: Person[] = [];
  /** Contatos que estão em cena como membro de uma turma da missão (somem do lugar de sempre). */
  private readonly replaced = new Set<string>();
  /** Loja assaltada durante o passo atual. */
  private robbedName: string | null = null;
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
  private talk: TalkRt | null = null;
  /** Câmera da cena: quanto dela está valendo (0 = câmera do jogo) e o enquadramento. */
  private sceneK = 0;
  private shotFrom: Shot | null = null;
  private shotKey = "";
  private shotK = 1;
  private lastShot: Shot | null = null;

  constructor(private readonly host: StoryHost) {
    this.progress = StoryProgress.load(storage.load(SAVE_KEY), MISSIONS);
    this.lotName = lotNames(host.lots);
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
    host.bus.on("commerce:robbed", ({ name }) => {
      if (this.run) this.robbedName = name;
    });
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
    this.registerHideout();
  }

  /**
   * Esconderijo (v0.27.0): depois da missão que entrega a chave, a rede da
   * varanda (dormir e salvar) e o baú (o armário das casas compradas).
   */
  private registerHideout(): void {
    const host = this.host;
    const hd = host.hideout;
    if (!hd) return;
    const owned = () => this.progress.done.has(HIDEOUT.mission);
    for (const spot of [HIDEOUT.rede, HIDEOUT.bau]) {
      const p = this.where(spot.at);
      if (!p) continue;
      const pos = { x: p.x, y: host.groundAt(p.x, p.z) + 1.4, z: p.z };
      const bau = spot === HIDEOUT.bau;
      host.interaction.register({
        id: `historia-esconderijo-${bau ? "bau" : "rede"}`,
        position: pos,
        radius: 1.6,
        getPrompt: () => (owned() && !host.vehicles.driven ? spot.prompt : null),
        interact: () => (bau ? hd.stash(p) : hd.sleep()),
      });
    }
  }

  /** Esconderijo do sítio, para o mapa (null antes de ganhar a chave). */
  hideoutAt(): Point | null {
    return this.progress.done.has(HIDEOUT.mission) ? this.where(HIDEOUT.rede.at) : null;
  }

  // ------------------------------------------------------------ consultas

  /** Missão em andamento (para a tela de pausa). */
  get active(): MissionDef | null {
    return this.run?.def ?? null;
  }

  /** Uma conversa está na tela (E/Usar passa a fala em vez de interagir). */
  get talking(): boolean {
    return !!this.talk || (this.line?.block ?? false) || this.queue.some((l) => l.block);
  }

  /** Cena de conversa: o jogador fica parado e a câmera é a da conversa. */
  get inScene(): boolean {
    return !!this.talk?.cinema;
  }

  /** Numa cena, para onde o jogador olha (para quem conversa com ele). */
  faceYaw(): number | null {
    const t = this.talk;
    const n = t?.cinema ? t.partner?.person : null;
    if (!n) return null;
    const p = this.here();
    return Math.atan2(n.feet.x - p.x, n.feet.z - p.z);
  }

  private here(): Vector3 {
    return this.host.vehicles.driven?.position ?? this.host.playerFeet();
  }

  /** Lote com nome (borracharia, posto, o portão de um depósito, um sítio…). */
  private lotOf(name: string): Lot | null {
    for (const [l, n] of this.lotName) if (n === name) return l;
    return null;
  }

  /** Ponto de um lote: `dx` ao longo da fachada, `dz` para fora dela (a partir do meio da frente). */
  private lotPoint(l: Lot, dx: number, dz: number): Point {
    const c = Math.cos(l.yaw);
    const sn = Math.sin(l.yaw);
    const lz = l.d / 2 + dz;
    return { x: l.x + c * dx + sn * lz, z: l.z - sn * dx + c * lz };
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
      // num lote, "rua" é de frente para a rua (de costas para o fundo do galpão)
      if (t.kind === "lote" && def.yaw === "rua") yaw = this.lotOf(t.name)?.yaw ?? 0;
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
        const a = this.planes.get(t.id);
        if (a) return this.host.planes?.alive(a) ? { x: a.position.x, z: a.position.z } : null;
        const b = this.boats.get(t.id);
        if (b) {
          // barco afundado ou que fugiu não serve mais para a missão
          const bs = this.host.boats;
          return bs && bs.alive(b) && !bs.escaped(b) ? { x: b.position.x, z: b.position.z } : null;
        }
        const v = this.cars.get(t.id);
        // carro destruído não serve mais para a missão
        return v && this.host.vehicles.vehicles.includes(v) && !v.cond.wrecked ? { x: v.position.x, z: v.position.z } : null;
      }
      case "lote": {
        const l = this.lotOf(t.name);
        return l ? this.lotPoint(l, t.dx, t.dz) : null;
      }
    }
  }

  /** Altura do chão num alvo (dentro de loja é o piso da loja). */
  private heightOf(t: TargetRef, p: Point): number {
    if (t.kind === "lugar" && t.spot === "balcao") return FLOOR_Y;
    if (t.kind === "carro") return this.planes.get(t.id)?.position.y ?? this.boats.get(t.id)?.position.y ?? this.cars.get(t.id)?.position.y ?? 0;
    if (t.kind === "contato") return this.contacts.get(t.id)?.person?.feet.y ?? this.host.groundAt(p.x, p.z);
    return this.host.groundAt(p.x, p.z);
  }

  private missionOf(c: ContactRt): MissionDef | null {
    if (this.run || this.gone(c)) return null;
    return this.progress.available(MISSIONS).find((m) => m.giver === c.def.id) ?? null;
  }

  /** O contato foi embora de vez (v0.35.0: o fim da história). */
  private gone(c: ContactRt): boolean {
    return c.def.gone !== undefined && test(c.def.gone, { flags: this.progress.flags, money: () => this.host.wallet.money });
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
      if (!this.talk) this.startTalk(c.def.talk, this.partnerOf(c));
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
      // em cena como membro da turma da missão: sai do lugar de sempre quando o jogador já não vê
      if (this.replaced.has(c.def.id) || this.gone(c)) {
        if (c.person && d > CONTACT_BACK) {
          people.despawn(c.person);
          c.person = null;
        }
        if (!c.person) {
          c.anchor.y = -999;
          c.diamond.setEnabled(false);
          continue;
        }
      }
      // quem morreu volta quando o corpo já sumiu e o jogador está longe (não aparece na frente dele)
      if (!c.person && d < CONTACT_IN && (!c.dead || (!c.corpse && d > CONTACT_BACK))) {
        const p = people.spawn("contato", c.home.clone(), c.yaw, "rua", c.def.look);
        p.startInside(c.yaw, null, false, Math.random);
        c.person = p;
        c.dead = false;
      }
      const p = c.person;
      // primeira vez: avisa quem tem serviço (depois da abertura, não no meio de uma cena)
      if (p && !this.hinted && !this.talk && c.def.id === CONTACTS[0]!.id && this.progress.done.size === 0) {
        this.hinted = true;
        this.host.bus.emit("ui:toast", { message: `${c.def.name} tem serviço para você no quiosque: siga o losango amarelo no minimapa` });
      }
      if (p) {
        // vira para quem chega para conversar; fala gesticulando
        const near = onFoot && Math.hypot(here.x - p.feet.x, here.z - p.feet.z) < 6;
        p.faceTo(near ? Math.atan2(here.x - p.feet.x, here.z - p.feet.z) : c.yaw);
        p.setTalking(this.speaking() === c.def.name);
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

  /** Quem espera numa missão (turma "parado") vira para o jogador que chega e fala gesticulando. */
  private updateGroups(people: PeopleSystem): void {
    const here = this.here();
    const speaking = this.speaking();
    for (const g of this.groups.values()) {
      this.fillGroup(g, people);
      const armed = g.def.behavior === "armado";
      if (g.def.behavior !== "parado" && !armed) continue;
      g.members.forEach((m, i) => {
        let p = m.person;
        if (m.gone) return;
        if (!people.people.includes(p)) {
          // a cidade tirou de cena (o jogador foi longe): volta para o lugar quando ele chegar perto
          if (!p.alive || Math.hypot(here.x - m.tx, here.z - m.tz) > GROUP_NEAR) return;
          const look = g.def.members[i]?.look;
          const yaw = Math.atan2(g.anchor.x - m.tx, g.anchor.z - m.tz);
          p = armed ? this.spawnArmed(people, m.tx, m.tz, m.tx, m.tz, yaw, look, p.health) : people.spawn("pedestre", new Vector3(m.tx, this.host.groundAt(m.tx, m.tz), m.tz), yaw, "rua", look);
          if (!armed) {
            p.walkTo(m.tx, m.tz, yaw, 1.9);
            p.steady = true;
          }
          m.person = p;
        }
        if (armed) return;
        if (!p.alive || p.hostile || p.state === "fugir") return;
        if (Math.hypot(p.feet.x - m.tx, p.feet.z - m.tz) > 0.6) return;
        const near = Math.hypot(here.x - p.feet.x, here.z - p.feet.z) < 7;
        if (near) p.walkTo(m.tx, m.tz, Math.atan2(here.x - p.feet.x, here.z - p.feet.z), 1.9);
        p.setTalking(speaking === g.def.members[i]?.name);
      });
      // armados: mexeu com um (tiro, soco, morte), a turma toda abre fogo
      if (armed && !g.waiting && g.members.some((m) => m.person.faction?.aggro || !m.person.alive || m.person.health < ARMED_HEALTH)) this.armGroup(g, true);
    }
  }

  /** Quem está armado numa missão: de guarda no posto (`tx`, `tz`), como os das facções. */
  private spawnArmed(people: PeopleSystem, x: number, z: number, tx: number, tz: number, yaw: number, look: MemberLook, health = ARMED_HEALTH): Person {
    const p = people.spawn("faccao", new Vector3(x, this.host.groundAt(x, z), z), yaw, "rua", look);
    p.health = Math.min(ARMED_HEALTH, Math.max(1, health));
    p.faction = { x: tx, z: tz, yaw, armed: true, aggro: false, leash: 22, damage: 9 };
    return p;
  }

  /** Armados de uma turma abrem fogo (ou baixam a arma). */
  private armGroup(g: GroupRt, on: boolean): void {
    for (const m of g.members) if (m.person.faction && m.person.alive) m.person.faction.aggro = on;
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

  /**
   * E/Usar durante uma conversa: mostra a fala inteira, depois passa para a
   * próxima; numa escolha, confirma a opção destacada. Devolve se usou a tecla.
   */
  skipLine(): boolean {
    const t = this.talk;
    if (t) {
      const v = t.run.view;
      if (v.kind === "escolha") this.choose(t.selected);
      else if (t.t < t.full) t.t = t.full;
      else this.advance();
      return true;
    }
    if (!this.line?.block) return false;
    this.nextLine();
    return true;
  }

  // ------------------------------------------------------------ conversa

  /** Quem está falando agora (nome), na conversa ou numa fala solta. */
  private speaking(): string | null {
    const v = this.talk?.run.view;
    if (v?.kind === "fala") return v.who;
    return this.line?.who ?? null;
  }

  /** Contato como parceiro de conversa. */
  private partnerOf(c: ContactRt): Partner {
    return {
      id: c.def.id,
      name: c.def.name,
      get person() {
        return c.person;
      },
    };
  }

  /**
   * Com quem é a conversa de um passo: quem o passo pede pelo nome (contato
   * ou membro de turma em cena) ou o contato mais perto.
   */
  private partnerFor(name: string | undefined): Partner | null {
    if (name) {
      for (const c of this.contacts.values()) if (c.def.name === name && c.person?.alive) return this.partnerOf(c);
      const p = this.personNamed(name);
      if (p) return { id: name, name, person: p };
    }
    const c = this.nearestContact();
    return c ? this.partnerOf(c) : null;
  }

  /** Contato vivo mais perto do jogador, até a distância da cena. */
  private nearestContact(): ContactRt | null {
    const here = this.here();
    let best: ContactRt | null = null;
    let bd = SCENE_RANGE;
    for (const c of this.contacts.values()) {
      const p = c.person;
      if (!p || !p.alive) continue;
      const d = Math.hypot(p.feet.x - here.x, p.feet.z - here.z);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  private startTalk(beats: readonly Beat[], partner: Partner | null): void {
    const host = this.host;
    const run = new DialogueRun(beats, {
      flags: this.progress.flags,
      money: () => host.wallet.money,
      apply: (e) => this.applyEffect(e),
    });
    // cena de cinema com alguém perto e o jogador parado (a pé, ou com o carro quase parado)
    const car = host.vehicles.driven;
    const cinema = !!partner?.person && (!car || Math.abs(car.speed) < 4);
    const here = this.here();
    const n = partner?.person?.feet ?? here;
    const cam = host.scene.activeCamera?.position ?? here;
    let side = sideOf(here, n, cam);
    // o lado da câmera vem de onde a câmera do jogo está; se desse lado uma parede
    // fica na frente (ex.: o Vando dentro da borracharia), a cena vai para o outro lado
    if (cinema && host.lineClear && !host.vehicles.driven) {
      const p: V3 = { x: here.x, y: here.y, z: here.z };
      const q: V3 = { x: n.x, y: n.y, z: n.z };
      const clear = (k: 1 | -1) => [wideShot(p, q, k, 0), overShoulder(q, p, p, q, k), overShoulder(p, q, p, q, k)].every((sh) => host.lineClear!(sh.target, sh.pos));
      if (!clear(side) && clear(side === 1 ? -1 : 1)) side = side === 1 ? -1 : 1;
    }
    this.talk = { run, partner, cinema, side, t: 0, total: 0, full: 0, hold: 0, shown: 0, selected: 0, prologue: null, piece: -1, camT: 0 };
    // fala solta que estava na tela dá lugar à conversa
    this.queue = this.queue.filter((l) => !l.block);
    if (this.line) {
      this.line = null;
      this.host.bus.emit("story:line", null);
    }
    if (cinema) {
      this.shotKey = "";
      host.bus.emit("story:cinema", true);
    }
    this.onView(run.view);
  }

  private applyEffect(e: Effect): void {
    const w = this.host.wallet;
    if (e.money) w.money = Math.max(0, w.money + e.money);
    if (e.health) w.health = Math.min(100, Math.max(1, w.health + e.health));
    if (e.leave) this.groupLeave(e.leave.group, e.leave.count);
    if (e.alert) this.host.raiseWanted(e.alert);
  }

  /** Membros de uma turma vão embora andando, sem brigar (os últimos da lista primeiro). */
  private groupLeave(id: string, count: number): void {
    const g = this.groups.get(id);
    const people = this.host.people();
    if (!g || !people) return;
    if (g.waiting) {
      g.skip = Math.min(g.def.members.length, g.skip + count);
      return;
    }
    const here = this.here();
    let left = count;
    for (let i = g.members.length - 1; i >= 0 && left > 0; i--) {
      const m = g.members[i]!;
      const p = m.person;
      if (m.gone || !p.alive) continue;
      m.gone = true;
      left--;
      if (!this.present(p, people)) continue;
      // para longe do jogador, pela calçada
      const dx = p.feet.x - here.x;
      const dz = p.feet.z - here.z;
      const d = Math.hypot(dx, dz) || 1;
      const tx = p.feet.x + (dx / d) * 70;
      const tz = p.feet.z + (dz / d) * 70;
      p.walkTo(tx, tz, Math.atan2(dx, dz), 1.7);
    }
  }

  /** Mostra o que a conversa tem agora (e termina quando acaba). */
  private onView(v: DialogueView): void {
    const t = this.talk!;
    t.t = 0;
    t.camT = 0;
    t.shown = -1;
    const bus = this.host.bus;
    if (v.kind === "fim") return this.endTalk();
    if (v.kind === "escolha") {
      t.selected = 0;
      bus.emit("story:talk", { kind: "escolha", options: v.options, selected: 0 });
      return;
    }
    const text = v.text;
    const narr = v.kind === "narracao";
    t.full = revealTime(text);
    t.hold = holdTime(text, narr);
    if (narr) {
      if (t.prologue) t.piece++;
      bus.emit("story:talk", { kind: "narracao", text, abertura: !!t.prologue });
    }
    else {
      bus.emit("story:talk", { kind: "fala", who: v.who, text, voce: v.who === PLAYER });
      if (v.g) this.personNamed(v.who)?.gesture(v.g);
    }
    this.reveal(0);
  }

  private reveal(n: number): void {
    const t = this.talk!;
    if (n === t.shown) return;
    t.shown = n;
    this.host.bus.emit("story:reveal", n);
  }

  private advance(): void {
    const t = this.talk;
    if (t) this.onView(t.run.next());
  }

  /** Escolhe a opção `k` da escolha na tela (toque, clique, número ou E). */
  choose(k: number): boolean {
    const t = this.talk;
    if (!t || t.run.view.kind !== "escolha" || k < 0 || k >= t.run.view.options.length) return false;
    this.onView(t.run.choose(k));
    return true;
  }

  /** Setas / direcional e números numa escolha. */
  menuInput(menu: { digits: number[]; nav: number }): void {
    const t = this.talk;
    if (!t) return;
    const v = t.run.view;
    if (v.kind !== "escolha") return;
    for (const d of menu.digits) if (this.choose(d - 1)) return;
    if (menu.nav) {
      const n = v.options.length;
      t.selected = (t.selected + menu.nav + n) % n;
      this.host.bus.emit("story:talk", { kind: "escolha", options: v.options, selected: t.selected });
    }
  }

  private endTalk(): void {
    const t = this.talk;
    this.talk = null;
    this.host.bus.emit("story:talk", null);
    if (t?.cinema) this.host.bus.emit("story:cinema", false);
    if (t?.prologue) this.progress.prologue = true;
    if (t && (t.run.choices > 0 || t.prologue)) storage.save(SAVE_KEY, this.progress.toJSON());
  }

  private updateTalk(dt: number): void {
    const t = this.talk;
    if (!t) return;
    t.total += dt;
    t.camT += dt;
    // conversa de cena some se o contato morrer ou o jogador for parar longe
    const v = t.run.view;
    if (v.kind === "fala" || v.kind === "narracao") {
      t.t += dt;
      this.reveal(revealCount(v.text, t.t));
      if (t.t >= t.full + t.hold) this.advance();
    }
  }

  /** Pessoa com este nome (contato ou membro de turma) que está em cena. */
  private personNamed(name: string): Person | null {
    const people = this.host.people();
    if (!people) return null;
    for (const c of this.contacts.values()) if (c.def.name === name && c.person && c.person.alive) return c.person;
    for (const g of this.groups.values())
      for (let i = 0; i < g.members.length; i++) {
        const m = g.members[i]!;
        if (g.def.members[i]?.name === name && !m.gone && m.person.alive && this.present(m.person, people)) return m.person;
      }
    return null;
  }

  /** Enquadramento da conversa agora (null fora de cena). */
  private sceneShot(): { key: string; shot: Shot } | null {
    const t = this.talk;
    if (t?.prologue) {
      const piece = PROLOGUE[Math.max(0, Math.min(PROLOGUE.length - 1, t.piece))]!;
      const fly = t.prologue[piece.shot]!;
      return { key: `abertura:${t.piece}`, shot: flyAt(fly, t.camT / Math.max(1, t.full + t.hold)) };
    }
    const n = t?.cinema ? t.partner?.person : null;
    if (!t || !n) return null;
    const here = this.here();
    const p: V3 = { x: here.x, y: here.y, z: here.z };
    const q: V3 = { x: n.feet.x, y: n.feet.y, z: n.feet.z };
    // no carro, a câmera fica de lado (por cima do ombro cairia dentro do carro)
    if (this.host.vehicles.driven) return { key: "dois", shot: twoShot(p, q, t.side) };
    const v = t.run.view;
    if (v.kind === "narracao") return { key: "aberto", shot: wideShot(p, q, t.side, t.total) };
    if (v.kind === "fala") {
      if (v.who === PLAYER) return { key: "voce", shot: overShoulder(p, q, p, q, t.side) };
      const s = this.personNamed(v.who);
      if (!s) return { key: "dois", shot: twoShot(p, q, t.side) };
      const sp: V3 = { x: s.feet.x, y: s.feet.y, z: s.feet.z };
      return { key: `fala:${v.who}`, shot: overShoulder(sp, p, p, q, t.side) };
    }
    if (v.kind === "escolha") return { key: `fala:${t.partner!.name}`, shot: overShoulder(q, p, p, q, t.side) };
    return null;
  }

  /**
   * Câmera da cena por cima da câmera do jogo (`game` é a pose que o jogo
   * calculou neste quadro). Devolve null quando a cena não manda na câmera.
   */
  camera(dt: number, game: Shot): Shot | null {
    const cur = this.sceneShot();
    if (cur) {
      if (cur.key !== this.shotKey) {
        // primeiro enquadramento: entra direto (a mistura com a câmera do jogo faz a transição);
        // na abertura, cada plano entra com corte seco
        this.shotFrom = this.shotKey && this.lastShot && !this.talk?.prologue ? this.lastShot : cur.shot;
        this.shotKey = cur.key;
        this.shotK = this.shotFrom === cur.shot ? 1 : 0;
      }
      this.shotK = Math.min(1, this.shotK + dt / SHOT_BLEND);
      this.lastShot = mixShot(this.shotFrom ?? cur.shot, cur.shot, ease(this.shotK));
      this.sceneK = Math.min(1, this.sceneK + dt / SCENE_IN);
    } else {
      this.sceneK = Math.max(0, this.sceneK - dt / SCENE_IN);
      this.shotKey = "";
    }
    if (this.sceneK <= 0 || !this.lastShot) return null;
    return mixShot(game, this.lastShot, ease(this.sceneK));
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
    const host = this.host;
    this.run = new MissionRun(
      def,
      (t) => this.where(t),
      (id) => this.contacts.get(id)?.def.name ?? id,
      (c) => test(c, { flags: this.progress.flags, money: () => host.wallet.money }),
    );
    this.objectiveKey = "";
    for (const id of def.away ?? []) this.replaced.add(id);
    this.banner({ kind: "inicio", title: def.title, detail: def.chapter });
    this.enterStep(this.run.step);
  }

  private enterStep(s: StepDef): void {
    const run = this.run!;
    this.robbedName = null;
    if (s.alert) this.host.raiseWanted(s.alert);
    if (s.say) this.say(s.say, false);
    for (const id of s.leave ?? []) this.groupLeave(id, 99);
    for (const id of s.halt ?? []) {
      const b = this.boats.get(id);
      if (b) this.host.boats?.halt(b);
      this.haltCar(id);
    }
    for (const id of s.spawn ?? []) {
      if (run.def.groups?.[id]) this.spawnGroup(id, run.def.groups[id]);
      else if (run.def.vehicles?.[id]) this.spawnCar(id, run.def);
    }
    for (const id of s.go ?? []) this.goCar(id, run.def);
    for (const id of s.fire ?? []) {
      const g = this.groups.get(id);
      if (g?.def.behavior !== "armado") continue;
      g.hot = true;
      this.armGroup(g, true);
    }
    if (s.kind === "conversa") this.startTalk(s.beats, this.partnerFor(s.with));
    if (s.kind === "expulsar") {
      // quem já fugiu (ex.: com um tiro durante a conversa) não volta para a briga
      this.groupLeft(s.group);
      const g = this.groups.get(s.group);
      if (g?.def.behavior === "armado") this.armGroup(g, true);
      else for (const m of g?.members ?? []) if (!m.gone) m.person.provoke();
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
    const g: GroupRt = { id, def, anchor, members: [], waiting: true, skip: 0 };
    this.groups.set(id, g);
    if (def.replaces) this.replaced.add(def.replaces);
    this.fillGroup(g, people);
  }

  /** Põe a turma em cena quando o jogador chega perto do lugar dela. */
  private fillGroup(g: GroupRt, people: PeopleSystem): void {
    if (!g.waiting) return;
    const here = this.here();
    const { def } = g;
    // quem desce do carro espera ele parar (não sai no meio da freada, na frente das rodas)
    let rot = 0;
    if (def.fromCar && def.at.kind === "carro") {
      const v = this.cars.get(def.at.id);
      if (v) {
        if (this.braking.includes(v) || Math.abs(v.speed) > 1) return;
        const at = this.where(def.at);
        if (at) g.anchor = at;
        rot = v.yaw;
      }
    }
    const { anchor } = g;
    if (Math.hypot(here.x - anchor.x, here.z - anchor.z) > GROUP_NEAR) return;
    g.waiting = false;
    const n = Math.max(0, def.members.length - g.skip);
    // no sentido do carro: x para a direita, z para a frente
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    const off = (o: { x: number; z: number }) => (def.fromCar ? { x: o.x * c + o.z * sn, z: -o.x * sn + o.z * c } : o);
    for (const m of def.members.slice(0, n)) {
      const f = off(m.from);
      const t = off(m.to);
      const x = anchor.x + f.x;
      const z = anchor.z + f.z;
      const tx = anchor.x + t.x;
      const tz = anchor.z + t.z;
      if (def.behavior === "armado") {
        // de guarda, virado para o lugar da turma (por onde o jogador chega)
        const p = this.spawnArmed(people, x, z, tx, tz, Math.atan2(anchor.x - tx, anchor.z - tz), m.look);
        g.members.push({ person: p, gone: false, tx, tz });
        continue;
      }
      const p = people.spawn("pedestre", new Vector3(x, this.host.groundAt(x, z), z), Math.atan2(tx - x, tz - z), "rua", m.look);
      if (def.behavior === "fugir") p.scare(here);
      else p.walkTo(tx, tz, Math.atan2(anchor.x - tx, anchor.z - tz), 1.9);
      // quem espera o jogador não sai correndo com o tiroteio em volta (o Vando
      // continua sentado enquanto os seguranças dele caem)
      if (def.behavior === "parado") p.steady = true;
      g.members.push({ person: p, gone: false, tx, tz });
    }
    // chegou no meio da briga: a turma já entra brigando
    const s = this.run?.step;
    if (g.hot && def.behavior === "armado") this.armGroup(g, true);
    if (s?.kind === "expulsar" && s.group === g.id) {
      if (def.behavior === "armado") this.armGroup(g, true);
      else for (const m of g.members) m.person.provoke();
    }
  }

  /** Quantos da turma ainda não foram expulsos (morto, fugindo, sumido ou longe conta como expulso). */
  private groupLeft(id: string): number {
    const g = this.groups.get(id);
    const people = this.host.people();
    if (!g || !people) return 0;
    if (g.waiting) return Math.max(0, g.def.members.length - g.skip);
    let left = 0;
    for (const m of g.members) {
      // quem espera parado e saiu de cena por distância volta quando o jogador chega (ver updateGroups)
      if ((g.def.behavior === "parado" || g.def.behavior === "armado") && !m.gone && !people.people.includes(m.person) && m.person.alive) {
        left++;
        continue;
      }
      const p = m.person;
      if (!m.gone && (!this.present(p, people) || !p.alive || p.state === "fugir" || dist(p.feet, g.anchor) > GROUP_GONE)) m.gone = true;
      if (!m.gone) left++;
    }
    return left;
  }

  private spawnCar(id: string, def: MissionDef): void {
    const vd = def.vehicles![id]!;
    if (vd.boat) return this.spawnBoat(id, def);
    if (vd.plane) return this.usePlane(id, def);
    const old = this.cars.get(id);
    if (old && this.host.vehicles.vehicles.includes(old)) {
      if (this.host.vehicles.driven === old) return;
      this.host.removeVehicle(old);
    }
    const near = this.where(vd.near);
    if (!near) return;
    if (vd.exact) {
      // lugar sem vaga de rua (ex.: dentro da borracharia): fica no ponto, virado para onde os dados pedem
      const base = vd.near.kind === "lote" ? (this.lotOf(vd.near.name)?.yaw ?? 0) : 0;
      const v = this.host.vehicles.spawnById(vd.spec, vd.color, new Vector3(near.x, this.host.groundAt(near.x, near.z) + 0.05, near.z), base + vd.exact.yaw);
      if (vd.police) this.host.policeLivery?.(v);
      this.host.registerVehicle(v);
      this.cars.set(id, v);
      return;
    }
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
    // pelo id do modelo (carro ou moto), em cima do chão (os bairros novos não ficam na altura 0)
    const v = this.host.vehicles.spawnById(vd.spec, vd.color, new Vector3(best.x, this.host.groundAt(best.x, best.z) + 0.05, best.z), best.yaw);
    if (vd.police) this.host.policeLivery?.(v);
    this.host.registerVehicle(v);
    this.cars.set(id, v);
  }

  /**
   * Avião da missão (v0.35.0): o parado do modelo pedido mais perto do lugar
   * (não cria outro; o da vaga volta para ela se foi largado longe ou caiu).
   * Sem avião (um amigo do online levou), os passos com ele falham ("Você
   * perdeu…") e a missão pode ser feita de novo depois.
   */
  private usePlane(id: string, def: MissionDef): void {
    const vd = def.vehicles![id]!;
    const near = this.where(vd.near);
    const a = near && this.host.planes?.find(vd.spec, near.x, near.z, 80);
    if (a) this.planes.set(id, a);
    else console.warn(`história: o avião ${vd.spec} da missão não está disponível (levado por um amigo do online?)`);
  }

  /** Carro com motorista sai para o destino (v0.34.0). */
  private goCar(id: string, def: MissionDef): void {
    const v = this.cars.get(id);
    const dd = def.vehicles?.[id]?.drive;
    const to = dd && this.where(dd.to);
    const drive = this.host.drive;
    if (!v || !to || !drive || this.host.vehicles.driven === v || !this.host.vehicles.vehicles.includes(v)) return;
    if (!drive.start(v, to, dd.speed ?? 1)) {
      // sem rua perto da vaga ou do destino o passo ficaria parado para sempre: avisa (os testes pegam)
      console.error(`história: ${id} não achou rua para sair até o destino`);
      return;
    }
    this.driving.set(id, v);
  }

  /** Carro com motorista freia e para onde está (passo com `halt`, ou fim da missão). */
  private haltCar(id: string): void {
    const v = this.driving.get(id);
    if (!v) return;
    this.driving.delete(id);
    this.host.drive?.halt(v);
    this.braking.push(v);
  }

  /** Confere os carros com motorista: quem chegou, quem parou no caminho, quem terminou de frear. */
  private updateDrives(): void {
    const drive = this.host.drive;
    if (!drive) return;
    for (const [id, v] of this.driving) {
      const st = drive.state(v);
      if (st === "indo") continue;
      this.driving.delete(id);
      if (st === "chegou") {
        this.arrivedCars.add(id);
        drive.park(v);
      } else this.stoppedCars.add(id);
    }
    if (this.braking.length) {
      this.braking = this.braking.filter((v) => {
        if (drive.state(v) === "indo") return true;
        drive.park(v);
        return false;
      });
    }
  }

  /** Barco da missão (v0.27.0): na água, no ponto exato; o que foge sai andando pelo caminho dele. */
  private spawnBoat(id: string, def: MissionDef): void {
    const vd = def.vehicles![id]!;
    const bs = this.host.boats;
    if (!bs) return;
    const old = this.boats.get(id);
    if (old) {
      if (bs.driven() === old) return;
      bs.remove(old);
      this.boats.delete(id);
    }
    const near = this.where(vd.near);
    if (!near) return;
    const flee = vd.flee ? { points: [[near.x, near.z] as [number, number], ...vd.flee.points], throttle: vd.flee.throttle } : null;
    const b = bs.add(vd.spec, vd.color, near.x, near.z, vd.exact?.yaw ?? 0, flee);
    if (b) this.boats.set(id, b);
  }

  private view(): WorldView {
    const car = this.host.vehicles.driven;
    const boat = this.host.boats?.driven() ?? null;
    const plane = this.host.planes?.driven() ?? null;
    let vehicle: string | null = null;
    if (plane) {
      vehicle = "outro";
      for (const [id, a] of this.planes) if (a === plane) vehicle = id;
    } else if (car) {
      vehicle = "outro";
      for (const [id, v] of this.cars) if (v === car) vehicle = id;
    } else if (boat) {
      vehicle = "outro";
      for (const [id, b] of this.boats) if (b === boat) vehicle = id;
    }
    const here = this.here();
    const dead: string[] = [];
    for (const c of this.contacts.values()) if (c.dead) dead.push(c.def.id);
    return {
      player: { x: here.x, z: here.z },
      vehicle,
      speed: plane ? plane.state.speed : car ? car.speed : boat ? boat.state.u : 0,
      wanted: this.host.wanted(),
      down: this.host.down(),
      talking: this.talking,
      interacted: this.interacted,
      dead,
      robbed: this.robbedName,
      arrived: [...this.arrivedCars],
      stopped: [...this.stoppedCars],
      hour: this.host.hour?.() ?? 12,
      altitude: plane ? this.host.planes!.altitude(plane) : 0,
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
        if (m.person.faction) m.person.faction.aggro = false;
        this.leftovers.push(m.person);
      }
    }
    this.groups.clear();
    this.replaced.clear();
    this.robbedName = null;
    // barcos da missão: o pilotado fica com o jogador; os outros saem quando ele estiver longe
    const driven = this.host.boats?.driven();
    for (const b of this.boats.values()) if (b !== driven) this.leftoverBoats.push(b);
    this.boats.clear();
    // os aviões são os da cidade: ficam onde estão
    this.planes.clear();
    // carros com motorista ainda a caminho: freiam e param onde estão
    for (const id of [...this.driving.keys()]) this.haltCar(id);
    this.arrivedCars.clear();
    this.stoppedCars.clear();
    this.host.bus.emit("story:objective", null);
    this.objectiveKey = "";
    if (!ok) {
      // a conversa da missão para; o motivo aparece na faixa
      this.queue = this.queue.filter((l) => !l.block);
      if (this.line?.block) this.nextLine();
      if (this.talk) this.endTalk();
      const giver = this.contacts.get(def.giver)?.def.name ?? "o contato";
      this.banner({ kind: "falhou", title: "Missão falhou", detail: `${reason}. Fale com ${giver} para tentar de novo.` });
      return;
    }
    // carro do desmanche sai do jogo (desmontado); os outros ficam na cidade como um carro qualquer
    for (const id of def.scrap ?? []) {
      const v = this.cars.get(id);
      if (v && this.host.vehicles.vehicles.includes(v) && this.host.vehicles.driven !== v) this.host.removeVehicle(v);
    }
    for (const id of Object.keys(def.vehicles ?? {})) this.cars.delete(id);
    const first = this.progress.complete(def.id);
    if (first) {
      this.host.wallet.money += def.reward;
      storage.save(SAVE_KEY, this.progress.toJSON());
    }
    this.banner({ kind: "concluida", title: "Missão concluída", detail: first ? `${def.title}: + R$ ${def.reward}` : def.title });
    const ch = CHAPTERS.find((c) => c.title === def.chapter);
    if (first && ch && this.progress.chapterDone(MISSIONS, ch.title)) {
      this.bannerQueue.push({ kind: "capitulo", title: `${ch.title} concluído`, detail: ch.end, delay: 4.5 });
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
    const v = this.view();
    let text = run.objective(v).text;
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
    const t = run.objective(this.view()).target;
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

  /**
   * Para o guia (v0.10.1): o alvo da missão em andamento ou, sem missão, o
   * contato com missão mais perto. Null se não há para onde ir.
   */
  guide(): { x: number; y: number; z: number; kind: "alvo" | "contato"; label: string } | null {
    const tg = this.target();
    if (tg) return { x: tg.p.x, y: this.heightOf(tg.t, tg.p), z: tg.p.z, kind: "alvo", label: this.labelOf(tg.t) };
    if (this.run || this.talk || this.inScene) return null;
    const here = this.here();
    let best: ContactRt | null = null;
    let bd = Infinity;
    for (const c of this.contacts.values()) {
      if (c.dead || !this.missionOf(c)) continue;
      const d = Math.hypot(c.home.x - here.x, c.home.z - here.z);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    if (!best) return null;
    return { x: best.home.x, y: best.person?.feet.y ?? best.home.y, z: best.home.z, kind: "contato", label: best.def.name };
  }

  /** Nome curto do alvo, para o marcador na tela. */
  private labelOf(t: TargetRef): string {
    switch (t.kind) {
      case "contato":
        return this.contacts.get(t.id)?.def.name ?? "Contato";
      case "lugar":
      case "lote":
        return t.name;
      case "quiosque":
        return t.name;
      case "carro":
        return "Carro";
      default:
        return this.run?.def.title ?? "Objetivo";
    }
  }

  /** Para o minimapa: alvo, contatos com missão e a turma que ainda não foi expulsa. */
  minimap(): { target: Point | null; contacts: Point[]; enemies: Point[]; hideout: Point | null } {
    const contacts: Point[] = [];
    for (const c of this.contacts.values()) if (this.missionOf(c)) contacts.push({ x: c.home.x, z: c.home.z });
    const enemies: Point[] = [];
    const s = this.run?.step;
    if (s?.kind === "expulsar") {
      for (const m of this.groups.get(s.group)?.members ?? []) if (!m.gone) enemies.push({ x: m.person.feet.x, z: m.person.feet.z });
    }
    return { target: this.target()?.p ?? null, contacts, enemies, hideout: this.hideoutAt() };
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
    this.updateGroups(people);
    this.updateLines(dt);
    this.updateTalk(dt);
    this.updateDrives();
    // interagir com um carro (a pasta no banco do carro): o ponto acompanha o carro, que ainda pode estar freando
    const st = this.run?.step;
    if (st?.kind === "interagir" && st.target.kind === "carro") {
      const p = this.where(st.target);
      if (p) {
        this.action.x = p.x;
        this.action.y = this.heightOf(st.target, p) + 1;
        this.action.z = p.z;
      }
    }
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
    if (this.leftoverBoats.length) {
      const bs = this.host.boats;
      const here = this.here();
      this.leftoverBoats = this.leftoverBoats.filter((b) => {
        if (!bs || bs.driven() === b || Math.hypot(b.position.x - here.x, b.position.z - here.z) < BOAT_GONE) return true;
        bs.remove(b);
        return false;
      });
    }
  }

  // ------------------------------------------------------------ testes

  debug() {
    const run = this.run;
    const people = this.host.people();
    return {
      active: run?.def.id ?? null,
      step: run ? run.index : -1,
      kind: run?.step.kind ?? null,
      objective: run ? run.objective(this.view()).text : null,
      timeLeft: run?.timeLeft ?? null,
      done: [...this.progress.done],
      available: this.progress.available(MISSIONS).map((m) => m.id),
      line: this.line ? { who: this.line.who, text: this.line.text, block: this.line.block } : null,
      talk: this.talk
        ? { view: this.talk.run.view, cinema: this.talk.cinema, partner: this.talk.partner?.id ?? null, shown: this.talk.shown, selected: this.talk.selected, choices: this.talk.run.choices, prologue: !!this.talk.prologue, piece: this.talk.piece }
        : null,
      scene: this.sceneK,
      flags: [...this.progress.flags],
      prologue: this.progress.prologue,
      queued: this.queue.length,
      talking: this.talking,
      target: this.target()?.p ?? null,
      minimap: this.minimap(),
      markers: { beam: this.beam.isEnabled(), ring: this.ring.isEnabled(), diamonds: [...this.contacts.values()].filter((c) => c.diamond.isEnabled()).map((c) => c.def.id) },
      contacts: [...this.contacts.values()].map((c) => ({
        id: c.def.id,
        name: c.def.name,
        home: { x: c.home.x, y: c.home.y, z: c.home.z },
        yaw: c.yaw,
        person: c.person && people && this.present(c.person, people) ? { id: c.person.id, x: c.person.feet.x, y: c.person.feet.y, z: c.person.feet.z, alive: c.person.alive } : null,
        dead: c.dead,
      })),
      groups: [...this.groups.entries()].map(([id, g]) => ({
        id,
        left: this.groupLeft(id),
        members: g.members.map((m, i) => ({ id: m.person.id, name: g.def.members[i]?.name ?? "", alive: m.person.alive, state: m.person.state, hostile: m.person.hostile, armed: !!m.person.faction?.armed, aggro: !!m.person.faction?.aggro, shots: m.person.shotsFired, gone: m.gone, x: m.person.feet.x, z: m.person.feet.z, health: m.person.health })),
      })),
      cars: [...this.cars.entries()].map(([id, v]) => ({
        id,
        car: v.id,
        x: v.position.x,
        z: v.position.z,
        driven: this.host.vehicles.driven === v,
        speed: v.speed,
        drive: this.driving.has(id) ? "indo" : this.arrivedCars.has(id) ? "chegou" : this.stoppedCars.has(id) ? "parou" : null,
      })),
      planes: [...this.planes.entries()].map(([id, a]) => ({ id, plane: a.id, spec: a.spec.id, x: a.position.x, y: a.position.y, z: a.position.z, alive: this.host.planes?.alive(a) ?? false, driven: this.host.planes?.driven() === a })),
      boats: [...this.boats.entries()].map(([id, b]) => ({ id, boat: b.id, x: b.position.x, z: b.position.z, speed: b.state.u, ai: !!b.route, escaped: this.host.boats?.escaped(b) ?? false, driven: this.host.boats?.driven() === b })),
      leftoverBoats: this.leftoverBoats.length,
      hold: run?.holdTime ?? 0,
      hideout: this.hideoutAt(),
      hideoutBau: this.progress.done.has(HIDEOUT.mission) ? this.where(HIDEOUT.bau.at) : null,
    };
  }

  /** Testes (e "pular"): passa a conversa inteira, com as escolhas padrão. */
  skipTalk(): void {
    this.queue = this.queue.filter((l) => !l.block);
    if (this.line?.block) this.nextLine();
    const t = this.talk;
    if (t) {
      t.run.skipAll();
      this.onView(t.run.view);
    }
  }

  // ------------------------------------------------------------ abertura

  /** A abertura da história está passando (sobrevoo com narração). */
  get inPrologue(): boolean {
    return !!this.talk?.prologue;
  }

  /**
   * Abertura de jogo novo: sobrevoo pela cidade com a narração do capítulo 1,
   * terminando nas costas do jogador. E/Usar passa um trecho; `skipPrologue`
   * pula tudo. No fim fica gravado que a abertura já passou.
   */
  startPrologue(): boolean {
    if (this.talk || this.run) return false;
    const host = this.host;
    const zel = this.contacts.get(CONTACTS[0]!.id)!;
    const feet = host.playerFeet();
    const shots = prologueShots({ x: zel.home.x, y: zel.home.y, z: zel.home.z }, { x: feet.x, y: feet.y, z: feet.z }, host.playerYaw(), (x, z) => host.groundAt(x, z));
    const run = new DialogueRun(
      PROLOGUE.map((p) => ({ narr: p.text })),
      { flags: this.progress.flags, money: () => host.wallet.money, apply: () => undefined },
    );
    this.talk = { run, partner: null, cinema: true, side: 1, t: 0, total: 0, full: 0, hold: 0, shown: 0, selected: 0, prologue: shots, piece: -1, camT: 0 };
    // entra direto no primeiro plano (sem misturar com a câmera do jogo)
    this.shotKey = "";
    this.sceneK = 1;
    host.bus.emit("story:cinema", true);
    this.onView(run.view);
    return true;
  }

  /** Pula a abertura inteira (Espaço / A / botão "Pular abertura"). */
  skipPrologue(): void {
    const t = this.talk;
    if (!t?.prologue) return;
    t.run.skipAll();
    this.onView(t.run.view);
  }

  /** Novo jogo: apaga missões, escolhas e abertura vistas (o resto do jogo é zerado por quem chama). */
  resetProgress(): void {
    if (this.talk) this.endTalk();
    if (this.run) this.abort();
    this.progress.reset();
    this.hinted = false;
    storage.save(SAVE_KEY, this.progress.toJSON());
  }

  /** Testes: começa uma missão pelo id (se estiver disponível). */
  startById(id: string): boolean {
    const m = this.progress.available(MISSIONS).find((x) => x.id === id);
    if (!m || this.run) return false;
    this.start(m);
    return true;
  }

  /** Testes: o carro com motorista pula para perto do destino (o seguir no CI levaria horas). */
  warpDrive(id: string): boolean {
    const v = this.driving.get(id);
    return !!v && !!this.host.drive?.warp?.(v);
  }

  /** Testes: marca missões como feitas (ou zera com []). */
  setDone(ids: string[]): void {
    this.progress.done.clear();
    for (const id of ids) this.progress.done.add(id);
    storage.save(SAVE_KEY, this.progress.toJSON());
  }
}
