/** O laço principal: a cada quadro, avança a partida, desenha e atualiza a tela. */
import { lookAround, stepGame, stepIdle } from './game/simulation.js';

/** Se um quadro demorar mais que isto, o jogo anda mais devagar em vez de dar um salto. */
const MAX_FRAME_SECONDS = 0.05;
const MIN_FRAME_SECONDS = 0.001;
const SECONDS_BETWEEN_SAVES = 12;
const SECONDS_BETWEEN_STATUS = 0.3;
/** Milésimos de segundo por quadro para preparar o mundo: menos durante o jogo, para não travar. */
const PLAYING_LOAD_BUDGET = 6;
const MENU_LOAD_BUDGET = 12;

/** Faz tudo acontecer na ordem certa. */
export class GameLoop {
  /** Quadros por segundo, em média. */
  fps = 60;
  #lastFrame = 0;
  #sinceSave = 0;
  #untilStatus = 0;

  /** `ui` junta as partes da tela que mudam a cada quadro. */
  constructor({ game, screens, saveGame, chunkLoader, renderer, music, ui }) {
    this.game = game;
    this.screens = screens;
    this.saveGame = saveGame;
    this.chunkLoader = chunkLoader;
    this.renderer = renderer;
    this.music = music;
    this.ui = ui;
  }

  /** Começa; o navegador chama `#frame` cada vez que a tela pode ser redesenhada. */
  start() {
    this.#lastFrame = performance.now();
    requestAnimationFrame(this.#frame);
  }

  /** Um quadro. */
  #frame = (now) => {
    requestAnimationFrame(this.#frame);
    const elapsed = Math.min((now - this.#lastFrame) / 1000, MAX_FRAME_SECONDS);
    const dt = elapsed <= 0 ? MIN_FRAME_SECONDS : elapsed;
    this.#lastFrame = now;
    this.fps += (1 / dt - this.fps) * 0.05;

    const { isPlaying } = this.screens;
    this.chunkLoader.update(this.game.player, isPlaying ? PLAYING_LOAD_BUDGET : MENU_LOAD_BUDGET);
    if (isPlaying) this.#play(dt);
    else this.#wait(dt);
    this.renderer.render(dt, this.screens.isPlaying);
    this.ui.effects.showWater(this.renderer.isUnderwater);
  };

  /** Avança a partida e atualiza a tela. */
  #play(dt) {
    const { game, ui } = this;
    stepGame(game, dt);
    ui.bossBar.update(game);
    this.music.update(game.dayCycle.daylight);
    game.spawner.step(dt);
    this.#saveSometimes(dt);
    this.#updateStatus(dt);
    ui.miningRing.update(game);
  }

  /** Grava de tempos em tempos, mas nunca com blocos no ar. */
  #saveSometimes(dt) {
    this.#sinceSave += dt;
    if (this.#sinceSave <= SECONDS_BETWEEN_SAVES || !this.game.fallingBlocks.isIdle) return;
    this.#sinceSave = 0;
    if (this.saveGame.isDirty) this.saveGame.store(this.game);
  }

  /** Textos e objetivos não precisam mudar a cada quadro. */
  #updateStatus(dt) {
    this.#untilStatus -= dt;
    if (this.#untilStatus >= 0) return;
    this.#untilStatus = SECONDS_BETWEEN_STATUS;
    this.ui.infoPanel.update(this.game, this.fps);
    this.ui.hud.drawStats();
    this.game.goals.update();
  }

  /** Jogo parado: menu ou mochila. */
  #wait(dt) {
    stepIdle(this.game, dt);
    if (this.saveGame.isFirstVisit) lookAround(this.game, dt);
  }
}
