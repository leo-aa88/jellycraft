/** Desenha o Cuspe-Seiva: um vaso cheio de seiva, com folhas em volta da base. */
import { LEAF } from '../../../content/blocks.js';
import { ITEM_COLORS } from '../../../content/items.js';
import { SAP_COLOR } from '../../../entities/sap-balls.js';
import { material } from '../../model-painter.js';
import { drawEyes } from '../eyes.js';
import { DARK, RING } from '../palette.js';

const LEAVES = [
  [-0.14, 0.36],
  [0.86, 0.36],
  [0.36, -0.14],
  [0.36, 0.86],
];

/** Desenha dentro dos cantos do corpo; logo antes de cuspir, ele incha. */
export function drawSpit(painter, corners, foe, light, time) {
  const surface = material(light, 0.1, 1);
  const isAboutToSpit = foe.thinkIn < 0.45 && foe.isOnGround;
  const swell = isAboutToSpit ? 0.07 * Math.sin(time * 30) : 0;
  painter.pill(corners, foe.color, surface, [-swell, 0, -swell], [1 + 2 * swell, 1, 1 + 2 * swell]);
  painter.pill(corners, RING, surface, [0.06, 0.86, 0.06], [0.88, 0.18, 0.88]);
  painter.ball(corners, DARK, surface, [0.17, 0.9, 0.17], [0.66, 0.17, 0.66]);
  painter.ball(corners, SAP_COLOR, material(light, 0.35), [0.27, 0.93, 0.27], [0.46, 0.13, 0.46]);
  for (const [x, z] of LEAVES) {
    painter.ball(corners, ITEM_COLORS[LEAF], surface, [x, 0.02, z], [0.28, 0.13, 0.28]);
  }
  drawEyes(painter, corners, light, { isClosed: foe.isBlinking, y: 0.5, size: 0.16, front: 0.9 });
  painter.pill(corners, DARK, surface, [0.42, 0.3, 0.95], [0.16, 0.05, 0.05]);
}
