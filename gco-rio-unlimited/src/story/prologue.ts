import type { PrologueShot } from "./chapter1";
import { EYE, type Shot, type V3, mixShot } from "./dialogue";
import { ORLA_HALF_LENGTH } from "../world/orla/layout";
import { FAVELA } from "../world/favela/layout";
import { DISTRICTS } from "../world/regiao/plano";

/**
 * Abertura da história (jogo novo): sobrevoo pela cidade enquanto a narração
 * aparece. Cada trecho da narração tem um plano: a câmera desliza devagar de
 * uma pose a outra (`a` → `b`) durante o trecho, e corta seco para o próximo.
 * O último plano ("chegada") desce até o jogador, e a câmera do jogo assume
 * dali sem salto.
 *
 * Funções puras (sem Babylon), para os testes de unidade.
 */

export interface FlyShot {
  a: Shot;
  b: Shot;
}

const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const shot = (pos: V3, target: V3, fov: number): Shot => ({ pos, target, fov });

/** Pose do plano na fração `k` (0 a 1) do trecho, em velocidade constante. */
export function flyAt(s: FlyShot, k: number): Shot {
  return mixShot(s.a, s.b, Math.min(1, Math.max(0, k)));
}

/**
 * Planos da abertura. `zelia` são os pés da Dona Zélia (no quiosque);
 * `player` os pés do jogador e `yaw` para onde ele olha (ângulo a partir de +Z).
 * `ground(x, z)` é a altura do chão: os planos longe da orla ficam a uma
 * altura fixa acima do relevo (morro, serra), perto o bastante para a névoa
 * não apagar o que se quer mostrar.
 */
export function prologueShots(zelia: V3, player: V3, yaw: number, ground: (x: number, z: number) => number = () => 0): Record<PrologueShot, FlyShot> {
  const L = ORLA_HALF_LENGTH;
  const centro = DISTRICTS.find((d) => d.id === "centro")!;
  const cx = (centro.x0 + centro.x1) / 2;
  // ponto a `h` metros acima do chão
  const up = (x: number, h: number, z: number): V3 => v(x, ground(x, z) + h, z);
  // comunidade do lado leste: começa onde a orla termina
  const mx = L + FAVELA.u1 * 0.5;
  // atrás do jogador, na direção em que ele olha
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const head = v(player.x, player.y + EYE, player.z);
  return {
    // do mar, rente à água, a orla inteira com os morros atrás
    mar: { a: shot(v(-170, 9, -200), v(-60, 16, 120), 0.86), b: shot(v(10, 12, -188), v(40, 18, 120), 0.86) },
    // do alto, na frente da encosta: a estrada que sobe a serra em cotovelos
    serra: { a: shot(up(-60, 78, 400), up(-30, 2, 565), 0.88), b: shot(up(-10, 84, 406), up(-10, 4, 572), 0.88) },
    // sobre a beira-mar do Centro Antigo, olhando os sobrados
    centro: {
      a: shot(up(centro.x0 + 60, 26, centro.z0 + 20), up(cx - 60, 4, centro.z0 + 170), 0.84),
      b: shot(up(centro.x0 + 110, 30, centro.z0 + 30), up(cx - 20, 5, centro.z0 + 180), 0.84),
    },
    // por cima da entrada da comunidade, as casas subindo o morro
    morro: { a: shot(up(L + 30, 48, FAVELA.z0 - 40), up(mx, 12, FAVELA.z0 + 110), 0.84), b: shot(up(L + 55, 54, FAVELA.z0 - 30), up(mx + 15, 14, FAVELA.z0 + 125), 0.84) },
    // o quiosque da Dona Zélia, de perto, aproximando devagar
    quiosque: {
      a: shot(v(zelia.x + 9, zelia.y + 4.5, zelia.z - 10), v(zelia.x, zelia.y + 1.2, zelia.z), 0.7),
      b: shot(v(zelia.x + 6, zelia.y + 3.2, zelia.z - 7), v(zelia.x, zelia.y + 1.3, zelia.z), 0.7),
    },
    // desce do alto até as costas do jogador (onde a câmera do jogo fica)
    chegada: {
      a: shot(v(player.x - fx * 16, player.y + 11, player.z - fz * 16), head, 0.8),
      b: shot(v(player.x - fx * 4.2, player.y + EYE + 0.55, player.z - fz * 4.2), v(head.x + fx * 2, head.y, head.z + fz * 2), 0.8),
    },
  };
}
