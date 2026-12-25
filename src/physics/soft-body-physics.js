/** Faz os corpos moles caírem, baterem e voltarem à forma. */
import { clamp, lerp } from '../core/math.js';
import { multiplyRotations, normalizeRotation, rotate, uprightRotation } from '../core/quat.js';
import { isNear } from '../core/vec3.js';
import { GRAVITY } from './constants.js';
import { HIT_VERTICAL } from './point-collision.js';
import { CORNERS } from './soft-body.js';

const NUMBERS = CORNERS * 3;
const MAX_SPEED = 38;
const ROTATION_PASSES = 4;
/** Quanto tempo o corpo ainda conta como "no chão" depois de encostar. */
const GROUND_SECONDS = 0.12;
/** O chão só balança com corpos a até esta distância do jogador. */
const PRESS_DISTANCE = 18;

/** Contas que valem para qualquer corpo mole. */
export class SoftBodyPhysics {
  /** Avisa `body:landed` `{ body }` quando um corpo cai no chão com força. */
  constructor({ world, field, collision, options, events }) {
    this.world = world;
    this.field = field;
    this.collision = collision;
    this.options = options;
    this.events = events;
  }

  /** Avança um corpo. `player` só serve para não balançar o chão longe de quem vê. */
  step(body, dt, player) {
    body.age += dt;
    measure(body);
    findRotation(body);
    const canStandUp = body.isOnGround || body.floats;
    if (body.staysUpright && canStandUp && !body.isHeld && !body.tumbles) standUp(body, dt);
    const hits = this.#moveCorners(body, dt);
    if (hits & HIT_VERTICAL) {
      if (!body.isOnGround && body.averageVelocity[1] < -5) {
        this.events.emit('body:landed', { body });
      }
      body.groundTime = GROUND_SECONDS;
    } else body.groundTime -= dt;
    this.#followGround(body, dt, player);
  }

  /** Puxa cada canto para a forma de repouso, aplica o peso e move. */
  #moveCorners(body, dt) {
    const { positions: X, velocities: V, restShape, center, averageVelocity } = body;
    const stiffness = (300 / Math.pow(this.options.softness, 0.6)) * dt;
    const damping = 1 - Math.exp(-3.2 * dt);
    const inWater = this.world.isWaterAt(center[0], center[1], center[2]);
    let hits = 0;
    for (let i = 0; i < NUMBERS; i += 3) {
      const rest = rotate(body.rotation, restShape[i], restShape[i + 1], restShape[i + 2]);
      for (let axis = 0; axis < 3; axis++) {
        V[i + axis] += (center[axis] + rest[axis] - X[i + axis]) * stiffness;
        V[i + axis] += (averageVelocity[axis] - V[i + axis]) * damping;
      }
      if (!body.floats) V[i + 1] -= (inWater ? -7 : GRAVITY) * dt;
      if (inWater) {
        const drag = Math.exp(-2.5 * dt);
        V[i] *= drag;
        V[i + 1] *= drag;
        V[i + 2] *= drag;
      }
      for (let axis = 0; axis < 3; axis++) {
        V[i + axis] = clamp(V[i + axis], -MAX_SPEED, MAX_SPEED);
      }
      hits |= this.collision.movePoint(X, V, i, dt, 0.02, body.bounce, 5);
    }
    return hits;
  }

  /** O corpo balança junto com o chão e também pesa sobre ele. */
  #followGround(body, dt, player) {
    const { center, size, wobbleOffset } = body;
    const feet = center[1] - size * 0.5;
    const target = body.isOnGround ? this.field.offsetAt(center[0], feet, center[2]) : [0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      wobbleOffset[axis] += (target[axis] - wobbleOffset[axis]) * Math.min(1, 18 * dt);
    }
    if (body.isOnGround && isNear(center, player, PRESS_DISTANCE)) {
      this.field.push([center[0], feet, center[2]], [0, -7 * size * dt, 0], 1.3);
    }
  }
}

/** Calcula o centro e a velocidade média do corpo. */
function measure({ positions, velocities, center, averageVelocity }) {
  for (let axis = 0; axis < 3; axis++) {
    let place = 0;
    let speed = 0;
    for (let i = axis; i < NUMBERS; i += 3) {
      place += positions[i] / CORNERS;
      speed += velocities[i] / CORNERS;
    }
    center[axis] = place;
    averageVelocity[axis] = speed;
  }
}

/**
 * Descobre para que lado o corpo está girado, olhando onde os cantos foram parar.
 * `spread` resume, em nove números, como a forma atual se compara com a de repouso; a rotação é
 * corrigida aos poucos até combinar com ela.
 */
function findRotation(body) {
  const { positions, restShape, center } = body;
  const spread = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < NUMBERS; i += 3) {
    for (let side = 0; side < 3; side++) {
      for (let axis = 0; axis < 3; axis++) {
        spread[side * 3 + axis] += (positions[i + axis] - center[axis]) * restShape[i + side];
      }
    }
  }
  for (let pass = 0; pass < ROTATION_PASSES; pass++) {
    const sides = [
      rotate(body.rotation, 1, 0, 0),
      rotate(body.rotation, 0, 1, 0),
      rotate(body.rotation, 0, 0, 1),
    ];
    const turn = [0, 0, 0];
    let agreement = 1e-6;
    sides.forEach((side, index) => {
      const p = index * 3;
      turn[0] += side[1] * spread[p + 2] - side[2] * spread[p + 1];
      turn[1] += side[2] * spread[p] - side[0] * spread[p + 2];
      turn[2] += side[0] * spread[p + 1] - side[1] * spread[p];
      agreement += side[0] * spread[p] + side[1] * spread[p + 1] + side[2] * spread[p + 2];
    });
    agreement = Math.abs(agreement) + 1e-6;
    const amount = Math.hypot(turn[0], turn[1], turn[2]) / agreement;
    if (amount < 1e-4) break;
    const angle = Math.min(amount, 1.2);
    const scale = Math.sin(angle / 2) / (amount * agreement);
    const correction = [turn[0] * scale, turn[1] * scale, turn[2] * scale, Math.cos(angle / 2)];
    body.rotation = multiplyRotations(correction, body.rotation);
  }
}

/** Gira o corpo aos poucos até ficar em pé, virado para `heading`. */
function standUp(body, dt) {
  const target = uprightRotation(body.heading);
  const { rotation } = body;
  const sameSide = target[1] * rotation[1] + target[3] * rotation[3];
  const sign = sameSide < 0 ? -1 : 1;
  const amount = 1 - Math.exp(-7 * dt);
  body.rotation = normalizeRotation(
    rotation.map((value, i) => lerp(value, target[i] * sign, amount)),
  );
}
