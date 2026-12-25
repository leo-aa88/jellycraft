/** Desenha o Colosso de Argila: um bloco enorme, com braços que sobem quando ele pula. */
import { BASALT, MOSS } from '../../../content/blocks.js';
import { ITEM_COLORS } from '../../../content/items.js';
import { material } from '../../model-painter.js';
import { DARK, GLOW } from '../palette.js';

/** Desenha dentro dos cantos do corpo. */
export function drawGolem(painter, corners, foe, light) {
  const surface = material(light, 0.1, 1);
  const rock = ITEM_COLORS[BASALT];
  painter.box(corners, foe.color, surface);
  painter.box(corners, ITEM_COLORS[MOSS], surface, [-0.04, 0.86, -0.04], [1.08, 0.2, 1.08]);
  painter.box(corners, rock, surface, [-0.03, 0.08, -0.03], [1.06, 0.2, 1.06]);
  // rosto
  painter.pill(corners, DARK, surface, [0.16, 0.5, 0.95], [0.68, 0.24, 0.08]);
  for (const x of [0.24, 0.6]) {
    painter.box(corners, GLOW, material(light, 1.2), [x, 0.55, 1], [0.16, 0.12, 0.05]);
  }
  painter.box(corners, DARK, surface, [0.3, 0.32, 0.97], [0.4, 0.08, 0.05]);
  // braços e pés
  const lift = foe.isOnGround ? 0 : 0.28;
  for (const x of [-0.36, 1.02]) {
    painter.box(corners, rock, surface, [x, 0.05 + lift, 0.2], [0.34, 0.42, 0.6]);
    painter.box(corners, foe.color, surface, [x + 0.05, 0.4 + lift, 0.28], [0.24, 0.3, 0.4]);
  }
  for (const x of [0.12, 0.56]) {
    painter.box(corners, rock, surface, [x, -0.05, 0.1], [0.32, 0.14, 0.85]);
  }
}
