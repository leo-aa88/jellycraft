/** Cores e avisos que cobrem a tela: dano, seiva, água e corpo mole. */
import { byId, setShown } from './dom.js';

const FLASH_MS = 120;

/** Liga e desliga os efeitos. */
export class ScreenEffects {
  #hurt = byId('ow');
  #sap = byId('sap');
  #water = byId('water');
  #limpHelp = byId('rag');

  /** Pisca vermelho quando o jogador se machuca. */
  flashHurt() {
    this.#hurt.style.opacity = 0.55;
    setTimeout(() => (this.#hurt.style.opacity = 0), FLASH_MS);
  }

  /** Suja a tela de seiva, ou limpa. */
  showSap(isShown) {
    this.#sap.style.opacity = isShown ? 0.75 : 0;
  }

  /** Deixa a tela azul com a cabeça dentro da água. */
  showWater(isShown) {
    this.#water.style.opacity = isShown ? 1 : 0;
  }

  /** Explica as teclas de quem está com o corpo mole. */
  showLimpHelp(isShown) {
    setShown(this.#limpHelp, isShown);
  }
}
