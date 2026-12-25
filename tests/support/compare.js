/** Roda a mesma partida no jogo original e no atual e aponta a primeira diferença. */
import { mkdir, writeFile } from 'node:fs/promises';
import { CURRENT_URL, openGame, ORIGINAL_URL, reloadGame, RESULTS_DIR } from './browser.js';
import { rememberOriginal } from './original-results.js';

/** Joga um cenário inteiro em uma das versões e devolve tudo o que foi anotado. */
async function playScenario(browser, scenario, url) {
  const game = await openGame(browser, { url, storage: scenario.storage, seed: scenario.seed });
  const records = [];
  const images = [];
  for (const [index, step] of scenario.steps.entries()) {
    if (index > 0) await reloadGame(game);
    const [value, action] = Array.isArray(step) ? step : [undefined, step];
    await game.page.evaluate(action, value);
    const result = await game.page.evaluate(() => ({
      records: driver.records,
      images: driver.images,
    }));
    records.push(...result.records);
    images.push(...Object.values(result.images));
  }
  const errors = game.errors;
  await game.close();
  return { records, images, errors };
}

/** Procura a primeira diferença entre duas fotos; devolve null se forem iguais. */
function findDifference(original, current) {
  if (!current) return 'a foto não foi tirada';
  const tick = original.ticks.findIndex((hash, i) => hash !== current.ticks[i]);
  if (tick >= 0) {
    const parts = Object.keys(original.state).filter((k) => original.state[k] !== current.state[k]);
    return `o estado mudou no quadro ${tick} antes da foto (agora diferem: ${parts.join(', ')}; jogador ${original.view} × ${current.view})`;
  }
  for (const part of Object.keys(original)) {
    const before = JSON.stringify(original[part]);
    const after = JSON.stringify(current[part]);
    if (before === after) continue;
    let at = 0;
    while (before[at] === after?.[at]) at++;
    const near = (text) => String(text).slice(Math.max(0, at - 60), at + 60);
    return `${part} difere:\n  original: ${near(before)}\n  atual:    ${near(after)}`;
  }
  return null;
}

/** Pinta de vermelho os pontos em que duas imagens diferem. */
function drawDifference(browser, before, after) {
  return browser.newPage().then(async (page) => {
    const result = await page.evaluate(
      async ([a, b]) => {
        const read = async (source) => {
          const image = new Image();
          image.src = source;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const pen = canvas.getContext('2d');
          pen.drawImage(image, 0, 0);
          return pen.getImageData(0, 0, image.width, image.height);
        };
        const [first, second] = [await read(a), await read(b)];
        for (let i = 0; i < first.data.length; i += 4) {
          const same = [0, 1, 2].every((k) => first.data[i + k] === second.data[i + k]);
          if (!same) first.data.set([255, 0, 0, 255], i);
        }
        const canvas = document.createElement('canvas');
        canvas.width = first.width;
        canvas.height = first.height;
        canvas.getContext('2d').putImageData(first, 0, 0);
        return canvas.toDataURL();
      },
      [before, after],
    );
    await page.close();
    return result;
  });
}

/** Guarda as imagens original, atual e a diferença, para alguém olhar depois. */
async function saveImages(browser, name, before, after) {
  await mkdir(RESULTS_DIR, { recursive: true });
  const files = { original: before, atual: after };
  if (after) files.diferenca = await drawDifference(browser, before, after);
  const slug = name.replace(/[^\p{L}\d]+/gu, '-');
  for (const [kind, image] of Object.entries(files)) {
    if (!image) continue;
    await writeFile(
      `${RESULTS_DIR}/${slug}-${kind}.png`,
      Buffer.from(image.split(',')[1], 'base64'),
    );
  }
}

/**
 * Compara as duas versões em um cenário; dá erro na primeira diferença.
 * Com `keepImages`, guarda as imagens diferentes em `test-results/`.
 */
export async function compareScenario(
  browser,
  scenario,
  currentUrl = CURRENT_URL,
  keepImages = true,
) {
  const [original, current] = await Promise.all([
    rememberOriginal(browser, scenario, () => playScenario(browser, scenario, ORIGINAL_URL)),
    playScenario(browser, scenario, currentUrl),
  ]);
  for (const [index, record] of original.records.entries()) {
    const difference = findDifference(record, current.records[index]);
    if (!difference) continue;
    const name = `${scenario.name} ${record.label}`;
    if (keepImages) await saveImages(browser, name, original.images[index], current.images[index]);
    throw new Error(`Cenário "${scenario.name}", foto "${record.label}": ${difference}`);
  }
  if (JSON.stringify(original.errors) !== JSON.stringify(current.errors)) {
    throw new Error(`Erros diferentes: ${original.errors} × ${current.errors}`);
  }
  return original.records.length;
}
