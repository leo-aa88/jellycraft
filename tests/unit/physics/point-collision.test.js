import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BASALT } from '../../../src/content/blocks.js';
import { HIT_VERTICAL } from '../../../src/physics/point-collision.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createSimulation, seedOf } from '../../support/simulation.js';

describe('batidas de pontos nos blocos', () => {
  it('pontos ao acaso andam, batem e quicam como no original', () => {
    const original = loadOriginal();
    const { field, collision } = createSimulation(seedOf(original));
    const move = original.read('movePt');
    original.read('moveField(0, 25, 0)');
    field.follow(0, 25, 0);
    const random = createRandom(21);
    let hits = 0;
    for (let i = 0; i < 300; i++) {
      const start = [random() * 30 - 15, 12 + random() * 20, random() * 30 - 15];
      const speed = [random() * 40 - 20, random() * 40 - 30, random() * 40 - 20];
      const [before, now] = [
        [start.slice(), speed.slice()],
        [start.slice(), speed.slice()],
      ];
      original.read('impacts = 0');
      collision.startStep();
      for (let step = 0; step < 30; step++) {
        const expected = move(...before, 0, 0.016, 0.1, 0.4, 5);
        assert.equal(collision.movePoint(...now, 0, 0.016, 0.1, 0.4, 5), expected);
        if (expected) hits++;
      }
      assert.deepEqual(now, plain(before));
    }
    assert.ok(hits > 100);
    assert.ok(Buffer.from(original.read('V').buffer).equals(Buffer.from(field.velocity.buffer)));
  });

  it('um ponto que cai para em cima do chão', () => {
    const { world, collision } = createSimulation(1);
    world.setBlock(0, 60, 0, BASALT);
    const position = [0.5, 62, 0.5];
    const velocity = [0, -10, 0];
    let hits = 0;
    for (let i = 0; i < 30; i++)
      hits |= collision.movePoint(position, velocity, 0, 0.02, 0.1, 0, 5);
    assert.equal(hits & HIT_VERTICAL, HIT_VERTICAL);
    assert.ok(position[1] >= 61.1 && position[1] < 61.4);
  });

  it('um ponto preso dentro de um bloco sobe até sair', () => {
    const { world, collision } = createSimulation(1);
    world.setBlock(0, 60, 0, BASALT);
    const position = [0.5, 60.5, 0.5];
    for (let i = 0; i < 20; i++) collision.movePoint(position, [0, 0, 0], 0, 0.02, 0.1, 0, 5);
    assert.ok(position[1] >= 61);
  });
});
