/** Criaturinhas mansas, que pulam sem rumo durante o dia. */
import { WATER } from '../content/blocks.js';
import { hexToLinear } from '../core/color.js';
import { random } from '../core/math.js';
import { rotate, uprightRotation } from '../core/quat.js';
import { Creature } from './entity.js';

const TAPER = 0.24;
const HOP_SPEED = 3.2;

/** Cores possíveis. */
export const CRITTER_COLORS = [
  '#8d9c6a',
  '#a88f6b',
  '#6f8f93',
  '#b9a27c',
  '#7c8a5a',
  '#97796a',
].map(hexToLinear);

/** Uma criaturinha mansa. */
export class Critter extends Creature {
  color = undefined;

  /** Nasce em um lugar, com um tamanho. */
  constructor(x, y, z, size) {
    super(x, y, z, size, TAPER);
  }

  /** De tempos em tempos escolhe um lado e pula, sem entrar na água. */
  act(dt, world, events) {
    this.countToBlink(dt);
    this.thinkIn -= dt;
    if (this.isHeld || this.thinkIn > 0 || !this.isOnGround) return;
    this.thinkIn = random(0.7, 2.6);
    if (random() < 0.55) this.heading += random(-1.3, 1.3);
    const forward = rotate(uprightRotation(this.heading), 0, 0, 1);
    if (this.#hasWaterAhead(forward, world)) {
      this.heading += 2.4;
      return;
    }
    this.leap(forward[0] * HOP_SPEED, forward[2] * HOP_SPEED, 7, 8.6);
    events.emit('critter:hopped', { critter: this });
  }

  /** Olha se há água logo à frente, um ou dois blocos abaixo. */
  #hasWaterAhead(forward, world) {
    const x = Math.floor(this.center[0] + forward[0] * 1.6);
    const z = Math.floor(this.center[2] + forward[2] * 1.6);
    const y = Math.floor(this.center[1]);
    return world.getBlock(x, y - 1, z) === WATER || world.getBlock(x, y - 2, z) === WATER;
  }
}
