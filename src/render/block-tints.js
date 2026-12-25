/**
 * Manchas de cor do musgo e das folhas, que variam pelo mundo.
 *
 * O shader do terreno e o desenho dos blocos soltos usam os mesmos números, para um bloco não mudar
 * de cor ao cair.
 */
import { LEAF, MOSS } from '../content/blocks.js';
import { ITEM_COLORS } from '../content/items.js';
import { mixColor } from '../core/color.js';

/** Folhas: puxam para o laranja. */
export const LEAF_TINT = {
  color: [0.72, 0.3, 0.03],
  base: 0.35,
  range: 0.35,
  scaleX: 0.13,
  scaleZ: 0.11,
  shift: 2,
};

/** Musgo: `color` multiplica a cor original em vez de substituí-la. */
export const MOSS_TINT = {
  color: [0.62, 1.05, 0.7],
  base: 0.4,
  range: 0.35,
  scaleX: 0.21,
  scaleZ: 0.17,
  shift: 1,
};

/** Cor de um bloco solto, com a mesma mancha que o terreno teria naquele lugar. */
export function tintedBlockColor(id, x, z) {
  const color = ITEM_COLORS[id];
  if (id === LEAF) {
    const { base, range, scaleX, scaleZ, shift } = LEAF_TINT;
    const amount = base + range * Math.sin(x * scaleX + shift) * Math.sin(z * scaleZ);
    return mixColor(color, LEAF_TINT.color, amount);
  }
  if (id === MOSS) {
    const { base, range, scaleX, scaleZ, shift } = MOSS_TINT;
    const tinted = color.map((value, i) => value * MOSS_TINT.color[i]);
    const amount = base + range * Math.sin(x * scaleX) * Math.sin(z * scaleZ + shift);
    return mixColor(color, tinted, amount);
  }
  return color;
}
