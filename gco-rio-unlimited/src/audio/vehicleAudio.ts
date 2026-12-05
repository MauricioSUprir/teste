import { clamp } from "../core/math";

/**
 * Sons de veículos sintetizados (sem arquivos): motor a combustão, pneus,
 * vento, cantada de pneu, sirene da polícia e buzina. Tudo com nós nativos do
 * Web Audio (sem AudioWorklet), para rodar leve também no celular.
 *
 * Fontes no mundo têm lado (esquerda/direita), volume e abafamento pela
 * distância e efeito Doppler (o tom sobe chegando e cai indo embora).
 */

/** Posição e direção de quem ouve (a câmera). */
export interface Listener {
  x: number;
  z: number;
  yaw: number;
}

const SOUND_SPEED = 343;

/** Pan (−1 esquerda, +1 direita) de um ponto em relação a quem ouve. */
export function panFor(l: Listener, x: number, z: number): number {
  const dx = x - l.x;
  const dz = z - l.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.5) return 0;
  // direita da câmera: (cos yaw, −sin yaw) — frente é (sin yaw, cos yaw)
  const right = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d;
  return clamp(right * 0.85, -0.85, 0.85);
}

/**
 * Desvio de tom (em cents) pelo efeito Doppler: `radial` é a velocidade com
 * que a distância cresce (m/s; negativa chegando perto).
 */
export function dopplerCents(radial: number): number {
  const v = clamp(radial, -60, 60);
  return clamp(1200 * Math.log2(SOUND_SPEED / (SOUND_SPEED + v)), -320, 320);
}

/** Abafamento do ar e dos prédios: frequência de corte pela distância. */
export function distanceCutoff(d: number): number {
  return 9000 / (1 + d / 35) + 350;
}

/** Ganho pela distância (1 a `ref` metros). */
export function distanceGain(d: number, ref: number): number {
  return ref / (ref + Math.max(0, d));
}

/**
 * Espectro do pulso do escapamento na frequência de explosão: um pulso curto
 * tem muitos harmônicos que caem devagar; o 2º e o 3º dão o "ronco".
 */
function exhaustWave(ctx: BaseAudioContext): PeriodicWave {
  const n = 48;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    const body = k === 2 ? 1.5 : k === 3 ? 1.15 : k === 5 ? 0.8 : 1;
    const a = body / Math.pow(k, 0.9);
    // fases espalhadas (pulso assimétrico, menos "zumbido" de sintetizador)
    const ph = k * 1.7 + (k % 3) * 0.6;
    re[k] = a * Math.cos(ph);
    im[k] = a * Math.sin(ph);
  }
  return ctx.createPeriodicWave(re, im);
}

/**
 * Componente de meia ordem (uma volta do virabrequim): cilindros nunca são
 * iguais, então a cada volta a explosão varia um pouco — é o "batidão" da
 * marcha lenta.
 */
function crankWave(ctx: BaseAudioContext): PeriodicWave {
  const n = 12;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  im[1] = 1;
  im[3] = 0.45;
  re[5] = 0.25;
  im[7] = 0.12;
  return ctx.createPeriodicWave(re, im);
}

const buffers = new WeakMap<BaseAudioContext, { white: AudioBuffer; brown: AudioBuffer }>();

/** Ruídos branco e marrom em laço (gerados uma vez por contexto). */
export function noiseBuffers(ctx: BaseAudioContext): { white: AudioBuffer; brown: AudioBuffer } {
  let b = buffers.get(ctx);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * 2);
  const white = ctx.createBuffer(1, len, ctx.sampleRate);
  const brown = ctx.createBuffer(1, len, ctx.sampleRate);
  const w = white.getChannelData(0);
  const br = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]!) / 1.02;
    br[i] = last * 3.5;
  }
  // emenda: o fim vira o começo aos poucos (sem estalo no laço)
  const fade = Math.floor(ctx.sampleRate * 0.03);
  for (const d of [w, br]) {
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i]! * t + d[len - fade + i]! * (1 - t);
    }
  }
  b = { white, brown };
  buffers.set(ctx, b);
  return b;
}

