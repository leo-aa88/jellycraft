import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as blocks from '../../../src/content/blocks.js';
import { GOALS } from '../../../src/content/goals.js';
import * as items from '../../../src/content/items.js';
import { RECIPES } from '../../../src/content/recipes.js';
import { AXE, PICKAXE, SHOVEL, SWORD } from '../../../src/content/tool-types.js';
import * as tools from '../../../src/content/tools.js';
import { loadOriginal, plain } from '../../support/original-game.js';

const original = loadOriginal();
const read = (name) => plain(original.read(name));

describe('blocos e itens', () => {
  it('têm os mesmos números, nomes, cores e dureza do original', () => {
    const before = read('B');
    assert.equal(items.ITEMS.length, before.length);
    for (const [id, item] of before.entries()) {
      const { name, color, hardness } = items.ITEMS[id] ?? {};
      assert.deepEqual([name, color, hardness], [item?.n, item?.c, item?.t], `item ${id}`);
    }
    assert.deepEqual(items.ITEM_COLORS, read('COL'));
  });

  it('não repetem números', () => {
    const ids = Object.values(blocks.BLOCK_ID);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(Object.keys(blocks.BLOCKS).length, ids.length);
  });

  it('têm as mesmas propriedades do original', () => {
    const [ground, kind, need] = [original.read('GROUND'), read('KIND'), read('NEED')];
    assert.deepEqual(plain(blocks.SOLID), read('solid'));
    assert.deepEqual(plain(blocks.OPAQUE), read('opaque'));
    for (let id = 1; id < 20; id++) {
      assert.equal(Boolean(blocks.GROUND[id]), ground.has(id), `terreno ${id}`);
      assert.equal(blocks.BLOCKS[id].tool, kind[id], `ferramenta ${id}`);
      assert.equal(blocks.BLOCKS[id].tier, need[id], `nível ${id}`);
    }
  });

  it('só blocos podem ser colocados no mundo', () => {
    assert.equal(items.isBlock(blocks.MOSS), true);
    assert.equal(items.isBlock(blocks.WORKBENCH), true);
    for (const id of [0, items.FRUIT, items.ROD, 24]) assert.equal(items.isBlock(id), false);
  });
});

describe('ferramentas', () => {
  it('o número diz o tipo e o nível', () => {
    for (const type of [PICKAXE, AXE, SHOVEL, SWORD]) {
      for (const tier of [1, 2, 3]) {
        const id = tools.toolId(type, tier);
        assert.ok(tools.isTool(id));
        assert.equal(tools.toolType(id), type);
        assert.equal(tools.toolTier(id), tier);
        assert.equal(tools.maxUses(id), read('TDUR')[tier - 1]);
      }
    }
    assert.equal(tools.isTool(items.ROD), false);
  });

  it('diz qual picareta falta', () => {
    assert.equal(tools.pickaxeNameForTier(2), 'Picareta de Basalto');
  });
});

describe('receitas', () => {
  it('são as mesmas do original, na mesma ordem', () => {
    const before = read('RC').map((r) => [r.o, r.q, r.w, r.h, r.c]);
    const now = RECIPES.map((r) => [r.output, r.quantity, r.width, r.height, r.cells]);
    assert.deepEqual(now, before);
  });

  it('usam e produzem só itens que existem', () => {
    for (const recipe of RECIPES) {
      assert.ok(items.ITEMS[recipe.output]);
      assert.equal(recipe.cells.length, recipe.width * recipe.height);
      for (const id of recipe.cells) assert.ok(id === 0 || items.ITEMS[id]);
    }
  });
});

describe('objetivos', () => {
  it('têm os mesmos textos e condições do original', () => {
    const before = original.read('GOALS');
    assert.deepEqual(
      GOALS.map((goal) => goal.text),
      plain(before.map(([text]) => text)),
    );
    const inventory = original.read('inv');
    for (const [index, goal] of GOALS.entries()) {
      for (let id = 0; id < 36; id++) {
        inventory.fill(0);
        if (id) inventory[id] = 1;
        const has = (...ids) => ids.includes(id);
        const now = goal.isDone({ has, usingWorkbench: false, survivedNight: false });
        assert.equal(now, before[index][1](), `objetivo ${index} com o item ${id}`);
      }
    }
    assert.equal(GOALS[3].isDone({ has: () => false, usingWorkbench: true }), true);
    assert.equal(GOALS[8].isDone({ has: () => false, survivedNight: true }), true);
  });
});
