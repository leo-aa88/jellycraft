import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BASALT } from '../../../src/content/blocks.js';
import { Camera } from '../../../src/render/camera.js';
import { plain } from '../../support/original-game.js';
import { useSeed } from '../../support/random.js';
import { buildPlatform, createSimulation } from '../../support/simulation.js';
import { setKeys, Twins } from '../../support/twins.js';

/** Jogador em pé em uma plataforma, olhando para a frente. */
function createScene() {
  const game = createSimulation(1);
  buildPlatform(game, BASALT);
  Object.assign(game.player, { x: 0.5, y: 50, z: 0.5, yaw: 0, pitch: 0 });
  return { game, camera: new Camera(game) };
}

describe('câmera', () => {
  it('fica igual à do original em cada modo, andando e com o corpo mole', () => {
    const twins = new Twins(5);
    const { original, game } = twins;
    const camera = new Camera(game);
    const assertSameView = (moment) => {
      twins.both('calcCam(0.016)', () => camera.follow(0.016));
      const { position, right, up, forward } = camera;
      assert.deepEqual({ p: position, r: right, u: up, f: forward }, plain(original.read('cam')));
      assert.equal(camera.isFirstPerson, original.read('fpv'), moment);
      assert.equal(camera.distance, original.read('camL'), moment);
    };
    const toggle = () =>
      twins.both('P.rag ? (P.ragCam3 = !P.ragCam3) : (P.cam3 = !P.cam3)', () =>
        camera.toggleView(),
      );
    setKeys(twins, ['KeyW', 'KeyD']);
    for (const mode of ['em pé', 'mole']) {
      for (const view of ['primeira escolha', 'segunda escolha']) {
        for (let i = 0; i < 8; i++) {
          twins.both('P.yaw += 0.1; P.pitch = -0.4', ({ player }) => {
            player.yaw += 0.1;
            player.pitch = -0.4;
          });
          twins.step(3);
          assertSameView(`${mode}, ${view}, ${i}`);
        }
        toggle();
      }
      if (mode === 'em pé') twins.both('startRag()', ({ ragdoll }) => ragdoll.start());
    }
    twins.both('shake = 0.9', () => camera.shake({ strength: 0.9 }));
    for (let i = 0; i < 50; i++) assertSameView(`tremendo ${i}`);
  });

  it('chega mais perto quando há uma parede atrás do jogador', () => {
    const { game, camera } = createScene();
    camera.toggleView();
    camera.follow(0.016);
    assert.equal(camera.distance, 4.4);
    for (let x = -1; x <= 2; x++) {
      for (const y of [50, 51, 52]) game.world.setBlock(x, y, 2, BASALT);
    }
    camera.follow(0.016);
    assert.ok(camera.distance < 1.5 && camera.position[2] < 2, String(camera.distance));
  });

  it('um tremor fraco não diminui um forte, e o tremor passa', () => {
    const restore = useSeed(2);
    const { camera } = createScene();
    camera.follow(0);
    const still = camera.position;
    camera.shake({ strength: 1 });
    camera.shake({ strength: 0.1, keepStronger: true });
    camera.follow(0.3);
    assert.notDeepEqual(camera.position, still);
    camera.follow(0.4);
    camera.follow(0.016);
    assert.deepEqual(camera.position, still);
    restore();
  });

  it('abre o olhar aos poucos ao correr', () => {
    const { game, camera } = createScene();
    const normal = camera.halfHeight;
    game.player.vz = -9;
    camera.widenWithSpeed(0.016);
    const first = camera.halfHeight;
    for (let i = 0; i < 100; i++) camera.widenWithSpeed(0.016);
    assert.ok(normal < first && first < camera.halfHeight);
  });

  it('leva o que está na frente para o meio da tela', () => {
    const { camera } = createScene();
    camera.follow(0.016);
    const [x, y, z] = camera.pointAt(0, 0, -5);
    const m = camera.worldToScreen(16 / 9);
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    assert.ok(Math.abs((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) < 1e-4);
    assert.ok(Math.abs((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) < 1e-4);
    assert.ok(Math.abs(w - 5) < 1e-4);
  });
});
