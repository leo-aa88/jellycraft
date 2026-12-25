/**
 * Faz o terreno balançar.
 *
 * Em volta do jogador, cada canto de bloco é um pesinho ligado aos vizinhos por molas. Empurrar um
 * canto puxa os outros, e o empurrão se espalha como em uma gelatina.
 */
import { AIR } from '../content/blocks.js';
import { positiveModulo } from '../core/math.js';
import { FIELD_SIZE, WOBBLE } from './constants.js';

const { x: WIDTH, y: HEIGHT, z: DEPTH } = FIELD_SIZE;
const NODES = WIDTH * HEIGHT * DEPTH;
const SPRING = 165;
/** O mais longe que um canto pode sair do lugar, em blocos. */
const MAX_STRETCH = 0.62;
/** Por quantos segundos continuar as contas depois de um empurrão. */
const AWAKE_SECONDS = 6;
const FAR_AWAY = -1e6;

/** Soma em `out` o balanço que o mundo tem mesmo parado. */
export function addIdleWobble(x, y, z, softness, time, out) {
  const size = WOBBLE.strength * softness;
  const { x: a, y: b, z: c } = WOBBLE;
  out[0] += size * Math.sin(time * a.speed + y * a.first + z * a.second);
  out[1] += size * Math.sin(time * b.speed + x * b.first + z * b.second);
  out[2] += size * Math.sin(time * c.speed + y * c.first + x * c.second);
}

/** Campo de pesinhos e molas que acompanha o jogador. */
export class JellyField {
  /** Quanto cada canto saiu do lugar; o quarto número só existe porque a placa de vídeo pede. */
  displacement = new Float32Array(NODES * 4);
  velocity = new Float32Array(NODES * 3);
  /** Canto do mundo onde o campo começa. */
  origin = [0, FAR_AWAY, 0];
  /** Quantos blocos encostam em cada canto; zero quer dizer que não há nada ali para balançar. */
  #contacts = new Uint8Array(NODES);
  #awakeFor = 0;
  #columns = new Int32Array(WIDTH);

  /** Usa o mundo para saber onde há blocos, e as opções para saber a moleza. */
  constructor(world, options, clock) {
    this.world = world;
    this.options = options;
    this.clock = clock;
  }

  /** O campo se mexeu há pouco tempo. */
  get isAwake() {
    return this.#awakeFor > 0;
  }

  /** Mantém as contas ligadas por este tempo. */
  wakeFor(seconds) {
    this.#awakeFor = seconds;
  }

  /** Esquece onde estava; na próxima vez o campo inteiro é refeito. */
  reset() {
    this.origin[1] = FAR_AWAY;
  }

