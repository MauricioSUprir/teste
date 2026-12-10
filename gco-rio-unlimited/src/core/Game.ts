import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { EventBus } from "./EventBus";
import type { CameraMode, GameEvents, GameState } from "./events";
import { DEFAULT_SETTINGS, type Settings, sanitizeSettings } from "./settings";
import { storage } from "../platform/storage";
import { downgradeAfterCrash, lastSessionCrashed, sessionClosed, sessionForget, sessionOpen } from "../platform/crashGuard";
import { type DeviceInfo, detectDevice } from "../platform/capabilities";
import { Input } from "../platform/input/Input";
import { Haptics } from "../platform/haptics";
import { createEngine } from "../render/createEngine";
import { PROFILES, type QualityProfile, minRenderScaleFor, pickDefaultQuality, pixelRatioCap, profileFor } from "../render/quality";
import { Environment } from "../render/Environment";
import { PostFx } from "../render/PostFx";
import { Climate } from "../render/Climate";
import { WEATHER_UNIFORMS } from "../render/weatherMaterials";
import { GRIME_STATE, setGrimeGround } from "../render/grimeMaterials";
import { LightGlows } from "../render/lightGlows";
import { BASE_GRADE, type Grade, gradeAt, mixGrade } from "../render/grading";
import { WEATHER_KINDS, type WeatherKind, advanceHour } from "../world/sky-time";
import { smoothstep } from "./math";
import { DynamicResolution } from "../render/DynamicResolution";
import { TextureLibrary } from "../render/TextureLibrary";
import { FIXED_STEP, MASK, StaticCollision, initPhysics } from "../physics/Physics";
import { createOrlaLayout, type OrlaLayout } from "../world/orla/layout";
import { buildOrla, type BuiltOrla } from "../world/orla/buildOrla";
import { PlayerController } from "../character/PlayerController";
import { Avatar } from "../character/Avatar";
import { CameraRig } from "../character/CameraRig";
import { InteractionSystem } from "../interaction/Interaction";
import { buy } from "../city/commerceRules";
import { AmbientAudio } from "../audio/AmbientAudio";
import { FrameStats } from "../debug/FrameStats";
import { Benchmark } from "../debug/Benchmark";
import { buildReport } from "../debug/report";
import { errorLines, logError, watchEngineErrors } from "../platform/errors";
import { RenderWatchdog, describeSetup, frameLooksBlank, type RenderSetup } from "../render/RenderWatchdog";
import { LoadTimer } from "./LoadTimer";
import { VehicleSystem } from "../vehicles/VehicleSystem";
import { enginePower } from "../vehicles/condition";
import { Vehicle } from "../vehicles/Vehicle";
import { addFavelaWalkways, buildRoadGraph, parkingSpots, type RoadGraph } from "../world/roads";
import { WEAPONS } from "../combat/ballistics";
import { canopyRect } from "../world/orla/postoArea";
import type { BeachActivity } from "../npc/beach";
import { SEA_LIMIT_Z, WATER_Y, seaSurfaceAt, waterDepthAt } from "../world/orla/sea";
import { MAP_LIMITS, lagoaDepthAt, lagoaSurfaceAt } from "../world/regiao/plano";
import { type Aircraft, AircraftSystem } from "../air/AircraftSystem";
import { type Boat, BoatSystem } from "../sea/BoatSystem";
import { type BoatInput, type BoatWorld, IDLE as BOAT_IDLE, boatSpecById, boatSpeed, floatingState } from "../sea/boat";
import { pilotSeat } from "../sea/boatModel";
import { AI_BOAT_ROUTES, BOAT_SPOTS, pierSolid, seaEscapeBoost } from "../sea/marina";
import { coastRockAt } from "../world/orla/coastRocks";
import { AirTraffic, type TrafficPhase, playerNearRunway } from "../air/AirTraffic";
import { ALBATROZ, BEMTEVI, FRAGATA, GARCA, type FlightInput, type FlightWorld, parkedState } from "../air/flight";
import { AEROPORTO, airsideRects } from "../world/regiao/aeroporto";
import { CityLife, START_MONEY } from "../city/CityLife";
import { MISSIONS } from "../story/book";
import { Story } from "../story/Story";
import { ORLA_HALF_LENGTH, sandHeightAt } from "../world/orla/layout";
import { pointAtLength } from "../world/regiao/spline";
import { addRegionRoads, addRegionWalkways } from "../world/regiao/rotas";
import { sample as sampleTrafficPath } from "../traffic/Traffic";
import { RoutePlanner } from "../world/route";
import { Guide, type GuideDest, type GuideView, WAYPOINT_REACHED } from "../world/guide";
import { type PlaceSpec, doorWorld, serviceWorld, toWorld, worldYaw } from "../world/places/places";
import type { PlayerAvatar } from "../player/PlayerAvatar";
import { poseRider } from "../player/riderPose";
import { type ChatLine, DEFAULT_ONLINE_URL, Online } from "../net/Online";
import { FLAG, type NetState, type NetVehicle } from "../net/protocol";
import { RIDE_MAX_SPEED, RIDE_REACH } from "../net/ride";
import type { Character, CharacterLibrary } from "../characters/CharacterLibrary";
import { PRAIA } from "../world/orla/praia";

export interface GameOptions {
  canvas: HTMLCanvasElement;
  params: URLSearchParams;
  onProgress: (fraction: number, text: string) => void;
}

const EYE_STAND = 1.64;
const EYE_CROUCH = 1.08;
/** Nadando: olhos pouco acima da água. */
const EYE_SWIM = 1.62;

/**
 * Raiz de composição: cria e conecta os módulos. A lógica de cada sistema
 * fica no próprio módulo; aqui só existe a "fiação" e o laço principal.
 */
/**
 * Onde fica a origem do corpo (os pés) em relação ao quadril, sentado na moto
 * com a animação de dirigir: medido no jogo (o quadril cai em cima do banco).
 */
const RIDE_OFFSET = new Vector3(0, -1.0, 0.1);
/** Até onde (z) os barcos vão mar adentro (a malha do mar acaba em −1540). */
const BOAT_SEA_Z0 = -1400;

export class Game {
  readonly bus = new EventBus<GameEvents>();
  state: GameState = "loading";
  settings: Settings;
  readonly device: DeviceInfo;
  /** Vibração no celular e no controle (v0.12.1). */
  private haptics!: Haptics;
  readonly testMode: boolean;
  /** Aviso da tela de início: a página tinha caído e a qualidade baixou (ou modo seguro). */
  readonly crashNotice: string | null = null;
  /** Marca a sessão como aberta/fechada (ver crashGuard). Desligado nos testes, a não ser com ?guarda=1. */
  private readonly crashGuard: boolean;

  engine!: AbstractEngine;
  rendererKind = "";
  scene!: Scene;
  physics!: PhysicsEngine;
  profile!: QualityProfile;
  env!: Environment;
  post!: PostFx;
  rig!: CameraRig;
  player!: PlayerController;
  avatar!: Avatar | PlayerAvatar;
  graph!: RoadGraph;
  city!: CityLife;
  story!: Story;
  input!: Input;
  layout!: OrlaLayout;
  orla!: BuiltOrla;
  textures!: TextureLibrary;
  vehicles!: VehicleSystem;
  /** Aviões pilotáveis do aeroporto (v0.15.0). */
  aircraft!: AircraftSystem;
  /** Barcos e lanchas (v0.24.0): marina, colônia e os da IA. */
  boats!: BoatSystem;
  /** Aviões da IA do aeroporto grande. */
  traffic!: AirTraffic;
  /** Testes: comando do avião no lugar do teclado. */
  private flightOverride: FlightInput | null = null;
  private boatOverride: BoatInput | null = null;
  /** Personagens (carregados em segundo plano depois da tela de título). */
  characters: CharacterLibrary | null = null;
  /** Online (v0.28.0): criado quando o jogador abre o menu Online. */
  online: Online | null = null;
  /**
   * Carona (v0.32.0): o aviso "Pegar carona com …" no carro de amigo mais
   * perto. Um só, que vai para o carro da vez a cada quadro a pé.
   */
  private readonly rideOffer: {
    id: string;
    radius: number;
    priority: number;
    position: { x: number; y: number; z: number };
    target: { id: number; name: string } | null;
    getPrompt(): string | null;
    interact(): string;
  } = {
    id: "carona",
    radius: RIDE_REACH,
    priority: 1,
    position: { x: 0, y: -999, z: 0 },
    target: null,
    getPrompt: () => (this.rideOffer.target ? `Pegar carona com ${this.rideOffer.target.name}` : null),
    interact: () => this.startRide(),
  };
  private charactersPromise: Promise<CharacterLibrary | null> = Promise.resolve(null);
  /** Pessoas montadas pela vitrine dos testes. */
  private readonly vitrine: Character[] = [];
  private vehicleHudAt = 0;
  readonly interaction = new InteractionSystem();
  readonly audio = new AmbientAudio();
  readonly frameStats = new FrameStats(600);
  /** Cor do bairro: a atual, a de onde a câmera está e quando foi medida. */
  private gradeNow: Grade = { ...BASE_GRADE };
  private gradeTarget: Grade = { ...BASE_GRADE };
  private gradeTimer = 0;
  private readonly gradePos = { x: 0, z: 0 };
  private dynRes!: DynamicResolution;
  private renderScale = 1;
  /** Altura do corpo do jogador, suavizada nos degraus. */
  private avatarY = 0;
  /** Painel de balcão aberto: o aviso mostra como fechar/confirmar. */
  private panelPrompt: string | null = null;
  private lastPrompt: string | null = null;
  private benchmark: Benchmark | null = null;
  private benchmarkDone: ((report: string) => void) | null = null;
  private pausedAt = 0;
  /** Guia: rota até o destino (ponto marcado no mapa, alvo da missão ou próximo contato). */
  guide!: Guide;
  /** O que o guia mostra agora (null: sem destino). */
  guideView: GuideView | null = null;
  /** Ponto marcado pelo jogador no mapa grande. */
  waypoint: { x: number; z: number } | null = null;
  /** Mapa grande aberto (o jogo fica em pausa por baixo). */
  mapOpen = false;
  readonly loadTimer = new LoadTimer();
  /** Texturas e efeitos gráficos prontos (o botão Jogar libera). */
  ready = false;
  /**
   * Vigia da imagem: percebe quando a cena 3D não aparece (ex.: um efeito que
   * a placa de vídeo do aparelho não desenha) e tenta um plano B sozinho.
   */
  readonly watchdog = new RenderWatchdog({
    apply: (s, n) => this.applyRenderFallback(s, n),
    recovered: (s) => this.renderRecovered(s),
    gaveUp: (tried) => this.renderGaveUp(tried),
  });
  /** O que o vigia da imagem fez nesta sessão (vai para o relatório). */
  private renderNotes: string[] = [];
  /** Só nos testes: erro proposital na atualização do jogo. */
  private testFailUpdate = false;
  private watchClock = 0;
  private readyPromise: Promise<void> = Promise.resolve();
  /** Clima (chuva, nuvens, vento, relâmpagos). */
  climate!: Climate;
  /** Hora do relógio do jogo (a luz é atualizada a cada meio segundo). */
  private clockHour = 9;
  private clockApplyAt = 0;
  private probeAt = 0;
  /** Nos testes o relógio fica parado (a não ser com ?relogio=1). */
  private clockFrozen = false;
  /** Farol do carro dirigido (luz de verdade, ilumina a rua à noite). */
  private headlight: SpotLight | null = null;
  private stepDist = 0;
  /** Câmera fixa usada só pelos testes para fotografar o cenário. */
  private photo: { pos: Vector3; target: Vector3; live: boolean } | null = null;

  private constructor(private readonly opts: GameOptions) {
    this.testMode = opts.params.get("test") === "1";
    this.settings = sanitizeSettings(storage.load("settings"));
    this.device = detectDevice();
    this.crashGuard = !this.testMode || opts.params.get("guarda") === "1";
    if (opts.params.get("seguro") === "1") {
      // modo seguro (?seguro=1): configurações gráficas de fábrica, no Baixo
      this.settings = { ...this.settings, quality: "low", postFx: DEFAULT_SETTINGS.postFx, renderScale: 1, dynamicResolution: true, renderer: "auto" };
      storage.save("settings", this.settings);
      sessionForget();
      this.crashNotice = "Modo seguro: a qualidade gráfica voltou para Baixo. Dá para trocar em Configurações.";
    } else if (this.crashGuard) {
      const crash = lastSessionCrashed();
      if (crash) {
        const d = downgradeAfterCrash(crash.level, crash.postFx, pickDefaultQuality(this.device));
        if (d) {
          const fx = d.postFx !== this.settings.postFx;
          this.settings = { ...this.settings, quality: d.quality, postFx: d.postFx };
          storage.save("settings", this.settings);
          this.crashNotice =
            `O jogo fechou sozinho da última vez, provavelmente por falta de memória no ${PROFILES[crash.level].label}. ` +
            `A qualidade voltou para ${PROFILES[d.level].label}${d.quality === "auto" ? " (automática)" : ""}${fx ? " e os efeitos de imagem ficaram mais leves" : ""}.`;
        }
        sessionForget();
      }
    }
    const q = opts.params.get("quality");
    if (q && q in PROFILES) this.settings.quality = q as Settings["quality"];
    const r = opts.params.get("renderer");
    if (r === "webgl2" || r === "webgpu") this.settings.renderer = r;
    if (opts.params.get("dynres") === "0") this.settings.dynamicResolution = false;
  }

  static async create(opts: GameOptions): Promise<Game> {
    const g = new Game(opts);
    await g.init();
    return g;
  }

