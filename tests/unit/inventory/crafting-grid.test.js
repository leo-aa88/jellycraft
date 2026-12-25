import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AMBER, LOG } from '../../../src/content/blocks.js';
import { RECIPES } from '../../../src/content/recipes.js';
import { BAG_SIZE, ingredientsOf, WORKBENCH_SIZE } from '../../../src/inventory/crafting-grid.js';
import { loadOriginal } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';
import { createBag, recordEvents } from '../../support/simulation.js';

/** Escreve números direto na grade. */
const setCells = (grid, ids) => (grid.cells = ids.map((id) => (id ? { id, count: 1 } : null)));

describe('formato das receitas', () => {
  it('cada receita vale em qualquer canto da bancada, normal ou espelhada', () => {
    const { craftingGrid } = createBag();
    craftingGrid.size = WORKBENCH_SIZE;
    for (const { width, height, cells, output } of RECIPES) {
      for (const mirrored of [false, true]) {
        for (let left = 0; left + width <= 3; left++) {
          for (let top = 0; top + height <= 3; top++) {
            const ids = new Array(9).fill(0);
            cells.forEach((id, i) => {
              const column = mirrored ? width - 1 - (i % width) : i % width;
              ids[(top + Math.floor(i / width)) * 3 + left + column] = id;
            });
            setCells(craftingGrid, ids);
            assert.equal(craftingGrid.findRecipe()?.output, output);
          }
        }
      }
    }
  });

  it('grades ao acaso formam o mesmo que no original', () => {
    const original = loadOriginal();
    const { craftingGrid } = createBag();
    const random = createRandom(4);
    const used = [...new Set(RECIPES.flatMap((recipe) => recipe.cells))];
    let found = 0;
    for (const size of [BAG_SIZE, WORKBENCH_SIZE]) {
      craftingGrid.size = size;
      for (let i = 0; i < 4000; i++) {
        const kinds = [0, used[Math.floor(random() * used.length)]];
        const ids = Array.from({ length: size * size }, () => kinds[random() < 0.5 ? 0 : 1]);
        setCells(craftingGrid, ids);
        original.read(
          `GS = ${size}; grid = ${JSON.stringify(ids)}.map((id) => id ? {id, n: 1} : null)`,
        );
        const recipe = craftingGrid.findRecipe();
        assert.equal(recipe?.output, original.read('match()?.o'));
        if (recipe) found++;
      }
    }
    assert.ok(found > 50);
  });
});

describe('itens na grade', () => {
  it('pôr tira do inventário; tirar e devolver põe de volta', () => {
    const { inventory, craftingGrid } = createBag();
    inventory.give(LOG, 3);
    craftingGrid.put(0, LOG);
    craftingGrid.put(0, LOG);
    craftingGrid.put(3, LOG);
    assert.equal(inventory.counts[LOG], 0);
    assert.equal(craftingGrid.countWithGrid(LOG), 3);
    craftingGrid.take(0);
    assert.equal(inventory.counts[LOG], 1);
    craftingGrid.returnItems();
    assert.equal(inventory.counts[LOG], 3);
    assert.equal(craftingGrid.countWithGrid(LOG), 3);
  });

  it('clicar com outro item tira o que está lá', () => {
    const { inventory, craftingGrid } = createBag();
    inventory.give(LOG);
    inventory.give(AMBER);
    craftingGrid.put(0, LOG);
    craftingGrid.put(0, AMBER);
    assert.equal(craftingGrid.cells[0], null);
    assert.equal(inventory.counts[AMBER], 1);
  });

  it('montar gasta um de cada lugar e entrega a receita', () => {
    const { inventory, craftingGrid, events } = createBag();
    const made = recordEvents(events, 'item:crafted');
    const recipe = RECIPES.find((option) => option.cells.length === 1);
    inventory.give(recipe.cells[0], 2);
    craftingGrid.put(0, recipe.cells[0]);
    craftingGrid.put(0, recipe.cells[0]);
    craftingGrid.craft();
    craftingGrid.craft();
    craftingGrid.craft();
    assert.equal(inventory.counts[recipe.output], recipe.quantity * 2);
    assert.equal(made.length, 2);
  });

  it('preencher uma receita põe cada item no lugar certo', () => {
    for (const recipe of RECIPES) {
      const { inventory, craftingGrid } = createBag();
      craftingGrid.size = WORKBENCH_SIZE;
      assert.equal(craftingGrid.canMake(recipe), false);
      for (const [id, count] of Object.entries(ingredientsOf(recipe))) {
        inventory.give(Number(id), count);
      }
      assert.equal(craftingGrid.canMake(recipe), true);
      craftingGrid.fill(recipe);
      assert.equal(craftingGrid.findRecipe(), recipe);
    }
  });

  it('receita grande não cabe na mochila', () => {
    const { craftingGrid, options } = createBag();
    options.values.inf = true;
    for (const recipe of RECIPES) {
      assert.equal(craftingGrid.canMake(recipe), recipe.width < 3 && recipe.height < 3);
    }
  });

  it('modo livre: devolver a grade cria itens, como no original (defeito conhecido)', () => {
    const { inventory, craftingGrid, options } = createBag();
    options.values.inf = true;
    craftingGrid.put(0, AMBER);
    craftingGrid.put(0, AMBER);
    craftingGrid.returnItems();
    assert.equal(inventory.counts[AMBER], 2);
  });
});
