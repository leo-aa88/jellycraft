/** Desenha a mariposa: corpo com luz atrás e quatro asas batendo. */
import { LEAF, MOSS } from '../../../content/blocks.js';
import { ITEM_COLORS } from '../../../content/items.js';
import { material } from '../../model-painter.js';
import { DARK, GLOW } from '../palette.js';
import { boxBetween } from '../soft-box.js';

/** Formato das asas; as da frente são maiores. */
const FRONT_WING = { startWidth: 0.22, endWidth: 0.5, depth: 0.04, overhang: 0.04 };
const BACK_WING = { startWidth: 0.16, endWidth: 0.34, depth: 0.04, overhang: 0.03 };

/** As duas asas de um lado; `side` é -1 ou 1 e `flap` é quanto a ponta está levantada. */
function drawWings(painter, foe, side, flap, surface) {
  const { heading } = foe;
  const right = [Math.cos(heading), 0, -Math.sin(heading)];
  const forward = [Math.sin(heading), 0, Math.cos(heading)];
  const center = [...foe.center];
  const base = center.map((value, i) => value + right[i] * side * 0.1);
  const frontTip = center.map(
    (value, i) => value + right[i] * side * 0.72 + forward[i] * 0.12 + (i === 1 ? flap : 0),
  );
  const backTip = center.map(
    (value, i) => value + right[i] * side * 0.5 - forward[i] * 0.25 + (i === 1 ? flap * 0.6 : 0),
  );
  const front = boxBetween(base, frontTip, forward, FRONT_WING);
  painter.pill(front, ITEM_COLORS[LEAF], surface);
  const back = boxBetween(base, backTip, forward, BACK_WING);
  painter.pill(back, ITEM_COLORS[MOSS], surface);
}

/** Desenha dentro dos cantos do corpo; as asas saem do centro dele. */
export function drawMoth(painter, corners, foe, light) {
  const surface = material(light, 0.1, 1);
  const bright = material(light, 0.55, 1);
  painter.pill(corners, foe.color, bright, [0.22, 0.1, 0.05], [0.56, 0.7, 0.95]);
  painter.ball(corners, GLOW, material([1, 1], 1), [0.28, 0.05, -0.35], [0.44, 0.44, 0.6]);
  for (const x of [0.24, 0.52]) {
    painter.ball(corners, DARK, surface, [x, 0.5, 0.86], [0.24, 0.28, 0.16]);
    painter.pill(corners, DARK, surface, [x + 0.08, 0.78, 0.86], [0.06, 0.5, 0.06]);
  }
  const flap = Math.sin(foe.age * 24) * 0.42 + 0.12;
  for (const side of [-1, 1]) drawWings(painter, foe, side, flap, bright);
}
