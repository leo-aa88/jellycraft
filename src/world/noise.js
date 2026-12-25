/**
 * Sorteios que dependem só do lugar e da semente do mundo.
 *
 * É isso que faz o mesmo mundo nascer sempre igual. Mudar qualquer conta aqui estraga mundos salvos.
 */
import { lerp } from '../core/math.js';

/** Suaviza a passagem de um ponto a outro, para não haver degraus. */
const ease = (t) => t * t * (3 - 2 * t);

/** Gera os sorteios de um mundo. `layer` escolhe sorteios diferentes para o mesmo lugar. */
export class Noise {
  /** Recebe a semente: o número que define o mundo inteiro. */
  constructor(seed) {
    this.seed = seed;
  }

  /** Sorteio de 0 a 1 para uma coluna do mundo. */
  at2(x, z, layer = 0) {
    let hash =
      Math.imul(x | 0, 374761393) ^
      Math.imul(z | 0, 668265263) ^
      Math.imul((this.seed + layer) | 0, 1274126177);
    hash = Math.imul(hash ^ (hash >>> 13), 1103515245);
    hash ^= hash >>> 16;
    return (hash >>> 0) / 4294967296;
  }

  /** Sorteio de 0 a 1 para um bloco do mundo. */
  at3(x, y, z, layer = 0) {
    return this.at2(x + Math.imul(y, 7919), z - Math.imul(y, 104729), layer);
  }

  /** Sorteio que muda aos poucos pelo mapa, formando morros e manchas. */
  smooth2(x, z, layer) {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const u = ease(x - x0);
    const v = ease(z - z0);
    return lerp(
      lerp(this.at2(x0, z0, layer), this.at2(x0 + 1, z0, layer), u),
      lerp(this.at2(x0, z0 + 1, layer), this.at2(x0 + 1, z0 + 1, layer), u),
      v,
    );
  }

  /** O mesmo que `smooth2`, também para cima e para baixo; é usado nas cavernas. */
  smooth3(x, y, z, layer) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const u = ease(x - x0);
    const w = ease(y - y0);
    const v = ease(z - z0);
    const floor = (k) =>
      lerp(
        lerp(this.at3(x0, y0 + k, z0, layer), this.at3(x0 + 1, y0 + k, z0, layer), u),
        lerp(this.at3(x0, y0 + k, z0 + 1, layer), this.at3(x0 + 1, y0 + k, z0 + 1, layer), u),
        v,
      );
    return lerp(floor(0), floor(1), w);
  }
}
