/** Grade de montagem: o formato importa, em qualquer canto e também espelhado. */
import { RECIPES } from '../content/recipes.js';
import { isTool } from '../content/tools.js';

/** Tamanho da grade da mochila e da bancada. */
export const BAG_SIZE = 2;
export const WORKBENCH_SIZE = 3;

/** Conta quantos de cada item uma receita pede. */
export function ingredientsOf(recipe) {
  const needed = {};
  for (const id of recipe.cells) if (id) needed[id] = (needed[id] || 0) + 1;
  return needed;
}

/** Compara uma receita com o que está na grade. */
function matches(recipe, shape) {
  const { width, height, cells } = shape;
  if (recipe.width !== width || recipe.height !== height) return false;
  const mirrored = (i) => Math.floor(i / width) * width + width - 1 - (i % width);
  return (
    recipe.cells.every((id, i) => id === cells[i]) ||
    recipe.cells.every((id, i) => id === cells[mirrored(i)])
  );
}

/**
 * Guarda os itens que estão na grade. Cada lugar tem `{ id, count }` ou nada.
 *
 * Avisa quem precisa saber: `grid:item-added` e `item:crafted`.
 */
export class CraftingGrid {
  size = BAG_SIZE;
  cells = [];

  /** Tira itens do inventário e devolve para ele. */
  constructor(inventory, options, events) {
    this.inventory = inventory;
    this.options = options;
    this.events = events;
  }

  /** Está usando a grade grande, da bancada. */
  get isWorkbench() {
    return this.size === WORKBENCH_SIZE;
  }

  /** Recorta só a parte ocupada da grade; `null` se estiver vazia. */
  #shape() {
    const { size, cells } = this;
    const used = [];
    for (let i = 0; i < size * size; i++) if (cells[i]) used.push([i % size, Math.floor(i / size)]);
    if (!used.length) return null;
    const columns = used.map(([x]) => x);
    const rows = used.map(([, y]) => y);
    const [left, top] = [Math.min(...columns), Math.min(...rows)];
    const width = Math.max(...columns) - left + 1;
    const height = Math.max(...rows) - top + 1;
    const ids = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) ids.push(cells[(y + top) * size + x + left]?.id ?? 0);
    }
    return { width, height, cells: ids };
  }

  /** Receita que a grade forma agora, ou `null`. */
  findRecipe() {
    const shape = this.#shape();
    if (!shape) return null;
    return RECIPES.find((recipe) => matches(recipe, shape)) || null;
  }

  /** Devolve ao inventário tudo o que está na grade. */
  returnItems() {
    for (const cell of this.cells) if (cell) this.inventory.give(cell.id, cell.count);
    this.cells = [];
  }

  /** Põe um item em um lugar; se não puder, tira o que estiver lá. */
  put(index, id) {
    const cell = this.cells[index];
    const fits = !cell || cell.id === id;
    if (id && this.inventory.isAvailable(id) && fits && !isTool(id)) {
      this.inventory.consume(id);
      if (cell) cell.count++;
      else this.cells[index] = { id, count: 1 };
      this.events.emit('grid:item-added');
    } else if (cell) this.take(index);
  }

  /** Tira um item de um lugar e devolve ao inventário. */
  take(index) {
    const cell = this.cells[index];
    if (!cell) return;
    if (!this.options.freeMode) this.inventory.give(cell.id);
    if (--cell.count <= 0) this.cells[index] = null;
  }

  /** Cria o item que a grade forma, gastando um de cada lugar. */
  craft() {
    const recipe = this.findRecipe();
    if (!recipe) return;
    this.cells.forEach((cell, index) => {
      if (cell && --cell.count <= 0) this.cells[index] = null;
    });
    this.inventory.give(recipe.output, recipe.quantity);
    this.events.emit('item:crafted');
  }

  /** Monta uma receita na grade, já gastando os itens. */
  fill(recipe) {
    this.returnItems();
    recipe.cells.forEach((id, i) => {
      if (!id) return;
      this.inventory.consume(id);
      const index = Math.floor(i / recipe.width) * this.size + (i % recipe.width);
      this.cells[index] = { id, count: 1 };
    });
  }

  /** Quantos de um item o jogador tem, contando os que estão na grade. */
  countWithGrid(id) {
    let total = this.inventory.counts[id];
    for (const cell of this.cells) if (cell && cell.id === id) total += cell.count;
    return total;
  }

  /** Diz se uma receita cabe na grade atual. */
  fits(recipe) {
    return recipe.width <= this.size && recipe.height <= this.size;
  }

  /** Diz se dá para montar uma receita agora. */
  canMake(recipe) {
    if (!this.fits(recipe)) return false;
    if (this.options.freeMode) return true;
    return Object.entries(ingredientsOf(recipe)).every(
      ([id, needed]) => this.countWithGrid(Number(id)) >= needed,
    );
  }
}