function loop(ctx: BaseAudioContext, buffer: AudioBuffer, rate = 1): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.loopEnd = buffer.duration - 0.03;
  s.playbackRate.value = rate;
  // começa em ponto aleatório: duas fontes do mesmo ruído não ficam em fase
  s.start(0, Math.random() * (buffer.duration - 0.1));
  return s;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q = 0.7, gainDb = 0): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.gain.value = gainDb;
  return f;
}

function gainNode(ctx: BaseAudioContext, v: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}

/** Saturação suave (alto-falante da sirene, escapamento forçado). */
function softClip(ctx: BaseAudioContext, drive: number, oversample: OverSampleType = "none"): WaveShaperNode {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / k;
  }
  const ws = ctx.createWaveShaper();
  ws.curve = curve;
  ws.oversample = oversample;
  return ws;
}

export interface EngineState {
  /** rotação do motor */
  rpm: number;
  /** pé no acelerador, 0 a 1 */
  load: number;
  /** velocidade do carro (m/s, valor absoluto) */
  speed: number;
}

/**
 * Motor de 4 cilindros: explosão (rpm/60 × 2 por segundo) passando pelo
 * escapamento, que tem ressonâncias fixas — por isso o timbre muda com a
 * rotação, como num carro de verdade. Com o pé embaixo o som abre e ganha
 * aspereza; sem acelerar fica abafado (freio motor).
 */
