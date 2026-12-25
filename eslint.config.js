/** Regras de qualidade do código: erros comuns, comentários obrigatórios e quem pode usar quem. */
import js from '@eslint/js';
import { createNodeResolver, importX } from 'eslint-plugin-import-x';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';

/** Pastas que são o jogo em si; não sabem que existe tela, som ou navegador. */
const SIMULATION = ['world', 'physics', 'entities', 'player', 'inventory', 'progress'];
const SIMULATION_FILES = SIMULATION.map((folder) => `src/${folder}/**`);
/** Pastas que falam com o jogador. */
const OUTPUTS = ['ui', 'render', 'audio', 'input'];

/** Proíbe que as pastas `users` importem qualquer coisa fora de `allowed`. */
const onlyImports = (users, allowed, message) => ({
  target: users.map((folder) => `./src/${folder}`),
  from: './src',
  except: allowed.map((folder) => `./${folder}`),
  message,
});

export default [
  { ignores: ['node_modules/', 'test-results/', 'tests/baseline/'] },
  js.configs.recommended,
  {
    plugins: { jsdoc },
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'jsdoc/require-jsdoc': [
        'error',
        { require: { FunctionDeclaration: true, ClassDeclaration: true } },
      ],
      'jsdoc/require-description': 'error',
    },
  },
  {
    files: ['src/**'],
    ignores: [...SIMULATION_FILES, 'src/core/**', 'src/content/**', 'src/game/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/**'],
    plugins: { 'import-x': importX },
    settings: { 'import-x/resolver-next': [createNodeResolver()] },
    rules: {
      'import-x/no-unresolved': 'error',
      'import-x/no-cycle': 'error',
      'import-x/no-restricted-paths': [
        'error',
        {
          zones: [
            onlyImports(['core'], ['core'], 'As contas básicas não dependem do jogo.'),
            onlyImports(['content'], ['content', 'core'], 'O conteúdo é só dados.'),
            onlyImports(
              SIMULATION,
              [...SIMULATION, 'content', 'core'],
              'A simulação não pode depender de tela, som ou controles: emita um aviso.',
            ),
            onlyImports(
              OUTPUTS,
              [...OUTPUTS, ...SIMULATION, 'content', 'core'],
              'Só o main.js e o game-loop.js juntam a partida com a página.',
            ),
          ],
        },
      ],
      'jsdoc/require-jsdoc': [
        'error',
        {
          require: { FunctionDeclaration: true, ClassDeclaration: true, MethodDefinition: true },
        },
      ],
    },
  },
  {
    files: ['tests/**', 'scripts/**', 'eslint.config.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, driver: 'readonly', JellyCraft: 'readonly' },
    },
  },
];
