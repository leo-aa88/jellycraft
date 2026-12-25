/** Desenha o Grudento: um olho só e ventosas em volta. */
import { material } from '../../model-painter.js';
import { DARK, TEAL, WHITE } from '../palette.js';

const SUCKERS = [
  [-0.2, 0.1],
  [0.9, 0.1],
  [-0.2, 0.65],
  [0.9, 0.65],
  [0.35, -0.22],
  [0.35, 0.92],
];

/** Desenha dentro dos cantos do corpo. */
export function drawStick(painter, corners, foe, light) {
  const surface = material(light, 0.1, 1);
  const isClosed = foe.isBlinking;
  painter.pill(corners, foe.color, surface, [-0.08, 0, -0.08], [1.16, 0.8, 1.16]);
  for (const [x, z] of SUCKERS) {
    painter.ball(corners, TEAL, surface, [x, -0.04, z], [0.3, 0.22, 0.3]);
  }
  const eyeHeight = isClosed ? 0.07 : 0.58;
  painter.ball(corners, WHITE, material(light, 0.05), [0.2, 0.3, 0.78], [0.6, eyeHeight, 0.3]);
  if (isClosed) return;
  painter.ball(corners, TEAL, surface, [0.34, 0.42, 0.99], [0.32, 0.34, 0.14]);
  painter.ball(corners, DARK, surface, [0.43, 0.49, 1.07], [0.14, 0.2, 0.09]);
}