export class EngineVoice {
  private readonly osc: OscillatorNode;
  private readonly crank: OscillatorNode;
  private readonly crankGain: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly body: GainNode;
  private readonly intake: BiquadFilterNode;
  private readonly intakeGain: GainNode;
  private readonly roadFilter: BiquadFilterNode;
  private readonly road: GainNode;
  private readonly air: BiquadFilterNode;
  readonly out: GainNode;
  readonly pan: StereoPannerNode;
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private jitter = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    dest: AudioNode,
    /** versão simples (carros do trânsito): sem admissão nem meia ordem */
    readonly lite: boolean,
  ) {
    const { white, brown } = noiseBuffers(ctx);
    this.out = gainNode(ctx, 0);
    this.pan = ctx.createStereoPanner();
    this.air = filter(ctx, "lowpass", 8000, 0.5);
    this.out.connect(this.air).connect(this.pan).connect(dest);

    // explosões
    this.osc = ctx.createOscillator();
    this.osc.setPeriodicWave(exhaustWave(ctx));
    this.osc.frequency.value = 30;
    this.crank = ctx.createOscillator();
    this.crank.setPeriodicWave(crankWave(ctx));
    this.crank.frequency.value = 15;
    this.crankGain = gainNode(ctx, lite ? 0 : 0.35);
    // escapamento: ressonâncias fixas (corpo do silencioso e do cano)
    // (o do jogador com sobreamostragem: sem chiado de serrilhado nos agudos)
    const shaper = softClip(ctx, lite ? 1.2 : 1.8, lite ? "none" : "2x");
    const res1 = filter(ctx, "peaking", 105, 1.4, 9);
    const res2 = filter(ctx, "peaking", 380, 2.2, 5);
    this.tone = filter(ctx, "lowpass", 600, 0.9);
    this.body = gainNode(ctx, 0.5);
    this.osc.connect(shaper);
    if (!lite) this.crank.connect(this.crankGain).connect(shaper);
    shaper.connect(res1).connect(res2).connect(this.tone).connect(this.body).connect(this.out);

    // admissão e combustão: ruído que pulsa no ritmo das explosões
    this.intake = filter(ctx, "bandpass", 400, 1.1);
    this.intakeGain = gainNode(ctx, 0);
    if (!lite) {
      const pulse = gainNode(ctx, 0.5);
      const depth = gainNode(ctx, 0.45);
      this.osc.connect(depth).connect(pulse.gain);
      const n = loop(ctx, white, 1);
      n.connect(this.intake).connect(pulse).connect(this.intakeGain).connect(this.out);
      this.sources.push(n);
      this.nodes.push(pulse, depth);
    }

    // pneu no asfalto
    this.roadFilter = filter(ctx, "lowpass", 300, 0.6);
    this.road = gainNode(ctx, 0);
    const rn = loop(ctx, brown, lite ? 1.3 : 1);
    rn.connect(this.roadFilter).connect(this.road).connect(this.out);
    this.sources.push(rn);

    this.osc.start();
    if (!lite) this.crank.start();
    this.sources.push(this.osc, this.crank);
    this.nodes.push(this.out, this.pan, this.air, this.crankGain, shaper, res1, res2, this.tone, this.body, this.intake, this.intakeGain, this.roadFilter, this.road);
  }

  /** Atualiza o motor; `level` é o volume final (0 desliga). */
  update(s: EngineState, level: number, cutoff = 8000, detuneCents = 0): void {
    const t = this.ctx.currentTime;
    const load = clamp(s.load, 0, 1);
    // pequena irregularidade (motor real nunca é um tom perfeito)
    this.jitter += (Math.random() - 0.5) * 0.6 - this.jitter * 0.2;
    const f = (s.rpm / 60) * 2;
    const cents = detuneCents + this.jitter * 4;
    this.osc.frequency.setTargetAtTime(f, t, 0.04);
    this.osc.detune.setTargetAtTime(cents, t, 0.05);
    this.crank.frequency.setTargetAtTime(f / 2, t, 0.04);
    this.crank.detune.setTargetAtTime(cents, t, 0.05);
    // marcha lenta: meia ordem forte (batidão); em giro alto ela some
    this.crankGain.gain.setTargetAtTime(0.42 * clamp(1.6 - s.rpm / 2500, 0.15, 1), t, 0.1);
    // com carga o som abre; sem carga fica abafado
    const rpmN = clamp((s.rpm - 800) / 5500, 0, 1);
    this.tone.frequency.setTargetAtTime(240 + load * 950 + rpmN * 850, t, 0.06);
    this.body.gain.setTargetAtTime(0.42 + load * 0.38 + rpmN * 0.12, t, 0.08);
    this.intake.frequency.setTargetAtTime(Math.min(3200, f * 6 + 250), t, 0.06);
    this.intakeGain.gain.setTargetAtTime(load * (0.08 + rpmN * 0.12), t, 0.08);
    // rodagem: grave que sobe com a velocidade
    const kmh = s.speed * 3.6;
    this.roadFilter.frequency.setTargetAtTime(220 + kmh * 6, t, 0.15);
    this.road.gain.setTargetAtTime(clamp(kmh / 90, 0, 1.3) ** 1.4 * (this.lite ? 0.9 : 0.55), t, 0.15);
    this.air.frequency.setTargetAtTime(cutoff, t, 0.1);
    this.out.gain.setTargetAtTime(level, t, level > 0 ? 0.06 : 0.2);
  }

  setPan(p: number): void {
    this.pan.pan.setTargetAtTime(p, this.ctx.currentTime, 0.05);
  }

  dispose(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // já parado
      }
      s.disconnect();
    }
    for (const n of this.nodes) n.disconnect();
  }
}

/**
 * Do carro que o jogador dirige: motor + vento + cantada de pneu.
 */
