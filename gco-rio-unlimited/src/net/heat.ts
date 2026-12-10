/**
 * Online (v0.31.0), fase 3 "polícia online": as estrelas de cada jogador
 * aparecem para os outros (embaixo do nome, no mapa e na lista da sala) e a
 * sala recebe um aviso quando a polícia começa a perseguir alguém, quando as
 * estrelas sobem e quando a perseguição acaba. Cada jogo continua com a
 * própria polícia: as estrelas só são mostradas. Puro.
 */

/** Estrelas de 0 a 5. */
export const MAX_STARS = 5;

export interface HeatState {
  /** Estrelas agora. */
  stars: number;
  /** Caído (hospital) ou pego pela polícia neste estado. */
  dead: boolean;
  busted: boolean;
}

const plural = (n: number): string => `${n} ${n === 1 ? "estrela" : "estrelas"}`;

/**
 * Aviso de mudança nas estrelas de um amigo (`before` → `after`), ou null
 * (sem aviso: baixou sem zerar, ou zerou porque caiu: o aviso de queda já
 * sai pelo tiro entre jogadores).
 */
export function heatText(name: string, before: number, after: HeatState): string | null {
  const n = Math.max(0, Math.min(MAX_STARS, Math.round(after.stars)));
  if (n > before) return before === 0 ? `A polícia está atrás de ${name} (${plural(n)})` : `${name} agora tem ${plural(n)}`;
  if (n === 0 && before > 0) {
    if (after.busted) return `A polícia pegou ${name}`;
    if (after.dead) return null;
    return `${name} despistou a polícia`;
  }
  return null;
}

/** Estrelas para mostrar no nome e no mapa ("★★★"; vazio sem estrelas). */
export function starsLabel(n: number): string {
  const k = Math.max(0, Math.min(MAX_STARS, Math.round(n)));
  return "★".repeat(k);
}

/**
 * Pisca do ponto no mapa de quem está sendo procurado: vermelho e azul, como
 * a sirene, mais rápido com mais estrelas. `t` em segundos; devolve null sem estrelas.
 */
export function sirenColor(stars: number, t: number): string | null {
  if (stars <= 0) return null;
  const hz = 1.2 + stars * 0.35;
  return Math.floor(t * hz * 2) % 2 === 0 ? "#ff3b3b" : "#3b7dff";
}

/**
 * Acompanha as estrelas de cada amigo e diz quando avisar a sala. A primeira
 * amostra de cada um não avisa (já estava assim quando entrou). Se o amigo
 * foi pego (ou caiu) enquanto tinha estrelas, o aviso do fim da perseguição
 * sai certo mesmo que as estrelas só zerem depois (na saída da delegacia).
 */
export class HeatWatch {
  private readonly seen = new Map<number, { stars: number; busted: boolean; dead: boolean }>();

  /** Estado novo de um amigo (estrelas e bits de `f`): o aviso, ou null. */
  observe(id: number, name: string, stars: number, flags: { dead: boolean; busted: boolean }): string | null {
    const n = Math.max(0, Math.min(MAX_STARS, Math.round(Number.isFinite(stars) ? stars : 0)));
    const old = this.seen.get(id);
    if (!old) {
      this.seen.set(id, { stars: n, busted: n > 0 && flags.busted, dead: n > 0 && flags.dead });
      return null;
    }
    if (old.stars > 0) {
      old.busted ||= flags.busted;
      old.dead ||= flags.dead;
    }
    const text = n === old.stars ? null : heatText(name, old.stars, { stars: n, busted: old.busted || flags.busted, dead: old.dead || flags.dead });
    old.stars = n;
    if (n === 0) {
      old.busted = false;
      old.dead = false;
    }
    return text;
  }

  /** Estrelas de um amigo (0 se ainda não chegou nada). */
  stars(id: number): number {
    return this.seen.get(id)?.stars ?? 0;
  }

  forget(id: number): void {
    this.seen.delete(id);
  }

  clear(): void {
    this.seen.clear();
  }
}
