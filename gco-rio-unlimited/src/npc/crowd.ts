/**
 * Ninguém atravessa ninguém (v0.10.1). Lógica pura, testada em Node.
 *
 * Até a v0.10.0 as pessoas da cidade não tinham colisão entre si (andavam
 * umas por dentro das outras), e o jogador só dava um empurrãozinho em quem
 * estava andando. Agora, a cada passo:
 * - duas pessoas de pé que se encostam são afastadas; cada uma cede conforme
 *   o seu peso (quem não sai do lugar, como a Dona Zélia ou quem está deitado
 *   na canga, não cede);
 * - quem anda desvia de quem está logo à frente, pelo lado de fora (de frente
 *   um para o outro, cada um vai para a sua direita);
 * - o jogador a pé empurra quem anda e é barrado por quem não sai do lugar.
 */

export interface CrowdBody {
  feet: { x: number; y: number; z: number };
  yaw: number;
  alive: boolean;
  lying: boolean;
  inside: boolean;
  role: string;
  activity: string | null;
  state: string;
}

/** Raio de uma pessoa (m). */
export const PERSON_RADIUS = 0.3;
/** Raio da cápsula do jogador (`PlayerController`). */
export const PLAYER_RADIUS = 0.32;
/** Folga entre duas pessoas de pé (m), além dos raios. */
export const PERSONAL_GAP = 0.06;
/** Quem anda desvia de quem está até esta distância à frente (m). */
export const LOOK_AHEAD = 1.7;

/**
 * Quanto a pessoa cede quando alguém encosta: 1 = sai do lugar; 0 = fica
 * (contato da história, atendente, cliente, gente sentada ou deitada na
 * areia). Null = não ocupa lugar (morta, deitada, dentro de um interior).
 */
export function pushWeight(p: CrowdBody): number | null {
  if (!p.alive || p.lying || p.inside) return null;
  if (p.role === "contato" || p.role === "atendente" || p.role === "cliente") return 0;
  if (p.role === "banhista" && (p.activity === "cadeira" || p.activity === "deitado" || p.activity === "ajoelhado")) return 0;
  return 1;
}

const walking = (p: CrowdBody): boolean => p.state === "andar" || p.state === "fugir";

/**
 * Desvio de `me` para não esbarrar em `other`, que está logo à frente: um
 * passo de lado, para o lado contrário ao do outro. Quem vai na mesma
 * direção só desvia para ultrapassar, quando já está bem perto.
 */
export function sidestep(me: CrowdBody, other: CrowdBody, dt: number): void {
  if (!walking(me)) return;
  const dx = other.feet.x - me.feet.x;
  const dz = other.feet.z - me.feet.z;
  const fx = Math.sin(me.yaw);
  const fz = Math.cos(me.yaw);
  const ahead = dx * fx + dz * fz;
  const sameWay = walking(other) && Math.cos(other.yaw - me.yaw) > 0.5;
  const reach = sameWay ? 0.9 : LOOK_AHEAD;
  if (ahead < 0.15 || ahead > reach) return;
  // direita de quem olha para +z é +x: (cos, −sen)
  const rx = Math.cos(me.yaw);
  const rz = -Math.sin(me.yaw);
  const lat = dx * rx + dz * rz;
  if (Math.abs(lat) > PERSON_RADIUS * 2 + 0.25) return;
  const away = lat > 0.05 ? -1 : 1;
  const step = 0.9 * dt * (1 - ahead / reach);
  me.feet.x += rx * away * step;
  me.feet.z += rz * away * step;
}

/** Afasta as pessoas de pé que se sobrepõem e faz quem anda desviar. */
export function separate(people: readonly CrowdBody[], dt: number): void {
  const n = people.length;
  const min = PERSON_RADIUS * 2 + PERSONAL_GAP;
  for (let i = 0; i < n; i++) {
    const a = people[i]!;
    const wa = pushWeight(a);
    if (wa === null) continue;
    for (let j = i + 1; j < n; j++) {
      const b = people[j]!;
      const dx = b.feet.x - a.feet.x;
      const dz = b.feet.z - a.feet.z;
      if (Math.abs(dx) > LOOK_AHEAD || Math.abs(dz) > LOOK_AHEAD || Math.abs(b.feet.y - a.feet.y) > 1.5) continue;
      const wb = pushWeight(b);
      if (wb === null || wa + wb === 0) continue;
      const d = Math.hypot(dx, dz);
      if (d < min) {
        // no mesmo ponto: separa para os lados de quem chegou primeiro
        const nx = d > 1e-4 ? dx / d : Math.cos(a.yaw);
        const nz = d > 1e-4 ? dz / d : -Math.sin(a.yaw);
        const over = min - d;
        const ka = wa / (wa + wb);
        const kb = wb / (wa + wb);
        a.feet.x -= nx * over * ka;
        a.feet.z -= nz * over * ka;
        b.feet.x += nx * over * kb;
        b.feet.z += nz * over * kb;
      }
      if (wa > 0) sidestep(a, b, dt);
      if (wb > 0) sidestep(b, a, dt);
    }
  }
}

/**
 * Jogador a pé contra as pessoas: quem anda é afastado (leva um esbarrão);
 * de quem não sai do lugar, o jogador é que sai. Devolve quanto o jogador
 * tem que se deslocar (0, 0 se nada o barrou).
 */
export function blockPlayer(people: readonly CrowdBody[], pf: { x: number; y: number; z: number }): { x: number; z: number } {
  const min = PERSON_RADIUS + PLAYER_RADIUS;
  let cx = 0;
  let cz = 0;
  for (const q of people) {
    const w = pushWeight(q);
    if (w === null) continue;
    const dx = q.feet.x - pf.x;
    const dz = q.feet.z - pf.z;
    if (Math.abs(dx) > min || Math.abs(dz) > min || Math.abs(q.feet.y - pf.y) > 1.5) continue;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    const nx = d > 1e-4 ? dx / d : Math.sin(q.yaw);
    const nz = d > 1e-4 ? dz / d : Math.cos(q.yaw);
    const over = min - d;
    if (w > 0) {
      q.feet.x += nx * over;
      q.feet.z += nz * over;
    } else {
      cx -= nx * over;
      cz -= nz * over;
    }
  }
  return { x: cx, z: cz };
}