  /** Lugar de um canto nas listas. O campo dá a volta, para andar sem copiar tudo. */
  #index(x, y, z) {
    return (
      (positiveModulo(y, HEIGHT) * DEPTH + positiveModulo(z, DEPTH)) * WIDTH +
      positiveModulo(x, WIDTH)
    );
  }

  /** Diz se um canto está dentro do campo. */
  contains(x, y, z) {
    const { origin } = this;
    return (
      x >= origin[0] &&
      y >= origin[1] &&
      z >= origin[2] &&
      x < origin[0] + WIDTH &&
      y < origin[1] + HEIGHT &&
      z < origin[2] + DEPTH
    );
  }

  /** Conta de novo os blocos que encostam em um canto. */
  #countContacts(x, y, z) {
    if (!this.contains(x, y, z)) return;
    let count = 0;
    for (let i = 0; i < 8; i++) {
      if (this.world.getBlock(x - (i & 1), y - ((i >> 1) & 1), z - (i >> 2)) !== AIR) count++;
    }
    const index = this.#index(x, y, z);
    this.#contacts[index] = count;
    if (!count) this.#rest(index);
  }

  /** Põe um canto de volta no lugar, parado. */
  #rest(index) {
    this.displacement.fill(0, index * 4, index * 4 + 3);
    this.velocity.fill(0, index * 3, index * 3 + 3);
  }

  /** Prepara um canto que acabou de entrar no campo. */
  #enter(x, y, z) {
    this.#rest(this.#index(x, y, z));
    this.#countContacts(x, y, z);
  }

  /** Atualiza os oito cantos de um bloco que mudou. */
  refreshBlock(x, y, z) {
    for (let i = 0; i < 8; i++) this.#countContacts(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2));
  }

  /** Leva o campo junto com o jogador. */
  follow(x, y, z) {
    const { origin } = this;
    const size = [WIDTH, HEIGHT, DEPTH];
    const target = [
      Math.floor(x) - WIDTH / 2,
      Math.floor(y) - HEIGHT / 2,
      Math.floor(z) - DEPTH / 2,
    ];
    const distance = target.reduce((sum, value, i) => sum + Math.abs(value - origin[i]), 0);
    if (distance > 14) {
      this.#moveTo(target);
      return;
    }
    // passos curtos: só entra uma fatia nova de cada vez
    for (let axis = 0; axis < 3; axis++) {
      for (let steps = 0; steps < 3 && Math.abs(target[axis] - origin[axis]) > 2; steps++) {
        this.#shift(axis, Math.sign(target[axis] - origin[axis]), size);
      }
    }
  }

  /** Refaz o campo inteiro em outro lugar. */
  #moveTo(target) {
    for (let axis = 0; axis < 3; axis++) this.origin[axis] = target[axis];
    const [x0, y0, z0] = this.origin;
    for (let y = 0; y < HEIGHT; y++) {
      for (let z = 0; z < DEPTH; z++) {
        for (let x = 0; x < WIDTH; x++) this.#enter(x0 + x, y0 + y, z0 + z);
      }
    }
  }

  /** Anda um bloco em uma direção e prepara a fatia que entrou. */
  #shift(axis, step, size) {
    const { origin } = this;
    origin[axis] += step;
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const node = [0, 0, 0];
    node[axis] = step > 0 ? origin[axis] + size[axis] - 1 : origin[axis];
    for (let i = 0; i < size[u]; i++) {
      for (let j = 0; j < size[v]; j++) {
        node[u] = origin[u] + i;
        node[v] = origin[v] + j;
        this.#enter(node[0], node[1], node[2]);
      }
    }
  }

  /** Avança o balanço: as molas puxam, os cantos andam e tudo perde força aos poucos. */
  step(dt) {
    if (this.#awakeFor <= 0) return;
    this.#awakeFor -= dt;
    this.#pullSprings(dt);
    this.#moveNodes(dt);
  }

  /** Calcula a força das molas em cada canto. Roda para milhares de cantos: nada de criar listas. */
  #pullSprings(dt) {
    const D = this.displacement;
    const V = this.velocity;
    const contacts = this.#contacts;
    const [x0, y0, z0] = this.origin;
    const columns = this.#columns;
    const damping = Math.exp(-2.3 * dt);
    const spring = SPRING * dt;
    const layer = DEPTH * WIDTH;
    for (let i = 0; i < WIDTH; i++) columns[i] = positiveModulo(x0 + i, WIDTH);
    for (let y = 1; y < HEIGHT - 1; y++) {
      const here = positiveModulo(y0 + y, HEIGHT) * layer;
      const above = positiveModulo(y0 + y + 1, HEIGHT) * layer;
      const below = positiveModulo(y0 + y - 1, HEIGHT) * layer;
      for (let z = 1; z < DEPTH - 1; z++) {
        const row = positiveModulo(z0 + z, DEPTH) * WIDTH;
        const nextRow = positiveModulo(z0 + z + 1, DEPTH) * WIDTH;
        const previousRow = positiveModulo(z0 + z - 1, DEPTH) * WIDTH;
        for (let x = 1; x < WIDTH - 1; x++) {
          const column = columns[x];
          const i = here + row + column;
          const touching = contacts[i];
          if (!touching) continue;
          const p = i * 4;
          const dx = D[p];
          const dy = D[p + 1];
          const dz = D[p + 2];
          let ax = 0;
          let ay = 0;
          let az = 0;
          let j;
          // cada vizinho que existe puxa este canto para perto dele
          if (contacts[(j = here + row + columns[x + 1])]) {
            j *= 4;
            ax += D[j] - dx;
            ay += D[j + 1] - dy;
            az += D[j + 2] - dz;
          }
          if (contacts[(j = here + row + columns[x - 1])]) {
            j *= 4;
            ax += D[j] - dx;
            ay += D[j + 1] - dy;
            az += D[j + 2] - dz;
          }
          if (contacts[(j = here + nextRow + column)]) {
            j *= 4;
            ax += D[j] - dx;
            ay += D[j + 1] - dy;
            az += D[j + 2] - dz;
          }
          if (contacts[(j = here + previousRow + column)]) {
            j *= 4;
            ax += D[j] - dx;
            ay += D[j + 1] - dy;
            az += D[j + 2] - dz;
          }
          if (contacts[(j = above + row + column)]) {
            j *= 4;
            ax += D[j] - dx;
            ay += D[j + 1] - dy;
            az += D[j + 2] - dz;
          }
          if (contacts[(j = below + row + column)]) {
            j *= 4;
            ax += D[j] - dx;
            ay += D[j + 1] - dy;
            az += D[j + 2] - dz;
          }
          // quanto mais blocos em volta, mais firme o canto fica no lugar
          const firmness = (26 + touching * 12) * dt;
          const q = i * 3;
          V[q] = (V[q] + ax * spring - dx * firmness) * damping;
          V[q + 1] = (V[q + 1] + ay * spring - dy * firmness) * damping;
          V[q + 2] = (V[q + 2] + az * spring - dz * firmness) * damping;
        }
      }
    }
  }

  /** Move os cantos; quem chega ao limite bate e volta fraquinho. */
  #moveNodes(dt) {
    const D = this.displacement;
    const V = this.velocity;
    const contacts = this.#contacts;
    for (let i = 0, p = 0, q = 0; i < NODES; i++, p += 4, q += 3) {
      if (!contacts[i]) continue;
      for (let axis = 0; axis < 3; axis++) {
        let moved = D[p + axis] + V[q + axis] * dt;
        if (moved > MAX_STRETCH) {
          moved = MAX_STRETCH;
          V[q + axis] *= -0.3;
        } else if (moved < -MAX_STRETCH) {
          moved = -MAX_STRETCH;
          V[q + axis] *= -0.3;
        }
        D[p + axis] = moved;
      }
    }
  }

  /**
   * Empurra a gelatina em volta de um ponto; quanto mais longe, mais fraco.
   * `burst` empurra para fora do ponto (ou para dentro, se for negativo).
   */
  push([x, y, z], [forceX, forceY, forceZ], radius, burst = 0) {
    this.#awakeFor = AWAKE_SECONDS;
    const V = this.velocity;
    const radiusSquared = radius * radius;
    for (let Y = Math.ceil(y - radius); Y <= y + radius; Y++) {
      for (let Z = Math.ceil(z - radius); Z <= z + radius; Z++) {
        for (let X = Math.ceil(x - radius); X <= x + radius; X++) {
          if (!this.contains(X, Y, Z)) continue;
          const dx = X - x;
          const dy = Y - y;
          const dz = Z - z;
          const distanceSquared = dx * dx + dy * dy + dz * dz;
          if (distanceSquared >= radiusSquared) continue;
          const index = this.#index(X, Y, Z);
          if (!this.#contacts[index]) continue;
          let strength = 1 - distanceSquared / radiusSquared;
          strength = strength * strength * this.options.softness;
          const outward = (burst * strength) / (Math.sqrt(distanceSquared) + 0.3);
          const q = index * 3;
          V[q] += forceX * strength + dx * outward;
          V[q + 1] += forceY * strength + dy * outward;
          V[q + 2] += forceZ * strength + dz * outward;
        }
      }
    }
  }

  /** Faz um bloco recém-colocado nascer apertado e crescer até o tamanho certo. */
  squeezeBlock(x, y, z) {
    for (let i = 0; i < 8; i++) {
      const corner = [i & 1, (i >> 1) & 1, i >> 2];
      const node = [x + corner[0], y + corner[1], z + corner[2]];
      if (!this.contains(...node)) continue;
      const index = this.#index(...node);
      const amount = (Math.min(this.options.softness, 1.3) * (8 - this.#contacts[index])) / 7;
      for (let axis = 0; axis < 3; axis++) {
        const outward = corner[axis] - 0.5;
        this.displacement[index * 4 + axis] -= outward * 0.5 * amount;
        this.velocity[index * 3 + axis] += outward * 5 * amount;
      }
    }
  }

  /** Rapidez com que um canto está subindo; zero fora do campo. */
  risingSpeedAt(x, y, z) {
    return this.contains(x, y, z) ? this.velocity[this.#index(x, y, z) * 3 + 1] : 0;
  }

  /** Soma em `out` quanto um canto de bloco está fora do lugar. */
  addNodeOffset(x, y, z, out) {
    if (this.contains(x, y, z)) {
      const p = this.#index(x, y, z) * 4;
      out[0] += this.displacement[p];
      out[1] += this.displacement[p + 1];
      out[2] += this.displacement[p + 2];
    }
    addIdleWobble(x, y, z, this.options.softness, this.clock.time, out);
  }

  /** Quanto um ponto qualquer está fora do lugar: a média dos oito cantos em volta. */
  offsetAt(x, y, z) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const u = x - x0;
    const v = y - y0;
    const w = z - z0;
    const total = [0, 0, 0];
    const node = [0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const weight = (i & 1 ? u : 1 - u) * (i & 2 ? v : 1 - v) * (i & 4 ? w : 1 - w);
      if (weight < 1e-4) continue;
      node[0] = node[1] = node[2] = 0;
      this.addNodeOffset(x0 + (i & 1), y0 + ((i >> 1) & 1), z0 + (i >> 2), node);
      total[0] += node[0] * weight;
      total[1] += node[1] * weight;
      total[2] += node[2] * weight;
    }
    return total;
  }
}
