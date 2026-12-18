// @ts-check
// Simplified examples for the homepage only. The static and interactive views share these rules.
export const presets = new Map([
  ['source', ['calc.py', 'tests/test_calc.py']],
  ['ci', ['src/api.ts', '.github/workflows/ci.yml']],
  ['key', ['src/config.js', 'KEY.PEM']],
  ['auth', ['src/auth/session.ts', 'migrations/004_tokens.sql']],
  ['mixed', ['calc.py', '.github/workflows/ci.yml', 'KEY.PEM']],
]);

export const labels = { auto: 'Standard review', direction: 'Approval needed', keys: 'Blocked' };

const keys = {
  class: /** @type {const} */ ('keys'), rank: 2, rule: 'Possible secret or private key',
  gate: 'Remove the file that may contain a key or secret before the agent can proceed.',
};
const direction = {
  class: /** @type {const} */ ('direction'), rank: 1, rule: 'Protected file',
  gate: 'A person must approve the plan before the build and review the change before merge.',
};
const auto = {
  class: /** @type {const} */ ('auto'), rank: 0, rule: 'Source file',
  gate: 'Run the tests on this commit and have someone else review it. A person merges by default.',
};

/** @param {string} path */
function classify(path) {
  if (/(^|\/)(\.env(\.|$)|id_(rsa|ed25519)|.*secret.*|.*credential.*|.*\.(pem|key|p12|pfx|jks)$)/i.test(path)) return keys;
  if (/(^|\/)(\.github\/|workflows\/|Dockerfile|docker-compose|auth\/|billing\/|migrations\/|terraform\/|wrangler\.toml|package-lock\.json|pnpm-lock\.yaml|.*\.tf$)/i.test(path)) return direction;
  return auto;
}

/** @param {string[]} paths */
export function receipt(paths) {
  /** @type {ReturnType<typeof classify>} */
  let floor = auto;
  const files = paths.map(path => {
    const match = classify(path);
    if (match.rank > floor.rank) floor = match;
    return { path, class: match.class, rule: match.rule };
  });
  return { schema: 'core.floor.v1', class: floor.class, gate: floor.gate, files };
}
