/** O que o jogador faz com as mãos: bater, quebrar, colocar, agarrar e jogar. */
import { AIR, BARREL, SOLID, WORKBENCH } from '../content/blocks.js';
import { FRUIT, isBlock, ITEM_COLORS, ITEMS } from '../content/items.js';
import { AXE, SWORD } from '../content/tool-types.js';
import { random } from '../core/math.js';
import { isNear } from '../core/vec3.js';
import { BLOCK, LooseBlock } from '../entities/entity.js';
import { CALM, DIZZY, WARNING } from '../entities/foe.js';
import { GRAVITY } from '../physics/constants.js';
import { castRay } from '../physics/raycast.js';
import { CORNERS, isTopCorner } from '../physics/soft-body.js';
import { WORLD_HEIGHT } from '../world/coords.js';
import { EYE_HEIGHT, HALF_WIDTH, HEIGHT } from './player.js';

const SECONDS_BETWEEN_HITS = 0.35;
const SECONDS_BETWEEN_BLOCKS = 0.24;
const THROW_SPEED = 13;
/** Distância em que o corpo agarrado flutua, e a que faz ele escapar. */
const HOLD_DISTANCE = 2.7;
const ESCAPE_DISTANCE = 9;

/**
 * Cuida dos dois botões do mouse e da tecla de jogar.
 *
 * Avisa quem precisa saber: `body:hit`, `fuse:lit`, `block:placed`, `block:thrown`,
 * `workbench:opened` e `message`.
 */
export class Hands {
  /** Corpo que está sendo segurado, ou `null`. */
  held = null;
  #nextHit = 0;
  #nextBlock = 0;

  /** Junta a mira, as ferramentas e as partes do mundo em que as mãos mexem. */
  constructor(parts) {
    this.player = parts.player;
    this.aim = parts.aim;
    this.mining = parts.mining;
    this.ragdoll = parts.ragdoll;
    this.survival = parts.survival;
    this.inventory = parts.inventory;
    this.entities = parts.entities;
    this.world = parts.world;
    this.field = parts.field;
    this.particles = parts.particles;
    this.input = parts.input;
    this.options = parts.options;
    this.events = parts.events;
  }

  /** Larga tudo na hora, por exemplo quando o jogador amolece. */
  letGo() {
    this.held = null;
    this.mining.stop();
  }

  /** O botão esquerdo acabou de ser apertado: o primeiro golpe não espera. */
  readyToHit() {
    this.#nextHit = 0;
  }

  /** Avança o que as mãos estão fazendo. */
  step(dt) {
    const { player, aim, mining, input } = this;
    aim.update();
    player.armSwing = Math.max(0, player.armSwing - dt * 4.2);
    this.#nextBlock -= dt;
    this.#nextHit -= dt;
    if (this.ragdoll.isActive) {
      mining.stop();
      return;
    }
    const direction = player.lookDirection;
    if (input.leftButton && aim.body && this.#nextHit <= 0) this.#hit(aim.body, direction);
    if (input.leftButton && aim.block) mining.dig(aim.block, dt);
    else mining.stop();
    const canRepeat = input.rightButton && this.#nextBlock <= 0 && !this.held;
    if (canRepeat && aim.block && aim.block.id !== BARREL) this.use();
    if (this.held) this.#carry(direction, dt);
  }

  /** Quanto dano um golpe faz com o que está na mão. */
  #hitDamage(tool) {
    if (!tool) return 1;
    if (tool.type === SWORD) return 1.5 + tool.tier * 1.5;
    if (tool.type === AXE) return 1 + tool.tier * 0.8;
    return 1.5;
  }

