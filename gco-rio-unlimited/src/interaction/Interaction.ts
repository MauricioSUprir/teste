/**
 * Sistema universal de interação. Carro, porta, quiosque, NPC ou caixa
 * eletrônico implementam o mesmo contrato `Interactable`.
 */

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface Interactable {
  readonly id: string;
  readonly position: Point3;
  /** Distância máxima (metros) para aparecer o aviso. */
  readonly radius: number;
  /**
   * Preferência quando dois alvos estão ao alcance (ex.: a fala da missão no
   * caixa do banco ganha do balcão comum). Padrão 0.
   */
  readonly priority?: number;
  /** Texto do aviso, ou null se indisponível agora. */
  getPrompt(): string | null;
  /** Executa e devolve uma mensagem curta para o jogador. */
  interact(): string;
}

/**
 * Escolhe o alvo de interação: dentro do raio, à frente do jogador e o mais
 * próximo. Função pura (testável sem motor gráfico).
 */
export function pickInteractable(
  candidates: readonly Interactable[],
  pos: Point3,
  forward: { x: number; z: number },
): Interactable | null {
  let best: Interactable | null = null;
  let bestScore = Infinity;
  const fl = Math.hypot(forward.x, forward.z) || 1;
  for (const c of candidates) {
    const dx = c.position.x - pos.x;
    const dz = c.position.z - pos.z;
    const dy = c.position.y - pos.y;
    const dist = Math.hypot(dx, dz);
    if (dist > c.radius || Math.abs(dy) > 2.5) continue;
    if (c.getPrompt() === null) continue;
    const facing = dist < 0.6 ? 1 : (dx * forward.x + dz * forward.z) / (dist * fl);
    if (facing < 0.25) continue;
    const score = dist * (1.5 - facing * 0.5) - (c.priority ?? 0) * 10;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export class InteractionSystem {
  private readonly items = new Map<string, Interactable>();
  focused: Interactable | null = null;

  register(item: Interactable): void {
    this.items.set(item.id, item);
  }

  unregister(id: string): void {
    this.items.delete(id);
  }

  /** Atualiza o alvo; retorna true se o foco mudou. */
  update(pos: Point3, forward: { x: number; z: number }): boolean {
    const next = pickInteractable([...this.items.values()], pos, forward);
    const changed = next !== this.focused;
    this.focused = next;
    return changed;
  }

  interact(): { id: string; message: string } | null {
    if (!this.focused) return null;
    return { id: this.focused.id, message: this.focused.interact() };
  }
}
