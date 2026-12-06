/**
 * Polícia aérea (v0.26.0): regras puras do helicóptero da polícia, sem motor
 * gráfico (testáveis): quando ele entra, de onde vem, o voo (chegar, rodar
 * em volta do jogador, ir embora), a altura acima dos prédios, o holofote
 * que segue o jogador à noite, quando ele vê o jogador, o atirador da porta,
 * o estrago das balas e a queda.
 */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

export const HELI = {
  /** Entra a partir deste alerta (estrelas). */
  minLevel: 3,
  /** Atirador na porta a partir deste alerta. */
  gunLevel: 4,
  /** Aparece a esta distância do jogador (m), atrás da câmera. */
  spawnDist: 420,
  /** Altura em que aparece, acima do jogador (m). */
  spawnHeight: 90,
  /** Velocidade de cruzeiro chegando e indo embora (m/s, uns 160 km/h). */
  cruise: 44,
  /** Velocidade rodando em volta do jogador (m/s). */
  orbitSpeed: 13,
  /** Aceleração máxima (m/s²) na horizontal e na vertical. */
  accel: 9,
  climb: 9,
  /** Raio da volta em torno do jogador (m). */
  orbitR: 46,
  /** Raio mínimo da volta (m): bem alto, roda mais perto. */
  orbitMin: 18,
  /** Distância em linha reta até o jogador que a volta procura manter (m): dentro do alcance da pistola (75 m). */
  slant: 58,
  /** Altura da volta acima do chão (m). */
  height: 36,
  /** Folga acima do que houver embaixo (prédio, morro) (m). */
  clearance: 18,
  /** Até onde a tripulação enxerga o jogador (m). */
  seeRange: 175,
  /** Velocidade máxima do círculo do holofote no chão (m/s). */
  lightSpeed: 15,
  /** Raio do círculo do holofote: o jogador dentro dele está sendo visto à noite (m). */
  lightRadius: 7,
  /** Vida do helicóptero. */
  health: 100,
  /** Estrago de cada bala que acerta. */
  bulletHit: 7,
  /** Alcance do atirador (m) e intervalo entre os tiros (s). */
  gunRange: 120,
  gunMin: 1.3,
  gunMax: 2.4,
  /** Dano de cada tiro do atirador. */
  gunDamage: 9,
  /** Abatido: tempo até mandarem outro (s). */
  respawn: 45,
  /** Indo embora: some a esta distância do jogador (m). */
  leaveDist: 650,
  /** Destroço no chão: some depois de (s), fora da vista. */
  wreckTime: 40,
} as const;

/** Fase do helicóptero. */
export type HeliPhase = "chegando" | "rodando" | "indo" | "caindo" | "destrocado";

export interface HeliState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Para onde o nariz aponta (rad, 0 = +Z). */
  yaw: number;
  /** Nariz para baixo (+) ou para cima (−) (rad). */
  pitch: number;
  /** Deitado para a direita (+) (rad). */
  roll: number;
  phase: HeliPhase;
  /** Ângulo na volta em torno do jogador (rad). */
  orbit: number;
  health: number;
  /** Tempo na fase atual (s). */
  t: number;
  /** Rotação do rotor (0 a 1). */
  rotor: number;
}

/** Entra com o alerta alto. */
export const heliWanted = (level: number): boolean => level >= HELI.minLevel;

/** Atirador na porta só com o alerta mais alto. */
export const heliGunner = (level: number): boolean => level >= HELI.gunLevel;

/**
 * Onde o helicóptero aparece: longe, atrás da câmera (o jogador o vê
 * chegando de longe, sem surgir na frente dele), alto.
 */
export function spawnPoint(player: P3, camYaw: number, rnd: () => number): P3 {
  const a = camYaw + Math.PI + (rnd() - 0.5) * 1.6;
  return { x: player.x + Math.sin(a) * HELI.spawnDist, y: player.y + HELI.spawnHeight, z: player.z + Math.cos(a) * HELI.spawnDist };
}

export function newHeli(at: P3, player: P3): HeliState {
  return {
    x: at.x,
    y: at.y,
    z: at.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.atan2(player.x - at.x, player.z - at.z),
    pitch: 0,
    roll: 0,
    phase: "chegando",
    orbit: Math.atan2(at.x - player.x, at.z - player.z),
    health: HELI.health,
    t: 0,
    rotor: 1,
  };
}

/**
 * Altura do voo: `height` acima do chão, mas sempre `clearance` acima do
 * que houver embaixo (o topo de um prédio, o morro).
 */
