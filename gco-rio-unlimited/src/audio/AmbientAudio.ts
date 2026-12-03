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

  // ---- clima e natureza (sintetizados) ----
  private weather: { rain: GainNode; rainBody: GainNode; wind: GainNode; windFilter: BiquadFilterNode } | null = null;
  private whiteBuf: AudioBuffer | null = null;
  private nextCricket = 0;
  private nextBird = 0;
  private thunderBuf: AudioBuffer | null = null;

  private white(ctx: AudioContext): AudioBuffer {
    if (this.whiteBuf) return this.whiteBuf;
    const len = Math.floor(ctx.sampleRate * 3);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // emenda do loop
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i]! * t + d[len - fade + i]! * (1 - t);
    }
    this.whiteBuf = b;
    return b;
  }

  /**
   * Chuva (chiado agudo + corpo grave), vento, grilos à noite e pássaros de
   * dia. `night` 0 a 1; `nature` 0 a 1 (perto de árvores/praia, longe do trânsito).
   */
  updateWeather(rain: number, wind: number, night: number, nature: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!this.weather) {
      const mk = (type: BiquadFilterType, hz: number, q: number, rate: number) => {
        const src = ctx.createBufferSource();
        src.buffer = this.white(ctx);
        src.loop = true;
        src.loopEnd = src.buffer.duration - 0.05;
        src.playbackRate.value = rate;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = hz;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(f).connect(g).connect(this.master!);
        src.start();
        return { g, f };
      };
      const rainHi = mk("bandpass", 3200, 0.45, 1);
      const rainLo = mk("lowpass", 520, 0.7, 0.83);
      const windN = mk("bandpass", 420, 1.2, 0.61);
      this.weather = { rain: rainHi.g, rainBody: rainLo.g, wind: windN.g, windFilter: windN.f };
    }
    const w = this.weather;
    const now = ctx.currentTime;
    w.rain.gain.setTargetAtTime(rain * 0.42, now, 0.8);
    w.rainBody.gain.setTargetAtTime(rain * rain * 0.3, now, 0.8);
    // vento: assobio que sobe e desce em rajadas
    const gust = 0.6 + 0.4 * Math.sin(this.time * 0.37) * Math.sin(this.time * 0.13 + 1);
    w.wind.gain.setTargetAtTime(Math.max(0, wind - 0.3) * 0.22 * gust, now, 0.5);
    w.windFilter.frequency.setTargetAtTime(300 + gust * 380, now, 0.6);

    const calm = (1 - Math.min(1, rain * 2.5)) * nature;
    if (night > 0.6 && calm > 0.1 && this.time >= this.nextCricket) {
      this.cricket(calm * night);
      this.nextCricket = this.time + 0.25 + Math.random() * 0.6;
    }
    if (night < 0.3 && calm > 0.1 && this.time >= this.nextBird) {
      this.bird(calm * (1 - night));
      this.nextBird = this.time + 2 + Math.random() * 6;
    }
  }

  /** Grilo: trem de 2 a 4 pulsos agudos. */
  private cricket(level: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + Math.random() * 0.1;
    const hz = 4200 + Math.random() * 700;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    const g = ctx.createGain();
    g.gain.value = 0;
    const o = ctx.createOscillator();
    o.frequency.value = hz;
    o.connect(g).connect(pan).connect(this.master!);
    const n = 2 + Math.floor(Math.random() * 3);
    const peak = 0.018 * level;
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.045;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(peak, s + 0.006);
      g.gain.linearRampToValueAtTime(0, s + 0.028);
    }
    o.start(t);
    o.stop(t + n * 0.045 + 0.05);
  }

  /** Pássaro: 2 a 5 notas curtas que sobem e descem. */
  private bird(level: number): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + 0.05;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.master!);
    const base = 2400 + Math.random() * 1600;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const s = t0 + i * (0.09 + Math.random() * 0.07);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = base * (0.85 + Math.random() * 0.4);
      o.frequency.setValueAtTime(f, s);
      o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.35 : 0.75), s + 0.07);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.022 * level, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, s + 0.08);
      o.connect(g).connect(pan);
      o.start(s);
      o.stop(s + 0.1);
    }
  }

  /**
   * Trovão: estalo (se perto) e ronco grave que rola por alguns segundos.
   * `distance` em metros; o som chega depois do clarão (velocidade do som).
   */
  thunder(distance: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const delay = Math.min(6, distance / 343);
    const t = ctx.currentTime + delay;
    const near = 1 / (1 + distance / 900);
    const dur = 3 + Math.random() * 3;
    const src = ctx.createBufferSource();
    this.thunderBuf ??= this.brownNoise(ctx, 7);
    src.buffer = this.thunderBuf;
    src.playbackRate.value = 0.55 + Math.random() * 0.2;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(380 + near * 900, t);
    lp.frequency.exponentialRampToValueAtTime(110, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9 * near + 0.25, t + 0.08 + (1 - near) * 0.4);
    // o ronco rola: alguns repiques no meio
    let at = t + 0.5;
    while (at < t + dur - 0.6) {
      g.gain.setTargetAtTime((0.25 + Math.random() * 0.6) * (near * 0.8 + 0.2), at, 0.25);
      at += 0.35 + Math.random() * 0.6;
    }
    g.gain.setTargetAtTime(0, t + dur - 0.6, 0.5);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 1);
    if (near > 0.45) {
      // estalo do raio perto
      const c = ctx.createBufferSource();
      c.buffer = this.white(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 900;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.5 * near, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      c.connect(hp).connect(cg).connect(this.master);
      c.start(t);
      c.stop(t + 0.4);
    }
  }

  /**
   * Passo: batida abafada no piso duro, chiado na areia; molhado, um respingo.
   * `speed` em m/s (correndo bate mais forte).
   */
  footstep(surface: "duro" | "areia", speed: number, wet: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const k = Math.min(1, 0.45 + speed / 9);
    if (surface === "areia") this.burst(0.11 * k, 0.16, 650, "lowpass", 0.7 + Math.random() * 0.15);
    else {
      this.burst(0.16 * k, 0.07, 900 + Math.random() * 300, "lowpass", 1.2 + Math.random() * 0.2);
      this.burst(0.05 * k, 0.03, 3200, "bandpass", 1.6);
    }
    if (wet > 0.2 && surface === "duro") this.burst(0.07 * k * wet, 0.12, 2400, "bandpass", 0.9 + Math.random() * 0.3);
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
