import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hexToLinear, mixColor } from '../../../src/core/color.js';
import { Events } from '../../../src/core/events.js';
import * as mat4 from '../../../src/core/mat4.js';
import * as math from '../../../src/core/math.js';
import * as quat from '../../../src/core/quat.js';
import * as vec3 from '../../../src/core/vec3.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom, useSeed } from '../../support/random.js';

const original = loadOriginal();
const next = createRandom(99);
/** Lista de números ao acaso entre -5 e 5. */
const numbers = (count) => Array.from({ length: count }, () => next() * 10 - 5);

/** Compara uma função nova com a original, com muitas entradas ao acaso. */
function matches(name, current, makeInput) {
  const before = original.read(name);
  for (let i = 0; i < 200; i++) {
    const input = makeInput();
    assert.deepEqual(plain(current(...input)), plain(before(...input)), `${name}(${input})`);
  }
}

describe('contas iguais às do original', () => {
  it('números', () => {
    matches('clamp', math.clamp, () => numbers(3));
    matches('lerp', math.lerp, () => numbers(3));
    matches('smooth', math.smoothstep, () => numbers(3));
    matches('mod', math.positiveModulo, () => [Math.round(numbers(1)[0] * 20), 16]);
  });

  it('direções', () => {
    matches('dot', vec3.dot, () => [numbers(3), numbers(3)]);
    matches('cross', vec3.cross, () => [numbers(3), numbers(3)]);
    matches('norm', vec3.normalize, () => [numbers(3)]);
    matches('sub', vec3.subtract, () => [numbers(3), numbers(3)]);
  });

  it('rotações', () => {
    matches('qmul', quat.multiplyRotations, () => [numbers(4), numbers(4)]);
    matches('qnorm', quat.normalizeRotation, () => [numbers(4)]);
    matches('qrot', quat.rotate, () => [numbers(4), ...numbers(3)]);
  });

  it('câmera', () => {
    matches('mul', mat4.multiplyMatrices, () => [numbers(16), numbers(16)]);
    matches('viewM', mat4.viewMatrix, () => [numbers(3), numbers(3), numbers(3), numbers(3)]);
    matches('persp', mat4.perspectiveMatrix, () => [1 + next(), 1 + next(), 0.05, 500]);
    matches('planes', mat4.viewPlanes, () => [numbers(16)]);
  });

  it('cores', () => {
    matches('mix3', mixColor, () => [numbers(3), numbers(3), next()]);
    for (const color of ['#000000', '#ffffff', '#c4762f']) {
      assert.deepEqual(hexToLinear(color), plain(original.read('lin')(color)));
    }
  });

  it('sorteios', () => {
    const before = original.read('rnd');
    for (const range of [[], [7], [3, 9], [-2, 2]]) {
      original.reseed(5);
      const restore = useSeed(5);
      assert.equal(math.random(...range), before(...range));
      restore();
    }
  });
});

describe('casos que qualquer pessoa consegue conferir', () => {
  it('mantém o tamanho da direção igual a 1, e zero não vira erro', () => {
    assert.equal(Math.hypot(...vec3.normalize([3, 4, 0])), 1);
    assert.deepEqual(vec3.normalize([0, 0, 0]), [0, 0, 0]);
  });

  it('gira meia-volta em pé', () => {
    const [x, y, z] = quat.rotate(quat.uprightRotation(Math.PI), 1, 2, 3);
    assert.ok(Math.abs(x + 1) < 1e-12 && y === 2 && Math.abs(z + 3) < 1e-12);
  });

  it('o resto nunca é negativo', () => {
    assert.equal(math.positiveModulo(-1, 16), 15);
    assert.equal(math.positiveModulo(16, 16), 0);
  });
});

describe('avisos', () => {
  it('chama os inscritos na ordem e passa os detalhes', () => {
    const events = new Events();
    const calls = [];
    events.on('teste', (detail) => calls.push(['primeiro', detail]));
    events.on('teste', (detail) => calls.push(['segundo', detail]));
    events.emit('teste', 7);
    assert.deepEqual(calls, [
      ['primeiro', 7],
      ['segundo', 7],
    ]);
  });

  it('reage na hora, e um aviso sem inscritos não faz nada', () => {
    const events = new Events();
    let reacted = false;
    events.on('agora', () => (reacted = true));
    events.emit('ninguém ouve');
    assert.equal(reacted, false);
    events.emit('agora');
    assert.equal(reacted, true);
  });
});
