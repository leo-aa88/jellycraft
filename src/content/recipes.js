/**
 * Receitas da mochila e da bancada.
 *
 * Cada receita é um desenho: uma linha de texto por linha da grade, uma letra por item.
 */
import {
  AMBER,
  BARREL,
  BASALT,
  BITUMEN,
  BRICK,
  CLAY,
  CRYSTAL,
  GLASS,
  LANTERN,
  LEAF,
  LOG,
  PLANK,
  SAND,
  SPRING,
  WORKBENCH,
} from './blocks.js';
import { ROD } from './items.js';
import { AXE, PICKAXE, SHOVEL, SWORD } from './tool-types.js';
import { toolId } from './tools.js';

const LETTERS = {
  T: LOG,
  P: PLANK,
  V: ROD,
  A: SAND,
  G: CLAY,
  U: BASALT,
  B: BITUMEN,
  C: CRYSTAL,
  F: LEAF,
  M: AMBER,
};

/** Transforma um desenho em uma receita pronta para comparar com a grade. */
const recipe = (output, quantity, ...rows) => ({
  output,
  quantity,
  width: rows[0].length,
  height: rows.length,
  cells: rows
    .join('')
    .split('')
    .map((letter) => LETTERS[letter] || 0),
});

/** Desenho de cada ferramenta; o X é o material. */
const TOOL_SHAPES = [
  [PICKAXE, ['XX ', 'XV ', '  V']],
  [AXE, ['XXX', ' VX', 'V  ']],
  [SHOVEL, ['  X', ' V ', 'V  ']],
  [SWORD, ['  X', ' X ', 'V  ']],
];
const TOOL_MATERIALS = ['P', 'U', 'M'];

/** Receitas na ordem em que aparecem no livro. */
export const RECIPES = [
  recipe(PLANK, 4, 'T'),
  recipe(ROD, 4, 'P ', ' P'),
  recipe(WORKBENCH, 1, 'TT', 'PP'),
  recipe(BRICK, 4, 'GG', 'GG'),
  recipe(LANTERN, 6, 'VBV'),
  recipe(GLASS, 8, 'AAA', 'ACA', 'AAA'),
  recipe(SPRING, 2, 'FFF', 'F F', 'PPP'),
  recipe(BARREL, 2, 'PBP', 'PCP', 'PBP'),
  ...TOOL_MATERIALS.flatMap((material, index) =>
    TOOL_SHAPES.map(([type, rows]) =>
      recipe(toolId(type, index + 1), 1, ...rows.map((row) => row.replaceAll('X', material))),
    ),
  ),
];
