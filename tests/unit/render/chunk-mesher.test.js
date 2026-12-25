import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AIR, BASALT, LANTERN, LEAF, WATER } from '../../../src/content/blocks.js';
import { BYTES_PER_FACE, ChunkMesher } from '../../../src/render/chunk-mesher.js';
import { blockIndex } from '../../../src/world/coords.js';
import { loadOriginal } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createSimulation, seedOf } from '../../support/simulation.js';

describe('malha dos pedaços do mundo', () => {
  it('faces e luz são iguais às do original, com blocos ao acaso', () => {
    const original = loadOriginal();
    const { world } = createSimulation(seedOf(original));
    const mesher = new ChunkMesher(world);
    const setBefore = original.read('setB');
    const random = createRandom(11);
    for (let i = 0; i < 600; i++) {
      const place = [random() * 40 - 12, 5 + random() * 40, random() * 40 - 12].map(Math.floor);
      const id = [AIR, LANTERN, WATER, LEAF, BASALT][i % 5];
      setBefore(...place, id);
      world.setBlock(...place, id);
    }
    for (const [cx, cz] of [
      [0, 0],
      [1, -1],
      [-1, 0],
      [9, 9],
    ]) {
      original.read(`meshChunk(chunkAt(${cx}, ${cz}))`);
      const { opaque, clear } = mesher.build(world.chunkAt(cx, cz));
      const before = original.read(`chunkAt(${cx}, ${cz})`);
      const sameBytes = (name, list, mesh) => {
        assert.equal(list.count, mesh?.n ?? 0, name);
        const expected = Buffer.from(original.read(name).buffer, 0, list.count * BYTES_PER_FACE);
        assert.ok(expected.equals(Buffer.from(list.filled)), name);
      };
      sameBytes('bufO', opaque, before.o);
      sameBytes('bufT', clear, before.t);
      assert.ok(Buffer.from(before.light).equals(Buffer.from(world.chunkAt(cx, cz).light)));
    }
  });

  it('bloco sozinho no céu tem seis faces', () => {
    const { world } = createSimulation(1);
    const mesher = new ChunkMesher(world);
    const chunk = world.chunkAt(0, 0);
    const before = mesher.build(chunk).opaque.count;
    world.setBlock(5, 60, 5, BASALT);
    assert.equal(mesher.build(chunk).opaque.count, before + 6);
    world.setBlock(6, 60, 5, BASALT);
    assert.equal(mesher.build(chunk).opaque.count, before + 10);
  });

  it('a lanterna ilumina em volta, cada vez mais fraco', () => {
    const { world } = createSimulation(1);
    const chunk = world.chunkAt(0, 0);
    world.setBlock(8, 60, 8, LANTERN);
    new ChunkMesher(world).build(chunk);
    const glow = [9, 10, 11].map((x) => chunk.light[blockIndex(x, 60, 8)] & 15);
    assert.deepEqual(
      glow,
      glow.map((_, i) => glow[0] - i),
    );
    assert.ok(glow[2] > 0);
  });
});
