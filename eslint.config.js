/** Regras de qualidade do código: erros comuns e comentários obrigatórios. */
import js from '@eslint/js';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';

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
  { files: ['src/**'], languageOptions: { globals: globals.browser } },
  {
    // o que ainda não foi separado em módulos; some quando a refatoração terminar
    files: ['src/main.js'],
    rules: {
      'jsdoc/require-jsdoc': 'off',
      'no-cond-assign': 'off',
      'no-empty': 'off',
      'no-unused-vars': 'off',
      'prefer-const': 'off',
    },
  },
  {
    files: ['tests/**', 'scripts/**', 'eslint.config.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, driver: 'readonly', JellyCraft: 'readonly' },
    },
  },
];
