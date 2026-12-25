import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BARREL, BASALT } from '../../../src/content/blocks.js';
import { Foe } from '../../../src/entities/foe.js';
import { SPECIES } from '../../../src/entities/foes/index.js';
import { beginWorld, replaceWorld } from '../../../src/game/new-world.js';
import { lookAround, stepGame, stepIdle } from '../../../src/game/simulation.js';
import { createSimulation } from '../../support/simulation.js';
import { useSeed } from '../../support/random.js';

/** O que o jogador notaria em um mundo recém-criado. */
const describeStart = ({ world, inventory, goals, survival, dayCycle, player, ...game }) => ({
  seed: world.seed,
  edits: world.exportEdits(),
  items: [inventory.counts, inventory.hotbar, inventory.usesLeft],
  goals: goals.completed,
  health: [survival.health, survival.air, survival.isDead],
  day: [dayCycle.time, dayCycle.nights],
  place: [player.x, player.y, player.z],
  state: [player.isFlying, player.isSlowed, game.ragdoll.isActive],
  bodies: [game.entities.bodies.length, game.sapBalls.balls.length],
  drops: [game.particles.droplets.length, game.fallingBlocks.isIdle],
  jelly: Array.from(game.field.displacement).every((value) => value === 0),
});

describe('mundo novo', () => {
  it('depois de muita bagunça, fica igual a um que acabou de ser criado', () => {
    const restore = useSeed(6);
    const game = createSimulation(1);
    beginWorld(game);
    game.inventory.give(BASALT, 9);
    game.goals.completed = 4;
    game.dayCycle.time = 0.7;
    game.dayCycle.nights = 2;
    const { x, y, z } = game.player;
    game.entities.add(new Foe(SPECIES.stick, x + 1, y + 1, z));
    game.sapBalls.launch([x, y + 9, z], [0, 1, 0]);
    game.explosions.explode(x + 4, y, z);
    game.world.setBlock(Math.floor(x), Math.floor(y) + 8, Math.floor(z), BARREL);
    game.ragdoll.start();
    for (let i = 0; i < 5; i++) stepGame(game, 0.016);
    replaceWorld(game, 77);

    const fresh = createSimulation(77);
    beginWorld(fresh);
    // o campo de gelatina só se refaz quando volta a seguir o jogador
    game.field.follow(game.player.x, game.player.y + 1, game.player.z);
    restore();
    assert.deepEqual(describeStart(game), describeStart(fresh));
  });
});

describe('jogo parado', () => {
  it('o tempo passa só para a gelatina', () => {
    const restore = useSeed(6);
    const game = createSimulation(1);
    beginWorld(game);
    const { time } = game.dayCycle;
    const { x, y, z } = game.player;
    for (let i = 0; i < 200; i++) stepIdle(game, 0.016);
    restore();
    assert.equal(game.dayCycle.time, time);
    assert.deepEqual([game.player.x, game.player.y, game.player.z], [x, y, z]);
    assert.ok(Array.from(game.field.displacement).some((value) => value !== 0));
    lookAround(game, 1);
    assert.equal(game.player.pitch, -0.12);
  });
});
