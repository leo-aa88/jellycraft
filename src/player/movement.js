/** Anda, corre, pula, nada, voa e cai. */
import { SPRING } from '../content/blocks.js';
import { ITEM_COLORS } from '../content/items.js';
import { clamp } from '../core/math.js';
import { GRAVITY } from '../physics/constants.js';
import { HEIGHT } from './player.js';
import { placeAtSpawn } from './spawn.js';

const SPEED = { walk: 4.7, run: 7.4, crouch: 2, fly: 10, flyFast: 17 };
const JUMP_SPEED = 8.3;
/** Quedas mais rápidas que estas machucam e amolecem o jogador. */
const HURT_SPEED = 15.5;
const LIMP_SPEED = 24;
const BOTTOM_OF_WORLD = -12;
const VELOCITY_OF = { x: 'vx', y: 'vy', z: 'vz' };

/**
 * Move o jogador a cada passo da física.
 *
 * Avisa quem precisa saber: `player:jumped`, `player:stepped`, `player:bounced` e `player:landed`
 * `{ strength }`.
 */
export class Movement {
  /** Usa o corpo mole e a vida do jogador, porque uma queda pode mexer com os dois. */
  constructor(parts) {
    this.player = parts.player;
    this.limbs = parts.limbs;
    this.ragdoll = parts.ragdoll;
    this.survival = parts.survival;
    this.particles = parts.particles;
    this.world = parts.world;
    this.field = parts.field;
    this.options = parts.options;
    this.input = parts.input;
    this.events = parts.events;
  }

  /** Avança o jogador um passo. */
  step(dt) {
    const { player, input } = this;
    const { forward, sideways } = input;
    const length = Math.hypot(forward, sideways) || 1;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const moveX = (-sin * forward + cos * sideways) / length;
    const moveZ = (-cos * forward - sin * sideways) / length;
    if (this.ragdoll.isActive) {
      this.ragdoll.step(dt, moveX, moveZ);
      return;
    }
    player.isInWater = this.world.isWaterAt(player.x, player.y + 0.7, player.z);
    const isCrouching = input.crouch && !player.isFlying;
    player.crouch += ((isCrouching ? 1 : 0) - player.crouch) * Math.min(1, 12 * dt);
    if (!this.options.freeMode) player.isFlying = false;
    this.#steer(dt, moveX, moveZ, isCrouching);
    this.#rise(dt, moveX, moveZ);
    this.#jump();
    this.#moveBody(dt, isCrouching);
    if (player.isOnGround) this.#pressGround(dt);
    this.#followGround(dt);
    if (player.y < BOTTOM_OF_WORLD) placeAtSpawn(player, this.limbs, this.world);
  }

