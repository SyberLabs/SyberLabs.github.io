// @ts-check

const presets = new Map([
  ['source', ['calc.py', 'tests/test_calc.py']],
  ['ci', ['src/api.ts', '.github/workflows/ci.yml']],
  ['key', ['src/config.js', 'KEY.PEM']],
  ['auth', ['src/auth/session.ts', 'migrations/004_tokens.sql']],
  ['mixed', ['calc.py', '.github/workflows/ci.yml', 'KEY.PEM']],
]);

const keys = {
  class: 'keys', rank: 2, rule: 'secret-or-key-path',
  gate: 'Blocked. Key or secret material cannot enter an agent branch.',
};
const direction = {
  class: 'direction', rank: 1, rule: 'protected-boundary',
  gate: 'A person gives direction before the build and before the merge.',
};
const auto = {
  class: 'auto', rank: 0, rule: 'standard-source',
  gate: 'Tests on the exact commit and an independent review. A person merges by default.',
};

/** @param {string} path */
function classify(path) {
  if (/(^|\/)(\.env(\.|$)|id_(rsa|ed25519)|.*secret.*|.*credential.*|.*\.(pem|key|p12|pfx|jks)$)/i.test(path)) return keys;
  if (/(^|\/)(\.github\/|workflows\/|Dockerfile|docker-compose|auth\/|billing\/|migrations\/|terraform\/|wrangler\.toml|package-lock\.json|pnpm-lock\.yaml|.*\.tf$)/i.test(path)) return direction;
  return auto;
}

/** @param {string[]} paths */
function receipt(paths) {
  let floor = auto;
  const files = paths.map(path => {
    const match = classify(path);
    if (match.rank > floor.rank) floor = match;
    return { path, class: match.class, rule: match.rule };
  });
  return { schema: 'core.floor.v1', class: floor.class, gate: floor.gate, files };
}

/** @param {ReturnType<typeof receipt>['files'][number]} file @param {number} index */
function fileRow(file, index) {
  const row = document.createElement('li');
  row.dataset.class = file.class;
  const path = document.createElement('code');
  const badge = document.createElement('span');
  const rule = document.createElement('small');
  const remove = document.createElement('button');
  path.textContent = file.path;
  badge.className = 'floor-badge';
  badge.dataset.class = file.class;
  badge.textContent = file.class;
  rule.textContent = file.rule;
  remove.type = 'button';
  remove.dataset.floorRemove = String(index);
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remove ' + file.path);
  row.append(path, badge, rule, remove);
  return row;
}

/** @param {HTMLElement} root @param {string[]} paths */
function renderFloor(root, paths) {
  const result = receipt(paths);
  const list = root.querySelector('[data-floor-files]');
  const verdict = root.querySelector('[data-floor-verdict]');
  const gate = root.querySelector('[data-floor-gate]');
  list?.replaceChildren(...result.files.map(fileRow));
  if (verdict) {
    verdict.setAttribute('data-class', result.class);
    verdict.textContent = result.class;
  }
  if (gate) gate.textContent = result.gate;
  root.dataset.floor = result.class;
  root.querySelectorAll('[data-floor-preset]').forEach(button => {
    const preset = presets.get(button.getAttribute('data-floor-preset') ?? '');
    const active = preset?.length === paths.length && preset.every((path, i) => paths[i] === path);
    button.setAttribute('aria-pressed', String(active));
  });
}

/** @param {HTMLElement} root */
function setupFloor(root) {
  const input = root.querySelector('[data-floor-input]');
  if (!(input instanceof HTMLInputElement)) return;
  /** @type {string[]} */
  let paths = [];
  const initial = root.querySelector('[data-floor-preset][aria-pressed=true]')?.getAttribute('data-floor-preset') ?? 'source';
  /** @param {string} name */
  const loadPreset = name => {
    paths = [...(presets.get(name) ?? [])];
    input.value = '';
    renderFloor(root, paths);
  };
  root.querySelectorAll('[data-floor-preset]').forEach(button => {
    button.addEventListener('click', () => loadPreset(button.getAttribute('data-floor-preset') ?? ''));
  });
  root.querySelector('[data-floor-reset]')?.addEventListener('click', () => loadPreset(initial));
  root.querySelector('[data-floor-form]')?.addEventListener('submit', event => {
    event.preventDefault();
    const path = input.value.trim();
    if (!path) return;
    paths.push(path);
    input.value = '';
    renderFloor(root, paths);
    input.focus();
  });
  root.querySelector('[data-floor-files]')?.addEventListener('click', event => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const index = Number(event.target.dataset.floorRemove);
    if (!Number.isInteger(index)) return;
    paths.splice(index, 1);
    renderFloor(root, paths);
    const buttons = root.querySelectorAll('button[data-floor-remove]');
    const next = buttons[Math.min(index, buttons.length - 1)];
    (next instanceof HTMLButtonElement ? next : input).focus();
  });
  loadPreset(initial);
}

const hover = matchMedia('(hover: hover)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/** @param {HTMLElement} card */
function setupSpotlight(card) {
  card.addEventListener('pointermove', event => {
    if (!hover.matches || reduced.matches) return;
    const bounds = card.getBoundingClientRect();
    card.style.setProperty('--mx', event.clientX - bounds.left + 'px');
    card.style.setProperty('--my', event.clientY - bounds.top + 'px');
  });
  card.addEventListener('pointerleave', () => {
    card.style.removeProperty('--mx');
    card.style.removeProperty('--my');
  });
}

/** @param {string} selector @param {(element: HTMLElement) => void} setup */
function init(selector, setup) {
  document.querySelectorAll(selector).forEach(element => {
    if (element instanceof HTMLElement) setup(element);
  });
}

init('[data-floor-playground]', setupFloor);
init('[data-spotlight]', setupSpotlight);

/** @param {HTMLElement} root @param {string} selector @param {(data: DOMStringMap) => void} render */
function setupPicks(root, selector, render) {
  const buttons = root.querySelectorAll(selector);
  buttons.forEach(button => {
    if (!(button instanceof HTMLButtonElement)) return;
    button.addEventListener('click', () => {
      buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      render(button.dataset);
    });
  });
}

init('[data-size-chart]', root => {
  setupPicks(root, 'button[data-size-band]', data => {
    for (const field of ['band', 'rate', 'note']) {
      root.querySelector('[data-size-out-' + field + ']')?.replaceChildren(data[field] ?? '');
    }
  });
});
// The art behind the hero and the pilot leans away from the pointer.
init('[data-parallax]', art => {
  const section = art.parentElement;
  if (!section) return;
  let frame = 0;
  section.addEventListener('pointermove', event => {
    if (!hover.matches || reduced.matches || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const box = section.getBoundingClientRect();
      art.style.setProperty('--px', ((event.clientX - box.left) / box.width - .5).toFixed(3));
      art.style.setProperty('--py', ((event.clientY - box.top) / box.height - .5).toFixed(3));
    });
  });
  section.addEventListener('pointerleave', () => { art.style.setProperty('--px', '0'); art.style.setProperty('--py', '0'); });
});
