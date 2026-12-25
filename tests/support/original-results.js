/**
 * Guarda no disco o resultado do jogo original em cada cenário, para não repeti-lo a cada vez.
 *
 * O nome do arquivo resume tudo o que influencia o resultado. Se o original, os cenários, o jeito de
 * controlar a página ou o navegador mudarem, o nome muda e o cenário é jogado de novo.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('../../test-results/original/', import.meta.url));
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const sources = await Promise.all([
  read('../baseline/index.html'),
  read('./page-driver.js'),
  read('./browser.js'),
  read('./compare.js'),
]);

/** Nome do arquivo de um cenário. */
function nameOf(browser, { name, storage, seed, steps }) {
  const actions = steps.map((step) =>
    Array.isArray(step) ? [step[0], String(step[1])] : String(step),
  );
  const parts = [browser.version(), process.platform, name, storage, seed, actions, ...sources];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

/** Devolve o resultado guardado; se não houver, joga o cenário e guarda. */
export async function rememberOriginal(browser, scenario, play) {
  const path = `${folder}${nameOf(browser, scenario)}.json`;
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    const result = await play();
    await mkdir(folder, { recursive: true });
    // grava com outro nome e troca no fim, para nunca deixar um arquivo pela metade
    const draft = `${path}.${process.pid}`;
    await writeFile(draft, JSON.stringify(result));
    await rename(draft, path);
    return result;
  }
}
