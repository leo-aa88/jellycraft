/** Lê e grava dados no navegador. Se ele não deixar, o jogo segue sem salvar. */

/** Lê o que foi guardado com um nome; devolve `null` se não houver nada legível. */
export function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** Guarda um valor com um nome. */
export function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sem espaço ou sem permissão: não há o que fazer
  }
}
