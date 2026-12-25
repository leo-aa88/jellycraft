/** Corpo mole: um cubinho de gelatina, com oito cantos que se mexem quase soltos. */
import { random } from '../core/math.js';
import { rotate, uprightRotation } from '../core/quat.js';

export const CORNERS = 8;

/** Diz se um canto é de cima. A posição na lista diz o lado: `i & 1` é x, `i >> 1 & 1` é y, `i >> 2` é z. */
export const isTopCorner = (i) => ((i >> 1) & 1) === 1;

/** Guarda a forma e o movimento de um corpo. Quem faz as contas é `SoftBodyPhysics`. */
export class SoftBody {
  /** Posição e velocidade de cada canto: três números por canto. */
  positions = new Float32Array(CORNERS * 3);
  velocities = new Float32Array(CORNERS * 3);
  /** Forma do corpo em repouso, em volta do próprio centro. */
  restShape = new Float32Array(CORNERS * 3);
  rotation = [0, 0, 0, 1];
  averageVelocity = [0, 0, 0];
  age = 0;
  /** Maior que zero enquanto encosta no chão, ou acabou de encostar. */
  groundTime = 0;
  /** Quanto o desenho acompanha o balanço do chão. */
  wobbleOffset = [0, 0, 0];
  /** Quanto o corpo quica ao bater. */
  bounce = 0.4;
  /** Voa em vez de cair. */
  floats = false;
  /** Tenta ficar em pé, virado para `heading`. */
  staysUpright = false;
  heading = 0;
  /** Está rolando, então não tenta ficar em pé. */
  tumbles = false;
  /** Alguém está segurando. */
  isHeld = false;

  /**
   * Nasce parado em um lugar. `taper` deixa o topo mais fino que a base, e `heading` diz para onde
   * ele nasce virado.
   */
  constructor(x, y, z, size, { taper = 0, heading = null } = {}) {
    this.size = size;
    this.center = [x, y, z];
    if (heading !== null) this.rotation = uprightRotation(heading);
    for (let i = 0; i < CORNERS; i++) {
      const width = isTopCorner(i) ? 1 - taper : 1 + taper * 0.3;
      this.restShape[i * 3] = ((i & 1) - 0.5) * size * width;
      this.restShape[i * 3 + 1] = (((i >> 1) & 1) - 0.5) * size;
      this.restShape[i * 3 + 2] = ((i >> 2) - 0.5) * size * width;
    }
    for (let i = 0; i < CORNERS * 3; i += 3) {
      const corner = rotate(this.rotation, ...this.restShape.subarray(i, i + 3));
      for (let axis = 0; axis < 3; axis++) {
        this.positions[i + axis] = this.center[axis] + corner[axis];
      }
    }
  }

  /** Está no chão, ou acabou de sair dele. */
  get isOnGround() {
    return this.groundTime > 0;
  }

  /** Empurra o corpo inteiro; `spin` faz cada canto sair um pouco diferente. */
  kick(x, y, z, spin = 0) {
    for (let i = 0; i < CORNERS; i++) {
      this.velocities[i * 3] += x + random(-spin, spin);
      this.velocities[i * 3 + 1] += y + random(-spin, spin);
      this.velocities[i * 3 + 2] += z + random(-spin, spin);
    }
  }

  /** Empurra todos os cantos por igual. */
  push(x, y, z) {
    for (let i = 0; i < CORNERS * 3; i += 3) {
      this.velocities[i] += x;
      this.velocities[i + 1] += y;
      this.velocities[i + 2] += z;
    }
  }

  /** Empurra só os cantos de cima, para cima ou para baixo: o corpo achata ou estica. */
  pushTop(y) {
    for (let i = 0; i < CORNERS; i++) if (isTopCorner(i)) this.velocities[i * 3 + 1] += y;
  }
}
