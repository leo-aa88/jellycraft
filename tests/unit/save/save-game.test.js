import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { AMBER, BRICK, LOG, PLANK, SAND } from '../../../src/content/blocks.js';
import { FRUIT } from '../../../src/content/items.js';
import { beginWorld } from '../../../src/game/new-world.js';
import { SaveGame } from '../../../src/save/save-game.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createSimulation, recordEvents } from '../../support/simulation.js';

const KEY = 'jellycraft.world';
const OLD_WORLD = readFileSync(new URL('../../fixtures/world-v3.json', import.meta.url), 'utf8');

let stored;
beforeEach(() => {
  stored = {};
  globalThis.localStorage = {
    getItem: (key) => stored[key] ?? null,
    setItem: (key, value) => (stored[key] = value),
  };
});
afterEach(() => delete globalThis.localStorage);

/** Abre o mundo guardado, como a página faz ao carregar. */
function openSaved() {
  const saveGame = new SaveGame();
  const game = createSimulation(saveGame.seed ?? 5);
  game.events.on('progress:changed', () => (saveGame.isDirty = true));
  if (!saveGame.restore(game)) beginWorld(game);
  return { saveGame, game };
}

/** Deixa um mundo com um pouco de tudo. */
function playALittle({ world, inventory, craftingGrid, goals, survival, dayCycle, player }) {
  world.setBlock(3, 45, 3, BRICK);
  world.setBlock(-20, 45, 40, PLANK);
  inventory.give(24, 1);
  inventory.give(LOG, 7);
  inventory.usesLeft[24] = 12;
  craftingGrid.put(0, LOG);
  craftingGrid.put(3, LOG);
  goals.completed = 3;
  survival.health = 13;
  dayCycle.nights = 1;
  dayCycle.time = 0.6;
  Object.assign(player, { x: 3.5, y: 46, z: 3.5, yaw: 1.2, pitch: -0.3 });
}

describe('mundo salvo', () => {
  it('gravar e abrir de novo devolve tudo, contando o que estava na grade', () => {
    stored['jellycraft.opt'] = '{"grav":0}';
    const { saveGame, game } = openSaved();
    playALittle(game);
    saveGame.store(game);
    const { game: again } = openSaved();
    assert.equal(again.world.seed, game.world.seed);
    assert.equal(again.world.getBlock(3, 45, 3), BRICK);
    assert.equal(again.world.getBlock(-20, 45, 40), PLANK);
    assert.equal(again.inventory.counts[LOG], 7);
    assert.deepEqual(again.inventory.usesLeft, { 24: 12 });
    assert.deepEqual(again.inventory.hotbar, game.inventory.hotbar);
    assert.deepEqual(
      [again.goals.completed, again.survival.health, again.dayCycle.nights, again.dayCycle.time],
      [3, 13, 1, 0.6],
    );
    const { x, y, z, yaw, pitch } = again.player;
    assert.deepEqual([x, y, z, yaw, pitch], [3.5, 46, 3.5, 1.2, -0.3]);
  });

  for (const isFree of [false, true]) {
    it(`grava o mesmo texto que o original${isFree ? ', no modo livre' : ''}`, () => {
      const storage = { 'jellycraft.opt': JSON.stringify({ inf: isFree }), [KEY]: OLD_WORLD };
      Object.assign(stored, storage);
      const original = loadOriginal({ storage });
      original.read(`
        setB(3, 45, 3, ${BRICK}); setB(-20, 45, 40, ${PLANK});
        give(${LOG}, 7); pick = ${LOG}; putCell(0); putCell(3);
        P.hp = 13; P.night = 1; day = 0.6; doSave()`);
      const { saveGame, game } = openSaved();
      game.world.setBlock(3, 45, 3, BRICK);
      game.world.setBlock(-20, 45, 40, PLANK);
      game.inventory.give(LOG, 7);
      game.craftingGrid.put(0, LOG);
      game.craftingGrid.put(3, LOG);
      game.survival.health = 13;
      game.dayCycle.nights = 1;
      game.dayCycle.time = 0.6;
      saveGame.store(game);
      assert.equal(stored[KEY], storage[KEY]);
    });
  }

  it('abre mundos antigos do mesmo jeito que o original', () => {
    stored[KEY] = OLD_WORLD;
    const original = loadOriginal({ storage: { [KEY]: OLD_WORLD } });
    const { game } = openSaved();
    assert.deepEqual(game.inventory.hotbar, plain(original.read('HOT')));
    assert.deepEqual(game.inventory.counts, plain(original.read('inv')));
    assert.deepEqual(game.inventory.usesLeft, plain(original.read('dur')));
    assert.deepEqual(Array.from(game.limbs.positions), plain(original.read('RX')));
    assert.equal(game.world.getBlock(0, 50, 0), PLANK);
  });

  it('um lugar inválido leva o jogador para o começo', () => {
    stored[KEY] = JSON.stringify({ ...JSON.parse(OLD_WORLD), p: [null, 'x', 3, 0, 0] });
    const { game } = openSaved();
    assert.ok([game.player.x, game.player.y, game.player.z].every(Number.isFinite));
  });

  it('texto quebrado começa um mundo novo', () => {
    stored[KEY] = '{quebrado';
    const { saveGame, game } = openSaved();
    assert.equal(saveGame.isFirstVisit, true);
    assert.equal(game.inventory.hotbar[9], FRUIT);
  });

  it('na primeira visita não grava nada até o jogador entrar ou mudar algo', () => {
    const { saveGame, game } = openSaved();
    saveGame.store(game);
    assert.equal(stored[KEY], undefined);
    assert.equal(saveGame.hasSomethingToLose(game), false);
    saveGame.hasPlayed = true;
    saveGame.store(game);
    assert.ok(stored[KEY]);
    assert.equal(saveGame.hasSomethingToLose(game), true);
  });

  it('blocos caindo são gravados já no chão', () => {
    const { saveGame, game } = openSaved();
    const landings = recordEvents(game.events, 'column:landed');
    const y = game.world.topBlockHeight(0, 0);
    game.world.setBlock(0, y + 9, 0, SAND);
    game.world.setBlock(0, y + 9, 1, AMBER);
    for (let i = 0; i < 20; i++) game.fallingBlocks.step(0.016);
    saveGame.store(game);
    assert.ok(landings.length > 0);
    assert.equal(game.fallingBlocks.isIdle, true);
  });
});
