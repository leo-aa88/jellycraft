/** Monta as partes do jogo que funcionam sem página, para os testes no Node. */
import { Events } from '../../src/core/events.js';
import { createGame } from '../../src/game/create-game.js';
import { CraftingGrid } from '../../src/inventory/crafting-grid.js';
import { Inventory } from '../../src/inventory/inventory.js';
import { Options } from '../../src/save/options.js';

/** Semente que o jogo original sorteia quando `loadOriginal` usa a semente padrão. */
export const seedOf = (original) => original.read('seed');

/** Guarda os avisos de um tipo, na ordem em que aconteceram. */
export function recordEvents(events, ...names) {
  const list = [];
  for (const name of names) events.on(name, (detail) => list.push([name, detail]));
  return list;
}

/** O jogo inteiro sem página, com o mundo de uma semente. */
export const createSimulation = (seed) => createGame({ seed, options: new Options() });

/** Monta uma plataforma lisa bem alta, sem nada em cima. */
export function buildPlatform({ world, fallingBlocks }, id, y = 50, radius = 7) {
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      for (let height = y; height < y + 8; height++) {
        if (world.getBlock(x, height, z)) world.setBlock(x, height, z, 0);
      }
      world.setBlock(x, y - 1, z, id);
    }
  }
  fallingBlocks.clear();
}

/** Inventário e grade de montagem de quem está começando. */
export function createBag() {
  const events = new Events();
  const options = new Options();
  const inventory = new Inventory(options, events);
  const craftingGrid = new CraftingGrid(inventory, options, events);
  return { events, options, inventory, craftingGrid };
}
