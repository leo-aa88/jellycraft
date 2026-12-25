/** Bolas de seiva atiradas pelo Cuspe-Seiva. */
import { hexToLinear } from '../core/color.js';
import { GRAVITY } from '../physics/constants.js';
import { HEIGHT } from '../player/player.js';

export const SAP_COLOR = hexToLinear('#e0a52a');
/** A seiva cai mais devagar que o resto. */
export const SAP_GRAVITY = GRAVITY * 0.55;
const LIFE_SECONDS = 4;
/** Por quanto tempo quem é acertado fica lento. */
const SLOW_SECONDS = 2.6;

/** Uma bola de seiva no ar. */
export class SapBall {
  life = LIFE_SECONDS;

  /** Sai de um ponto com uma velocidade. */
  constructor(position, velocity) {
    this.position = position;
    this.velocity = velocity;
  }
}

/** Move as bolas; avisa `sap:hit` quando acertam o jogador e `sap:burst` quando estouram. */
export class SapBalls {
  balls = [];

  /** Usa o jogador e a vida dele para saber quem foi acertado. */
  constructor({ player, survival, collision, field, particles, events }) {
    this.player = player;
    this.survival = survival;
    this.collision = collision;
    this.field = field;
    this.particles = particles;
    this.events = events;
  }

  /** Solta uma bola. */
  launch(position, velocity) {
    this.balls.push(new SapBall(position, velocity));
  }

  /** Diz se um ponto está dentro do corpo do jogador. */
  #hitsPlayer([x, y, z]) {
    const { player } = this;
    return (
      this.survival.canBeAttacked &&
      Math.hypot(x - player.x, z - player.z) < 0.55 &&
      y > player.y - 0.1 &&
      y < player.y + HEIGHT + 0.1
    );
  }

  /** Avança as bolas; as que acertam algo estouram. */
  step(dt) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      const { position, velocity } = ball;
      ball.life -= dt;
      velocity[1] -= SAP_GRAVITY * dt;
      const before = velocity.slice();
      const hits = this.collision.movePoint(position, velocity, 0, dt, 0.14, 0.1, 2);
      const isPlayerHit = this.#hitsPlayer(position);
      if (isPlayerHit) {
        this.survival.hurt(2, before[0] * 0.25, before[2] * 0.25);
        this.player.sapTime = SLOW_SECONDS;
        this.events.emit('sap:hit');
      }
      if (!isPlayerHit && !hits && ball.life >= 0) continue;
      this.particles.burst(...position, SAP_COLOR, 8, 3);
      this.field.push(position, [before[0] * 0.15, before[1] * 0.2, before[2] * 0.15], 1.8, 0.5);
      this.events.emit('sap:burst');
      this.balls.splice(i, 1);
    }
  }

  /** Apaga todas, ao começar outro mundo. */
  clear() {
    this.balls.length = 0;
  }
}
