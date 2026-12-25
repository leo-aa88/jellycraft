/** Avisos entre partes do jogo que não precisam se conhecer. */

/**
 * Quadro de avisos. Uma parte avisa que algo aconteceu e as interessadas reagem.
 * Todas reagem na hora, na ordem em que se inscreveram: o resultado do jogo depende disso.
 */
export class Events {
  #listeners = new Map();

  /** Chama `listener` sempre que o aviso `name` acontecer. */
  on(name, listener) {
    const list = this.#listeners.get(name) ?? [];
    list.push(listener);
    this.#listeners.set(name, list);
  }

  /** Avisa todos os inscritos, passando os detalhes do que aconteceu. */
  emit(name, detail) {
    const list = this.#listeners.get(name);
    if (!list) return;
    for (const listener of list) listener(detail);
  }
}
