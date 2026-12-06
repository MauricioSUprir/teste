/**
 * Online (v0.28.0): os outros jogadores andando liso. O servidor manda a
 * posição de todos 10 vezes por segundo; o jogo desenha 60. Cada jogador
 * remoto guarda os últimos estados que chegaram e, a cada quadro, mostra o
 * ponto entre os dois estados em volta de "agora menos um atraso pequeno"
 * (INTERP_DELAY). Puro: sem motor gráfico e sem rede.
 */
import type { NetState, NetVehicle } from "./protocol.ts";

/** Atraso do desenho em relação ao estado mais novo (ms): cobre dois tiques e a variação da rede. */
export const INTERP_DELAY = 200;
/** Sem estado novo por este tempo (ms), o jogador para onde estava (não sai deslizando). */
export const HOLD_LIMIT = 1000;
/** Estados guardados por jogador. */
const KEEP = 24;

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Ângulo entre a e b pelo caminho mais curto (rad). */
export function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const r = a + d * k;
  return Math.atan2(Math.sin(r), Math.cos(r));
}

function lerpVehicle(a: NetVehicle | null, b: NetVehicle | null, k: number): NetVehicle | null {
  // trocou de veículo (ou subiu/desceu): vale o mais perto no tempo, sem misturar
  if (!a || !b || a.k !== b.k || a.id !== b.id) return k < 0.5 ? a : b;
  return {
    k: b.k,
    id: b.id,
    c: b.c,
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k),
    z: lerp(a.z, b.z, k),
    yaw: lerpAngle(a.yaw, b.yaw, k),
    pitch: lerpAngle(a.pitch, b.pitch, k),
    roll: lerpAngle(a.roll, b.roll, k),
    sp: lerp(a.sp, b.sp, k),
    st: lerp(a.st, b.st, k),
  };
}

/** Estado no meio do caminho entre a (k = 0) e b (k = 1). */
export function lerpState(a: NetState, b: NetState, k: number): NetState {
  const near = k < 0.5 ? a : b;
  // longe demais de um tique para o outro (teleporte, hospital): pula direto
  const jump = Math.hypot(b.x - a.x, b.z - a.z) > 60;
  if (jump) return { ...near, v: near.v };
  return {
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k),
    z: lerp(a.z, b.z, k),
    yaw: lerpAngle(a.yaw, b.yaw, k),
    sp: lerp(a.sp, b.sp, k),
    vy: lerp(a.vy, b.vy, k),
    f: near.f,
    o: b.o,
    hp: b.hp,
    v: lerpVehicle(a.v, b.v, k),
    ...(b.e !== undefined ? { e: b.e } : {}),
    ...(b.c !== undefined ? { c: b.c } : {}),
    ...(b.h !== undefined ? { h: b.h } : {}),
    ...(b.w !== undefined ? { w: b.w } : {}),
  };
}

/** Estados de um jogador que chegaram (hora do servidor) e o ponto a desenhar. */
export class SnapshotBuffer {
  private readonly snaps: Array<{ at: number; s: NetState }> = [];

  get size(): number {
    return this.snaps.length;
  }

  /** O estado mais novo que chegou (ou null). */
  get latest(): { at: number; s: NetState } | null {
    return this.snaps[this.snaps.length - 1] ?? null;
  }

  push(at: number, s: NetState): void {
    const last = this.latest;
    // repetido ou fora de ordem: ignora
    if (last && at <= last.at) return;
    this.snaps.push({ at, s });
    if (this.snaps.length > KEEP) this.snaps.splice(0, this.snaps.length - KEEP);
  }

  /** Estado na hora `t` (hora do servidor). Antes do primeiro: o primeiro; depois do último: o último (parado). */
  sample(t: number): NetState | null {
    const n = this.snaps.length;
    if (!n) return null;
    const first = this.snaps[0]!;
    if (t <= first.at) return first.s;
    const last = this.snaps[n - 1]!;
    if (t >= last.at) return last.s;
    // do fim para o começo: o ponto quase sempre está entre os dois últimos
    for (let i = n - 1; i > 0; i--) {
      const a = this.snaps[i - 1]!;
      if (a.at <= t) {
        const b = this.snaps[i]!;
        return lerpState(a.s, b.s, (t - a.at) / (b.at - a.at));
      }
    }
    return last.s;
  }
}

/**
 * Relógio do servidor visto daqui: a diferença entre a hora local em que um
 * quadro chegou e a hora em que o servidor o mandou. Fica com a menor
 * diferença vista (o quadro que chegou mais rápido) e sobe devagar, para
 * acompanhar relógios que andam em ritmos um pouco diferentes.
 */
export class ServerClock {
  private offset: number | null = null;
  private lastLocal = 0;

  /** Um quadro com a hora do servidor `serverAt` chegou na hora local `localNow` (ms). */
  observe(serverAt: number, localNow: number): void {
    const d = localNow - serverAt;
    if (this.offset === null) this.offset = d;
    else {
      // 1 ms por segundo de folga: a rede ficou mais lenta, o desenho acompanha
      this.offset += Math.max(0, localNow - this.lastLocal) / 1000;
      if (d < this.offset) this.offset = d;
      // a rede ficou bem mais lenta de vez (mais de meio segundo): aceita o novo atraso
      if (d > this.offset + 500) this.offset = d;
    }
    this.lastLocal = localNow;
  }

  get ready(): boolean {
    return this.offset !== null;
  }

  /** Hora do servidor a desenhar agora (já com o atraso de interpolação). */
  renderTime(localNow: number, delay = INTERP_DELAY): number {
    return localNow - (this.offset ?? 0) - delay;
  }
}
