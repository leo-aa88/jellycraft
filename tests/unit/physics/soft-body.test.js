import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BASALT } from '../../../src/content/blocks.js';
import { random } from '../../../src/core/math.js';
import { SoftBody } from '../../../src/physics/soft-body.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { useSeed } from '../../support/random.js';
import { buildPlatform, createSimulation, recordEvents, seedOf } from '../../support/simulation.js';

const FAR_PLAYER = { x: 900, y: 0, z: 0 };

describe('corpo mole', () => {
  for (const kind of ['drop', 'mob']) {
    it(`(${kind}) cai, bate e gira exatamente como no original`, () => {
      const original = loadOriginal();
      const { field, softBodies } = createSimulation(seedOf(original));
      const player = plain(original.read('({ x: P.x, y: P.y, z: P.z })'));
      const start = [player.x + 2, player.y + 9, player.z];
      original.read(`moveField(${player.x}, ${player.y}, ${player.z})`);
      field.follow(player.x, player.y, player.z);
      original.reseed(9);
      const restore = useSeed(9);
      const before = original.read(`new Body('${kind}', ${start}, 0.9, 3, 0.2)`);
      const heading = random(6.28);
      random(2);
      random(4);
      const isCreature = kind === 'mob';
      const now = new SoftBody(...start, 0.9, {
        taper: 0.2,
        heading: isCreature ? heading : null,
      });
      now.heading = heading;
      now.staysUpright = isCreature;
      now.bounce = isCreature ? 0.15 : 0.4;
      before.kick(3, 2, -4, 2);
      now.kick(3, 2, -4, 2);
      restore();
      for (let i = 0; i < 300; i++) {
        before.step(0.016);
        softBodies.step(now, 0.016, player);
        if (i === 100) {
          before.kick(-6, 9, 1);
          now.push(-6, 9, 1);
        }
      }
      assert.deepEqual(plain(now.positions), plain(before.X));
      assert.deepEqual(plain(now.velocities), plain(before.V));
      assert.deepEqual(now.rotation, plain(before.rot));
      assert.deepEqual(now.wobbleOffset, plain(before.off));
      assert.equal(now.groundTime, before.ground);
    });
  }

  it('pousa, avisa que pousou e fica parado em cima do chão', () => {
    const game = createSimulation(1);
    buildPlatform(game, BASALT);
    const landed = recordEvents(game.events, 'body:landed');
    const body = new SoftBody(0.5, 55, 0.5, 0.8);
    for (let i = 0; i < 400; i++) game.softBodies.step(body, 0.016, FAR_PLAYER);
    assert.equal(landed[0][1].body, body);
    assert.equal(body.isOnGround, true);
    assert.ok(Math.abs(body.center[1] - 50.4) < 0.1);
  });

  it('o topo mais fino é só do lado de cima', () => {
    const body = new SoftBody(0, 0, 0, 1, { taper: 0.5 });
    assert.ok(Math.abs(body.restShape[0] + 0.575) < 1e-6);
    assert.ok(Math.abs(body.restShape[6] + 0.25) < 1e-6);
  });

  it('quem voa não cai', () => {
    const { softBodies } = createSimulation(1);
    const body = new SoftBody(0, 60, 0, 0.5);
    body.floats = true;
    for (let i = 0; i < 100; i++) softBodies.step(body, 0.016, FAR_PLAYER);
    assert.ok(Math.abs(body.center[1] - 60) < 1e-3);
  });
});
