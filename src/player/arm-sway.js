/** Balanço do braço que aparece na primeira pessoa: ele atrasa quando o jogador vira ou anda. */
import { clamp } from '../core/math.js';

const MAX_SWAY = 0.28;

/** Mola que segue o olhar e os passos do jogador. */
export class ArmSway {
  /** Quanto o braço está fora do lugar, para o lado e para cima. */
  offset = [0, 0, 0];
  #velocity = [0, 0, 0];
  #lastYaw = 0;
  #lastPitch = 0;

  /** As opções dizem quanto o braço é mole. */
  constructor(player, options) {
    this.player = player;
    this.options = options;
  }

  /** Avança a mola. */
  step(dt) {
    const { player, offset } = this;
    const velocity = this.#velocity;
    const turned = player.yaw - this.#lastYaw;
    const tilted = player.pitch - this.#lastPitch;
    this.#lastYaw = player.yaw;
    this.#lastPitch = player.pitch;
    const walk = clamp(player.walkSpeed / 5, 0, 1.4);
    velocity[0] += turned * 2.6;
    velocity[1] -= tilted * 2.6 + player.vy * dt * 0.35;
    velocity[1] += Math.sin(player.stride * 2) * walk * dt * 4;
    velocity[0] += Math.cos(player.stride) * walk * dt * 3;
    for (let axis = 0; axis < 3; axis++) {
      velocity[axis] += ((-offset[axis] * 170) / this.options.softness - velocity[axis] * 7) * dt;
      offset[axis] = clamp(offset[axis] + velocity[axis] * dt, -MAX_SWAY, MAX_SWAY);
    }
  }
}
