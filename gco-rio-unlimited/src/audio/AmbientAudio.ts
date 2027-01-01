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
}
