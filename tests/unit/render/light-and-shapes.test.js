import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { DayCycle } from '../../../src/progress/day-cycle.js';
import { outlinePoints } from '../../../src/render/block-outline.js';
import { boxBetween } from '../../../src/render/models/soft-box.js';
import { createRoundShape } from '../../../src/render/round-shape.js';
import { shadowMatrix } from '../../../src/render/shadow-map.js';
import { describeSky } from '../../../src/render/sky-light.js';
import { isChunkVisible } from '../../../src/render/visibility.js';
import { viewPlanes } from '../../../src/core/mat4.js';
import { loadOriginal, plain } from '../../support/original-game.js';
import { createRandom } from '../../support/random.js';

let original;
before(() => {
  original = loadOriginal();
});

describe('luz e sombra', () => {
  it('o céu tem as mesmas cores do original o dia inteiro', () => {
    const dayCycle = new DayCycle();
    for (let time = 0; time < 1; time += 0.01) {
      dayCycle.time = time;
      dayCycle.updateDaylight();
      const sky = describeSky(dayCycle);
      const expected = plain(original.read(`day = ${time}; env()`));
      assert.deepEqual(
        {
          sun: sky.sunDirection,
          L: sky.lightDirection,
          top: sky.topColor,
          hor: sky.horizonColor,
          lc: sky.lightColor,
          amb: sky.ambientColor,
        },
        expected,
        `hora ${time}`,
      );
    }
  });

  it('a sombra é vista do mesmo lugar que no original', () => {
    const random = createRandom(4);
    for (let i = 0; i < 20; i++) {
      const center = [random() * 200 - 100, random() * 60, random() * 200 - 100];
      const light = [random() - 0.5, random(), random() - 0.5];
      const expected = original.read(
        `[P.x, P.y, P.z] = ${JSON.stringify(center)}; shadowM(${JSON.stringify(light)})`,
      );
      assert.deepEqual(plain(shadowMatrix(light, center)), plain(expected));
    }
  });
});

describe('formas', () => {
  it('uma caixa entre dois pontos tem os mesmos cantos do original', () => {
    const random = createRandom(9);
    const point = () => [random() * 4, random() * 4, random() * 4];
    for (let i = 0; i < 30; i++) {
      const [from, to] = [point(), point()];
      // às vezes o lado direito aponta na mesma direção da caixa
      const right = i % 5 ? point() : from.map((value, axis) => to[axis] - value);
      const [startWidth, endWidth, depth, overhang] = [random(), random(), random(), random()];
      const args = [from, to, startWidth, endWidth, depth, right, overhang];
      assert.deepEqual(
        plain(boxBetween(from, to, right, { startWidth, endWidth, depth, overhang })),
        plain(original.read(`boneBox(${args.map((arg) => JSON.stringify(arg)).join()})`)),
      );
    }
  });

  it('a forma redonda fica dentro do cubo e aponta para fora', () => {
    const { points, order } = createRoundShape(0.98, 4);
    assert.equal(points.length / 6, 6 * 25);
    assert.equal(order.length, 6 * 16 * 6);
    assert.ok(Math.max(...order) < points.length / 6);
    for (let i = 0; i < points.length; i += 6) {
      const position = points.subarray(i, i + 3);
      const normal = points.subarray(i + 3, i + 6);
      assert.ok(position.every((value) => value > -1e-6 && value < 1 + 1e-6));
      assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-5);
      const outward = normal.reduce((sum, value, k) => sum + value * (position[k] - 0.5), 0);
      assert.ok(outward > 0);
    }
  });

  it('o contorno envolve o bloco com uma pequena folga', () => {
    const still = { addNodeOffset() {} };
    const points = outlinePoints([3, 10, -5], still);
    assert.equal(points.length, 12 * 2 * 3);
    const heights = points.filter((_, i) => i % 3 === 1);
    assert.ok(Math.abs(Math.min(...heights) - 9.988) < 1e-5);
    assert.ok(Math.abs(Math.max(...heights) - 11.012) < 1e-5);
  });
});

describe('pedaços na tela', () => {
  it('pula os mesmos pedaços que o original', () => {
    const random = createRandom(3);
    let shown = 0;
    for (let i = 0; i < 12; i++) {
      const light = [random() - 0.5, random(), random() - 0.5];
      const matrix = shadowMatrix(light, [random() * 90, 20, random() * 90]);
      const planes = viewPlanes(matrix);
      const list = JSON.stringify(planes);
      for (let cx = -4; cx < 10; cx += 2) {
        for (let cz = -4; cz < 10; cz += 2) {
          const isVisible = isChunkVisible(planes, { cx, cz });
          assert.equal(isVisible, original.read(`visible(${list}, ${cx * 16}, ${cz * 16})`));
          shown += isVisible;
        }
      }
    }
    assert.ok(shown > 50 && shown < 500, String(shown));
  });
});
