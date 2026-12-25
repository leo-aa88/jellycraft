/** Quebra blocos: quanto demora, o que gasta e o que cai. */
import { AIR, BLOCKS, LEAF } from '../content/blocks.js';
import { FRUIT, ITEM_COLORS, ITEMS } from '../content/items.js';
import { PICKAXE } from '../content/tool-types.js';
import { pickaxeNameForTier } from '../content/tools.js';
import { random } from '../core/math.js';
import { Drop } from '../entities/entity.js';

const FRUIT_CHANCE = 0.22;

/** Cuida do bloco que está sendo quebrado; avisa `block:scraped`, `block:broken` e `message`. */
export class Mining {
  /** Quanto do bloco já foi quebrado; em 1 ele se solta. */
  progress = 0;
  #blockName = '';

  /** Usa a ferramenta na mão e solta itens no mundo. */
  constructor({ player, inventory, entities, world, field, particles, options, events }) {
    this.player = player;
    this.inventory = inventory;
    this.entities = entities;
    this.world = world;
    this.field = field;
    this.particles = particles;
    this.options = options;
    this.events = events;
  }

  /** Para de quebrar e perde o que já tinha feito. */
  stop() {
    this.progress = 0;
  }

  /** Rapidez para quebrar um tipo de bloco com o que está na mão. */
  #speedFor(id) {
    if (this.options.freeMode) return 3;
    const tool = this.inventory.heldTool;
    const { tier, tool: rightTool } = BLOCKS[id];
    const isRightTool = tool && tool.type === rightTool;
    if (tier && !(isRightTool && tool.tier >= tier)) return 0.3;
    return isRightTool ? 1.1 + tool.tier * 0.75 : 1;
  }

  /** Continua quebrando o bloco que está na mira. */
  dig(target, dt) {
    const { player, field } = this;
    const { block, normal, id } = target;
    const name = block.join();
    if (name !== this.#blockName) {
      this.#blockName = name;
      this.progress = 0;
    }
    this.progress += (dt / ITEMS[id].hardness) * this.#speedFor(id);
    const center = block.map((value) => value + 0.5);
    if (player.armSwing <= 0) {
      player.armSwing = 1;
      const surface = center.map((value, axis) => value + normal[axis] * 0.5);
      field.push(
        surface,
        normal.map((value) => -value * 4),
        1.5,
      );
      this.events.emit('block:scraped');
    }
    field.push(center, [0, 0, 0], 1.3, -26 * dt * Math.min(this.progress, 1));
    if (this.progress < 1) return;
    this.progress = 0;
    this.#breakBlock(block, id);
  }

  /** Tira o bloco do mundo e solta o item, se a ferramenta servir. */
  #breakBlock([blockX, blockY, blockZ], id) {
    const { inventory, options } = this;
    const [x, y, z] = [blockX + 0.5, blockY + 0.5, blockZ + 0.5];
    this.world.setBlock(blockX, blockY, blockZ, AIR);
    this.field.push([x, y, z], [0, 0, 0], 2.4, -5);
    this.events.emit('block:broken');
    this.particles.burst(x, y, z, ITEM_COLORS[id], 9);
    const tool = inventory.heldTool;
    const neededTier = BLOCKS[id].tier || 0;
    inventory.wearTool();
    const canCollect = tool && tool.type === PICKAXE && tool.tier >= neededTier;
    if (!options.freeMode && neededTier && !canCollect) {
      const name = pickaxeNameForTier(neededTier);
      this.events.emit('message', `Precisa de uma ${name} (ou melhor) para coletar isso.`);
      return;
    }
    if (id === LEAF && random() < FRUIT_CHANCE) this.#toss(new Drop(x, y, z, 0.3, FRUIT), 3, 1);
    this.#toss(new Drop(x, y, z, 0.36, id), 3.5, 1.5);
  }

  /** Joga um item para cima, um pouco para um lado qualquer. */
  #toss(drop, up, spin) {
    drop.kick(random(-1.5, 1.5), up, random(-1.5, 1.5), spin);
    this.entities.add(drop);
  }
}
