/** Barra rápida, vida e fôlego: o que fica na tela enquanto se joga. */
import { ITEMS } from '../content/items.js';
import { isTool } from '../content/tools.js';
import { clamp } from '../core/math.js';
import { byId } from './dom.js';
import { itemIcon } from './icons.js';
import { wearStyle } from './item-view.js';

const HEARTS = 10;
const HEALTH_PER_HEART = 2;
/** O fôlego só aparece quando começa a faltar. */
const PLENTY_OF_AIR = 11.5;
const NAME_SECONDS = 1.4;

/** Desenha a parte de baixo da tela. */
export class Hud {
  #bar = byId('bar');
  #health = byId('hp');
  #air = byId('air');
  #stats = byId('stats');
  #name = byId('name');
  #nameTimer;

  /** Lê o inventário, as opções e a vida. */
  constructor({ inventory, options, survival }) {
    this.inventory = inventory;
    this.options = options;
    this.survival = survival;
    this.#health.innerHTML = '<i></i>'.repeat(HEARTS);
    inventory.hotbar.forEach((_, slot) => this.#addSlot((slot + 1) % 10));
  }

  /** Cria um lugar da barra rápida, com o número da tecla dele. */
  #addSlot(key) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<i>${key}</i><div class="ico"></div><b></b><u></u>`;
    this.#bar.append(slot);
  }

  /** Redesenha tudo. */
  draw() {
    this.drawStats();
    this.inventory.hotbar.forEach((id, i) => this.#drawSlot(this.#bar.children[i], id, i));
  }

  /** Ícone, quantidade e desgaste de um lugar da barra. */
  #drawSlot(slot, id, index) {
    const { inventory } = this;
    slot.querySelector('.ico').style.background = itemIcon(id);
    slot.classList.toggle('on', index === inventory.selected);
    slot.querySelector('b').textContent = this.#quantityText(id);
    slot.querySelector('u').style.cssText = wearStyle(id, this);
  }

  /** Quantidade de um item; uma ferramenta sozinha não mostra número. */
  #quantityText(id) {
    const quantity = this.inventory.counts[id];
    if (!id || (isTool(id) && quantity < 2)) return '';
    return this.options.freeMode ? '∞' : quantity;
  }

  /** Redesenha só a vida e o fôlego. */
  drawStats() {
    const { health, air } = this.survival;
    [...this.#health.children].forEach((heart, i) => {
      const filled = clamp(health - i * HEALTH_PER_HEART, 0, HEALTH_PER_HEART);
      heart.style.setProperty('--f', `${(filled / HEALTH_PER_HEART) * 100}%`);
    });
    this.#air.textContent = air < PLENTY_OF_AIR ? `Fôlego ${Math.max(0, Math.ceil(air))}` : '';
    this.#stats.style.display = this.options.freeMode ? 'none' : '';
  }

  /** Mostra por um instante o nome do item escolhido. */
  showItemName() {
    const id = this.inventory.selectedItem;
    this.#name.textContent = id ? ITEMS[id].name : '';
    this.#name.style.opacity = 1;
    clearTimeout(this.#nameTimer);
    this.#nameTimer = setTimeout(() => (this.#name.style.opacity = 0), NAME_SECONDS * 1000);
  }
}
