/** Objetivos que guiam o jogador, na ordem em que aparecem na tela. */
import { AMBER, BASALT, LANTERN, LOG, PLANK, WORKBENCH } from './blocks.js';
import { ROD } from './items.js';
import { PICKAXE } from './tool-types.js';
import { toolId } from './tools.js';

const [WOOD_PICKAXE, BASALT_PICKAXE, AMBER_PICKAXE] = [1, 2, 3].map((tier) =>
  toolId(PICKAXE, tier),
);

/**
 * `isDone` recebe a situação da partida:
 * - `has(...ids)`: o jogador tem pelo menos um destes itens;
 * - `usingWorkbench`: a bancada está aberta;
 * - `survivedNight`: já passou uma noite inteira.
 */
export const GOALS = [
  { text: 'Quebre um tronco com as mãos', isDone: ({ has }) => has(LOG, PLANK) },
  {
    text: 'Abra a mochila (E) e transforme o tronco em tábuas',
    isDone: ({ has }) => has(PLANK, ROD, WORKBENCH),
  },
  {
    text: 'Monte uma Bancada: 2 troncos sobre 2 tábuas',
    isDone: ({ has }) => has(WORKBENCH),
  },
  {
    text: 'Coloque a Bancada no chão e clique nela com o direito',
    isDone: ({ usingWorkbench }) => usingWorkbench,
  },
  {
    text: 'Faça varetas e uma Picareta de Tábua',
    isDone: ({ has }) => has(WOOD_PICKAXE, BASALT_PICKAXE, AMBER_PICKAXE),
  },
  { text: 'Cave até achar basalto', isDone: ({ has }) => has(BASALT) },
  {
    text: 'Faça uma Picareta de Basalto',
    isDone: ({ has }) => has(BASALT_PICKAXE, AMBER_PICKAXE),
  },
  { text: 'Ache betume e faça lanternas', isDone: ({ has }) => has(LANTERN) },
  {
    text: 'Construa um abrigo e sobreviva a uma noite',
    isDone: ({ survivedNight }) => survivedNight,
  },
  { text: 'Cave bem fundo atrás de âmbar', isDone: ({ has }) => has(AMBER) },
  { text: 'Faça uma Picareta de Âmbar', isDone: ({ has }) => has(AMBER_PICKAXE) },
];