export class PlayerCarSound {
  readonly engine: EngineVoice;
  private readonly wind: GainNode;
  private readonly windFilter: BiquadFilterNode;
  private readonly squeal: GainNode;
  private readonly squealFilter: BiquadFilterNode;
  private squealWobble = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    dest: AudioNode,
  ) {
    const { white } = noiseBuffers(ctx);
    this.engine = new EngineVoice(ctx, dest, false);
    this.windFilter = filter(ctx, "bandpass", 700, 0.6);
    this.wind = gainNode(ctx, 0);
    loop(ctx, white, 0.8).connect(this.windFilter).connect(this.wind).connect(dest);
    // pneu cantando: ruído em duas faixas estreitas (borracha vibrando)
    this.squealFilter = filter(ctx, "bandpass", 1250, 9);
    const sq2 = filter(ctx, "bandpass", 2450, 7);
    this.squeal = gainNode(ctx, 0);
    const sn = loop(ctx, white, 1);
    sn.connect(this.squealFilter).connect(this.squeal);
    sn.connect(sq2).connect(this.squeal);
    this.squeal.connect(dest);
  }

  /** `skid` 0 a 1: quanto os pneus estão escorregando. */
  update(on: boolean, s: EngineState, skid: number): void {
    const t = this.ctx.currentTime;
    this.engine.update(s, on ? 0.2 : 0);
    const kmh = s.speed * 3.6;
    this.wind.gain.setTargetAtTime(on ? clamp((kmh - 40) / 110, 0, 1) ** 2 * 0.16 : 0, t, 0.3);
    this.windFilter.frequency.setTargetAtTime(500 + kmh * 4, t, 0.3);
    this.squealWobble += 0.37;
    const sk = on && s.speed > 3 ? clamp(skid, 0, 1) : 0;
    this.squeal.gain.setTargetAtTime(sk * 0.28, t, sk > 0 ? 0.04 : 0.12);
    this.squealFilter.frequency.setTargetAtTime(1150 + Math.sin(this.squealWobble) * 90 + s.speed * 4, t, 0.05);
  }
}

/** Fonte em movimento: guarda a distância anterior para o Doppler. */
export class MovingSource {
  private prevD = -1;
  radial = 0;

  /** Atualiza com a nova distância; devolve a velocidade radial suavizada. */
  track(d: number, dt: number): number {
    if (this.prevD >= 0 && dt > 0) {
      const r = (d - this.prevD) / dt;
      // suaviza (o passo de quadro varia)
      this.radial += (clamp(r, -80, 80) - this.radial) * Math.min(1, dt * 6);
    }
    this.prevD = d;
    return this.radial;
  }

  reset(): void {
    this.prevD = -1;
    this.radial = 0;
  }
}

/**
 * Sirene eletrônica da viatura: tom quadrado saindo por uma corneta (que
 * distorce e tem ressonância própria), alternando o "lamento" lento (sobe e
 * desce) e o "piu-piu" rápido.
 */
export class SirenVoice {
  private readonly osc: OscillatorNode;
  private readonly wailDepth: GainNode;
  private readonly yelpDepth: GainNode;
  private readonly air: BiquadFilterNode;
  private readonly out: GainNode;
  private readonly pan: StereoPannerNode;
  private readonly src = new MovingSource();
  private modeTime = 0;
  private yelp = false;

  constructor(
    private readonly ctx: BaseAudioContext,
    dest: AudioNode,
  ) {
    this.osc = ctx.createOscillator();
    this.osc.type = "square";
    this.osc.frequency.value = 1000;
    // lamento: sobe e desce em ~4,4 s, de ~620 a ~1480 Hz
    const wail = ctx.createOscillator();
    wail.type = "triangle";
    wail.frequency.value = 0.23;
    this.wailDepth = gainNode(ctx, 430);
    wail.connect(this.wailDepth).connect(this.osc.frequency);
    // piu-piu: o mesmo intervalo, ~3,4 vezes por segundo
    const yelp = ctx.createOscillator();
    yelp.type = "triangle";
    yelp.frequency.value = 3.4;
    this.yelpDepth = gainNode(ctx, 0);
    yelp.connect(this.yelpDepth).connect(this.osc.frequency);
    // corneta: corta grave e agudo, reforça ~1,35 kHz e ~3 kHz (a onda
    // quadrada já é "rachada"; distorcer mais só traria serrilhado)
    const horn = filter(ctx, "bandpass", 1350, 0.55);
    const ring = filter(ctx, "peaking", 3000, 2, 4);
    this.air = filter(ctx, "lowpass", 6000, 0.6);
    this.out = gainNode(ctx, 0);
    this.pan = ctx.createStereoPanner();
    this.osc.connect(horn).connect(ring).connect(this.air).connect(this.out).connect(this.pan).connect(dest);
    this.osc.start();
    wail.start();
    yelp.start();
  }

