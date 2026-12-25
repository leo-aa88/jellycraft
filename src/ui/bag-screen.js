/** Mochila: itens, grade de montagem, barra rápida e livro de receitas. */
import { BEDROCK, WATER } from '../content/blocks.js';
import { FRUIT, ITEMS } from '../content/items.js';
import { RECIPES } from '../content/recipes.js';
import { ingredientsOf } from '../inventory/crafting-grid.js';
import { byId, setShown } from './dom.js';
import { itemIcon } from './icons.js';
import { itemCell } from './item-view.js';

const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;
/** Distância entre a ponta do mouse e o canto do item arrastado. */
const GHOST_OFFSET = 18;
/** Coisas que nunca aparecem na mochila. */
const HIDDEN_ITEMS = [WATER, BEDROCK];

/** Mostra a mochila e cuida dos cliques nela. */
export class BagScreen {
  isOpen = false;
  /** Item escolhido por último; é ele que vai para a grade ou para a barra. */
  #picked = 0;
  #isDragging = false;
  #ghost = byId('ghost');

  /** Usa o inventário, a grade, as opções, a vida (para comer) e os avisos. */
  constructor({ inventory, craftingGrid, options, survival, events }) {
    this.inventory = inventory;
    this.craftingGrid = craftingGrid;
    this.options = options;
    this.survival = survival;
    this.events = events;
    this.root = byId('bag');
    this.root.addEventListener('pointerdown', (event) => this.#press(event));
    addEventListener('pointermove', (event) => this.#moveGhost(event));
    addEventListener('pointerup', (event) => this.#release(event));
  }

  /** Abre sem nada escolhido. */
  open() {
    this.#picked = 0;
    this.isOpen = true;
    this.draw();
    setShown(this.root, true);
  }

  /** Fecha. */
  close() {
    this.isOpen = false;
    setShown(this.root, false);
  }

  /** Redesenha tudo. */
  draw() {
    this.inventory.refresh();
    this.#drawGrid();
    this.#drawResult();
    this.#drawItems();
    this.#drawHotbar();
    this.#drawRecipes();
  }

  /** Grade de montagem: 2 por 2 na mochila, 3 por 3 na bancada. */
  #drawGrid() {
    const { size, cells, isWorkbench } = this.craftingGrid;
    byId('bagT').textContent = isWorkbench ? 'Bancada' : 'Mochila';
    byId('grid').style.gridTemplateColumns = `repeat(${size},56px)`;
    byId('grid').innerHTML = Array.from({ length: size * size }, (_, i) => {
      const { id, count } = cells[i] ?? { id: 0, count: 0 };
      return itemCell(id, count, `data-cell="${i}"`, this);
    }).join('');
  }

  /** O que a grade faria agora. */
  #drawResult() {
    const recipe = this.craftingGrid.findRecipe();
    byId('out').innerHTML = recipe
      ? itemCell(recipe.output, recipe.quantity, 'data-out="1"', this)
      : itemCell(0, 0, '', this);
    byId('outN').textContent = recipe ? ITEMS[recipe.output].name : '';
  }

  /** Todos os itens que o jogador tem; no modo livre, todos os que existem. */
  #drawItems() {
    const buttons = ITEMS.map((item, id) => {
      const isListed = item && !HIDDEN_ITEMS.includes(id) && this.inventory.isAvailable(id);
      return isListed ? this.#itemButton(id) : '';
    });
    byId('inv').innerHTML = buttons.join('') || 'Vazia. Quebre um tronco para começar!';
  }

