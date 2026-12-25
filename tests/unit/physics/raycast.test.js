import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BASALT } from '../../../src/content/blocks.js';
import { castRay } from '../../../src/physics/raycast.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createSimulation, seedOf } from '../../support/simulation.js';

describe('achar o bloco na frente', () => {
  it('linhas ao acaso acham o mesmo bloco, lado e distância do original', () => {
    const original = loadOriginal();
    const { world } = createSimulation(seedOf(original));
    const ray = original.read('ray');
    const random = createRandom(6);
    let found = 0;
    for (let i = 0; i < 3000; i++) {
      const origin = [random() * 60 - 30, 10 + random() * 30, random() * 60 - 30];
      const direction = [random() * 2 - 1, random() * 2 - 1, i % 9 ? random() * 2 - 1 : 0];
      const before = plain(ray(origin, direction, 8));
      const now = castRay(world, origin, direction, 8);
      assert.deepEqual(now && { p: now.block, n: now.normal, t: now.distance, id: now.id }, before);
      if (now) found++;
    }
    assert.ok(found > 500);
  });

  it('diz qual lado do bloco foi atingido', () => {
    const { world } = createSimulation(1);
    world.setBlock(3, 60, 0, BASALT);
    const hit = castRay(world, [0.5, 60.5, 0.5], [1, 0, 0], 5);
    assert.deepEqual(hit, { block: [3, 60, 0], normal: [-1, 0, 0], distance: 2.5, id: BASALT });
    assert.equal(castRay(world, [0.5, 60.5, 0.5], [1, 0, 0], 2), null);
  });
});
