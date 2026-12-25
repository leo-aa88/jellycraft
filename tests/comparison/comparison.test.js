/** Garante que o jogo atual é idêntico ao original em todas as partidas ensaiadas. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { launchBrowser } from '../support/browser.js';
import { compareScenario } from '../support/compare.js';
import { scenarios } from './scenarios.js';

const ORIGINAL_FINGERPRINT = '520ef8a9daf8b7b9b724d1574cce43ec80d0893939dc787c62085d27a7cba846';
// cada comparação usa duas páginas pesadas; mais que isso só disputaria o processador
const concurrency = Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2)));

it('o jogo original guardado não foi alterado', async () => {
  const file = fileURLToPath(new URL('../baseline/index.html', import.meta.url));
  const fingerprint = createHash('sha256')
    .update(await readFile(file))
    .digest('hex');
  assert.equal(fingerprint, ORIGINAL_FINGERPRINT);
});

// para dividir o trabalho entre máquinas: SHARD=1/3 roda a primeira de três partes
const [part, parts] = (process.env.SHARD ?? '1/1').split('/').map(Number);
const selected = scenarios.filter((_, index) => index % parts === part - 1);

describe('igual ao original', { concurrency }, () => {
  for (const scenario of selected) {
    it(scenario.name, async () => {
      // um navegador por cenário: um só faria todos esperarem na mesma fila de desenho
      const browser = await launchBrowser();
      try {
        assert.ok((await compareScenario(browser, scenario)) > 0);
      } finally {
        await browser.close();
      }
    });
  }
});
