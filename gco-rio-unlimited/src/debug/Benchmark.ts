import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { FrameStats } from "./FrameStats";

/** Pontos de câmera do percurso de teste (posição, alvo). Sempre o mesmo trajeto. */
const PATH: Array<[Vector3, Vector3]> = [
  [new Vector3(-220, 60, -90), new Vector3(-60, 10, 40)],
  [new Vector3(-120, 25, -30), new Vector3(0, 12, 30)],
  [new Vector3(-40, 3, 5), new Vector3(40, 4, 15)],
  [new Vector3(40, 2.2, 25), new Vector3(120, 4, 20)],
  [new Vector3(120, 2.2, 31), new Vector3(125, 6, 110)],
  [new Vector3(126, 2.2, 90), new Vector3(200, 8, 115)],
  [new Vector3(200, 30, 60), new Vector3(120, 0, -40)],
  [new Vector3(260, 80, -140), new Vector3(0, 0, 0)],
];

const catmull = (p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number) => Vector3.CatmullRom(p0, p1, p2, p3, t);

/**
 * Teste de desempenho de 25 segundos: a câmera percorre a orla em um trajeto
 * fixo enquanto medimos o tempo de cada quadro. Resultados comparáveis entre aparelhos.
 */
export class Benchmark {
  readonly duration = 25;
  private t = 0;
  readonly stats = new FrameStats(4000);
  done = false;

  update(dt: number, frameMs: number, camera: FreeCamera): void {
    if (this.done) return;
    if (this.t > 1.5) this.stats.push(frameMs); // ignora o aquecimento inicial
    this.t += dt;
    const u = Math.min(this.t / this.duration, 1) * (PATH.length - 1);
    const i = Math.min(Math.floor(u), PATH.length - 2);
    const f = u - i;
    const at = (k: number) => PATH[Math.max(0, Math.min(PATH.length - 1, k))]!;
    const pos = catmull(at(i - 1)[0], at(i)[0], at(i + 1)[0], at(i + 2)[0], f);
    const target = catmull(at(i - 1)[1], at(i)[1], at(i + 1)[1], at(i + 2)[1], f);
    camera.position.copyFrom(pos);
    const dir = target.subtract(pos).normalize();
    camera.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
    if (this.t >= this.duration) this.done = true;
  }

  get progress(): number {
    return Math.min(1, this.t / this.duration);
  }
}
