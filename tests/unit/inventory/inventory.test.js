import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CLAY, LOG, MOSS } from '../../../src/content/blocks.js';
import { FRUIT } from '../../../src/content/items.js';
import { PICKAXE } from '../../../src/content/tool-types.js';
import { maxUses, toolId } from '../../../src/content/tools.js';
import { createBag, recordEvents } from '../../support/simulation.js';

const WOOD_PICKAXE = toolId(PICKAXE, 1);

describe('inventário', () => {
  it('começa só com duas frutas', () => {
    const { inventory } = createBag();
    assert.equal(inventory.counts[FRUIT], 2);
    assert.equal(
      inventory.counts.reduce((sum, count) => sum + count, 0),
      2,
    );
  });

  it('item novo vai para o primeiro lugar vazio da barra, uma vez só', () => {
    const { inventory } = createBag();
    inventory.give(MOSS);
    inventory.give(CLAY, 3);
    inventory.give(MOSS);
    assert.deepEqual(inventory.hotbar.slice(0, 3), [MOSS, CLAY, 0]);
    assert.equal(inventory.counts[MOSS], 2);
  });

  it('com a barra cheia, o item fica só na mochila', () => {
    const { inventory } = createBag();
    for (let id = 1; id <= 11; id++) inventory.give(id);
    assert.equal(inventory.hotbar.includes(11), false);
    assert.equal(inventory.counts[11], 1);
  });

  it('item que acabou sai da barra', () => {
    const { inventory } = createBag();
    inventory.give(MOSS);
    inventory.consume(MOSS);
    inventory.refresh();
    assert.equal(inventory.selectedItem, 0);
  });

  it('a barra dá a volta nas pontas', () => {
    const { inventory } = createBag();
    inventory.select(-1);
    assert.equal(inventory.selected, 9);
    inventory.select(10);
    assert.equal(inventory.selected, 0);
  });

  it('trocar um item de lugar na barra troca os dois', () => {
    const { inventory } = createBag();
    inventory.give(MOSS);
    inventory.give(CLAY);
    inventory.assignSlot(0, CLAY);
    assert.deepEqual(inventory.hotbar.slice(0, 2), [CLAY, MOSS]);
    inventory.assignSlot(5, LOG);
    assert.equal(inventory.hotbar[5], LOG);
  });

  it('no modo livre nada acaba e tudo pode ser usado', () => {
    const { inventory, options } = createBag();
    options.values.inf = true;
    assert.equal(inventory.isAvailable(MOSS), true);
    inventory.consume(FRUIT);
    assert.equal(inventory.counts[FRUIT], 2);
  });

  it('recomeçar volta às duas frutas, no último lugar da barra', () => {
    const { inventory } = createBag();
    inventory.give(WOOD_PICKAXE);
    inventory.reset();
    assert.deepEqual(inventory.hotbar, [0, 0, 0, 0, 0, 0, 0, 0, 0, FRUIT]);
    assert.equal(inventory.counts[WOOD_PICKAXE], 0);
    assert.deepEqual(inventory.usesLeft, {});
  });
});

describe('desgaste', () => {
  it('a ferramenta quebra no último uso e a próxima começa nova', () => {
    const { inventory, events } = createBag();
    inventory.give(WOOD_PICKAXE, 2);
    const broken = recordEvents(events, 'tool:broken');
    const uses = maxUses(WOOD_PICKAXE);
    for (let i = 1; i < uses; i++) inventory.wearTool();
    assert.equal(broken.length, 0);
    assert.equal(inventory.condition(WOOD_PICKAXE), 1 / uses);
    inventory.wearTool();
    assert.deepEqual(broken, [['tool:broken', { id: WOOD_PICKAXE }]]);
    assert.equal(inventory.counts[WOOD_PICKAXE], 1);
    assert.equal(inventory.condition(WOOD_PICKAXE), 1);
    inventory.wearTool(uses);
    assert.equal(inventory.heldTool, null);
  });

  it('diz o tipo e o nível da ferramenta na mão', () => {
    const { inventory } = createBag();
    inventory.give(WOOD_PICKAXE);
    assert.deepEqual(inventory.heldTool, { id: WOOD_PICKAXE, type: PICKAXE, tier: 1 });
    inventory.give(MOSS);
    inventory.select(1);
    assert.equal(inventory.heldTool, null);
  });

  it('no modo livre não gasta', () => {
    const { inventory, options } = createBag();
    inventory.give(WOOD_PICKAXE);
    options.values.inf = true;
    inventory.wearTool(999);
    assert.equal(inventory.condition(WOOD_PICKAXE), 1);
  });
});
