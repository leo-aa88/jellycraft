import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AIR, BEDROCK, LOG, MOSS, WATER } from '../../../src/content/blocks.js';
import { blockIndex, WORLD_HEIGHT } from '../../../src/world/coords.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createSimulation, recordEvents, seedOf } from '../../support/simulation.js';

/** Acha uma árvore perto da origem. */
function findTree(world) {
  for (let x = 0; x < 200; x++) {
    for (let z = 0; z < 200; z++) {
      const tree = world.terrain.treeAt(x, z);
      if (tree) return { x, z, tree };
    }
  }
  throw new Error('nenhuma árvore por perto');
}

describe('nascimento do mundo', () => {
  for (const seed of [1, 12345, 987654321]) {
    it(`semente ${seed}: os pedaços são iguais aos do original`, () => {
      const original = loadOriginal();
      original.read(`seed = ${seed}; chunks.clear(); lastK = -1; edits.clear()`);
      const { world } = createSimulation(seed);
      for (const [cx, cz] of [
        [0, 0],
        [-1, 0],
        [3, -7],
        [40, 25],
        [-300, 512],
      ]) {
        const before = Buffer.from(original.read(`chunkAt(${cx}, ${cz}).b`));
        assert.ok(before.equals(Buffer.from(world.chunkAt(cx, cz).blocks)), `${cx},${cz}`);
      }
    });
  }

  it('alturas, regiões e árvores são as do original', () => {
    const original = loadOriginal();
    const { world } = createSimulation(seedOf(original));
    const [height, biome, tree] = ['terrainH', 'biome', 'treeAt'].map(original.read);
    for (let x = -60; x < 60; x += 1) {
      for (let z = -60; z < 60; z += 3) {
        assert.equal(world.terrain.heightAt(x, z), height(x, z));
        assert.equal(world.terrain.biomeAt(x, z), biome(x, z));
        assert.deepEqual(world.terrain.treeAt(x, z), plain(tree(x, z)));
      }
    }
  });
});

describe('blocos do mundo', () => {
  it('embaixo do mundo é rocha-mãe e em cima é ar', () => {
    const { world } = createSimulation(5);
    assert.equal(world.getBlock(0, -1, 0), BEDROCK);
    assert.equal(world.getBlock(0, WORLD_HEIGHT, 0), AIR);
    world.setBlock(0, -1, 0, MOSS);
    world.setBlock(0, WORLD_HEIGHT, 0, MOSS);
    assert.equal(world.edits.size, 0);
  });

  it('mudanças ao acaso ficam anotadas como no original', () => {
    const original = loadOriginal();
    const { world } = createSimulation(seedOf(original));
    const setBefore = original.read('setB');
    const random = createRandom(3);
    for (let i = 0; i < 400; i++) {
      const [x, z] = [Math.floor(random() * 60 - 30), Math.floor(random() * 60 - 30)];
      const [y, id] = [Math.floor(random() * 64), Math.floor(random() * 20)];
      setBefore(x, y, z, id);
      world.setBlock(x, y, z, id);
      assert.equal(world.getBlock(x, y, z), id);
    }
    const before = original.read(
      'Object.fromEntries([...edits].map(([k, m]) => [k, [...m].flat()]))',
    );
    assert.deepEqual(world.exportEdits(), plain(before));
    for (let x = -30; x < 30; x++) {
      assert.equal(world.topBlockHeight(x, 4), original.read(`topY(${x}, 4)`));
    }
  });

  it('avisa quem depende do bloco, com a anotação já feita', () => {
    const { world, events } = createSimulation(5);
    let noted;
    events.on('block:changed', ({ x, y, z }) => (noted = !world.isUntouched(x, y, z)));
    const list = recordEvents(events, 'progress:changed', 'block:changed');
    world.setBlock(1, 40, 2, MOSS);
    assert.deepEqual(list, [
      ['progress:changed', undefined],
      ['block:changed', { x: 1, y: 40, z: 2, id: MOSS }],
    ]);
    assert.equal(noted, true);
  });

  it('tirar um pedaço de tronco avisa antes de o bloco sumir', () => {
    const { world, events } = createSimulation(5);
    const { x, z, tree } = findTree(world);
    let blockThen;
    events.on('trunk:lost', () => (blockThen = world.getBlock(x, tree.h + 1, z)));
    const list = recordEvents(events, 'trunk:lost');
    world.setBlock(x, tree.h + 1, z, AIR);
    assert.deepEqual(list, [['trunk:lost', { x, z, delay: 0.35 }]]);
    assert.equal(blockThen, LOG);
  });

  it('pedaço esquecido volta igual, com as mudanças, e lembra do tronco que faltava', () => {
    const { world, events } = createSimulation(5);
    const { x, z, tree } = findTree(world);
    for (let y = tree.h + 1; y <= tree.h + tree.th; y++) world.setBlock(x, y, z, AIR);
    const chunk = world.chunkAt(x >> 4, z >> 4);
    const list = recordEvents(events, 'trunk:lost');
    world.unloadChunk(chunk);
    const again = world.chunkAt(x >> 4, z >> 4);
    assert.notEqual(again, chunk);
    assert.deepEqual(again.blocks, chunk.blocks);
    assert.deepEqual(list, [['trunk:lost', { x, z, delay: 1 }]]);
  });

  it('salvar e carregar mantém as mudanças', () => {
    const first = createSimulation(77).world;
    first.setBlock(-5, 30, 100, MOSS);
    first.setBlock(-5, 31, 100, WATER);
    const second = createSimulation(77).world;
    second.importEdits(JSON.parse(JSON.stringify(first.exportEdits())));
    assert.equal(second.getBlock(-5, 30, 100), MOSS);
    assert.equal(second.isWaterAt(-4.5, 31.9, 100.2), true);
  });

  it('começar outro mundo apaga tudo e usa a semente nova', () => {
    const { world } = createSimulation(1);
    world.setBlock(0, 60, 0, MOSS);
    world.startOver(2);
    assert.equal(world.edits.size, 0);
    assert.deepEqual(world.chunkAt(0, 0).blocks, createSimulation(2).world.chunkAt(0, 0).blocks);
  });
});

describe('luz', () => {
  it('sem cálculo ainda, vale a luz do céu aberto', () => {
    const { world } = createSimulation(1);
    assert.deepEqual(world.lightAt(0, 30, 0), [1, 0]);
    world.chunkAt(0, 0);
    assert.deepEqual(world.lightAt(0, 30, 0), [1, 0]);
  });

  it('separa a luz do céu da luz dos blocos', () => {
    const { world } = createSimulation(1);
    const chunk = world.chunkAt(0, 0);
    chunk.light = new Uint8Array(16 * 16 * WORLD_HEIGHT);
    chunk.light[blockIndex(3, 20, 4)] = 4 * 16 + 9;
    assert.deepEqual(world.lightAt(3.7, 20.2, 4.9), [0.5, 1]);
  });
});
