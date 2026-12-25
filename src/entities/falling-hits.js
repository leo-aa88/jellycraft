/** O que acontece em volta de um bloco que cai: quem ele acerta e como ele pousa. */
import { LEAF } from '../content/blocks.js';
import { ITEM_COLORS } from '../content/items.js';
import { random } from '../core/math.js';
import { HALF_WIDTH, HEIGHT } from '../player/player.js';
import { SIDES } from '../world/coords.js';

/** Mais devagar que isto, o bloco não machuca. */
const HARMLESS_SPEED = 3;

/** Diz se um ponto está na coluna, com uma folga para os lados. */
const isInColumn = (column, x, z, margin) =>
  x > column.x - margin &&
  x < column.x + 1 + margin &&
  z > column.z - margin &&
  z < column.z + 1 + margin;

/** Machuca quem é atingido e tira de dentro do bloco quem ficaria preso. */
export class FallingHits {
  /** Junta quem pode ser atingido. Avisa `player:crushed` e `blocks:landed` `{ column }`. */
  constructor({ player, limbs, ragdoll, survival, entities, world, field, particles, events }) {
    this.player = player;
    this.limbs = limbs;
    this.ragdoll = ragdoll;
    this.survival = survival;
    this.entities = entities;
    this.world = world;
    this.field = field;
    this.particles = particles;
    this.events = events;
  }

  /** A coluna desceu um pouco: vê se acertou o jogador ou alguma criatura. */
  strike(column) {
    if (column.hasHit || column.speed < HARMLESS_SPEED) return;
    const isLeaf = column.ids[0] === LEAF;
    const { player } = this;
    const isOverPlayer = column.y < player.y + HEIGHT && column.y > player.y + 0.7;
    if (isOverPlayer && isInColumn(column, player.x, player.z, HALF_WIDTH)) {
      column.hasHit = true;
      this.#crushPlayer(column, isLeaf);
    }
    for (const body of this.entities.bodies) {
      if (!body.isCreature) continue;
      const [x, y, z] = body.center;
      if (!isInColumn(column, x, z, 0.2) || Math.abs(column.y - y) >= body.size * 0.6) continue;
      column.hasHit = true;
      if (!isLeaf) body.health -= 3;
      body.kick(random(-4, 4), -3, random(-4, 4), 2);
    }
  }

  /** Quanto mais rápida e mais alta a coluna, maior o dano. Folha não machuca. */
  #crushPlayer({ speed, ids }, isLeaf) {
    if (!isLeaf) {
      this.survival.hurt(Math.min(12, speed * 0.45 + Math.min(ids.length, 6) * 0.5));
      if (!this.ragdoll.isActive && !this.survival.isDead) this.ragdoll.start(1.6);
    }
    this.events.emit('player:crushed');
  }

  /** A coluna pousou: solta quem ficou preso, balança o chão e espirra. */
  land({ column, bottom, top, settling }) {
    this.#freeTrapped(column, bottom, top);
    if (settling) return;
    const { x, z, speed, ids } = column;
    this.field.push(
      [x + 0.5, bottom, z + 0.5],
      [0, -Math.min(speed * 0.5, 8), 0],
      2.6,
      Math.min(speed * 0.14, 2.5),
    );
    this.events.emit('blocks:landed', { column });
    // o chão é o bloco logo abaixo; a conta começa nele para dar o mesmo arredondamento de sempre
    const floor = bottom - 1;
    if (speed > 5) {
      this.particles.burst(x + 0.5, floor + 1.1, z + 0.5, ITEM_COLORS[ids[0]], 3, 3);
    }
  }

  /** Ninguém pode ficar preso dentro dos blocos que pousaram. */
  #freeTrapped(column, bottom, top) {
    if (this.ragdoll.isActive) this.#freePoints(column, this.limbs.positions, bottom, top);
    else this.#freePlayer(column, bottom, top);
    for (const { center, positions } of this.entities.bodies) {
      const isNearby =
        Math.abs(center[0] - column.x - 0.5) < 2 && Math.abs(center[2] - column.z - 0.5) < 2;
      if (isNearby) this.#freePoints(column, positions, bottom, top);
    }
  }

  /** Tira cada ponto por cima, se estiver quase lá, ou pelo lado livre mais perto. */
  #freePoints(column, positions, bottom, top) {
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
      if (!isInColumn(column, x, z, 0) || y < bottom || y >= top) continue;
      if (top - y < 0.6) {
        positions[i + 1] = top + 0.03;
        continue;
      }
      const exit = this.#findSideExit(column, x, y, z, 0.06);
      if (!exit) continue;
      positions[i] = exit[0];
      positions[i + 2] = exit[1];
    }
  }

  /** Lado livre mais perto de um ponto dentro da coluna, ou `null`. */
  #findSideExit(column, x, y, z, margin) {
    let best = null;
    let bestDistance = 9;
    for (const [dx, dz] of SIDES) {
      if (this.world.isSolid(column.x + dx, Math.floor(y), column.z + dz)) continue;
      const exitX = dx ? (dx > 0 ? column.x + 1 + margin : column.x - margin) : x;
      const exitZ = dz ? (dz > 0 ? column.z + 1 + margin : column.z - margin) : z;
      const distance = Math.abs(exitX - x) + Math.abs(exitZ - z);
      if (distance >= bestDistance) continue;
      bestDistance = distance;
      best = [exitX, exitZ];
    }
    return best;
  }

  /** Põe o jogador em cima dos blocos, se for perto, ou ao lado deles. */
  #freePlayer(column, bottom, top) {
    const { player } = this;
    const isInside =
      isInColumn(column, player.x, player.z, HALF_WIDTH) &&
      player.y < top &&
      player.y + HEIGHT > bottom;
    if (!isInside) return;
    if (top - player.y < 0.9 && !player.collidesAt(player.x, top + 0.001, player.z)) {
      player.y = top + 0.001;
      player.vy = Math.max(player.vy, 0);
      return;
    }
    for (let distance = 0.35; distance < 2.2; distance += 0.3) {
      for (let turn = 0; turn < 8; turn++) {
        for (const up of [0, 0.5, 1.01]) {
          const x = player.x + Math.cos(turn * 0.785) * distance;
          const z = player.z + Math.sin(turn * 0.785) * distance;
          if (player.collidesAt(x, player.y + up, z)) continue;
          player.x = x;
          player.y += up;
          player.z = z;
          return;
        }
      }
    }
  }
}
