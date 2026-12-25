/** Monta as partes do jogo que funcionam sem página, para os testes no Node. */
import { Events } from '../../src/core/events.js';
import { GameClock } from '../../src/core/game-clock.js';
import { CraftingGrid } from '../../src/inventory/crafting-grid.js';
import { Inventory } from '../../src/inventory/inventory.js';
import { JellyField } from '../../src/physics/jelly-field.js';
import { PointCollision } from '../../src/physics/point-collision.js';
import { Options } from '../../src/save/options.js';
import { World } from '../../src/world/world.js';

/** Semente que o jogo original sorteia quando `loadOriginal` usa a semente padrão. */
export const seedOf = (original) => original.read('seed');

/** Guarda os avisos de um tipo, na ordem em que aconteceram. */
export function recordEvents(events, ...names) {
  const list = [];
  for (const name of names) events.on(name, (detail) => list.push([name, detail]));
  return list;
}

/** Mundo, gelatina e batidas ligados entre si, como no jogo. */
export function createSimulation(seed) {
  const events = new Events();
  const clock = new GameClock();
  const options = new Options();
  const world = new World(seed, events);
  const field = new JellyField(world, options, clock);
  events.on('block:changed', ({ x, y, z }) => field.refreshBlock(x, y, z));
  const collision = new PointCollision(world, field);
  return { events, clock, options, world, field, collision };
}

/** Inventário e grade de montagem de quem está começando. */
export function createBag() {
  const events = new Events();
  const options = new Options();
  const inventory = new Inventory(options, events);
  const craftingGrid = new CraftingGrid(inventory, options, events);
  return { events, options, inventory, craftingGrid };
}