  /** `at` é a posição da viatura com a sirene mais próxima (null desliga). */
  update(dt: number, l: Listener, at: { x: number; z: number } | null): void {
    const t = this.ctx.currentTime;
    if (!at) {
      this.out.gain.setTargetAtTime(0, t, 0.25);
      this.src.reset();
      return;
    }
    const d = Math.hypot(at.x - l.x, at.z - l.z);
    const radial = this.src.track(d, dt);
    // troca de modo: lamento ~7 s, piu-piu ~3 s (corte seco, como a real)
    this.modeTime -= dt;
    if (this.modeTime <= 0) {
      this.yelp = !this.yelp;
      this.modeTime = this.yelp ? 2.6 + Math.random() * 1.2 : 6 + Math.random() * 3;
      this.wailDepth.gain.setTargetAtTime(this.yelp ? 0 : 430, t, 0.02);
      this.yelpDepth.gain.setTargetAtTime(this.yelp ? 400 : 0, t, 0.02);
      this.osc.frequency.setTargetAtTime(this.yelp ? 1080 : 1050, t, 0.02);
    }
    this.osc.detune.setTargetAtTime(dopplerCents(radial), t, 0.08);
    this.air.frequency.setTargetAtTime(distanceCutoff(d) * 0.9, t, 0.1);
    this.pan.pan.setTargetAtTime(panFor(l, at.x, at.z), t, 0.08);
    this.out.gain.setTargetAtTime(0.16 * distanceGain(d, 22), t, 0.15);
  }
}

/** Um carro do trânsito, como a mistura de áudio o enxerga. */
export interface TrafficSource {
  id: number;
  x: number;
  z: number;
  rpm: number;
  speed: number;
  load: number;
}

interface TrafficSlot {
  voice: EngineVoice;
  id: number;
  src: MovingSource;
  idle: number;
}

/**
 * Carros do trânsito em volta: as N vozes mais próximas, cada uma presa a um
 * carro enquanto ele estiver por perto (sem trocar de carro no meio do som).
 */
export class TrafficSound {
  private readonly slots: TrafficSlot[] = [];
  private readonly pick: TrafficSource[] = [];

  constructor(
    ctx: BaseAudioContext,
    dest: AudioNode,
    voices: number,
    private readonly range = 55,
  ) {
    for (let i = 0; i < voices; i++) this.slots.push({ voice: new EngineVoice(ctx, dest, true), id: -1, src: new MovingSource(), idle: 0 });
  }

  get voices(): number {
    return this.slots.length;
  }

  /** Ids dos carros com voz agora (para teste e diagnóstico). */
  get playing(): number[] {
    return this.slots.filter((s) => s.id >= 0).map((s) => s.id);
  }

  update(dt: number, l: Listener, cars: readonly TrafficSource[], master: number): void {
    // os mais próximos dentro do alcance
    const pick = this.pick;
    pick.length = 0;
    const r2 = this.range * this.range;
    for (const c of cars) {
      const d2 = (c.x - l.x) ** 2 + (c.z - l.z) ** 2;
      if (d2 < r2) pick.push(c);
    }
    pick.sort((a, b) => (a.x - l.x) ** 2 + (a.z - l.z) ** 2 - ((b.x - l.x) ** 2 + (b.z - l.z) ** 2));
    if (pick.length > this.slots.length) pick.length = this.slots.length;
    // solta as vozes de carros que saíram da lista
    for (const s of this.slots) {
      if (s.id >= 0 && !pick.some((c) => c.id === s.id)) {
        s.id = -1;
        s.src.reset();
      }
    }
    // carros novos pegam uma voz livre
    for (const c of pick) {
      if (this.slots.some((s) => s.id === c.id)) continue;
      const free = this.slots.find((s) => s.id < 0);
      if (free) free.id = c.id;
    }
    for (const s of this.slots) {
      const c = s.id >= 0 ? pick.find((p) => p.id === s.id) : undefined;
      if (!c) {
        s.voice.update({ rpm: 800, load: 0, speed: 0 }, 0);
        continue;
      }
      const d = Math.hypot(c.x - l.x, c.z - l.z);
      const radial = s.src.track(d, dt);
      // some devagar perto do fim do alcance (sem "pulo" de volume)
      const edge = clamp((this.range - d) / 12, 0, 1);
      const level = master * distanceGain(d, 9) * edge * (0.75 + c.load * 0.35);
      s.voice.update({ rpm: c.rpm, load: c.load, speed: c.speed }, level, distanceCutoff(d), dopplerCents(radial));
      s.voice.setPan(panFor(l, c.x, c.z));
    }
  }
}

