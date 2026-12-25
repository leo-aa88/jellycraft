/** Troca entre as três telas: jogo, mochila e menu. */
import { WORKBENCH_SIZE } from '../inventory/crafting-grid.js';
import { byId, setShown } from './dom.js';

/** Dicas da primeira partida: texto e quantos milésimos de segundo depois de começar. */
const TIPS = [
  ['Tudo aqui é mole. Aperte R para virar ragdoll!', 600],
  ['Bloco sem nada embaixo cai. Cuidado com o que está em cima de você!', 5200],
  ['À noite aparecem criaturas perigosas. Junte material e faça um abrigo.', 10000],
];

/** Sabe que tela está aberta e o que fazer ao trocar. */
export class Screens {
  /** O jogo está rolando; falso no menu e na mochila. */
  isPlaying = false;
  #menu = byId('menu');
  #hud = byId('hud');
  #playButton = byId('play');

  /** Recebe a partida e o que precisa ser avisado quando a tela muda. */
  constructor({ game, bag, toast, synth, pointerLock, saveGame }) {
    this.game = game;
    this.bag = bag;
    this.toast = toast;
    this.synth = synth;
    this.pointerLock = pointerLock;
    this.saveGame = saveGame;
    byId('closeBag').onclick = () => this.play();
  }

  /** Salva quando o jogador troca de aba ou fecha a página. */
  watchPage() {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.saveGame.store(this.game);
      if (this.isPlaying) this.pause();
    });
    addEventListener('pagehide', () => this.saveGame.store(this.game));
  }

  /** Começa ou volta a jogar. */
  play() {
    const { game } = this;
    game.craftingGrid.returnItems();
    // o navegador só libera o som depois de um clique, e este é o primeiro
    this.synth.start(game.options.volume);
    this.isPlaying = true;
    setShown(this.#menu, false);
    this.bag.close();
    setShown(this.#hud, true);
    game.input.clear();
    game.inventory.refresh();
    this.pointerLock.request();
    document.activeElement?.blur();
    if (!this.saveGame.hasPlayed) this.#showTips();
    this.saveGame.hasPlayed = true;
  }

  /** Agenda as dicas; elas não aparecem com o jogo parado. */
  #showTips() {
    for (const [text, delay] of TIPS) {
      setTimeout(() => this.isPlaying && this.toast.show(text), delay);
    }
  }

  /** Para o jogo, salva e mostra o menu. */
  pause() {
    const { game } = this;
    game.craftingGrid.returnItems();
    this.isPlaying = false;
    game.input.clear();
    setShown(this.#hud, false);
    this.bag.close();
    setShown(this.#menu, true);
    this.#playButton.textContent = 'Continuar';
    this.saveGame.store(game);
    this.pointerLock.release();
  }

  /** Abre a mochila com a grade pequena. */
  openBag() {
    this.#openBag(2);
  }

  /** Abre a mochila com a grade da bancada. */
  openWorkbench() {
    this.#openBag(WORKBENCH_SIZE);
  }

  /** Abre a mochila; o mundo fica parado enquanto isso. */
  #openBag(gridSize) {
    const { game } = this;
    game.craftingGrid.size = gridSize;
    game.goals.update();
    this.isPlaying = false;
    game.input.clear();
    this.bag.open();
    this.pointerLock.release();
  }
}
