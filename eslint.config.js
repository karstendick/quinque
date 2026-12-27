import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import stylistic from '@stylistic/eslint-plugin';
import tseslint from 'typescript-eslint';

const noGameState = {
  group: ['**/game', '**/view', '**/reviewSolo'],
  caseSensitive: true, // ui/Game.tsx is fine
  message: 'Only the store and reviewSolo.ts may touch GameState. Work from a PlayerView.',
};
const noUi = {
  group: ['react', 'react-dom', 'react-dom/*', '**/ui/**'],
  message: 'The engine must not depend on React or the UI.',
};

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // The body of an `if`, `for` or `while` starts on its own line, with or without braces.
    plugins: { '@stylistic': stylistic },
    rules: {
      '@stylistic/nonblock-statement-body-position': ['error', 'below'],
      '@stylistic/indent': ['error', 2, { SwitchCase: 1 }],
      '@stylistic/no-trailing-spaces': 'error',
    },
  },
  {
    // `as` switches type checking off. `as const` is still allowed. Tests may build bad input.
    files: ['**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
    },
  },
  {
    // The rules core: may use GameState, never React or the DOM.
    files: ['src/engine/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noUi] }],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'navigator'],
    },
  },
  {
    // Everything that reasons or renders for a player sees only a PlayerView.
    files: ['src/ui/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/ui/store.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noGameState] }],
    },
  },
  {
    files: ['src/engine/{candidates,questions,bots,coach,choices,deductions,puzzles,table,rules,reviewScoring,reviewTable}.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [noGameState, noUi] }] },
  },
);
