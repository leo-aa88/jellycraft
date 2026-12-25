/** Desenha as criaturinhas mansas: cubo com gorro, cabinho e folha. */
import { LEAF } from '../../content/blocks.js';
import { ITEM_COLORS } from '../../content/items.js';
import { material } from '../model-painter.js';
import { drawEyes } from './eyes.js';
import { DARK, STEM } from './palette.js';

/** Desenha uma criaturinha dentro dos cantos do corpo dela. */
export function drawCritter(painter, corners, critter, light) {
  const surface = material(light, 0, 1);
  const { color } = critter;
  painter.box(corners, color, surface);
  // gorro que escorre pelo rosto
  painter.pill(corners, STEM, surface, [-0.05, 0.8, -0.05], [1.1, 0.27, 1.1]);
  painter.pill(corners, STEM, surface, [0.1, 0.62, 0.86], [0.16, 0.3, 0.16]);
  painter.pill(corners, STEM, surface, [0.72, 0.55, 0.86], [0.14, 0.35, 0.16]);
  painter.pill(corners, color, surface, [0.46, 1.02, 0.46], [0.07, 0.25, 0.07]);
  painter.ball(corners, ITEM_COLORS[LEAF], surface, [0.42, 1.2, 0.34], [0.36, 0.1, 0.2]);
  drawEyes(painter, corners, light, {
    isClosed: critter.isBlinking,
    y: 0.45,
    size: 0.2,
    front: 0.93,
  });
  painter.pill(corners, DARK, surface, [0.43, 0.22, 0.96], [0.14, 0.06, 0.05]);
  for (const x of [0.12, 0.6]) {
    painter.ball(corners, color, surface, [x, -0.05, 0.7], [0.28, 0.16, 0.42]);
  }
}
