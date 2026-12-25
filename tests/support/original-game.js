/**
 * Carrega o jogo original dentro do Node, com uma página e uma placa de vídeo de mentira.
 *
 * Assim um teste pode perguntar "quanto isto dava no jogo original?" para qualquer função dele,
 * mesmo as que não aparecem no navegador, e comparar com o módulo novo.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRandom } from './random.js';

const page = readFileSync(new URL('../baseline/index.html', import.meta.url), 'utf8');
const code = page.split('<script>')[1].split('</script>')[0];

/** Objeto que aceita qualquer uso: chamar, ler, escrever. */
function createStandIn(overrides = {}) {
  const values = { ...overrides };
  return new Proxy(function standIn() {}, {
    get(_, key) {
      if (key in values) return values[key];
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === Symbol.iterator) return () => [][Symbol.iterator]();
      return (values[key] = createStandIn());
    },
    set(_, key, value) {
      values[key] = value;
      return true;
    },
    apply: () => createStandIn(),
  });
}

/** Placa de vídeo que diz que tudo deu certo e não desenha nada. */
const createGraphics = () =>
  createStandIn({
    getShaderParameter: () => true,
    getProgramParameter: (_, name) => (name === 'uniforms' ? 0 : true),
    ACTIVE_UNIFORMS: 'uniforms',
  });

/** Elemento da página que aceita tudo; o desenho usa a placa de mentira. */
const createElement = () =>
  createStandIn({
    children: [],
    dataset: {},
    style: createStandIn(),
    getContext: () => createGraphics(),
    toDataURL: () => 'data:,',
  });

/**
 * Abre o jogo original com uma semente de sorteio.
 * `read('terrainH')` devolve qualquer nome que exista dentro do código original.
 */
export function loadOriginal({ seed = 12345, storage = {} } = {}) {
  const elements = new Map();
  const math = Object.create(Math, Object.getOwnPropertyDescriptors(Math));
  math.random = createRandom(seed);
  const scope = {
    Math: math,
    document: {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, createElement());
        return elements.get(id);
      },
      createElement,
      addEventListener() {},
    },
    localStorage: {
      getItem: (key) => storage[key] ?? null,
      setItem: (key, value) => (storage[key] = value),
    },
    performance: { now: () => 0 },
    requestAnimationFrame() {},
    addEventListener() {},
    setTimeout() {},
    clearTimeout() {},
    devicePixelRatio: 1,
    innerWidth: 0,
    innerHeight: 0,
  };
  scope.window = scope;
  const context = vm.createContext(scope);
  vm.runInContext(code, context);
  return {
    read: (expression) => vm.runInContext(expression, context),
    /** Recomeça os sorteios do original a partir de uma semente. */
    reseed(value) {
      math.random = createRandom(value);
    },
    storage,
  };
}

/** Copia listas e objetos do original para tipos comuns, que o `assert` sabe comparar. */
export const plain = (value) => {
  if (ArrayBuffer.isView(value) || Array.isArray(value)) return Array.from(value, plain);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  }
  return value;
};
