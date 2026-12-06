// Lint rules that keep agent-written code from regrowing (SIMPLIFY.md). Never raise a threshold to pass: refactor.
// A file that still breaks a rule is listed in RATCHET below with the rules it breaks; take it off when fixed.
import globals from 'globals';

const RULES = {
  complexity: ['error', 8],
  'max-depth': ['error', 3],
  'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
  'max-lines': ['error', 300],
  'max-params': ['error', 3],
  'no-nested-ternary': 'error',
  'no-else-return': 'error',
  'prefer-const': 'error',
  'no-param-reassign': 'error',
  'no-unused-vars': ['error', { caughtErrors: 'none' }],
  'no-var': 'error',
  eqeqeq: ['error', 'smart'],
};

// Legacy files over a limit, each with the rules it still breaks (the ratchet). Shrink this list; never grow it.
const RATCHET = {
  'consult/consult.js': ['complexity'],
  'scripts/githits-snapshot.mjs': ['complexity', 'max-params'],
  'scripts/og-cards.mjs': ['complexity', 'max-lines-per-function', 'no-nested-ternary'],
  'scripts/probe.mjs': ['complexity', 'max-depth', 'max-lines-per-function', 'max-params', 'no-nested-ternary'],
  'scripts/probe.test.mjs': ['complexity'],
  'scripts/stamp.mjs': ['max-params', 'no-nested-ternary'],
  'server/account-api.js': ['complexity'],
  'server/app.js': ['complexity', 'max-params'],
  'server/github.js': ['complexity'],
  'server/google.js': ['complexity'],
  'server/http.js': ['complexity'],
  'server/oauth.js': ['complexity', 'max-params'],
  'server/probes.js': ['complexity'],
  'server/routes.js': ['complexity'],
  'server/test/account-api.test.js': ['complexity', 'max-params'],
  'server/test/google.test.js': ['max-params'],
  'server/test/helpers.js': ['complexity'],
  'server/views/audit.js': ['complexity'],
  'server/views/board.js': ['complexity', 'max-lines', 'no-nested-ternary'],
  'server/views/changes.js': ['complexity', 'no-nested-ternary'],
  'server/views/chrome.js': ['complexity', 'no-nested-ternary'],
  'server/views/error.js': ['no-nested-ternary'],
  'server/views/layout.js': ['complexity', 'max-params'],
  'server/views/people.js': ['complexity', 'max-lines', 'max-params', 'no-nested-ternary'],
  'server/views/roles.js': ['complexity'],
  'server/views/saves.js': ['complexity', 'no-nested-ternary'],
  'server/views/signin.js': ['no-nested-ternary'],
  'src/home/line.js': ['no-nested-ternary'],
  'src/site/nav.js': ['complexity', 'max-lines-per-function'],
  'src/visuals/attractor.js': ['complexity', 'max-lines-per-function', 'max-params'],
  'src/visuals/elan.js': ['complexity', 'max-depth', 'max-lines-per-function', 'max-params', 'no-nested-ternary', 'no-param-reassign', 'no-var'],
  'src/visuals/line-sim.js': ['complexity', 'max-lines-per-function', 'no-nested-ternary', 'no-param-reassign'],
  'src/visuals/line.js': ['complexity', 'max-depth', 'max-lines', 'max-lines-per-function', 'max-params', 'no-nested-ternary', 'no-param-reassign'],
  'src/visuals/phase.js': ['complexity', 'max-depth', 'max-lines-per-function', 'no-nested-ternary', 'no-param-reassign', 'no-var'],
  'workers/consult/consult.js': ['complexity', 'max-params'],
  'workers/consult/consult.test.mjs': ['complexity'],
};

export default [
  { ignores: ['dist/**', 'node_modules/**', 'deploy/node_modules/**', 'kit/**', '.private-githits/**'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, ...globals.node, ...globals.serviceworker } },
    rules: RULES,
  },
  { files: ['**/*.test.js', '**/*.test.mjs', 'server/test/**'], rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' } },
  ...Object.entries(RATCHET).map(([file, off]) => ({ files: [file], rules: Object.fromEntries(off.map(rule => [rule, 'off'])) })),
];
