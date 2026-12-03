import { clamp } from "../core/math";

/**
 * Som ambiente sintetizado (sem arquivos): mar com ondas quebrando e um
 * zumbido distante de cidade. O volume do mar depende da distância da água.
 */
export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sea: GainNode | null = null;
  private city: GainNode | null = null;
  private surge: GainNode | null = null;
  private time = 0;
  private nextSurge = 0;
  private volume = 0.8;
  private loopEnd = 0;

  /** Precisa ser chamado a partir de um clique (regra dos navegadores). */
  start(volume: number): void {
    this.volume = volume;
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = volume;
      this.master.connect(ctx.destination);

      const noise = this.brownNoise(ctx, 4);
      // mar: ruído marrom filtrado + ondas (modulação lenta)
      const seaFilter = ctx.createBiquadFilter();
      seaFilter.type = "lowpass";
      seaFilter.frequency.value = 650;
      this.surge = ctx.createGain();
      this.surge.gain.value = 0.3;
      this.sea = ctx.createGain();
      this.sea.gain.value = 0.5;
      const seaSrc = ctx.createBufferSource();
      seaSrc.buffer = noise;
      seaSrc.loop = true;
      seaSrc.loopEnd = this.loopEnd;
      seaSrc.connect(seaFilter).connect(this.surge).connect(this.sea).connect(this.master);
      seaSrc.start();

      // cidade: grave constante
      const cityFilter = ctx.createBiquadFilter();
      cityFilter.type = "bandpass";
      cityFilter.frequency.value = 140;
      cityFilter.Q.value = 0.6;
      this.city = ctx.createGain();
      this.city.gain.value = 0.12;
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = noise;
      citySrc.loop = true;
      citySrc.loopEnd = this.loopEnd;
      citySrc.playbackRate.value = 0.7;
      citySrc.connect(cityFilter).connect(this.city).connect(this.master);
      citySrc.start();
    } catch {
      this.ctx = null; // sem áudio neste aparelho: o jogo segue normalmente
    }
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  /** `distanceToWater` em metros; `nearRoad` 0..1. */
  update(dt: number, distanceToWater: number, nearRoad: number): void {
    if (!this.ctx || !this.sea || !this.surge || !this.city) return;
    this.time += dt;
    const now = this.ctx.currentTime;
    const seaLevel = clamp(1 - distanceToWater / 140, 0.04, 1) ** 1.5;
    this.sea.gain.setTargetAtTime(seaLevel * 0.9, now, 0.4);
    this.city.gain.setTargetAtTime(0.06 + nearRoad * 0.14, now, 0.6);
    if (this.time >= this.nextSurge) {
      // uma onda: sobe em ~1,5 s e desce em ~3 s
      const peak = 0.55 + Math.random() * 0.45;
      this.surge.gain.cancelScheduledValues(now);
      this.surge.gain.setTargetAtTime(peak, now, 0.6);
      this.surge.gain.setTargetAtTime(0.22, now + 1.6, 1.1);
      this.nextSurge = this.time + 5 + Math.random() * 4;
    }
  }

  private brownNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    // emenda suave para o loop não estalar: o início recebe o fim em fusão
    // e o loop termina antes do trecho usado na fusão.
    const fade = Math.floor(ctx.sampleRate * 0.05);
    this.loopEnd = (len - fade) / ctx.sampleRate;
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[i] = data[i]! * t + data[len - fade + i]! * (1 - t);
    }
    return buffer;
  }

  get volumeLevel(): number {
    return this.volume;
  }

  // ---- motor do carro (sintetizado) ----
  private engine: { osc: OscillatorNode; sub: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; intake: GainNode; intakeFilter: BiquadFilterNode } | null = null;

  /**
   * Som do motor do carro dirigido: tom pela rotação (motor de 4 cilindros
   * dispara 2 vezes por volta), mais "aberto" e alto ao acelerar, e o ronco
   * da admissão. Desligado a pé.
   */
  updateEngine(on: boolean, rpm: number, throttle: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!this.engine) {
      if (!on) return;
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      const sub = ctx.createOscillator();
      sub.type = "square";
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 2.2;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;
      osc.connect(filter);
      sub.connect(subGain).connect(filter);
      filter.connect(gain).connect(this.master);
      const intakeFilter = ctx.createBiquadFilter();
      intakeFilter.type = "bandpass";
      intakeFilter.Q.value = 1.4;
      const intake = ctx.createGain();
      intake.gain.value = 0;
      const noise = ctx.createBufferSource();
      noise.buffer = this.brownNoise(ctx, 2);
      noise.loop = true;
      noise.connect(intakeFilter).connect(intake).connect(this.master);
      osc.start();
      sub.start();
      noise.start();
      this.engine = { osc, sub, filter, gain, intake, intakeFilter };
    }
    const e = this.engine;
    const t = ctx.currentTime;
    const thr = clamp(Math.abs(throttle), 0, 1);
    const f0 = (rpm / 60) * 2;
    e.osc.frequency.setTargetAtTime(f0, t, 0.05);
    e.sub.frequency.setTargetAtTime(f0 / 2, t, 0.05);
    e.filter.frequency.setTargetAtTime(220 + thr * 900 + rpm * 0.08, t, 0.08);
    e.gain.gain.setTargetAtTime(on ? 0.05 + thr * 0.07 : 0, t, on ? 0.1 : 0.25);
    e.intakeFilter.frequency.setTargetAtTime(f0 * 3.5, t, 0.08);
    e.intake.gain.setTargetAtTime(on ? thr * 0.09 : 0, t, 0.12);
  }

  // ---- efeitos curtos (sintetizados) ----
  private shotNoise: AudioBuffer | null = null;

  private burst(gainPeak: number, decay: number, filterHz: number, type: BiquadFilterType, pitch = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!this.shotNoise) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      const b = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      this.shotNoise = b;
    }
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.shotNoise;
    src.playbackRate.value = pitch;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterHz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainPeak, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + decay + 0.05);
  }

  /** Tiro de pistola: estalo seco + estrondo grave, mais abafado de longe. */
  gunshot(distance: number): void {
    const k = 1 / (1 + distance / 18);
    this.burst(0.9 * k, 0.35 + (1 - k) * 0.5, 2600 * k + 500, "lowpass", 1);
    this.burst(0.6 * k, 0.18, 140, "lowpass", 0.6);
  }

  /** Soco acertando. */
  punch(): void {
    this.burst(0.5, 0.12, 380, "lowpass", 0.8);
  }

  /** Buzina de carro (dois tons). */
  horn(distance: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    const k = 0.12 / (1 + distance / 15);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(k, t + 0.02);
    g.gain.setValueAtTime(k, t + 0.42);
    g.gain.linearRampToValueAtTime(0, t + 0.5);
    for (const hz of [392, 494]) {
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.value = hz;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 1800;
      o.connect(f).connect(g);
      o.start(t);
      o.stop(t + 0.52);
    }
    g.connect(this.master);
  }

  private siren: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;

  /** Sirene da polícia (sobe e desce), volume pela distância da viatura mais próxima. */
  setSiren(on: boolean, distance: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!this.siren) {
      if (!on) return;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = 900;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.55;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain).connect(osc.frequency);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(this.master);
      osc.start();
      lfo.start();
      this.siren = { osc, lfo, gain };
    }
    const target = on ? 0.09 / (1 + distance / 25) : 0;
    this.siren.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.2);
  }
}
