/**
 * Relógio do jogo e clima (funções puras, testáveis sem motor gráfico).
 */

/** Avança a hora do jogo. `dayMinutes` = minutos reais por dia de jogo (0 = parado). */
export function advanceHour(hour: number, dtSeconds: number, dayMinutes: number): number {
  if (dayMinutes <= 0) return hour;
  const h = hour + (dtSeconds * 24) / (dayMinutes * 60);
  return ((h % 24) + 24) % 24;
}

/** "07:45" */
export function formatClock(hour: number): string {
  const total = Math.floor((((hour % 24) + 24) % 24) * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export type WeatherKind = "limpo" | "nublado" | "chuva" | "tempestade";
export const WEATHER_KINDS: readonly WeatherKind[] = ["limpo", "nublado", "chuva", "tempestade"];

/** Parâmetros contínuos do clima (0 a 1). */
export interface WeatherParams {
  /** Cobertura de nuvens: escurece o céu e suaviza as sombras. */
  cloud: number;
  /** Intensidade da chuva. */
  rain: number;
  /** Vento: balanço das árvores e altura das ondas. */
  wind: number;
  /** Chão molhado (demora a secar depois da chuva). */
  wet: number;
  /** Chance de relâmpago. */
  storm: number;
}

export const WEATHER_PRESETS: Record<WeatherKind, Omit<WeatherParams, "wet">> = {
  limpo: { cloud: 0.08, rain: 0, wind: 0.25, storm: 0 },
  nublado: { cloud: 0.62, rain: 0, wind: 0.45, storm: 0 },
  chuva: { cloud: 0.85, rain: 0.65, wind: 0.6, storm: 0 },
  tempestade: { cloud: 1, rain: 1, wind: 1, storm: 1 },
};

/** Próximo clima no modo automático (mais tempo bom que chuva, como no Rio). */
const NEXT: Record<WeatherKind, Array<[WeatherKind, number]>> = {
  limpo: [["limpo", 0.45], ["nublado", 0.55]],
  nublado: [["limpo", 0.45], ["nublado", 0.15], ["chuva", 0.32], ["tempestade", 0.08]],
  chuva: [["nublado", 0.55], ["chuva", 0.2], ["tempestade", 0.25]],
  tempestade: [["chuva", 0.7], ["nublado", 0.3]],
};

/**
 * Clima: um estado alvo com transição suave dos parâmetros. No modo
 * automático, troca de estado de tempos em tempos (minutos reais).
 */
export class Weather {
  kind: WeatherKind = "limpo";
  readonly params: WeatherParams = { ...WEATHER_PRESETS.limpo, wet: 0 };
  /** Segundos até a próxima troca (modo automático). */
  private left: number;

  constructor(
    private readonly rnd: () => number,
    public auto = true,
    start: WeatherKind = "limpo",
  ) {
    this.kind = start;
    Object.assign(this.params, WEATHER_PRESETS[start]);
    this.left = this.duration();
  }

  private duration(): number {
    // limpo dura mais; tempestade passa rápido
    const base = { limpo: 300, nublado: 200, chuva: 160, tempestade: 90 }[this.kind];
    return base * (0.6 + this.rnd() * 0.8);
  }

  set(kind: WeatherKind, instant = false): void {
    this.kind = kind;
    this.left = this.duration();
    if (instant) {
      Object.assign(this.params, WEATHER_PRESETS[kind]);
      this.params.wet = WEATHER_PRESETS[kind].rain > 0 ? 1 : 0;
    }
  }

  update(dt: number): WeatherParams {
    if (this.auto) {
      this.left -= dt;
      if (this.left <= 0) {
        let r = this.rnd();
        for (const [k, p] of NEXT[this.kind]) {
          r -= p;
          if (r <= 0) {
            this.set(k);
            break;
          }
        }
        if (this.left <= 0) this.set(this.kind);
      }
    }
    // transição de ~25 s entre estados
    const target = WEATHER_PRESETS[this.kind];
    const k = Math.min(1, dt / 25);
    const p = this.params;
    p.cloud += (target.cloud - p.cloud) * k;
    p.rain += (target.rain - p.rain) * k * 1.6;
    p.wind += (target.wind - p.wind) * k;
    p.storm += (target.storm - p.storm) * k;
    // molha rápido com chuva; seca devagar (alguns minutos)
    p.wet = p.rain > 0.05 ? Math.min(1, p.wet + dt * p.rain * 0.05) : Math.max(0, p.wet - dt / 240);
    return p;
  }
}