export const flightY = (ground: number, top: number): number => Math.max(ground + HELI.height, top + HELI.clearance);

/** Ponto da volta em torno do jogador no ângulo `orbit`. */
export function orbitPoint(player: P3, orbit: number, r: number = HELI.orbitR): { x: number; z: number } {
  return { x: player.x + Math.sin(orbit) * r, z: player.z + Math.cos(orbit) * r };
}

/**
 * Raio da volta para quem está `dy` metros acima do jogador: subindo por
 * cima dos prédios, fecha a volta para ficar a uns 58 m dele (senão sairia do
 * alcance da pistola e ninguém conseguiria derrubá-lo).
 */
export function orbitRadius(dy: number): number {
  const r = Math.sqrt(Math.max(0, HELI.slant ** 2 - dy ** 2));
  return Math.max(HELI.orbitMin, Math.min(HELI.orbitR, r));
}

/**
 * Indo embora: para longe do jogador, na direção em que o helicóptero já
 * está (sem passar por cima dele de novo), subindo um pouco.
 */
export function leavePoint(s: HeliState, player: P3): P3 {
  const dx = s.x - player.x;
  const dz = s.z - player.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: player.x + (dx / d) * (HELI.leaveDist + 200), y: s.y + 30, z: player.z + (dz / d) * (HELI.leaveDist + 200) };
}

/** Diferença de ângulo em (−π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Um passo de voo até `target` (com `y` já decidido), no máximo a
 * `maxSpeed`: acelera e freia aos poucos (chega parando, sem passar do
 * ponto), sobe e desce sem pular, inclina o nariz para a frente acelerando e
 * deita para o lado na curva, como um helicóptero. `face`, se dado, é o
 * ponto para onde o nariz vira quando está devagar (o jogador, rodando).
 */
export function flyStep(s: HeliState, target: P3, maxSpeed: number, dt: number, face?: { x: number; z: number }): void {
  const dx = target.x - s.x;
  const dz = target.z - s.z;
  const d = Math.hypot(dx, dz);
  // velocidade desejada: até o máximo, e menor perto do ponto (para chegar freando)
  const want = Math.min(maxSpeed, Math.sqrt(2 * HELI.accel * 0.8 * d));
  const wx = d > 0.01 ? (dx / d) * want : 0;
  const wz = d > 0.01 ? (dz / d) * want : 0;
  let ax = (wx - s.vx) / Math.max(dt, 1e-3);
  let az = (wz - s.vz) / Math.max(dt, 1e-3);
  const a = Math.hypot(ax, az);
  if (a > HELI.accel) {
    ax *= HELI.accel / a;
    az *= HELI.accel / a;
  }
  s.vx += ax * dt;
  s.vz += az * dt;
  // vertical: sobe e desce até a altura pedida, no máximo a 8 m/s
  const dy = target.y - s.y;
  const wy = Math.max(-8, Math.min(8, dy * 0.8));
  const ay = Math.max(-HELI.climb, Math.min(HELI.climb, (wy - s.vy) / Math.max(dt, 1e-3)));
  s.vy += ay * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  // nariz: na direção do voo quando rápido; devagar, para o ponto `face`
  const sp = Math.hypot(s.vx, s.vz);
  const fx = face && sp < 18 ? face.x - s.x : s.vx;
  const fz = face && sp < 18 ? face.z - s.z : s.vz;
  if (Math.hypot(fx, fz) > 0.5) {
    const goal = Math.atan2(fx, fz);
    const turn = 1.2 * dt;
    const diff = angleDiff(goal, s.yaw);
    s.yaw += Math.max(-turn, Math.min(turn, diff));
  }
  // inclinação: aceleração no eixo do nariz (pitch) e de lado (roll)
  const fwdX = Math.sin(s.yaw);
  const fwdZ = Math.cos(s.yaw);
  const along = ax * fwdX + az * fwdZ;
  const side = ax * fwdZ - az * fwdX;
  const k = 1 - Math.exp(-3 * dt);
  // velocidade para a frente também deixa o nariz baixo (o rotor empurra para trás)
  const cruiseTilt = ((s.vx * fwdX + s.vz * fwdZ) / HELI.cruise) * 0.16;
  s.pitch += (Math.max(-0.35, Math.min(0.35, along * 0.035 + cruiseTilt)) - s.pitch) * k;
  s.roll += (Math.max(-0.4, Math.min(0.4, side * 0.04)) - s.roll) * k;
  s.t += dt;
}

