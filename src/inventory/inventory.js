/** Os itens do jogador: quantidades, desgaste das ferramentas e barra rápida. */
import { FRUIT, ITEM_SLOTS } from '../content/items.js';
import { isTool, maxUses, toolTier, toolType } from '../content/tools.js';

const HOTBAR_SIZE = 10;
const STARTING_FRUIT = 2;

/** Quantidades de quem está começando. */
function startingCounts() {
  const counts = new Array(ITEM_SLOTS).fill(0);
  counts[FRUIT] = STARTING_FRUIT;
  return counts;
}

/**
 * Guarda os itens. No modo livre nada acaba nem gasta.
 *
 * Avisa quem precisa saber:
 * - `inventory:changed`: a barra rápida precisa ser redesenhada;
 * - `tool:broken` `{ id }`: uma ferramenta chegou ao fim;
 * - `progress:changed`: há algo novo para salvar.
 */
export class Inventory {
  /** Quantos de cada item, na posição do número dele. */
  counts = startingCounts();
  /** Quantos usos ainda restam na ferramenta em uso de cada tipo. */
  usesLeft = {};
  /** Itens da barra rápida; 0 é um lugar vazio. */
  hotbar = new Array(HOTBAR_SIZE).fill(0);
  /** Lugar escolhido na barra rápida. */
  selected = 0;

  /** Usa as opções para saber se o modo livre está ligado. */
  constructor(options, events) {
    this.options = options;
    this.events = events;
  }

  /** Volta aos itens de quem está começando. */
  reset() {
    this.counts = startingCounts();
    this.usesLeft = {};
    this.hotbar.fill(0);
    this.hotbar[HOTBAR_SIZE - 1] = FRUIT;
  }

  /** Item que está na mão, ou 0. */
  get selectedItem() {
    return this.hotbar[this.selected];
  }

  /** Diz se dá para usar um item agora: no modo livre, sempre. */
  isAvailable(id) {
    return this.options.freeMode || this.counts[id] > 0;
  }

  /** Diz se o jogador tem pelo menos um destes itens. */
  has(...ids) {
    return ids.some((id) => this.counts[id] > 0);
  }

  /** Recebe itens e, se houver espaço, põe na barra rápida. */
  give(id, quantity = 1) {
    this.counts[id] += quantity;
    if (isTool(id) && !this.usesLeft[id]) this.usesLeft[id] = maxUses(id);
    if (!this.hotbar.includes(id)) {
      const empty = this.hotbar.indexOf(0);
      if (empty >= 0) this.hotbar[empty] = id;
    }
    this.events.emit('progress:changed');
  }

  /** Gasta um item; no modo livre não gasta nada. */
  consume(id) {
    if (!this.options.freeMode) this.counts[id]--;
  }

  /** Ferramenta na mão (`id`, `type`, `tier`), ou `null`. */
  get heldTool() {
    const id = this.selectedItem;
    if (!isTool(id) || !this.isAvailable(id)) return null;
    return { id, type: toolType(id), tier: toolTier(id) };
  }

  /** Desgasta a ferramenta que está na mão. */
  wearTool(amount = 1) {
    const tool = this.heldTool;
    if (!tool || this.options.freeMode) return;
    const { id } = tool;
    this.usesLeft[id] -= amount;
    if (this.usesLeft[id] <= 0) {
      this.counts[id]--;
      this.usesLeft[id] = this.counts[id] > 0 ? maxUses(id) : 0;
      this.events.emit('tool:broken', { id });
    }
    this.events.emit('progress:changed');
    this.refresh();
  }

  /** Quanto resta de uma ferramenta, de 0 a 1. */
  condition(id) {
    return this.usesLeft[id] / maxUses(id);
  }

  /** Escolhe um lugar da barra rápida; depois do último vem o primeiro. */
  select(slot) {
    this.selected = (slot + HOTBAR_SIZE) % HOTBAR_SIZE;
    this.refresh();
  }

  /** Põe um item em um lugar da barra; se ele já estava nela, os dois trocam. */
  assignSlot(slot, id) {
    const current = this.hotbar.indexOf(id);
    if (current >= 0) this.hotbar[current] = this.hotbar[slot];
    this.hotbar[slot] = id;
    this.events.emit('progress:changed');
  }

  /** Tira da barra os itens que acabaram e pede para ela ser redesenhada. */
  refresh() {
    this.hotbar.forEach((id, slot) => {
      if (id && !this.options.freeMode && this.counts[id] <= 0) this.hotbar[slot] = 0;
    });
    this.events.emit('inventory:changed');
  }
}
