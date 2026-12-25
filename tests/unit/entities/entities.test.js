import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { AIR, BARREL, BASALT, BEDROCK, CLAY, LEAF } from '../../../src/content/blocks.js';
import { FRUIT, ITEMS } from '../../../src/content/items.js';
import { Critter } from '../../../src/entities/critter.js';
import { Drop, LooseBlock } from '../../../src/entities/entity.js';
import { DIZZY, Foe } from '../../../src/entities/foe.js';
import { SPECIES } from '../../../src/entities/foes/index.js';
import { FallingColumn } from '../../../src/world/falling-blocks.js';
import { loadOriginal } from '../../support/original-game.js';
import { useSeed } from '../../support/random.js';
import { buildPlatform, createSimulation, recordEvents } from '../../support/simulation.js';

let game;
beforeEach(() => {
  game = createSimulation(1);
  buildPlatform(game, BASALT);
  Object.assign(game.player, { x: 0.5, y: 50.0005, z: 0.5, isOnGround: true });
  // de noite, para o sol não derreter os inimigos
  game.dayCycle.daylight = 0;
});

/** Avança só os corpos soltos. */
function stepBodies(seconds) {
  for (let time = 0; time < seconds; time += 0.016) game.entities.step(0.016);
}

describe('espécies de inimigo', () => {
  it('têm a mesma vida, tamanho, dano, cor e dica do original', () => {
    const original = loadOriginal();
    for (const [key, species] of Object.entries(SPECIES)) {
      const before = original.read(`({ ...FT.${key} })`);
      assert.deepEqual(
        [species.key, species.name, species.health, species.size, species.taper],
        [key, before.n, before.hp, before.s, before.t],
      );
      assert.deepEqual([species.contactDamage, species.tip], [before.d, before.tip]);
      assert.deepEqual(species.color, Array.from(before.col));
    }
  });

  it('todas sabem agir e deixam itens que existem', () => {
    for (const species of Object.values(SPECIES)) {
      assert.equal(typeof species.act, 'function');
      for (const id of species.loot ?? [species.rareLoot]) assert.ok(ITEMS[id]);
    }
  });
});

describe('itens e criaturas soltos', () => {
  it('item perto vem até o jogador e entra no inventário', () => {
    const collected = recordEvents(game.events, 'item:collected');
    game.entities.add(new Drop(1.8, 50.5, 0.5, 0.36, CLAY));
    stepBodies(2);
    assert.equal(game.inventory.counts[CLAY], 1);
    assert.equal(collected.length, 1);
    assert.equal(game.entities.bodies.length, 0);
  });

  it('o que fica longe demais some', () => {
    game.entities.add(new LooseBlock(90, 60, 0, 0.8, CLAY));
    stepBodies(0.02);
    assert.equal(game.entities.bodies.length, 0);
  });

  it('cair em cima de um inimigo machuca, e o jogador quica', () => {
    const foe = new Foe(SPECIES.spike, 0.5, 50.5, 0.5);
    game.entities.add(foe);
    Object.assign(game.player, { y: 50.9, vy: -8 });
    game.survival.safeFor = 1;
    stepBodies(0.01);
    assert.equal(foe.health, 3);
    assert.ok(game.player.vy >= 8.5);
  });

  it('tonto, leva o dobro de dano', () => {
    const foe = new Foe(SPECIES.roll, 0.5, 50.5, 0.5);
    foe.enter(DIZZY, 2);
    game.entities.add(foe);
    Object.assign(game.player, { y: 50.95, vy: -8 });
    stepBodies(0.01);
    assert.equal(foe.health, 3);
  });

  it('criatura mansa deixa duas frutas', () => {
    const critter = new Critter(5, 51, 5, 1);
    critter.color = [1, 1, 1];
    critter.health = 0;
    game.entities.add(critter);
    stepBodies(0.01);
    assert.deepEqual(
      game.entities.bodies.map((body) => body.id),
      [FRUIT, FRUIT],
    );
  });
});

