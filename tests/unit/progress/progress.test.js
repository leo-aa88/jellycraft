import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LOG } from '../../../src/content/blocks.js';
import { DayCycle } from '../../../src/progress/day-cycle.js';
import { GoalTracker } from '../../../src/progress/goals.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createBag, recordEvents } from '../../support/simulation.js';

describe('passagem do dia', () => {
  it('sol e claridade são os do original em qualquer hora', () => {
    const original = loadOriginal();
    const dayCycle = new DayCycle();
    for (let time = 0; time < 1; time += 0.01) {
      dayCycle.time = time;
      dayCycle.updateDaylight();
      original.read(`day = ${time}`);
      assert.deepEqual(dayCycle.sunDirection(), plain(original.read('env().sun')));
      assert.equal(dayCycle.daylight, original.read('dayF'));
    }
  });

  it('um dia dura 480 segundos e começa às 8', () => {
    const dayCycle = new DayCycle();
    assert.equal(dayCycle.hour, 8);
    dayCycle.advance(240);
    assert.equal(dayCycle.hour, 20);
    dayCycle.advance(240);
    assert.ok(Math.abs(dayCycle.time - 0.12) < 1e-9);
  });

  it('a noite só conta como sobrevivida quando amanhece, e uma vez só', () => {
    const dayCycle = new DayCycle();
    assert.equal(dayCycle.updateNights(), false);
    dayCycle.daylight = 0.1;
    assert.equal(dayCycle.updateNights(), false);
    assert.equal(dayCycle.survivedNight, false);
    dayCycle.daylight = 0.5;
    assert.equal(dayCycle.updateNights(), false);
    dayCycle.daylight = 0.9;
    assert.equal(dayCycle.updateNights(), true);
    assert.equal(dayCycle.updateNights(), false);
    assert.equal(dayCycle.survivedNight, true);
  });
});

describe('objetivos', () => {
  /** Objetivos ligados a um inventário vazio. */
  function createGoals() {
    const bag = createBag();
    const dayCycle = new DayCycle();
    const goals = new GoalTracker(bag.inventory, bag.craftingGrid, dayCycle, bag.events);
    return { ...bag, dayCycle, goals };
  }

  it('avança quando o objetivo é cumprido e avisa', () => {
    const { goals, inventory, events } = createGoals();
    const list = recordEvents(events, 'goal:reached');
    goals.update();
    assert.equal(goals.completed, 0);
    const first = goals.currentText;
    inventory.give(LOG);
    goals.update();
    assert.equal(goals.completed, 1);
    assert.equal(list.length, 1);
    assert.notEqual(goals.currentText, first);
  });

  it('segue na mesma ordem do original com itens ao acaso', () => {
    const original = loadOriginal();
    const { goals, inventory } = createGoals();
    for (let id = 1; id < 36; id++) {
      inventory.counts[id] = 1;
      original.read(`inv[${id}] = 1; stepGoals()`);
      goals.update();
      assert.equal(goals.completed, original.read('goal'), `item ${id}`);
    }
  });

  it('depois do último não há mais texto', () => {
    const { goals, inventory, craftingGrid, dayCycle } = createGoals();
    inventory.counts.fill(1);
    craftingGrid.size = 3;
    dayCycle.nights = 2;
    goals.update();
    goals.update();
    goals.update();
    assert.equal(goals.currentText, null);
  });
});
