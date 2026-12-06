/**
 * Online (v0.28.0): os outros jogadores da sala na cidade. Cada um tem o
 * mesmo corpo do protagonista (com a roupa escolhida por quem joga), anda,
 * corre, pula, nada e mira do mesmo jeito e aparece no carro, na moto, no barco ou no
 * avião em que estiver. Os veículos deles só repetem a posição que chega
 * pela rede: não dá para entrar neles nem estragá-los.
 */
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { CharacterLibrary } from "../characters/CharacterLibrary";
import { PlayerAvatar, playerLook } from "../player/PlayerAvatar";
import { poseRider } from "../player/riderPose";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import { type BoatModel, buildBoat, pilotSeat } from "../sea/boatModel";
import { type BoatSpec, boatSpecById, floatingState } from "../sea/boat";
import { type PlaneModel, buildPlane } from "../air/planeModel";
import { aircraftSpecById, parkedState } from "../air/flight";
import type { CombatSystem, Target } from "../combat/CombatSystem";
import type { WeaponSpec } from "../combat/ballistics";
import { SnapshotBuffer } from "./interp.ts";
import { rideHolds } from "./ride.ts";
import { FLAG, type HitWeapon, type NetState, type NetVehicle, PLAYER_COLORS, type PlayerInfo } from "./protocol.ts";

/** Corpo na moto e no barco: o mesmo ajuste do jogador (pés do esqueleto em relação ao banco). */
const RIDE_OFFSET = new Vector3(0, -1.0, 0.1);
/** Longe disto (m) o corpo some (o nome e o ponto no mapa continuam). */
const DRAW_FAR = 450;
/** Altura do nome acima dos pés (m). */
const TAG_HEIGHT = 2.15;
/** Mais longe que isto (m) o corpo do outro não é alvo (a pistola alcança 75 m). */
const TARGET_FAR = 160;

export interface RemoteHost {
  scene: Scene;
  /** Corpos e animações (chegam depois do resto do jogo). */
  characters: () => CharacterLibrary | null;
  vehicles: VehicleSystem;
  /**
   * O veículo de um amigo apareceu: se ele pegou um veículo parado que também
   * existe neste jogo (os parados são os mesmos em todos), o daqui some, para
   * não ficarem dois um dentro do outro.
   */
  claim?(v: NetVehicle): void;
  /** Tiros e socos deste jogo (PvP, v0.30.0): o corpo de cada amigo entra como alvo. Null antes da cidade carregar. */
  combat?(): CombatSystem | null;
  /** Este jogador acertou um amigo (o online avisa o servidor). */
  hitFriend?(id: number, weapon: HitWeapon, damage: number, head: boolean): void;
  /** Carona (v0.32.0): onde está agora o carro de quem dirige (este jogador ou um amigo), ou null. */
  rideCar?(driver: number): { x: number; z: number } | null;
}

/**
 * O corpo de um amigo como alvo dos tiros e socos deste jogo (PvP, v0.30.0).
 * Só vale a pé, de pé, perto e com o tiro entre jogadores ligado na sala. O
 * dano não é aplicado aqui: vai para o servidor e o jogo do amigo aplica (a
 * vida dele volta no estado seguinte).
 */
export class RemoteTarget implements Target {
  readonly id: string;
  readonly kind = "amigo" as const;
  readonly feet = new Vector3(0, -500, 0);
  height = 1.76;
  readonly radius = 0.32;
  active = false;
  onHit: ((weapon: HitWeapon, damage: number, head: boolean) => void) | null = null;

  constructor(readonly playerId: number) {
    this.id = `online-${playerId}`;
  }

  get alive(): boolean {
    return this.active;
  }

  damage(amount: number, _from: Vector3, info: { head: boolean; byPlayer: boolean; weapon: WeaponSpec["id"] | "carro" | "explosao" }): void {
    // só os golpes deste jogador; tiro de policial ou de bandido daqui não chega no jogo do outro
    if (!this.active || !info.byPlayer) return;
    if (info.weapon !== "pistola" && info.weapon !== "punhos") return;
    this.onHit?.(info.weapon, amount, info.head);
  }
}

