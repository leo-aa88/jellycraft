/** Tudo o que cabe na mochila: blocos, ferramentas, a fruta e a vareta. */
import { hexToLinear } from '../core/color.js';
import { BLOCKS } from './blocks.js';
import { TOOLS } from './tools.js';

export const FRUIT = 20;
export const ROD = 21;

/** Quantos números de item o inventário guarda; faz parte do formato salvo. */
export const ITEM_SLOTS = 48;

/** Nome, cor e dureza de cada item; `null` nos números sem uso. */
export const ITEMS = new Array(36).fill(null);
for (const [id, block] of Object.entries(BLOCKS)) ITEMS[id] = block;
for (const tool of TOOLS) ITEMS[tool.id] = tool;
ITEMS[FRUIT] = { name: 'Fruta Rubra', color: '#d8402c', hardness: 1 };
ITEMS[ROD] = { name: 'Vareta', color: '#a98b6c', hardness: 1 };

/** Cor de cada item, já pronta para as contas de luz. */
export const ITEM_COLORS = ITEMS.map((item) => (item ? hexToLinear(item.color) : [0, 0, 0]));

/** Diz se um item pode ser colocado no mundo. */
export const isBlock = (id) => id > 0 && id < FRUIT;
