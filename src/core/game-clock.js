/** Relógio do jogo: conta os segundos de animação, inclusive com o menu aberto. */
export class GameClock {
  time = 0;

  /** Avança o relógio. */
  advance(seconds) {
    this.time += seconds;
  }
}