  /** Bate em um corpo solto. */
  #hit(body, direction) {
    this.#nextHit = SECONDS_BETWEEN_HITS;
    this.player.armSwing = 1;
    const knockback = body.species?.knockback ?? 1;
    for (let i = 0; i < CORNERS * 3; i += 3) {
      const strength = (0.6 + 0.5 * random()) * knockback;
      body.velocities[i] += direction[0] * 10 * strength;
      body.velocities[i + 1] += (direction[1] * 8 + 4.5) * strength;
      body.velocities[i + 2] += direction[2] * 10 * strength;
    }
    if (body.species?.isBoss) body.thinkIn = Math.max(body.thinkIn, 0.2);
    else body.thinkIn = body.isFoe ? 0.7 : 1.5;
    if (body.state === WARNING) body.state = CALM;
    const tool = this.inventory.heldTool;
    body.health -= (body.state === DIZZY ? 2 : 1) * this.#hitDamage(tool);
    // só a espada foi feita para bater; o resto gasta o dobro
    this.inventory.wearTool(tool && tool.type === SWORD ? 1 : 2);
    this.particles.burst(...body.center, body.color || ITEM_COLORS[body.id], 6);
    this.events.emit('body:hit');
  }

  /** Botão direito: agarra, acende, abre a bancada, come ou coloca, conforme a mira. */
  use() {
    const { aim } = this;
    if (aim.body) {
      this.#grab(aim.body);
      return;
    }
    if (!aim.block) return;
    this.#nextBlock = SECONDS_BETWEEN_BLOCKS;
    const { block, id } = aim.block;
    if (id === BARREL) this.#lightBarrel(block);
    else if (id === WORKBENCH && !this.input.crouch) this.events.emit('workbench:opened');
    else if (this.inventory.selectedItem === FRUIT) this.survival.eat();
    else this.#place(aim.block);
  }

  /** Agarra um corpo; um barril acende na hora. */
  #grab(body) {
    if (body.species?.isBoss) {
      this.events.emit('message', 'Pesado demais para agarrar!');
      return;
    }
    this.held = body;
    body.isHeld = true;
    if (body.kind === BLOCK && body.id === BARREL && !body.fuse) {
      body.fuse = 2.4;
      this.events.emit('fuse:lit');
    }
  }

  /** Acende um barril do mundo, que se solta e vai explodir. */
  #lightBarrel([x, y, z]) {
    this.world.setBlock(x, y, z, AIR);
    const barrel = new LooseBlock(x + 0.5, y + 0.5, z + 0.5, 0.95, BARREL);
    barrel.fuse = 2.2;
    barrel.kick(0, 3.5, 0, 0.6);
    this.entities.add(barrel);
    this.events.emit('fuse:lit');
    this.events.emit('message', 'Corre! Vai estourar!');
  }

  /** Avisa que o item da mão acabou; devolve `false` se ainda houver. */
  #isOut(id) {
    if (this.inventory.isAvailable(id)) return false;
    this.events.emit('message', `Acabou: ${ITEMS[id].name}`);
    return true;
  }

  /** Coloca o bloco da mão ao lado do bloco na mira. */
  #place({ block, normal }) {
    const { inventory, world } = this;
    const id = inventory.selectedItem;
    if (!isBlock(id)) return;
    const [x, y, z] = block.map((value, axis) => value + normal[axis]);
    if (y >= WORLD_HEIGHT || SOLID[world.getBlock(x, y, z)]) return;
    if (this.#isOut(id) || this.#overlapsPlayer(x, y, z)) return;
    world.setBlock(x, y, z, id);
    inventory.consume(id);
    this.player.armSwing = 1;
    this.field.squeezeBlock(x, y, z);
    this.field.push([x + 0.5, y + 0.5, z + 0.5], [0, 0, 0], 2.6, 2.2);
    this.events.emit('block:placed');
    inventory.refresh();
  }

  /** Diz se um bloco ficaria dentro do jogador. */
  #overlapsPlayer(x, y, z) {
    const { player } = this;
    return (
      x + 1 > player.x - HALF_WIDTH &&
      x < player.x + HALF_WIDTH &&
      z + 1 > player.z - HALF_WIDTH &&
      z < player.z + HALF_WIDTH &&
      y + 1 > player.y &&
      y < player.y + HEIGHT
    );
  }

  /** Joga o bloco da mão para a frente. */
  throwBlock() {
    const { player, inventory } = this;
    if (this.ragdoll.isActive) return;
    const id = inventory.selectedItem;
    if (!isBlock(id) || this.#isOut(id)) return;
    inventory.consume(id);
    inventory.refresh();
    const direction = player.lookDirection;
    const start = [player.x, player.y + EYE_HEIGHT - 0.15, player.z];
    const obstacle = castRay(this.world, start, direction, 1.1);
    const distance = obstacle ? Math.max(0, obstacle.distance - 0.5) : 0.9;
    const place = start.map((value, axis) => value + direction[axis] * distance);
    const block = new LooseBlock(...place, 0.7, id);
    block.kick(
      player.vx + direction[0] * THROW_SPEED,
      player.vy * 0.5 + direction[1] * THROW_SPEED + 2.5,
      player.vz + direction[2] * THROW_SPEED,
      1.6,
    );
    if (id === BARREL) {
      block.fuse = 2;
      this.events.emit('fuse:lit');
    }
    this.entities.add(block);
    player.armSwing = 1;
    this.events.emit('block:thrown');
  }

  /** Leva o corpo agarrado para a frente do jogador; solta se o botão soltar ou se ele escapar. */
  #carry(direction, dt) {
    const { player, held: body } = this;
    const canHold = this.input.rightButton && this.entities.has(body);
    if (!canHold || !isNear(body.center, player, ESCAPE_DISTANCE)) {
      body.isHeld = false;
      this.held = null;
      return;
    }
    const { eyes } = player;
    const place = eyes.map((value, axis) => value + direction[axis] * HOLD_DISTANCE);
    for (let i = 0; i < CORNERS; i++) {
      // puxa mais por cima, para o corpo ficar pendurado
      const pull = isTopCorner(i) ? 1.5 : 0.5;
      for (let axis = 0; axis < 3; axis++) {
        body.velocities[i * 3 + axis] +=
          ((place[axis] - body.center[axis]) * 70 * pull - body.averageVelocity[axis] * 9) * dt;
      }
      body.velocities[i * 3 + 1] += GRAVITY * dt;
    }
  }
}
