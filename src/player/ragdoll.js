/** O corpo mole do jogador: quando ele amolece, cada ponto cai, bate e puxa os vizinhos. */
import { SPRING } from '../content/blocks.js';
import { clamp, random } from '../core/math.js';
import { GRAVITY } from '../physics/constants.js';
import { HIT_VERTICAL } from '../physics/point-collision.js';
import { SIDES } from '../world/coords.js';
import { POINT, POINT_COUNT, restDistance } from './limbs.js';
import { placeAtSpawn } from './spawn.js';

const NUMBERS = POINT_COUNT * 3;
const MAX_SPEED = 38;
const LINK_PASSES = 7;
/** Um ponto não pode ficar mais longe do peito que isto. */
const MAX_STRETCH = 2.6;
const BOTTOM_OF_WORLD = -12;
const CHEST = POINT.CHEST * 3;
const HIPS = POINT.HIPS * 3;

/** Ligações que seguram o corpo: de que ponto a que ponto, e com quanta firmeza. */
const BONES = [
  [POINT.HEAD, POINT.CHEST, 0.8],
  [POINT.HEAD, POINT.LEFT_SHOULDER, 0.5],
  [POINT.HEAD, POINT.RIGHT_SHOULDER, 0.5],
  [POINT.CHEST, POINT.HIPS, 0.8],
  [POINT.CHEST, POINT.LEFT_SHOULDER, 0.9],
  [POINT.CHEST, POINT.RIGHT_SHOULDER, 0.9],
  [POINT.LEFT_SHOULDER, POINT.RIGHT_SHOULDER, 0.9],
  [POINT.HIPS, POINT.LEFT_HIP, 0.9],
  [POINT.HIPS, POINT.RIGHT_HIP, 0.9],
  [POINT.LEFT_HIP, POINT.RIGHT_HIP, 0.9],
  [POINT.LEFT_SHOULDER, POINT.LEFT_HIP, 0.7],
  [POINT.RIGHT_SHOULDER, POINT.RIGHT_HIP, 0.7],
  [POINT.LEFT_SHOULDER, POINT.RIGHT_HIP, 0.6],
  [POINT.RIGHT_SHOULDER, POINT.LEFT_HIP, 0.6],
  [POINT.LEFT_SHOULDER, POINT.LEFT_ELBOW, 0.55],
  [POINT.LEFT_ELBOW, POINT.LEFT_HAND, 0.55],
  [POINT.RIGHT_SHOULDER, POINT.RIGHT_ELBOW, 0.55],
  [POINT.RIGHT_ELBOW, POINT.RIGHT_HAND, 0.55],
  [POINT.LEFT_HIP, POINT.LEFT_KNEE, 0.6],
  [POINT.LEFT_KNEE, POINT.LEFT_FOOT, 0.6],
  [POINT.RIGHT_HIP, POINT.RIGHT_KNEE, 0.6],
  [POINT.RIGHT_KNEE, POINT.RIGHT_FOOT, 0.6],
];
/** Pares que só não podem chegar perto demais, para o corpo não se atravessar. */
const SPACERS = [
  [POINT.HEAD, POINT.HIPS, 0.55, 0.5],
  [POINT.LEFT_FOOT, POINT.LEFT_HIP, 0.28, 0.4],
  [POINT.RIGHT_FOOT, POINT.RIGHT_HIP, 0.28, 0.4],
  [POINT.LEFT_KNEE, POINT.RIGHT_KNEE, 0.14, 0.4],
  [POINT.LEFT_FOOT, POINT.RIGHT_FOOT, 0.14, 0.4],
  [POINT.LEFT_HAND, POINT.HIPS, 0.2, 0.4],
  [POINT.RIGHT_HAND, POINT.HIPS, 0.2, 0.4],
];
const LINKS = [
  ...BONES.map(([a, b, strength]) => ({
    ...{ a, b, strength },
    length: restDistance(a, b),
    onlyPushes: false,
  })),
  ...SPACERS.map(([a, b, length, strength]) => ({ a, b, length, strength, onlyPushes: true })),
];

/**
 * Liga e desliga o corpo mole e faz as contas dele.
 *
 * Avisa quem precisa saber: `ragdoll:starting` (antes de os braços e as pernas ganharem impulso),
 * `ragdoll:started`, `ragdoll:stopped`, `ragdoll:hit-ground` `{ strength }`, `ragdoll:flopped` e
 * `player:bounced`.
 */
export class Ragdoll {
  isActive = false;
  /** Há quantos segundos está mole. */
  time = 0;
  /** Levanta sozinho depois deste tempo, se já estiver parado; 0 é nunca. */
  getUpAfter = 0;
  /** Quando pode se debater e quicar na mola de novo. */
  nextFlop = 0;
  nextBounce = 0;
  #next = new Float32Array(NUMBERS);

