import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AIR, BASALT } from '../../../src/content/blocks.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createSimulation, seedOf } from '../../support/simulation.js';

/** Confere, número por número, que os dois campos estão iguais. */
function assertSameField(field, original) {
  const same = (name, list) =>
    assert.ok(Buffer.from(original.read(name).buffer).equals(Buffer.from(list.buffer)), name);
  same('D', field.displacement);
  same('V', field.velocity);
  assert.deepEqual(field.origin, plain(original.read('base')));
}

describe('campo de gelatina', () => {
  it('empurrar, balançar e andar dá exatamente o mesmo que no original', () => {
    const original = loadOriginal();
    const { world, field } = createSimulation(seedOf(original));
    const [follow, push, step, setBlock] = ['moveField', 'poke', 'stepField', 'setB'].map(
      original.read,
    );
    const random = createRandom(8);
    let [x, y, z] = [10, 25, -4];
    for (let i = 0; i < 40; i++) {
      x += random() * 2 - 0.4;
      z += random() * 2 - 1;
      y += random() - 0.5;
      follow(x, y, z);
      field.follow(x, y, z);
      const force = [random() * 6 - 3, random() * 6 - 3, random() * 6 - 3];
      const [radius, burst] = [1 + random() * 4, random() * 10 - 5];
      push(x, y - 2, z, ...force, burst, radius);
      field.push([x, y - 2, z], force, radius, burst);
      const block = [Math.floor(x), Math.floor(y - 3), Math.floor(z), i % 2 ? BASALT : AIR];
      setBlock(...block);
      world.setBlock(...block);
      step(0.016);
      field.step(0.016);
    }
    assertSameField(field, original);
    for (let i = 0; i < 50; i++) {
      const point = [x + random() * 8 - 4, y + random() * 8 - 4, z + random() * 8 - 4];
      assert.deepEqual(field.offsetAt(...point), plain(original.read('sampleDisp')(...point)));
    }
  });

  it('para sozinho depois de um tempo sem empurrões', () => {
    const { field } = createSimulation(1);
    field.follow(0, 25, 0);
    field.push([0, 20, 0], [0, -5, 0], 3);
    assert.equal(field.isAwake, true);
    for (let i = 0; i < 400; i++) field.step(0.016);
    assert.equal(field.isAwake, false);
    assert.ok(field.displacement.every((value) => Math.abs(value) < 0.01));
  });

  it('nada passa do limite, por mais forte que seja o empurrão', () => {
    const { field } = createSimulation(1);
    field.follow(0, 25, 0);
    field.push([0, 20, 0], [900, -900, 900], 5, 500);
    for (let i = 0; i < 20; i++) {
      field.step(0.016);
      assert.ok(field.displacement.every((value) => Math.abs(value) <= Math.fround(0.62)));
    }
  });

  it('bloco recém-colocado nasce apertado e com vontade de crescer', () => {
    const { world, field } = createSimulation(1);
    field.follow(0, 40, 0);
    world.setBlock(0, 50, 0, BASALT);
    field.squeezeBlock(0, 50, 0);
    const near = [0, 0, 0];
    field.addNodeOffset(0, 50, 0, near);
    const far = [0, 0, 0];
    field.addNodeOffset(1, 51, 1, far);
    assert.ok(near.every((value) => value > 0.2) && far.every((value) => value < -0.2));
    assert.ok(field.risingSpeedAt(1, 51, 1) > 0 && field.risingSpeedAt(0, 50, 0) < 0);
  });

  it('fora do campo não há balanço de mola, só o leve', () => {
    const { field } = createSimulation(1);
    field.follow(0, 25, 0);
    assert.equal(field.risingSpeedAt(500, 25, 0), 0);
    const offset = [0, 0, 0];
    field.addNodeOffset(500, 25, 0, offset);
    assert.ok(offset.every((value) => Math.abs(value) <= 0.032));
  });
});
