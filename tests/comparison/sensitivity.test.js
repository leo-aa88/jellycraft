/** Prova que a comparação percebe mudanças pequenas: estraga o jogo de propósito e espera um erro. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import { launchBrowser } from '../support/browser.js';
import { compareScenario } from '../support/compare.js';

const original = await readFile(
  fileURLToPath(new URL('../baseline/index.html', import.meta.url)),
  'utf8',
);

const scenario = {
  name: 'mudança proposital',
  storage: { 'jellycraft.opt': '{"rd":3}' },
  steps: [
    () => {
      driver.click('#play');
      driver.hold(['Space', 'KeyW'], 30);
      driver.look('fim', 15);
    },
  ],
};

const changes = [
  ['gravidade', 'const GR=23;', 'const GR=23.001;', /o estado mudou/],
  ['cor do sol', 'vec3(2.2,1.7,.8)', 'vec3(2.2,1.6,.8)', /pixels/, true],
  ['sombra do chão', 'float ao=mix(.42,1.,vLt.x)', 'float ao=mix(.40,1.,vLt.x)', /pixels/],
  ['som do pulo', 'tone(190,420,.16,.12)', 'tone(190,421,.16,.12)', /o estado mudou/],
  ['texto', 'Tudo aqui é mole.', 'Tudo aqui e mole.', /interface/],
];

describe('a comparação percebe mudanças', { concurrency: 3 }, () => {
  for (const [name, before, after, expected, lookAtSun] of changes) {
    it(name, async () => {
      assert.equal(original.split(before).length, 2, 'o trecho a estragar precisa existir uma vez');
      const folder = await mkdtemp(join(tmpdir(), 'jellycraft-'));
      const file = join(folder, 'index.html');
      await writeFile(file, original.replace(before, after));
      const browser = await launchBrowser();
      const steps = lookAtSun
        ? [
            () => {
              driver.click('#play');
              JellyCraft.setDay(0.25);
              Object.assign(JellyCraft.P, { yaw: Math.PI, pitch: 1.23 });
              driver.look('sol', 2);
            },
          ]
        : scenario.steps;
      try {
        await assert.rejects(
          compareScenario(browser, { ...scenario, steps }, pathToFileURL(file).href, false),
          expected,
        );
      } finally {
        await browser.close();
        await rm(folder, { recursive: true });
      }
    });
  }
});
