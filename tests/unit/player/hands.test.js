import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { AIR, BARREL, BASALT, CLAY, LOG, WORKBENCH } from '../../../src/content/blocks.js';
import { PICKAXE } from '../../../src/content/tool-types.js';
import { toolId } from '../../../src/content/tools.js';
import { LooseBlock } from '../../../src/entities/entity.js';
import { Foe } from '../../../src/entities/foe.js';
import { SPECIES } from '../../../src/entities/foes/index.js';
import { buildPlatform, createSimulation, recordEvents } from '../../support/simulation.js';

const DOWN = -Math.PI / 2;
let game;
beforeEach(() => {
  game = createSimulation(1);
  buildPlatform(game, CLAY);
  Object.assign(game.player, { x: 0.5, y: 50, z: 0.5, pitch: DOWN + 0.3 });
});

/** Usa as mãos por alguns segundos; devolve quanto tempo passou até `done`. */
function useHands(seconds, done = () => false) {
  for (let time = 0; time < seconds; time += 0.016) {
    if (done()) return time;
    game.hands.step(0.016);
  }
  return Infinity;
}

describe('quebrar e colocar', () => {
  it('segurar o botão quebra o bloco da mira e solta o item', () => {
    game.aim.update();
    const { block } = game.aim.block;
    game.input.leftButton = true;
    useHands(5, () => game.world.getBlock(...block) === AIR);
    assert.equal(game.world.getBlock(...block), AIR);
    assert.equal(game.entities.bodies[0].id, CLAY);
  });

  it('pedra na mão demora mais e não solta o item; com picareta solta', () => {
    const [withHands, withPickaxe] = [null, toolId(PICKAXE, 1)].map((tool) => {
      game = createSimulation(1);
      buildPlatform(game, BASALT);
      Object.assign(game.player, { x: 0.5, y: 50, z: 0.5, pitch: DOWN });
      if (tool) game.inventory.give(tool);
      const messages = recordEvents(game.events, 'message');
      game.input.leftButton = true;
      const time = useHands(60, () => game.world.getBlock(0, 49, 0) === AIR);
      return { time, drops: game.entities.bodies.length, messages: messages.length };
    });
    assert.ok(withHands.time > withPickaxe.time * 3);
    assert.deepEqual([withHands.drops, withHands.messages], [0, 1]);
    assert.deepEqual([withPickaxe.drops, withPickaxe.messages], [1, 0]);
  });

  it('coloca o bloco da mão ao lado do bloco na mira, gastando um', () => {
    game.player.pitch = -0.7;
    game.inventory.give(LOG, 2);
    game.aim.update();
    const { block, normal } = game.aim.block;
    game.hands.use();
    const place = block.map((value, axis) => value + normal[axis]);
    assert.equal(game.world.getBlock(...place), LOG);
    assert.equal(game.inventory.counts[LOG], 1);
  });

  it('não coloca bloco dentro do próprio jogador', () => {
    game.inventory.give(LOG);
    game.player.pitch = DOWN;
    game.aim.update();
    game.hands.use();
    assert.equal(game.world.getBlock(0, 50, 0), AIR);
    assert.equal(game.inventory.counts[LOG], 1);
  });

  it('usar a bancada abre a montagem; agachado, coloca o bloco', () => {
    game.player.pitch = -0.7;
    const opened = recordEvents(game.events, 'workbench:opened');
    game.aim.update();
    game.world.setBlock(...game.aim.block.block, WORKBENCH);
    game.inventory.give(LOG);
    game.aim.update();
    game.hands.use();
    assert.equal(opened.length, 1);
    game.input.keys.KeyC = true;
    game.hands.use();
    assert.equal(opened.length, 1);
    assert.equal(game.inventory.counts[LOG], 0);
  });

  it('usar um barril do mundo solta ele aceso', () => {
    game.aim.update();
    const { block } = game.aim.block;
    game.world.setBlock(...block, BARREL);
    game.aim.update();
    game.hands.use();
    assert.equal(game.world.getBlock(...block), AIR);
    assert.ok(game.entities.bodies[0].fuse > 0);
  });
});

describe('agarrar, jogar e bater', () => {
  beforeEach(() => {
    game.player.pitch = 0;
  });

  it('agarra o bloco solto na mira e larga ao soltar o botão', () => {
    const block = new LooseBlock(0.5, 51.6, -1.5, 0.8, CLAY);
    game.entities.add(block);
    game.input.rightButton = true;
    game.aim.update();
    assert.equal(game.aim.body, block);
    game.hands.use();
    game.hands.step(0.016);
    assert.equal(block.isHeld, true);
    game.input.rightButton = false;
    game.hands.step(0.016);
    assert.equal(block.isHeld, false);
  });

  it('o colosso é pesado demais', () => {
    game.entities.add(new Foe(SPECIES.golem, 0.5, 51.6, -2.5));
    game.aim.update();
    game.hands.use();
    assert.equal(game.hands.held, null);
  });

  it('jogar gasta o bloco e ele sai para a frente', () => {
    game.inventory.give(CLAY);
    game.hands.throwBlock();
    const [block] = game.entities.bodies;
    assert.equal(game.inventory.counts[CLAY], 0);
    assert.ok(block.velocities[2] < -8);
    game.hands.throwBlock();
    assert.equal(game.entities.bodies.length, 1);
  });

  it('bater tira vida do inimigo, com um tempo entre os golpes', () => {
    const foe = new Foe(SPECIES.spike, 0.5, 51.5, -1.5);
    game.entities.add(foe);
    game.input.leftButton = true;
    game.hands.step(0.016);
    game.hands.step(0.016);
    assert.equal(foe.health, SPECIES.spike.health - 1);
  });
});
