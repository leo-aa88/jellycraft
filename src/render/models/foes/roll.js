/** Desenha o Rolão: uma bola listrada, com rosto só quando não está rolando. */
import { CHARGING, DIZZY, WARNING } from '../../../entities/foe.js';
import { material } from '../../model-painter.js';
import { DARK, GLOW, RING, WHITE } from '../palette.js';

const STARS = 3;

/** Olhos: brilham quando vai disparar e quase fecham quando está tonto. */
function drawFace(painter, corners, foe, light, surface) {
  const isWarning = foe.state === WARNING;
  painter.ball(corners, foe.color, surface, [0.22, 0.2, 0.72], [0.56, 0.5, 0.36]);
  for (const x of [0.32, 0.56]) {
    painter.ball(
      corners,
      isWarning ? GLOW : WHITE,
      material(light, isWarning ? 1 : 0),
      [x, 0.44, 1],
      [0.13, foe.state === DIZZY ? 0.05 : 0.16, 0.08],
    );
    if (!isWarning) {
      painter.ball(corners, DARK, surface, [x + 0.03, 0.47, 1.05], [0.07, 0.08, 0.05]);
    }
  }
}

/** Estrelinhas girando em volta da cabeça de quem está tonto. */
function drawStars(painter, corners, light, time) {
  for (let i = 0; i < STARS; i++) {
    const angle = time * 5 + i * 2.1;
    painter.ball(
      corners,
      GLOW,
      material(light, 1),
      [0.44 + Math.cos(angle) * 0.45, 1.15, 0.44 + Math.sin(angle) * 0.45],
      [0.12, 0.12, 0.12],
    );
  }
}

/** Desenha dentro dos cantos do corpo. */
export function drawRoll(painter, corners, foe, light, time) {
  const surface = material(light, 0.1, 1);
  painter.ball(corners, foe.color, surface);
  for (const x of [0.1, 0.42, 0.74]) {
    painter.ball(corners, RING, surface, [x, 0, 0], [0.16, 1.03, 1.03]);
  }
  if (foe.state === CHARGING) return;
  drawFace(painter, corners, foe, light, surface);
  if (foe.state === DIZZY) drawStars(painter, corners, light, time);
}