export class RemotePlayer {
  readonly buffer = new SnapshotBuffer();
  readonly target: RemoteTarget;
  /** Onde o alvo está registrado (a cidade carrega depois do online, às vezes). */
  private combat: CombatSystem | null = null;
  /** Depois de atropelar este jogador, o carro do amigo espera um pouco para machucar de novo (s). */
  runOverWait = 0;
  /** Onde o carro do amigo estava no quadro anterior (atropelamento pelo caminho). */
  carPath: { x: number; y: number; z: number; yaw: number } | null = null;
  info: PlayerInfo;
  /** O estado desenhado agora (ou null antes do primeiro). */
  shown: NetState | null = null;
  /** De carona no carro de alguém (e o carro está mesmo ali): corpo e nome escondidos, não é alvo. */
  riding = false;
  avatar: PlayerAvatar | null = null;
  private outfit = -1;
  car: Vehicle | null = null;
  boat: { model: BoatModel; spec: BoatSpec } | null = null;
  plane: PlaneModel | null = null;
  /** Veículo montado agora (tipo, modelo e cor). */
  private rideKey = "";
  private time = 0;

  constructor(info: PlayerInfo) {
    this.info = info;
    this.target = new RemoteTarget(info.id);
  }

  /** Vida do outro (0 a 100) no estado desenhado. */
  get health(): number {
    return this.shown?.hp ?? 100;
  }

  get color(): string {
    return PLAYER_COLORS[this.info.slot % PLAYER_COLORS.length]!;
  }

  /** Onde fica o nome (acima da cabeça, ou do veículo). */
  tagPosition(): Vector3 | null {
    const s = this.shown;
    if (!s || this.riding) return null;
    const v = s.v;
    if (!v) return new Vector3(s.x, s.y + TAG_HEIGHT, s.z);
    const lift = v.k === "carro" ? 2.4 : v.k === "moto" ? 2.3 : v.k === "barco" ? 3.6 : 5.5;
    return new Vector3(v.x, v.y + lift, v.z);
  }

  /** Ponto no mapa. */
  mapPosition(): { x: number; z: number } | null {
    const s = this.shown;
    if (!s) return null;
    return s.v ? { x: s.v.x, z: s.v.z } : { x: s.x, z: s.z };
  }

  update(dt: number, t: number, host: RemoteHost, eye: Vector3, pvp: boolean): void {
    this.time += dt;
    this.runOverWait = Math.max(0, this.runOverWait - dt);
    const s = this.buffer.sample(t);
    this.shown = s;
    this.riding = !!s && s.c !== undefined && rideHolds(s, host.rideCar?.(s.c) ?? null);
    this.updateTarget(host, s, eye, pvp);
    if (!s) return;
    const lib = host.characters();
    if (lib && this.outfit !== s.o) this.dressAs(lib, host, s.o);
    this.mount(s.v, host);
    const at = s.v ?? s;
    const far = Math.hypot(at.x - eye.x, at.z - eye.z) > DRAW_FAR;
    const a = this.avatar;
    if (s.v) this.poseVehicle(dt, s.v, far);
    if (!a) return;
    if (far) {
      a.setVisible(false);
      return;
    }
    const dead = (s.f & FLAG.dead) !== 0;
    if (dead && !a.dead) a.die();
    if (!dead && a.dead) a.revive();
    a.armed = (s.f & FLAG.armed) !== 0 && !s.v;
    a.aiming = (s.f & FLAG.aiming) !== 0 && a.armed;
    if (!s.v && this.riding) {
      // de carona: no carro do amigo, escondido como quem dirige
      a.setVisible(false);
      return;
    }
    if (!s.v) {
      a.setVisible(true);
      a.root.position.set(s.x, s.y, s.z);
      a.update(dt, { speed: s.sp, grounded: (s.f & FLAG.grounded) !== 0, crouched: (s.f & FLAG.crouched) !== 0, verticalSpeed: s.vy, swimming: (s.f & FLAG.swimming) !== 0 }, s.yaw);
      return;
    }
    // sentado na moto ou no barco aberto; no carro, no barco de pesca e no avião não aparece
    const seated = (s.v.k === "moto" && !!this.car?.moto) || (s.v.k === "barco" && !!this.boat && !!pilotSeat(this.boat.spec));
    a.setVisible(seated);
    if (seated) a.ride(dt);
  }