  /** Botão de um item da mochila. */
  #itemButton(id) {
    const selected = this.#picked === id ? ' sel' : '';
    const quantity = this.options.freeMode ? '∞' : this.inventory.counts[id];
    const icon = `<div class="ico" style='background:${itemIcon(id)}'></div>`;
    const label = `<span>${ITEMS[id].name} <b>${quantity}</b></span>`;
    return `<button class="it${selected}" data-id="${id}">${icon}${label}</button>`;
  }

  /** Cópia da barra rápida, para onde dá para arrastar itens. */
  #drawHotbar() {
    const { hotbar, counts } = this.inventory;
    byId('hb').innerHTML = hotbar
      .map((id, slot) => {
        const quantity = this.options.freeMode ? 0 : counts[id];
        return itemCell(id, quantity, `data-slot="${slot}"`, this);
      })
      .join('');
  }

  /** Livro de receitas. */
  #drawRecipes() {
    byId('recs').replaceChildren(...RECIPES.map((recipe) => this.#recipeButton(recipe)));
  }

  /** Botão de uma receita: monta tudo na grade com um clique, se houver material. */
  #recipeButton(recipe) {
    const button = document.createElement('button');
    button.className = 'rec';
    button.disabled = !this.craftingGrid.canMake(recipe);
    const cells = recipe.cells
      .map((id) => `<i style='background:${id ? itemIcon(id) : '#ffffff12'}'></i>`)
      .join('');
    const shape = `<div class="mini" style="grid-template-columns:repeat(${recipe.width},14px)">${cells}</div>`;
    const name = `${recipe.quantity > 1 ? `${recipe.quantity}x ` : ''}${ITEMS[recipe.output].name}`;
    const icon = `<div class="ico" style='background:${itemIcon(recipe.output)}'></div>`;
    button.innerHTML = `${shape}<div>${name}<small>${this.#recipeHelp(recipe)}</small></div>${icon}`;
    button.onclick = () => {
      this.craftingGrid.fill(recipe);
      this.draw();
    };
    return button;
  }

  /** Materiais de uma receita, ou o aviso de que ela só cabe na bancada. */
  #recipeHelp(recipe) {
    if (!this.craftingGrid.fits(recipe)) return 'Precisa da Bancada';
    return Object.entries(ingredientsOf(recipe))
      .map(([id, quantity]) => `${quantity} ${ITEMS[id].name}`)
      .join(' + ');
  }

  /** Clique: escolhe um item, mexe na grade, cria o resultado ou troca a barra rápida. */
  #press(event) {
    const target = event.target.closest('[data-id],[data-cell],[data-out],[data-slot]');
    if (!target) return;
    const { id, cell, out, slot } = target.dataset;
    if (id) this.#pickItem(Number(id), event.button);
    else if (cell && event.button === RIGHT_BUTTON) this.craftingGrid.take(Number(cell));
    else if (cell) this.craftingGrid.put(Number(cell), this.#picked);
    else if (out) this.craftingGrid.craft();
    else this.#assignSlot(Number(slot));
    event.preventDefault();
    this.draw();
  }

  /** Escolhe um item e começa a arrastá-lo; na fruta, o botão direito come. */
  #pickItem(id, button) {
    this.#picked = id;
    if (button === LEFT_BUTTON) {
      this.#isDragging = true;
      this.#ghost.style.background = itemIcon(id);
    }
    if (id === FRUIT && button === RIGHT_BUTTON) this.survival.eat();
  }

  /** Põe o item escolhido em um lugar da barra rápida. */
  #assignSlot(slot) {
    if (!this.#picked) return;
    this.inventory.assignSlot(slot, this.#picked);
    this.events.emit('slot:assigned');
  }

  /** O item arrastado segue o mouse. */
  #moveGhost({ clientX, clientY }) {
    if (!this.#isDragging) return;
    const { style } = this.#ghost;
    style.display = 'block';
    style.left = `${clientX - GHOST_OFFSET}px`;
    style.top = `${clientY - GHOST_OFFSET}px`;
  }

  /** Solta o item arrastado na grade ou na barra rápida. */
  #release({ clientX, clientY }) {
    if (!this.#isDragging) return;
    this.#isDragging = false;
    this.#ghost.style.display = 'none';
    const under = document.elementFromPoint(clientX, clientY);
    const target = under?.closest('[data-cell],[data-slot]');
    if (!target || !this.isOpen) return;
    const { cell, slot } = target.dataset;
    if (cell) this.craftingGrid.put(Number(cell), this.#picked);
    else this.#assignSlot(Number(slot));
    this.draw();
  }
}
