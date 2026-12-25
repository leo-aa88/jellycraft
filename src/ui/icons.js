/** Desenha os ícones dos itens, ponto a ponto, em quadradinhos de 12 por 12. */
import {
  BARREL,
  BASALT,
  BRICK,
  CLAY,
  isGrassy,
  isOre,
  LANTERN,
  LOG,
  MOSS,
  PLANK,
  SPRING,
  WORKBENCH,
} from '../content/blocks.js';
import { FRUIT, ITEMS, ROD } from '../content/items.js';
import { AXE, PICKAXE, SHOVEL, SWORD } from '../content/tool-types.js';
import { isTool, toolType } from '../content/tools.js';

const SIZE = 12;
const WOOD = ITEMS[ROD].color;
const DARK_WOOD = '#7d6249';
const colorOf = (id) => ITEMS[id].color;

/** Sorteio próprio de cada ícone, para ele sair sempre igual e não gastar os sorteios do jogo. */
function createDots(seed) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Cabo na diagonal, de baixo para cima. */
function drawStick(rect, length) {
  for (let i = 0; i < length; i++) {
    rect(1 + i, 10 - i, 1, 1, WOOD);
    rect(2 + i, 10 - i, 1, 1, DARK_WOOD);
  }
}

/** Partes de metal de cada ferramenta: x, y, largura e altura. */
const TOOL_HEADS = {
  [PICKAXE]: [
    [3, 1, 5, 2],
    [2, 2, 2, 2],
    [8, 2, 2, 2],
    [9, 4, 2, 4],
  ],
  [AXE]: [
    [4, 1, 5, 3],
    [4, 3, 3, 3],
    [8, 3, 3, 2],
  ],
  [SHOVEL]: [
    [7, 1, 4, 4],
    [8, 0, 3, 1],
  ],
  [SWORD]: [
    ...Array.from({ length: 7 }, (_, i) => [4 + i, 7 - i, 2, 1]),
    [2, 6, 2, 1],
    [5, 9, 1, 2],
  ],
};

/** Ferramenta: cabo e, por cima, as partes na cor do material. */
function drawTool(rect, id) {
  const type = toolType(id);
  drawStick(rect, type === SWORD ? 4 : 9);
  for (const [x, y, w, h] of TOOL_HEADS[type]) {
    rect(x, y, w, h, colorOf(id));
    rect(x, y + h - 1, w, 1, '#0004');
  }
}

/** Fruta com cabinho e folha. */
function drawFruit(rect) {
  rect(3, 4, 6, 6, colorOf(FRUIT));
  rect(2, 5, 8, 4, colorOf(FRUIT));
  rect(3, 5, 2, 2, '#fff7');
  rect(6, 1, 1, 3, DARK_WOOD);
  rect(7, 1, 3, 2, colorOf(MOSS));
}

/** Preenche linhas do ícone com uma cor levemente manchada. */
function fillSpeckled(rect, nextDot, color, fromRow = 0, toRow = SIZE) {
  for (let y = fromRow; y < toRow; y++) {
    for (let x = 0; x < SIZE; x++) {
      rect(x, y, 1, 1, color);
      const dot = nextDot();
      const speck =
        dot < 0.5 ? `rgba(0,0,0,${0.22 * dot})` : `rgba(255,255,255,${0.2 * (dot - 0.5)})`;
      rect(x, y, 1, 1, speck);
    }
  }
}

/** Detalhes desenhados por cima da cor de alguns blocos. */
const BLOCK_DETAILS = {
  [PLANK](rect) {
    for (const y of [3, 7, 11]) rect(0, y, 12, 1, '#0005');
  },
  [BRICK](rect) {
    for (const y of [3, 7, 11]) {
      rect(0, y, 12, 1, '#0006');
      rect(y === 7 ? 8 : 3, y - 3, 1, 3, '#0006');
    }
  },
  [LOG](rect) {
    for (const x of [2, 5, 9]) rect(x, 0, 1, 12, '#0003');
  },
  [BARREL]: (rect) => rect(0, 4, 12, 3, '#e8dcc4'),
  [SPRING](rect) {
    rect(3, 3, 6, 1, '#e6dc90');
    rect(3, 8, 6, 1, '#e6dc90');
    rect(3, 3, 1, 6, '#e6dc90');
    rect(8, 3, 1, 6, '#e6dc90');
  },
  [WORKBENCH](rect) {
    rect(0, 0, 12, 4, colorOf(PLANK));
    rect(0, 4, 2, 8, '#0007');
    rect(10, 4, 2, 8, '#0007');
  },
  [LANTERN]: (rect) => rect(4, 4, 4, 4, '#fff9'),
};

/** Bloco com cobertura: argila embaixo e musgo ou geada escorrendo por cima. */
function drawGrassyBlock(rect, nextDot, id) {
  fillSpeckled(rect, nextDot, colorOf(CLAY));
  fillSpeckled(rect, nextDot, colorOf(id), 0, 5);
  for (let x = 0; x < SIZE; x++) rect(x, 5, 1, Math.floor(nextDot() * 3), colorOf(id));
}

/** Minério: manchas coloridas no basalto. */
function drawOre(rect, nextDot, id) {
  fillSpeckled(rect, nextDot, colorOf(BASALT));
  for (const [x, y] of [
    [2, 2],
    [7, 4],
    [3, 8],
  ]) {
    rect(x, y, 3, 2, colorOf(id));
    rect(x + 1, y - 1, 2, 1, colorOf(id));
  }
}

/** Escolhe e faz o desenho certo para um item. */
function drawItem(rect, id) {
  const nextDot = createDots(id * 977);
  if (isTool(id)) return drawTool(rect, id);
  if (id === ROD) return drawStick(rect, 9);
  if (id === FRUIT) return drawFruit(rect);
  if (isGrassy(id)) return drawGrassyBlock(rect, nextDot, id);
  if (isOre(id)) return drawOre(rect, nextDot, id);
  fillSpeckled(rect, nextDot, colorOf(id));
  return BLOCK_DETAILS[id]?.(rect);
}

const cache = new Map();

/** Devolve o ícone de um item, pronto para usar como fundo em CSS. */
export function itemIcon(id) {
  if (!id) return 'none';
  if (cache.has(id)) return cache.get(id);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d');
  drawItem((x, y, width, height, color) => {
    pen.fillStyle = color;
    pen.fillRect(x, y, width, height);
  }, id);
  const icon = `url(${canvas.toDataURL()}) 0 0/100% 100% no-repeat`;
  cache.set(id, icon);
  return icon;
}
