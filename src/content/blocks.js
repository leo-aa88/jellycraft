/**
 * Todos os blocos do jogo e o que cada um tem de especial.
 *
 * Os números não podem mudar: são eles que ficam guardados nos mundos salvos.
 * Para criar um bloco, acrescente um número em `BLOCK_ID` e uma linha em `BLOCKS`.
 */
import { AXE, PICKAXE, SHOVEL } from './tool-types.js';

export const AIR = 0;
export const MOSS = 1;
export const CLAY = 2;
export const BASALT = 3;
export const SAND = 4;
export const LOG = 5;
export const LEAF = 6;
export const GLASS = 7;
export const SPRING = 8;
export const BARREL = 9;
export const LANTERN = 10;
export const WATER = 11;
export const BEDROCK = 12;
export const CRYSTAL = 13;
export const BITUMEN = 14;
export const AMBER = 15;
export const FROST = 16;
export const PLANK = 17;
export const BRICK = 18;
export const WORKBENCH = 19;

/** Nome e número de cada bloco, para o shader usar os mesmos. */
export const BLOCK_ID = {
  MOSS,
  CLAY,
  BASALT,
  SAND,
  LOG,
  LEAF,
  GLASS,
  SPRING,
  BARREL,
  LANTERN,
  WATER,
  BEDROCK,
  CRYSTAL,
  BITUMEN,
  AMBER,
  FROST,
  PLANK,
  BRICK,
  WORKBENCH,
};

/**
 * O que cada bloco tem:
 * - `hardness`: segundos para quebrar com a mão;
 * - `tool`: ferramenta que quebra mais rápido;
 * - `tier`: nível mínimo da picareta para o bloco poder ser coletado;
 * - `ground`: faz parte do terreno, então só cai se perder o apoio de baixo;
 * - `light`: força da luz que espalha em volta;
 * - `solid` e `opaque`: se segura quem pisa e se esconde o que está atrás (o normal é sim).
 */
export const BLOCKS = {
  [MOSS]: { name: 'Musgo Ferrugem', color: '#c4762f', hardness: 0.4, tool: SHOVEL, ground: true },
  [CLAY]: { name: 'Argila Azul', color: '#4d5a74', hardness: 0.4, tool: SHOVEL, ground: true },
  [BASALT]: {
    name: 'Basalto Mole',
    color: '#6d8580',
    hardness: 0.75,
    tool: PICKAXE,
    tier: 1,
    ground: true,
  },
  [SAND]: { name: 'Areia Clara', color: '#d3bd98', hardness: 0.36, tool: SHOVEL, ground: true },
  [LOG]: { name: 'Tronco Prateado', color: '#b3a596', hardness: 0.75, tool: AXE },
  [LEAF]: { name: 'Folha Rubra', color: '#b5382a', hardness: 0.18 },
  [GLASS]: { name: 'Vidro Mole', color: '#cfe6e2', hardness: 0.25, opaque: false },
  [SPRING]: { name: 'Mola de Seiva', color: '#8fae3c', hardness: 0.4, tool: AXE },
  [BARREL]: { name: 'Barril de Pressão', color: '#8c3f22', hardness: 0.4, tool: AXE },
  [LANTERN]: { name: 'Lanterna de Vaga-lumes', color: '#ffd27a', hardness: 0.3, light: 9 },
  [WATER]: { name: 'Água', color: '#1f7f92', hardness: 9, solid: false, opaque: false },
  [BEDROCK]: { name: 'Rocha Funda', color: '#23292e', hardness: 1e9, ground: true },
  [CRYSTAL]: {
    name: 'Cristal Azul',
    color: '#7fd0e8',
    hardness: 0.95,
    light: 5,
    tool: PICKAXE,
    tier: 2,
    ground: true,
  },
  [BITUMEN]: {
    name: 'Betume',
    color: '#15161a',
    hardness: 0.85,
    tool: PICKAXE,
    tier: 1,
    ground: true,
  },
  [AMBER]: {
    name: 'Âmbar',
    color: '#f0a020',
    hardness: 1,
    tool: PICKAXE,
    tier: 2,
    ground: true,
  },
  [FROST]: { name: 'Geada', color: '#cbd8dc', hardness: 0.34, tool: SHOVEL, ground: true },
  [PLANK]: { name: 'Tábua Prateada', color: '#a98b6c', hardness: 0.55, tool: AXE },
  [BRICK]: { name: 'Tijolo de Argila', color: '#6f7fa0', hardness: 0.8, tool: PICKAXE, tier: 1 },
  [WORKBENCH]: { name: 'Bancada', color: '#7d5f48', hardness: 0.6, tool: AXE },
};

/** Monta uma tabela rápida de consulta, com uma posição para cada número de bloco. */
const lookup = (read) => {
  const table = new Uint8Array(32);
  for (const [id, block] of Object.entries(BLOCKS)) table[id] = read(block);
  return table;
};

/** 1 para blocos que seguram quem pisa. */
export const SOLID = lookup((block) => (block.solid === false ? 0 : 1));
/** 1 para blocos que escondem o que está atrás. */
export const OPAQUE = lookup((block) => (block.opaque === false ? 0 : 1));
/** 1 para blocos do terreno natural. */
export const GROUND = lookup((block) => (block.ground ? 1 : 0));
/** Força da luz que cada bloco espalha. */
export const LIGHT = lookup((block) => block.light ?? 0);

/** Minérios aparecem como manchas dentro do basalto. */
export const isOre = (id) => id >= CRYSTAL && id <= AMBER;

/** Blocos com uma cobertura por cima e argila embaixo. */
export const isGrassy = (id) => id === MOSS || id === FROST;
