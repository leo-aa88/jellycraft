/** Faz a água do mar escorrer para os buracos que abrem ao lado dela. */
import { AIR, WATER } from '../content/blocks.js';
import { SEA_LEVEL } from './coords.js';

/** De onde a água pode vir: dos lados ou de cima. */
const SOURCES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, 1, 0],
];
/** Para onde ela vai: para os lados ou para baixo. */
const DESTINATIONS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, -1, 0],
];
const FIRST_DELAY = 0.12;
const NEXT_DELAY = 0.15;
const PLACES_PER_STEP = 6;
/** Com mais lugares que isto na fila, a água para de avançar. */
const MAX_WAITING = 300;

/** Guarda a fila de lugares que a água vai ocupar. */
export class WaterFlow {
  #waiting = [];

  /** Recebe o mundo onde a água corre. */
  constructor(world) {
    this.world = world;
  }

  /** Um bloco mudou: se ficou vazio ao lado da água, ela vem. */
  blockChanged({ x, y, z, id }) {
    if (id !== AIR) return;
    const nearWater = SOURCES.some(
      ([dx, dy, dz]) => this.world.getBlock(x + dx, y + dy, z + dz) === WATER,
    );
    if (nearWater) this.#waiting.push({ x, y, z, delay: FIRST_DELAY });
  }

  /** Enche os lugares cuja hora chegou e continua pelos vizinhos vazios. */
  step(dt) {
    const waiting = this.#waiting;
    for (let n = Math.min(waiting.length, PLACES_PER_STEP); n > 0; n--) {
      const place = waiting.shift();
      place.delay -= dt;
      if (place.delay > 0) {
        waiting.push(place);
        continue;
      }
      const { x, y, z } = place;
      if (y > SEA_LEVEL || this.world.getBlock(x, y, z) !== AIR) continue;
      if (waiting.length > MAX_WAITING) continue;
      this.world.setBlock(x, y, z, WATER);
      this.#spread(x, y, z);
    }
  }

  /** Põe na fila os vizinhos vazios de um lugar que acabou de encher. */
  #spread(x, y, z) {
    for (const [dx, dy, dz] of DESTINATIONS) {
      if (this.world.getBlock(x + dx, y + dy, z + dz) !== AIR) continue;
      this.#waiting.push({ x: x + dx, y: y + dy, z: z + dz, delay: NEXT_DELAY });
    }
  }

  /** Esquece a fila, ao começar outro mundo. */
  clear() {
    this.#waiting.length = 0;
  }
}
