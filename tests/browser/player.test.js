/** Testa o jogo como um jogador usaria: menus, teclas, mochila, opções e mundo salvo. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  CURRENT_URL,
  launchBrowser,
  openGame,
  ORIGINAL_URL,
  reloadGame,
} from '../support/browser.js';

const OPTIONS = { 'jellycraft.opt': '{"rd":3}' };
const visible = (page, selector) => page.locator(selector).isVisible();

describe('jogo no navegador', { concurrency: 4 }, () => {
  let browser;
  before(async () => {
    browser = await launchBrowser();
  });
  after(() => browser.close());

  /** Abre o jogo, roda o teste e confere que nada deu erro no caminho. */
  const withGame = (settings, action) => async () => {
    const game = await openGame(browser, { storage: OPTIONS, ...settings });
    try {
      await action(game);
      assert.deepEqual(game.errors, []);
    } finally {
      await game.close();
    }
  };

  it(
    'abre direto do arquivo e roda sozinho, sem erros',
    withGame({ controlled: false }, async ({ page }) => {
      assert.ok(page.url().startsWith('file://'));
      await page.click('#play');
      await page.waitForFunction(() => /fps/.test(document.getElementById('info').textContent));
      assert.equal(await visible(page, '#hud'), true);
    }),
  );

  it(
    'pausa e continua',
    withGame({}, async ({ page }) => {
      await page.evaluate(() => {
        driver.click('#play');
        driver.tick(3);
      });
      assert.equal(await visible(page, '#menu'), false);
      await page.evaluate(() => driver.press('Escape'));
      assert.equal(await visible(page, '#menu'), true);
      assert.equal(await page.textContent('#play'), 'Continuar');
      await page.evaluate(() => driver.click('#play'));
      assert.equal(await visible(page, '#hud'), true);
    }),
  );

  it(
    'pede confirmação antes de apagar o mundo',
    withGame({}, async ({ page }) => {
      const seedOf = () => page.evaluate(() => JSON.parse(localStorage['jellycraft.world']).seed);
      await page.evaluate(() => {
        driver.click('#play');
        driver.tick(3);
        driver.press('Escape');
      });
      const seed = await seedOf();
      await page.evaluate(() => driver.click('#fresh'));
      assert.equal(await page.textContent('#fresh'), 'Apagar o mundo atual?');
      assert.equal(await seedOf(), seed);
      await page.evaluate(() => {
        driver.click('#fresh');
        driver.press('Escape');
      });
      assert.notEqual(await seedOf(), seed);
    }),
  );

  it(
    'cada tecla da lista de controles funciona',
    withGame({}, async ({ page }) => {
      const result = await page.evaluate(() => {
        const { P, bodies } = JellyCraft;
        driver.click('#play');
        driver.buildArena(17);
        driver.equip([17, 5]);
        driver.tick(5);
        const done = {};
        const distance = (keys) => {
          driver.teleport(0.5, 50.01, 0.5);
          driver.hold(keys, 20);
          return Math.hypot(P.x - 0.5, P.z - 0.5);
        };
        const walk = distance(['KeyW']);
        done.andar = walk > 0.5;
        done.setas = distance(['ArrowUp']) > 0.5;
        done.correr = distance(['KeyW', 'ShiftLeft']) > walk;
        done.agachar = distance(['KeyW', 'KeyC']) < walk;
        driver.tick(20);
        const floor = P.y;
        driver.hold(['Space'], 10);
        done.pular = P.y > floor + 0.5;
        driver.tick(60);
        const yaw = P.yaw;
        driver.moveMouse(50, 0);
        done.olhar = P.yaw < yaw;
        const loose = bodies.length;
        driver.press('KeyQ');
        done.arremessar = bodies.length === loose + 1;
        driver.press('KeyV');
        done.camera = P.cam3;
        driver.press('KeyV');
        driver.press('Digit2');
        done.numeros = document.getElementById('name').textContent === 'Tronco Prateado';
        driver.wheel(-1);
        done.roda = document.getElementById('name').textContent === 'Tábua Prateada';
        P.hp = 10;
        driver.press('KeyF');
        done.comer = P.hp === 15;
        driver.press('KeyR');
        done.mole = P.rag;
        driver.press('KeyR');
        done.levantar = !P.rag;
        driver.press('KeyE');
        done.mochila = !document.getElementById('bag').classList.contains('hide');
        return done;
      });
      for (const [action, worked] of Object.entries(result)) assert.ok(worked, action);
    }),
  );

  it(
    'lembra as opções depois de recarregar',
    withGame({}, async (game) => {
      const values = { oWob: '1.5', oRd: '4', oSens: '2', oVol: '0.3', oGrav: '2' };
      const checks = { oSh: false, oPx: false, oInf: true };
      await game.page.evaluate(
        (all) => Object.entries(all).forEach(([id, value]) => driver.setOption(id, value)),
        { ...values, ...checks },
      );
      await reloadGame(game);
      for (const [id, value] of Object.entries(values)) {
        assert.equal(await game.page.inputValue(`#${id}`), value);
      }
      for (const [id, value] of Object.entries(checks)) {
        assert.equal(await game.page.isChecked(`#${id}`), value);
      }
    }),
  );

  it(
    'guarda o mundo, os itens e o lugar do jogador',
    withGame({}, async (game) => {
      const read = () => {
        const { P, getB, inv } = JellyCraft;
        return { block: getB(3, 50, 3), planks: inv()[17], x: P.x, y: P.y, yaw: P.yaw };
      };
      const before = await game.page.evaluate((readText) => {
        driver.click('#play');
        driver.buildArena(17);
        JellyCraft.setB(3, 50, 3, 18);
        driver.equip([17], 7);
        driver.tick(40);
        driver.press('Escape');
        return new Function(`return (${readText})()`)();
      }, read.toString());
      await reloadGame(game);
      assert.equal(before.block, 18);
      assert.deepEqual(await game.page.evaluate(read), before);
    }),
  );

  it(
    'funciona mesmo se o navegador recusar a captura do mouse',
    withGame({}, async ({ page }) => {
      const turned = await page.evaluate(() => {
        driver.refusePointerLock(true);
        driver.click('#play');
        driver.tick(10);
        const before = JellyCraft.P.yaw;
        driver.moveMouse(40, 0);
        return JellyCraft.P.yaw !== before;
      });
      assert.ok(turned);
      assert.equal(await visible(page, '#hud'), true);
    }),
  );

  it(
    'funciona mesmo sem poder salvar',
    withGame(
      {
        init: () =>
          Object.defineProperty(Storage.prototype, 'setItem', {
            value: () => {
              throw new Error('bloqueado');
            },
          }),
        storage: {},
      },
      async ({ page }) => {
        await page.evaluate(() => {
          driver.click('#play');
          driver.tick(5);
          driver.press('Escape');
        });
        assert.equal(await visible(page, '#menu'), true);
      },
    ),
  );

  it('explica quando falta WebGL2, igual ao original', async () => {
    const read = async (url) => {
      const game = await openGame(browser, {
        url,
        init: () => {
          HTMLCanvasElement.prototype.getContext = () => null;
        },
      });
      const { page, errors } = game;
      const seen = {
        message: await page.textContent('.sub'),
        disabled: await page.isDisabled('#play'),
        title: await page.textContent('#title'),
        slider: await page.inputValue('#oRd'),
        errors: [...errors],
      };
      await game.close();
      return seen;
    };
    const current = await read(CURRENT_URL);
    assert.match(current.message, /não tem WebGL2 ativo/);
    assert.equal(current.disabled, true);
    assert.deepEqual(current, await read(ORIGINAL_URL));
  });

  for (const [name, action, width] of [
    ['menu', () => driver.tick(1), 1000],
    ['menu estreito', () => driver.tick(1), 500],
    [
      'jogo',
      () => {
        driver.click('#play');
        driver.equip([24, 5, 17]);
        JellyCraft.dur()[24] = 20;
        JellyCraft.hurt(3);
        driver.tick(60);
      },
      1000,
    ],
    [
      'mochila',
      () => {
        driver.click('#play');
        driver.equip([24, 5, 17, 21, 10, 15]);
        driver.press('KeyE');
        driver.pointer('[data-id="5"]');
        driver.pointer('[data-cell="0"]');
      },
      1000,
    ],
  ]) {
    it(`a tela "${name}" tem a mesma aparência do original`, async () => {
      const shoot = async (url) => {
        const viewport = { width, height: 800 };
        const game = await openGame(browser, { url, storage: OPTIONS, viewport });
        await game.page.evaluate(action);
        // o cenário 3D já é comparado em outro teste; aqui só importa a interface
        await game.page.addStyleTag({ content: '#gl{visibility:hidden}' });
        const image = await game.page.screenshot({ animations: 'disabled', caret: 'hide' });
        await game.close();
        return image;
      };
      const [original, current] = await Promise.all([shoot(ORIGINAL_URL), shoot(CURRENT_URL)]);
      assert.ok(original.equals(current), 'as telas são diferentes');
    });
  }
});
