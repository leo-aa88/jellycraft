/** Liga os avisos do jogo ao que aparece na tela. */
import { ITEMS } from '../content/items.js';

/** Diz o que cada aviso muda na interface. */
export function bindInterface(events, { hud, toast, effects, screens }) {
  events.on('message', (text) => toast.show(text));
  events.on('tool:broken', ({ id }) => toast.show(`${ITEMS[id].name} quebrou!`));
  events.on('night:survived', () =>
    toast.show('Amanheceu! As criaturas da noite derretem no sol.'),
  );
  events.on('inventory:changed', () => hud.draw());
  events.on('health:changed', () => hud.drawStats());
  events.on('workbench:opened', () => screens.openWorkbench());
  events.on('player:hurt', () => effects.flashHurt());
  events.on('player:died', () => effects.showLimpHelp(false));
  events.on('ragdoll:started', () => effects.showLimpHelp(true));
  events.on('ragdoll:stopped', () => effects.showLimpHelp(false));
  events.on('sap:hit', () => effects.showSap(true));
  events.on('sap:gone', () => effects.showSap(false));
}
