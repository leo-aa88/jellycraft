/** Partidas jogadas ao acaso no Node, comparadas com o original a cada momento. */
import { describe, it } from 'node:test';
import { createRandom } from '../support/random.js';
import { KEYS, setKeys, Twins } from '../support/twins.js';

// cada parte sorteia ações diferentes; PLAY_SEEDS=4,5,6 joga outras
const seeds = (process.env.PLAY_SEEDS ?? '1,2,3').split(',').map(Number);

describe('jogando ao acaso no original e no jogo atual', () => {
  for (const seed of seeds) {
    it(`jogando ao acaso (${seed}): cavar, colocar, jogar, comer, amolecer e nadar`, () => {
      const twins = new Twins(seed);
      const random = createRandom(seed * 77);
      const choose = (list) => list[Math.floor(random() * list.length)];
      for (const id of [1, 3, 5, 7, 8, 9, 24, 27, 30, 33]) {
        twins.both(`give(${id}, 30)`, ({ inventory }) => inventory.give(id, 30));
      }
      for (let turn = 0; turn < 45; turn++) {
        setKeys(
          twins,
          KEYS.filter(() => random() < 0.3),
        );
        const [yaw, pitch] = [random() * 6.28, random() * 2.6 - 1.5];
        const [left, right] = [random() < 0.5, random() < 0.3];
        const slot = Math.floor(random() * 10);
        twins.both(
          `P.yaw = ${yaw}; P.pitch = ${pitch}; mouseL = ${left}; mouseR = ${right}; sel = ${slot}`,
          ({ player, input, inventory }) => {
            Object.assign(player, { yaw, pitch });
            Object.assign(input, { leftButton: left, rightButton: right });
            inventory.selected = slot;
          },
        );
        choose([
          () => twins.both('throwBlock()', ({ hands }) => hands.throwBlock()),
          () => twins.both('eat()', ({ survival }) => survival.eat()),
          () =>
            twins.both('P.dead || (P.rag ? endRag() : startRag())', ({ ragdoll, survival }) => {
              if (survival.isDead) return;
              if (ragdoll.isActive) ragdoll.stop();
              else ragdoll.start();
            }),
          () => twins.both('hurt(4, 3, -2)', ({ survival }) => survival.hurt(4, 3, -2)),
          () => twins.both('spawnMobs()', ({ spawner }) => spawner.spawnCritter()),
          () =>
            twins.both('dayF = 0; spawnFoes(); dayF = 1', ({ spawner, dayCycle }) => {
              dayCycle.daylight = 0;
              spawner.spawnFoe();
              dayCycle.daylight = 1;
            }),
        ])();
        twins.step(18);
        twins.assertSame(`turno ${turn}`);
      }
    });
  }
});
