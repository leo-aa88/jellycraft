/** Faz as formas arredondadas com que tudo o que é mole é desenhado. */
import { clamp } from '../core/math.js';

/** Empurra um ponto da superfície do cubo para dentro, até as quinas ficarem redondas. */
function roundPoint(point, axis, side, roundness) {
  const inner = point.map((value) => clamp(value, -(1 - roundness), 1 - roundness));
  let outward = point.map((value, i) => value - inner[i]);
  let length = Math.hypot(...outward);
  if (length < 1e-6) {
    outward = [0, 0, 0];
    outward[axis] = side;
    length = 1;
  }
  const normal = outward.map((value) => value / length);
  const position = inner.map((value, i) => (value + normal[i] * roundness) * 0.5 + 0.5);
  return { position, normal };
}

/**
 * Cubo de lado 1 com quinas redondas: `roundness` perto de 0 é um cubo e perto de 1 é uma bola.
 * `divisions` é em quantos pedaços cada lado é cortado.
 *
 * Devolve, para cada ponto, posição e direção (6 números), e a ordem dos pontos nos triângulos.
 */
export function createRoundShape(roundness, divisions) {
  const points = [];
  const order = [];
  for (let face = 0; face < 6; face++) {
    const axis = face >> 1;
    const side = face & 1 ? -1 : 1;
    const first = points.length / 6;
    for (let row = 0; row <= divisions; row++) {
      for (let column = 0; column <= divisions; column++) {
        const point = [0, 0, 0];
        point[axis] = side;
        point[(axis + 1) % 3] = (column / divisions) * 2 - 1;
        point[(axis + 2) % 3] = (row / divisions) * 2 - 1;
        const { position, normal } = roundPoint(point, axis, side, roundness);
        points.push(...position, ...normal);
      }
    }
    const rowLength = divisions + 1;
    for (let row = 0; row < divisions; row++) {
      for (let column = 0; column < divisions; column++) {
        const corner = first + row * rowLength + column;
        order.push(corner, corner + 1, corner + rowLength + 1);
        order.push(corner, corner + rowLength + 1, corner + rowLength);
      }
    }
  }
  return { points: new Float32Array(points), order: new Uint16Array(order) };
}
