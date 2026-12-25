/** Números que valem para toda a física do jogo. */

/** Força que puxa tudo para baixo, em blocos por segundo ao quadrado. */
export const GRAVITY = 23;

/** Tamanho da região em volta do jogador onde o terreno balança de verdade, em blocos. */
export const FIELD_SIZE = { x: 40, y: 32, z: 40 };

/**
 * Balanço leve que o mundo inteiro tem, mesmo parado.
 * Cada direção é uma onda: `speed` é a rapidez; `first` e `second` fazem a onda mudar pelo espaço.
 * O shader do terreno usa estes mesmos números.
 */
export const WOBBLE = {
  strength: 0.032,
  x: { speed: 1.7, first: 0.9, second: 0.5 },
  y: { speed: 1.3, first: 0.7, second: 0.6 },
  z: { speed: 1.5, first: 0.8, second: 0.5 },
};
