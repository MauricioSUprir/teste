import { createRng } from "../../core/math";

/**
 * Ruído de gradiente 2D (Perlin) com semente: relevo natural, sem o padrão
 * repetido que somas de senos deixam vistas de cima. Função pura.
 */
export function createNoise2(seed: number): (x: number, z: number) => number {
  const rng = createRng(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = rng.int(0, i);
    [p[i], p[j]] = [p[j]!, p[i]!];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]!;
  // 8 direções de gradiente
  const GX = [1, -1, 1, -1, 1.4142, -1.4142, 0, 0];
  const GZ = [1, 1, -1, -1, 0, 0, 1.4142, -1.4142];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x: number, z: number): number => {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const xf = x - xi;
    const zf = z - zi;
    const X = xi & 255;
    const Z = zi & 255;
    const g = (h: number, dx: number, dz: number) => {
      const k = h & 7;
      return GX[k]! * dx + GZ[k]! * dz;
    };
    const aa = perm[perm[X]! + Z]!;
    const ab = perm[perm[X]! + Z + 1]!;
    const ba = perm[perm[X + 1]! + Z]!;
    const bb = perm[perm[X + 1]! + Z + 1]!;
    const u = fade(xf);
    const v = fade(zf);
    const x1 = g(aa, xf, zf) + (g(ba, xf - 1, zf) - g(aa, xf, zf)) * u;
    const x2 = g(ab, xf, zf - 1) + (g(bb, xf - 1, zf - 1) - g(ab, xf, zf - 1)) * u;
    // escala para ficar perto de [-1, 1]
    return (x1 + (x2 - x1) * v) * 0.72;
  };
}

/** Soma de oitavas (fBm): cada uma com o dobro da frequência e metade da força. */
export function fbm(noise: (x: number, z: number) => number, x: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    // rotação leve a cada oitava: evita que as cristas se alinhem aos eixos
    const rx = x * 0.8 - z * 0.6;
    const rz = x * 0.6 + z * 0.8;
    sum += noise(rx * f + i * 17.3, rz * f - i * 9.1) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
    x = rx;
    z = rz;
  }
  return sum / norm;
}
