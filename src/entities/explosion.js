/** Explosão do barril: abre um buraco e empurra tudo o que está perto. */
import { AIR, BARREL, BEDROCK, WATER } from '../content/blocks.js';
import { random } from '../core/math.js';
import { Drop, LooseBlock } from './entity.js';

const RADIUS = 3.5;
/** Até onde o sopro empurra criaturas e o jogador. */
const BODY_REACH = 9;
const PLAYER_REACH = 8;
const MAX_PIECES = 22;
const MAX_BODIES = 70;
const FLASH_COLOR = [1, 0.5, 0.25];

/** Faz explosões; avisa `explosion` (o som) e `screen:shaken`. */
export class Explosions {
  /** Junta tudo o que uma explosão pode atingir. */
  constructor(parts) {
    this.player = parts.player;
    this.limbs = parts.limbs;
    this.survival = parts.survival;
    this.ragdoll = parts.ragdoll;
    this.entities = parts.entities;
    this.world = parts.world;
    this.field = parts.field;
    this.particles = parts.particles;
    this.events = parts.events;
  }

  /** Explode em um ponto. */
  explode(x, y, z) {
    this.events.emit('explosion');
    this.events.emit('screen:shaken', { strength: 1 });
    this.particles.burst(x, y, z, FLASH_COLOR, 26, 11);
    this.#breakBlocks(x, y, z);
    this.field.push([x, y, z], [0, 2, 0], 9, 15);
    this.#pushBodies(x, y, z);
    this.#pushPlayer(x, y, z);
  }

  /** Tira os blocos em volta; alguns voam soltos e outros barris acendem. */
  #breakBlocks(x, y, z) {
    let pieces = 0;
    for (let blockY = Math.floor(y - RADIUS); blockY <= y + RADIUS; blockY++) {
      for (let blockZ = Math.floor(z - RADIUS); blockZ <= z + RADIUS; blockZ++) {
        for (let blockX = Math.floor(x - RADIUS); blockX <= x + RADIUS; blockX++) {
          const offset = [blockX + 0.5 - x, blockY + 0.5 - y, blockZ + 0.5 - z];
          const distance = Math.hypot(...offset);
          if (distance > RADIUS + random(-0.4, 0.3)) continue;
          const id = this.world.getBlock(blockX, blockY, blockZ);
          if (id === AIR || id === BEDROCK || id === WATER) continue;
          this.world.setBlock(blockX, blockY, blockZ, AIR);
          const center = [blockX + 0.5, blockY + 0.5, blockZ + 0.5];
          if (id === BARREL) this.#lightBarrel(center, offset);
          else if (
            pieces < MAX_PIECES &&
            random() < 0.3 &&
            this.entities.bodies.length < MAX_BODIES
          ) {
            pieces++;
            this.#throwPiece(center, offset, distance, id);
          }
        }
      }
    }
  }

  /** Outro barril atingido voa com o pavio curto. */
  #lightBarrel(center, offset) {
    const barrel = new LooseBlock(...center, 0.9, BARREL);
    barrel.fuse = random(0.25, 0.7);
    barrel.kick(offset[0] * 3, 6, offset[2] * 3, 2);
    this.entities.add(barrel);
  }

  /** Um bloco quebrado voa para longe, como item ou como bloco inteiro. */
  #throwPiece(center, offset, distance, id) {
    const isDrop = random() < 0.6;
    const piece = isDrop ? new Drop(...center, 0.38, id) : new LooseBlock(...center, 0.85, id);
    const speed = (RADIUS - distance + 1) * 4;
    const [x, y, z] = offset.map((value) => (value / (distance + 0.2)) * speed);
    this.entities.add(piece);
    piece.kick(x, y + 6, z, 2.5);
  }

  /** Empurra e machuca os corpos perto. Os que acabaram de sair da explosão não contam. */
  #pushBodies(x, y, z) {
    for (const body of this.entities.bodies) {
      const [dx, dy, dz] = [body.center[0] - x, body.center[1] - y, body.center[2] - z];
      const distance = Math.hypot(dx, dy, dz);
      if (distance >= BODY_REACH || body.age <= 0.05) continue;
      const push = ((BODY_REACH - distance) * 2.4) / (distance + 0.3);
      body.kick(dx * push, dy * push + (BODY_REACH - distance) * 0.9, dz * push, 2);
      if (distance < 5) body.health -= (5.5 - distance) * 3;
    }
  }

  /** Empurra, machuca e, de perto, amolece o jogador. */
  #pushPlayer(x, y, z) {
    const { player, ragdoll } = this;
    const [dx, dy, dz] = [player.x - x, player.y + 0.9 - y, player.z - z];
    const distance = Math.hypot(dx, dy, dz);
    if (distance >= PLAYER_REACH) return;
    this.survival.hurt((6.5 - distance) * 2.6);
    const push = ((PLAYER_REACH - distance) * 2.6) / (distance + 0.4);
    player.vx += dx * push;
    player.vy += dy * push + (PLAYER_REACH - distance) * 1.1;
    player.vz += dz * push;
    if (distance >= 6.5) return;
    if (ragdoll.isActive)
      this.limbs.push(dx * push, dy * push + (PLAYER_REACH - distance), dz * push);
    else ragdoll.start(2.6);
  }
}
