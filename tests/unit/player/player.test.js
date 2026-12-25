import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BASALT, SPRING, WATER } from '../../../src/content/blocks.js';
import { FRUIT } from '../../../src/content/items.js';
import { stepGame, stepPhysics } from '../../../src/game/simulation.js';
import { buildPlatform, createSimulation, recordEvents } from '../../support/simulation.js';
import { useSeed } from '../../support/random.js';

/** Jogador em pé em uma plataforma alta e lisa. */
function createArena(floor = BASALT) {
  const game = createSimulation(1);
  buildPlatform(game, floor);
  Object.assign(game.player, { x: 0.5, y: 50.001, z: 0.5 });
  game.limbs.snap();
  run(game, 0.1);
  return game;
}

/** Avança a partida alguns segundos. */
function run(game, seconds) {
  for (let time = 0; time < seconds; time += 0.016) stepPhysics(game, 0.016);
}

describe('movimento', () => {
  it('andar, correr e agachar têm rapidez diferente', () => {
    const distances = [['KeyW'], ['KeyW', 'ShiftLeft'], ['KeyW', 'KeyC']].map((keys) => {
      const game = createArena();
      for (const key of keys) game.input.keys[key] = true;
      run(game, 0.8);
      return 0.5 - game.player.z;
    });
    const [walk, sprint, sneak] = distances;
    assert.ok(sprint > walk * 1.3 && walk > sneak * 1.8, distances.join());
  });

  it('o pulo passa de um bloco e não chega a dois', () => {
    const game = createArena();
    game.input.keys.Space = true;
    let highest = 0;
    for (let i = 0; i < 60; i++) {
      stepPhysics(game, 0.016);
      highest = Math.max(highest, game.player.y - 50);
    }
    assert.ok(highest > 1.1 && highest < 2, String(highest));
  });

  it('agachado, não cai da beirada', () => {
    const game = createArena();
    Object.assign(game.input.keys, { KeyW: true, KeyC: true });
    run(game, 8);
    assert.ok(game.player.y > 49.5);
    game.input.keys.KeyC = false;
    run(game, 1);
    assert.ok(game.player.y < 49);
  });

  it('uma parede segura o jogador', () => {
    const game = createArena();
    for (let x = -3; x <= 3; x++) {
      for (const y of [50, 51]) game.world.setBlock(x, y, -3, BASALT);
    }
    game.input.keys.KeyW = true;
    run(game, 2);
    assert.ok(game.player.z >= -2 + 0.29 && game.player.z < -1.5, String(game.player.z));
  });

  it('a mola joga para cima quem cai nela', () => {
    const game = createArena(SPRING);
    const bounces = recordEvents(game.events, 'player:bounced');
    game.player.y = 52;
    run(game, 0.6);
    assert.ok(bounces.length > 0);
    assert.ok(game.player.vy > 0);
  });

  it('só voa no modo livre', () => {
    const game = createArena();
    game.player.isFlying = true;
    run(game, 0.02);
    assert.equal(game.player.isFlying, false);
    game.options.values.inf = true;
    Object.assign(game.player, { isFlying: true, y: 55 });
    run(game, 1);
    assert.ok(Math.abs(game.player.y - 55) < 0.1);
  });

  it('quem cai do mundo volta para o começo', () => {
    const game = createArena();
    game.player.y = -20;
    run(game, 0.02);
    assert.ok(game.player.y > 0);
  });
});

describe('vida', () => {
  it('o dano arredonda, empurra e dá um tempo de proteção', () => {
    const game = createArena();
    game.survival.hurt(3.4, 5, 0);
    assert.equal(game.survival.health, 17);
    assert.equal(game.player.vy, 5);
    game.survival.hurt(10);
    assert.equal(game.survival.health, 17);
  });

  it('no modo livre não há dano', () => {
    const game = createArena();
    game.options.values.inf = true;
    game.survival.hurt(10);
    assert.equal(game.survival.health, 20);
  });

  it('sem vida, derrete, amolece e volta depois com tudo cheio', () => {
    const game = createArena();
    const events = recordEvents(game.events, 'player:died');
    game.survival.hurt(50);
    assert.equal(game.survival.isDead && game.ragdoll.isActive, true);
    for (let i = 0; i < 230; i++) stepGame(game, 0.016);
    assert.equal(game.survival.isDead || game.ragdoll.isActive, false);
    assert.equal(game.survival.health, 20);
    assert.equal(events.length, 1);
  });

  it('a fruta cura cinco, e só se precisar', () => {
    const game = createArena();
    game.survival.eat();
    assert.equal(game.inventory.counts[FRUIT], 2);
    game.survival.health = 10;
    game.survival.eat();
    assert.deepEqual([game.survival.health, game.inventory.counts[FRUIT]], [15, 1]);
    game.survival.eat();
    game.survival.health = 5;
    game.survival.eat();
    assert.equal(game.survival.health, 5);
  });

  it('debaixo d’água o ar acaba e começa a machucar', () => {
    const game = createArena();
    for (const y of [50, 51, 52]) game.world.setBlock(0, y, 0, WATER);
    for (let i = 0; i < 125; i++) game.survival.step(0.1);
    assert.ok(game.survival.air <= 1);
    assert.ok(game.survival.health < 20);
  });

  it('um pouco de vida volta com o tempo', () => {
    const game = createArena();
    game.survival.health = 10;
    for (let i = 0; i < 52; i++) game.survival.step(0.1);
    assert.equal(game.survival.health, 11);
  });
});

describe('corpo mole', () => {
  it('amolece, cai no chão e levanta sozinho quando pedido', () => {
    const restore = useSeed(3);
    const game = createArena();
    const events = recordEvents(game.events, 'ragdoll:started', 'ragdoll:stopped');
    game.ragdoll.start(1);
    run(game, 0.8);
    assert.ok(game.limbs.at(0)[1] < 51, 'a cabeça desce');
    run(game, 5);
    restore();
    assert.deepEqual(
      events.map(([name]) => name),
      ['ragdoll:started', 'ragdoll:stopped'],
    );
    assert.equal(game.player.collidesAt(game.player.x, game.player.y, game.player.z), false);
  });
});
