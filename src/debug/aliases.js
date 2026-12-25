/** Mantém funcionando, no console do navegador, os nomes curtos que o jogo usava antes. */

/**
 * Faz `target` atender também pelos nomes antigos. `names` liga cada nome antigo ao novo, e
 * `ownerOf` diz em que objeto o nome novo mora; sem ele, é no próprio objeto.
 */
export function addAliases(target, names, ownerOf = (object) => object) {
  for (const [oldName, name] of Object.entries(names)) {
    Object.defineProperty(target, oldName, {
      configurable: true,
      enumerable: true,
      get() {
        return ownerOf(this)[name];
      },
      set(value) {
        ownerOf(this)[name] = value;
      },
    });
  }
}
