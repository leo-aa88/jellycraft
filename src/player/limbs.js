/** O corpo do jogador por dentro: 15 pontos que acompanham a pose de andar. */
import { clamp } from '../core/math.js';

export const POINT_COUNT = 15;

/** O que cada ponto do corpo representa. */
export const POINT = {
  HEAD: 0,
  CHEST: 1,
  HIPS: 2,
  LEFT_ELBOW: 3,
  LEFT_HAND: 4,
  RIGHT_ELBOW: 5,
  RIGHT_HAND: 6,
  LEFT_KNEE: 7,
  LEFT_FOOT: 8,
  RIGHT_KNEE: 9,
  RIGHT_FOOT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP: 13,
  RIGHT_HIP: 14,
};

/** Lugar de cada ponto quando o jogador está parado: para a direita, para cima e para a frente. */
const REST_POSE = [
  [0, 1.56, 0],
  [0, 1.2, 0],
  [0, 0.76, 0],
  [-0.33, 1, 0],
  [-0.36, 0.76, 0.05],
  [0.33, 1, 0],
  [0.36, 0.76, 0.05],
  [-0.12, 0.4, 0.03],
  [-0.12, 0.07, 0],
  [0.12, 0.4, 0.03],
  [0.12, 0.07, 0],
  [-0.24, 1.22, 0],
  [0.24, 1.22, 0],
  [-0.12, 0.74, 0],
  [0.12, 0.74, 0],
];

/** Um ponto a mais que isto do lugar certo volta de uma vez. */
const MAX_LAG = 2.5;

/** Distância entre dois pontos na pose parada. */
export const restDistance = (a, b) =>
  Math.hypot(
    REST_POSE[a][0] - REST_POSE[b][0],
    REST_POSE[a][1] - REST_POSE[b][1],
    REST_POSE[a][2] - REST_POSE[b][2],
  );

/** Diz se um ponto é do tronco, que é mais firme que os braços e as pernas. */
const isTrunk = (point) => point <= POINT.HIPS || point >= POINT.LEFT_SHOULDER;

/** Quanto um braço ou uma perna sai da pose parada enquanto o jogador anda. */
function walkOffset(point, stride, amount) {
  const swing = Math.sin(stride);
  const lift = Math.cos(stride);
  const sameSide = point >= POINT.RIGHT_ELBOW && point <= POINT.LEFT_FOOT ? 1 : -1;
  switch (point) {
    case POINT.LEFT_FOOT:
    case POINT.RIGHT_FOOT:
      return [Math.max(0, sameSide * lift) * 0.2 * amount, sameSide * swing * 0.36 * amount];
    case POINT.LEFT_KNEE:
    case POINT.RIGHT_KNEE:
      return [
        Math.max(0, sameSide * lift) * 0.1 * amount,
        sameSide * swing * 0.2 * amount + 0.06 * amount,
      ];
    case POINT.LEFT_HAND:
    case POINT.RIGHT_HAND:
      return [Math.abs(swing) * 0.1 * amount, sameSide * swing * 0.34 * amount + 0.05];
    case POINT.LEFT_ELBOW:
    case POINT.RIGHT_ELBOW:
      return [0, sameSide * swing * 0.14 * amount];
    default:
      return [0, 0];
  }
}

/** Guarda os pontos do corpo e os leva atrás do jogador, com mola. */
export class Limbs {
  positions = new Float32Array(POINT_COUNT * 3);
  velocities = new Float32Array(POINT_COUNT * 3);
  #target = [0, 0, 0];

  /** Segue o jogador; as opções dizem quanto os braços e as pernas são moles. */
  constructor(player, options) {
    this.player = player;
    this.options = options;
  }

  /** Posição de um ponto. */
  at(point) {
    const i = point * 3;
    return [this.positions[i], this.positions[i + 1], this.positions[i + 2]];
  }

  /** Empurra o corpo inteiro. */
  push(x, y, z) {
    for (let i = 0; i < POINT_COUNT * 3; i += 3) {
      this.velocities[i] += x;
      this.velocities[i + 1] += y;
      this.velocities[i + 2] += z;
    }
  }

  /** Calcula onde um ponto deveria estar agora. */
  #findTarget(point) {
    const { player } = this;
    const { right, forward } = player.sides;
    const amount = clamp(player.walkSpeed / 5, 0, 1.3);
    const [x, restUp, restAhead] = REST_POSE[point];
    const [walkUp, walkAhead] = walkOffset(point, player.stride, amount);
    let up = restUp + walkUp;
    let ahead = restAhead + walkAhead;
    const isHand = point === POINT.LEFT_HAND || point === POINT.RIGHT_HAND;
    if (isHand && !player.isOnGround && !player.isInWater) {
      up += clamp(-player.vy * 0.05, -0.1, 0.6);
    }
    if ((point === POINT.RIGHT_HAND || point === POINT.RIGHT_ELBOW) && player.armSwing > 0) {
      const hit = Math.sin(player.armSwing * Math.PI);
      ahead += hit * (point === POINT.RIGHT_HAND ? 0.55 : 0.25);
      up += hit * (point === POINT.RIGHT_HAND ? 0.45 : 0.15);
    }
    const isUpperBody =
      point <= POINT.CHEST || point === POINT.LEFT_SHOULDER || point === POINT.RIGHT_SHOULDER;
    if (isUpperBody) up += Math.abs(Math.cos(player.stride)) * 0.04 * amount;
    const { groundOffset } = player;
    this.#target[0] = player.x + groundOffset[0] + right[0] * x + forward[0] * ahead;
    this.#target[1] = player.y + groundOffset[1] + up;
    this.#target[2] = player.z + groundOffset[2] + right[2] * x + forward[2] * ahead;
    return this.#target;
  }

  /** Põe o corpo inteiro na pose, parado, sem esperar a mola. */
  snap() {
    for (let point = 0; point < POINT_COUNT; point++) {
      const target = this.#findTarget(point);
      for (let axis = 0; axis < 3; axis++) {
        this.positions[point * 3 + axis] = target[axis];
        this.velocities[point * 3 + axis] = 0;
      }
    }
  }

  /** Puxa cada ponto para a pose, como se houvesse uma mola. */
  step(dt) {
    const { player, positions, velocities } = this;
    const playerVelocity = [player.vx, player.vy, player.vz];
    for (let point = 0; point < POINT_COUNT; point++) {
      const target = this.#findTarget(point);
      const stiffness = isTrunk(point) ? 900 : 420 / this.options.softness;
      const damping = isTrunk(point) ? 38 : 15;
      for (let axis = 0; axis < 3; axis++) {
        const i = point * 3 + axis;
        velocities[i] +=
          ((target[axis] - positions[i]) * stiffness -
            (velocities[i] - playerVelocity[axis]) * damping) *
          dt;
        positions[i] += velocities[i] * dt;
        if (Math.abs(target[axis] - positions[i]) > MAX_LAG) {
          positions[i] = target[axis];
          velocities[i] = playerVelocity[axis];
        }
      }
    }
  }
}
