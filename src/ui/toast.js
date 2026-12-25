/** Aviso curto que aparece no alto da tela e some sozinho. */
import { byId } from './dom.js';

const SECONDS_ON_SCREEN = 3.2;

/** Mostra um aviso de cada vez; um novo toma o lugar do anterior. */
export class Toast {
  #element = byId('toast');
  #timer;

  /** Mostra um texto. */
  show(text) {
    this.#element.textContent = text;
    this.#element.style.opacity = 1;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => (this.#element.style.opacity = 0), SECONDS_ON_SCREEN * 1000);
  }
}