  /** O corpo como alvo: a pé, de pé, perto e com o tiro entre jogadores ligado. */
  private updateTarget(host: RemoteHost, s: NetState | null, eye: Vector3, pvp: boolean): void {
    const tg = this.target;
    if (!this.combat) {
      const c = host.combat?.() ?? null;
      if (c) {
        c.add(tg);
        this.combat = c;
        tg.onHit = (w, n, head) => host.hitFriend?.(this.info.id, w, n, head);
      }
    }
    const on = !!s && !!this.avatar && pvp && !s.v && !this.riding && !(s.f & FLAG.dead) && s.hp > 0 && Math.hypot(s.x - eye.x, s.z - eye.z) < TARGET_FAR;
    tg.active = on;
    if (!s || !on) {
      tg.feet.set(0, -500, 0);
      return;
    }
    tg.feet.set(s.x, s.y, s.z);
    tg.height = s.f & FLAG.crouched ? 1.25 : 1.76;
  }

  /** Mãos no guidão e pés nas pedaleiras (depois que a animação do quadro foi aplicada). */
  poseRider(): void {
    const a = this.avatar;
    const m = this.car?.moto;
    if (!a || !m || a.root.parent !== m.seat) return;
    poseRider(a.root, a.char.nodes, m.riderTargets());
  }

  private dressAs(lib: CharacterLibrary, host: RemoteHost, outfit: number): void {
    const old = this.avatar;
    const a = new PlayerAvatar(host.scene, lib, playerLook(outfit));
    this.outfit = outfit;
    if (old) {
      a.yaw = old.yaw;
      a.root.position.copyFrom(old.root.position);
      old.dispose();
    }
    this.avatar = a;
    // trocou de roupa montado: senta de novo
    const key = this.rideKey;
    this.rideKey = "";
    this.unmount(host);
    if (key) this.mount(this.shown?.v ?? null, host);
  }

  /** Sobe no veículo do estado (ou desce): monta o modelo certo e senta o corpo. */
  private mount(v: NetVehicle | null, host: RemoteHost): void {
    const key = v ? `${v.k}|${v.id}|${v.c.join(",")}` : "";
    if (key === this.rideKey) return;
    this.unmount(host);
    this.rideKey = key;
    if (!v) return;
    host.claim?.(v);
    const a = this.avatar;
    if (v.k === "carro" || v.k === "moto") {
      const car = host.vehicles.spawnById(v.id, v.c, new Vector3(v.x, v.y, v.z), v.yaw);
      car.ai = true;
      car.remote = true;
      this.car = car;
      if (car.moto && a) {
        a.root.parent = car.moto.seat;
        a.root.position.copyFrom(RIDE_OFFSET);
        a.root.rotation.set(0, 0, 0);
      }
      return;
    }
    if (v.k === "barco") {
      const spec = boatSpecById(v.id);
      if (!spec) return;
      const model = buildBoat(host.scene, spec, v.c);
      model.root.rotationQuaternion = Quaternion.Identity();
      this.boat = { model, spec };
      const seat = pilotSeat(spec);
      if (seat && a) {
        a.root.parent = model.root;
        a.root.position.set(seat.x, seat.y + RIDE_OFFSET.y, seat.z + RIDE_OFFSET.z);
        a.root.rotation.set(0, 0, 0);
      }
      return;
    }
    const spec = aircraftSpecById(v.id);
    if (!spec) return;
    this.plane = buildPlane(host.scene, spec);
    this.plane.root.rotationQuaternion = Quaternion.Identity();
  }

