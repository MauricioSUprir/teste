import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { createRng } from "../core/math";
import type { InteractionSystem } from "../interaction/Interaction";
import type { Person, PeopleSystem } from "../npc/People";
import type { PlayerCombat } from "../player/PlayerCombat";
import { storage } from "../platform/storage";
import { randomLook, type Look } from "../characters/looks";
import type { AccessoryKind } from "../characters/accessories";
import type { BuiltPoint, BuiltPoints } from "../world/favela/buildPoints";
import type { FavelaLayout } from "../world/favela/layout";
import { brl } from "./commerceRules";
import {
  ALLY_GREETINGS,
  FACTIONS,
  FACTION_RULES,
  type FactionId,
  HOME_FACTION,
  PLAYER_FACTION,
  POINT_AMMO,
  type RivalWatch,
  type SavedFactions,
  freshWatch,
  loadFactions,
  pointLoot,
  provokeWatch,
  shouldRetake,
  stepWatch,
  territory,
  territoryLine,
} from "./factionRules";

const SAVE_KEY = "faccoes";

/** O que as facções precisam do resto do jogo. */
export interface FactionsHost {
  bus: EventBus<GameEvents>;
  interaction: InteractionSystem;
  built: BuiltPoints;
  favela: FavelaLayout;
  wallet: PlayerCombat;
  /** Onde o jogador está (o carro, se dirigindo). */
  playerPos(): Vector3;
  /** A pé, vivo e com o jogo rodando. */
  onFoot(): boolean;
  /** Com a arma na mão (a pé). */
  armed(): boolean;
  /** Velocidade do carro do jogador (0 a pé). */
  carSpeed(): number;
  playerAlive(): boolean;
}

type Phase = "longe" | "ativo" | "tomado";

interface PointState {
  b: BuiltPoint;
  index: number;
  home: FactionId;
  owner: FactionId;
  phase: Phase;
  members: Person[];
  watch: RivalWatch;
  /** O caixa está na mesa (some depois de pego). */
  stash: boolean;
  /** Já cumprimentou nesta passagem (aliado). */
  greeted: boolean;
  /** Algum membro vê o jogador (atualizado de tempos em tempos). */
  seen: boolean;
  seeTimer: number;
  /** Membros que entraram nesta aparição (para saber se todos caíram). */
  spawned: number;
}

/**
 * Facções nas comunidades (v0.21.0): põe os membros de cada ponto em cena
 * quando o jogador chega perto, cuida da reação (aviso, tiroteio, calma), da
 * tomada do ponto (o caixa na mesa e o ponto passando para os Tubarões), da
 * retomada pelos Carcarás e do salvamento.
 */
export class Factions {
  private people: PeopleSystem | null = null;
  private readonly points: PointState[];
  private save: SavedFactions;
  private readonly rng = createRng(4242);
  /** Muda quando algum ponto muda de dono (o mapa refaz os ícones). */
  version = 0;
  /** Comunidade em que o jogador está (para o aviso de território), e quando avisou por último. */
  private inSide = -1;
  private lastLine: Record<number, number> = {};
  private retakeTimer = 0;

  constructor(private readonly host: FactionsHost) {
    const ids = host.built.points.map((b) => b.spec.id);
    this.save = loadFactions(storage.load(SAVE_KEY), ids);
    this.points = host.built.points.map((b, index) => {
      const home = HOME_FACTION[b.spec.side] ?? "carcaras";
      const owner = this.save.owners[b.spec.id] ?? home;
      host.built.setOwner(b.spec.id, owner);
      return { b, index, home, owner, phase: "longe", members: [], watch: freshWatch(), stash: false, greeted: false, seen: false, seeTimer: 0, spawned: 0 };
    });
    for (const s of this.points) {
      host.interaction.register({
        id: `faccao-caixa-${s.b.spec.id}`,
        position: s.b.stashAt,
        radius: 1.9,
        priority: 2,
        getPrompt: () => (this.lootable(s) && host.onFoot() ? `Pegar o caixa do ${s.b.spec.name} (${brl(this.lootAmount(s))})` : null),
        interact: () => this.loot(s),
      });
    }
    // tiro do jogador perto de um ponto rival: abrem fogo
    host.bus.on("combat:shot", ({ x, z, byPlayer }) => {
      if (!byPlayer) return;
      for (const s of this.points) {
        if (s.phase !== "ativo" || FACTIONS[s.owner].relation !== "rival") continue;
        if (Math.hypot(x - s.b.spec.x, z - s.b.spec.z) < FACTION_RULES.shot) this.provoke(s, true);
      }
    });
    // membro ferido pelo jogador: o ponto inteiro (e os vizinhos) abre fogo, aliado ou não
    host.bus.on("combat:hurt", ({ id, byPlayer }) => {
      if (!byPlayer) return;
      const s = this.points.find((q) => q.members.some((m) => m.id === id));
      if (s) this.provoke(s, true);
    });
  }

