import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadOriginal, plain } from '../../support/original-game.js';
import { useSeed } from '../../support/random.js';
import { createSimulation, seedOf } from '../../support/simulation.js';

describe('respingos', () => {
  it('nascem com os mesmos sorteios do original', () => {
    const original = loadOriginal();
    const { particles } = createSimulation(seedOf(original));
    original.reseed(2);
    const restore = useSeed(2);
    original.read('splat')(1, 30, 2, [1, 0, 0], 12, 6);
    particles.burst(1, 30, 2, [1, 0, 0], 12, 6);
    restore();
    const before = plain(original.read('drops')).map((d) => [d.X, d.V, d.s, d.col, d.life]);
    const now = particles.droplets.map((d) => [d.position, d.velocity, d.size, d.color, d.life]);
    assert.deepEqual(now, before);
  });

  it('nunca há gotas demais, e todas somem com o tempo', () => {
    const { particles } = createSimulation(1);
    particles.burst(0, 60, 0, [1, 1, 1], 500);
    assert.equal(particles.droplets.length, 91);
    for (let i = 0; i < 110; i++) particles.step(0.016);
    assert.equal(particles.droplets.length, 0);
  });
});
