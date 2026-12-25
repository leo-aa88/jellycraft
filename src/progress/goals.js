/** Acompanha qual objetivo vem a seguir. */
import { GOALS } from '../content/goals.js';

/** No máximo tantos objetivos de uma vez, para quem já tinha feito vários. */
const MAX_PER_CHECK = 9;

/** Guarda o objetivo atual e avança quando ele é cumprido. */
export class GoalTracker {
  /** Quantos objetivos já foram cumpridos. */
  completed = 0;

  /** Olha o inventário, a bancada e os dias para saber o que já foi feito. */
  constructor(inventory, craftingGrid, dayCycle, events) {
    this.inventory = inventory;
    this.craftingGrid = craftingGrid;
    this.dayCycle = dayCycle;
    this.events = events;
  }

  /** Texto do objetivo atual, ou `null` se todos já foram cumpridos. */
  get currentText() {
    return GOALS[this.completed]?.text ?? null;
  }

  /** Confere a noite e os objetivos; avisa `night:survived` e `goal:reached`. */
  update() {
    if (this.dayCycle.updateNights()) this.events.emit('night:survived');
    const situation = {
      has: (...ids) => this.inventory.has(...ids),
      usingWorkbench: this.craftingGrid.isWorkbench,
      survivedNight: this.dayCycle.survivedNight,
    };
    let checks = 0;
    while (
      this.completed < GOALS.length &&
      GOALS[this.completed].isDone(situation) &&
      checks++ < MAX_PER_CHECK
    ) {
      this.completed++;
      this.events.emit('goal:reached');
      this.events.emit('progress:changed');
    }
  }
}
