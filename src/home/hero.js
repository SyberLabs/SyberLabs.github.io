// @ts-check

import { labels, presets, receipt } from './rules.js';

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
  badge.textContent = labels[file.class];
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
    verdict.setAttribute('data-class', paths.length ? result.class : '');
    verdict.textContent = paths.length ? labels[result.class] : 'No files';
  }
  if (gate) gate.textContent = paths.length ? result.gate : 'Choose a sample or add a file path.';
  root.dataset.floor = paths.length ? result.class : '';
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
  root.classList.add('is-interactive');
}

/** @param {string} selector @param {(element: HTMLElement) => void} setup */
function init(selector, setup) {
  document.querySelectorAll(selector).forEach(element => {
    if (element instanceof HTMLElement) setup(element);
  });
}

init('[data-floor-playground]', setupFloor);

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
