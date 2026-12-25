/** Formato das ferramentas na mão do jogador. */
import { ITEM_COLORS, ROD } from '../../content/items.js';
import { AXE, PICKAXE, SHOVEL, SWORD } from '../../content/tool-types.js';
import { boxBetween } from './soft-box.js';

/**
 * Partes de metal de cada ferramenta. Cada uma vai de um ponto a outro, dados pela altura no cabo
 * (0 é a mão, 1 é a ponta) e por quanto saem dele para o lado e para cima.
 */
const HEADS = {
  [PICKAXE]: [
    { from: [0.93, 0, 0], to: [0.93, -0.15, 0], startWidth: 0.07, endWidth: 0.05, depth: 0.05 },
    {
      from: [0.93, -0.14, 0.01],
      to: [0.93, -0.2, -0.09],
      startWidth: 0.05,
      endWidth: 0.02,
      depth: 0.04,
    },
    { from: [0.93, 0, 0], to: [0.93, 0.1, 0.06], startWidth: 0.07, endWidth: 0.03, depth: 0.05 },
  ],
  [AXE]: [
    {
      from: [0.9, 0.02, 0],
      to: [0.9, -0.09, -0.03],
      startWidth: 0.09,
      endWidth: 0.17,
      depth: 0.04,
    },
    { from: [0.9, 0, 0], to: [0.9, 0.06, 0.02], startWidth: 0.08, endWidth: 0.06, depth: 0.05 },
  ],
  [SHOVEL]: [
    { from: [0.88, 0, 0], to: [1.32, 0, 0], startWidth: 0.11, endWidth: 0.13, depth: 0.03 },
    { from: [1.32, 0, 0], to: [1.42, 0, 0], startWidth: 0.13, endWidth: 0.05, depth: 0.03 },
  ],
  [SWORD]: [
    {
      from: [0.42, -0.08, -0.03],
      to: [0.42, 0.08, 0.03],
      startWidth: 0.04,
      endWidth: 0.04,
      depth: 0.05,
    },
    { from: [0.44, 0, 0], to: [1.35, 0, 0], startWidth: 0.07, endWidth: 0.06, depth: 0.025 },
    { from: [1.35, 0, 0], to: [1.5, 0, 0], startWidth: 0.06, endWidth: 0.01, depth: 0.02 },
  ],
};

const HANDLE = { startWidth: 0.036, endWidth: 0.036, depth: 0.036, overhang: 0.01 };
/** O cabo da espada é curto. */
const SWORD_HANDLE_END = 0.45;

/**
 * Desenha a ferramenta, ou só o cabo se `tool` for `null` (é a vareta). `pointOnHandle` diz onde
 * fica no mundo cada ponto do cabo.
 */
export function drawTool(painter, tool, pointOnHandle, right, surface) {
  const handleEnd = tool?.type === SWORD ? SWORD_HANDLE_END : 1;
  const handle = boxBetween(pointOnHandle(0, 0, 0), pointOnHandle(handleEnd, 0, 0), right, HANDLE);
  painter.box(handle, ITEM_COLORS[ROD], surface);
  if (!tool) return;
  for (const part of HEADS[tool.type]) {
    const metal = boxBetween(pointOnHandle(...part.from), pointOnHandle(...part.to), right, part);
    painter.box(metal, ITEM_COLORS[tool.id], surface);
  }
}
