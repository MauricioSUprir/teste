import { COLONIA, PIER } from "../sea/marina";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { storage } from "../platform/storage";
import type { Input } from "../platform/input/Input";
import type { CameraRig } from "../character/CameraRig";
import type { PlayerController } from "../character/PlayerController";
import type { AmbientAudio } from "../audio/AmbientAudio";
import type { TrafficSource } from "../audio/vehicleAudio";
import { gearAndRpm } from "../vehicles/dynamics";
import type { InteractionSystem } from "../interaction/Interaction";
import type { OrlaLayout } from "../world/orla/layout";
import { type RoadGraph, parkingSpots } from "../world/roads";
import { type Spot, safeSpot } from "./respawn";
import { CIVIC_COST, type CivicSite, arrestKind, nearestCivic, stationCarSpot } from "../world/civico/civico";
import { WEAPONS } from "../combat/ballistics";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import type { Vehicle } from "../vehicles/Vehicle";
import { AMBULANCE } from "../vehicles/specs";
import { AMBULANCE_WHITE, type AmbulanceLights, AmbulanceLivery, ambulancePhase, setAmbulanceLights } from "../vehicles/ambulance";
import type { CharacterLibrary } from "../characters/CharacterLibrary";
import { CombatEffects } from "../combat/effects";
import { CarFx } from "../vehicles/carFx";
import { BULLET_DAMAGE, refuel } from "../vehicles/condition";
import { FALL_JOLT, riderFallDamage } from "../vehicles/bike";
import { touching } from "../vehicles/contact";
import type { PostoSpec } from "../world/orla/variedade";
import { canopyRect, postoAt } from "../world/orla/postoArea";
import { CombatSystem } from "../combat/CombatSystem";
import { PeopleSystem, type MovingCar } from "../npc/People";
import { TrafficSystem, type Obstacle } from "../traffic/Traffic";
import { Wanted } from "../police/Wanted";
import { PoliceSystem } from "../police/Police";
import { PoliceHeli } from "../police/PoliceHeli";
import type { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { PlayerCombat } from "../player/PlayerCombat";
import { PlayerAvatar, playerLook } from "../player/PlayerAvatar";
import type { PlacesWorld } from "../world/places/buildPlaces";
import type { Counter } from "../world/balcoes/balcoes";
import { TerminalCrowd } from "./TerminalCrowd";
import { Commerce } from "./Commerce";
import { Factions } from "./Factions";
import { BeachSports } from "./BeachSports";
import type { FavelaLayout } from "../world/favela/layout";
import type { BuiltPoints } from "../world/favela/buildPoints";
import { MAX_HEALTH } from "./commerceRules";
import { wakeHour } from "./homeRules";
import { StreetEvents } from "./StreetEvents";
import type { HapticEvent } from "../platform/haptics";

export interface CityHost {
  scene: Scene;
  physics: PhysicsEngine;
  layout: OrlaLayout;
  graph: RoadGraph;
  vehicles: VehicleSystem;
  /** Tira um carro da cidade (e o "entrar" dele). */
  removeVehicle(v: Vehicle): void;
  input: Input;
  rig: CameraRig;
  player: PlayerController;
  audio: AmbientAudio;
  bus: EventBus<GameEvents>;
  interaction: InteractionSystem;
  profileLevel: string;
  isTouch: boolean;
  addShadow(m: AbstractMesh): void;
  isPlaying(): boolean;
  enterVehicle(v: Vehicle): void;
  /** Deixa entrar num carro posto depois (as viaturas paradas nas delegacias). */
  registerVehicle(v: Vehicle): void;
  exitVehicle(force?: boolean, thrown?: number): void;
  setAvatar(a: PlayerAvatar): void;
  /** Lojas, bancos, garagens e oficinas. */
  places: PlacesWorld;
  /** Hospitais, delegacias e o presídio (v0.11.0). */
  civic: readonly CivicSite[];
  /** Comunidades e os pontos de facção montados nelas (v0.21.0). */
  favela: FavelaLayout;
  factionPoints: BuiltPoints;
  /** Balcões da calçada (v0.17.0): lojas de balcão, caixas eletrônicos e ambulantes. */
  counters: readonly Counter[];
  /** Hora do relógio do jogo (0–24). */
  hour(): number;
  /** Acerta o relógio (dormir no esconderijo, v0.20.0). */
  setHour(h: number): void;
  /** Postos de gasolina da cidade (v0.11.1): parado embaixo da cobertura, abastece. */
  postos: readonly PostoSpec[];
  /** Vibra o celular ou o controle (v0.12.1). */
  haptic(e: HapticEvent): void;
  /** Pilotando um avião (v0.15.0) ou um barco (v0.24.0): conta como dentro de um veículo. */
  piloting(): boolean;
  /**
   * Online (v0.33.0): assalto com amigos por perto, o dinheiro é dividido pelo
   * servidor (true: não cai no balcão).
   */
  shareLoot?(loot: number, kind: string, place: string): boolean;
  /** Sai do avião ou do barco (forçado: preso, morto). */
  exitPiloted(force?: boolean): void;
  /** Fuga pelo mar (v0.24.0): fator do alerta sumir, sem a polícia ver (1 = normal). */
  seaEscape(seen: boolean): number;
  /** Crimes na rua sorteados sozinhos (v0.25.0; nos testes, só quando o teste liga). */
  streetEvents: boolean;
  /** Helicóptero da polícia sorteado sozinho com 3 estrelas (v0.26.0; nos testes, só quando o teste liga). */
  policeHeli: boolean;
  /** 0 = dia, 1 = noite (para o holofote). */
  night(): number;
  /** Altura do chão (sem prédios). */
  ground(x: number, z: number): number;
  /** Luz que anda (o holofote do helicóptero), ou null sem a iluminação agrupada. */
  movingLight(name: string): SpotLight | null;
}

/** Explosão de carro: até onde fere quem está a pé (m). */
const BLAST_HURT = 7;
/** Dano no centro da explosão (o jogador tem 100 de vida). */
const BLAST_DAMAGE = 130;
/** Parado embaixo da cobertura por este tempo (s), o frentista enche o tanque. */
const PUMP_WAIT = 1.2;

interface Pickup {
  mesh: Mesh;
  amount: number;
  life: number;
}

/**
 * Sem prédios públicos (não deveria acontecer): a calçada livre mais perto
 * dos pontos da v0.10 (ver `respawn.ts`).
 */
const FALLBACK = { hospital: { x: -40, z: 131 }, preso: { x: 150, z: 206 } } as const;

/** Para onde o jogador foi levado da última vez (hospital, delegacia ou presídio). */
export interface DownTrip {
  reason: "hospital" | "preso";
  kind: CivicSite["kind"] | null;
  name: string;
  cost: number;
  exit: { x: number; y: number; z: number; yaw: number };
}

/**
 * A cidade viva: liga pessoas, trânsito, polícia e o combate do jogador, e
 * transforma o que acontece em crimes (nível de alerta), dinheiro, hospital e
 * prisão. Começa a funcionar quando os personagens terminam de carregar.
 */
/** Vozes de motor para os carros em volta, por perfil de qualidade. */
const TRAFFIC_VOICES: Record<string, number> = { low: 2, medium: 3, high: 4, ultra: 4, cinematic: 4 };

/** Dinheiro de quem começa o jogo. */
export const START_MONEY = 500;

export class CityLife {
  readonly effects: CombatEffects;
  readonly combat: CombatSystem;
  readonly wanted = new Wanted();
  readonly playerCombat: PlayerCombat;
  readonly commerce: Commerce;
  /** Facções nas comunidades (v0.21.0). */
  readonly factions: Factions;
  /** Gente no terminal do aeroporto. */
  readonly terminalCrowd: TerminalCrowd;
  /** Vôlei e pelada nas quadras da areia (v0.23.0). */
  readonly beachSports: BeachSports;
  /** Fumaça, fogo e explosão dos carros (v0.11.1). */
  readonly carFx: CarFx;
  people: PeopleSystem | null = null;
  /** Crimes na rua: assalto e briga perto do jogador (v0.25.0). */
  street: StreetEvents | null = null;
  private lib: CharacterLibrary | null = null;
  traffic: TrafficSystem | null = null;
  police: PoliceSystem | null = null;
  /** Polícia aérea (v0.26.0). */
  heli: PoliceHeli | null = null;
  avatar: PlayerAvatar | null = null;
  private readonly pickups: Pickup[] = [];
  private pickupMat: StandardMaterial | null = null;
  private arrest = 0;
  /** Prisão em andamento (0 a 1; testes). */
  get arrestProgress(): number {
    return this.arrest;
  }
  // som dos carros do trânsito: estado por carro (sem criar objeto por quadro)
  private readonly carSound = new WeakMap<Vehicle, { src: TrafficSource; prev: number }>();
  private readonly audioFeed: TrafficSource[] = [];
  private nextCarSound = 0;
  private down = 0;
  private downReason: "hospital" | "preso" | null = null;
  private statusTimer = 0;
  private lastWanted = -1;
  private lastSeen = false;
  private moneySaved = 0;
  private markers: Array<{ x: number; z: number; kind: string }> | null = null;
  /** Quantos imóveis o jogador tinha quando os ícones foram montados (comprou um: o ícone vira esconderijo). */
  private markersOwned = -1;
  private readonly stationCars: Array<{ site: string; v: Vehicle }> = [];
  /** Ambulâncias paradas nos hospitais (v0.16.0), com o giroflex de cada uma. */
  private readonly ambulances: Array<{ site: string; v: Vehicle; lights: AmbulanceLights; phase: "off" | "a" | "b" }> = [];
  private ambulanceClock = 0;
  /** Calçada de reserva (sem prédios públicos), calculada na primeira vez. */
  private spots: Record<"hospital" | "preso", Spot> | null = null;
  /** Para onde vai (ou foi) o jogador desta vez. */
  private trip: DownTrip | null = null;
  private crashCool = 0;
  private pumpTimer = 0;
  /** Posto onde já abasteceu nesta parada (só abastece de novo depois de sair da cobertura). */
  private pumped: PostoSpec | null = null;
  /** Última ida ao hospital, à delegacia ou ao presídio (testes). */
  get lastTrip(): DownTrip | null {
    return this.trip;
  }

  constructor(private readonly host: CityHost) {
    this.effects = new CombatEffects(host.scene, host.profileLevel);
    this.combat = new CombatSystem(host.physics, this.effects, host.audio, host.bus, () => host.rig.camera.position);
    const saved = storage.load("progresso") as { money?: number } | null;
    this.playerCombat = new PlayerCombat(typeof saved?.money === "number" ? saved.money : START_MONEY);
    this.moneySaved = this.playerCombat.money;
    this.playerCombat.onDown = (r) => this.goDown(r);
    // atingido (soco, tiro, queda, explosão): vibra o celular ou o controle
    this.playerCombat.onHurt = (n) => host.haptic({ kind: "dano", amount: n });
    this.combat.add(this.playerCombat);
    this.wireCrimes();
    this.carFx = new CarFx(host.scene, host.profileLevel);
    this.wireCars();
    this.commerce = new Commerce({
      bus: host.bus,
      interaction: host.interaction,
      places: host.places.places,
      counters: host.counters,
      vehicles: host.vehicles,
      removeVehicle: (v) => host.removeVehicle(v),
      wallet: this.playerCombat,
      wanted: this.wanted,
      profileLevel: host.profileLevel,
      playerFeet: () => this.playerPos(),
      camera: () => {
        const cam = host.rig.camera;
        return { pos: cam.position, dir: cam.getDirection(new Vector3(0, 0, 1)).normalize() };
      },
      hour: () => host.hour(),
      onFoot: () => !host.vehicles.driven && !host.piloting() && !this.downReason && host.isPlaying() && this.playerCombat.alive,
      setOutfit: (i) => this.setOutfit(i),
      dropMoney: (at, amount) => this.dropMoney(at, amount),
      shareLoot: (loot, kind, place) => host.shareLoot?.(loot, kind, place) ?? false,
      currentPlace: () => host.places.current,
      sleep: (hours) => {
        host.setHour(wakeHour(host.hour(), hours));
        this.playerCombat.health = MAX_HEALTH;
      },
      setLocked: (id, on) => host.places.setLocked(id, on),
    });
    this.terminalCrowd = new TerminalCrowd(() => this.playerPos(), host.profileLevel);
    this.beachSports = new BeachSports(host.scene, host.layout.courts, () => this.playerPos(), (m) => host.addShadow(m));
    this.factions = new Factions({
      bus: host.bus,
      interaction: host.interaction,
      built: host.factionPoints,
      favela: host.favela,
      wallet: this.playerCombat,
      playerPos: () => this.playerPos(),
      onFoot: () => !host.vehicles.driven && !host.piloting() && !this.downReason && host.isPlaying() && this.playerCombat.alive,
      armed: () => this.playerCombat.armed && !host.vehicles.driven && !host.piloting(),
      carSpeed: () => Math.abs(host.vehicles.driven?.speed ?? 0),
      playerAlive: () => this.playerCombat.alive,
    });
  }

  /** Troca a roupa do protagonista (loja de roupas): novo corpo com a mesma pose. */
  setOutfit(index: number): void {
    const lib = this.lib;
    if (!lib || !this.avatar) return;
    const old = this.avatar;
    const av = new PlayerAvatar(this.host.scene, lib, playerLook(index));
    for (const m of av.meshes) this.host.addShadow(m);
    av.armed = old.armed;
    this.avatar = av;
    this.host.setAvatar(av);
  }

  /**
   * Onde o jogador está: dirigindo, é o carro (antes era o ponto onde ele
   * entrou no carro, e a cidade em volta do carro ficava vazia: pessoas e
   * atendentes só apareciam perto de onde ele tinha descido a pé).
   */
  playerPos(): Vector3 {
    return this.host.vehicles.driven?.position ?? this.host.player.feet;
  }

  /** Hospital ou delegacia em andamento (a tela escurece e o jogador reaparece lá). */
  /** Novo jogo: dinheiro do começo, banco zerado, garagens vazias e a roupa de antes. */
  resetProgress(): void {
    this.playerCombat.money = START_MONEY;
    this.moneySaved = START_MONEY;
    storage.save("progresso", { money: START_MONEY });
    this.commerce.resetProgress();
    this.factions.resetProgress();
  }

  get downState(): "hospital" | "preso" | null {
    return this.downReason;
  }

  get started(): boolean {
    return !!this.people;
  }

  /** Personagens carregados: corpo do jogador, pedestres, trânsito e polícia. */
  start(lib: CharacterLibrary): void {
    const h = this.host;
    this.lib = lib;
    this.avatar = new PlayerAvatar(h.scene, lib, playerLook(this.commerce.outfit));
    for (const m of this.avatar.meshes) h.addShadow(m);
    h.setAvatar(this.avatar);
    this.people = new PeopleSystem(
      {
        scene: h.scene,
        graph: h.graph,
        layout: h.layout,
        physics: h.physics,
        combat: this.combat,
        blood: this.effects.blood,
        bus: h.bus,
        lib,
        addShadow: (m) => h.addShadow(m),
        playerFeet: () => this.playerPos(),
        playerDriving: () => !!h.vehicles.driven,
        playerVehicleBody: () => h.vehicles.driven?.body ?? null,
        playerArmed: () => this.playerCombat.armed && !h.vehicles.driven && !h.piloting(),
        playerAlive: () => this.playerCombat.alive,
        movingCars: () => this.movingCars(),
        wantedLevel: () => this.wanted.level,
        dropMoney: (at, amount) => this.dropMoney(at, amount),
        arrestProgress: (a) => (this.arrest = Math.min(1, this.arrest + a)),
        nudgePlayer: (dx, dz) => h.player.nudge(dx, dz),
      },
      h.profileLevel,
    );
    this.street = new StreetEvents(
      this.people,
      {
        hour: () => h.hour(),
        playerPos: () => this.playerPos(),
        playerSpeed: () => (h.vehicles.driven ? Math.abs(h.vehicles.driven.speed) : 0),
        wanted: () => this.wanted.level,
        inside: () => !!h.places.current,
        busy: () => !!this.downReason || !h.isPlaying() || h.piloting() || !this.playerCombat.alive,
        toast: (message) => h.bus.emit("ui:toast", { message }),
        dropMoney: (at, amount) => this.dropMoney(at, amount),
        money: () => this.playerCombat.money,
        takeMoney: (amount) => (this.playerCombat.money = Math.max(0, this.playerCombat.money - amount)),
        onFoot: () => !h.vehicles.driven && !h.piloting() && !h.places.current,
        playerDown: () => !!this.downReason || !this.playerCombat.alive,
        giveMoney: (amount) => (this.playerCombat.money += amount),
        cars: {
          pick: (min, max) => {
            const t = this.traffic;
            if (!t) return null;
            const p = this.playerPos();
            const ok = t.cars.filter((c) => {
              const v = c.v;
              if (v.isMoto || c.chase || c.goal || v.driven || v.state !== "inteiro") return false;
              const d = Math.hypot(v.position.x - p.x, v.position.z - p.z);
              return d >= min && d <= max && Math.abs(v.position.y - p.y) < 6;
            });
            return ok.length ? ok[Math.floor(Math.random() * ok.length)]!.v : null;
          },
          stop: (v) => {
            const t = this.traffic;
            if (!t) return;
            // vira um "carro com destino" no próprio lugar: freia e fica parado na faixa
            t.release(v);
            if (t.drive(v, { x: v.position.x, y: v.position.y, z: v.position.z })) t.haltDrive(v);
            else v.setDynamic(true);
          },
          flee: (v, min, max, speedMul) => {
            const t = this.traffic;
            const q = t?.spawnPoint(min, max);
            if (!t || !q) return false;
            t.release(v);
            if (t.drive(v, { x: q.x, y: q.y, z: q.z }, speedMul)) return true;
            v.setDynamic(true);
            return false;
          },
          state: (v) => this.traffic?.driveState(v) ?? "parou",
          resume: (v) => {
            const t = this.traffic;
            if (!t || v.driven) return;
            t.release(v);
            // estragado, fica onde está; inteiro, volta para a rua como um carro qualquer
            const p = v.position;
            const spot = v.state === "inteiro" || v.state === "amassado" ? (t.nearestLane(p.x, p.y, p.z, v.yaw, 30) ?? t.nearestLane(p.x, p.y, p.z, null, 30)) : null;
            if (spot) t.adopt(v, spot, null, 1);
            else v.setDynamic(true);
          },
          park: (v) => {
            this.traffic?.release(v);
            if (!v.driven) v.setDynamic(true);
          },
          playerIn: (v) => h.vehicles.driven === v,
          playerOut: () => h.exitVehicle(true),
        },
      },
      h.bus,
      h.streetEvents,
    );
    // abordagem (v0.36.0): entregar o dinheiro ao assaltante, no botão de usar.
    // O ponto anda com ele (ver holdRefresh, a cada quadro).
    const holdAnchor = this.holdAnchor;
    this.holdRefresh = () => {
      const at = this.street?.holdupPrompt()?.at;
      if (at) {
        holdAnchor.x = at.x;
        holdAnchor.y = at.y;
        holdAnchor.z = at.z;
      } else holdAnchor.y = -999;
    };
    h.interaction.register({
      id: "rua-assaltante",
      position: holdAnchor,
      radius: 4,
      priority: 3,
      getPrompt: () => this.street?.holdupPrompt()?.text ?? null,
      interact: () => {
        this.street?.pay();
        return "";
      },
    });
    this.commerce.attachPeople(this.people);
    this.factions.attachPeople(this.people);
    this.terminalCrowd.attachPeople(this.people);
    this.beachSports.attachPeople(this.people);
    this.traffic = new TrafficSystem(h.graph, h.vehicles, h.profileLevel, {
      playerPos: () => (h.vehicles.driven ? h.vehicles.driven.position : h.player.feet),
      obstacles: () => this.obstacles(),
      horn: (p) => h.audio.hornAt(p.x, p.z),
      viewYaw: () => h.rig.yaw,
    });
    this.police = new PoliceSystem(h.scene, h.vehicles, this.traffic, this.people, this.wanted, h.profileLevel, {
      playerPos: () => (h.vehicles.driven ? h.vehicles.driven.position : h.player.feet),
      // a sirene da polícia tem a vez; sem ela, toca a da ambulância que o jogador dirige
      siren: (at) => h.audio.setSiren(at ?? this.ambulanceSiren()),
      playerCar: () => h.vehicles.driven,
      physics: h.physics,
      camera: () => {
        const cam = h.rig.camera;
        return { pos: cam.position, dir: cam.getDirection(Vector3.Forward()) };
      },
      arrestProgress: (a) => (this.arrest = Math.min(1, this.arrest + a)),
      toast: (message) => h.bus.emit("ui:toast", { message }),
    });
    this.police.hideAtHome = () => this.commerce.inOwnHome();
    this.police.escapeBoost = () => h.seaEscape(false);
    this.heli = new PoliceHeli(
      {
        scene: h.scene,
        physics: h.physics,
        combat: this.combat,
        audio: h.audio,
        playerPos: () => this.playerPos(),
        camera: () => {
          const cam = h.rig.camera;
          return { pos: cam.position, dir: cam.getDirection(Vector3.Forward()), yaw: h.rig.yaw };
        },
        ground: (x, z) => h.ground(x, z),
        night: () => h.night(),
        wanted: () => this.wanted.level,
        inside: () => !!h.places.current,
        toast: (message) => h.bus.emit("ui:toast", { message }),
        addShadow: (m) => h.addShadow(m),
        spotlight: () => h.movingLight("heli-holofote"),
        crashed: (at) => this.planeCrash(at, false),
        downed: () => this.crime("matar_policial", true),
        rnd: () => Math.random(),
      },
      h.policeHeli,
    );
    const heli = this.heli;
    this.police.airSees = () => heli.sees;
    this.carFx.extra = () => heli.fxSources();
    this.parkStationCars();
    this.parkAmbulances();
    // tomar o carro de um motorista do trânsito
    const nearestTraffic = (): Vehicle | null => {
      if (!this.traffic || h.vehicles.driven) return null;
      let best: Vehicle | null = null;
      let bd = 3.4;
      for (const v of this.traffic.all) {
        if (Math.abs(v.speed) > 2.5 || this.street?.jacking(v)) continue;
        const d = Vector3.Distance(v.position, h.player.feet);
        if (d < bd) {
          bd = d;
          best = v;
        }
      }
      return best;
    };
    // o ponto da interação vai junto com o carro mais perto (a escolha do foco
    // só pergunta o texto de quem já está no raio, então ele anda a cada quadro)
    const anchor = this.jackAnchor;
    this.jackRefresh = () => {
      const v = nearestTraffic();
      if (v) {
        anchor.x = v.position.x;
        anchor.y = v.position.y;
        anchor.z = v.position.z;
      } else anchor.y = -999;
    };
    h.interaction.register({
      id: "carro-transito",
      position: anchor,
      radius: 3.4,
      getPrompt: () => {
        const v = nearestTraffic();
        if (!v) {
          anchor.y = -999;
          return null;
        }
        anchor.x = v.position.x;
        anchor.y = v.position.y;
        anchor.z = v.position.z;
        if (this.street?.stolen(v)) return `Tirar o ladrão do ${v.spec.name}`;
        return v.isMoto ? `Tirar o piloto da moto ${v.spec.name}` : `Tirar o motorista do ${v.spec.name}`;
      },
      interact: () => {
        const v = nearestTraffic();
        if (!v || !this.traffic || !this.people) return "";
        // o carro roubado (v0.37.0): tirar o ladrão não é crime; ele desce e foge a pé
        if (this.street?.pullThief(v)) {
          this.traffic.release(v);
          h.enterVehicle(v);
          return `Você tirou o ladrão do ${v.spec.name}`;
        }
        this.traffic.release(v);
        // o motorista desce e foge (na moto, o piloto do trânsito sai de cima dela)
        v.moto?.setRider(false);
        const yaw = v.yaw;
        const at = v.position.add(new Vector3(Math.cos(yaw) * (v.spec.width / 2 + 0.8), 0.1, -Math.sin(yaw) * (v.spec.width / 2 + 0.8)));
        this.people.spawn("pedestre", at, yaw).scare(h.player.feet);
        this.crime("roubo", this.witnessed(h.player.feet, 40));
        h.enterVehicle(v);
        return v.isMoto ? `Você tomou a moto ${v.spec.name}` : `Você tomou o ${v.spec.name}`;
      },
    });
  }

  // ---- crimes e alerta ----

  private witnessed(at: Vector3, radius: number): boolean {
    for (const p of this.people?.people ?? []) {
      // membro de facção não chama a polícia (lei do silêncio)
      if (!p.alive || p.role === "faccao") continue;
      const d = Vector3.Distance(p.feet, at);
      if (d < (p.role === "policial" ? radius * 1.8 : radius)) return true;
    }
    for (const c of this.police?.cars ?? []) if (Vector3.Distance(c.v.position, at) < radius * 1.5) return true;
    return false;
  }

  private crime(kind: Parameters<Wanted["crime"]>[0], witnessed: boolean): void {
    this.wanted.crime(kind, witnessed);
  }

  private wireCrimes(): void {
    const b = this.host.bus;
    // com a arma de um assaltante apontada, atirar é legítima defesa (v0.36.0)
    b.on("combat:shot", ({ x, y, z, byPlayer }) => byPlayer && !this.street?.selfDefense() && this.crime("tiro", this.witnessed(new Vector3(x, y, z), 40)));
    // soco no ladrão que acabou de roubar não é agressão ("pega ladrão", v0.25.0), nem no assaltante
    b.on("combat:melee", ({ x, y, z, byPlayer }) => byPlayer && !this.street?.meleeOnThief(x, z) && this.crime("agressao", this.witnessed(new Vector3(x, y, z), 18)));
    b.on("combat:hurt", ({ id, kind, byPlayer, dead, weapon, x, y, z }) => {
      if (!byPlayer || kind === "jogador") return;
      // ferir o ladrão na fuga não é crime, matar é; o assaltante com a arma apontada, nem matar
      if (this.street && !this.street.hurtIsCrime(id, dead)) return;
      const w = this.witnessed(new Vector3(x, y, z), 45);
      if (kind === "policial") this.crime(dead ? "matar_policial" : "ferir_policial", true);
      else if (dead) this.crime(weapon === "carro" ? "atropelar" : "matar", w);
      else this.crime("ferir", w);
    });
  }

  // ---- carros estragados (v0.11.1) ----

  private wireCars(): void {
    const h = this.host;
    const ev = h.vehicles.events;
    const toast = (message: string) => h.bus.emit("ui:toast", { message });
    // bala no carro: amassa e, com muitos tiros, pega fogo
    this.combat.onBodyHit = (body, _point, byPlayer) => {
      // bala no helicóptero da polícia (v0.26.0)
      if (this.heli?.owns(body)) {
        this.heli.hit(byPlayer);
        return;
      }
      const v = h.vehicles.byBody(body);
      if (!v) return;
      if (byPlayer) v.byPlayer = true;
      v.hurt(BULLET_DAMAGE);
      // bala no carro que o jogador dirige: um tranco leve na mão
      if (v === h.vehicles.driven && !byPlayer) h.haptic({ kind: "dano", amount: 6 });
    };
    ev.hit = (v, jolt) => {
      if (jolt < 3.5) return;
      if (v === h.vehicles.driven) h.haptic({ kind: "batida", jolt });
      if (this.crashCool <= 0) {
        // as duas pontas da batida avisam: um som só
        this.crashCool = 0.15;
        h.audio.crash(jolt, Vector3.Distance(v.position, h.rig.camera.position));
      }
      // quem o jogador acertou dirigindo também conta como estrago dele
      if (v === h.vehicles.driven) {
        for (const o of h.vehicles.vehicles) if (o !== v && Vector3.Distance(o.position, v.position) < (o.spec.length + v.spec.length) / 2 + 1.2) o.byPlayer = true;
      }
    };
    ev.state = (v) => {
      // pegando fogo: o motorista do trânsito larga o carro e sai correndo
      if ((v.state === "fogo" || v.state === "destruido") && this.traffic?.isTraffic(v)) {
        this.traffic.release(v);
        v.letGo();
        v.moto?.setRider(false);
        if (v.state === "fogo" && this.people) {
          const side = v.spec.width / 2 + 0.8;
          const at = v.position.add(new Vector3(Math.cos(v.yaw) * side, 0.1, -Math.sin(v.yaw) * side));
          this.people.spawn("pedestre", at, v.yaw).scare(v.position);
        }
      }
      if (v !== h.vehicles.driven) return;
      if (v.state === "fumaca") toast("O motor está soltando fumaça: leve o carro a uma oficina (O no mapa)");
      else if (v.state === "fogo") toast("O carro pegou fogo! Saia antes que exploda");
    };
    // moto caiu numa batida forte: o piloto é jogado para a frente e se machuca
    ev.fell = (v, jolt) => {
      // piloto do trânsito: cai de cima da moto, machucado, e sai correndo
      if (v.moto?.hasRider) {
        v.moto.setRider(false);
        this.traffic?.release(v);
        if (this.people) {
          const side = 1.2;
          const at = v.position.add(new Vector3(Math.cos(v.yaw) * side, 0.1, -Math.sin(v.yaw) * side));
          this.people.spawn("pedestre", at, v.yaw).scare(v.position);
        }
      }
      if (v === h.vehicles.driven) {
        const speed = Math.abs(v.speed);
        h.exitVehicle(true, Math.min(6, 1.6 + jolt * 0.25));
        this.playerCombat.damage(riderFallDamage(jolt));
        if (this.playerCombat.alive) toast(speed > 1 || jolt > 9 ? "Você caiu da moto!" : "A moto caiu");
      }
    };
    ev.empty = (v) => {
      if (v === h.vehicles.driven) toast("Acabou a gasolina. Procure um posto (C no mapa)");
    };
    ev.exploded = (v) => this.carExploded(v);
  }

  /** Um avião caiu (v0.15.0): explosão, som, tranco; quem estava dentro não escapa e quem está perto se fere. */
  planeCrash(at: Vector3, withPlayer: boolean): void {
    const h = this.host;
    this.carFx.explode(at);
    const heard = Vector3.Distance(at, h.rig.camera.position);
    h.audio.explosion(heard);
    if (heard < 80) h.rig.kick(0.08 * (1 - heard / 80));
    const pc = this.playerCombat;
    if (withPlayer) pc.damage(500);
    else if (!h.vehicles.driven && !h.piloting() && pc.alive) {
      const d = Vector3.Distance(h.player.feet, at);
      if (d < BLAST_HURT * 2) pc.damage(BLAST_DAMAGE * (1 - d / (BLAST_HURT * 2)) + 8);
    }
    for (const t of this.combat.targets.values()) {
      if (t === pc || !t.alive) continue;
      const d = Vector3.Distance(t.feet, at);
      if (d < BLAST_HURT * 2) t.damage(BLAST_DAMAGE * (1 - d / (BLAST_HURT * 2)) + 8, at, { head: false, byPlayer: withPlayer, weapon: "explosao" });
    }
  }

  /** Um carro explodiu: fogo, som, tranco na câmera e quem estiver perto se fere. */
  private carExploded(v: Vehicle): void {
    const h = this.host;
    this.carFx.explode(v.position);
    this.carFx.wrecked(v);
    const heard = Vector3.Distance(v.position, h.rig.camera.position);
    h.audio.explosion(heard);
    if (heard < 45) h.rig.kick(0.06 * (1 - heard / 45));
    const pc = this.playerCombat;
    if (v.driven) {
      // dentro do carro: não tem como escapar
      h.exitVehicle(true);
      pc.damage(500);
    } else if (!h.vehicles.driven && pc.alive) {
      const d = Vector3.Distance(h.player.feet, v.position);
      if (d < BLAST_HURT) pc.damage(BLAST_DAMAGE * (1 - d / BLAST_HURT) + 8);
    }
    for (const t of this.combat.targets.values()) {
      if (t === pc || !t.alive) continue;
      const d = Vector3.Distance(t.feet, v.position);
      if (d < BLAST_HURT) t.damage(BLAST_DAMAGE * (1 - d / BLAST_HURT) + 8, v.position, { head: false, byPlayer: v.byPlayer, weapon: "explosao" });
    }
    if (v.byPlayer) this.crime("explodir", this.witnessed(v.position, 60));
  }

  /** Parado embaixo da cobertura de um posto: enche o tanque e cobra. */
  private fuelStop(dt: number): void {
    const h = this.host;
    const car = h.vehicles.driven;
    const p = car ? postoAt(h.postos, car.position.x, car.position.z) : null;
    if (!car || !p) {
      this.pumpTimer = 0;
      this.pumped = null;
      return;
    }
    if (this.pumped === p) return;
    if (Math.abs(car.speed) > 0.8) {
      this.pumpTimer = 0;
      return;
    }
    this.pumpTimer += dt;
    if (this.pumpTimer < PUMP_WAIT) return;
    this.pumped = p;
    if (car.cond.wrecked || car.state === "fogo") return;
    const pc = this.playerCombat;
    const r = refuel(car.cond, pc.money);
    let message: string;
    if (r.liters > 0) {
      pc.money -= r.paid;
      const full = car.cond.fuel >= car.cond.tank - 0.05;
      message = `${p.name}: ${r.liters.toFixed(1).replace(".", ",")} L por R$ ${r.paid}${full ? " · tanque cheio" : " · o dinheiro só deu para isso"}`;
    } else message = car.cond.fuel >= car.cond.tank - 0.05 ? `${p.name}: o tanque já está cheio` : `${p.name}: sem dinheiro para abastecer`;
    h.bus.emit("ui:toast", { message });
  }

  // ---- mundo para as IAs ----

  /** Motor dos carros do trânsito (e das viaturas) perto de quem ouve. */
  private trafficAudio(dt: number): void {
    const feed = this.audioFeed;
    feed.length = 0;
    if (this.traffic) {
      // trânsito e viaturas dirigindo pela física
      for (const v of [...this.traffic.all, ...(this.police?.drivingCars ?? [])]) {
        if (v.driven) continue;
        let st = this.carSound.get(v);
        if (!st) {
          st = { src: { id: this.nextCarSound++, x: 0, z: 0, rpm: 850, speed: 0, load: 0.1 }, prev: Math.abs(v.speed) };
          this.carSound.set(v, st);
        }
        const sp = Math.abs(v.speed);
        // pé no acelerador estimado pela aceleração (a IA não tem pedal)
        const acc = dt > 0 ? (sp - st.prev) / dt : 0;
        st.prev = sp;
        const target = acc > 0.3 ? 0.55 + Math.min(0.4, acc * 0.12) : acc < -0.6 ? 0 : sp > 1 ? 0.22 : 0.06;
        const s = st.src;
        s.load += (target - s.load) * Math.min(1, dt * 5);
        s.x = v.position.x;
        s.z = v.position.z;
        s.speed = sp;
        s.rpm = v.isMoto ? v.soundRpm : gearAndRpm(v.spec, v.speed).rpm;
        feed.push(s);
      }
    }
    this.host.audio.updateTraffic(dt, feed, TRAFFIC_VOICES[this.host.profileLevel] ?? 3);
  }

  private movingCars(): MovingCar[] {
    const out: MovingCar[] = [];
    for (const v of this.host.vehicles.vehicles) {
      if (Math.abs(v.speed) < 0.5 && !v.ai) continue;
      out.push({ pos: v.position, yaw: v.yaw, speed: v.speed, halfLength: v.spec.length / 2, halfWidth: v.spec.width / 2, byPlayer: v.driven });
    }
    return out;
  }

  private obstacles(): Obstacle[] {
    const h = this.host;
    const out: Obstacle[] = [];
    for (const v of h.vehicles.vehicles) {
      // carros do trânsito se enxergam entre si; a viatura dirigindo pela física e o carro de outro jogador do online são obstáculo
      if (v.ai && !v.pilot && !v.remote) continue;
      out.push({ x: v.position.x, z: v.position.z, y: v.position.y, gap: v.spec.length / 2 + 4.5, isPlayer: v.driven });
    }
    if (!h.vehicles.driven && !h.piloting()) out.push({ x: h.player.feet.x, z: h.player.feet.z, y: h.player.feet.y, gap: 3.2, isPlayer: true });
    // pedestres só contam no asfalto (na calçada, 15 cm acima, não): o trânsito compara a altura
    for (const p of this.people?.people ?? []) {
      if (p.alive) out.push({ x: p.feet.x, z: p.feet.z, y: p.feet.y, gap: 3.2, isPlayer: false, onRoad: true });
    }
    return out;
  }

  // ---- dinheiro no chão ----

  private dropMoney(at: Vector3, amount: number): void {
    if (!this.pickupMat) {
      const m = new StandardMaterial("dinheiro", this.host.scene);
      m.diffuseColor = new Color3(0.2, 0.7, 0.35);
      m.emissiveColor = new Color3(0.05, 0.25, 0.1);
      this.pickupMat = m;
    }
    const mesh = CreateBox("dinheiro", { width: 0.22, height: 0.06, depth: 0.12 }, this.host.scene);
    mesh.material = this.pickupMat;
    mesh.position.set(at.x + (Math.random() - 0.5) * 0.6, at.y + 0.25, at.z + (Math.random() - 0.5) * 0.6);
    mesh.isPickable = false;
    this.pickups.push({ mesh, amount, life: 60 });
  }

  private updatePickups(dt: number): void {
    const feet = this.host.player.feet;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]!;
      p.life -= dt;
      p.mesh.rotation.y += dt * 2.5;
      p.mesh.position.y += Math.sin(performance.now() / 250) * 0.002;
      const near = !this.host.vehicles.driven && !this.host.piloting() && Vector3.Distance(p.mesh.position, feet.add(new Vector3(0, 0.25, 0))) < 1.2;
      if (near || p.life <= 0) {
        if (near) {
          this.playerCombat.money += p.amount;
          this.host.bus.emit("ui:toast", { message: `+ R$ ${p.amount}` });
        }
        p.mesh.dispose();
        this.pickups.splice(i, 1);
      }
    }
  }

  // ---- hospital e prisão ----

  private goDown(reason: "hospital" | "preso"): void {
    if (this.downReason) return;
    this.downReason = reason;
    this.down = 3.2;
    // o hospital mais perto de onde caiu; preso, a delegacia mais perto ou,
    // com alerta alto, o presídio
    this.trip = this.planTrip(reason, this.host.player.feet.x, this.host.player.feet.z, this.wanted.level);
    if (reason === "hospital") this.avatar?.die();
    this.host.bus.emit("player:down", { reason, cost: Math.min(this.trip.cost, this.playerCombat.money), place: this.trip.name, kind: this.trip.kind ?? (reason === "hospital" ? "hospital" : "delegacia") });
  }

  /**
   * Uma viatura parada em cada delegacia: no pátio da frente (bairros) ou na
   * vaga livre da rua em frente (cidade).
   */
  private parkStationCars(): void {
    const h = this.host;
    if (!this.police) return;
    const curb = parkingSpots(h.layout);
    for (const s of h.civic) {
      if (s.kind !== "delegacia") continue;
      // de frente para o meio do pátio: virada para a divisa, batia no prédio
      // vizinho quando ele era colado (Hospital do Cais na v0.17.0)
      let at = stationCarSpot(s, true);
      if (!at) {
        const free = curb
          .filter((p) => Math.abs(p.z - s.exit.z) < 7 && Math.abs(p.x - s.exit.x) < s.w / 2 + 4)
          .sort((a, b) => Math.abs(a.x - s.exit.x) - Math.abs(b.x - s.exit.x))
          .find((p) => h.vehicles.vehicles.every((v) => Math.hypot(v.position.x - p.x, v.position.z - p.z) > 5.5));
        at = free ? { x: free.x, y: 0, z: free.z, yaw: free.yaw } : null;
      }
      if (!at) continue;
      const v = this.police.parked(new Vector3(at.x, at.y, at.z), at.yaw);
      h.registerVehicle(v);
      this.stationCars.push({ site: s.name, v });
    }
  }

  /**
   * Uma ambulância parada em cada hospital (v0.16.0): no pátio, de lado para a
   * fachada e de frente para o meio do pátio, fora da marquise do
   * pronto-socorro; sem pátio (na cidade), na
   * vaga livre da rua em frente. Dá para entrar e dirigir; o giroflex pisca
   * e a sirene toca enquanto o jogador dirige.
   */
  private parkAmbulances(): void {
    const h = this.host;
    const curb = parkingSpots(h.layout);
    const livery = new AmbulanceLivery(h.scene);
    for (const s of h.civic) {
      if (s.kind !== "hospital") continue;
      // de frente para o meio do pátio: virada para a divisa, batia no prédio
      // vizinho quando ele era colado (Hospital do Cais na v0.17.0)
      let at = stationCarSpot(s, true);
      if (!at) {
        // vaga da calçada em frente; as vagas ficam de um lado só da rua, então
        // pode ser a do outro lado (Hospital da Orla desde a v0.20.0: 8,4 m)
        const near = curb
          .filter((p) => Math.abs(p.z - s.exit.z) < 10 && Math.abs(p.x - s.exit.x) < s.w / 2 + 4)
          .sort((a, b) => Math.abs(a.x - s.exit.x) - Math.abs(b.x - s.exit.x));
        const blockers = (p: { x: number; z: number }) => h.vehicles.vehicles.filter((v) => Math.hypot(v.position.x - p.x, v.position.z - p.z) <= 6.5);
        let spot = near.find((p) => blockers(p).length === 0);
        // vaga do hospital ocupada por carro comum estacionado: o carro sai e a
        // ambulância fica (antes o hospital ficava sem ambulância, conforme o
        // sorteio dos carros parados)
        if (!spot && near[0]) {
          const parked = blockers(near[0]);
          if (parked.every((v) => /^v\d+$/.test(v.id) && !v.driven)) {
            for (const v of parked) h.removeVehicle(v);
            spot = near[0];
          }
        }
        at = spot ? { x: spot.x, y: 0, z: spot.z, yaw: spot.yaw } : null;
      }
      if (!at) continue;
      const v = h.vehicles.spawn(AMBULANCE, AMBULANCE_WHITE, new Vector3(at.x, at.y, at.z), at.yaw);
      const lights = livery.apply(v);
      h.registerVehicle(v);
      this.ambulances.push({ site: s.name, v, lights, phase: "off" });
    }
  }

  /** Giroflex das ambulâncias: pisca só na que o jogador dirige (e apaga se pegar fogo). */
  private updateAmbulances(dt: number): void {
    this.ambulanceClock += dt;
    for (const a of this.ambulances) {
      const on = a.v.driven && a.v.state !== "fogo" && a.v.state !== "destruido";
      const phase = on ? ambulancePhase(this.ambulanceClock) : "off";
      if (phase === a.phase) continue;
      a.phase = phase;
      setAmbulanceLights(a.lights, phase);
    }
  }

  /** Onde toca a sirene da ambulância (a que o jogador dirige), ou null. */
  private ambulanceSiren(): Vector3 | null {
    for (const a of this.ambulances) if (a.v.driven && a.v.state !== "fogo" && a.v.state !== "destruido") return a.v.position;
    return null;
  }

  /** Ambulâncias paradas nos hospitais (testes). */
  get parkedAmbulances(): Array<{ site: string; x: number; y: number; z: number; yaw: number; driven: boolean; present: boolean; lights: "off" | "a" | "b"; spec: string }> {
    return this.ambulances.map((a) => ({
      site: a.site,
      x: a.v.position.x,
      y: a.v.position.y,
      z: a.v.position.z,
      yaw: a.v.yaw,
      driven: a.v.driven,
      present: this.host.vehicles.vehicles.includes(a.v),
      lights: a.phase,
      spec: a.v.spec.id,
    }));
  }

  /** Viaturas paradas nas delegacias (testes). */
  get parkedPolice(): Array<{ site: string; x: number; y: number; z: number; driven: boolean; present: boolean }> {
    return this.stationCars.map((c) => ({ site: c.site, x: c.v.position.x, y: c.v.position.y, z: c.v.position.z, driven: c.v.driven, present: this.host.vehicles.vehicles.includes(c.v) }));
  }

  /** Testes: derruba o jogador agora (como se a vida zerasse ou a polícia o prendesse). */
  forceDown(reason: "hospital" | "preso"): void {
    this.goDown(reason);
  }

  /** Para onde vai quem cai ferido ou é preso em (x, z) com `stars` estrelas. */
  planTrip(reason: "hospital" | "preso", x: number, z: number, stars: number): DownTrip {
    const kind = reason === "hospital" ? "hospital" : arrestKind(stars);
    const site = nearestCivic(this.host.civic, kind, x, z);
    if (site) return { reason, kind: site.kind, name: site.name, cost: CIVIC_COST[site.kind], exit: { ...site.exit } };
    const at = this.respawnSpot(reason);
    return { reason, kind: null, name: reason === "hospital" ? "Hospital" : "Delegacia", cost: CIVIC_COST[reason === "hospital" ? "hospital" : "delegacia"], exit: { x: at.x, y: 0.15, z: at.z, yaw: at.yaw } };
  }

  private finishDown(): void {
    const h = this.host;
    const reason = this.downReason!;
    const trip = this.trip ?? this.planTrip(reason, h.player.feet.x, h.player.feet.z, 0);
    const at = trip.exit;
    if (h.vehicles.driven) h.exitVehicle(true);
    if (h.piloting()) h.exitPiloted(true);
    const pc = this.playerCombat;
    pc.money = Math.max(0, pc.money - trip.cost);
    if (trip.kind === "presidio") {
      // presídio: toda a munição fica apreendida (a pistola fica sem bala até comprar mais no clube de tiro)
      pc.reserve = 0;
      pc.ammo = 0;
      pc.weapon = WEAPONS.punhos;
    } else if (reason === "preso") {
      // delegacia: perde a munição de reserva
      pc.reserve = 0;
      pc.ammo = Math.min(pc.ammo, 6);
    }
    pc.respawn();
    this.wanted.clear();
    this.arrest = 0;
    h.player.teleport(new Vector3(at.x, at.y + 0.05, at.z), at.yaw);
    h.rig.yaw = at.yaw;
    this.avatar?.revive();
    this.downReason = null;
    const msg =
      trip.kind === "presidio"
        ? `${trip.name}: advogado de R$ ${trip.cost} e toda a munição apreendida`
        : reason === "hospital"
          ? `${trip.name}: conta de R$ ${trip.cost}`
          : `${trip.name}: fiança de R$ ${trip.cost} e munição de reserva apreendida`;
    h.bus.emit("ui:toast", { message: msg });
  }

  /** Calçada livre de reserva perto dos pontos da v0.10 (sem prédios públicos). */
  respawnSpot(reason: "hospital" | "preso"): Spot {
    if (!this.spots) {
      const blocked = this.host.layout.buildings.map((b) => b.rect);
      this.spots = { hospital: safeSpot(this.host.graph, blocked, FALLBACK.hospital.x, FALLBACK.hospital.z), preso: safeSpot(this.host.graph, blocked, FALLBACK.preso.x, FALLBACK.preso.z) };
    }
    return this.spots[reason];
  }

  // ---- online: tiro entre jogadores (v0.30.0) ----

  /** Pés do jogador, se está a pé e de pé (o carro de um amigo pode passar por cima). */
  footing(): Vector3 | null {
    const h = this.host;
    if (this.downReason || !this.playerCombat.alive || h.vehicles.driven || h.piloting()) return null;
    return h.player.feet;
  }

  /**
   * Outro jogador do online acertou este (tiro, soco ou carro): o dano passa
   * pelo colete, como qualquer outro, e cair leva ao hospital. Só a pé, de pé
   * e fora das cenas da história (`open`); devolve se aplicou.
   */
  friendHurt(damage: number, from: Vector3, weapon: "pistola" | "punhos" | "carro", head: boolean, open: boolean): boolean {
    const h = this.host;
    const pc = this.playerCombat;
    const feet = this.footing();
    if (!open || !feet || damage <= 0) return false;
    const at = feet.add(new Vector3(0, head ? 1.62 : weapon === "punhos" ? 1.55 : 1.2, 0));
    const dir = at.subtract(from);
    dir.y = 0;
    if (dir.lengthSquared() < 1e-4) dir.set(0, 0, 1);
    dir.normalize();
    pc.damage(damage);
    if (weapon === "punhos") {
      this.effects.blood.punch(at, dir, feet.y);
      h.audio.punch();
    } else this.effects.blood.wound(at, dir, feet.y, head ? 1.25 : 1);
    h.rig.kick(weapon === "carro" ? 0.05 : 0.015);
    return true;
  }

  // ---- combate do jogador ----

  /** O jogador está mirando com a pistola (o jogo deixa o passo mais lento e vira o corpo para a mira). */
  get aiming(): boolean {
    return this.playerCombat.aiming;
  }

  private playerActions(): void {
    const h = this.host;
    const pc = this.playerCombat;
    const av = this.avatar;
    const i = h.input;
    // nadando não dá para usar arma nem dar soco
    if (!av || this.downReason || h.player.swimming) {
      pc.aiming = false;
      h.rig.setAiming(false);
      return;
    }
    if (i.consumePressed("weapon")) {
      pc.nextWeapon();
      h.bus.emit("ui:toast", { message: pc.weapon.name });
    }
    if (i.consumePressed("reload") && pc.reload()) av.reload();
    pc.aiming = pc.armed && (i.isHeld("aim") || (h.isTouch && i.isHeld("fire")));
    h.rig.setAiming(pc.aiming);
    av.armed = pc.armed;
    av.aiming = pc.aiming;
    av.aimPitch = h.rig.pitch;
    const fire = i.consumePressed("fire");
    if (!fire) return;
    if (pc.weapon.id === "punhos") {
      av.punch(pc.punchSide);
      pc.punch(this.combat, av.yaw);
      return;
    }
    if (!pc.canFire()) {
      if (pc.ammo === 0 && pc.reload()) av.reload();
      return;
    }
    const cam = h.rig.camera;
    const fwd = cam.getDirection(new Vector3(0, 0, 1)).normalize();
    // começa à frente do jogador (não acerta o que está entre a câmera e ele)
    const chest = h.player.feet.add(new Vector3(0, 1.45, 0));
    const ahead = Math.max(0.3, Vector3.Dot(chest.subtract(cam.position), fwd));
    const origin = cam.position.add(fwd.scale(ahead));
    let dir = fwd;
    // ajuda de mira (toque e controle): o alvo mais perto do centro da tela
    if (h.isTouch || i.lastDevice === "gamepad") {
      let best = h.isTouch ? 0.24 : 0.14;
      for (const t of this.combat.targets.values()) {
        if (!t.alive || t.id === pc.id) continue;
        const to = t.feet.add(new Vector3(0, t.height * 0.7, 0)).subtract(origin);
        const d = to.length();
        if (d > 45) continue;
        const ang = Math.acos(Math.min(1, Vector3.Dot(to.scale(1 / d), fwd)));
        if (ang < best) {
          best = ang;
          dir = to.scale(1 / d);
        }
      }
    }
    const muzzle = av.pistol.getAbsolutePosition().add(av.pistol.getDirection(new Vector3(0, 0, 1)).scale(0.18));
    if (pc.shoot(this.combat, origin, dir, muzzle, h.player.horizontalSpeed > 0.5)) {
      av.shoot();
      h.rig.kick(pc.aiming ? 0.012 : 0.02);
    }
  }

  /** Um quadro da cidade (só com o jogo rodando). */
  /** Ponto da interação "tomar o carro" do trânsito (segue o carro parado mais perto). */
  private readonly jackAnchor = { x: 0, y: -999, z: 0 };
  private jackRefresh: () => void = () => {};
  private readonly holdAnchor = new Vector3(0, -999, 0);
  private holdRefresh: () => void = () => {};

  update(dt: number): void {
    const h = this.host;
    const pc = this.playerCombat;
    pc.update(dt);
    // alvo do jogador: no carro, as balas acertam o carro
    if (h.vehicles.driven || h.piloting()) pc.feet.set(0, -500, 0);
    else pc.feet.copyFrom(h.player.feet);
    if (this.downReason) {
      this.down -= dt;
      if (this.down <= 0) this.finishDown();
    } else if (!h.vehicles.driven && !h.piloting() && h.isPlaying()) {
      this.playerActions();
    } else {
      pc.aiming = false;
      h.rig.setAiming(false);
    }
    // prisão: o policial precisa ficar encostado; se o jogador escapa, o progresso cai.
    // Confere antes de descontar: a polícia soma no fim do quadro (até 1), e
    // descontando primeiro a conta nunca chegava a 1 (a prisão nunca acontecia).
    if (this.arrest >= 1 && !this.downReason) this.goDown("preso");
    this.arrest = Math.max(0, this.arrest - dt * 0.25);
    this.people?.update(dt);
    this.street?.update(dt);
    this.traffic?.update(dt);
    this.jackRefresh();
    this.holdRefresh();
    // o helicóptero antes da polícia: o que ele vê já conta neste quadro
    this.heli?.update(dt);
    this.police?.update(dt);
    this.updateAmbulances(dt);
    this.trafficAudio(dt);
    this.effects.update(dt);
    this.crashCool -= dt;
    this.carFx.update(dt, h.vehicles.vehicles, h.rig.camera.position);
    this.fuelStop(dt);
    this.updatePickups(dt);
    this.commerce.update(dt);
    this.factions.update(dt);
    this.terminalCrowd.update(dt);
    this.beachSports.update(dt);
    // carro do jogador bateu num carro do trânsito: a IA larga e a física assume.
    // Moto do trânsito atingida (pelo jogador ou por uma viatura perseguindo):
    // o piloto vai ao chão (senão a moto, movida pela IA, seria um muro na rua)
    const mine = h.vehicles.driven;
    if (this.traffic) {
      for (const hitter of h.vehicles.vehicles) {
        if (!hitter.dynamic || (hitter !== mine && !hitter.pilot)) continue;
        for (const v of this.traffic.all) {
          if (v === hitter || (hitter !== mine && !v.isMoto)) continue;
          // moto é estreita: confere o contato de verdade (passar do lado, na outra faixa, não derruba)
          const hit = v.isMoto ? touching(hitter, v) : Vector3.Distance(v.position, hitter.position) < (v.spec.length + hitter.spec.length) / 2 + 0.3;
          if (hit && Math.abs(hitter.speed - v.speed) > 3) {
            this.traffic.release(v);
            v.setDynamic(true);
            if (v.isMoto) v.fall(FALL_JOLT);
          }
        }
      }
    }
    // painel
    this.statusTimer -= dt;
    if (this.statusTimer <= 0) {
      this.statusTimer = 0.1;
      h.bus.emit("player:status", { health: pc.health, armor: pc.armor, money: pc.money, weapon: pc.weapon.name, ammo: pc.ammo, reserve: pc.reserve, aiming: pc.aiming });
    }
    const seen = this.police?.seen ?? false;
    if (this.wanted.level !== this.lastWanted || seen !== this.lastSeen) {
      this.lastWanted = this.wanted.level;
      this.lastSeen = seen;
      h.bus.emit("wanted:changed", { level: this.wanted.level, seen });
    }
    if (pc.money !== this.moneySaved) {
      this.moneySaved = pc.money;
      storage.save("progresso", { money: pc.money });
    }
  }

  /** Dados do minimapa. */
  minimap(): {
    police: Array<{ x: number; z: number }>;
    cars: Array<{ x: number; z: number }>;
    places: Array<{ x: number; z: number; kind: string }>;
    /** Crime na rua acontecendo: o ladrão fugindo, a briga (v0.25.0). */
    street: Array<{ x: number; z: number }>;
    /** Helicóptero da polícia no ar (v0.26.0). */
    heli: { x: number; z: number; yaw: number } | null;
  } {
    // comprou um imóvel ou um ponto de facção mudou de dono: refaz os ícones
    const version = this.commerce.homes.size * 1000 + this.factions.version;
    if (this.markersOwned !== version) {
      this.markersOwned = version;
      this.markers = null;
    }
    return {
      // lojas e, junto, os prédios públicos (hospital, delegacia, presídio) na porta
      places: (this.markers ??= [
        ...this.commerce.markers(),
        ...this.host.civic.map((c) => ({ x: c.exit.x, z: c.exit.z, kind: c.kind })),
        ...this.factions.markers(),
        ...this.host.postos.map((p) => {
          const c = canopyRect(p);
          return { x: c.cx, z: c.cz, kind: "posto" };
        }),
        // barcos (v0.24.0): marina do Cais e colônia de pescadores
        { x: PIER.x, z: (PIER.z0 + PIER.z1) / 2, kind: "barcos" },
        { x: COLONIA.x, z: COLONIA.z, kind: "barcos" },
      ]),
      police: [...(this.police?.cars.map((c) => ({ x: c.v.position.x, z: c.v.position.z })) ?? []), ...(this.people?.people.filter((p) => p.role === "policial" && p.alive).map((p) => ({ x: p.feet.x, z: p.feet.z })) ?? [])],
      cars: this.traffic?.all.map((v) => ({ x: v.position.x, z: v.position.z })) ?? [],
      street: this.street?.markers() ?? [],
      heli: this.heli?.marker() ?? null,
    };
  }
}
