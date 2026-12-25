/** Desenha o inimigo de espinhos: bravo, com sobrancelhas e dentes. */
import { hexToLinear } from '../../../core/color.js';
import { material } from '../../model-painter.js';
import { drawEyes } from '../eyes.js';
import { DARK, WHITE } from '../palette.js';

const SPIKE_COLOR = hexToLinear('#d9cdb0');
const SPIKES = [
  [0.4, 0.92, 0.4],
  [0.02, 0.6, 0.4],
  [0.78, 0.6, 0.4],
  [0.4, 0.62, 0.02],
  [0.12, 0.86, 0.2],
  [0.68, 0.86, 0.2],
];

/** Desenha dentro dos cantos do corpo. */
export function drawSpike(painter, corners, foe, light) {
  const surface = material(light, 0.1, 1);
  painter.pill(corners, foe.color, surface);
  for (const place of SPIKES) painter.ball(corners, SPIKE_COLOR, surface, place, [0.2, 0.3, 0.2]);
  drawEyes(painter, corners, light, { isClosed: foe.isBlinking, y: 0.45, size: 0.22, front: 0.84 });
  for (const x of [0.14, 0.56]) {
    painter.pill(corners, DARK, surface, [x, 0.6, 0.9], [0.3, 0.07, 0.1]);
  }
  painter.pill(corners, DARK, surface, [0.32, 0.16, 0.93], [0.36, 0.1, 0.07]);
  for (const x of [0.38, 0.54]) {
    painter.ball(corners, WHITE, surface, [x, 0.2, 0.97], [0.09, 0.08, 0.05]);
  }
}
