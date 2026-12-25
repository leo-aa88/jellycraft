/** Descobre qual bloco está na frente de alguém. */
import { SOLID } from '../content/blocks.js';

/**
 * Segue uma linha reta, bloco por bloco, até achar um que não dê para atravessar.
 * Devolve o lugar do bloco (`block`), o lado atingido (`normal`), a distância e o tipo dele (`id`);
 * ou `null` se não houver nada até `maxDistance`.
 */
export function castRay(world, origin, direction, maxDistance) {
  let block = origin.map(Math.floor);
  let distance = 0;
  let normal = [0, 0, 0];
  const steps = direction.map((value) => (value > 0 ? 1 : -1));
  const blockCrossing = direction.map((value) => Math.abs(1 / (value || 1e-9)));
  const nextEdge = direction.map(
    (value, axis) =>
      (value > 0 ? block[axis] + 1 - origin[axis] : origin[axis] - block[axis]) *
      blockCrossing[axis],
  );
  while (distance <= maxDistance) {
    const id = world.getBlock(block[0], block[1], block[2]);
    if (SOLID[id]) return { block, normal, distance, id };
    const axis = closestAxis(nextEdge);
    distance = nextEdge[axis];
    nextEdge[axis] += blockCrossing[axis];
    block = block.slice();
    block[axis] += steps[axis];
    normal = [0, 0, 0];
    normal[axis] = -steps[axis];
  }
  return null;
}

/** Direção em que a linha encontra primeiro a borda de um bloco. */
function closestAxis([x, y, z]) {
  if (x < y) return x < z ? 0 : 2;
  return y < z ? 1 : 2;
}