  private unmount(host: RemoteHost): void {
    const a = this.avatar;
    if (a?.root.parent) {
      a.root.parent = null;
      a.root.rotation.set(0, a.yaw, 0);
    }
    if (this.car) host.vehicles.remove(this.car);
    this.car = null;
    this.boat?.model.dispose();
    this.boat = null;
    this.plane?.dispose();
    this.plane = null;
  }

  private poseVehicle(dt: number, v: NetVehicle, far: boolean): void {
    if (this.car) {
      this.car.setKinematicPose(v.x, v.z, v.yaw, v.sp, v.st, dt, v.y, v.pitch);
      return;
    }
    if (this.boat) {
      const m = this.boat.model;
      m.root.position.set(v.x, v.y, v.z);
      Quaternion.RotationYawPitchRollToRef(v.yaw, -v.pitch, -v.roll, m.root.rotationQuaternion!);
      m.setVisible(!far);
      if (!far) {
        // a esteira de espuma vem da velocidade e do motor (o motor vem em `st`)
        const s = floatingState(v.x, v.z, v.yaw, v.y);
        m.update(dt, { ...s, u: v.sp, pitch: v.pitch, roll: v.roll, engine: v.st }, this.time);
      }
      return;
    }
    if (this.plane) {
      const m = this.plane;
      m.root.position.set(v.x, v.y, v.z);
      Quaternion.RotationYawPitchRollToRef(v.yaw, -v.pitch, -v.roll, m.root.rotationQuaternion!);
      m.setVisible(!far);
      if (!far) {
        // hélice e trem de pouso (o trem vem em `st`: 1 baixado, 0 recolhido)
        const s = parkedState(v.x, v.y, v.z, v.yaw);
        const moving = Math.abs(v.sp) > 0.5;
        m.update(dt, { ...s, pitch: v.pitch, roll: v.roll, speed: v.sp, throttle: moving ? 0.8 : 0.1, engine: moving ? 0.8 : 0.15, gear: v.st, onGround: v.st > 0.99 && v.y < 300 }, this.time);
      }
    }
  }

  dispose(host: RemoteHost): void {
    this.target.active = false;
    this.combat?.remove(this.target.id);
    this.combat = null;
    this.unmount(host);
    this.avatar?.dispose();
    this.avatar = null;
  }
}

/** Todos os outros jogadores da sala. */
export class RemotePlayers {
  readonly players = new Map<number, RemotePlayer>();
  /** Tiro entre jogadores ligado na sala (os corpos viram alvo). */
  pvp = true;

  constructor(private readonly host: RemoteHost) {}

  /** Alguém entrou (ou a lista da sala chegou). */
  add(info: PlayerInfo): RemotePlayer {
    const old = this.players.get(info.id);
    if (old) {
      old.info = info;
      return old;
    }
    const p = new RemotePlayer(info);
    this.players.set(info.id, p);
    return p;
  }

  remove(id: number): void {
    const p = this.players.get(id);
    if (!p) return;
    p.dispose(this.host);
    this.players.delete(id);
  }

  clear(): void {
    for (const id of [...this.players.keys()]) this.remove(id);
  }

  /** Quadro do servidor: o estado de cada um entra no buffer dele. */
  frame(at: number, states: Record<string, NetState>): void {
    for (const [id, s] of Object.entries(states)) this.players.get(Number(id))?.buffer.push(at, s);
  }

  update(dt: number, renderTime: number, eye: Vector3): void {
    for (const p of this.players.values()) p.update(dt, renderTime, this.host, eye, this.pvp);
  }

  poseRiders(): void {
    for (const p of this.players.values()) p.poseRider();
  }
}
