/**
 * Online (v0.32.0), fase 4 "carona": quem está a pé entra no carro de um
 * amigo como passageiro. Quem dirige continua dirigindo no próprio jogo; quem
 * vai de carona segue o carro do amigo como ele chega pela rede (a câmera vai
 * atrás do carro) e manda no estado o número de quem dirige (`c`). Os outros
 * escondem o corpo de quem está de carona (como o de quem dirige), mas só se
 * o carro do motorista estiver mesmo ali: ninguém fica invisível dizendo que
 * está de carona. Puro: o servidor roda este arquivo direto no Node.
 */
import type { NetState } from "./protocol.ts";

/** Passageiros num carro (quatro lugares: o motorista e mais três). */
export const MAX_RIDERS = 3;
/** Distância (m) do centro do carro para pedir carona. */
export const RIDE_REACH = 4.2;
/** Mais rápido que isto (m/s), não dá para subir nem descer do carro do amigo. */
export const RIDE_MAX_SPEED = 4;
/**
 * Folga (m) entre onde quem está de carona diz estar e o carro do motorista:
 * quem vai de carona vê o carro com atraso, e os outros recebem os dois
 * estados em tempos diferentes (a 30 m/s, 0,5 s são 15 m).
 */
export const RIDE_SLACK = 40;

export type RideRefusal = "sem-carro" | "moto" | "longe" | "rapido" | "cheio" | "ocupado";

/** Texto para o jogador de cada recusa. */
export const RIDE_REFUSAL_TEXT: Readonly<Record<RideRefusal, string>> = {
  "sem-carro": "Seu amigo não está num carro",
  moto: "Na moto não cabe carona",
  longe: "Chegue mais perto do carro",
  rapido: "Espere o carro parar",
  cheio: "O carro está cheio",
  ocupado: "Agora não dá para pegar carona",
};

/**
 * Pode entrar no carro do amigo? `driver` é o estado do amigo como chega
 * aqui, `feet` onde este jogador está e `riders` quantos já vão de carona
 * nesse carro.
 */
export function canRide(driver: NetState | null, feet: { x: number; z: number }, riders: number): RideRefusal | null {
  const v = driver?.v;
  if (!v || (v.k !== "carro" && v.k !== "moto")) return "sem-carro";
  if (v.k === "moto") return "moto";
  if (Math.hypot(v.x - feet.x, v.z - feet.z) > RIDE_REACH) return "longe";
  if (Math.abs(v.sp) > RIDE_MAX_SPEED) return "rapido";
  if (riders >= MAX_RIDERS) return "cheio";
  return null;
}

/**
 * O estado de `rider` diz que vai de carona com alguém: vale se o carro desse
 * alguém (`car`, onde ele está agora aqui) está perto de onde quem vai de
 * carona diz estar. Sem carro (desceu, saiu da sala), não vale.
 */
export function rideHolds(rider: NetState, car: { x: number; z: number } | null): boolean {
  if (rider.c === undefined || !car) return false;
  return Math.hypot(rider.x - car.x, rider.z - car.z) <= RIDE_SLACK;
}

/**
 * Avisos de carona para a sala: quem subiu e quem desceu de qual carro,
 * do ponto de vista de quem lê (`me`). A primeira amostra de cada um não
 * avisa (já estava assim quando entrou).
 */
export class RideWatch {
  private readonly seen = new Map<number, number | null>();

  observe(rider: { id: number; name: string }, driver: { id: number; name: string } | null, me: number | null): string | null {
    const had = this.seen.get(rider.id);
    const now = driver?.id ?? null;
    this.seen.set(rider.id, now);
    if (had === undefined || had === now) return null;
    if (rider.id === me) return null;
    if (now !== null) {
      if (now === me) return `${rider.name} pegou carona com você`;
      return `${rider.name} pegou carona com ${driver!.name}`;
    }
    if (had === me) return `${rider.name} desceu do seu carro`;
    return `${rider.name} desceu do carro`;
  }

  /** No carro de quem `rider` vai de carona (número), ou null. */
  driverOf(rider: number): number | null {
    return this.seen.get(rider) ?? null;
  }

  /** Quem vai de carona agora no carro de `driver`. */
  riders(driver: number): number[] {
    const out: number[] = [];
    for (const [id, d] of this.seen) if (d === driver) out.push(id);
    return out;
  }

  forget(id: number): void {
    this.seen.delete(id);
  }

  clear(): void {
    this.seen.clear();
  }
}
