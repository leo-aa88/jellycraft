/** O que o jogador está apertando agora. */
export class InputState {
  keys = {};
  leftButton = false;
  rightButton = false;

  /** Diz se alguma das teclas está apertada. */
  isDown(...codes) {
    return codes.some((code) => this.keys[code]);
  }

  /** Junta duas direções opostas em um número: 1, -1 ou 0. */
  #axis(positive, negative) {
    return (this.isDown(...positive) ? 1 : 0) - (this.isDown(...negative) ? 1 : 0);
  }

  /** 1 para a frente, -1 para trás. */
  get forward() {
    return this.#axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
  }
  /** 1 para a direita, -1 para a esquerda. */
  get sideways() {
    return this.#axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
  }
  /** Alguma tecla de andar está apertada, mesmo que se anulem. */
  get isWalking() {
    return this.isDown(
      ...['KeyW', 'KeyA', 'KeyS', 'KeyD'],
      ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
    );
  }
  /** Pular, nadar para cima ou se debater. */
  get jump() {
    return Boolean(this.keys.Space);
  }
  /** Agachar, ou descer voando. */
  get crouch() {
    return Boolean(this.keys.KeyC);
  }
  /** Correr. */
  get run() {
    return this.isDown('ShiftLeft', 'ShiftRight');
  }
  /** Voar mais rápido: só vale o Shift da esquerda. */
  get flyFast() {
    return Boolean(this.keys.ShiftLeft);
  }

  /** Solta tudo, por exemplo quando a janela perde o foco. */
  clear() {
    for (const code in this.keys) this.keys[code] = false;
    this.leftButton = false;
    this.rightButton = false;
  }
}
