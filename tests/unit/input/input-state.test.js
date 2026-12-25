import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { InputState } from '../../../src/input/input-state.js';

/** Estado com algumas teclas apertadas. */
function pressing(...codes) {
  const input = new InputState();
  for (const code of codes) input.keys[code] = true;
  return input;
}

describe('teclas apertadas', () => {
  it('letras e setas andam para o mesmo lado', () => {
    assert.equal(pressing('KeyW').forward, 1);
    assert.equal(pressing('ArrowDown').forward, -1);
    assert.equal(pressing('KeyD').sideways, 1);
    assert.equal(pressing('ArrowLeft').sideways, -1);
  });

  it('teclas opostas se anulam, mas ainda contam como andar', () => {
    const input = pressing('KeyW', 'KeyS');
    assert.equal(input.forward, 0);
    assert.equal(input.isWalking, true);
    assert.equal(pressing('Space').isWalking, false);
  });

  it('os dois Shift correm, mas só o da esquerda acelera o voo', () => {
    assert.equal(pressing('ShiftRight').run, true);
    assert.equal(pressing('ShiftRight').flyFast, false);
    assert.equal(pressing('ShiftLeft').flyFast, true);
  });

  it('soltar tudo solta também o mouse', () => {
    const input = pressing('KeyC', 'Space');
    input.leftButton = input.rightButton = true;
    input.clear();
    assert.equal(input.crouch || input.jump || input.leftButton || input.rightButton, false);
  });
});
