/** Desenha um bloco fora do lugar: solto, caindo ou na mão. */
import { BARREL, CLAY, isGrassy } from '../../content/blocks.js';
import { ITEM_COLORS } from '../../content/items.js';
import { material } from '../model-painter.js';

const BUBBLES = 1;
const BARREL_BAND = [0.9, 0.9, 0.9];

/** Brilho próprio da lanterna; vale também na mão. */
export const LANTERN_GLOW = 1.1;

/**
 * Desenha o bloco com o detalhe que o torna reconhecível: argila embaixo do musgo e da geada, e a
 * faixa clara do barril. `bandGlow` é o brilho dessa faixa quando o barril pisca antes de explodir.
 */
export function drawBlock(painter, corners, light, { id, color, glow = 0, bandGlow = 0 }) {
  painter.box(corners, color, material(light, glow, BUBBLES));
  if (isGrassy(id)) {
    painter.box(
      corners,
      ITEM_COLORS[CLAY],
      material(light, 0, BUBBLES),
      [-0.015, -0.02, -0.015],
      [1.03, 0.6, 1.03],
    );
  }
  if (id === BARREL) {
    painter.box(
      corners,
      BARREL_BAND,
      material(light, bandGlow),
      [-0.02, 0.38, -0.02],
      [1.04, 0.24, 1.04],
    );
  }
}