  /** Usa quase tudo em volta do jogador: mundo, gelatina, batidas e teclas. */
  constructor({ player, limbs, world, field, collision, options, input, events }) {
    this.player = player;
    this.limbs = limbs;
    this.world = world;
    this.field = field;
    this.collision = collision;
    this.options = options;
    this.input = input;
    this.events = events;
  }

  /** Amolece o corpo. */
  start(getUpAfter = 0) {
    if (this.isActive) return;
    this.isActive = true;
    this.events.emit('ragdoll:starting');
    this.getUpAfter = getUpAfter;
    this.time = 0;
    const { player } = this;
    const { forward } = player.sides;
    const { positions, velocities } = this.limbs;
    for (let i = 0; i < NUMBERS; i += 3) {
      // quanto mais alto o ponto, mais ele tomba para a frente
      const height = clamp((positions[i + 1] - player.y) / 1.6, 0, 1.1);
      velocities[i] = player.vx + forward[0] * 2.6 * height + random(-1, 1);
      velocities[i + 1] = player.vy + 1.2 + random(-1, 1);
      velocities[i + 2] = player.vz + forward[2] * 2.6 * height + random(-1, 1);
      this.#freeFromBlock(i);
    }
    this.events.emit('ragdoll:started');
  }

  /** Traz para perto do jogador um ponto que ficou dentro de um bloco. */
  #freeFromBlock(i) {
    const { player } = this;
    const { positions } = this.limbs;
    const block = [positions[i], positions[i + 1], positions[i + 2]].map(Math.floor);
    if (!this.world.isSolid(...block)) return;
    positions[i] = player.x;
    positions[i + 2] = player.z;
    positions[i + 1] = Math.max(positions[i + 1], player.y + 0.1);
  }

  /** Endurece o corpo e põe o jogador em pé, no lugar livre mais perto. */
  stop() {
    this.isActive = false;
    this.getUpAfter = 0;
    const { player } = this;
    const { positions, velocities } = this.limbs;
    player.x = positions[HIPS];
    player.z = positions[HIPS + 2];
    const lowest = positions[HIPS + 1] - 0.4;
    player.vx = velocities[HIPS] * 0.5;
    player.vz = velocities[HIPS + 2] * 0.5;
    player.vy = 3;
    const place = this.#findStandingPlace(lowest);
    if (place) [player.x, player.y, player.z] = place;
    else player.y = lowest + 3;
    player.isOnGround = false;
    this.events.emit('ragdoll:stopped');
    this.field.push([player.x, player.y, player.z], [0, -4, 0], 2.5, 2);
  }

  /** Procura um lugar em que o corpo caiba: primeiro para cima, depois para os lados. */
  #findStandingPlace(lowest) {
    const { player } = this;
    for (let ring = 0; ring < 3; ring++) {
      for (let step = 0; step < 14; step++) {
        for (const [dx, dz] of [[0, 0], ...SIDES]) {
          const place = [
            player.x + dx * ring * 0.5,
            lowest + step * 0.25,
            player.z + dz * ring * 0.5,
          ];
          if (!player.collidesAt(...place)) return place;
        }
      }
    }
    return null;
  }

  /** Avança o corpo mole. `moveX` e `moveZ` são a direção das teclas de andar. */
  step(dt, moveX, moveZ) {
    this.time += dt;
    const pushX = moveX * (this.input.isWalking ? 1 : 0);
    const pushZ = pushX || moveZ ? moveZ : 0;
    this.#predict(dt, pushX, pushZ);
    this.#pullLinks();
    const isTouchingGround = this.#movePoints(dt);
    if (isTouchingGround) {
      const { positions } = this.limbs;
      this.field.push(
        [positions[HIPS], positions[HIPS + 1] - 0.2, positions[HIPS + 2]],
        [0, -12 * dt, 0],
        1.8,
      );
    }
    this.#flop(isTouchingGround, pushX, pushZ);
    if (isTouchingGround) this.#bounceOnSpring();
    this.#carryPlayer();
  }

  /** Aplica peso, água e teclas, e calcula aonde cada ponto iria sozinho. */
  #predict(dt, pushX, pushZ) {
    const { positions, velocities } = this.limbs;
    for (let i = 0; i < NUMBERS; i += 3) {
      const inWater = this.world.isWaterAt(positions[i], positions[i + 1], positions[i + 2]);
      velocities[i + 1] -= (inWater ? -5 : GRAVITY) * dt;
      if (inWater) for (let axis = 0; axis < 3; axis++) velocities[i + axis] *= Math.exp(-2.5 * dt);
      if (i <= HIPS) {
        velocities[i] += pushX * 16 * dt;
        velocities[i + 2] += pushZ * 16 * dt;
      }
      for (let axis = 0; axis < 3; axis++) {
        velocities[i + axis] = clamp(velocities[i + axis], -MAX_SPEED, MAX_SPEED);
        this.#next[i + axis] = positions[i + axis] + velocities[i + axis] * dt;
      }
    }
  }

  /** Corrige os pontos para o corpo não esticar nem encolher demais. */
  #pullLinks() {
    const next = this.#next;
    const firmness = clamp(1 / Math.sqrt(this.options.softness), 0.6, 1.3);
    for (let pass = 0; pass < LINK_PASSES; pass++) {
      for (const link of LINKS) {
        const a = link.a * 3;
        const b = link.b * 3;
        const dx = next[b] - next[a];
        const dy = next[b + 1] - next[a + 1];
        const dz = next[b + 2] - next[a + 2];
        const distance = Math.hypot(dx, dy, dz) || 1e-4;
        if (link.onlyPushes && distance >= link.length) continue;
        const correction =
          ((distance - link.length) / distance) *
          0.5 *
          Math.min(1, link.strength * firmness) *
          0.75;
        next[a] += dx * correction;
        next[a + 1] += dy * correction;
        next[a + 2] += dz * correction;
        next[b] -= dx * correction;
        next[b + 1] -= dy * correction;
        next[b + 2] -= dz * correction;
      }
    }
  }

  /** Move os pontos pelo mundo; diz se algum encostou no chão. */
  #movePoints(dt) {
    const { positions, velocities } = this.limbs;
    let isTouchingGround = false;
    for (let point = 0; point < POINT_COUNT; point++) {
      const i = point * 3;
      for (let axis = 0; axis < 3; axis++) {
        velocities[i + axis] = clamp(
          (this.#next[i + axis] - positions[i + axis]) / dt,
          -MAX_SPEED,
          MAX_SPEED,
        );
      }
      const fallSpeed = velocities[i + 1];
      const radius = point === POINT.HEAD ? 0.2 : 0.1;
      const hits = this.collision.movePoint(positions, velocities, i, dt, radius, 0.42, 4.5);
      if (hits & HIT_VERTICAL) {
        isTouchingGround = true;
        if (fallSpeed < -6 && point <= POINT.HIPS) {
          const strength = clamp(-fallSpeed / 16, 0.2, 1);
          this.events.emit('ragdoll:hit-ground', { strength });
        }
      }
      if (point !== POINT.CHEST) this.#keepNearChest(i);
    }
    return isTouchingGround;
  }

  /** Traz de volta um ponto que ficou preso longe do corpo. */
  #keepNearChest(i) {
    const { positions, velocities } = this.limbs;
    const distance = Math.hypot(
      positions[i] - positions[CHEST],
      positions[i + 1] - positions[CHEST + 1],
      positions[i + 2] - positions[CHEST + 2],
    );
    if (distance <= MAX_STRETCH) return;
    for (let axis = 0; axis < 3; axis++) {
      positions[i + axis] = positions[CHEST + axis];
      velocities[i + axis] = velocities[CHEST + axis];
    }
  }

  /** Com a tecla de pular, o corpo se debate no chão. */
  #flop(isTouchingGround, pushX, pushZ) {
    if (!this.input.jump || this.time <= this.nextFlop) return;
    this.nextFlop = this.time + 0.45;
    if (!isTouchingGround) return;
    const { velocities } = this.limbs;
    for (let i = 0; i < NUMBERS; i += 3) {
      velocities[i] += pushX * 4 + random(-3, 3);
      velocities[i + 1] += random(4, 9);
      velocities[i + 2] += pushZ * 4 + random(-3, 3);
    }
    this.events.emit('ragdoll:flopped');
  }

  /** Em cima da mola, o corpo quica. */
  #bounceOnSpring() {
    const { positions, velocities } = this.limbs;
    const [x, y, z] = this.limbs.at(POINT.HIPS);
    const below = this.world.getBlock(Math.floor(x), Math.floor(y - 0.55), Math.floor(z));
    if (below !== SPRING || velocities[HIPS + 1] <= -1 || this.time <= this.nextBounce) return;
    this.nextBounce = this.time + 0.4;
    for (let i = 0; i < NUMBERS; i += 3) velocities[i + 1] += 13;
    this.field.push([positions[HIPS], y - 0.3, positions[HIPS + 2]], [0, -6, 0], 2.6, 2);
    this.events.emit('player:bounced');
  }

  /** Leva o jogador junto com o quadril e confere se está na hora de levantar. */
  #carryPlayer() {
    const { player, limbs } = this;
    const { positions, velocities } = limbs;
    player.x = positions[HIPS];
    player.y = positions[HIPS + 1] - 0.75;
    player.z = positions[HIPS + 2];
    player.vx = velocities[HIPS];
    player.vy = velocities[HIPS + 1];
    player.vz = velocities[HIPS + 2];
    player.groundOffset.fill(0);
    if (player.y < BOTTOM_OF_WORLD) {
      this.stop();
      placeAtSpawn(player, limbs, this.world);
    }
    if (this.getUpAfter <= 0 || this.time <= this.getUpAfter) return;
    const speed = Math.hypot(velocities[HIPS], velocities[HIPS + 1], velocities[HIPS + 2]);
    if (speed < 1.5) this.stop();
  }
}
