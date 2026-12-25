import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AIR, BASALT, CLAY, LEAF, LOG, SAND } from '../../../src/content/blocks.js';
import { GRAVITY_OFF, GRAVITY_SPANS } from '../../../src/world/falling-blocks.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createSimulation, recordEvents, seedOf } from '../../support/simulation.js';

const TOP = 58; // bem acima de qualquer morro ou árvore

/** Simulação só com ar em volta da origem, a partir de certa altura. */
function createEmptySky() {
  const game = createSimulation(1);
  game.world.setBlock(0, 40, 0, BASALT);
  game.fallingBlocks.clear();
  return game;
}

/** Avança o jogo por alguns segundos. */
function run({ fallingBlocks }, seconds) {
  for (let time = 0; time < seconds; time += 0.016) fallingBlocks.step(0.016);
}

describe('blocos que caem', () => {
  it('bloco sem apoio cai e vira bloco do mundo onde parou', () => {
    const game = createEmptySky();
    game.world.setBlock(0, TOP, 0, SAND);
    run(game, 3);
    assert.equal(game.world.getBlock(0, TOP, 0), AIR);
    assert.equal(game.world.getBlock(0, 41, 0), SAND);
    assert.equal(game.fallingBlocks.isIdle, true);
  });

  it('blocos empilhados caem juntos e na mesma ordem', () => {
    const game = createEmptySky();
    const { world, fallingBlocks, events } = game;
    const landed = recordEvents(events, 'column:landed');
    world.setBlock(0, 41, 0, CLAY);
    world.setBlock(0, 42, 0, SAND);
    world.setBlock(0, 43, 0, LOG);
    fallingBlocks.clear();
    world.setBlock(0, 40, 0, AIR);
    run(game, 0.15);
    assert.deepEqual(fallingBlocks.columns[0].ids, [CLAY, SAND, LOG]);
    run(game, 4);
    const [, { bottom, top, settling }] = landed[0];
    assert.equal(top - bottom, 3);
    assert.equal(settling, false);
    assert.equal(world.getBlock(0, top - 1, 0), LOG);
  });

  it('com a gravidade desligada nada cai', () => {
    const game = createEmptySky();
    game.options.values.grav = GRAVITY_OFF;
    game.world.setBlock(0, TOP, 0, SAND);
    run(game, 2);
    assert.equal(game.world.getBlock(0, TOP, 0), SAND);
  });

  it('a gravidade firme aguenta três blocos para o lado, não quatro', () => {
    const game = createEmptySky();
    game.options.values.grav = GRAVITY_SPANS;
    for (let x = 0; x <= 4; x++) game.world.setBlock(x, 41, 0, BASALT);
    run(game, 3);
    assert.equal(game.world.getBlock(3, 41, 0), BASALT);
    assert.equal(game.world.getBlock(4, 41, 0), AIR);
  });

  it('terminar de uma vez não avisa de movimento, e deixa tudo pousado', () => {
    const game = createEmptySky();
    const moved = recordEvents(game.events, 'column:moved');
    const landed = recordEvents(game.events, 'column:landed');
    game.world.setBlock(0, TOP, 0, SAND);
    game.fallingBlocks.settle();
    assert.equal(moved.length, 0);
    assert.equal(landed[0][1].settling, true);
    assert.equal(game.world.getBlock(0, 41, 0), SAND);
  });

  it('cortar o tronco derruba a copa', () => {
    const game = createSimulation(5);
    const { world, fallingBlocks } = game;
    let place;
    for (let x = 0; !place; x++) if (world.terrain.treeAt(x, x % 97)) place = [x, x % 97];
    const [x, z] = place;
    const tree = world.terrain.treeAt(x, z);
    assert.equal(world.getBlock(x, tree.cy + 1, z), LEAF);
    for (let y = tree.h + 1; y <= tree.h + tree.th; y++) world.setBlock(x, y, z, AIR);
    fallingBlocks.settle();
    assert.equal(world.getBlock(x, tree.cy + 1, z), AIR);
    assert.equal(world.getBlock(x, tree.h + 1, z), LEAF);
  });

  for (const mode of [1, GRAVITY_SPANS]) {
    it(`cavar ao acaso, com gravidade ${mode}, dá o mesmo mundo que no original`, () => {
      const original = loadOriginal();
      const { world, waterFlow, fallingBlocks, options } = createSimulation(seedOf(original));
      options.values.grav = mode;
      original.read(`opt.grav = ${mode}`);
      const [setBefore, stepFalls, stepWater, treeAt] = [
        ...['setB', 'stepGrav', 'stepFlow', 'treeAt'].map(original.read),
      ];
      const random = createRandom(mode);
      for (let i = 0; i < 700; i++) {
        let x = Math.floor(random() * 50 - 25);
        const z = Math.floor(random() * 50 - 25);
        let y = 8 + Math.floor(random() * 28);
        if (i % 5 === 0) {
          // de vez em quando, corta uma árvore
          for (let n = 0; n < 60 && !treeAt(x, z); n++) x++;
          y = (treeAt(x, z)?.h ?? 10) + 1 + (i % 4);
        }
        const id = random() < 0.7 ? AIR : [SAND, LOG, LEAF, CLAY][i % 4];
        setBefore(x, y, z, id);
        world.setBlock(x, y, z, id);
        for (let step = 0; step < 6; step++) {
          stepFalls(0.03);
          fallingBlocks.step(0.03);
          stepWater(0.03);
          waterFlow.step(0.03);
        }
      }
      const columns = (list) => list.map((f) => [f.x, f.y, f.z, f.v ?? f.speed, ...f.ids]);
      assert.deepEqual(columns(fallingBlocks.columns), columns(plain(original.read('falls'))));
      original.read('settle()');
      fallingBlocks.settle();
      assert.deepEqual(
        world.exportEdits(),
        plain(original.read('Object.fromEntries([...edits].map(([k, m]) => [k, [...m].flat()]))')),
      );
    });
  }
});