  attachPeople(people: PeopleSystem): void {
    this.people = people;
  }

  /** Relógio de jogo das facções (s jogados, salvo). */
  get clock(): number {
    return this.save.clock;
  }

  private lootable(s: PointState): boolean {
    return s.stash && s.phase === "tomado";
  }

  /** Dinheiro no caixa desta tomada (a conta de tomadas já inclui a de agora). */
  private lootAmount(s: PointState): number {
    return pointLoot(s.index, Math.max(0, (this.save.times[s.b.spec.id] ?? 1) - 1));
  }

  /** Pega o caixa do ponto tomado. */
  private loot(s: PointState): string {
    if (!this.lootable(s)) return "";
    const amount = this.lootAmount(s);
    this.host.wallet.money += amount;
    this.host.wallet.reserve += POINT_AMMO;
    s.stash = false;
    s.b.stash.isVisible = false;
    return `Caixa do ${s.b.spec.name}: +${brl(amount)} e ${POINT_AMMO} balas`;
  }

  /** Abre fogo neste ponto e chama os pontos da mesma facção por perto. */
  private provoke(s: PointState, backup: boolean): void {
    if (s.phase !== "ativo") return;
    const was = s.watch.aggro;
    s.watch = provokeWatch(s.watch);
    for (const m of s.members) if (m.faction) m.faction.aggro = true;
    if (!was) this.toast(FACTIONS[s.owner].relation === "rival" ? `${cap(FACTIONS[s.owner].the)} abriram fogo!` : `Você atacou ${FACTIONS[s.owner].the}. O ${s.b.spec.name} abriu fogo!`);
    if (!backup) return;
    for (const o of this.points) {
      if (o === s || o.owner !== s.owner || o.phase !== "ativo") continue;
      if (Math.hypot(o.b.spec.x - s.b.spec.x, o.b.spec.z - s.b.spec.z) < FACTION_RULES.backup) this.provoke(o, false);
    }
  }

  private toast(message: string): void {
    this.host.bus.emit("ui:toast", { message });
  }

  /** Roupa de um membro: a cor da facção na camiseta e, quase sempre, um boné da mesma cor. */
  private memberLook(owner: FactionId, k: number): Look {
    const f = FACTIONS[owner];
    const base = randomLook(this.rng, "rua");
    const tone = (c: [number, number, number], m: number): [number, number, number] => [Math.min(1, c[0] * m), Math.min(1, c[1] * m), Math.min(1, c[2] * m)];
    const shade = 0.75 + this.rng.next() * 0.35;
    const hats: AccessoryKind[] = ["bone-tras", "bone-reto", "bone"];
    const acc = k % 3 === 2 ? [] : [{ kind: hats[k % hats.length]!, color: tone(f.color, 0.8) }];
    if (this.rng.chance(0.4)) acc.push({ kind: "corrente", color: [0.85, 0.7, 0.25] });
    return {
      ...base,
      top: this.rng.chance(0.5) ? "regata" : "camiseta",
      topColor: tone(f.color, shade),
      bottom: this.rng.chance(0.6) ? "bermuda" : "calca",
      bottomColor: [0.08 + this.rng.next() * 0.1, 0.08 + this.rng.next() * 0.1, 0.1 + this.rng.next() * 0.12],
      layers: undefined,
      acc,
      shoeKind: this.rng.chance(0.3) ? "chinelo" : "tenis",
    };
  }

