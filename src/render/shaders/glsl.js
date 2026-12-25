/** Ajuda a escrever valores do JavaScript dentro do texto de um shader. */

/** Escreve um número com vírgula do jeito que o shader entende ("5" vira "5."). */
export const toGlsl = (number) => {
  const text = String(number);
  return /[.e]/.test(text) ? text : `${text}.`;
};

/** Escreve uma cor ou posição de três números, com quatro casas decimais. */
export const toGlslVec3 = (values) => `vec3(${values.map((value) => value.toFixed(4)).join(',')})`;