  private async init(): Promise<void> {
    const { canvas, onProgress } = this.opts;
    onProgress(0.05, "Preparando o motor gráfico");
    this.loadTimer.mark("início");
    const { engine, kind } = await createEngine(canvas, this.settings.renderer, this.testMode && this.opts.params.get("pdb") !== "0");
    this.engine = engine;
    this.rendererKind = kind;
    watchEngineErrors(engine);
    this.loadTimer.mark("motor");
    this.profile = this.resolveProfile();
    this.markSession();
    if (this.crashGuard) {
      // a página saiu da tela do jeito normal: não conta como queda
      window.addEventListener("pagehide", () => sessionClosed());
      document.addEventListener("visibilitychange", () => (document.hidden ? sessionClosed() : this.markSession()));
    }

    const scene = new Scene(engine);
    scene.skipPointerMovePicking = true;
    scene.autoClear = true;
    this.scene = scene;

    // a física termina de baixar/iniciar em paralelo com a montagem da cidade
    const physicsReady = initPhysics(scene);

    this.layout = createOrlaLayout(2026);
    const sp = this.layout.spawn;
    this.rig = new CameraRig(scene, this.settings.cameraMode, sp.yaw);
    this.env = new Environment(scene, this.rig.camera, this.profile);
    this.env.setHour(Number(this.opts.params.get("hora") ?? 9));
    this.clockHour = this.env.hour;
    this.clockFrozen = this.testMode && this.opts.params.get("relogio") !== "1";
    // clima: começa com céu limpo (no modo automático muda depois de alguns
    // minutos); nos testes fica fixo, a não ser que a URL peça (?clima=chuva)
    const pedido = this.opts.params.get("clima");
    const wanted: WeatherKind | "auto" =
      pedido === "auto" || WEATHER_KINDS.includes(pedido as WeatherKind) ? (pedido as WeatherKind | "auto") : this.testMode ? "limpo" : this.settings.weather;
    this.climate = new Climate(scene, this.env, this.profile, { auto: wanted === "auto", start: wanted === "auto" ? "limpo" : wanted, seed: Date.now() });
    this.loadTimer.mark("céu e luz");

    onProgress(0.4, "Construindo a orla");
    await nextFrame();
    const collision = new StaticCollision(scene);
    // texturas fotográficas: 1024 px no PC (Alto+) e 512 px nos demais perfis
    this.textures = new TextureLibrary(scene, !["low", "medium"].includes(this.profile.level));
    this.loadTimer.mark("espera");
    this.orla = buildOrla(scene, this.layout, collision, this.profile, this.textures, this.loadTimer);
    for (const m of this.orla.shadowCasters) this.env.addShadowCaster(m);
    // sujeira nas paredes: a umidade do rodapé precisa saber onde fica o chão
    setGrimeGround(scene, (x, z) => this.groundAt(x, z));
    this.loadTimer.mark("sujeira");
    if (this.env.sky.atmosphere) await this.env.sky.atmosphere.preloadMaterialPluginShaderIncludesAsync();
    this.loadTimer.mark("atmosfera");

    onProgress(0.62, "Ligando a física");
    this.physics = await physicsReady;
    this.rig.physics = this.physics;
    this.loadTimer.mark("física");
    collision.build();
    this.loadTimer.mark("colisão");

    onProgress(0.7, "Criando o protagonista");
    await nextFrame();
    this.player = new PlayerController(scene, new Vector3(sp.x, 0.15, sp.z), sp.yaw);
    // mar e a Lagoa das Garças (v0.13.0): nada nos dois
    const ground = this.orla.region.height;
    this.player.water = {
      depth: (x, z) => Math.max(waterDepthAt(x, z), lagoaDepthAt(x, z, ground)),
      surface: (x, z) => Math.max(seaSurfaceAt(x, z), lagoaSurfaceAt(x, z)),
    };
    this.avatar = new Avatar(scene);
    this.avatar.yaw = sp.yaw;
    for (const m of this.avatar.meshes) this.env.addShadowCaster(m);

    // carros estacionados pela cidade (dirigíveis)
    this.vehicles = new VehicleSystem(scene, this.physics, this.profile, parkingSpots(this.layout), this.layout.seed);
    for (const m of this.vehicles.shadowCasters) this.env.addShadowCaster(m);
    for (const v of this.vehicles.vehicles) this.registerVehicle(v);
    // aviões pilotáveis: o jatinho e o avião de linha no pátio, o monomotor e o
    // bimotor na frente dos hangares
    {
      const A = AEROPORTO;
      const h = A.hangars[0]!;
      this.aircraft = new AircraftSystem(
        scene,
        this.physics,
        this.flightWorld(),
        [
          { spec: ALBATROZ, x: A.playerStand.x, z: A.playerStand.z, yaw: A.playerStand.yaw },
          { spec: BEMTEVI, x: (h.x0 + h.x1) / 2, z: h.z0 - 16, yaw: Math.PI },
          { spec: GARCA, x: A.twinStand.x, z: A.twinStand.z, yaw: A.twinStand.yaw },
          { spec: FRAGATA, x: A.linerStand.x, z: A.linerStand.z, yaw: A.linerStand.yaw },
        ],
        A.floor,
        // as paredes invisíveis do limite (até 400 m de altura) são para quem anda e dirige
        (p) => p.x <= MAP_LIMITS.x0 + 2 || p.x >= MAP_LIMITS.x1 - 2 || p.z >= MAP_LIMITS.z1 - 2 || p.z <= SEA_LIMIT_Z + 2,
      );
      for (const m of this.aircraft.shadowCasters) this.env.addShadowCaster(m);
      for (const a of this.aircraft.planes) this.registerAircraft(a);
      this.aircraft.onCrash = (a, reason) => this.planeCrashed(a, reason);
      // aviões da IA: saem dos portões, decolam, dão a volta pelo mar e pousam
      this.traffic = new AirTraffic(scene);
      for (const m of this.traffic.shadowCasters) this.env.addShadowCaster(m);
    }
    // barcos (v0.24.0): na marina do Cais Velho, na colônia de pescadores e os da IA ao largo
    this.boats = new BoatSystem(scene, this.boatWorld(), BOAT_SPOTS(), AI_BOAT_ROUTES);
    for (const m of this.boats.shadowCasters) this.env.addShadowCaster(m);
    for (const b of this.boats.boats) this.registerBoat(b);
    // barcos da história (v0.27.0): entram e saem durante o jogo
    this.boats.onAdded = (b) => {
      for (const m of b.model.meshes) this.env.addShadowCaster(m);
      this.registerBoat(b);
    };
    this.boats.onRemoved = (b) => {
      for (const m of b.model.meshes) this.env.removeShadowCaster(m);
      this.interaction.unregister(b.id);
    };
    this.boats.onHit = (b, speed) => {
      if (b !== this.boats.driven) return;
      this.haptics.play({ kind: "batida", jolt: speed });
      this.audio.crash(speed, 0);
    };
    this.boats.onSink = (b) => this.boatSunk(b);
    this.boats.onEvent = (b, e) => {
      if (b !== this.boats.driven) return;
      if (e.kind === "encalhou") this.bus.emit("ui:toast", { message: "Encalhou: dê ré (S) para sair do raso" });
      else if (e.kind === "limite") this.boatLimitToast();
    };
    this.graph = buildRoadGraph(this.layout);
    addFavelaWalkways(this.graph, this.orla.favela);
    // estradas, via expressa e ruas dos bairros: trânsito, polícia, pedestres e minimapa
    addRegionRoads(this.graph, this.orla.region.net);
    addRegionWalkways(this.graph, this.orla.region.net);
    this.guide = new Guide(new RoutePlanner(this.graph));
    if (this.profile.level !== "low") {
      // criado já aceso (intensidade zero de dia): ligar e desligar a luz
      // recompilaria os materiais da cena inteira
      const h = new SpotLight("farol", Vector3.Zero(), new Vector3(0, -0.1, 1), 1.05, 3, scene);
      h.diffuse = new Color3(1, 0.93, 0.8);
      h.specular = h.diffuse;
      h.intensity = 0;
      h.range = 70;
      this.headlight = h;
    }

    for (const k of this.orla.kiosks) {
      this.interaction.register({
        id: k.id,
        position: k.position,
        radius: 2.6,
        getPrompt: () => `Tomar uma água de coco no ${k.name} (R$ 7)`,
        interact: () => {
          // mesma regra das lojas: paga e recupera um pouco de vida
          const pc = this.city.playerCombat;
          const w = { money: pc.money, health: pc.health, armor: pc.armor, reserve: pc.reserve, outfit: this.city.commerce.outfit };
          const r = buy(w, { id: "coco", name: "Água de coco geladinha", price: 7, health: 10 });
          if (!r.ok) return `${k.name}: ${r.message} (água de coco, R$ 7)`;
          pc.money = w.money;
          pc.health = w.health;
          return `${k.name}: ${r.message}`;
        },
      });
    }

    this.input = new Input(canvas);
    this.haptics = new Haptics(() => this.input.lastDevice, this.device.isTouch);
    this.haptics.enabled = this.settings.vibration;
    this.input.allowUnlockedMouse = this.testMode;
    this.city = new CityLife({
      scene,
      physics: this.physics,
      layout: this.layout,
      graph: this.graph,
      vehicles: this.vehicles,
      removeVehicle: (v) => {
        this.vehicles.remove(v);
        this.interaction.unregister(`carro-${v.id}`);
      },
      input: this.input,
      rig: this.rig,
      player: this.player,
      audio: this.audio,
      bus: this.bus,
      interaction: this.interaction,
      profileLevel: this.profile.level,
      isTouch: this.device.isTouch,
      addShadow: (m) => this.env.addShadowCaster(m),
      // numa cena de conversa o jogador não briga nem atira
      isPlaying: () => this.state === "playing" && !this.story?.inScene,
      enterVehicle: (v) => this.enterVehicle(v),
      // `thrown`: caiu da moto (antes ficava pelo caminho e o piloto saía de lado, como se descesse)
      exitVehicle: (force, thrown) => this.exitVehicle(force, thrown),
      setAvatar: (a) => this.swapAvatar(a),
      places: this.orla.places,
      civic: this.orla.civic,
      favela: this.orla.favela,
      factionPoints: this.orla.factionPoints,
      counters: this.orla.counters,
      postos: this.orla.variety.postos,
      registerVehicle: (v) => this.registerVehicle(v),
      hour: () => this.clockHour,
      setHour: (h) => this.setHour(h),
      haptic: (e) => this.haptics.play(e),
      // de carona no carro de um amigo conta como pilotando (nem a pé, nem dirigindo)
      piloting: () => !!this.aircraft.driven || !!this.boats.driven || !!this.online?.ride,
      shareLoot: (loot, kind, place) => this.online?.shareLoot(loot, kind, place) ?? false,
      exitPiloted: (force) => {
        this.exitAircraft(force);
        this.exitBoat(force);
        this.exitRide(true);
      },
      seaEscape: (seen) => {
        const b = this.boats.driven;
        return seaEscapeBoost(!!b, b ? waterDepthAt(b.state.x, b.state.z) : 0, seen);
      },
      // nos testes de ponta a ponta os crimes na rua só acontecem quando o teste pede (?rua=1 liga o sorteio)
      streetEvents: !this.testMode || this.opts.params.get("rua") === "1",
      // helicóptero da polícia: nos testes só com ?heli=1 (ou quando o teste liga)
      policeHeli: !this.testMode || this.opts.params.get("heli") === "1",
      night: () => this.orla.lights.nightLevel,
      ground: (x, z) => this.groundAt(x, z),
      // holofote do helicóptero: 0,64 rad de abertura, até 40 m (o máximo do agrupamento), luz branca quente
      movingLight: (name) => this.orla.lights.addMoving(name, 0.64, 40, new Color3(1, 0.96, 0.86)),
    });
    // carros que a cidade pôs agora (os guardados na garagem) também dão para entrar
    for (const v of this.vehicles.vehicles) this.registerVehicle(v);
    this.story = new Story({
      scene,
      bus: this.bus,
      interaction: this.interaction,
      places: this.orla.places.places,
      kiosks: this.layout.kiosks,
      parking: parkingSpots(this.layout),
      vehicles: this.vehicles,
      registerVehicle: (v) => this.registerVehicle(v),
      removeVehicle: (v) => {
        this.vehicles.remove(v);
        this.interaction.unregister(`carro-${v.id}`);
      },
      people: () => this.city.people,
      wallet: this.city.playerCombat,
      wanted: () => this.city.wanted.level,
      raiseWanted: (n) => this.city.wanted.raise(n),
      lots: this.orla.districtLots,
      down: () => this.city.downState,
      playerFeet: () => this.player.feet,
      playerYaw: () => this.rig.yaw,
      groundAt: (x, z) => this.groundAt(x, z),
      lineClear: (a, b) => this.lineClear(a, b),
      boats: {
        add: (spec, color, x, z, yaw, flee) => {
          const sp = boatSpecById(spec);
          if (!sp) return null;
          const route = flee ? { id: `historia-${spec}`, spec: sp, hull: color, points: flee.points, throttle: flee.throttle, once: true, bold: true } : null;
          const b = this.boats.add(sp, color, x, z, yaw, route);
          // quem foge não afunda com as batidas (senão "fugiria" afundado)
          if (route) b.tough = true;
          return b;
        },
        remove: (b) => this.boats.remove(b),
        driven: () => this.boats.driven,
        halt: (b) => this.boats.halt(b),
        escaped: (b) => this.boats.escaped(b),
        alive: (b) => !b.sunk && this.boats.all.includes(b),
      },
      hideout: {
        sleep: () => this.city.commerce.sleepHideout(),
        stash: (anchor) => this.city.commerce.openHideoutStash(anchor),
      },
      drive: {
        start: (v, goal, speed) => !!this.city.traffic?.drive(v, { x: goal.x, y: this.groundAt(goal.x, goal.z), z: goal.z }, speed),
        state: (v) => this.city.traffic?.driveState(v) ?? "parou",
        halt: (v) => this.city.traffic?.haltDrive(v),
        park: (v) => {
          // quem dirigia some com o carro parado: vira um carro qualquer (dá para entrar)
          this.city.traffic?.release(v);
          v.setDynamic(true);
        },
        warp: (v) => !!this.city.traffic?.warpDrive(v),
      },
      hour: () => this.clockHour,
      planes: {
        find: (spec, x, z, r) => {
          let best: Aircraft | null = null;
          let bd = r;
          for (const a of this.aircraft.planes) {
            const d = Math.hypot(a.position.x - x, a.position.z - z);
            if (a.spec.id === spec && !a.crashed && a !== this.aircraft.driven && d <= bd) {
              bd = d;
              best = a;
            }
          }
          if (best) return best;
          // o da vaga foi largado longe ou caiu: volta inteiro para ela
          for (const a of this.aircraft.planes) if (a.spec.id === spec && Math.hypot(a.home.x - x, a.home.z - z) <= r && this.aircraft.bringHome(a)) return a;
          return null;
        },
        driven: () => this.aircraft.driven,
        alive: (a) => !a.crashed,
        altitude: (a) => a.altitude(this.aircraft.world),
      },
      policeLivery: (v) => this.city.police?.paint(v),
    });
    this.input.sensitivity = this.settings.mouseSensitivity;
    this.input.invertY = this.settings.invertY;

    this.post = new PostFx(scene, this.rig.camera);
    this.applyPost();
    this.climate.onWet = (wet) => this.post.setWet(wet);
    this.syncDaylight();
    this.dynRes = new DynamicResolution(this.profile.targetFps, minRenderScaleFor(this.profile, this.device.isMobile), 1);
    this.applyRenderScale();

    this.loadTimer.mark("personagem e efeitos");
    onProgress(0.9, "Abrindo a orla");
    this.loadTimer.mark("tela de título");
    // As texturas terminam de chegar e os efeitos gráficos são compilados com
    // a tela de título já aberta: o jogador vê a orla se formando ao fundo.
    this.readyPromise = scene.whenReadyAsync().then(() => {
      this.ready = true;
      this.watchdog.start(this.renderSetup);
      this.loadTimer.mark("texturas e shaders");
      this.bus.emit("game:ready", {});
      // pessoas chegam depois: não atrasam a entrada no jogo
      this.charactersPromise = import("../characters/CharacterLibrary")
        .then(({ CharacterLibrary }) => CharacterLibrary.load(scene))
        .then((lib) => {
          this.characters = lib;
          if (this.opts.params.get("cidade") !== "0") this.city.start(lib);
          this.loadTimer.mark("pessoas");
          this.bus.emit("characters:ready", {});
          return lib;
        })
        .catch((e: unknown) => {
          console.warn("Personagens não carregaram:", e);
          return null;
        });
    });

    // Um erro numa parte do jogo não para o desenho da cena: fica registrado
    // (relatório e aviso na tela) e o resto continua. Antes, um erro aqui
    // parava o quadro inteiro sem aviso.
    scene.onBeforeStepObservable.add(() => {
      try {
        this.fixedUpdate(FIXED_STEP);
      } catch (e) {
        logError("física do jogo", e, true);
      }
    });
    scene.onBeforeRenderObservable.add(() => {
      try {
        this.lateUpdate(Math.min(engine.getDeltaTime() / 1000, 0.1));
      } catch (e) {
        logError("atualização do jogo", e, true);
      }
    });
    scene.onAfterRenderObservable.add(() => this.watchFrame());
    // piloto de moto: encaixa o corpo na moto depois que a animação do quadro foi aplicada
    scene.onAfterAnimationsObservable.add(() => {
      try {
        this.poseMotoRider();
        this.online?.poseRiders();
      } catch (e) {
        logError("pose do piloto", e, true);
      }
    });
    engine.runRenderLoop(() => {
      this.fitCanvas();
      // até os gráficos ficarem prontos não desenhamos a cena: desenhar ao
      // mesmo tempo que compila os efeitos atrasa as duas coisas
      if (!this.ready) return;
      try {
        this.input.poll(Math.min(engine.getDeltaTime() / 1000, 0.1));
        this.handleGlobalInput();
        scene.render();
      } catch (e) {
        logError("desenho do quadro", e, true);
      }
    });
    window.addEventListener("resize", () => this.fitCanvas(true));
    window.addEventListener("orientationchange", () => this.fitCanvas(true));
    window.visualViewport?.addEventListener("resize", () => this.fitCanvas(true));
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement !== canvas && this.state === "playing" && !this.device.isTouch) this.pause();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") this.pause();
    });
    this.setState("title");
    onProgress(1, "Pronto");
  }

  // ------------------------------------------------------------------ laço

  private fixedUpdate(dt: number): void {
    if (this.state !== "playing") return;
    this.simSeconds += dt;
    const i = this.input;
    const car = this.vehicles.driven;
    const scene = this.story.inScene;
    if (car) {
      const d = i.getDrive();
      if (scene) this.vehicles.setDriveInput({ throttle: 0, steer: 0, handbrake: true });
      else this.vehicles.setDriveInput({ throttle: d.throttle, steer: d.steer, handbrake: i.isHeld("jump") });
      this.vehicles.fixedStep(dt, this.player.feet);
      return;
    }
    const plane = this.aircraft.driven;
    if (plane) {
      const f = i.getFlight(plane.state.onGround);
      const cmd: FlightInput = this.flightOverride ?? (scene ? { throttle: 0, pitch: 0, roll: 0, yaw: 0, brake: true } : { ...f, brake: i.isHeld("jump") });
      this.aircraft.fixedStep(dt, cmd);
      // o jogador vai junto (cidade, mapa e carregamento por pedaços seguem o avião)
      if (this.aircraft.driven) this.player.teleport(plane.position);
      this.vehicles.fixedStep(dt, this.player.feet);
      return;
    }
    const boat = this.boats.driven;
    if (boat) {
      const d = i.getDrive();
      this.boats.fixedStep(dt, this.boatOverride ?? (scene ? BOAT_IDLE : { throttle: d.throttle, steer: d.steer }));
      // o jogador vai junto (cidade, mapa e carregamento por pedaços seguem o barco)
      if (this.boats.driven) this.player.teleport(boat.position);
      this.vehicles.fixedStep(dt, this.player.feet);
      return;
    }
    if (this.online?.ride) {
      // de carona: o jogador vai junto com o carro do amigo (cidade, mapa e carregamento por pedaços seguem o carro)
      const rc = this.online.rideCar();
      if (rc) this.player.teleport(rc.position);
      this.vehicles.fixedStep(dt, this.player.feet);
      return;
    }
    this.vehicles.fixedStep(dt, this.player.feet);
    // a pé (o carro pode ter sumido sem passar pela saída: garagem, prisão)
    this.player.setDriving(false);
    const aiming = this.city.aiming;
    // cena de conversa: o jogador fica parado (as teclas não andam nem pulam)
    const mv = scene ? { x: 0, y: 0 } : i.getMove();
    const jumped = i.consumePressed("jump");
    // na abertura, Espaço (A no controle) pula o sobrevoo inteiro
    if (jumped && this.story.inPrologue) this.story.skipPrologue();
    const jump = jumped && !scene;
    const crouch = i.consumePressed("crouch") && !scene;
    this.player.fixedStep(dt, {
      move: aiming ? { x: mv.x * 0.45, y: mv.y * 0.45 } : mv,
      sprint: i.isHeld("sprint") && !aiming && !scene,
      jump,
      crouchToggle: crouch,
      walkToggle: i.consumePressed("walk"),
      yaw: this.rig.yaw,
    });
  }

  /**
   * Cor do bairro (v0.29.0): a gradação de cor segue a câmera e muda devagar
   * ao passar de um bairro para outro; num salto (teleporte, foto) muda na hora.
   */
  private updateGrade(dt: number): void {
    const cam = this.scene.activeCamera?.globalPosition;
    if (!cam) return;
    const jump = Math.abs(cam.x - this.gradePos.x) + Math.abs(cam.z - this.gradePos.z) > 80;
    this.gradeTimer -= dt;
    if (this.gradeTimer <= 0 || jump) {
      this.gradeTimer = 0.25;
      this.gradePos.x = cam.x;
      this.gradePos.z = cam.z;
      this.gradeTarget = gradeAt(cam.x, cam.z);
    }
    const next = jump ? this.gradeTarget : mixGrade(this.gradeNow, this.gradeTarget, Math.min(1, dt * 1.2));
    const g = this.gradeNow;
    const moved = Math.abs(next.saturation - g.saturation) + Math.abs(next.shadowsDensity - g.shadowsDensity) + Math.abs(next.highlightsDensity - g.highlightsDensity) + Math.abs(next.shadowsHue - g.shadowsHue) * 0.1 + Math.abs(next.highlightsHue - g.highlightsHue) * 0.1;
    if (moved < 0.01) return;
    this.gradeNow = next;
    this.post.setGrade(next);
  }

  private lateUpdate(dt: number): void {
    const frameMs = this.engine.getDeltaTime();
    this.frameStats.push(frameMs);
    this.orla.update(dt);
    // lojas: portas, móveis por perto e o olho que se adapta ao entrar
    const carNow = this.vehicles?.driven ?? null;
    const here = this.photo ? this.photo.pos : carNow ? carNow.position : this.player.feet;
    this.orla.places.update(dt, here, carNow ? carNow.position : null);
    this.post.setIndoor(this.orla.places.indoor);
    this.updateGrade(dt);
    this.aircraft?.update(dt, here);
    this.boats?.update(dt, here);
    if (this.traffic) {
      const who = this.aircraft.driven?.position ?? this.vehicles.driven?.position ?? this.player.feet;
      this.traffic.update(dt, playerNearRunway(who.x, who.y, who.z));
      // ronco do avião da IA mais perto (a 1,5 km já não se ouve)
      const cam = this.rig.camera.position;
      const n = this.state === "playing" && !this.photo ? this.traffic.nearest(cam.x, cam.y, cam.z) : null;
      this.audio.updateAirTraffic(n ? Math.max(0, 1 - n.d / 1500) ** 1.5 : 0, n?.power ?? 0);
    }
    this.env.update(dt);
    // online: os outros jogadores andam (e este manda a posição) até com o jogo em pausa
    this.online?.update(dt);
    const strike = this.climate.update(dt, this.rig.camera, this.state === "playing" || this.state === "title");
    if (strike) this.audio.thunder(strike.distance);
    if (this.state === "playing") this.tickClock(dt);

    if (this.state === "benchmark" && this.benchmark) {
      this.benchmark.update(dt, frameMs, this.rig.camera);
      if (this.benchmark.done) this.finishBenchmark();
      return;
    }

    if (this.photo) {
      if (this.photo.live) {
        this.vehicles.update(dt);
        if (this.state === "playing") this.city.update(dt);
      }
      const cam = this.rig.camera;
      cam.position.copyFrom(this.photo.pos);
      const dir = this.photo.target.subtract(this.photo.pos).normalize();
      cam.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
      return;
    }

    const playing = this.state === "playing";
    if (this.testFailUpdate) throw new Error("falha de teste na atualização");
    const look = playing ? this.input.takeLook() : { x: 0, y: 0 };
    this.vehicles.update(dt);
    if (playing) {
      this.city.update(dt);
      this.story.update(dt);
      this.updateGuide(dt);
    }
    if (this.vehicles.driven) {
      this.driveUpdate(dt, look, playing);
      if (this.settings.dynamicResolution && this.dynRes.update(frameMs, dt)) this.applyRenderScale();
      return;
    }
    if (this.aircraft.driven) {
      this.flyUpdate(dt, look, playing);
      if (this.settings.dynamicResolution && this.dynRes.update(frameMs, dt)) this.applyRenderScale();
      return;
    }
    if (this.boats.driven) {
      this.boatUpdate(dt, look, playing);
      if (this.settings.dynamicResolution && this.dynRes.update(frameMs, dt)) this.applyRenderScale();
      return;
    }
    if (this.online?.ride) {
      this.rideUpdate(dt, look, playing);
      if (this.settings.dynamicResolution && this.dynRes.update(frameMs, dt)) this.applyRenderScale();
      return;
    }
    const feet = this.player.feet;
    this.rig.update(dt, look, {
      feet,
      eyeHeight: this.player.crouched ? EYE_CROUCH : this.player.swimming ? EYE_SWIM : EYE_STAND,
      sprinting: this.player.sprinting,
    });
    this.sceneCamera(dt);
    // a câmera não mergulha: fica sempre um pouco acima da superfície do mar
    const camPos = this.rig.camera.position;
    const sea = Math.max(seaSurfaceAt(camPos.x, camPos.z), lagoaSurfaceAt(camPos.x, camPos.z));
    if (camPos.y < sea + 0.3) camPos.y = sea + 0.3;
    const fp = this.rig.firstPersonAmount;
    this.avatar.setVisible(fp < 0.6 || this.story.inScene);
    // degrau pequeno (meio-fio): o corpo sobe suave em vez de saltar num quadro
    const dy = feet.y - this.avatarY;
    this.avatarY = this.player.grounded && Math.abs(dy) < 0.45 ? this.avatarY + dy * Math.min(1, dt * 16) : feet.y;
    this.avatar.root.position.set(feet.x, this.avatarY, feet.z);
    const moving = this.player.horizontalSpeed > 0.3;
    this.avatar.update(
      dt,
      { speed: this.player.horizontalSpeed, grounded: this.player.grounded, crouched: this.player.crouched, verticalSpeed: this.player.verticalSpeed, swimming: this.player.swimming },
      this.story.faceYaw() ?? (fp > 0.5 || this.city.aiming ? this.rig.yaw : !moving ? this.avatar.yaw : this.player.heading),
    );

    if (playing) {
      const fwd = { x: Math.sin(this.rig.yaw), z: Math.cos(this.rig.yaw) };
      const shop = this.city.commerce;
      const menu = this.input.takeMenu();
      if (this.story.talking) {
        // conversa: E/Usar passa a fala ou confirma a escolha; números e setas escolhem
        this.story.menuInput(menu);
        if (this.lastPrompt !== null) {
          this.lastPrompt = null;
          this.bus.emit("interaction:focus", { prompt: null });
        }
        if (this.input.consumePressed("interact")) this.story.skipLine();
      } else if (shop.panelOpen) {
        // balcão aberto: números/direcional escolhem; E (ou Usar) fecha; no controle, X confirma
        const pad = this.input.lastDevice === "gamepad";
        const want = pad ? "Confirmar" : "Fechar";
        if (this.panelPrompt !== want) {
          this.panelPrompt = want;
          this.bus.emit("interaction:focus", { prompt: want });
        }
        shop.panelInput(menu, this.input.consumePressed("interact"), pad);
      } else {
        const wasPanel = this.panelPrompt !== null;
        this.panelPrompt = null;
        // carona: o aviso vai para o carro de amigo mais perto
        this.placeRideOffer(feet);
        // o texto do aviso pode mudar sem mudar o alvo (ex.: carro chegou ao elevador da oficina)
        this.interaction.update(feet, fwd);
        const text = this.interaction.focused?.getPrompt() ?? null;
        if (text !== this.lastPrompt || wasPanel) {
          this.lastPrompt = text;
          this.bus.emit("interaction:focus", { prompt: text });
        }
        // numa conversa da história, E/Usar passa a fala
        if (this.input.consumePressed("interact") && !this.story.skipLine()) {
          const r = this.interaction.interact();
          if (r) {
            this.bus.emit("interaction:performed", r);
            if (r.message) this.bus.emit("ui:toast", { message: r.message });
          }
        }
      }
      if (this.input.consumePressed("camera")) this.setCameraMode(this.rig.toggle());
    }

    this.audio.setListener(camPos.x, camPos.z, this.rig.yaw);
    const distWater = Math.max(0, feet.z - this.layout.strips.waterEdge);
    const nearRoad = feet.z > 5 && feet.z < 40 ? 1 : 0.3;
    this.audio.update(dt, distWater, nearRoad);
    if (playing) {
      this.natureAudio(feet.z);
      // passos: um a cada passada (mais longa correndo)
      const sp = this.player.horizontalSpeed;
      const inWater = this.player.swimming || this.player.waterDepth > 0.12;
      // espuma em volta do corpo: nadando sempre um pouco, mais forte com braçadas; andando n'água, ao mover as pernas
      const sw = WEATHER_UNIFORMS.swimmer;
      const foam = this.player.swimming
        ? 0.3 + 0.6 * Math.min(1, sp / 2.7)
        : this.player.waterDepth > 0.2
          ? 0.55 * Math.min(1, sp / 3) * Math.min(1, this.player.waterDepth / 0.6)
          : 0;
      sw[0] = feet.x;
      sw[1] = feet.z;
      sw[2] += (foam - sw[2]) * Math.min(1, dt * 4);
      if ((this.player.grounded || this.player.swimming) && sp > 0.4) {
        this.stepDist += sp * dt;
        const stride = this.player.swimming ? 1.1 : sp > 4.5 ? 1.3 : sp > 2.4 ? 0.98 : 0.74;
        if (this.stepDist >= stride) {
          this.stepDist = 0;
          this.audio.footstep(inWater ? "agua" : feet.z < -0.3 ? "areia" : "duro", sp, this.climate.params.wet);
        }
      }
    }

    if (this.settings.dynamicResolution && this.dynRes.update(frameMs, dt)) this.applyRenderScale();
  }

  /**
   * Cena de conversa (ou abertura da história): a câmera da história vale por
   * cima da câmera do jogo, com transição suave na entrada e na saída.
   */
  private sceneCamera(dt: number): void {
    const cam = this.rig.camera;
    const dir = cam.getDirection(Vector3.Forward());
    const game = { pos: { x: cam.position.x, y: cam.position.y, z: cam.position.z }, target: { x: cam.position.x + dir.x * 4, y: cam.position.y + dir.y * 4, z: cam.position.z + dir.z * 4 }, fov: this.rig.isPortrait ? cam.fov / 1.7 : cam.fov };
    const shot = this.story.camera(dt, game);
    if (!shot) return;
    cam.position.set(shot.pos.x, shot.pos.y, shot.pos.z);
    // conversa: se uma parede fica entre a câmera e os dois, a câmera chega para
    // a frente dela (a abertura sobrevoa a cidade e não passa por isso)
    if (!this.story.inPrologue) {
      const to = new Vector3(shot.target.x, shot.target.y, shot.target.z);
      const hit = this.physics.raycast(to, cam.position, { collideWith: MASK.world });
      if (hit.hasHit) {
        const back = cam.position.subtract(to);
        const d = Math.max(0.6, Vector3.Distance(to, hit.hitPointWorld) - 0.3);
        cam.position.copyFrom(to.add(back.normalize().scale(d)));
      }
    }
    const dx = shot.target.x - shot.pos.x;
    const dy = shot.target.y - shot.pos.y;
    const dz = shot.target.z - shot.pos.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    cam.rotation.set(-Math.asin(dy / len), Math.atan2(dx, dz), 0);
    // celular em pé: o campo de visão é medido na horizontal (abre mais para caber os dois)
    cam.fov = this.rig.isPortrait ? Math.min(1.35, shot.fov * 1.7) : shot.fov;
    cam.minZ = 0.1;
  }

  /** Nada do cenário (paredes, prédios, chão) entre os dois pontos, nos dois sentidos. */
  private lineClear(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    const from = new Vector3(a.x, a.y, a.z);
    const to = new Vector3(b.x, b.y, b.z);
    const mask = { collideWith: MASK.world };
    return !this.physics.raycast(from, to, mask).hasHit && !this.physics.raycast(to, from, mask).hasHit;
  }

  /** Troca o boneco de cápsulas pelo corpo com esqueleto (quando os personagens carregam). */
  // ------------------------------------------------------------------ online

  /** Endereço do servidor do online: o do site; nos testes (ou numa máquina local), ?online=ws://… troca. */
  private onlineUrl(): string {
    const q = this.opts.params.get("online");
    if (q && /^wss?:\/\/[^\s]+$/i.test(q) && (this.testMode || /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(q))) return q;
    const env = import.meta.env.VITE_ONLINE_URL as string | undefined;
    return env && /^wss?:\/\//i.test(env) ? env : DEFAULT_ONLINE_URL;
  }

  /** O online (criado na primeira vez que o menu Online abre). */
  openOnline(): Online {
    if (this.online) return this.online;
    this.online = new Online(
      {
        scene: this.scene,
        characters: () => this.characters,
        vehicles: this.vehicles,
        claim: (v) => this.claimLocal(v),
        netState: () => this.netState(),
        eye: () => this.rig.camera.position,
        applyWorld: (h, w) => this.applyRoomWorld(h, w),
        restoreWorld: () => {
          this.climate.set(this.settings.weather);
          this.syncDaylight();
        },
        toast: (message) => this.bus.emit("ui:toast", { message }),
        changed: () => this.bus.emit("online:changed", {}),
        chat: (line: ChatLine) => this.bus.emit("online:chat", line),
        combat: () => this.city?.combat ?? null,
        // levar tiro de amigo: jogando ou com o menu aberto (o online não pausa), fora das cenas da história
        hurt: (damage, from, weapon, head) => !!this.city && this.city.friendHurt(damage, new Vector3(from.x, from.y, from.z), weapon, head, (this.state === "playing" || this.state === "paused") && !this.story?.inScene),
        footing: () => this.city?.footing() ?? null,
        drivenCar: () => {
          const c = this.vehicles.driven;
          return c && !c.isMoto ? { x: c.position.x, z: c.position.z } : null;
        },
        addMoney: (n) => {
          if (this.city) this.city.playerCombat.money += Math.max(0, Math.round(n));
        },
        // na turma de um assalto: a polícia vem atrás deste jogador também
        joinCrime: (kind) => this.city?.wanted.crime(kind === "banco" ? "assalto_banco" : "assalto", true),
      },
      this.onlineUrl(),
    );
    this.interaction.register(this.rideOffer);
    // caiu (hospital): a sala fica sabendo, com quem derrubou
    this.bus.on("player:down", ({ reason }) => {
      if (reason === "hospital") this.online?.down();
    });
    return this.online;
  }

  /**
   * Online: um amigo pegou um veículo parado que também existe neste jogo (os
   * carros, barcos e aviões parados são os mesmos em todos os jogos). O daqui
   * some: o carro sai da cidade; o barco e o avião voltam para a vaga depois,
   * longe do jogador. Só um parado do mesmo modelo, a até 4 m.
   */
  private claimLocal(v: NetVehicle): void {
    const near = (x: number, z: number): boolean => Math.hypot(x - v.x, z - v.z) < 4;
    if (v.k === "carro" || v.k === "moto") {
      for (const c of this.vehicles.vehicles) {
        // só os das vagas (v0 a v999), parados: nem o daqui, nem trânsito, nem de outro amigo
        const slot = /^v(\d+)$/.exec(c.id);
        if (!slot || Number(slot[1]) >= 1000 || c === this.vehicles.driven || c.ai || c.remote || c.spec.id !== v.id) continue;
        if (near(c.position.x, c.position.z)) {
          this.vehicles.remove(c);
          return;
        }
      }
      return;
    }
    if (v.k === "barco") {
      const b = this.boats?.all.find((o) => !o.route && !!o.home && !o.sunk && o.spec.id === v.id && near(o.state.x, o.state.z));
      if (b) this.boats.take(b);
      return;
    }
    const a = this.aircraft?.planes.find((p) => !p.crashed && p.spec.id === v.id && near(p.state.x, p.state.z));
    if (a) this.aircraft.take(a);
  }

  /** Hora e clima do dono da sala (só corrige o relógio quando ele está bem diferente). */
  private applyRoomWorld(hour: number, weather: string): void {
    let d = Math.abs(hour - this.clockHour) % 24;
    if (d > 12) d = 24 - d;
    if (d > 0.25) this.setHour(hour);
    const kinds: readonly string[] = ["limpo", "nublado", "chuva", "tempestade"];
    if (kinds.includes(weather) && weather !== this.climate.weather.kind) {
      this.climate.set(weather as WeatherKind);
      this.syncDaylight();
    }
  }

  /** Estado deste jogador para os outros da sala: corpo, veículo, roupa, vida, hora e clima. */
  netState(): NetState | null {
    if (!this.player) return null;
    const p = this.player;
    const a = this.avatar;
    const pc = this.city?.playerCombat;
    const feet = p.feet;
    const armed = "armed" in a ? a.armed : false;
    const aiming = "aiming" in a ? a.aiming : false;
    const f =
      (p.grounded ? FLAG.grounded : 0) |
      (p.crouched ? FLAG.crouched : 0) |
      (p.swimming ? FLAG.swimming : 0) |
      (armed ? FLAG.armed : 0) |
      (aiming ? FLAG.aiming : 0) |
      (pc && !pc.alive ? FLAG.dead : 0) |
      (this.city?.downState === "preso" ? FLAG.busted : 0);
    let v: NetVehicle | null = null;
    const car = this.vehicles.driven;
    const boat = this.boats.driven;
    const plane = this.aircraft.driven;
    if (car) {
      const fwd = car.root.getDirection(Vector3.Forward());
      const pos = car.position;
      v = { k: car.isMoto ? "moto" : "carro", id: car.spec.id, c: car.color, x: pos.x, y: pos.y, z: pos.z, yaw: car.yaw, pitch: -Math.asin(Math.max(-1, Math.min(1, fwd.y))), roll: 0, sp: car.speed, st: car.steerAngle };
    } else if (boat) {
      const s = boat.state;
      v = { k: "barco", id: boat.spec.id, c: boat.hullColor, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, sp: s.u, st: s.engine };
    } else if (plane) {
      const s = plane.state;
      v = { k: "aviao", id: plane.spec.id, c: [1, 1, 1], x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, sp: s.speed, st: s.gear };
    }
    // de carona: no lugar do carro do amigo, sem veículo próprio, com o número de quem dirige
    const ride = this.online?.ride ?? null;
    const rc = ride ? this.online!.rideCar() : null;
    if (ride && rc) {
      return {
        x: rc.position.x,
        y: rc.position.y,
        z: rc.position.z,
        yaw: rc.yaw,
        sp: 0,
        vy: 0,
        f: f & (FLAG.dead | FLAG.busted),
        o: this.city?.commerce.outfit ?? 0,
        hp: pc ? pc.health : 100,
        v: null,
        c: ride.id,
        e: this.city?.wanted.level ?? 0,
        h: this.clockHour,
        w: this.climate.weather.kind,
      };
    }
    return {
      x: feet.x,
      y: v ? feet.y : this.avatarY,
      z: feet.z,
      yaw: a.yaw,
      sp: p.horizontalSpeed,
      vy: p.verticalSpeed,
      f,
      o: this.city?.commerce.outfit ?? 0,
      hp: pc ? pc.health : 100,
      v,
      // polícia online: as estrelas deste jogador aparecem para a sala
      e: this.city?.wanted.level ?? 0,
      h: this.clockHour,
      w: this.climate.weather.kind,
    };
  }

  private swapAvatar(a: PlayerAvatar): void {
    const old = this.avatar;
    a.yaw = old.yaw;
    a.root.position.copyFrom(old.root.position);
    for (const m of old.meshes) m.dispose();
    old.root.dispose();
    this.avatar = a;
    a.setVisible(!this.vehicles.driven || this.vehicles.driven.isMoto);
    if (this.vehicles.driven?.isMoto) this.seatRider(this.vehicles.driven);
  }

  /** Senta o jogador na moto: o corpo vira filho do banco (deita junto nas curvas). */
  private seatRider(v: Vehicle): void {
    if (!v.moto) return;
    const r = this.avatar.root;
    r.parent = v.moto.seat;
    r.position.copyFrom(RIDE_OFFSET);
    r.rotation.set(0, 0, 0);
    this.avatar.setVisible(true);
  }

  /** Quanto o quadril do piloto estava fora do banco no último ajuste (m; testes). */
  private riderMiss = -1;

  /** Mãos nas manoplas, pés nas pedaleiras, tronco inclinado, quadril no banco. */
  private poseMotoRider(): void {
    const v = this.vehicles.driven;
    const a = this.avatar;
    if (!v?.moto || !("char" in a) || a.root.parent !== v.moto.seat) return;
    this.riderMiss = poseRider(a.root, a.char.nodes, v.moto.riderTargets());
  }

  /** Desce da moto: o corpo volta para o mundo. */
  private unseatRider(): void {
    const r = this.avatar.root;
    if (!r.parent) return;
    r.parent = null;
    r.rotation.set(0, this.avatar.yaw, 0);
  }

  /** Quadro dirigindo: câmera de perseguição, painel e sair do carro. */
  private driveUpdate(dt: number, look: { x: number; y: number }, playing: boolean): void {
    const car = this.vehicles.driven!;
    const s = car.spec;
    // na moto a câmera mira um pouco mais alto (a cabeça do piloto)
    this.rig.updateVehicle(dt, look, { position: car.position, yaw: car.yaw, speed: car.speed, length: s.length + (car.isMoto ? 1.2 : 0), height: s.height + (car.isMoto ? 0.6 : 0) });
    this.sceneCamera(dt);
    if (car.isMoto) this.avatar.ride(dt);
    else this.avatar.setVisible(false);
    if (playing && this.story.talking) this.story.menuInput(this.input.takeMenu());
    // painel ~15 vezes por segundo
    this.vehicleHudAt -= dt;
    if (this.vehicleHudAt <= 0) {
      this.vehicleHudAt = 1 / 15;
      this.bus.emit("vehicle:state", { driving: true, name: s.name, kmh: car.kmh, gear: car.gear, rpm: car.rpm, fuel: car.cond.fuel / car.cond.tank, health: car.cond.health });
    }
    if (playing && this.input.consumePressed("interact") && !this.story.skipLine()) this.exitVehicle();
    if (playing && this.input.consumePressed("camera")) this.bus.emit("ui:toast", { message: "Dirigindo, a câmera fica atrás do carro" });
    const cam = this.rig.camera.position;
    this.audio.setListener(cam.x, cam.z, this.rig.yaw);
    this.audio.update(dt, Math.max(0, car.position.z - this.layout.strips.waterEdge), 1);
    // motor morto (sem gasolina, pegando fogo, destruído): sem ronco
    this.audio.updateEngine(playing && enginePower(car.cond) > 0 && !car.fallen, car.soundRpm, car.input.throttle, car.speed, car.skid);
    if (playing) this.natureAudio(car.position.z);
    // farol: na frente do carro, apontando um pouco para baixo
    const h = this.headlight;
    if (h) {
      const fwd = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(car.root.rotationQuaternion!);
      h.position.copyFrom(car.position).addInPlace(fwd.scale(s.length / 2 + 0.2));
      h.position.y += 0.75;
      h.direction.set(fwd.x, fwd.y - 0.14, fwd.z).normalize();
      h.intensity = this.vehicles.headlightsOn ? 260 : 0;
    }
  }

  /** Chuva, vento, grilos e pássaros. */
  private natureAudio(z: number): void {
    const p = this.climate.params;
    const night = 1 - this.env.sunState.dayFactor;
    this.audio.updateWeather(p.rain, p.wind, night, z < 14 ? 1 : 0.55);
  }

  /** Relógio do jogo: avança a hora e atualiza luz e reflexos de tempos em tempos. */
  private tickClock(dt: number): void {
    const mins = this.clockFrozen ? 0 : this.settings.dayMinutes;
    if (mins > 0) this.clockHour = advanceHour(this.clockHour, dt, mins);
    this.clockApplyAt -= dt;
    if (this.clockApplyAt <= 0) {
      this.clockApplyAt = 0.5;
      if (mins > 0) this.env.setHour(this.clockHour, false);
      this.syncDaylight();
      this.bus.emit("time:changed", { hour: this.clockHour, weather: this.climate.weather.kind });
    }
    // reflexo do céu: renderizado de novo a cada ~4 s se a luz mudou
    this.probeAt -= dt;
    if (this.probeAt <= 0 && this.env.needsProbeRefresh) {
      this.probeAt = 4;
      this.env.refreshProbe();
    }
  }

  /** Altura aproximada do chão (as pessoas acertam a altura com a física depois). */
  private groundAt(x: number, z: number): number {
    const fav = this.orla.favela;
    if (fav.inside(x, z)) return fav.surface(x, z);
    const L = ORLA_HALF_LENGTH;
    if (Math.abs(x) <= L && z < this.layout.cityEnd) return z < 0 ? sandHeightAt(z) : 0.15;
    if (Math.abs(x) <= PRAIA.half && z < 0) return sandHeightAt(z);
    // posto de estrada (v0.13.0): o pátio fica num platô acima do relevo
    for (const p of this.orla.variety.postos) {
      if (p.level && x >= p.rect.x0 && x <= p.rect.x1 && z >= p.rect.z0 && z <= p.rect.z1) return p.level.y;
    }
    // região: em cima da estrada (ou da calçada), senão o relevo
    const reg = this.orla.region;
    const q = reg.net.roadAt(x, z, 20);
    if (q) {
      const road = reg.net.roads[q.r]!;
      if (q.d <= road.hw + 0.9) return q.y;
      if (q.d <= road.hw + road.sidewalk) return q.y + 0.15;
    }
    return reg.height(x, z);
  }

  /** Quadro pilotando: câmera atrás do avião, painel, som e sair. */
  private flyUpdate(dt: number, look: { x: number; y: number }, playing: boolean): void {
    const a = this.aircraft.driven!;
    const s = a.state;
    const spec = a.spec;
    this.rig.updateVehicle(dt, look, { position: a.position, yaw: s.yaw, speed: s.speed, length: spec.length * 0.9, height: spec.height * 0.75 });
    this.sceneCamera(dt);
    this.avatar.setVisible(false);
    if (playing && this.story.talking) this.story.menuInput(this.input.takeMenu());
    this.vehicleHudAt -= dt;
    if (this.vehicleHudAt <= 0) {
      this.vehicleHudAt = 1 / 15;
      const alt = Math.max(0, Math.round(a.altitude(this.aircraft.world)));
      this.bus.emit("vehicle:state", {
        driving: true,
        name: `${spec.name} · ${alt} m`,
        kmh: s.speed * 3.6,
        gear: 1,
        gearText: s.onGround ? "SOLO" : s.gear > 0.5 ? "TREM" : "VOO",
        rpm: 800 + s.engine * 5700,
        fuel: 1,
        health: a.crashed ? 0 : 100,
      });
    }
    if (playing && this.input.consumePressed("interact") && !this.story.skipLine()) this.exitAircraft();
    if (playing && this.input.consumePressed("camera")) this.bus.emit("ui:toast", { message: "Pilotando, a câmera fica atrás do avião" });
    const cam = this.rig.camera.position;
    this.audio.setListener(cam.x, cam.z, this.rig.yaw);
    this.audio.update(dt, Math.max(0, a.position.z - this.layout.strips.waterEdge), 1);
    const on = playing && !a.crashed;
    if (spec.kind === "jato" || spec.kind === "linha") this.audio.updateJet(on, s.engine, s.speed);
    else if (spec.kind === "turboelice") {
      // turboélice: o assobio da turbina por baixo e o ronco das hélices
      this.audio.updateJet(on, s.engine * 0.55, s.speed);
      this.audio.updateEngine(on, 1300 + s.engine * 1500, s.throttle, s.speed, 0);
    } else this.audio.updateEngine(on, 900 + s.engine * 2600, s.throttle, s.speed, 0);
    if (playing) this.natureAudio(a.position.z);
  }

  /** Chão, água e área de voo para o modelo de voo. */
  private flightWorld(): FlightWorld {
    const relief = this.orla.region.height;
    // pista, pistas de táxi e pátio: o piso fica 4 cm acima do chão aplainado
    const paved = airsideRects();
    const floor = AEROPORTO.floor;
    return {
      ground: (x, z) => {
        const g = this.groundAt(x, z);
        for (const r of paved) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return Math.max(g, floor);
        if (waterDepthAt(x, z) > 0) return Math.max(g, seaSurfaceAt(x, z));
        if (lagoaDepthAt(x, z, relief) > 0) return Math.max(g, lagoaSurfaceAt(x, z));
        return g;
      },
      water: (x, z) => waterDepthAt(x, z) > 0.3 || lagoaDepthAt(x, z, relief) > 0.3,
      bounds: { x0: MAP_LIMITS.x0 - 250, x1: MAP_LIMITS.x1 + 250, z0: -1500, z1: MAP_LIMITS.z1 + 250, ceiling: 900 },
    };
  }

  private registerAircraft(a: Aircraft): void {
    this.interaction.register({
      id: a.id,
      position: a.position,
      radius: a.spec.reach,
      getPrompt: () => (this.vehicles.driven || this.aircraft.driven || this.boats.driven || a.crashed ? null : `Pilotar o ${a.spec.name}`),
      interact: () => {
        if (a.crashed) return "";
        this.enterAircraft(a);
        if (this.input.lastDevice === "touch") return `${a.spec.name}: direcional para cima acelera; com velocidade, para cima sobe o nariz; para os lados inclina. Usar sai (parado no chão)`;
        if (this.input.lastDevice === "gamepad") return `${a.spec.name}: gatilhos no manete, analógico inclina e sobe o nariz, A freia, X sai (parado no chão)`;
        return `${a.spec.name}: W/S manete, ↑/↓ nariz (↑ sobe), A/D inclina, ←/→ leme, Espaço freia, E sai (parado no chão)`;
      },
    });
  }

  enterAircraft(a: Aircraft): void {
    if (this.vehicles.driven || this.aircraft.driven || this.boats.driven || a.crashed) return;
    this.aircraft.enter(a);
    this.player.setDriving(true);
    this.avatar.setVisible(false);
    this.interaction.update({ x: 0, y: -999, z: 0 }, { x: 0, z: 1 });
    this.lastPrompt = null;
    this.bus.emit("interaction:focus", { prompt: null });
    this.vehicleHudAt = 0;
  }

  /** Sai do avião (só parado no chão, a não ser `force`: depois de uma batida). */
  exitAircraft(force = false): void {
    const a = this.aircraft.driven;
    if (!a) return;
    const s = a.state;
    if (!force && (!s.onGround || s.speed > 3)) {
      this.bus.emit("ui:toast", { message: s.onGround ? "Pare o avião para sair" : "Pouse e pare o avião para sair" });
      return;
    }
    this.aircraft.exit();
    this.player.setDriving(false);
    // desce pela porta da esquerda (atrás da cabine); depois de uma batida, ao lado dos destroços
    const [lx, lz] = force ? [-Math.max(9, a.spec.span / 2 + 3), 0] : a.spec.door;
    const c = Math.cos(s.yaw);
    const sn = Math.sin(s.yaw);
    const x = s.x + lx * c + lz * sn;
    const z = s.z - lx * sn + lz * c;
    this.player.teleport(new Vector3(x, this.aircraft.world.ground(x, z) + 0.1, z), s.yaw);
    this.rig.leaveVehicle();
    this.rig.yaw = s.yaw;
    this.avatar.yaw = s.yaw;
    this.avatar.setVisible(true);
    this.bus.emit("vehicle:state", { driving: false });
    this.audio.updateJet(false, 0, 0);
    this.audio.updateEngine(false, 0, 0);
  }

  /** Avião bateu: explosão; com o jogador dentro, ele sai e não escapa do estrago. */
  private planeCrashed(a: Aircraft, reason: string): void {
    const at = a.position.clone();
    const withPlayer = a === this.aircraft.driven;
    if (withPlayer) {
      this.bus.emit("ui:toast", { message: `Avião destruído: ${reason}` });
      this.exitAircraft(true);
    }
    this.city.planeCrash(at, withPlayer);
    a.hide();
  }

  // ------------------------------------------------------------------ barcos (v0.24.0)

  /** Água, píer e área navegável para os barcos. */
  private boatWorld(): BoatWorld {
    return {
      depth: (x, z) => waterDepthAt(x, z),
      surface: (x, z) => seaSurfaceAt(x, z),
      // píer e as pedras das pontas da praia (bate e volta, não atravessa)
      solid: (x, z) => pierSolid(x, z) || coastRockAt(x, z) !== null,
      bounds: { x0: MAP_LIMITS.x0 + 20, x1: MAP_LIMITS.x1 - 20, z0: BOAT_SEA_Z0, z1: 120 },
    };
  }

  private boatLimitAt = 0;
  private boatLimitToast(): void {
    if (this.simSeconds - this.boatLimitAt < 4) return;
    this.boatLimitAt = this.simSeconds;
    this.bus.emit("ui:toast", { message: "Mar aberto: daqui o barco não passa" });
  }

  private registerBoat(b: Boat): void {
    const art = b.spec.kind === "lancha" ? "a" : "o";
    this.interaction.register({
      id: b.id,
      position: b.position,
      // do píer: o centro do barco fica a meio casco da passarela
      radius: b.spec.length / 2 + 2.2,
      getPrompt: () => (this.vehicles.driven || this.aircraft.driven || this.boats.driven || b.sunk || b.route ? null : `Pilotar ${art} ${b.spec.name}`),
      interact: () => {
        if (b.sunk) return "";
        this.enterBoat(b);
        if (this.input.lastDevice === "touch") return `${b.spec.name}: direcional para cima acelera, para baixo dá ré, para os lados vira. Usar sai`;
        if (this.input.lastDevice === "gamepad") return `${b.spec.name}: gatilho direito acelera, esquerdo dá ré, analógico vira, X sai`;
        return `${b.spec.name}: W acelera, S dá ré, A/D vira, E sai (perto do píer ou da areia, desce em terra)`;
      },
    });
  }

  enterBoat(b: Boat): void {
    if (this.vehicles.driven || this.aircraft.driven || this.boats.driven || b.sunk) return;
    this.boats.enter(b);
    if (this.boats.driven !== b) return;
    this.player.setDriving(true);
    this.seatBoatPilot(b);
    this.interaction.update({ x: 0, y: -999, z: 0 }, { x: 0, z: 1 });
    this.lastPrompt = null;
    this.bus.emit("interaction:focus", { prompt: null });
    this.vehicleHudAt = 0;
  }

  /** Senta o piloto no banco do console (lancha) ou atrás, na cana do motor (bote); no barco de pesca fica na casaria. */
  private seatBoatPilot(b: Boat): void {
    const seat = pilotSeat(b.spec);
    const r = this.avatar.root;
    if (!seat) {
      this.avatar.setVisible(false);
      return;
    }
    r.parent = b.model.root;
    r.position.set(seat.x, seat.y + RIDE_OFFSET.y, seat.z + RIDE_OFFSET.z);
    r.rotation.set(0, 0, 0);
    this.avatar.setVisible(true);
  }

  /**
   * Sai do barco: perto do píer, do cais ou da areia, desce em terra firme;
   * senão pula na água do lado (e nada). Longe demais da costa não deixa
   * (passando do limite de nado não dá para voltar a nado). `force`: afundou,
   * preso ou morto: sai de qualquer jeito, na água dentro do limite.
   */
  exitBoat(force = false): void {
    const b = this.boats.driven;
    if (!b) return;
    const s = b.state;
    if (!force && Math.abs(boatSpeed(s)) > 6) {
      this.bus.emit("ui:toast", { message: "Diminua a velocidade para sair do barco" });
      return;
    }
    // outro barco parado do lado (casco a casco): passa direto para ele
    const other = force ? null : this.boats.alongside(b, 3);
    if (other) {
      this.boats.exit();
      const r = this.avatar.root;
      if (r.parent) {
        r.parent = null;
        r.rotation.set(0, this.avatar.yaw, 0);
      }
      this.player.setDriving(false);
      this.enterBoat(other);
      const art = other.spec.kind === "lancha" ? "a" : "o";
      this.bus.emit("ui:toast", { message: `Você passou para ${art} ${other.spec.name}` });
      return;
    }
    const spot = this.boatExitSpot(b);
    if (!spot && !force) {
      this.bus.emit("ui:toast", { message: "Longe demais da costa para pular na água: chegue mais perto da praia ou do píer" });
      return;
    }
    this.boats.exit();
    this.player.setDriving(false);
    const r = this.avatar.root;
    if (r.parent) {
      r.parent = null;
      r.rotation.set(0, this.avatar.yaw, 0);
    }
    const at = spot ?? new Vector3(s.x, seaSurfaceAt(s.x, Math.max(s.z, SEA_LIMIT_Z + 4)), Math.max(s.z, SEA_LIMIT_Z + 4));
    this.player.teleport(at, s.yaw);
    this.rig.leaveVehicle();
    this.rig.yaw = s.yaw;
    this.avatar.yaw = s.yaw;
    this.avatar.setVisible(true);
    this.bus.emit("vehicle:state", { driving: false });
    this.audio.updateEngine(false, 0, 0);
  }

  /** Onde o jogador desce do barco: chão firme por perto (píer, cais, areia) ou água do lado; null se for mar aberto. */
  private boatExitSpot(b: Boat): Vector3 | null {
    const s = b.state;
    const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
    const rt = { x: f.z, z: -f.x };
    const L = b.spec.length / 2;
    const W = b.spec.beam / 2;
    const offsets: Array<[number, number]> = [
      [-(W + 0.9), 0],
      [W + 0.9, 0],
      [0, L + 1.2],
      [-(W + 0.9), L * 0.6],
      [W + 0.9, L * 0.6],
      [-(W + 2.2), 0],
      [W + 2.2, 0],
      [0, L + 2.6],
    ];
    const mask = { collideWith: MASK.world };
    let water: Vector3 | null = null;
    for (const [ox, oz] of offsets) {
      const x = s.x + rt.x * ox + f.x * oz;
      const z = s.z + rt.z * ox + f.z * oz;
      // piso do píer ou do cais embaixo do ponto (acima da água)
      const hit = this.physics.raycast(new Vector3(x, s.y + 4, z), new Vector3(x, WATER_Y - 0.5, z), mask);
      if (hit.hasHit && hit.hitPoint.y > seaSurfaceAt(x, z) + 0.2) return new Vector3(x, hit.hitPoint.y + 0.05, z);
      const depth = waterDepthAt(x, z);
      if (depth <= 0.05) return new Vector3(x, this.groundAt(x, z) + 0.1, z);
      if (!water && z > SEA_LIMIT_Z + 4) water = new Vector3(x, seaSurfaceAt(x, z), z);
    }
    return water;
  }

  /** Quadro pilotando o barco: câmera atrás, painel, som, piloto sentado e sair. */
  private boatUpdate(dt: number, look: { x: number; y: number }, playing: boolean): void {
    const b = this.boats.driven!;
    const s = b.state;
    const spec = b.spec;
    const speed = boatSpeed(s);
    this.rig.updateVehicle(dt, look, { position: b.position, yaw: s.yaw, speed, length: spec.length + 1.5, height: spec.deck + 1.6 });
    this.sceneCamera(dt);
    // a câmera não mergulha
    const camPos = this.rig.camera.position;
    const sea = seaSurfaceAt(camPos.x, camPos.z);
    if (camPos.y < sea + 0.5) camPos.y = sea + 0.5;
    if (pilotSeat(spec)) this.avatar.ride(dt);
    else this.avatar.setVisible(false);
    if (playing && this.story.talking) this.story.menuInput(this.input.takeMenu());
    this.vehicleHudAt -= dt;
    if (this.vehicleHudAt <= 0) {
      this.vehicleHudAt = 1 / 15;
      this.bus.emit("vehicle:state", {
        driving: true,
        name: spec.name,
        kmh: Math.abs(speed) * 3.6,
        gear: 1,
        gearText: s.aground ? "RASO" : s.engine < -0.05 ? "RÉ" : "MAR",
        rpm: 700 + Math.abs(s.engine) * 5200,
        fuel: 1,
        health: b.hull,
        boat: true,
      });
    }
    if (playing && this.input.consumePressed("interact") && !this.story.skipLine()) this.exitBoat();
    if (playing && this.input.consumePressed("camera")) this.bus.emit("ui:toast", { message: "Pilotando, a câmera fica atrás do barco" });
    const cam = this.rig.camera.position;
    this.audio.setListener(cam.x, cam.z, this.rig.yaw);
    this.audio.update(dt, 0, 1);
    // motor de popa: ronco agudo, a rotação sobe com o manete; o barco de pesca, mais grave
    const base = spec.kind === "pesca" ? 600 : 1000;
    const span = spec.kind === "pesca" ? 1900 : spec.kind === "bote" ? 3600 : 4600;
    this.audio.updateEngine(playing, base + Math.abs(s.engine) * span, Math.abs(b.input.throttle), Math.abs(speed), 0);
    if (playing) this.natureAudio(-100);
  }

  /** Barco afundou com o jogador: ele cai na água (perto da costa, se estava longe). */
  private boatSunk(b: Boat): void {
    this.bus.emit("ui:toast", { message: `${b.spec.name} afundou` });
    this.exitBoat(true);
  }

  private readonly registeredCars = new WeakSet<Vehicle>();
  /** Relógio da simulação (passos fixos jogando), para os testes esperarem tempo de jogo. */
  private simSeconds = 0;

  private registerVehicle(v: Vehicle): void {
    if (this.registeredCars.has(v)) return;
    this.registeredCars.add(v);
    this.interaction.register({
      id: `carro-${v.id}`,
      position: v.position,
      radius: 3.2,
      // carro queimado é só cenário
      // carro com motorista da IA (o da história, andando): não dá para entrar (tirar o motorista é outro aviso)
      getPrompt: () => (this.vehicles.driven || v.cond.wrecked || v.ai ? null : v.isMoto ? `Subir na moto ${v.spec.name}` : `Entrar no ${v.spec.name}`),
      interact: () => {
        if (v.cond.wrecked) return "";
        this.enterVehicle(v);
        return v.isMoto
          ? `Moto ${v.spec.name}: W/S acelera e freia, A/D vira (ela deita na curva), Espaço trava a roda de trás, E desce`
          : `${v.spec.name}: W/S acelera e freia, A/D vira, Espaço freio de mão, E sai`;
      },
    });
  }

  enterVehicle(v: Vehicle): void {
    if (this.vehicles.driven || this.boats.driven) return;
    this.vehicles.enter(v);
    this.player.setDriving(true);
    if (v.isMoto) this.seatRider(v);
    this.interaction.update({ x: 0, y: -999, z: 0 }, { x: 0, z: 1 });
    this.lastPrompt = null;
    this.bus.emit("interaction:focus", { prompt: null });
    this.bus.emit("vehicle:state", { driving: true, name: v.spec.name, kmh: 0, gear: 1, rpm: 850, fuel: v.cond.fuel / v.cond.tank, health: v.cond.health });
  }

  /**
   * Sai pelo lado do motorista (esquerdo); se estiver bloqueado, pelo outro lado.
   * `thrown` (m): caiu da moto e foi jogado para a frente essa distância (se não houver parede).
   */
  exitVehicle(force = false, thrown = 0): void {
    const v = this.vehicles.driven;
    if (!v || (Math.abs(v.speed) > 6 && !force)) {
      if (v) this.bus.emit("ui:toast", { message: v.isMoto ? "Diminua a velocidade para descer da moto" : "Diminua a velocidade para sair do carro" });
      return;
    }
    this.vehicles.exit();
    this.player.setDriving(false);
    if (v.isMoto) this.unseatRider();
    if (this.headlight) this.headlight.intensity = 0;
    const spot = this.exitSpot(v, thrown, false);
    this.player.teleport(new Vector3(spot.x, Math.max(0.15, v.position.y + 0.1), spot.z), v.yaw);
    this.rig.leaveVehicle();
    this.rig.yaw = v.yaw;
    this.avatar.yaw = v.yaw;
    this.bus.emit("vehicle:state", { driving: false });
    this.audio.updateEngine(false, 0, 0);
  }

  /**
   * Onde descer do carro: do lado do motorista (esquerdo) ou, de carona, do
   * passageiro (direito); bloqueado, do outro lado ou atrás. `thrown` (m):
   * jogado da moto para a frente.
   */
  private exitSpot(v: Vehicle, thrown: number, passenger: boolean): Vector3 {
    const q = v.root.rotationQuaternion!;
    const right = new Vector3(1, 0, 0).applyRotationQuaternionInPlace(q);
    right.y = 0;
    right.normalize();
    const side = v.spec.width / 2 + 0.75;
    const back = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(q).scale(-(v.spec.length / 2 + 1));
    const candidates = passenger ? [right.scale(side), right.scale(-side), back] : [right.scale(-side), right.scale(side), back];
    if (thrown > 0) {
      // jogado da moto: para a frente, na direção em que ia
      const fwd = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(q);
      fwd.y = 0;
      fwd.normalize();
      candidates.unshift(fwd.scale(thrown), fwd.scale(thrown * 0.5));
    }
    let spot = v.position.add(candidates[0]!);
    for (const c of candidates) {
      const p = v.position.add(c);
      const from = v.position.add(new Vector3(0, 0.9, 0));
      const to = p.add(new Vector3(0, 0.9, 0));
      // paredes e outros carros (sem isso, jogado da moto, o piloto ia parar dentro do carro da frente)
      const hit = this.physics.raycast(from, to, { collideWith: MASK.world | MASK.vehicle, ignoreBody: v.body });
      if (!hit.hasHit) {
        spot = p;
        break;
      }
    }
    return spot;
  }

  // ---- carona no carro de um amigo (online, v0.32.0) ----

  /** O aviso de carona vai para o carro de amigo mais perto (ou some). */
  private placeRideOffer(feet: Vector3): void {
    const o = this.online;
    const n = o && !this.city?.downState ? o.rideOffer(feet) : null;
    const r = this.rideOffer;
    r.target = n ? { id: n.id, name: n.name } : null;
    if (n) {
      r.position.x = n.x;
      r.position.y = feet.y;
      r.position.z = n.z;
    } else r.position.y = -999;
  }

  /** Sobe no carro do amigo do aviso (ou do número dado, nos testes). Devolve a mensagem para a tela. */
  private startRide(id?: number): string {
    const o = this.online;
    const target = id !== undefined ? (o?.remotes.players.get(id)?.info ?? null) : this.rideOffer.target;
    if (!o || !target || o.ride || this.vehicles.driven || this.boats.driven || this.aircraft.driven || this.city?.downState || !this.city?.playerCombat.alive) return "";
    const why = o.askRide(target.id, this.player.feet);
    if (why) return why;
    this.player.setDriving(true);
    this.avatar.setVisible(false);
    this.rideOffer.target = null;
    this.interaction.update({ x: 0, y: -999, z: 0 }, { x: 0, z: 1 });
    // o aviso fica "Descer do carro" (no celular, o botão Usar fica aceso para descer)
    this.lastPrompt = null;
    this.bus.emit("interaction:focus", { prompt: "Descer do carro" });
    return `De carona com ${target.name}: E desce do carro`;
  }

  /**
   * Desce do carro do amigo, do lado do passageiro. Com o carro andando
   * rápido, só se for forçado (o amigo saiu da sala, foi pego, caiu).
   */
  exitRide(force = false): void {
    const o = this.online;
    if (!o?.ride) return;
    const car = o.rideCar();
    if (car && Math.abs(car.speed) > RIDE_MAX_SPEED + 2 && !force) {
      this.bus.emit("ui:toast", { message: `Peça para ${o.ride.name} parar o carro` });
      return;
    }
    o.endRide();
    this.player.setDriving(false);
    const yaw = car ? car.yaw : this.rig.yaw;
    const spot = car ? this.exitSpot(car, 0, true) : this.player.feet.clone();
    this.player.teleport(new Vector3(spot.x, Math.max(0.15, (car ? car.position.y : spot.y) + 0.1), spot.z), yaw);
    this.rig.leaveVehicle();
    this.rig.yaw = yaw;
    this.avatar.yaw = yaw;
    this.avatar.setVisible(true);
    this.audio.updateEngine(false, 0, 0);
    this.lastPrompt = null;
    this.bus.emit("interaction:focus", { prompt: null });
  }

  /** Quadro de carona: a câmera vai atrás do carro do amigo; E desce. Sem o carro (o amigo saiu dele ou da sala), desce na hora. */
  private rideUpdate(dt: number, look: { x: number; y: number }, playing: boolean): void {
    const o = this.online!;
    const car = o.rideCar();
    if (!car) {
      const name = o.ride?.name ?? "";
      this.exitRide(true);
      this.bus.emit("ui:toast", { message: `${name} saiu do carro: você desceu` });
      return;
    }
    const s = car.spec;
    this.rig.updateVehicle(dt, look, { position: car.position, yaw: car.yaw, speed: car.speed, length: s.length, height: s.height });
    this.sceneCamera(dt);
    this.avatar.setVisible(false);
    if (playing && this.story.talking) this.story.menuInput(this.input.takeMenu());
    if (playing && this.input.consumePressed("interact") && !this.story.skipLine()) this.exitRide();
    if (playing && this.input.consumePressed("camera")) this.bus.emit("ui:toast", { message: "De carona, a câmera fica atrás do carro" });
    const cam = this.rig.camera.position;
    this.audio.setListener(cam.x, cam.z, this.rig.yaw);
    this.audio.update(dt, Math.max(0, car.position.z - this.layout.strips.waterEdge), 1);
    // o motor do carro do amigo, mais baixo (quem acelera é o amigo)
    this.audio.updateEngine(playing, 850 + Math.abs(car.speed) * 70, 0.25, car.speed, 0);
    if (playing) this.natureAudio(car.position.z);
  }

  private handleGlobalInput(): void {
    if (this.input.consumePressed("map")) {
      if (this.state === "playing") this.openMap();
      else if (this.mapOpen) this.resume();
    }
    if (this.input.consumePressed("pause")) {
      if (this.state === "playing") this.pause();
      // o Esc que solta o mouse também pode chegar como tecla: evita "despausar" na hora
      else if (this.state === "paused" && performance.now() - this.pausedAt > 400) this.resume();
    }
  }

  // ------------------------------------------------------------------ estado

  private setState(state: GameState): void {
    // ao começar a jogar a câmera muda de lugar: confere de novo se a imagem aparece
    if (state === "playing" && this.state !== "paused" && this.ready) this.watchdog.recheck();
    this.state = state;
    this.input.enabled = state === "playing";
    this.bus.emit("game:state", { state });
  }

  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  play(): void {
    this.audio.start(this.settings.volume);
    this.input.clearTransient();
    this.setState("playing");
    this.lockPointer();
    // jogo novo começa pela abertura da história (nos testes, só se a URL pedir: ?prologo=1)
    const want = this.testMode ? this.opts.params.get("prologo") === "1" : true;
    if (want && !this.story.progress.prologue) this.story.startPrologue();
  }

  /** O que está salvo neste aparelho (tela de título e confirmação do novo jogo). */
  saveSummary(): {
    any: boolean;
    missions: number;
    totalMissions: number;
    prologue: boolean;
    choices: number;
    money: number;
    startMoney: number;
    bank: number;
    cars: number;
    outfit: boolean;
  } {
    const p = this.story.progress;
    const shop = this.city.commerce;
    const money = this.city.playerCombat.money;
    const s = {
      missions: p.done.size,
      totalMissions: MISSIONS.length,
      prologue: p.prologue,
      choices: [...p.flags].filter((f) => !f.startsWith("feito:")).length,
      money,
      startMoney: START_MONEY,
      bank: shop.bank.balance,
      cars: shop.storedCars,
      outfit: shop.outfit !== 0,
    };
    const any = s.missions > 0 || s.prologue || s.choices > 0 || money !== START_MONEY || s.bank > 0 || s.cars > 0 || s.outfit;
    return { any, ...s };
  }

  /** Novo jogo: apaga história, dinheiro, banco, garagens e roupa; começa pela abertura. */
  newGame(): void {
    this.story.resetProgress();
    this.city.resetProgress();
    this.play();
  }

  pause(): void {
    if (this.state !== "playing") return;
    this.input.clearTransient();
    this.audio.suspend();
    this.pausedAt = performance.now();
    this.setState("paused");
    if (document.pointerLockElement) document.exitPointerLock();
  }

  resume(): void {
    if (this.state !== "paused") return;
    if (this.mapOpen) {
      this.mapOpen = false;
      this.bus.emit("ui:map", { open: false });
    }
    this.input.clearTransient();
    this.audio.resume();
    this.setState("playing");
    this.lockPointer();
  }

  // ------------------------------------------------------------------ guia e mapa

  /** Abre o mapa grande (o jogo fica parado por baixo). Não abre no meio de uma conversa. */
  openMap(): void {
    if (this.state !== "playing" || this.story.inScene) return;
    this.mapOpen = true;
    this.pause();
    this.bus.emit("ui:map", { open: true });
  }

  /** Marca (ou, com null, tira) o destino do jogador. */
  setWaypoint(p: { x: number; z: number } | null): void {
    this.waypoint = p ? { x: p.x, z: p.z } : null;
    this.guide.clear();
    this.guideView = this.guide.update(0, this.guideFrom(), this.guideDest());
  }

  private guideFrom(): { x: number; z: number } {
    const p = this.vehicles.driven?.position ?? this.player.feet;
    return { x: p.x, z: p.z };
  }

  private guideDest(): GuideDest | null {
    const w = this.waypoint;
    if (w) return { x: w.x, z: w.z, y: this.groundAt(w.x, w.z), kind: "destino", label: "Destino marcado" };
    return this.story.guide();
  }

  private updateGuide(dt: number): void {
    const me = this.guideFrom();
    const w = this.waypoint;
    if (w && Math.hypot(w.x - me.x, w.z - me.z) < WAYPOINT_REACHED) {
      this.waypoint = null;
      this.bus.emit("ui:toast", { message: "Você chegou ao destino marcado" });
    }
    this.guideView = this.guide.update(dt, me, this.guideDest());
  }

  private lockPointer(): void {
    if (this.device.isTouch || this.testMode) return;
    const c = this.opts.canvas;
    try {
      const p = c.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      /* sem pointer lock: o jogador clica na tela para capturar o mouse */
    }
  }

  /** Recaptura o mouse ao clicar na tela durante o jogo. */
  requestPointer(): void {
    if (this.state === "playing") this.lockPointer();
  }

  setCameraMode(mode: CameraMode): void {
    this.rig.mode = mode;
    this.updateSettings({ cameraMode: mode });
    this.bus.emit("camera:mode", { mode });
  }

  // ------------------------------------------------------------------ configurações

  private resolveProfile(): QualityProfile {
    const level = this.settings.quality === "auto" ? pickDefaultQuality(this.device) : this.settings.quality;
    return profileFor(level, this.device.isMobile);
  }

  /** Marca a sessão como aberta com a qualidade atual (se a página cair, a próxima abre mais leve). */
  private markSession(): void {
    if (this.crashGuard && this.profile && !document.hidden) sessionOpen(this.profile.level, this.settings.postFx);
  }

  updateSettings(patch: Partial<Settings>): void {
    const prevQuality = this.profile?.level;
    const prevPostFx = this.settings.postFx;
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    storage.save("settings", this.settings);
    this.input.sensitivity = this.settings.mouseSensitivity;
    this.input.invertY = this.settings.invertY;
    // (as configurações podem mudar na tela de início, antes de o jogo montar a vibração)
    if (this.haptics) this.haptics.enabled = this.settings.vibration;
    this.audio.setVolume(this.settings.volume);
    if (patch.weather) this.climate.set(this.settings.weather);
    const profile = this.resolveProfile();
    if (profile.level !== prevQuality) {
      this.profile = profile;
      this.env.applyQuality(profile);
      this.applyPost();
      this.syncDaylight();
      this.dynRes = new DynamicResolution(profile.targetFps, minRenderScaleFor(profile, this.device.isMobile), 1);
    } else if (patch.postFx !== undefined && patch.postFx !== prevPostFx) {
      this.applyPost();
      this.syncDaylight();
    }
    if (this.ready) this.watchdog.changed(this.renderSetup);
    this.markSession();
    if (!this.settings.dynamicResolution) this.dynRes.scale = 1;
    this.applyRenderScale();
    this.bus.emit("settings:changed", { settings: this.settings });
  }

  /**
   * Celular virando (em pé ↔ deitado): o aviso de "resize" às vezes chega
   * antes de a tela assumir o tamanho novo (iPhone e Android), e a imagem
   * ficava achatada até a próxima mudança. Conferir o tamanho do canvas a
   * cada quadro acerta em qualquer ordem de eventos; ler o tamanho é barato.
   */
  private fitCanvas(force = false): void {
    const c = this.engine.getRenderingCanvas();
    if (!c) return;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!force && w === this.canvasCss.w && h === this.canvasCss.h) return;
    this.canvasCss = { w, h };
    this.engine.resize();
    // mudança que o navegador não avisou: avisa as outras telas (mapa grande)
    if (!force) window.dispatchEvent(new Event("resize"));
  }
  private canvasCss = { w: 0, h: 0 };

  private applyRenderScale(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, pixelRatioCap(this.profile, this.device.isMobile));
    this.renderScale = this.settings.renderScale * (this.settings.dynamicResolution ? this.dynRes.scale : 1);
    this.engine.setHardwareScalingLevel(1 / (dpr * this.renderScale));
  }

  /** Configuração gráfica atual, como o vigia da imagem enxerga. */
  get renderSetup(): RenderSetup {
    return { quality: this.profile.level, postFx: this.settings.postFx };
  }

  /** Depois de cada quadro desenhado: o vigia confere se a imagem apareceu. */
  private watchFrame(): void {
    const now = performance.now();
    // tempo real (não o do jogo): num aparelho lento "3 s sem imagem" continua sendo 3 s
    const dt = this.watchClock ? Math.min(1, (now - this.watchClock) / 1000) : 0;
    this.watchClock = now;
    if (!this.watchdog.watching || this.engine.isWebGPU) return;
    // efeitos ainda compilando deixam quadros vazios por um instante: espera terminarem (ou falharem)
    if (!this.postSettled()) return;
    const eng = this.engine as unknown as { _gl?: WebGLRenderingContext; _currentFramebuffer?: WebGLFramebuffer | null };
    const gl = eng._gl;
    if (!gl) return;
    this.watchdog.frame(dt, () => frameLooksBlank(gl, eng._currentFramebuffer ?? null));
  }

  /** Os efeitos de imagem da câmera já compilaram (ou falharam de vez)? */
  private postSettled(): boolean {
    const pps = (this.rig.camera as unknown as { _postProcesses: Array<{ getEffect(): { isReady(): boolean; getCompilationError(): string } | null } | null> })._postProcesses;
    for (const pp of pps) {
      const fx = pp?.getEffect();
      if (fx && !fx.isReady() && !fx.getCompilationError()) return false;
    }
    return true;
  }

  private applyRenderFallback(s: RenderSetup, attempt: number): void {
    const before = describeSetup(this.renderSetup);
    this.renderNotes.push(`imagem vazia com ${before}; tentativa ${attempt}: ${describeSetup(s)}`);
    this.bus.emit("ui:toast", { message: "A imagem 3D não apareceu. Tentando gráficos mais simples…" });
    const patch: Partial<Settings> = { postFx: s.postFx };
    if (s.quality !== this.profile.level) patch.quality = s.quality;
    this.updateSettings(patch);
  }

  private renderRecovered(s: RenderSetup): void {
    this.renderNotes.push(`a imagem voltou com ${describeSetup(s)}`);
    this.bus.emit("ui:toast", {
      message: `A imagem 3D não aparecia neste aparelho. Os gráficos foram ajustados (${describeSetup(s)}); dá para mudar em Configurações.`,
    });
  }

  private renderGaveUp(tried: RenderSetup[]): void {
    this.renderNotes.push(`a imagem não apareceu com nada (tentado: ${tried.map(describeSetup).join(" | ") || "nada"})`);
    this.bus.emit("render:failed", { report: this.deviceReport() });
  }

  setHour(h: number): void {
    this.env.setHour(h);
    this.clockHour = this.env.hour;
    this.syncDaylight();
    this.bus.emit("time:changed", { hour: this.env.hour, weather: this.climate?.weather.kind });
  }

  /**
   * Luzes da cidade e raios de sol acompanham a hora do dia. Com tempestade
   * escurece mais cedo: postes, janelas e faróis acendem antes.
   */
  private syncDaylight(): void {
    const s = this.env.sunState;
    const cloud = this.climate?.params.cloud ?? 0;
    const day = s.dayFactor * (1 - 0.55 * smoothstep(0.55, 1, cloud));
    this.orla?.setDaylight(day);
    this.city?.effects.blood.setLight(day);
    this.vehicles?.setHeadlights(day < 0.4);
    this.post?.setSun(s, cloud);
  }

  private applyPost(): void {
    const mode = this.settings.postFx;
    if (mode === "desligado") {
      this.post.dispose();
      return;
    }
    const sky = this.env.sky;
    // no celular a imagem é ampliada pela tela densa: um pouco de nitidez compensa
    const profile = this.device.isMobile && !this.profile.sharpen ? { ...this.profile, sharpen: true, sharpenAmount: 0.28 } : this.profile;
    this.post.apply(profile, sky.sunDisc, [sky.clouds, sky.stars, sky.skybox, sky.overcast, sky.cityGlow, sky.moon], mode === "simples");
    if (this.climate) this.post.setWet(this.climate.params.wet);
  }

  // ------------------------------------------------------------------ diagnóstico

  deviceReport(perfLabel = "últimos quadros", stats = this.frameStats): string {
    const s = stats.summary();
    return buildReport({
      device: this.device,
      renderer: this.rendererKind,
      quality: `${this.profile.label}${this.settings.quality === "auto" ? " (automático)" : ""}`,
      renderScale: this.renderScale,
      canvas: { width: this.engine.getRenderWidth(), height: this.engine.getRenderHeight() },
      perf: { ...s, label: perfLabel },
      load: this.loadTimer.summary(),
      notes: [
        `Efeitos de imagem: ${this.settings.postFx}`,
        ...this.renderNotes.map((n) => `Vigia da imagem: ${n}`),
        ...errorLines().map((e) => `Erro: ${e}`),
      ],
    });
  }

  runBenchmark(onDone: (report: string) => void): void {
    this.benchmark = new Benchmark();
    this.benchmarkDone = onDone;
    this.avatar.setVisible(false);
    this.setState("benchmark");
  }

  get benchmarkProgress(): number {
    return this.benchmark?.progress ?? 0;
  }

  private finishBenchmark(): void {
    const b = this.benchmark!;
    const report = this.deviceReport("teste de desempenho de 25 s", b.stats);
    this.benchmark = null;
    this.setState("title");
    this.benchmarkDone?.(report);
    this.benchmarkDone = null;
  }

  /** Ganchos para os testes automatizados (somente com ?test=1). */
  private instrumentation: SceneInstrumentation | null = null;

  debugApi() {
    return {
      /** Simula a placa de vídeo que não desenha: "bloom" (só os efeitos completos), "pos" (qualquer efeito) ou "tudo". */
      breakRender: (kind: "bloom" | "pos" | "tudo") => {
        this.post.testBreak = kind === "bloom" ? "completo" : "sempre";
        if (kind === "tudo") {
          const sc = this.rig.camera.getScene();
          sc.onBeforeRenderObservable.add(() => {
            sc.autoClear = false;
            this.rig.camera.layerMask = 0;
          });
        }
        this.applyPost();
        this.watchdog.start(this.renderSetup);
      },
      watchdog: () => ({
        samples: this.watchdog.samples,
        blankSamples: this.watchdog.blankSamples,
        tried: this.watchdog.tried.map(describeSetup),
        gaveUp: this.watchdog.gaveUp,
        watching: this.watchdog.watching,
        setup: describeSetup(this.renderSetup),
        notes: [...this.renderNotes],
      }),
      errors: () => errorLines(),
      /** Faz a atualização do jogo dar erro a cada quadro (o desenho tem que continuar). */
      failUpdate: (on: boolean) => {
        this.testFailUpdate = on;
      },
      /** A imagem do próximo quadro está vazia? (mesma leitura do vigia) */
      frameBlank: () =>
        new Promise<boolean>((res) => {
          this.rig.camera.getScene().onAfterRenderObservable.addOnce(() => {
            const eng = this.engine as unknown as { _gl: WebGLRenderingContext; _currentFramebuffer?: WebGLFramebuffer | null };
            res(frameLooksBlank(eng._gl, eng._currentFramebuffer ?? null));
          });
        }),
      state: () => this.state,
      player: () => {
        const f = this.player.feet;
        return { x: f.x, y: f.y, z: f.z, grounded: this.player.grounded, crouched: this.player.crouched, speed: this.player.horizontalSpeed, swimming: this.player.swimming, waterDepth: this.player.waterDepth, sea: this.player.water ? this.player.water.surface(f.x, f.z) : seaSurfaceAt(f.x, f.z) };
      },
      camera: () => ({ mode: this.rig.mode, fp: this.rig.firstPersonAmount, yaw: this.rig.yaw }),
      /** Onde a câmera está de fato neste quadro (com a câmera das cenas por cima). */
      cameraPose: () => {
        const c = this.rig.camera.position;
        return { x: c.x, y: c.y, z: c.z };
      },
      focus: () => this.interaction.focused?.id ?? null,
      /** Online: status, sala, quem está nela, os outros jogadores como aparecem aqui e o chat. */
      online: () => {
        const o = this.online;
        if (!o) return null;
        return {
          status: o.status,
          code: o.code,
          host: o.isHost,
          url: o.url,
          error: o.lastError,
          roster: o.roster(),
          chat: o.chatLog.map((l) => ({ ...l })),
          pvp: o.pvp,
          feed: [...o.feed],
          hits: { ...o.hits },
          lastHit: o.lastHit ? { id: o.lastHit.id, weapon: o.lastHit.weapon } : null,
          markers: o.markers(),
          ride: o.ride ? { id: o.ride.id, name: o.ride.name, car: !!o.rideCar() } : null,
          rideOffer: this.rideOffer.target ? { ...this.rideOffer.target } : null,
          heist: o.lastSplit ? { ...o.lastSplit, ids: [...o.lastSplit.ids] } : null,
          remotes: [...o.remotes.players.values()].map((p) => {
            const s = p.shown;
            const av = p.avatar;
            return {
              id: p.info.id,
              name: p.info.name,
              host: p.info.host,
              x: s?.x ?? null,
              y: s?.y ?? null,
              z: s?.z ?? null,
              vehicle: s?.v ? { k: s.v.k, id: s.v.id, x: s.v.x, y: s.v.y, z: s.v.z } : null,
              avatar: av ? { visible: av.meshes.some((m) => m.isEnabled() && m.isVisible), x: av.root.getAbsolutePosition().x, y: av.root.getAbsolutePosition().y, z: av.root.getAbsolutePosition().z, anim: av.anim.current, dead: av.dead, armed: av.armed, outfit: s?.o ?? null } : null,
              car: p.car ? { id: p.car.spec.id, x: p.car.position.x, z: p.car.position.z, remote: p.car.remote, inFleet: this.vehicles.vehicles.includes(p.car) } : null,
              boat: p.boat ? { id: p.boat.spec.id, x: p.boat.model.root.position.x, z: p.boat.model.root.position.z, visible: p.boat.model.root.isEnabled() } : null,
              plane: p.plane ? { x: p.plane.root.position.x, y: p.plane.root.position.y, z: p.plane.root.position.z, visible: p.plane.root.isEnabled() } : null,
              buffered: p.buffer.size,
              hp: p.health,
              // polícia online: as estrelas que chegaram desse jogador
              wanted: o.heat.stars(p.info.id),
              // carona: de carona com alguém (validado) e com quem
              riding: p.riding,
              rideWith: p.shown?.c ?? null,
              target: { active: p.target.active, x: p.target.feet.x, y: p.target.feet.y, z: p.target.feet.z, registered: this.city?.combat.targets.get(p.target.id) === p.target },
              // hora e clima no último estado que chegou (os de quem comanda a sala)
              hour: p.buffer.latest?.s.h ?? null,
              weather: p.buffer.latest?.s.w ?? null,
            };
          }),
        };
      },
      onlineStart: (name: string, code: string | null = null) => this.openOnline().start(name, code),
      onlineSay: (text: string) => this.online?.say(text) ?? false,
      onlineLeave: () => this.online?.leave(),
      /** Carona: sobe no carro do amigo (pelo número); devolve a mensagem da tela (ou o motivo de não dar). */
      onlineRide: (id: number) => this.startRide(id),
      /** Carona: desce do carro do amigo (forçado: mesmo andando). */
      onlineRideExit: (force = false) => this.exitRide(force),
      /**
       * Assalto (v0.33.0): termina na hora o assalto da loja ou balcão `id` (ou
       * do aberto mais perto), como se a mira tivesse ficado o tempo todo; no
       * online, com amigos perto, o dinheiro é dividido.
       */
      robNow: (id?: string) => this.city.commerce.debugRob(id),
      /** PvP: o dono liga ou desliga o tiro entre jogadores. */
      onlinePvp: (on: boolean) => this.online?.setPvp(on),
      /** PvP: tiro de pistola do jogador no corpo (ou na cabeça) de um amigo, pelo caminho de sempre (cápsula, parede no meio, dano pela distância). */
      onlineShoot: (id: number, head = false) => {
        const p = this.online?.remotes.players.get(id);
        if (!p || !this.city) return null;
        const t = p.target;
        const from = this.player.feet.add(new Vector3(0, 1.45, 0));
        const to = t.feet.add(new Vector3(0, head ? t.height * 0.93 : t.height * 0.7, 0));
        const r = this.city.combat.fire(from, to.subtract(from).normalize(), WEAPONS.pistola, { byPlayer: true, shooterId: "jogador", spread: 0, rnd: () => 0.5 });
        return { hit: r.target?.id ?? null, head: r.head, dist: r.distance, active: t.active };
      },
      /** PvP: o jogador encosta no amigo e dá um soco pelo mesmo caminho do botão de ataque. */
      onlinePunch: (id: number) => {
        const p = this.online?.remotes.players.get(id);
        if (!p || !this.city) return null;
        const t = p.target;
        const pl = this.player.feet;
        const dx = t.feet.x - pl.x;
        const dz = t.feet.z - pl.z;
        const d = Math.hypot(dx, dz) || 1;
        const at = new Vector3(t.feet.x - (dx / d) * 0.8, t.feet.y + 0.05, t.feet.z - (dz / d) * 0.8);
        const yaw = Math.atan2(dx, dz);
        this.player.teleport(at, yaw);
        const pc = this.city.playerCombat;
        pc.feet.copyFrom(at);
        pc.cooldown = 0;
        const hit = pc.punch(this.city.combat, yaw);
        return { hit: hit?.id ?? null, active: t.active };
      },
      onlineClose: () => this.online?.close(),
      netState: () => this.netState(),
      teleport: (x: number, z: number, yaw: number, y?: number) => {
        // nos morros o chão é alto: começa um pouco acima do piso
        const fav = this.orla.favela;
        this.player.teleport(new Vector3(x, y ?? (fav.inside(x, z) ? fav.surface(x, z) + 0.25 : this.groundAt(x, z) + 0.2), z), yaw);
        this.rig.yaw = yaw;
      },
      /** Comunidades: caminhos, casas, postes e altura do piso num ponto. */
      favela: (x?: number, z?: number) => {
        const fav = this.orla.favela;
        return {
          ...this.orla.favelaStats,
          sides: fav.sides.map((s) => ({ name: s.name, houses: s.houses.length, paths: s.paths.map((p) => ({ kind: p.kind, name: p.name, a: p.pts[0], b: p.pts[p.pts.length - 1], h0: p.heights[0], h1: p.heights[p.heights.length - 1] })) })),
          at: x !== undefined && z !== undefined ? { inside: fav.inside(x, z), surface: fav.surface(x, z), terrain: fav.height(x, z), path: fav.pathAt(x, z) } : null,
        };
      },
      setYaw: (yaw: number) => (this.rig.yaw = yaw),
      // live: a cidade e os carros continuam andando com a câmera parada (fogo, fumaça)
      photo: (pos: number[] | null, target?: number[], live = false) => {
        this.photo = pos && target ? { pos: Vector3.FromArray(pos), target: Vector3.FromArray(target), live } : null;
      },
      setHour: (h: number) => this.setHour(h),
      clock: () => this.clockHour,
      setWeather: (kind: WeatherKind | "auto", instant = true) => {
        this.climate.set(kind, instant);
        this.syncDaylight();
      },
      weather: () => ({ kind: this.climate.weather.kind, auto: this.climate.weather.auto, ...this.climate.params, grip: Vehicle.roadGrip, reflections: this.post.reflectionsOn }),
      strike: () => {
        const st = this.climate.forceStrike(this.rig.camera);
        this.audio.thunder(st.distance);
      },
      /** Depuração: pinta a máscara de poças (vermelho) e de molhado (verde). */
      weatherDebug: (on: boolean) => (WEATHER_UNIFORMS.debug = on ? 1 : 0),
      /** Liga e desliga a sujeira dos materiais (fotos de antes e depois no mesmo jogo). */
      grime: (on: boolean) => (GRIME_STATE.on = on ? 1 : 0),
      /** Liga e desliga o brilho no ar dos postes (halo e facho); devolve quantos existem. */
      glows: (on?: boolean) => {
        if (on !== undefined) LightGlows.enabled = on;
        return { on: LightGlows.enabled, ...this.orla.glows.counts };
      },
      /** Luzes da cidade (postes e vitrines): total, se são de verdade e quantas estão acesas. */
      cityLights: () => ({ count: this.orla.lights.count, real: this.orla.lights.real, active: this.orla.lights.active, indoor: this.orla.lights.activeIndoor }),
      headlight: () => (this.headlight ? { intensity: this.headlight.intensity, x: this.headlight.position.x, z: this.headlight.position.z } : null),
      scene: () => this.scene,
      env: () => this.env,
      /** Quanto a cena desenha agora: malhas (total e visíveis), triângulos e chamadas de desenho do último quadro. */
      renderStats: () => {
        this.instrumentation ??= new SceneInstrumentation(this.scene);
        const act = this.scene.getActiveMeshes();
        let tris = 0;
        for (let i = 0; i < act.length; i++) {
          const m = act.data[i]! as Mesh;
          tris += (m.getTotalIndices() / 3) * Math.max(1, m.thinInstanceCount ?? 0);
        }
        return { meshes: this.scene.meshes.length, active: act.length, tris: Math.round(tris), draws: this.instrumentation.drawCallsCounter.lastSecAverage, drawsNow: this.instrumentation.drawCallsCounter.current };
      },
      chunks: () => this.orla.chunks(),
      activeMeshes: () => this.scene.getActiveMeshes().data.slice(0, this.scene.getActiveMeshes().length).map((m) => m.name),
      kiosks: () => this.orla.kiosks.map((k) => ({ id: k.id, name: k.name, x: k.position.x, z: k.position.z })),
      places: () =>
        this.orla.places.places.map((p) => {
          const door = doorWorld(p, 1.2);
          const sv = serviceWorld(p);
          const [cx, cz] = toWorld(p, (p.room.u0 + p.room.u1) / 2, (p.room.v0 + p.room.v1) / 2);
          return { id: p.id, kind: p.kind, name: p.name, row: p.row, facing: p.facing, door, service: sv, center: { x: cx, z: cz }, doorOpen: this.orla.places.doorOpen(p.id), carSpot: p.carSpot ? (([x, z]) => ({ x, z }))(toWorld(p, p.carSpot.u, p.carSpot.v)) : null, height: p.room.h };
        }),
      placeState: () => ({ current: this.orla.places.current?.id ?? null, indoor: this.orla.places.indoor, furnished: this.orla.places.furnished }),
      load: () => ({ total: this.loadTimer.totalMs, phases: this.loadTimer.phases }),
      audio: () => this.audio.debugState,
      ready: () => this.ready,
      stats: () => ({ ...this.orla.stats, civic: this.orla.civicStats, renderer: this.rendererKind, quality: this.profile.level, ...this.frameStats.summary() }),
      cars: () => this.vehicles.vehicles.map((v) => ({ id: v.id, model: v.spec.name, x: v.position.x, y: v.position.y, z: v.position.z, dynamic: v.dynamic })),
      car: () => {
        const v = this.vehicles.driven;
        if (!v) return null;
        const up = new Vector3(0, 1, 0).applyRotationQuaternionInPlace(v.root.rotationQuaternion!);
        return { id: v.id, model: v.spec.name, x: v.position.x, y: v.position.y, z: v.position.z, yaw: v.yaw, speed: v.speed, kmh: v.kmh, gear: v.gear, rpm: v.rpm, upY: up.y, contacts: v.wheels.filter((w) => w.contact).length, moto: v.isMoto, lean: v.lean, fallen: v.fallen, health: v.cond.health, steer: v.steerAngle, yawRate: v.dynamic ? Vector3.Dot(v.body.getAngularVelocity(), up) : 0 };
      },
      /** Qualquer veículo pelo id: posição, de pé ou caído, inclinação. */
      vehicle: (id: string) => {
        const v = this.vehicles.vehicles.find((o) => o.id === id);
        if (!v) return null;
        const up = new Vector3(0, 1, 0).applyRotationQuaternionInPlace(v.root.rotationQuaternion!);
        return { id: v.id, model: v.spec.name, x: v.position.x, y: v.position.y, z: v.position.z, yaw: v.yaw, speed: v.speed, upY: up.y, moto: v.isMoto, lean: v.lean, fallen: v.fallen, dynamic: v.dynamic, driven: v.driven, rider: v.moto?.hasRider ?? false, health: v.cond.health, lastImpact: v.lastImpact, jolts: v.joltLog.slice(-12) };
      },
      /** Leva um veículo parado para outro lugar (testes: tira da frente o carro do teste anterior). */
      moveVehicle: (id: string, x: number, z: number, yaw: number) => {
        const v = this.vehicles.vehicles.find((o) => o.id === id);
        if (!v || v.driven) return false;
        v.teleport(x, z, yaw, this.groundAt(x, z));
        return true;
      },
      /** O corpo do jogador está sentado na moto? (pai do corpo, quadril no mundo, inclinação) */
      rider: () => {
        const a = this.avatar;
        const r = a.root;
        const char = "char" in a ? a.char : null;
        const hips = char ? (char.nodes.get("pelvis") ?? char.nodes.get("Hips") ?? null) : null;
        const seat = this.vehicles.driven?.moto?.seat ?? null;
        return {
          seated: !!seat && r.parent === seat,
          visible: a.meshes.some((m) => m.isEnabled() && m.isVisible),
          hips: hips ? hips.getAbsolutePosition().asArray() : null,
          seat: seat ? seat.getAbsolutePosition().asArray() : null,
          root: r.getAbsolutePosition().asArray(),
          miss: this.riderMiss,
          grips: this.vehicles.driven?.moto?.riderTargets().grips.map((g) => g.asArray()) ?? null,
          pegs: this.vehicles.driven?.moto?.riderTargets().pegs.map((g) => g.asArray()) ?? null,
          hands: char ? ["hand_l", "hand_r"].map((n) => char.nodes.get(n)?.getAbsolutePosition().asArray() ?? null) : null,
          feet: char ? ["foot_l", "foot_r"].map((n) => char.nodes.get(n)?.getAbsolutePosition().asArray() ?? null) : null,
        };
      },
      simTime: () => this.simSeconds,
      /** Variedade dos prédios da cidade: quantos de cada tipo e onde ficam os postos, a igreja e as torres. */
      variety: () => {
        const v = this.orla.variety;
        const mid = (r: { x0: number; x1: number; z0: number; z1: number }) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
        return {
          counts: v.counts,
          buildings: this.orla.stats.buildings,
          postos: v.postos.map((p) => ({ name: p.name, ...mid(p.rect), facing: p.facing, corner: p.corner, rect: p.rect })),
          igreja: v.lots.filter((l) => l.kind === "igreja").map((l) => ({ ...mid(l.rect), facing: l.facing })),
          torres: v.buildings.filter((b) => b.floors >= 16).map((b) => ({ ...mid(b.rect), floors: b.floors, facing: b.facing })),
          lots: v.lots.map((l) => ({ kind: l.kind, ...mid(l.rect), facing: l.facing, rect: l.rect })),
          jardins: v.buildings.filter((b) => b.frontYard).map((b) => ({ ...mid(b.rect), facing: b.facing, yard: b.frontYard, rect: b.rect })),
        };
      },
      /** Região: estrada mais perto de um ponto, altura do relevo e números da malha. */
      region: (x?: number, z?: number, look = 14) => {
        const reg = this.orla.region;
        const at = x !== undefined && z !== undefined ? reg.net.roadAt(x, z, 40) : null;
        return {
          ...this.orla.regionStats,
          bairros: this.orla.bairros,
          roads: reg.net.roads.length,
          junctions: reg.net.junctions.length,
          at: at
            ? (() => {
                const road = reg.net.roads[at.r]!;
                // ponto no eixo e `look` m à frente no sentido da via (os testes guiam o carro por ele)
                const end = road.s[road.s.length - 1]!;
                const [px, pz] = pointAtLength(road.pts, at.s);
                const [ax, az] = pointAtLength(road.pts, Math.min(end, at.s + look));
                return { road: road.plan.id, name: road.plan.name, d: at.d, y: at.y, s: at.s, hw: road.hw, axis: { x: px, z: pz }, ahead: { x: ax, z: az } };
              })()
            : null,
          ground: x !== undefined && z !== undefined ? this.groundAt(x, z) : null,
        };
      },
      /** Coloca um carro na frente do jogador e entra nele (testes). */
      /** Coloca uma moto (0 Faísca, 1 Ventania) 4 m à frente do jogador e sobe nela. */
      spawnMoto: (index = 0, color = 0, enter = true) => {
        const f = this.player.feet;
        const yaw = this.rig.yaw;
        const px = f.x + Math.sin(yaw) * 4;
        const pz = f.z + Math.cos(yaw) * 4;
        const v = this.vehicles.spawnMoto(index, color, new Vector3(px, this.groundAt(px, pz) + 0.05, pz), yaw);
        this.registerVehicle(v);
        if (enter) this.enterVehicle(v);
        return v.id;
      },
      /** Moto do trânsito (com piloto) numa rua perto do jogador. */
      trafficMoto: (index = 0, min = 25, max = 70) => this.city.traffic?.spawnMotoNear(min, max, index)?.id ?? null,
      spawnCar: (spec = 1, color = 4, enter = true) => {
        const f = this.player.feet;
        const yaw = this.rig.yaw;
        const px = f.x + Math.sin(yaw) * 4;
        const pz = f.z + Math.cos(yaw) * 4;
        const v = this.vehicles.spawn(spec, color, new Vector3(px, this.groundAt(px, pz) + 0.05, pz), yaw);
        this.registerVehicle(v);
        if (enter) this.enterVehicle(v);
        return v.id;
      },
      exitCar: () => this.exitVehicle(),
      /** Entra num carro (ou moto) da cidade pelo id (ex.: um estacionado, "v12"); false se não existe. */
      enterCarById: (id: string) => {
        const v = this.vehicles.vehicles.find((c) => c.id === id && !c.ai && !c.remote);
        if (!v) return false;
        this.enterVehicle(v);
        return this.vehicles.driven === v;
      },
      /** Aviões pilotáveis: estado de cada um. */
      planes: () =>
        this.aircraft.planes.map((a) => ({
          id: a.id,
          model: a.spec.id,
          x: a.state.x,
          y: a.state.y,
          z: a.state.z,
          yaw: a.state.yaw,
          pitch: a.state.pitch,
          roll: a.state.roll,
          speed: a.state.speed,
          throttle: a.state.throttle,
          engine: a.state.engine,
          gear: a.state.gear,
          onGround: a.state.onGround,
          crashed: a.state.crashed,
          alt: a.altitude(this.aircraft.world),
          driven: a === this.aircraft.driven,
        })),
      /** Entra no avião do modelo (albatroz, bemtevi, garca, fragata), levando o jogador até ele. */
      enterPlane: (model = "albatroz") => {
        const a = this.aircraft.planes.find((p) => p.spec.id === model);
        if (!a || a.crashed) return false;
        this.player.teleport(a.position.add(new Vector3(-3, 0.1, 0)));
        this.enterAircraft(a);
        return this.aircraft.driven === a;
      },
      exitPlane: (force = false) => this.exitAircraft(force),
      /** Aviões da IA: fase, posição e velocidade de cada um. */
      traffic: () => this.traffic.info(),
      /** Acelera o ciclo dos aviões da IA (testes). */
      trafficSpeed: (k: number) => {
        this.traffic.timeScale = k;
      },
      /** Leva o avião da IA `i` para uma fase (testes). */
      trafficForce: (i: number, phase: TrafficPhase, s = 0) => this.traffic.force(i, phase, s),
      /** Leva o avião pilotado (parado) para (x, z), virado para `yaw`. */
      placePlane: (x: number, z: number, yaw: number) => {
        const a = this.aircraft.driven;
        if (!a) return false;
        a.state = parkedState(x, this.aircraft.world.ground(x, z), z, yaw);
        a.sync();
        this.player.teleport(a.position);
        return true;
      },
      /** Comando do avião no lugar do teclado (null volta ao teclado). */
      flightInput: (o: FlightInput | null) => {
        this.flightOverride = o;
      },
      /** Chão e água para o voo em (x, z). */
      flightGround: (x: number, z: number) => ({ ground: this.aircraft.world.ground(x, z), water: this.aircraft.world.water(x, z) }),
      /** Barcos (v0.24.0): estado de cada um (os da marina e da colônia, depois os da IA). */
      boats: () =>
        this.boats.all.map((b) => ({
          id: b.id,
          model: b.spec.id,
          kind: b.spec.kind,
          home: b.home?.id ?? null,
          place: b.home?.place ?? "ia",
          ai: !!b.route,
          x: b.state.x,
          y: b.state.y,
          z: b.state.z,
          yaw: b.state.yaw,
          pitch: b.state.pitch,
          roll: b.state.roll,
          speed: boatSpeed(b.state),
          u: b.state.u,
          engine: b.state.engine,
          aground: b.state.aground,
          hull: b.hull,
          sunk: b.sunk,
          visible: b.model.root.isEnabled(),
          driven: b === this.boats.driven,
          depth: waterDepthAt(b.state.x, b.state.z),
          surface: seaSurfaceAt(b.state.x, b.state.z),
        })),
      /** Entra no barco da vaga (id da vaga: marina-0, colonia-1…), levando o jogador até ele. */
      enterBoat: (home = "marina-0") => {
        const b = this.boats.boats.find((q) => q.home?.id === home);
        if (!b || b.sunk) return false;
        this.player.teleport(b.position.add(new Vector3(0, 0.5, 0)));
        this.enterBoat(b);
        return this.boats.driven === b;
      },
      exitBoat: (force = false) => this.exitBoat(force),
      /** Leva o barco pilotado (parado) para (x, z), virado para `yaw`. */
      placeBoat: (x: number, z: number, yaw: number) => {
        const b = this.boats.driven;
        if (!b) return false;
        b.state = floatingState(x, z, yaw, seaSurfaceAt(x, z));
        b.sync();
        this.player.teleport(b.position);
        return true;
      },
      /** Comando do barco no lugar do teclado (null volta ao teclado). */
      boatInput: (o: BoatInput | null) => {
        this.boatOverride = o;
      },
      /** Estraga (ou, negativo, conserta) o casco do barco pilotado (testes). */
      damageBoat: (amount: number) => {
        const b = this.boats.driven;
        if (!b) return false;
        b.hull = Math.max(1, Math.min(100, b.hull - amount));
        return true;
      },
      /** Fator de fuga pelo mar agora (1 = normal). */
      seaEscape: () => {
        const b = this.boats.driven;
        return seaEscapeBoost(!!b, b ? waterDepthAt(b.state.x, b.state.z) : 0, false);
      },
      /** Piloto: onde está o corpo e se aparece. */
      boatPilot: () => {
        const r = this.avatar.root;
        const p = r.getAbsolutePosition();
        return { parented: !!r.parent, visible: this.avatar.meshes.some((m) => m.isVisible && m.isEnabled()), x: p.x, y: p.y, z: p.z };
      },
      /** Topo do que tem colisão em (x, z), de cima para baixo (piso do píer, cais, telhado). */
      floorAt: (x: number, z: number, from = 40) => {
        const hit = this.physics.raycast(new Vector3(x, from, z), new Vector3(x, -10, z), { collideWith: MASK.world });
        return hit.hasHit ? hit.hitPoint.y : null;
      },
      /** Alerta: nível e quanto tempo sem a polícia ver (s). */
      wantedInfo: () => ({ level: this.city.wanted.level, unseen: this.city.wanted.unseen }),
      /** Água em (x, z): profundidade, superfície, píer. */
      seaAt: (x: number, z: number) => ({ depth: waterDepthAt(x, z), surface: seaSurfaceAt(x, z), pier: pierSolid(x, z) }),
      /** Leva o carro dirigido (parado) para outro ponto. */
      moveCar: (x: number, z: number, yaw: number) => this.vehicles.driven?.teleport(x, z, yaw, this.groundAt(x, z)),
      story: () => this.story.debug(),
      /** Guia: destino, quanto falta, pontos da rota e quantas vezes foi calculada. */
      guide: () => {
        const v = this.guideView;
        return { dest: v?.dest ?? null, remaining: v?.remaining ?? null, pts: v?.pts.length ?? 0, offEnd: v?.offEnd ?? null, waypoint: this.waypoint, plans: this.guide.plans, mapOpen: this.mapOpen };
      },
      setWaypoint: (x: number | null, z?: number) => this.setWaypoint(x === null ? null : { x, z: z ?? 0 }),
      openMap: () => this.openMap(),
      guideRoute: () => this.guideView?.pts.map((p) => ({ x: p.x, z: p.z })) ?? [],
      storySkip: () => this.story.skipTalk(),
      storyStart: (id: string) => this.story.startById(id),
      storyDone: (ids: string[]) => this.story.setDone(ids),
      storyAbort: () => this.story.abort(),
      /** O carro com motorista da missão pula para perto do destino (o seguir inteiro no CI levaria horas). */
      storyWarpDrive: (id: string) => this.story.warpDrive(id),
      charactersReady: () => !!this.characters,
      cityReady: () => this.city.started,
      /** Recebe cada aviso na hora em que sai (dois no mesmo quadro não se perdem, como olhando a tela). */
      onToast: (fn: (message: string) => void) => this.bus.on("ui:toast", ({ message }) => fn(message)),
      city: () => ({
        people: this.city.people?.people.filter((p) => p.role !== "policial").length ?? 0,
        alive: this.city.people?.people.filter((p) => p.alive).length ?? 0,
        dead: this.city.people?.people.filter((p) => !p.alive).length ?? 0,
        police: this.city.people?.people.filter((p) => p.role === "policial").length ?? 0,
        policeCars: this.city.police?.cars.length ?? 0,
        traffic: this.city.traffic?.cars.length ?? 0,
        wanted: this.city.wanted.level,
        health: this.city.playerCombat.health,
        money: this.city.playerCombat.money,
        ammo: this.city.playerCombat.ammo,
        reserve: this.city.playerCombat.reserve,
        weapon: this.city.playerCombat.weapon.id,
        aiming: this.city.playerCombat.aiming,
        trafficMoving: this.city.traffic?.cars.filter((c) => c.speed > 1).length ?? 0,
        arrest: this.city.arrestProgress,
      }),
      /** Viaturas: modo (rota, perseguir, parando, parada, perdida, bloqueio), distância e velocidade. */
      police: () => this.city.police?.debug() ?? [],
      /** Testes: força um bloqueio policial à frente do carro do jogador (precisa estar andando). */
      policeRoadblock: () => this.city.police?.tryRoadblock() ?? false,
      /** Testes: viatura na rua perto de (x, z), indo na direção `yaw`; e tirar todas. */
      policeAt: (x: number, z: number, yaw: number) => this.city.police?.spawnChaserAt(x, z, yaw) ?? false,
      policeClear: () => this.city.police?.clear(),
      /** Carro do trânsito mais perto do jogador, com a direção em que anda (testes de som). */
      nearestTraffic: () => {
        const f = this.player.feet;
        let best: { x: number; z: number; yaw: number; speed: number; d: number } | null = null;
        for (const c of this.city.traffic?.cars ?? []) {
          const d = Math.hypot(c.v.position.x - f.x, c.v.position.z - f.z);
          if (!best || d < best.d) best = { x: c.v.position.x, z: c.v.position.z, yaw: c.v.yaw, speed: c.speed, d };
        }
        return best;
      },
      /**
       * Trânsito de rua nos testes: liga ou desliga o surgimento de carros e
       * tira os civis a até `r` m do jogador (um carro do trânsito parado na
       * frente travava o teste da carona). Devolve quantos tirou.
       */
      streetTraffic: (on: boolean, r = 0) => {
        const t = this.city.traffic;
        if (!t) return 0;
        t.enabled = on;
        const f = this.player.feet;
        return r > 0 ? t.clearNear(f.x, f.z, r) : 0;
      },
      /** Carros do trânsito: posição, altura do chão embaixo, via e velocidade (testes da região). */
      trafficCars: () =>
        (this.city.traffic?.cars ?? []).map((c) => ({
          id: c.v.id,
          x: c.v.position.x,
          y: c.v.position.y,
          z: c.v.position.z,
          ground: this.groundAt(c.v.position.x, c.v.position.z),
          speed: c.speed,
          road: c.edge.road === undefined ? null : this.orla.region.net.roads[c.edge.road]!.plan.id,
          turning: c.turning,
          police: !!c.chase,
          /** Carro com destino (da história, ou o roubado): não é um carro qualquer do trânsito. */
          goal: !!c.goal,
          moto: c.v.isMoto,
          rider: c.v.moto?.hasRider ?? false,
          lean: c.v.lean,
          yaw: c.v.yaw,
        })),
      /**
       * Ponto da faixa por onde este carro do trânsito vai passar, `dist` metros
       * à frente no caminho atual (até o fim dele): em rua curva, a linha reta
       * à frente sai da faixa.
       */
      trafficAhead: (id: string, dist: number) => {
        const c = this.city.traffic?.cars.find((t) => t.v.id === id);
        if (!c) return null;
        const p = sampleTrafficPath(c.path, Math.min(c.s + dist, c.path.len - 0.5));
        return { x: p.x, z: p.z, yaw: p.yaw, along: Math.min(dist, c.path.len - 0.5 - c.s) };
      },
      /** Pedestres andando (não atendentes): posição e altura do chão embaixo. */
      pedestrians: () =>
        (this.city.people?.people ?? [])
          .filter((p) => p.alive && p.role === "pedestre")
          .map((p) => ({ x: p.feet.x, y: p.feet.y, z: p.feet.z, ground: this.groundAt(p.feet.x, p.feet.z) })),
      /** Pessoa viva mais perto do jogador, fora das lojas (testes de combate). */
      nearestPerson: () => {
        const f = this.player.feet;
        let best: { id: string; x: number; z: number; d: number; role: string } | null = null;
        for (const p of this.city.people?.people ?? []) {
          if (!p.alive || p.role === "atendente" || p.role === "cliente" || p.role === "contato") continue;
          const d = Vector3.Distance(p.feet, f);
          if (!best || d < best.d) best = { id: p.id, x: p.feet.x, z: p.feet.z, d, role: p.role };
        }
        return best;
      },
      /** Testes: mata ou fere uma pessoa (dano vindo do jogador). */
      hurtPerson: (id: string, amount = 999) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        p?.damage(amount, this.player.feet.clone(), { head: false, byPlayer: true, weapon: "punhos" });
        return p ? { alive: p.alive, health: p.health } : null;
      },
      /** Testes: posição de ossos (cabeça, quadril, mão) de uma pessoa, para medir tremores. */
      personBones: (id: string) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        if (!p) return null;
        // a cadeia inteira (pai antes do filho): o gesto por cima da animação já vale nesta leitura
        const force = (n: TransformNode | null): void => {
          if (!n) return;
          force(n.parent as TransformNode | null);
          n.computeWorldMatrix(true);
        };
        const at = (n: string) => {
          const node = p.char.nodes.get(n);
          if (!node) return null;
          force(node);
          const v = node.getAbsolutePosition();
          return [v.x, v.y, v.z];
        };
        return { root: [p.feet.x, p.feet.y, p.feet.z], yaw: p.yaw, state: p.state, base: p.anim.current, upper: p.anim.currentUpper, head: at("Head"), hips: at("pelvis"), hand: at("hand_r"), knee: at("calf_r"), foot: at("foot_r"), kick: p.kickPhase };
      },
      people: () => (this.city.people?.people ?? []).map((p) => ({ id: p.id, role: p.role, state: p.state, alive: p.alive, x: p.feet.x, y: p.feet.y, z: p.feet.z, health: p.health, height: p.height, temper: p.temper, activity: p.activity, lying: p.lying, chair: p.chair, base: p.anim.current, upper: p.anim.currentUpper ?? null, style: p.char.look.style ?? null, build: p.char.look.build ?? "forte", meshes: p.char.meshes.length })),
      /** Testes: põe uma pessoa num ponto (para ver se ninguém atravessa ninguém). */
      placePerson: (id: string, x: number, z: number) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        if (!p) return false;
        p.feet.x = x;
        p.feet.z = z;
        return true;
      },
      /** Testes: faz uma pessoa chutar (pelada) para medir a perna. */
      kickPerson: (id: string) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        p?.kick();
        return !!p;
      },
      /** Quadras da areia: partida, placar, bola e jogadores (v0.23.0). */
      sports: () => this.city.beachSports.status(),
      sportsCrew: (id: string) => this.city.beachSports.crewOf(id),
      /** Pessoas que apareceram no terminal do aeroporto. */
      terminalCrowd: () => this.city.terminalCrowd.count,
      /** Banhistas por atividade, toalhas na areia e cadeiras ocupadas. */
      beach: () => this.city.people?.beachStats() ?? null,
      /** Testes: banhista fazendo uma atividade perto do jogador (deitado, cadeira, nadando...). */
      spawnBather: (activity: BeachActivity) => this.city.people?.spawnBatherDoing(activity) ?? null,
      /** Gotas no ar, manchas e poças de sangue agora. */
      blood: () => this.city.effects.blood.stats,
      /** Soco do jogador numa pessoa (como se tivesse acertado). */
      punchPerson: (id: string) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        p?.damage(14, this.player.feet.clone(), { head: false, byPlayer: true, weapon: "punhos" });
        return p ? { alive: p.alive, health: p.health, state: p.state } : null;
      },
      playerHealth: () => this.city.playerCombat.health,
      /** Lojas, banco, garagens e oficina (testes). */
      commerce: () => this.city.commerce.debug(),
      /** Carro guardado na garagem `placeId` (id, para `carCond`). */
      garageCar: (placeId: string) => this.city.commerce.garageCarId(placeId),
      panelChoose: (i: number) => this.city.commerce.choose(i),
      /** Imóveis à venda e esconderijos (v0.20.0): onde ficam porta, cama e armário, e de quem são. */
      homes: () => {
        const c = this.city.commerce;
        const w = (p: PlaceSpec, u: number, v: number) => (([x, z]) => ({ x, z }))(toWorld(p, u, v));
        return {
          stash: { ...c.stash },
          inOwnHome: c.inOwnHome(),
          hiding: this.city.police?.hideAtHome() ?? false,
          wanted: this.city.wanted.level,
          unseen: this.city.wanted.unseen,
          markers: this.city.minimap().places.filter((m) => m.kind === "imovel" || m.kind === "esconderijo"),
          current: this.orla.places.current?.id ?? null,
          list: this.orla.places.places
            .filter((p) => p.home)
            .map((p) => ({
              id: p.id,
              name: p.name,
              price: p.home!.price,
              tier: p.home!.tier,
              owned: c.homes.has(p.id),
              locked: this.orla.places.isLocked(p.id),
              door: doorWorld(p, 0.9),
              doorIn: w(p, p.door.u, 1.2),
              doorOpen: this.orla.places.doorOpen(p.id),
              plaque: this.scene.getMeshByName(`placa-venda-${p.id}`)?.isEnabled() ?? false,
              inwardYaw: worldYaw(p, 0),
              bed: w(p, p.home!.bed.u, p.home!.bed.v),
              stash: w(p, p.home!.stash.u, p.home!.stash.v),
              center: w(p, (p.room.u0 + p.room.u1) / 2, p.room.v1 / 2),
              row: p.row,
            })),
        };
      },
      /** Pontos de facção nas comunidades (v0.21.0): dono, fase, membros, caixa e ícones do mapa. */
      factions: () => ({ ...this.city.factions.debug(), markers: this.city.minimap().places.filter((m) => m.kind.startsWith("faccao-")) }),
      /** Adianta o relógio das facções (teste da retomada). */
      factionsAdvance: (seconds: number) => this.city.factions.advance(seconds),
      clerk: (id: string) => this.city.commerce.clerkOf(id),
      setMoney: (n: number) => (this.city.playerCombat.money = n),
      // polícia aérea (v0.26.0)
      heli: () => this.city.heli?.debug() ?? null,
      heliMarker: () => this.city.minimap().heli,
      heliSpawn: () => this.city.heli?.spawn() ?? false,
      heliClear: () => this.city.heli?.remove(),
      heliAuto: (on: boolean) => {
        if (this.city.heli) this.city.heli.auto = on;
      },
      /** Visto pela polícia agora (carros, a pé ou o helicóptero). */
      policeSeen: () => this.city.police?.seen ?? false,
      /** Testes: tira os policiais a pé (o teste do helicóptero não quer o jogador preso). */
      despawnPolice: () => {
        const ppl = this.city.people;
        if (!ppl) return 0;
        const cops = ppl.people.filter((p) => p.role === "policial");
        for (const p of cops) ppl.despawn(p);
        return cops.length;
      },
      /**
       * Testes: `n` tiros do jogador no meio do helicóptero (pelo mesmo caminho
       * do tiro do jogo). Devolve quantos acertaram o helicóptero.
       */
      heliShoot: (n = 1) => {
        const heli = this.city.heli;
        const d = heli?.debug();
        if (!heli || !d) return null;
        const before = heli.hits;
        const from = this.player.feet.add(new Vector3(0, 1.45, 0));
        const to = new Vector3(d.x, d.y + 1.7, d.z);
        for (let i = 0; i < n; i++) this.city.combat.fire(from, to.subtract(from).normalize(), WEAPONS.pistola, { byPlayer: true, shooterId: "jogador", spread: 0, rnd: () => 0.5 });
        return { hits: heli.hits - before, health: heli.state?.health ?? null, phase: heli.state?.phase ?? null };
      },
      // crimes na rua (v0.25.0)
      street: () => this.city.street?.debug() ?? null,
      streetStart: (kind: "assalto" | "briga" | "abordagem" | "carro", cop?: boolean) => this.city.street?.start(kind, cop) ?? false,
      /** O texto do botão de usar agora (o que estiver em foco). */
      usePrompt: () => this.interaction.focused?.getPrompt() ?? null,
      /** Aperta o botão de usar (como E); devolve a mensagem, se houver. */
      use: () => {
        const r = this.interaction.interact();
        if (r?.message) this.bus.emit("ui:toast", { message: r.message });
        return r ? (r.message ?? "") : null;
      },
      /** Abordagem (v0.36.0): entrega o dinheiro ao assaltante, como o botão de usar. */
      streetPay: () => this.city.street?.pay() ?? false,
      streetPrompt: () => this.city.street?.holdupPrompt()?.text ?? null,
      streetClear: () => this.city.street?.clear(),
      streetAuto: (on: boolean, timer?: number) => {
        if (!this.city.street) return;
        this.city.street.auto = on;
        if (timer !== undefined) this.city.street.timer = timer;
      },
      /**
       * Testes: o jogador encosta na pessoa e dá um soco nela pelo mesmo caminho
       * do botão de ataque (conta como crime ou não, como no jogo).
       */
      punchAt: (id: string) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        if (!p) return null;
        const pl = this.player.feet;
        const dx = p.feet.x - pl.x;
        const dz = p.feet.z - pl.z;
        const d = Math.hypot(dx, dz) || 1;
        const at = new Vector3(p.feet.x - (dx / d) * 0.8, p.feet.y + 0.05, p.feet.z - (dz / d) * 0.8);
        const yaw = Math.atan2(dx, dz);
        this.player.teleport(at, yaw);
        const pc = this.city.playerCombat;
        pc.feet.copyFrom(at);
        pc.cooldown = 0;
        const hit = pc.punch(this.city.combat, yaw);
        return { hit: hit?.id ?? null, alive: p.alive, health: p.health, state: p.state };
      },
      setHealth: (n: number) => (this.city.playerCombat.health = n),
      /** Munição de reserva e colete do jogador (testes do armário do esconderijo). */
      gear: () => ({ reserve: this.city.playerCombat.reserve, armor: this.city.playerCombat.armor }),
      setBank: (n: number) => (this.city.commerce.bank.balance = n),
      setGear: (reserve: number, armor: number) => {
        this.city.playerCombat.reserve = reserve;
        this.city.playerCombat.armor = armor;
      },
      outfit: () => ({ index: this.city.commerce.outfit, top: this.city.avatar?.char.look.topColor ?? null }),
      /** Tiro do jogador numa pessoa, sem precisar mirar (testes do sangue). */
      shootPerson: (id: string, head = false) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        if (!p) return null;
        const from = this.player.feet.add(new Vector3(0, 1.45, 0));
        const to = p.feet.add(new Vector3(0, head ? p.height * 0.93 : p.height * 0.7, 0));
        const r = this.city.combat.fire(from, to.subtract(from).normalize(), { ...WEAPONS.pistola, damage: 20 }, { byPlayer: true, shooterId: "jogador", spread: 0, rnd: () => 0.5 });
        return { hit: r.target?.id ?? null, alive: p.alive, health: p.health, dist: r.distance, want: Vector3.Distance(from, to), from: from.asArray(), to: to.asArray() };
      },
      /** Testes: a linha de tiro do jogador até a pessoa está livre? Se não, a que distância bate em parede ou carro. */
      lineOfFire: (id: string) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        if (!p) return null;
        const from = this.player.feet.add(new Vector3(0, 1.45, 0));
        const to = p.feet.add(new Vector3(0, p.height * 0.7, 0));
        const mask = { collideWith: MASK.world | MASK.vehicle };
        const hit = this.physics.raycast(from, to, mask);
        const blockedAt = hit.hasHit ? Vector3.Distance(from, hit.hitPointWorld) : null;
        // de volta também: um raio que começa dentro de um prédio não acusa a parede
        const back = this.physics.raycast(to, from, mask).hasHit;
        return { clear: blockedAt === null && !back, blockedAt, back, dist: Vector3.Distance(from, to) };
      },
      setWanted: (n: number) => {
        this.city.wanted.level = Math.max(0, Math.min(5, n));
        this.city.wanted.unseen = 0;
      },
      clearWanted: () => this.city.wanted.clear(),
      /** Testes: nada do cenário entre os dois pontos (a câmera da conversa enxerga quem fala?). */
      lineClear: (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => this.lineClear(a, b),
      hurtPlayer: (n: number) => this.city.playerCombat.damage(n),
      /** Vibrações tocadas (aparelho, força, duração) e a opção ligada ou não. */
      haptics: () => ({ enabled: this.haptics.enabled, log: [...this.haptics.log], device: this.input.lastDevice }),
      setVibration: (on: boolean) => this.updateSettings({ vibration: on }),
      /** Onde o jogador reaparece depois do hospital e da delegacia (calçada livre perto de cada um). */
      respawnSpots: () => {
        const f = this.player.feet;
        return { hospital: this.city.planTrip("hospital", f.x, f.z, 0).exit, preso: this.city.planTrip("preso", f.x, f.z, 0).exit };
      },
      /** Para onde vai quem cai ferido ou é preso em (x, z) com `stars` estrelas (v0.11.0). */
      planTrip: (reason: "hospital" | "preso", x: number, z: number, stars = 0) => this.city.planTrip(reason, x, z, stars),
      /** Viaturas paradas nas delegacias: onde estão e se alguém pegou. */
      parkedPolice: () => this.city.parkedPolice,
      parkedAmbulances: () => this.city.parkedAmbulances,
      // comércio de balcão (v0.17.0): lojas dos bairros, caixas 24h e ambulantes
      counters: () => this.orla.counters.map((c) => ({ id: c.id, name: c.name, kind: c.kind, district: c.district, x: c.x, y: c.y, z: c.z, at: c.at, clerk: c.clerk, bank: c.bank, items: c.items.length })),
      balcoesStats: () => this.orla.bairros.balcoes,
      /** Testes: prende o jogador agora, com o alerta que ele tiver. */
      arrestPlayer: () => this.city.forceDown("preso"),
      /** Última ida ao hospital, à delegacia ou ao presídio. */
      lastTrip: () => this.city.lastTrip,
      // ---- carro estragado e gasolina (v0.11.1) ----
      /** Estado de um carro (o dirigido, ou pelo id). */
      carCond: (id?: string) => {
        const v = id ? this.vehicles.vehicles.find((c) => c.id === id) : this.vehicles.driven;
        if (!v) return null;
        const c = v.cond;
        return { id: v.id, state: v.state, health: c.health, fuel: c.fuel, tank: c.tank, burning: c.burning, wrecked: c.wrecked, byPlayer: v.byPlayer, dynamic: v.dynamic, ai: v.ai, speed: v.speed, present: this.vehicles.vehicles.includes(v), x: v.position.x, y: v.position.y, z: v.position.z, lastImpact: v.lastImpact };
      },
      /** Muda a lataria (0–100) e a gasolina (0–1 do tanque) de um carro. */
      setCar: (o: { id?: string; health?: number; fuel?: number }) => {
        const v = o.id ? this.vehicles.vehicles.find((c) => c.id === o.id) : this.vehicles.driven;
        if (!v) return false;
        if (typeof o.health === "number") v.cond.health = o.health;
        if (typeof o.fuel === "number") v.cond.fuel = o.fuel * v.cond.tank;
        v.syncState();
        return true;
      },
      /** Põe o carro dirigido andando para a frente a `speed` m/s (batidas nos testes). */
      pushCar: (speed: number) => {
        const v = this.vehicles.driven;
        if (v) v.setForwardSpeed(speed);
        return !!v;
      },
      /** Explode um carro agora. */
      explodeCar: (id?: string) => {
        const v = id ? this.vehicles.vehicles.find((c) => c.id === id) : this.vehicles.driven;
        if (v) this.vehicles.explode(v);
        return !!v;
      },
      /** Tiro de pistola do jogador de um ponto para outro (acerta o que estiver no caminho). */
      shootAt: (from: [number, number, number], to: [number, number, number]) => {
        const a = Vector3.FromArray(from);
        const r = this.city.combat.fire(a, Vector3.FromArray(to).subtract(a).normalize(), WEAPONS.pistola, { byPlayer: true, shooterId: "jogador", spread: 0, rnd: () => 0.5 });
        return { target: r.target?.id ?? null, dist: r.distance, point: r.point.asArray() };
      },
      /** Partículas vivas de fumaça, fogo e explosão. */
      carFx: () => this.city.carFx.counts(),
      /** Postos: nome e a cobertura onde abastece. */
      postos: () => this.orla.variety.postos.map((p) => ({ id: p.id, name: p.name, ...canopyRect(p) })),
      /** Hospitais, delegacias e o presídio: nome, tipo, centro, frente e saída. */
      /** Lotes dos bairros novos (galpões, sítios, padaria...), de um tipo ou todos. */
      /** Tamanho do canvas na página e da imagem desenhada (para ver se ficou achatada). */
      screen: () => ({ cssW: this.engine.getRenderingCanvas()!.clientWidth, cssH: this.engine.getRenderingCanvas()!.clientHeight, renderW: this.engine.getRenderWidth(), renderH: this.engine.getRenderHeight() }),
      lots: (kind?: string) => this.orla.districtLots.filter((l) => !kind || l.kind === kind).map((l) => ({ kind: l.kind, district: l.district, x: l.x, z: l.z, yaw: l.yaw, w: l.w, d: l.d, y: l.y, name: l.site?.name ?? null })),
      civic: () => this.orla.civic.map((c) => ({ id: c.id, kind: c.kind, name: c.name, district: c.district, x: c.x, z: c.z, y: c.y, yaw: c.yaw, w: c.w, d: c.d, yard: c.yard, exit: c.exit })),
      /** Distância (m) do jogador até a parede de prédio mais perto (0 = dentro de um prédio). */
      wallGap: () => {
        const f = this.player.feet;
        let best = Infinity;
        for (const b of this.layout.buildings) {
          const r = b.rect;
          best = Math.min(best, Math.hypot(Math.max(r.x0 - f.x, 0, f.x - r.x1), Math.max(r.z0 - f.z, 0, f.z - r.z1)));
        }
        // prédios públicos dos bairros (plantas giradas)
        for (const c of this.orla.civic) {
          const dx = f.x - c.x;
          const dz = f.z - c.z;
          const lx = Math.cos(c.yaw) * dx - Math.sin(c.yaw) * dz;
          const lz = Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz;
          best = Math.min(best, Math.hypot(Math.max(Math.abs(lx) - c.w / 2, 0), Math.max(Math.abs(lz) - c.d / 2, 0)));
        }
        return best;
      },
      /** Altura (mundo) de alguns ossos do jogador, para conferir a pose (ex.: nado na linha d'água). */
      avatarBones: () => {
        const a = this.city.avatar;
        if (!a) return null;
        const out: Record<string, number[]> = {};
        for (const n of ["pelvis", "spine_03", "Head", "hand_r", "foot_l"]) {
          const node = a.char.nodes.get(n);
          if (!node) continue;
          node.computeWorldMatrix(true);
          const p = node.getAbsolutePosition();
          out[n] = [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)];
        }
        return out;
      },
      avatarAnim: () => {
        const a = this.city.avatar;
        if (!a) return null;
        const groups = [...a.char.animatorGroups.values()];
        return { base: a.anim.current, upper: a.anim.currentUpper, pistol: a.pistol.isVisible, playing: this.scene.animationGroups.filter((g) => g.isPlaying && g.name.startsWith("jogador:")).map((g) => `${g.name}@${g.weight.toFixed(2)}${g.mask && !g.mask.disabled ? "M" : ""}`), total: groups.length };
      },
      setArmed: (on: boolean) => {
        const pc = this.city.playerCombat;
        if (pc.armed !== on) pc.nextWeapon();
      },
      /** Mira (botão direito) e dispara (esquerdo) na direção de um ponto. */
      aimAt: (x: number, y: number, z: number) => this.rig.aimAt(new Vector3(x, y, z)),
      personPos: (id: string) => {
        const p = this.city.people?.people.find((q) => q.id === id);
        return p ? { x: p.feet.x, y: p.feet.y, z: p.feet.z, alive: p.alive } : null;
      },
      /** Monta pessoas na frente da câmera (testes e capturas). */
      showcase: async (
        looks: Array<{ ctx: "rua" | "praia" | "policia" | "atendente" | "jogador"; seed: number; clip: string; x: number; z: number; yaw: number; style?: string; body?: "m" | "f"; build?: string }>,
      ) => {
        const lib = await this.charactersPromise;
        if (!lib) return 0;
        const { randomLook } = await import("../characters/looks");
        const { styledLook } = await import("../characters/styles");
        const { createRng } = await import("./math");
        for (const [i, l] of looks.entries()) {
          const rng = createRng(l.seed);
          const look = l.style ? styledLook(rng, l.style as Parameters<typeof styledLook>[1], l.body) : randomLook(rng, l.ctx);
          if (l.build) look.build = l.build as typeof look.build;
          const c = lib.create(`vitrine${i}`, look, [l.clip]);
          this.vitrine.push(c);
          c.root.position.set(l.x, 0.15, l.z);
          c.root.rotation.y = l.yaw;
          for (const m of c.meshes) this.env.addShadowCaster(m);
          c.animator.play(l.clip, { fade: 0 });
          this.scene.onBeforeRenderObservable.add(() => c.animator.update(this.engine.getDeltaTime() / 1000));
        }
        return looks.length;
      },
      /** Pessoas montadas pela vitrine: estilo, biotipo, malhas e medidas do corpo (testes). */
      vitrine: () =>
        this.vitrine.map((c) => {
          const body = c.meshes.reduce((a, b) => (b.getTotalVertices() > a.getTotalVertices() ? b : a));
          const bb = body.getBoundingInfo().boundingBox;
          return {
            id: c.id,
            style: c.look.style ?? null,
            body: c.look.body,
            build: c.look.build ?? "forte",
            acc: (c.look.acc ?? []).map((a) => a.kind),
            layers: (c.look.layers ?? []).map((a) => a.kind),
            meshes: c.meshes.map((m) => m.name.slice(c.id.length + 1)),
            enabled: c.meshes.every((m) => m.isEnabled() && !!m.material),
            weight: c.animatorGroups.size ? Math.max(...[...c.animatorGroups.values()].map((g) => g.weight)) : 0,
            size: { x: bb.maximum.x - bb.minimum.x, y: bb.maximum.y - bb.minimum.y, z: bb.maximum.z - bb.minimum.z },
          };
        }),
      carDebug: () => {
        const v = this.vehicles.driven;
        if (v) v.debugEnabled = true;
        return v ? { steer: v.steerAngle, input: { ...v.input }, wheels: v.debug } : null;
      },
      carRaw: () => this.vehicles.driven,
    };
  }
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
