/** Abre o navegador e prepara páginas do jogo para os testes. */
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installPageDriver } from './page-driver.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** Endereço do jogo original, congelado. */
export const ORIGINAL_URL = pathToFileURL(`${root}tests/baseline/index.html`).href;
/** Endereço do jogo atual, do jeito que o jogador abre. */
export const CURRENT_URL = pathToFileURL(`${root}index.html`).href;
export const RESULTS_DIR = `${root}test-results`;

/** Abre um navegador invisível que desenha sem placa de vídeo, igual em qualquer computador. */
export function launchBrowser() {
  return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}

/**
 * Abre o jogo em uma página nova e separada das outras.
 * `storage` são dados já salvos; com `controlled` o teste comanda o relógio e os sorteios.
 */
export async function openGame(
  browser,
  { url = CURRENT_URL, storage = {}, seed, controlled = true, viewport, init } = {},
) {
  const context = await browser.newContext({ viewport: viewport ?? { width: 400, height: 225 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  if (controlled) await page.addInitScript(installPageDriver, { seed });
  if (init) await page.addInitScript(init);
  await prepareStorage(page, storage);
  await page.goto(url);
  return { page, errors, close: () => context.close() };
}

/** Faz a próxima página abrir com exatamente estes dados salvos. */
function prepareStorage(page, entries) {
  return page.addInitScript((saved) => {
    localStorage.clear();
    for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  }, entries);
}

/**
 * Fecha e abre o jogo de novo, mantendo o que ele salvou.
 * O navegador pode demorar para gravar os dados, então nós mesmos os levamos de uma página à outra.
 */
export async function reloadGame({ page }) {
  const saved = await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
    return { ...localStorage };
  });
  await prepareStorage(page, saved);
  await page.reload();
}