/** Buzina de dois tons: lâmina vibrando numa corneta (rica em harmônicos). */
export function hornBlast(ctx: BaseAudioContext, dest: AudioNode, distance: number, pan: number, duration = 0.5): void {
  const t = ctx.currentTime;
  const g = ctx.createGain();
  const k = 0.13 * distanceGain(distance, 14);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(k, t + 0.015);
  g.gain.setValueAtTime(k, t + duration - 0.06);
  g.gain.linearRampToValueAtTime(0, t + duration);
  const shaper = softClip(ctx, 3);
  const body = filter(ctx, "bandpass", 900, 0.8);
  const air = filter(ctx, "lowpass", distanceCutoff(distance), 0.6);
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  for (const hz of [415, 523]) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = hz * (1 + (Math.random() - 0.5) * 0.01);
    o.connect(shaper);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  shaper.connect(body).connect(air).connect(g).connect(p).connect(dest);
}

/**
 * Turbina do jatinho (v0.15.0): chiado agudo que sobe com a rotação, ronco
 * grave do escape e vento pela velocidade. Tudo sintetizado.
 */
export class JetSound {
  private readonly whine: OscillatorNode;
  private readonly whineGain: GainNode;
  private readonly hiss: GainNode;
  private readonly hissFilter: BiquadFilterNode;
  private readonly roar: GainNode;
  private readonly wind: GainNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    dest: AudioNode,
  ) {
    const { white, brown } = noiseBuffers(ctx);
    this.whine = ctx.createOscillator();
    this.whine.type = "triangle";
    this.whine.frequency.value = 900;
    this.whineGain = gainNode(ctx, 0);
    this.whine.connect(filter(ctx, "bandpass", 3000, 1.5)).connect(this.whineGain).connect(dest);
    this.whine.start();
    this.hissFilter = filter(ctx, "bandpass", 2500, 1.2);
    this.hiss = gainNode(ctx, 0);
    loop(ctx, white, 1).connect(this.hissFilter).connect(this.hiss).connect(dest);
    this.roar = gainNode(ctx, 0);
    loop(ctx, brown, 1).connect(filter(ctx, "lowpass", 260, 0.7)).connect(this.roar).connect(dest);
    this.wind = gainNode(ctx, 0);
    loop(ctx, white, 0.7).connect(filter(ctx, "bandpass", 600, 0.5)).connect(this.wind).connect(dest);
  }

  /**
   * `engine` 0 a 1 (rotação), `speed` em m/s. `level` (0 a 1) baixa o volume
   * de um avião longe; longe, o chiado agudo some antes do ronco.
   */
  update(on: boolean, engine: number, speed: number, level = 1): void {
    const t = this.ctx.currentTime;
    const e = on ? clamp(engine, 0, 1) : 0;
    const k = clamp(level, 0, 1);
    const high = k * k;
    this.whine.frequency.setTargetAtTime(900 + e * 2600, t, 0.4);
    this.whineGain.gain.setTargetAtTime(on ? (0.025 + e * 0.05) * high : 0, t, 0.3);
    this.hissFilter.frequency.setTargetAtTime(1800 + e * 2500, t, 0.4);
    this.hiss.gain.setTargetAtTime(on ? (0.04 + e * 0.14) * high : 0, t, 0.3);
    this.roar.gain.setTargetAtTime(on ? e * e * 0.55 * k : 0, t, 0.3);
    this.wind.gain.setTargetAtTime(on ? clamp(speed / 120, 0, 1) ** 2 * 0.18 * k : 0, t, 0.4);
  }
}