  /** Põe os três membros do ponto em cena, cada um no seu posto. */
  private spawn(s: PointState): void {
    const people = this.people;
    if (!people) return;
    const fav = this.host.favela;
    s.members = s.b.spec.posts.map((post, k) => {
      const y = fav.surface(post.x, post.z) + 0.08;
      const m = people.spawn("faccao", new Vector3(post.x, y, post.z), post.yaw, "rua", this.memberLook(s.owner, k));
      m.health = FACTION_RULES.health;
      m.faction = { x: post.x, z: post.z, yaw: post.yaw, armed: post.armed, aggro: false, leash: 22, damage: FACTION_RULES.damage };
      return m;
    });
    s.spawned = s.members.length;
    s.watch = freshWatch();
    s.greeted = false;
    s.phase = "ativo";
    s.stash = true;
    s.b.stash.isVisible = true;
  }

  /** Tira de cena quem ainda está lá (o jogador se afastou). */
  private clear(s: PointState): void {
    for (const m of s.members) if (this.people?.people.includes(m)) this.people.despawn(m);
    s.members = [];
    s.spawned = 0;
    s.phase = "longe";
    s.stash = false;
    s.b.stash.isVisible = false;
    s.watch = freshWatch();
  }

  /** Todos os membros caíram: o ponto é do jogador (e dos Tubarões). */
  private taken(s: PointState): void {
    const id = s.b.spec.id;
    const was = s.owner;
    this.save.times[id] = (this.save.times[id] ?? 0) + 1;
    s.phase = "tomado";
    s.watch = freshWatch();
    if (FACTIONS[was].relation === "rival") {
      s.owner = PLAYER_FACTION;
      this.save.owners[id] = PLAYER_FACTION;
      this.save.takenAt[id] = this.save.clock;
      this.host.built.setOwner(id, PLAYER_FACTION);
      this.version++;
      this.toast(`${s.b.spec.name} tomado! Agora é d${FACTIONS[PLAYER_FACTION].the}. Pegue o caixa na mesa.`);
    } else {
      this.toast(`Você derrubou o ${s.b.spec.name} d${FACTIONS[was].the}. ${FACTIONS[was].boss} não vai gostar.`);
    }
    this.persist();
  }

  private persist(): void {
    for (const s of this.points) {
      if (s.owner === s.home) delete this.save.owners[s.b.spec.id];
      else this.save.owners[s.b.spec.id] = s.owner;
    }
    storage.save(SAVE_KEY, this.save);
  }

  /** Novo jogo: cada ponto volta para a facção da casa. */
  resetProgress(): void {
    this.save = { owners: {}, takenAt: {}, times: {}, clock: 0 };
    for (const s of this.points) {
      this.clear(s);
      s.owner = s.home;
      this.host.built.setOwner(s.b.spec.id, s.home);
    }
    this.version++;
    storage.save(SAVE_KEY, this.save);
  }

