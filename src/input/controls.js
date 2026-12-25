/** Transforma teclas e mouse em ações do jogo. */
import { clamp } from '../core/math.js';

const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;
/** Quanto o olhar gira a cada ponto que o mouse anda. */
const TURN_PER_PIXEL = 0.0023;
/** Alguns navegadores às vezes mandam saltos enormes; acima disto o movimento é ignorado. */
const GLITCH = 400;
const MAX_MOVE = 250;
const MAX_PITCH = 1.55;
/** Dois toques no espaço mais rápidos que isto ligam ou desligam o voo. */
const DOUBLE_TAP_SECONDS = 0.32;
const LONG_AGO = -9;
/** Teclas que o navegador usaria para outra coisa, como rolar a página. */
const GAME_KEYS = /^(Space|Arrow|Digit|Key|Tab|Shift|Slash|Quote)/;

/** Escuta o teclado e o mouse. */
export class Controls {
  #lastJump = LONG_AGO;

  /** O que cada tecla faz quando é apertada; andar e pular são lidos em `InputState`. */
  #actions = {
    KeyF: () => this.game.survival.eat(),
    KeyQ: () => this.game.hands.throwBlock(),
    KeyR: () => this.#toggleRagdoll(),
    KeyV: () => this.game.camera.toggleView(),
    Space: () => this.#checkDoubleTap(),
  };

  /** Liga as teclas e o mouse ao jogo e às telas. */
  constructor({ canvas, game, screens, bag, hud, pointerLock }) {
    this.game = game;
    this.screens = screens;
    this.bag = bag;
    this.hud = hud;
    this.pointerLock = pointerLock;
    const { input } = game;
    canvas.addEventListener('mousedown', (event) => this.#pressButton(event));
    addEventListener('mouseup', ({ button }) => {
      if (button === LEFT_BUTTON) input.leftButton = false;
      if (button === RIGHT_BUTTON) input.rightButton = false;
    });
    addEventListener('mousemove', (event) => this.#look(event));
    addEventListener('contextmenu', (event) => event.preventDefault());
    addEventListener('wheel', (event) => this.#scroll(event), { passive: true });
    addEventListener('keydown', (event) => this.#pressKey(event));
    addEventListener('keyup', ({ code }) => (input.keys[code] = false));
    addEventListener('blur', () => input.clear());
  }

  /** Gira o olhar. */
  #look({ movementX, movementY }) {
    if (!this.screens.isPlaying || !this.pointerLock.canLook) return;
    if (Math.abs(movementX) > GLITCH || Math.abs(movementY) > GLITCH) return;
    const { player, options } = this.game;
    const turn = TURN_PER_PIXEL * options.mouseSensitivity;
    player.yaw -= clamp(movementX, -MAX_MOVE, MAX_MOVE) * turn;
    const pitch = player.pitch - clamp(movementY, -MAX_MOVE, MAX_MOVE) * turn;
    player.pitch = clamp(pitch, -MAX_PITCH, MAX_PITCH);
  }

  /** Esquerdo quebra e bate; direito usa, coloca e agarra. */
  #pressButton({ button }) {
    if (!this.screens.isPlaying) return;
    const { input, hands, aim, ragdoll } = this.game;
    if (!this.pointerLock.isActive && this.pointerLock.isRefused) this.pointerLock.request();
    if (button === LEFT_BUTTON) {
      input.leftButton = true;
      hands.readyToHit();
    }
    if (button === RIGHT_BUTTON && !ragdoll.isActive) {
      input.rightButton = true;
      aim.update();
      hands.use();
    }
  }

  /** A roda do mouse passa pela barra rápida. */
  #scroll({ deltaY }) {
    if (!this.screens.isPlaying) return;
    this.#selectSlot(this.game.inventory.selected + (deltaY > 0 ? 1 : -1));
  }

  /** Escolhe um lugar da barra rápida e mostra o nome do item. */
  #selectSlot(slot) {
    this.game.inventory.select(slot);
    this.hud.showItemName();
  }

  /** Trata uma tecla apertada; com Ctrl, Alt ou Meta ela é do navegador. */
  #pressKey(event) {
    const { code, repeat } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (code === 'KeyE' && !repeat) {
      this.#toggleBag();
      return;
    }
    if (code === 'Escape') {
      if (this.screens.isPlaying || this.bag.isOpen) this.screens.pause();
      return;
    }
    if (!this.screens.isPlaying) return;
    if (GAME_KEYS.test(code)) event.preventDefault();
    this.game.input.keys[code] = true;
    if (repeat) return;
    // a tecla 1 é o primeiro lugar, e a 0 é o último
    if (code.startsWith('Digit')) this.#selectSlot((Number(code[5]) + 9) % 10);
    this.#actions[code]?.();
  }

  /** Abre ou fecha a mochila. */
  #toggleBag() {
    if (this.screens.isPlaying) this.screens.openBag();
    else if (this.bag.isOpen) this.screens.play();
  }

  /** Amolece o corpo ou levanta. */
  #toggleRagdoll() {
    const { ragdoll, survival } = this.game;
    if (survival.isDead) return;
    if (ragdoll.isActive) ragdoll.stop();
    else ragdoll.start();
  }

  /** No modo livre, dois toques seguidos no espaço começam ou param o voo. */
  #checkDoubleTap() {
    const { options, ragdoll, clock, player } = this.game;
    const isDoubleTap = clock.time - this.#lastJump < DOUBLE_TAP_SECONDS;
    if (!options.freeMode || ragdoll.isActive || !isDoubleTap) {
      this.#lastJump = clock.time;
      return;
    }
    player.isFlying = !player.isFlying;
    player.vy = 0;
    this.#lastJump = LONG_AGO;
  }
}