/**
 * Rotor do helicóptero (v0.26.0): o "tchop-tchop" das pás batendo no ar
 * (ruído grave pulsando na passagem de cada pá, uns 17 por segundo), o
 * chiado da turbina por cima e o ronco do rotor de cauda. Longe, só o
 * pulsar grave chega; o tom do chiado muda com o efeito Doppler.
 */
export class RotorSound {
  private readonly thump: GainNode;
  private readonly depth: GainNode;
  private readonly body: BiquadFilterNode;
  private readonly whine: OscillatorNode;
  private readonly whineGain: GainNode;
  private readonly tail: GainNode;
  private readonly out: GainNode;
  private readonly pan: StereoPannerNode;
  private readonly src = new MovingSource();
  private readonly blade: OscillatorNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    dest: AudioNode,
  ) {
    const { white, brown } = noiseBuffers(ctx);
    this.out = gainNode(ctx, 0);
    this.pan = ctx.createStereoPanner();
    this.out.connect(this.pan).connect(dest);
    // pás: ruído marrom num passa-baixa, com o volume pulsando (dente de serra:
    // batida seca e caída lenta, como a pá passando)
    this.body = filter(ctx, "lowpass", 420, 0.9);
    this.thump = gainNode(ctx, 0.5);
    this.depth = gainNode(ctx, 0.5);
    this.blade = ctx.createOscillator();
    this.blade.type = "sawtooth";
    this.blade.frequency.value = 17;
    this.blade.connect(this.depth).connect(this.thump.gain);
    loop(ctx, brown, 1).connect(this.body).connect(this.thump).connect(this.out);
    this.blade.start();
    // turbina: chiado agudo e fino
    this.whine = ctx.createOscillator();
    this.whine.type = "triangle";
    this.whine.frequency.value = 1450;
    this.whineGain = gainNode(ctx, 0);
    this.whine.connect(filter(ctx, "bandpass", 2600, 2)).connect(this.whineGain).connect(this.out);
    this.whine.start();
    // rotor de cauda: zumbido de ruído mais agudo
    this.tail = gainNode(ctx, 0);
    loop(ctx, white, 0.8).connect(filter(ctx, "bandpass", 900, 1.4)).connect(this.tail).connect(this.out);
  }

  /** `at` é a posição do helicóptero (null desliga); `rotor` 0 a 1. */
  update(dt: number, l: Listener, at: { x: number; y: number; z: number } | null, rotor: number): void {
    const t = this.ctx.currentTime;
    if (!at || rotor <= 0.01) {
      this.out.gain.setTargetAtTime(0, t, 0.4);
      this.src.reset();
      return;
    }
    const d = Math.hypot(at.x - l.x, at.z - l.z, at.y);
    const radial = this.src.track(d, dt);
    const r = clamp(rotor, 0, 1);
    this.blade.frequency.setTargetAtTime(6 + 11 * r, t, 0.3);
    this.whine.detune.setTargetAtTime(dopplerCents(radial), t, 0.1);
    // longe, o agudo some antes do grave
    const near = clamp(1 - d / 260, 0, 1);
    this.whineGain.gain.setTargetAtTime(0.05 * r * near * near, t, 0.2);
    this.tail.gain.setTargetAtTime(0.1 * r * near, t, 0.2);
    this.body.frequency.setTargetAtTime(Math.min(520, distanceCutoff(d) * 0.4 + 180), t, 0.2);
    this.pan.pan.setTargetAtTime(panFor(l, at.x, at.z), t, 0.1);
    this.out.gain.setTargetAtTime(0.9 * r * distanceGain(d, 45), t, 0.2);
  }
}
