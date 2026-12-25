/** Captura do mouse: esconde a seta e deixa o jogador girar sem ela bater na borda da tela. */

/** Logo depois da captura o navegador pode mandar um movimento falso; ele é ignorado. */
const SETTLE_MS = 90;

/** Pede, solta e acompanha a captura. O jogo também funciona se o navegador recusar. */
export class PointerLock {
  /** O navegador recusou; o mouse passa a valer mesmo solto. */
  isRefused = false;
  #isRequesting = false;
  #lockedAt = -1e4;

  /** `canvas` é o elemento que prende o mouse. */
  constructor(canvas) {
    this.canvas = canvas;
  }

  /** `isWanted` diz se o jogo quer o mouse agora; `onLost` é chamado se o jogador o soltar. */
  listen({ isWanted, onLost }) {
    document.addEventListener('pointerlockchange', () => {
      if (this.isActive) {
        this.#lockedAt = performance.now();
        this.#isRequesting = false;
        this.isRefused = false;
        if (!isWanted()) this.release();
      } else if (isWanted() && !this.isRefused && !this.#isRequesting) {
        onLost();
      }
    });
    document.addEventListener('pointerlockerror', () => this.#refuse());
  }

  /** O mouse está preso no jogo. */
  get isActive() {
    return Boolean(document.pointerLockElement);
  }

  /** Mexer o mouse deve girar o olhar. */
  get canLook() {
    if (this.#isRequesting) return false;
    if (!this.isActive && !this.isRefused) return false;
    return performance.now() - this.#lockedAt >= SETTLE_MS;
  }

  /** Pede a captura. Cada navegador responde de um jeito: com promessa, com aviso ou com erro. */
  request() {
    this.isRefused = false;
    this.#isRequesting = true;
    try {
      const answer = this.canvas.requestPointerLock();
      answer?.then?.(
        () => (this.#isRequesting = false),
        () => this.#refuse(),
      );
    } catch {
      this.#refuse();
    }
  }

  /** Segue o jogo sem a captura. */
  #refuse() {
    this.#isRequesting = false;
    this.isRefused = true;
  }

  /** Solta o mouse. */
  release() {
    if (this.isActive) document.exitPointerLock();
  }
}
