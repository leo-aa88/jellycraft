/** Caixas moles: os 8 cantos dentro dos quais uma peça é desenhada. */
import { cross, dot, normalize, subtract } from '../../core/vec3.js';

const CORNERS = 8;

/** Caixa vazia: três números para cada canto. */
export const createBox = () => new Float32Array(CORNERS * 3);

/** De que lado da caixa um canto está: 0 ou 1 para a direita, para cima e para a frente. */
export const cornerSides = (corner) => [corner & 1, (corner >> 1) & 1, corner >> 2];

/** Reaproveitada a cada peça; quem precisar guardar os cantos deve copiá-los. */
const shared = createBox();

/**
 * Caixa comprida que vai de um ponto a outro, como um osso.
 *
 * `right` diz para onde fica o lado direito dela; `startWidth` e `endWidth` são as larguras nas duas
 * pontas; `overhang` é quanto ela passa de cada ponta.
 */
export function boxBetween(from, to, right, { startWidth, endWidth, depth, overhang = 0 }) {
  const path = subtract(to, from);
  const length = Math.hypot(...path) || 1e-4;
  const along = [path[0] / length, path[1] / length, path[2] / length];
  const lean = dot(right, along);
  let side = subtract(
    right,
    along.map((value) => value * lean),
  );
  // se a caixa aponta quase para o lado, qualquer direção em ângulo reto serve
  if (Math.hypot(...side) < 0.05) side = cross(along, [0, 1, 0.3]);
  side = normalize(side);
  const front = cross(side, along);
  for (let corner = 0; corner < CORNERS; corner++) {
    const [isRight, isEnd, isFront] = cornerSides(corner);
    const width = (isEnd ? endWidth : startWidth) * (isRight - 0.5);
    const thickness = depth * (isFront - 0.5);
    for (let axis = 0; axis < 3; axis++) {
      const tip = isEnd ? to[axis] + along[axis] * overhang : from[axis] - along[axis] * overhang;
      shared[corner * 3 + axis] = tip + side[axis] * width + front[axis] * thickness;
    }
  }
  return shared;
}
