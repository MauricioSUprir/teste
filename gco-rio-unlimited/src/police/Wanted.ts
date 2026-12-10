export type Crime =
  | "tiro"
  | "agressao"
  | "ferir"
  | "matar"
  | "ferir_policial"
  | "matar_policial"
  | "roubo"
  | "assalto"
  | "assalto_banco"
  | "atropelar"
  /** Explodir um carro (v0.11.1). */
  | "explodir";

/**
 * Nível de alerta da polícia (0 a 5). Lógica pura: crimes com testemunha
 * sobem o nível; longe da vista da polícia por tempo suficiente, ele zera.
 */
export class Wanted {
  level = 0;
  /** Tempo desde a última vez que a polícia viu o jogador. */
  unseen = 0;
  /** Mortes no nível atual (a cada 3 o alerta sobe). */
  private kills = 0;

  /** Tempo escondido necessário para despistar, por nível. */
  static escapeTime(level: number): number {
    return 14 + level * 9;
  }

  crime(kind: Crime, witnessed: boolean): void {
    // crimes contra a polícia são sempre vistos por ela
    const police = kind === "ferir_policial" || kind === "matar_policial";
    if (!witnessed && !police) return;
    const before = this.level;
    const atLeast = (n: number) => (this.level = Math.max(this.level, n));
    switch (kind) {
      case "tiro":
      case "agressao":
      case "roubo":
      case "ferir":
        atLeast(1);
        break;
      case "matar":
      case "atropelar":
        atLeast(2);
        this.countKill();
        break;
      case "ferir_policial":
      case "assalto":
      case "explodir":
        atLeast(2);
        break;
      case "assalto_banco":
        atLeast(3);
        break;
      case "matar_policial":
        this.level = Math.min(5, Math.max(3, this.level + 1));
        break;
    }
    if (this.level !== before) this.kills = 0;
    this.unseen = 0;
  }

  private countKill(): void {
    this.kills++;
    if (this.kills >= 3 && this.level < 5) {
      this.level++;
      this.kills = 0;
    }
  }

  update(dt: number, seen: boolean): void {
    if (this.level === 0) return;
    if (seen) {
      this.unseen = 0;
      return;
    }
    this.unseen += dt;
    if (this.unseen >= Wanted.escapeTime(this.level)) {
      this.level = 0;
      this.unseen = 0;
      this.kills = 0;
    }
  }

  /** A polícia foi chamada (missão): alerta sobe para pelo menos `n`. */
  raise(n: number): void {
    if (n > this.level) {
      this.level = Math.min(5, n);
      this.kills = 0;
    }
    if (n > 0) this.unseen = 0;
  }

  clear(): void {
    this.level = 0;
    this.unseen = 0;
    this.kills = 0;
  }
}