  update(dt: number): void {
    const people = this.people;
    if (!people) return;
    const h = this.host;
    const p = h.playerPos();
    this.save.clock += dt;
    const R = FACTION_RULES;
    for (const s of this.points) {
      const q = s.b.spec;
      const dist = Math.hypot(p.x - q.x, p.z - q.z);
      if (s.phase === "longe") {
        if (dist < R.spawnIn) this.spawn(s);
        continue;
      }
      if (dist > R.spawnOut) {
        this.clear(s);
        continue;
      }
      if (s.phase === "tomado") continue;
      // quem saiu de cena (corpo recolhido) deixa a lista
      s.members = s.members.filter((m) => people.people.includes(m));
      const alive = s.members.filter((m) => m.alive);
      if (s.spawned > 0 && alive.length === 0) {
        this.taken(s);
        continue;
      }
      // alguém do ponto vê o jogador? (raio, de tempos em tempos)
      s.seeTimer -= dt;
      if (s.seeTimer <= 0) {
        s.seeTimer = 0.3;
        s.seen = dist < R.spawnIn && alive.some((m) => people.canSee(m, p));
      }
      const rival = FACTIONS[s.owner].relation === "rival";
      const r = stepWatch(s.watch, { dist, onFoot: h.onFoot(), armed: h.armed(), seen: s.seen, carSpeed: h.carSpeed(), rival, dt });
      const calmed = s.watch.aggro && !r.s.aggro;
      if (r.warn) {
        const lines = FACTIONS[s.owner].lines;
        this.toast(`${FACTIONS[s.owner].name}: ${lines[this.rng.int(0, lines.length - 1)]}`);
      }
      // abrir fogo passa pelo provoke (aviso na tela e reforço dos vizinhos), com o estado de antes
      if (r.fire) this.provoke(s, true);
      else s.watch = r.s;
      if (calmed) for (const m of s.members) if (m.faction) m.faction.aggro = false;
      // aliado: cumprimenta quem passa perto a pé (uma vez por passagem)
      if (!rival && !s.watch.aggro) {
        if (!s.greeted && dist < 7 && h.onFoot() && h.playerAlive()) {
          s.greeted = true;
          this.toast(`${FACTIONS[s.owner].name}: ${ALLY_GREETINGS[this.rng.int(0, ALLY_GREETINGS.length - 1)]}`);
        } else if (dist > 40) s.greeted = false;
      }
    }
    // a facção rival retoma o ponto que perdeu (longe dos olhos do jogador)
    this.retakeTimer -= dt;
    if (this.retakeTimer <= 0) {
      this.retakeTimer = 1;
      for (const s of this.points) {
        const q = s.b.spec;
        if (s.phase !== "longe") continue;
        const dist = Math.hypot(p.x - q.x, p.z - q.z);
        if (!shouldRetake(s.owner, s.home, this.save.takenAt[q.id] ?? 0, this.save.clock, dist)) continue;
        s.owner = s.home;
        delete this.save.takenAt[q.id];
        h.built.setOwner(q.id, s.home);
        this.version++;
        this.toast(`${cap(FACTIONS[s.home].the)} retomaram o ${q.name}.`);
        this.persist();
      }
      // o relógio vai para o salvamento de vez em quando (não a cada quadro)
      if (Math.floor(this.save.clock) % 15 === 0) storage.save(SAVE_KEY, this.save);
    }
    // entrou numa comunidade: de quem é a área
    const fav = h.favela;
    const side = fav.which(p.x, p.z);
    if (side !== this.inSide) {
      this.inSide = side;
      if (side >= 0 && this.save.clock - (this.lastLine[side] ?? -1e9) > 45) {
        this.lastLine[side] = this.save.clock;
        const owners = this.points.filter((s) => s.b.spec.side === side).map((s) => s.owner);
        this.toast(territoryLine(fav.sides[side]!.name, territory(owners), HOME_FACTION[side]));
      }
    }
  }

  /** Ícones do mapa: cada ponto na cor de quem manda nele. */
  markers(): Array<{ x: number; z: number; kind: string }> {
    return this.points.map((s) => ({ x: s.b.spec.x, z: s.b.spec.z, kind: `faccao-${s.owner}` }));
  }

  /** Para os testes: estado de cada ponto. */
  debug() {
    const p = this.host.playerPos();
    return {
      clock: this.save.clock,
      points: this.points.map((s) => ({
        id: s.b.spec.id,
        name: s.b.spec.name,
        side: s.b.spec.side,
        x: s.b.spec.x,
        y: s.b.spec.y,
        z: s.b.spec.z,
        tx: s.b.spec.tx,
        tz: s.b.spec.tz,
        edge: s.b.spec.edge,
        faceYaw: s.b.spec.faceYaw,
        table: s.b.spec.table,
        stashAt: { x: s.b.stashAt.x, y: s.b.stashAt.y, z: s.b.stashAt.z },
        home: s.home,
        owner: s.owner,
        phase: s.phase,
        aggro: s.watch.aggro,
        warned: s.watch.warned,
        stash: s.stash,
        stashVisible: s.b.stash.isVisible,
        tag: s.b.tag.material?.name ?? null,
        times: this.save.times[s.b.spec.id] ?? 0,
        takenAt: this.save.takenAt[s.b.spec.id] ?? null,
        dist: Math.hypot(p.x - s.b.spec.x, p.z - s.b.spec.z),
        members: s.members.map((m) => ({ id: m.id, alive: m.alive, health: m.health, aggro: m.faction?.aggro ?? false, x: m.feet.x, y: m.feet.y, z: m.feet.z, gun: !!m.gun?.isVisible, top: m.char.look.topColor })),
      })),
    };
  }

  /** Para os testes: adianta o relógio das facções (retomada). */
  advance(seconds: number): void {
    this.save.clock += seconds;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