  /** Rapidez que o jogador quer ter agora. */
  #targetSpeed(isCrouching) {
    const { player, input } = this;
    let speed = input.run ? SPEED.run : SPEED.walk;
    if (isCrouching) speed = SPEED.crouch;
    if (player.isFlying) speed = input.flyFast ? SPEED.flyFast : SPEED.fly;
    return speed * (player.isInWater ? 0.6 : 1) * (player.isSlowed ? 0.55 : 1);
  }

  /** Acelera para o lado que as teclas pedem; no ar e na água responde menos. */
  #steer(dt, moveX, moveZ, isCrouching) {
    const { player, input } = this;
    const speed = this.#targetSpeed(isCrouching);
    const isMoving = input.forward !== 0 || input.sideways !== 0;
    let grip = 3.2;
    if (player.isInWater) grip = 5;
    if (player.isOnGround || player.isFlying) grip = 11;
    const change = 1 - Math.exp(-grip * dt);
    const brake = player.isOnGround || player.isInWater || isMoving ? 1 : 0.25;
    player.vx += (moveX * speed - player.vx) * change * brake;
    player.vz += (moveZ * speed - player.vz) * change * brake;
  }

  /** Cuida da subida e da descida: voo, nado ou queda. */
  #rise(dt, moveX, moveZ) {
    const { player, input } = this;
    if (player.isFlying) {
      const direction = (input.jump ? 1 : 0) - (input.crouch ? 1 : 0);
      player.vy += (direction * 9 - player.vy) * Math.min(1, 9 * dt);
    } else if (player.isInWater) {
      player.vy -= 6 * dt;
      player.vy *= Math.exp(-2.4 * dt);
      if (input.jump) {
        // encostado na margem, sobe com mais força para conseguir sair da água
        const isAtShore = player.collidesAt(
          player.x + moveX * 0.35,
          player.y,
          player.z + moveZ * 0.35,
        );
        player.vy += (isAtShore ? 42 : 19) * dt;
      }
    } else player.vy -= GRAVITY * dt;
    player.vy = clamp(player.vy, -42, 30);
  }

  /** Pula, se estiver no chão. */
  #jump() {
    const { player } = this;
    if (!this.input.jump || !player.isOnGround || player.isInWater || player.isFlying) return;
    player.vy = JUMP_SPEED;
    player.isOnGround = false;
    this.field.push([player.x, player.y, player.z], [0, -3.2, 0], 2.2, 1);
    this.events.emit('player:jumped');
  }

  /** Move o corpo em uma direção de cada vez e reage ao que encontrar. */
  #moveBody(dt, isCrouching) {
    const { player } = this;
    const wasOnGround = player.isOnGround;
    const fallSpeed = player.vy;
    player.isOnGround = false;
    if (player.collidesAt(player.x, player.y, player.z)) {
      // ficou preso dentro de um bloco: sobe até sair
      player.y += 5 * dt;
      player.vy = 0;
      return;
    }
    const safeEdge = isCrouching && wasOnGround;
    if (this.#slide('y', player.vy * dt, safeEdge)) this.#hitFloorOrCeiling(fallSpeed, wasOnGround);
    const speed = player.walkSpeed;
    if (this.#slide('x', player.vx * dt, safeEdge)) this.#hitWall('x');
    if (this.#slide('z', player.vz * dt, safeEdge)) this.#hitWall('z');
    if (player.isOnGround) this.#walk(dt, speed);
  }

  /** Move em uma direção; devolve `true` se um bloco impediu. Agachado, não sai da beirada. */
  #slide(axis, distance, safeEdge) {
    const { player } = this;
    const before = player[axis];
    player[axis] += distance;
    if (!player.collidesAt(player.x, player.y, player.z)) {
      if (axis !== 'y' && safeEdge && !player.collidesAt(player.x, player.y - 0.25, player.z)) {
        player[axis] = before;
        player[VELOCITY_OF[axis]] = 0;
      }
      return false;
    }
    if (axis !== 'y') {
      player[axis] = before;
      return true;
    }
    if (distance < 0) player.y = Math.floor(player.y) + 1.0005;
    else player.y = Math.min(before, Math.floor(player.y + HEIGHT) - HEIGHT - 0.001);
    if (player.collidesAt(player.x, player.y, player.z)) player.y = before;
    return true;
  }

  /** Pousou no chão ou bateu a cabeça. */
  #hitFloorOrCeiling(verticalSpeed, wasOnGround) {
    const { player } = this;
    if (verticalSpeed < 0) {
      player.isOnGround = true;
      player.isFlying = false;
      const floor = this.world.getBlock(
        Math.floor(player.x),
        Math.floor(player.y - 0.5),
        Math.floor(player.z),
      );
      this.#land(-verticalSpeed, floor, wasOnGround);
    } else player.vy = 0;
    if (verticalSpeed > 0) {
      const head = [player.x, player.y + HEIGHT, player.z];
      this.field.push(head, [0, verticalSpeed * 0.3, 0], 1.6);
    }
  }

  /** Decide o que acontece ao pousar: quicar, machucar, amolecer ou só pisar. */
  #land(speed, floor, wasOnGround) {
    const { player, input, field } = this;
    const feet = [player.x, player.y, player.z];
    if (floor === SPRING && speed > 1.5) {
      player.vy = input.jump ? clamp(speed * 1.12, 15, 27) : Math.max(speed * 0.85, 7);
      player.isOnGround = false;
      this.events.emit('player:bounced');
      field.push(feet, [0, -6, 0], 2.6, 2);
      return;
    }
    if (speed > HURT_SPEED) this.survival.hurt((speed - 14.5) * 0.9);
    if (this.ragdoll.isActive) return;
    if (speed > LIMP_SPEED && !input.jump) {
      player.vy = speed * 0.4;
      this.ragdoll.start(2.2);
      field.push(feet, [0, -9, 0], 4.5, 5);
      return;
    }
    if (!wasOnGround && speed > 2.5) {
      this.events.emit('player:landed', { strength: clamp(speed / 14, 0.2, 1) });
      field.push(feet, [0, -speed * 0.55, 0], 2.2 + speed * 0.08, speed * 0.16);
      if (speed > 9) {
        const color = ITEM_COLORS[floor] || [1, 1, 1];
        this.particles.burst(player.x, player.y + 0.1, player.z, color, 6, 3);
      }
    }
    if (speed > 7.5) {
      // o jogador também é de gelatina: quica depois de uma queda alta
      player.vy = speed * (input.jump ? 0.55 : 0.36);
      player.isOnGround = false;
      if (input.jump) player.vy = Math.max(player.vy, 8.6);
    } else player.vy = 0;
  }

  /** Bateu de lado: a parede balança e o jogador volta um pouco. */
  #hitWall(axis) {
    const { player } = this;
    const name = VELOCITY_OF[axis];
    const speed = player[name];
    if (Math.abs(speed) > 3) {
      const point = [player.x, player.y + 0.9, player.z];
      const force = [0, 0, 0];
      const index = axis === 'x' ? 0 : 2;
      point[index] += Math.sign(speed) * 0.5;
      force[index] = speed * 0.12;
      this.field.push(point, force, 1.6);
    }
    player[name] *= -0.25;
  }

  /** Avança os passos; a cada pisada, o chão balança. */
  #walk(dt, speed) {
    const { player } = this;
    const before = player.stride;
    player.stride += speed * dt * 2.1;
    const didStep = Math.floor(before / Math.PI) !== Math.floor(player.stride / Math.PI);
    if (!didStep || speed <= 1) return;
    this.events.emit('player:stepped');
    this.field.push([player.x, player.y, player.z], [0, -1.5, 0], 1.7, 0.5);
  }

  /** O peso do jogador afunda o chão; um chão que sobe rápido o joga para cima. */
  #pressGround(dt) {
    const { player, field } = this;
    field.push([player.x, player.y, player.z], [0, -20 * dt, 0], 1.8);
    const rising = field.risingSpeedAt(
      Math.round(player.x),
      Math.round(player.y),
      Math.round(player.z),
    );
    if (rising <= 5.5) return;
    player.vy = Math.min(rising * 0.9, 12);
    player.isOnGround = false;
  }

  /** O jogador balança junto com o chão. */
  #followGround(dt) {
    const { player } = this;
    const target = player.isOnGround
      ? this.field.offsetAt(player.x, player.y, player.z)
      : [0, 0, 0];
    const amount = 1 - Math.exp(-22 * dt);
    for (let axis = 0; axis < 3; axis++) {
      player.groundOffset[axis] += (target[axis] - player.groundOffset[axis]) * amount;
    }
  }
}
