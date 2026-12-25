/**
 * Mede quanto tempo o jogo atual e o original levam por quadro, na mesma cena.
 *
 * Só mede as contas do jogo (sem a pintura), porque os testes desenham sem placa de vídeo.
 * As duas versões se revezam, para que uma lentidão passageira do computador atinja ambas.
 * Uso: npm run perf
 */
import { CURRENT_URL, launchBrowser, openGame, ORIGINAL_URL } from '../support/browser.js';

const ROUNDS = 12;
const versions = { original: ORIGINAL_URL, atual: CURRENT_URL };
const browser = await launchBrowser();

/** Prepara uma cena cheia: criaturas, blocos soltos e gelatina se mexendo. */
async function openScene(url) {
  const { page } = await openGame(browser, { url, storage: { 'jellycraft.opt': '{"rd":5}' } });
  await page.evaluate(() => {
    driver.click('#play');
    driver.buildArena(17);
    JellyCraft.setDay(0.75);
  });
  return page;
}

/** Joga 120 quadros e devolve a média de milissegundos por quadro. */
const measure = (page) =>
  page.evaluate(() => {
    const { P, bodies, makeFoe, Body, poke } = JellyCraft;
    bodies.length = 0;
    P.hp = 20;
    driver.teleport(0.5, 50.01, 0.5);
    for (const kind of ['spike', 'spit', 'moth', 'stick']) bodies.push(makeFoe(kind, 4, 52, -3));
    for (let i = 0; i < 20; i++)
      bodies.push(new Body('block', (i % 5) - 2, 53 + i / 5, -4, 0.8, 3));
    poke(0, 50, 0, 0, 5, 0, 5, 5);
    const start = driver.realNow();
    driver.tick(120);
    return (driver.realNow() - start) / 120;
  });

const times = { original: [], atual: [] };
const pages = {};
for (const [name, url] of Object.entries(versions)) pages[name] = await openScene(url);
for (let round = 0; round < ROUNDS; round++) {
  for (const name of Object.keys(versions)) times[name].push(await measure(pages[name]));
}
await browser.close();

/** Valor do meio de uma lista, que ignora medições fora do comum. */
const median = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];
const [before, now] = [median(times.original), median(times.atual)];
console.log(`original: ${before.toFixed(2)} ms por quadro`);
console.log(
  `atual:    ${now.toFixed(2)} ms por quadro (${((now / before - 1) * 100).toFixed(1)}%)`,
);
