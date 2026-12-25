import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AIR, BASALT, WATER } from '../../../src/content/blocks.js';
import { SEA_LEVEL } from '../../../src/world/coords.js';
import { createSimulation } from '../../support/simulation.js';

/** Cava um tanque fechado de pedra, com água na ponta e o resto vazio. */
function createTank(y) {
  const game = createSimulation(1);
  for (let x = -1; x <= 6; x++) {
    for (let z = -1; z <= 1; z++) {
      for (let dy = -1; dy <= 1; dy++) game.world.setBlock(x, y + dy, z, BASALT);
    }
  }
  game.world.setBlock(0, y, 0, WATER);
  game.waterFlow.clear();
  return game;
}

describe('água que escorre', () => {
  it('enche o buraco aberto ao lado dela, bloco por bloco', () => {
    const { world, waterFlow } = createTank(SEA_LEVEL - 2);
    for (let x = 5; x >= 1; x--) world.setBlock(x, SEA_LEVEL - 2, 0, AIR);
    waterFlow.step(0.1);
    assert.equal(world.getBlock(1, SEA_LEVEL - 2, 0), AIR);
    for (let i = 0; i < 100; i++) waterFlow.step(0.1);
    for (let x = 1; x <= 5; x++) assert.equal(world.getBlock(x, SEA_LEVEL - 2, 0), WATER);
  });

  it('acima do nível do mar não escorre', () => {
    const { world, waterFlow } = createTank(SEA_LEVEL + 3);
    world.setBlock(1, SEA_LEVEL + 3, 0, AIR);
    for (let i = 0; i < 50; i++) waterFlow.step(0.1);
    assert.equal(world.getBlock(1, SEA_LEVEL + 3, 0), AIR);
  });
});
