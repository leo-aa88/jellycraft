/** Monta as partes do jogo que funcionam sem página, para os testes no Node. */
import { Events } from '../../src/core/events.js';
import { GameClock } from '../../src/core/game-clock.js';
import { CraftingGrid } from '../../src/inventory/crafting-grid.js';
import { Inventory } from '../../src/inventory/inventory.js';
import { JellyField } from '../../src/physics/jelly-field.js';
import { Particles } from '../../src/physics/particles.js';
import { PointCollision } from '../../src/physics/point-collision.js';
import { SoftBodyPhysics } from '../../src/physics/soft-body-physics.js';
import { Options } from '../../src/save/options.js';
import { FallingBlocks } from '../../src/world/falling-blocks.js';
import { WaterFlow } from '../../src/world/water-flow.js';
import { World } from '../../src/world/world.js';

/** Semente que o jogo original sorteia quando `loadOriginal` usa a semente padrão. */
export const seedOf = (original) => original.read('seed');

/** Guarda os avisos de um tipo, na ordem em que aconteceram. */
export function recordEvents(events, ...names) {
  const list = [];
  for (const name of names) events.on(name, (detail) => list.push([name, detail]));
  return list;
}

/** Mundo, água, blocos que caem, gelatina e corpos moles ligados entre si, como no jogo. */
export function createSimulation(seed) {
  const events = new Events();
  const clock = new GameClock();
  const options = new Options();
  const world = new World(seed, events);
  const field = new JellyField(world, options, clock);
  const collision = new PointCollision(world, field);
  const particles = new Particles(collision);
  const softBodies = new SoftBodyPhysics({ world, field, collision, options, events });
  const waterFlow = new WaterFlow(world);
  const fallingBlocks = new FallingBlocks(world, options, events);
  events.on('trunk:lost', (trunk) => fallingBlocks.trunkLost(trunk));
  events.on('block:changed', ({ x, y, z }) => field.refreshBlock(x, y, z));
  events.on('block:changed', (change) => waterFlow.blockChanged(change));
  events.on('block:changed', (change) => fallingBlocks.blockChanged(change));
  return {
    ...{ events, clock, options, world, field, collision },
    ...{ particles, softBodies, waterFlow, fallingBlocks },
  };
}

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
