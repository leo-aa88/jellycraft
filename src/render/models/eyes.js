/** Os dois olhos usados pelo jogador e por várias criaturas. */
import { material } from '../model-painter.js';
import { DARK, WHITE } from './palette.js';

/** Quanto cada olho fica longe do meio do rosto. */
const APART = 0.22;

/** Desenha os olhos: `y` é a altura no rosto, `size` o tamanho e `front` quanto vão para a frente. */
export function drawEyes(painter, corners, light, { isClosed, y, size, front }) {
  const surface = material(light);
  const height = isClosed ? 0.03 : size * 1.25;
  for (const x of [0.5 - APART, 0.5 + APART]) {
    painter.ball(
      corners,
      WHITE,
      surface,
      [x - size * 0.5, y - height * 0.5, front],
      [size, height, 0.12],
    );
    if (isClosed) continue;
    painter.ball(
      corners,
      DARK,
      surface,
      [x - size * 0.27, y - height * 0.3, front + 0.07],
      [size * 0.54, height * 0.6, 0.08],
    );
  }
}
