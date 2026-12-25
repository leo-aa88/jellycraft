import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { BASALT } from '../../../src/content/blocks.js';
import { Events } from '../../../src/core/events.js';
import { ChunkLoader, circleAround } from '../../../src/render/chunk-loader.js';
import { World } from '../../../src/world/world.js';

let world;
let built;
let discarded;
let loader;
beforeEach(() => {
  world = new World(1, new Events());
  built = [];
  discarded = [];
  loader = new ChunkLoader(
    world,
    { viewDistance: 2 },
    {
      rebuild(chunk) {
        built.push(`${chunk.cx},${chunk.cz}`);
        chunk.light = new Uint8Array(1);
        chunk.needsMesh = chunk.meshNow = false;
      },
      discard: (chunk) => discarded.push(`${chunk.cx},${chunk.cz}`),
    },
  );
});

describe('carregar o mundo em volta do jogador', () => {
  it('começa pelo pedaço onde ele está e cobre um círculo', () => {
    loader.update({ x: -20, z: 40 }, Infinity);
    assert.equal(built[0], '-2,2');
    assert.equal(built.length, circleAround(2).length);
    loader.update({ x: -20, z: 40 }, Infinity);
    assert.equal(built.length, circleAround(2).length);
  });

  it('para quando o tempo acaba, mas mostra na hora o que o jogador mudou', () => {
    loader.update({ x: 0, z: 0 }, Infinity);
    built = [];
    world.setBlock(5, 40, 5, BASALT);
    loader.update({ x: 0, z: 0 }, 0);
    assert.deepEqual(built, ['0,0']);
    loader.update({ x: 64, z: 0 }, 0);
    assert.deepEqual(built, ['0,0']);
  });

  it('esquece os pedaços que ficaram longe', () => {
    loader.update({ x: 0, z: 0 }, Infinity);
    const before = world.chunks.size;
    loader.update({ x: 1600, z: 0 }, Infinity);
    assert.equal(discarded.length, before);
    assert.equal(world.findChunk(0, 0), undefined);
  });
});