/** Ângulo da volta: anda `orbitSpeed` pela circunferência. */
export const orbitAdvance = (orbit: number, dt: number, r: number = HELI.orbitR): number => orbit + (HELI.orbitSpeed / r) * dt;

/**
 * O círculo do holofote no chão vai atrás do jogador com velocidade
 * limitada: quem corre muito (de carro) escapa do facho por um tempo.
 */
export function lightStep(aim: { x: number; z: number }, player: { x: number; z: number }, dt: number): { x: number; z: number } {
  const dx = player.x - aim.x;
  const dz = player.z - aim.z;
  const d = Math.hypot(dx, dz);
  const step = HELI.lightSpeed * dt;
  if (d <= step) return { x: player.x, z: player.z };
  return { x: aim.x + (dx / d) * step, z: aim.z + (dz / d) * step };
}

/** O jogador está dentro do círculo do holofote? */
export const inLight = (aim: { x: number; z: number }, player: { x: number; z: number }): boolean => Math.hypot(player.x - aim.x, player.z - aim.z) <= HELI.lightRadius;

/**
 * A tripulação vê o jogador: perto o bastante, nada no meio (prédio, teto,
 * túnel) e, à noite, só com o holofote em cima dele.
 */
export function heliSees(o: { dist: number; clear: boolean; night: boolean; lit: boolean; phase: HeliPhase }): boolean {
  if (o.phase !== "rodando" && o.phase !== "chegando") return false;
  return o.dist <= HELI.seeRange && o.clear && (!o.night || o.lit);
}

/** Intervalo até o próximo tiro do atirador (s). */
export const gunWait = (rnd: () => number): number => HELI.gunMin + rnd() * (HELI.gunMax - HELI.gunMin);

/**
 * Erro de mira do atirador (rad): piora com a distância e com o jogador
 * correndo (de carro, rápido, quase não acerta).
 */
export function gunSpread(dist: number, playerSpeed: number): number {
  // parado a uns 58 m (rodando em cima): o erro fica num círculo de ~1,2 m, e
  // um em três tiros acerta; a 120 m, quase nunca; correndo de carro, nunca
  return 0.008 + dist * 0.0002 + Math.min(0.12, playerSpeed * 0.004);
}

/** O atirador pode atirar agora? */
export function canShoot(o: { level: number; phase: HeliPhase; dist: number; sees: boolean; wait: number }): boolean {
  return heliGunner(o.level) && o.phase === "rodando" && o.sees && o.dist <= HELI.gunRange && o.wait <= 0;
}

/** Bala no helicóptero: estraga; com a vida zerada ele começa a cair. Devolve true se caiu agora. */
export function hitHeli(s: HeliState, amount: number = HELI.bulletHit): boolean {
  if (s.phase === "caindo" || s.phase === "destrocado") return false;
  s.health = Math.max(0, s.health - amount);
  if (s.health > 0) return false;
  s.phase = "caindo";
  s.t = 0;
  return true;
}

/** Fumaça: preta e grossa com a vida baixa (0 = nada, 1 = muita). */
export const smokeLevel = (health: number): number => (health >= 50 ? 0 : Math.min(1, (50 - health) / 40));

/**
 * Caindo: o rotor de cauda parou, então ele gira em volta de si cada vez
 * mais rápido, perde altura e vai para a frente. Devolve true quando toca o
 * chão (`ground`).
 */
export function fallStep(s: HeliState, ground: number, dt: number): boolean {
  s.t += dt;
  const spin = Math.min(4.5, 1 + s.t * 1.6);
  s.yaw += spin * dt;
  s.vy = Math.max(-22, s.vy - 9.8 * 0.75 * dt);
  // arrasto do ar na horizontal
  const drag = Math.exp(-0.4 * dt);
  s.vx *= drag;
  s.vz *= drag;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  s.roll += (0.3 - s.roll) * (1 - Math.exp(-1.5 * dt));
  s.pitch += (0.2 - s.pitch) * (1 - Math.exp(-1.5 * dt));
  s.rotor = Math.max(0.35, s.rotor - 0.15 * dt);
  if (s.y > ground) return false;
  s.y = ground;
  s.vx = s.vy = s.vz = 0;
  s.phase = "destrocado";
  s.t = 0;
  s.rotor = 0;
  return true;
}

/** Avisos na tela. */
export const HELI_TEXT = {
  chegou: "Helicóptero da polícia no ar",
  atirador: "O helicóptero abriu fogo!",
  abatido: "Você derrubou o helicóptero da polícia!",
  foi: "O helicóptero foi embora",
} as const;
