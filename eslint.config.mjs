import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const pure = 'src/game/{core,world,ai,systems,content,balance}/**/*.ts';

export default defineConfig(
  globalIgnores(['dist/', 'coverage/', 'playwright-report/', 'test-results/']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.dom.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      eqeqeq: 'error',
      'no-console': 'error',
    },
  },
  { files: ['src/**/*.tsx'], extends: [reactHooks.configs.flat.recommended] },
  { files: ['scripts/**/*.ts'], rules: { 'no-console': 'off' } },
  {
    files: [pure],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use a named RNG stream.' },
        { object: 'Date', property: 'now', message: 'Rules read simulation clocks only.' },
        ...['sin', 'cos', 'tan', 'atan2', 'exp', 'log', 'pow', 'hypot'].map((property) => ({
          object: 'Math',
          property,
          message: 'Results differ between engines. Use tables or squared distances.',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'Rules read simulation clocks only.',
        },
        {
          selector: "CallExpression[callee.property.name='localeCompare']",
          message: 'Compare by code unit.',
        },
      ],
    },
  },
);
