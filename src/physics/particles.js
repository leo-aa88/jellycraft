/** Respingos: gotinhas que voam quando algo quebra, bate ou estoura. */
import { random } from '../core/math.js';
import { GRAVITY } from './constants.js';

const MAX_DROPLETS = 90;

/** Guarda e move as gotinhas. */
export class Particles {
  droplets = [];

  /** Usa as batidas para as gotas quicarem nos blocos. */
  constructor(collision) {
    this.collision = collision;
  }

  /** Solta várias gotas de uma cor; se já houver muitas, as mais velhas somem. */
  burst(x, y, z, color, count, speed = 4) {
    for (let i = 0; i < count; i++) {
      if (this.droplets.length > MAX_DROPLETS) this.droplets.shift();
      this.droplets.push({
        position: [x + random(-0.3, 0.3), y + random(-0.3, 0.3), z + random(-0.3, 0.3)],
        velocity: [random(-speed, speed), random(0, speed * 1.3), random(-speed, speed)],
        size: random(0.05, 0.15),
        color,
        life: random(0.7, 1.6),
      });
    }
  }

  /** Move as gotas e apaga as que já duraram o bastante. */
  step(dt) {
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const drop = this.droplets[i];
      drop.life -= dt;
      if (drop.life <= 0) {
        this.droplets.splice(i, 1);
        continue;
      }
      drop.velocity[1] -= GRAVITY * dt;
      this.collision.movePoint(drop.position, drop.velocity, 0, dt, drop.size * 0.4, 0.35, 8);
    }
  }

  /** Apaga todas as gotas. */
  clear() {
    this.droplets.length = 0;
  }
}
