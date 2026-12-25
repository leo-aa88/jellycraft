/** Pedaços de página usados onde quer que um item apareça. */
import { isTool } from '../content/tools.js';
import { itemIcon } from './icons.js';

/** Largura da barrinha de desgaste de uma ferramenta nova, em % do quadrinho. */
const FULL_BAR = 76;

/** Cor da barrinha: verde, amarela e, perto de quebrar, vermelha. */
function wearColor(left) {
  if (left > 0.5) return '#8fc14f';
  return left > 0.2 ? '#f0b030' : '#e04a2c';
}

/** Estilo da barrinha de desgaste; vazio quando não há o que mostrar. */
export function wearStyle(id, { inventory, options }) {
  if (!isTool(id) || options.freeMode || !inventory.usesLeft[id]) return '';
  const left = inventory.condition(id);
  if (left >= 1) return '';
  return `display:block;width:${left * FULL_BAR}%;background:${wearColor(left)}`;
}

/** Quadradinho com um item. `data` diz o que ele é, para o clique saber o que fazer. */
export function itemCell(id, quantity, data, game) {
  const icon = `<div class="ico" style='background:${itemIcon(id)}'></div>`;
  const count = quantity > 1 ? `<b>${quantity}</b>` : '';
  return `<div class="cell" ${data}>${icon}${count}<u style="${wearStyle(id, game)}"></u></div>`;
}
