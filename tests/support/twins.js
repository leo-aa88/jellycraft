/** Joga a mesma partida, ao mesmo tempo, no código original e no atual, sem navegador. */
import assert from 'node:assert/strict';
import { bindSounds } from '../../src/audio/sound-bindings.js';
import { createSoundEffects } from '../../src/audio/sound-effects.js';
import { Synth } from '../../src/audio/synth.js';
import { stepGame } from '../../src/game/simulation.js';
import { placeAtSpawn } from '../../src/player/spawn.js';
import { loadOriginal, plain } from './original-game.js';
import { createRandom } from './random.js';
import { createSimulation, seedOf } from './simulation.js';

/** Campos do jogador no original e onde eles moram agora. */
const readPlayer = ({ player, ragdoll, survival }) => ({
  ...{ x: player.x, y: player.y, z: player.z, vx: player.vx, vy: player.vy, vz: player.vz },
  ...{ ground: player.isOnGround, wet: player.isInWater, fly: player.isFlying },
  ...{ phase: player.stride, swing: player.armSwing, slow: player.sapTime, low: player.crouch },
  ...{ rag: ragdoll.isActive, auto: ragdoll.getUpAfter, sink: player.groundOffset },
  ...{ hp: survival.health, air: survival.air, dead: survival.deadFor, inv: survival.safeFor },
});

/** Campos de um corpo solto no original e onde eles moram agora. */
const readBody = (body) => ({
  ...{ kind: body.kind, id: body.id, age: body.age, hp: body.health, fuse: body.fuse },
  ...{ think: body.thinkIn, head: body.heading, ground: body.groundTime },
  ...{ X: Array.from(body.positions), V: Array.from(body.velocities), rot: body.rotation },
  ...(body.isFoe && { ft: body.species.key, st: body.state, tm: body.stateTime }),
});

/** Duas partidas iguais. Use `both` para mexer nas duas e `assertSame` para compará-las. */
export class Twins {
  /** Começa as duas com o mesmo mundo e os mesmos sorteios. */
  constructor(seed) {
    this.original = loadOriginal();
    this.game = createSimulation(seedOf(this.original));
    const { game } = this;
    // mesmo sem áudio, alguns sons fazem sorteios
    bindSounds(game.events, createSoundEffects(new Synth()), game);
    game.events.on('item:crafted', () => game.goals.update());
    game.inventory.reset();
    placeAtSpawn(game.player, game.limbs, game.world);
    this.original.reseed(seed);
    this.random = createRandom(seed);
  }

  /** Roda um trecho com os sorteios desta partida, sem gastar os do teste. */
  play(action) {
    const before = Math.random;
    Math.random = this.random;
    try {
      return action(this.game);
    } finally {
      Math.random = before;
    }
  }

  /** Faz a mesma coisa nas duas: `code` roda dentro do original e `action` recebe o jogo atual. */
  both(code, action) {
    this.original.read(code);
    this.play(action);
  }

  /** Avança as duas partidas alguns quadros. */
  step(frames, dt = 0.016) {
    for (let i = 0; i < frames; i++) {
      this.both(
        `day = (day + ${dt} / 480) % 1; sim(${dt}); stepLife(${dt}); stepActions(${dt}); stepFlow(${dt})`,
        (game) => stepGame(game, dt),
      );
    }
  }

  /** Confere que as duas partidas estão idênticas. */
  assertSame(moment) {
    const { original, game } = this;
    const player = readPlayer(game);
    const before = plain(original.read('P'));
    for (const [name, value] of Object.entries(player)) {
      // no original alguns campos começam vazios, o que vale o mesmo que desligado
      assert.deepEqual(value || 0, before[name] || 0, `${moment}: jogador.${name}`);
    }
    assert.deepEqual(
      Array.from(game.limbs.positions),
      plain(original.read('RX')),
      `${moment}: corpo do jogador`,
    );
    const bodies = original.read('bodies');
    assert.equal(game.entities.bodies.length, bodies.length, `${moment}: quantos corpos`);
    game.entities.bodies.forEach((body, i) => {
      for (const [name, value] of Object.entries(readBody(body))) {
        assert.deepEqual(value, plain(bodies[i][name]), `${moment}: corpo ${i}.${name}`);
      }
    });
    assert.deepEqual(game.inventory.counts, plain(original.read('inv')), `${moment}: itens`);
    assert.deepEqual(
      game.world.exportEdits(),
      plain(original.read('Object.fromEntries([...edits].map(([k, m]) => [k, [...m].flat()]))')),
      `${moment}: mundo`,
    );
  }
}

/** Teclas de movimento. */
export const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'ShiftLeft'];

/** Aperta ou solta teclas nas duas partidas. */
export function setKeys(twins, pressed) {
  for (const key of KEYS) {
    const isDown = pressed.includes(key);
    twins.both(`keys.${key} = ${isDown}`, ({ input }) => (input.keys[key] = isDown));
  }
}