describe('perigos', () => {
  it('a explosão abre um buraco, mas não fura a rocha-mãe', () => {
    const { world, explosions } = game;
    explosions.explode(0.5, 49.5, 0.5);
    assert.equal(world.getBlock(0, 49, 0), AIR);
    assert.ok(game.survival.health < 20);
    explosions.explode(100.5, 1.5, 100.5);
    assert.equal(world.getBlock(100, 0, 100), BEDROCK);
  });

  it('o pavio chega ao fim e o barril explode', () => {
    const blasts = recordEvents(game.events, 'explosion');
    const barrel = new LooseBlock(4.5, 50.5, 4.5, 0.9, BARREL);
    barrel.fuse = 0.5;
    game.entities.add(barrel);
    stepBodies(0.4);
    assert.equal(blasts.length, 0);
    stepBodies(0.2);
    assert.equal(blasts.length, 1);
  });

  it('bloco caindo na cabeça machuca uma vez só; folha não machuca', () => {
    const leaf = new FallingColumn(0, 51, 0, [LEAF]);
    leaf.speed = 12;
    game.fallingHits.strike(leaf);
    assert.equal(game.survival.health, 20);
    const stone = new FallingColumn(0, 51, 0, [BASALT]);
    stone.speed = 12;
    game.fallingHits.strike(stone);
    const { health } = game.survival;
    assert.ok(health < 20 && game.ragdoll.isActive);
    game.survival.safeFor = 0;
    game.fallingHits.strike(stone);
    assert.equal(game.survival.health, health);
  });

  it('o Grudento agarra, morde e se solta quando o jogador amolece', () => {
    const foe = new Foe(SPECIES.stick, 0.5, 51, 0);
    foe.cooldown = 0;
    game.entities.add(foe);
    stepBodies(0.02);
    assert.equal(game.player.clingingFoe, foe);
    stepBodies(1.2);
    assert.ok(game.survival.health < 20);
    game.ragdoll.start();
    assert.equal(game.player.clingingFoe, null);
    assert.ok(foe.cooldown > 0);
  });

  it('a seiva acerta, machuca e deixa lento', () => {
    game.sapBalls.launch([0.5, 51, -2], [0, 1, 8]);
    for (let i = 0; i < 40; i++) game.sapBalls.step(0.016);
    assert.ok(game.player.isSlowed);
    assert.equal(game.survival.health, 18);
    assert.equal(game.sapBalls.balls.length, 0);
  });
});

describe('aparecimento', () => {
  it('sorteia as espécies como o original, antes e depois da primeira noite', () => {
    const original = loadOriginal();
    for (const nights of [0, 2]) {
      game.dayCycle.nights = nights;
      original.read(`P.night = ${nights}`);
      for (const isCave of [true, false]) {
        original.reseed(8);
        const restore = useSeed(8);
        for (let i = 0; i < 200; i++) {
          assert.equal(game.spawner.chooseSpecies(isCave).key, original.read(`pickFoe(${isCave})`));
        }
        restore();
      }
    }
  });

  it('nada perigoso aparece de dia, no claro, nem no modo livre', () => {
    game.dayCycle.daylight = 1;
    for (let i = 0; i < 50; i++) game.spawner.spawnFoe();
    assert.equal(game.entities.bodies.length, 0);
    game.dayCycle.daylight = 0;
    game.options.values.inf = true;
    for (let i = 0; i < 50; i++) game.spawner.spawnFoe();
    assert.equal(game.entities.bodies.length, 0);
  });

  it('à noite aparecem inimigos, até sete', () => {
    game.dayCycle.daylight = 0;
    game.world.chunkAt(0, 0);
    Object.assign(game.player, { y: 25 });
    for (let i = 0; i < 400; i++) game.spawner.spawnFoe();
    assert.equal(game.entities.bodies.length, 7);
  });
});
