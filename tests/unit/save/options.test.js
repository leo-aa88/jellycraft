import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { Options } from '../../../src/save/options.js';
import { readStored, writeStored } from '../../../src/save/storage.js';
import { loadOriginal, plain } from '../../support/original-game.js';

let stored;
beforeEach(() => {
  stored = {};
  globalThis.localStorage = {
    getItem: (key) => stored[key] ?? null,
    setItem: (key, value) => (stored[key] = value),
  };
});
afterEach(() => delete globalThis.localStorage);

describe('dados guardados no navegador', () => {
  it('sem nada, com texto quebrado ou sem permissão, devolve nulo', () => {
    assert.equal(readStored('x'), null);
    stored.x = '{quebrado';
    assert.equal(readStored('x'), null);
    globalThis.localStorage.getItem = () => {
      throw new Error('sem permissão');
    };
    assert.equal(readStored('x'), null);
  });

  it('não conseguir gravar não atrapalha o jogo', () => {
    globalThis.localStorage.setItem = () => {
      throw new Error('sem espaço');
    };
    writeStored('x', 1);
  });
});

describe('opções', () => {
  it('começam com os mesmos valores do original', () => {
    assert.deepEqual(new Options().values, plain(loadOriginal().read('opt')));
  });

  it('são lembradas, com os mesmos nomes no texto guardado', () => {
    const options = new Options();
    options.change('wob', 1.5);
    options.change('inf', true);
    assert.equal(
      stored['jellycraft.opt'],
      '{"wob":1.5,"rd":5,"sens":1,"vol":0.6,"sh":true,"inf":true,"px":true,"grav":1}',
    );
    const again = new Options();
    assert.equal(again.softness, 1.5);
    assert.equal(again.freeMode, true);
  });

  it('opção que não existia quando o jogo salvou usa o valor padrão', () => {
    stored['jellycraft.opt'] = '{"rd":7}';
    const options = new Options();
    assert.equal(options.viewDistance, 7);
    assert.equal(options.pixelated, true);
  });
});
