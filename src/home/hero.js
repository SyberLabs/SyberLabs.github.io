// @ts-check

/** @param {HTMLElement} group */
function setupTabs(group) {
  const tabs = [...group.querySelectorAll('button[role="tab"][data-tab]')].filter(
    /** @returns {tab is HTMLButtonElement} */
    tab => tab instanceof HTMLButtonElement && tab.closest('[data-tabs]') === group
  );
  const panels = group.querySelectorAll('[role="tabpanel"][data-panel]');

  /** @param {number} index */
  function select(index) {
    const selected = tabs[index];
    if (!selected) return;
    tabs.forEach(tab => {
      tab.setAttribute('aria-selected', String(tab === selected));
      tab.tabIndex = tab === selected ? 0 : -1;
    });
    panels.forEach(panel => {
      if (panel.closest('[data-tabs]') === group) {
        panel.toggleAttribute('hidden', panel.getAttribute('data-panel') !== selected.dataset.tab);
      }
    });
    if (group.hasAttribute('data-pipeline')) group.style.setProperty('--step-index', String(index));
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', event => {
      const next = new Map([
        ['ArrowLeft', (i + tabs.length - 1) % tabs.length],
        ['ArrowRight', (i + 1) % tabs.length],
        ['Home', 0], ['End', tabs.length - 1],
      ]).get(event.key);
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      tabs[next]?.focus();
    });
  });
  select(Math.max(0, tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true')));
}

const presets = new Map([
  ['source', ['calc.py', 'tests/test_calc.py']],
  ['ci', ['src/api.ts', '.github/workflows/ci.yml']],
  ['key', ['src/config.js', 'KEY.PEM']],
  ['auth', ['src/auth/session.ts', 'migrations/004_tokens.sql']],
  ['mixed', ['calc.py', '.github/workflows/ci.yml', 'KEY.PEM']],
]);

const keys = {
  class: 'keys', rank: 2, rule: 'secret-or-key-path',
  gate: 'Blocked: key or secret material cannot enter an agent branch',
};
const direction = {
  class: 'direction', rank: 1, rule: 'protected-boundary',
  gate: 'Human direction required before build and before merge',
};
const auto = {
  class: 'auto', rank: 0, rule: 'standard-source',
  gate: 'Tests on exact SHA + independent review (human merge on by default)',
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
  const json = root.querySelector('[data-floor-json]');
  list?.replaceChildren(...result.files.map(fileRow));
  if (verdict) {
    verdict.setAttribute('data-class', result.class);
    verdict.textContent = result.class;
  }
  if (gate) gate.textContent = result.gate;
  if (json) json.textContent = JSON.stringify(result, null, 2);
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

/** @param {HTMLElement} button */
function setupCopy(button) {
  const target = document.querySelector(button.dataset.copy ?? '');
  if (!target) return;
  let timer = 0;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(target.textContent ?? '');
      button.dataset.copied = 'true';
    } catch {
      button.dataset.copied = 'false';
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { delete button.dataset.copied; }, 1600);
  });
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

init('[data-tabs]', setupTabs);
init('[data-floor-playground]', setupFloor);
init('[data-copy]', setupCopy);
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
init('[data-art-stage]', root => {
  setupPicks(root, 'button[data-art-pick]', ({ src, name, note, href }) => {
    const image = root.querySelector('[data-art-img]');
    if (image instanceof HTMLImageElement && src) {
      image.alt = name + ' generative plate';
      image.src = src;
    }
    root.querySelector('[data-art-name]')?.replaceChildren(String(name));
    root.querySelector('[data-art-note]')?.replaceChildren(String(note));
    root.querySelector('[data-art-link]')?.setAttribute('href', href ?? '');
  });
});

init('.home', home => {
  let frame = 0;
  function paint() {
    frame = 0;
    const depth = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
    home.style.setProperty('--scroll', String(Math.min(1, Math.max(0, depth))));
  }
  function schedule() {
    if (!frame && !reduced.matches) frame = requestAnimationFrame(paint);
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  reduced.addEventListener('change', schedule);
  schedule();
});

init('.home-hero__art', art => {
  if (typeof IntersectionObserver === 'undefined') return;
  const mobile = matchMedia('(max-width: 600px)');
  const connection = /** @type {Navigator & {connection?: EventTarget & {saveData: boolean}}} */ (navigator).connection;
  /** @type {HTMLVideoElement | undefined} */
  let video;
  let visible = false;
  function playback() {
    if (!visible || document.hidden) video?.pause();
    else video?.play().catch(() => {});
  }
  function remove() {
    video?.pause();
    video?.remove();
    video = undefined;
  }
  function mount() {
    remove();
    if (reduced.matches || connection?.saveData) return;
    video = document.createElement('video');
    const current = video;
    video.setAttribute('aria-hidden', 'true');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.addEventListener('error', () => { if (current === video) remove(); });
    video.addEventListener('playing', () => current.classList.add('is-playing'));
    video.src = mobile.matches ? '/hero/gyre-mobile.mp4' : '/hero/gyre.mp4';
    art.append(video);
    playback();
  }
  new IntersectionObserver(entries => {
    visible = entries.at(-1)?.isIntersecting ?? false;
    playback();
  }).observe(art);
  document.addEventListener('visibilitychange', playback);
  mobile.addEventListener('change', mount);
  reduced.addEventListener('change', mount);
  connection?.addEventListener?.('change', mount);
  mount();
});
