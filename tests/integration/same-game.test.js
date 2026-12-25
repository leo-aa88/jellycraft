/** Partidas inteiras no Node, comparadas com o original a cada momento. */
import { describe, it } from 'node:test';
import { BARREL } from '../../src/content/blocks.js';
import { Foe } from '../../src/entities/foe.js';
import { SPECIES } from '../../src/entities/foes/index.js';
import { LooseBlock } from '../../src/entities/entity.js';
import { setKeys, Twins } from '../support/twins.js';

describe('a mesma partida no original e no jogo atual', () => {
  for (const key of Object.keys(SPECIES)) {
    it(`inimigo ${key}: persegue, ataca, solta itens e some do mesmo jeito`, () => {
      const twins = new Twins(41);
      for (const [dx, dz] of [
        [4, 1],
        [-6, 3],
      ]) {
        twins.both(
          `dayF = 0; bodies.push(makeFoe('${key}', P.x + ${dx}, P.y + 3, P.z + ${dz}))`,
          ({ dayCycle, entities, player }) => {
            dayCycle.daylight = 0;
            entities.add(new Foe(SPECIES[key], player.x + dx, player.y + 3, player.z + dz));
          },
        );
      }
      for (let turn = 0; turn < 8; turn++) {
        setKeys(twins, [[], ['KeyW'], ['Space'], ['KeyD', 'ShiftLeft']][turn % 4]);
        twins.step(60);
        twins.assertSame(`turno ${turn}`);
      }
      // de dia, a luz do céu aberto derrete os inimigos
      twins.both('dayF = 1', ({ dayCycle }) => (dayCycle.daylight = 1));
      twins.step(420);
      twins.assertSame('de dia');
    });
  }

  it('explosões abrem buracos, empurram e acendem outros barris', () => {
    const twins = new Twins(5);
    twins.both(
      `for (let i = 0; i < 3; i++) setB(Math.floor(P.x) + 2 + i, Math.floor(P.y) - 1, Math.floor(P.z), ${BARREL});
       { const b = new Body('block', P.x + 2, P.y + 1, P.z, 0.9, ${BARREL}); b.fuse = 0.5; bodies.push(b); }`,
      ({ world, entities, player }) => {
        for (let i = 0; i < 3; i++) {
          const x = Math.floor(player.x) + 2 + i;
          world.setBlock(x, Math.floor(player.y) - 1, Math.floor(player.z), BARREL);
        }
        const block = new LooseBlock(player.x + 2, player.y + 1, player.z, 0.9, BARREL);
        block.fuse = 0.5;
        entities.add(block);
      },
    );
    for (let turn = 0; turn < 6; turn++) {
      twins.step(50);
      twins.assertSame(`turno ${turn}`);
    }
  });
});
