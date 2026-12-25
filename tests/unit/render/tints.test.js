import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { tintedBlockColor } from '../../../src/render/block-tints.js';
import { toGlsl, toGlslVec3 } from '../../../src/render/shaders/glsl.js';
import { TERRAIN_FRAGMENT, TERRAIN_VERTEX } from '../../../src/render/shaders/terrain.js';
import { loadOriginal, plain } from '../../support/original-game.js';

describe('cores que mudam pelo mundo', () => {
  it('são iguais às do original em todos os blocos', () => {
    const before = loadOriginal().read('fallCol');
    for (let id = 1; id < 20; id++) {
      for (const [x, z] of [
        [0, 0],
        [13.5, -40.5],
        [-200.5, 77.5],
      ]) {
        assert.deepEqual(tintedBlockColor(id, x, z), plain(before(id, x, z)));
      }
    }
  });
});

describe('números dentro dos shaders', () => {
  it('sempre têm ponto, porque o shader não aceita inteiro no lugar de decimal', () => {
    assert.equal(toGlsl(5), '5.');
    assert.equal(toGlsl(0.35), '0.35');
    assert.equal(toGlslVec3([1, 0.5, 0.25]), 'vec3(1.0000,0.5000,0.2500)');
  });

  it('usam as mesmas medidas do resto do jogo', () => {
    assert.match(TERRAIN_VERTEX, /NF = ivec3\(40, 32, 40\)/);
    assert.match(TERRAIN_VERTEX, /0\.032\*uWob\*vec3\(sin\(uT2\*1\.7\+p\.y\*0\.9\+p\.z\*0\.5\)/);
    assert.match(TERRAIN_FRAGMENT, /const uint WATER=11u;/);
    assert.match(TERRAIN_FRAGMENT, /\.8\/1536\./);
  });
});
