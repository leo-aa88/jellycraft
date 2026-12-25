/** Desenha as pilhas de blocos que estão caindo. */
import { BASALT, isOre, LANTERN } from '../../content/blocks.js';
import { ITEM_COLORS } from '../../content/items.js';
import { tintedBlockColor } from '../block-tints.js';
import { material } from '../model-painter.js';
import { drawBlock, LANTERN_GLOW } from './block-model.js';
import { cornerSides, createBox } from './soft-box.js';

const box = createBox();

/** Cantos de um bloco da pilha: quanto mais rápido cai, mais fino, comprido e torto ele fica. */
function shapeBlock(column, level, time) {
  const stretch = Math.min(column.speed * 0.006, 0.09);
  const halfWidth = 0.5 - stretch * 0.6;
  for (let corner = 0; corner < 8; corner++) {
    const [isRight, isTop, isFront] = cornerSides(corner);
    const sway = stretch * 0.5 * Math.sin(time * 17 + (level + isTop) * 1.3 + column.x);
    box[corner * 3] = column.x + 0.5 + (isRight * 2 - 1) * halfWidth + sway;
    box[corner * 3 + 1] = column.y + level + isTop * (1 + stretch) - stretch * 0.5;
    box[corner * 3 + 2] = column.z + 0.5 + (isFront * 2 - 1) * halfWidth + sway;
  }
}

/** Desenha uma pilha, bloco por bloco. */
export function drawFallingColumn(painter, column, { world, clock }) {
  const x = column.x + 0.5;
  const z = column.z + 0.5;
  column.ids.forEach((id, level) => {
    shapeBlock(column, level, clock.time);
    const light = world.lightAt(x, column.y + level + 0.5, z);
    drawBlock(painter, box, light, {
      id,
      color: tintedBlockColor(isOre(id) ? BASALT : id, x, z),
      glow: id === LANTERN ? LANTERN_GLOW : 0,
    });
    if (isOre(id)) {
      const surface = material(light, 0.2);
      painter.box(box, ITEM_COLORS[id], surface, [-0.02, 0.3, -0.02], [1.04, 0.3, 1.04]);
    }
  });
}
