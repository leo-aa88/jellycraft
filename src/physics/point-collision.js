/** Move pontos pelo mundo sem deixá-los atravessar blocos. */
import { clamp } from '../core/math.js';

/** Ordem em que as direções são testadas: primeiro a altura, para pousar antes de bater de lado. */
const AXIS_ORDER = [1, 0, 2];
/** Quantas batidas podem mexer na gelatina em cada passo; mais que isso pesaria demais. */
const MAX_IMPACTS = 14;

/** Marca, no resultado de `movePoint`, que o ponto bateu no chão ou no teto. */
export const HIT_VERTICAL = 2;

/** Cuida das batidas entre pontos e blocos. */
export class PointCollision {
  #impacts = 0;

  /** Usa o mundo para achar os blocos e o campo de gelatina para fazê-los balançar. */
  constructor(world, field) {
    this.world = world;
    this.field = field;
  }

  /** Começa um novo passo da física. */
  startStep() {
    this.#impacts = 0;
  }

  /**
   * Move o ponto que começa na posição `i` da lista `position`.
   * `bounce` é quanto ele quica e `friction` quanto ele freia ao encostar.
   * Devolve em que direções bateu, somadas: 1 dos lados (x), 2 em cima ou embaixo, 4 dos lados (z).
   */
  movePoint(position, velocity, i, dt, radius, bounce, friction) {
    const { world } = this;
    const X = position;
    if (world.isSolid(Math.floor(X[i]), Math.floor(X[i + 1]), Math.floor(X[i + 2]))) {
      // preso dentro de um bloco: sobe devagar até sair
      X[i + 1] += Math.min(0.12, 8 * dt);
      velocity[i + 1] = Math.max(velocity[i + 1], 1);
      return HIT_VERTICAL;
    }
    let hits = 0;
    for (const axis of AXIS_ORDER) {
      const at = i + axis;
      const distance = clamp(velocity[at] * dt, -0.8, 0.8);
      if (!distance) continue;
      const side = distance > 0 ? 1 : -1;
      const next = X[at] + distance;
      const edge = Math.floor(next + side * radius);
      const block = [Math.floor(X[i]), Math.floor(X[i + 1]), Math.floor(X[i + 2])];
      block[axis] = edge;
      if (!world.isSolid(block[0], block[1], block[2])) {
        X[at] = next;
        continue;
      }
      if (side > 0) X[at] = Math.min(X[at], Math.max(edge - radius - 0.001, X[at] - 0.05));
      else X[at] = Math.max(X[at], Math.min(edge + 1 + radius + 0.001, X[at] + 0.05));
      const speed = Math.abs(velocity[at]);
      velocity[at] = speed > 1.2 ? -velocity[at] * bounce : 0;
      const slowdown = Math.exp(-friction * dt);
      for (let other = 0; other < 3; other++) if (other !== axis) velocity[i + other] *= slowdown;
      hits |= 1 << axis;
      if (speed > 4) this.#shakeBlock(block, axis, side, speed);
    }
    return hits;
  }

  /** Faz balançar o bloco que levou a batida. */
  #shakeBlock(block, axis, side, speed) {
    if (this.#impacts++ > MAX_IMPACTS) return;
    const force = [0, 0, 0];
    force[axis] = side * Math.min(speed * 0.22, 3);
    this.field.push([block[0] + 0.5, block[1] + 0.5, block[2] + 0.5], force, 1.7);
  }
}
