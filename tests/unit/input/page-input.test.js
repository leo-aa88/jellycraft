/** Testa a captura do mouse e os controles com uma página de mentira. */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { Controls } from '../../../src/input/controls.js';
import { PointerLock } from '../../../src/input/pointer-lock.js';
import { LOG, PLANK } from '../../../src/content/blocks.js';
import { Camera } from '../../../src/render/camera.js';
import { createSimulation } from '../../support/simulation.js';

const windowEvents = ['addEventListener', 'dispatchEvent'];
let canvas;
let now;
let realNow;

/** Dispara um acontecimento com os campos dados. */
function fire(target, type, fields = {}) {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields));
}

beforeEach(() => {
  const page = new EventTarget();
  for (const name of windowEvents) globalThis[name] = page[name].bind(page);
  globalThis.document = Object.assign(new EventTarget(), {
    pointerLockElement: null,
    exitPointerLock() {
      this.pointerLockElement = null;
      fire(this, 'pointerlockchange');
    },
  });
  canvas = Object.assign(new EventTarget(), {
    requestPointerLock() {
      document.pointerLockElement = canvas;
      fire(document, 'pointerlockchange');
    },
  });
  now = 1000;
  realNow = performance.now;
  performance.now = () => now;
});
afterEach(() => {
  performance.now = realNow;
  for (const name of [...windowEvents, 'document']) delete globalThis[name];
});

describe('captura do mouse', () => {
  it('avisa quando o jogador solta o mouse, mas não quando o jogo solta', () => {
    let isWanted = true;
    let lost = 0;
    const lock = new PointerLock(canvas);
    lock.listen({ isWanted: () => isWanted, onLost: () => lost++ });
    lock.request();
    assert.equal(lock.isActive, true);
    document.exitPointerLock();
    assert.equal(lost, 1);
    lock.request();
    isWanted = false;
    lock.release();
    assert.equal(lost, 1);
    lock.request();
    assert.equal(lock.isActive, false, 'se ninguém quer mais o mouse, solta na hora');
  });

  it('ignora o mouse logo depois da captura', () => {
    const lock = new PointerLock(canvas);
    lock.listen({ isWanted: () => true, onLost() {} });
    assert.equal(lock.canLook, false);
    lock.request();
    assert.equal(lock.canLook, false);
    now += 100;
    assert.equal(lock.canLook, true);
  });

  for (const [how, refuse] of [
    [
      'com erro',
      () => {
        throw new Error('não');
      },
    ],
    ['com aviso', () => fire(document, 'pointerlockerror')],
    ['com promessa', () => Promise.reject(new Error('não'))],
  ]) {
    it(`se o navegador recusar ${how}, o mouse vale solto`, async () => {
      const lock = new PointerLock(canvas);
      lock.listen({ isWanted: () => true, onLost: () => assert.fail('não deve pausar') });
      canvas.requestPointerLock = refuse;
      lock.request();
      await null;
      await null;
      assert.equal(lock.isRefused, true);
      assert.equal(lock.canLook, true);
    });
  }
});

describe('teclas e mouse', () => {
  let game;
  let screens;
  let bag;
  let hud;

  beforeEach(() => {
    game = createSimulation(1);
    game.camera = new Camera(game);
    const calls = [];
    screens = { isPlaying: true, calls };
    for (const name of ['openBag', 'play', 'pause']) screens[name] = () => calls.push(name);
    bag = { isOpen: false };
    hud = { names: 0, showItemName: () => hud.names++ };
    const pointerLock = new PointerLock(canvas);
    pointerLock.listen({ isWanted: () => true, onLost() {} });
    pointerLock.request();
    now += 1000;
    new Controls({ canvas, game, screens, bag, hud, pointerLock });
  });
  const press = (code, fields) => fire(globalThis, 'keydown', { code, ...fields });

  it('guarda as teclas apertadas e solta tudo quando a janela perde o foco', () => {
    press('KeyW');
    assert.equal(game.input.forward, 1);
    fire(globalThis, 'keyup', { code: 'KeyW' });
    assert.equal(game.input.forward, 0);
    press('KeyW');
    fire(globalThis, 'blur');
    assert.equal(game.input.forward, 0);
  });

  it('com Ctrl ou com o jogo parado, a tecla não é do jogo', () => {
    press('KeyR', { ctrlKey: true });
    screens.isPlaying = false;
    press('KeyR');
    assert.equal(game.ragdoll.isActive, false);
  });

  it('segurar R não fica ligando e desligando; morto, R não faz nada', () => {
    press('KeyR');
    press('KeyR', { repeat: true });
    assert.equal(game.ragdoll.isActive, true);
    press('KeyR');
    assert.equal(game.ragdoll.isActive, false);
    game.survival.deadFor = 1;
    press('KeyR');
    assert.equal(game.ragdoll.isActive, false);
  });

  it('números e roda escolhem o item e mostram o nome', () => {
    game.inventory.give(LOG);
    game.inventory.give(PLANK);
    press('Digit0');
    assert.equal(game.inventory.selected, 9);
    fire(globalThis, 'wheel', { deltaY: 1 });
    assert.equal(game.inventory.selected, 0);
    fire(globalThis, 'wheel', { deltaY: -1 });
    assert.equal(game.inventory.selected, 9);
    assert.equal(hud.names, 3);
  });

  it('dois toques rápidos no espaço voam, só no modo livre', () => {
    const tapTwice = (gap) => {
      game.clock.advance(5);
      press('Space');
      game.clock.advance(gap);
      press('Space');
      return game.player.isFlying;
    };
    assert.equal(tapTwice(0.2), false);
    game.options.values.inf = true;
    assert.equal(tapTwice(0.5), false);
    assert.equal(tapTwice(0.2), true);
    assert.equal(tapTwice(0.2), false);
  });

  it('o mouse gira o olhar, com limite para cima e sem saltos falsos', () => {
    const { player } = game;
    fire(globalThis, 'mousemove', { movementX: 100, movementY: 0 });
    assert.ok(Math.abs(player.yaw + 0.23) < 1e-9);
    fire(globalThis, 'mousemove', { movementX: 500, movementY: 0 });
    assert.ok(Math.abs(player.yaw + 0.23) < 1e-9);
    for (let i = 0; i < 9; i++) fire(globalThis, 'mousemove', { movementX: 0, movementY: -250 });
    assert.equal(player.pitch, 1.55);
  });

  it('E abre e fecha a mochila; Esc pausa', () => {
    press('KeyE');
    screens.isPlaying = false;
    bag.isOpen = true;
    press('KeyE');
    press('Escape');
    bag.isOpen = false;
    press('Escape');
    assert.deepEqual(screens.calls, ['openBag', 'play', 'pause']);
  });
});
