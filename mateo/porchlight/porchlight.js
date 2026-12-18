// @ts-check
// The PorchLight demo on /mateo/porchlight/: draws the seven recorded reports and what replay.js makes of each. The
// words on a pin's card are PorchLight's own (its routing card and its interface's labels); rules.js and replay.js
// hold the logic, and this file only draws. It keeps nothing and sends nothing.
import { REPORTS, TAMPERS, replay } from './replay.js';
import { EMERGENCY_THRESHOLD, siteOf } from './rules.js';

/** @typedef {import('./replay.js').Report} Report */
/** @typedef {import('./replay.js').Outcome} Outcome */
/** @typedef {import('./rules.js').Card} Card */
/** @typedef {[name: string, where: 'Ran here' | 'Recorded' | 'Not run here', text: string, tone: 'ok' | 'stop' | 'off']} Check */

const state = { report: REPORTS[0]?.id ?? '', tamper: '' };

/** @param {string} id */
const byId = id => /** @type {HTMLElement} */ (document.getElementById(id));

/** @param {string} tag @param {Record<string, string>} [attrs] @param {...(Node | string)} children */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** A link to a page the recorded card names, or its text when it is not a web address. @param {string} url @param {string} text */
const link = (url, text) => (/^https:\/\//.test(url) ? el('a', { href: url, rel: 'noopener' }, text) : el('span', {}, text));

/** @param {Outcome} out @returns {Check} */
function modelCheck(out) {
  if (!out.model) return ['Emergency model', 'Not run here', 'No score is recorded for this report.', 'off'];
  const score = out.model.emergency_p;
  const text = `Scored ${score.toFixed(2)}. A report stops at ${EMERGENCY_THRESHOLD.toFixed(2)} or above.`;
  return ['Emergency model', 'Recorded', text, score >= EMERGENCY_THRESHOLD ? 'stop' : 'ok'];
}

/** The checks every pin gets first. @param {Outcome} out @returns {Check[]} */
function firstChecks(out) {
  const removed = out.note.includes(' removed]');
  return [
    ['Personal details', 'Ran here', removed ? 'A personal detail was removed before the note was stored.' : 'Nothing to remove.', 'ok'],
    ['Emergency keywords', 'Ran here', out.words ? `Found \u201c${out.words}\u201d.` : 'None found.', out.words ? 'stop' : 'ok'],
    modelCheck(out),
  ];
}

/** @param {Outcome} out @param {boolean} tampered @returns {Check} */
function cardCheck(out, tampered) {
  if (out.origin !== 'recorded') {
    return ['Routing card', 'Ran here', 'No card is recorded for this report, so the rule-based fallback wrote one. It names no agency.', 'stop'];
  }
  return ['Routing card', 'Recorded', `Written by the model, gpt-oss-20b.${tampered ? ' Changed by you for this test.' : ''}`, 'ok'];
}

/** The checks a pin gets once it is not an emergency. @param {Outcome} out @param {boolean} tampered @returns {Check[]} */
function routeChecks(out, tampered) {
  const passed = out.status === 'routed';
  const sourceText = passed ? 'Passed. A returned source remains, and the reporting link is on a site the search returned.' : `Failed. ${out.reason}.`;
  const after = passed ? 'PorchLight would add the row, save the draft and post the pin.' : 'PorchLight would add the row and post the pin as needing a human. It makes no draft.';
  return [
    ['Search', 'Recorded', `${out.results} ${out.results === 1 ? 'result' : 'results'}.`, 'ok'],
    cardCheck(out, tampered),
    ['Source check', 'Ran here', sourceText, passed ? 'ok' : 'stop'],
    ['Sheet row, Gmail draft, Slack post', 'Not run here', after, 'off'],
  ];
}

/** @param {Outcome} out @param {boolean} tampered @returns {Check[]} */
function checksFor(out, tampered) {
  if (!out.emergency) return [...firstChecks(out), ...routeChecks(out, tampered)];
  return [...firstChecks(out), ['Routing', 'Not run here', 'Stopped. PorchLight never routes a possible emergency: no search, no draft, no post.', 'stop']];
}

/** @param {Check} check */
const checkRow = ([name, where, text, tone]) => el('li', { 'data-tone': tone },
  el('span', { class: 'pl-check__name' }, name), el('span', { class: 'pl-check__where' }, where), el('span', { class: 'pl-check__text' }, text));

/** @param {'routed' | 'needs_human' | 'emergency'} status @param {string} text */
const badge = (status, text) => el('p', { class: 'pl-badge', 'data-status': status }, text);

/** @param {Card} card */
function sourceList(card) {
  if (!card.sources.length) return [];
  const rows = card.sources.map(s => el('li', {}, link(s.url, s.title), el('span', { class: 'pl-site' }, siteOf(s.url))));
  return [el('h4', {}, 'Sources'), el('ul', { class: 'pl-sources' }, ...rows)];
}

/** @param {Outcome} out */
function emergencyCard(out) {
  return [
    badge('emergency', 'Not routed'),
    el('h3', { class: 'pl-summary pl-summary--911' }, 'Call 911 now'),
    el('p', {}, out.summary.replace(/^call 911 now\.?\s*/i, '')),
    el('p', { class: 'pl-hint' }, 'The agent never routes a possible emergency. Nothing was posted or drafted.'),
  ];
}

/** @param {Outcome} out @param {Card} card */
function humanCard(out, card) {
  return [
    badge('needs_human', 'Needs a human'),
    el('h3', { class: 'pl-summary' }, out.reason),
    el('p', {}, el('strong', {}, 'No source, no claim.'), ' The agent did not guess. A neighbor can pick this up.'),
    ...sourceList(card),
  ];
}

// What the page says under a draft. Three recorded drafts carry a mistake, shown as it was recorded.
const DRAFT_NOTES = {
  none: 'A draft, as recorded. PorchLight cannot send it: a person does.',
  placeholder: 'A draft, as recorded: the model left the placeholder [date of report]. PorchLight cannot send it: a person does.',
  date: 'A draft, as recorded: the model gave a date the report never stated. PorchLight cannot send it: a person does.',
};

/** @param {Outcome} out @param {Card} card @param {Report} report */
function routedCard(out, card, report) {
  const known = { yes: 'Yes, already reported', likely: 'Likely', unknown: 'Not sure yet' }[card.already_reported] ?? card.already_reported;
  const form = link(card.channel_url, `Open the official form (${siteOf(card.channel_url)})`);
  return [
    badge('routed', 'Routed'),
    el('h3', { class: 'pl-summary' }, out.summary),
    el('dl', { class: 'pl-facts' },
      el('div', {}, el('dt', {}, 'Who fixes it'), el('dd', { class: 'pl-agency' }, card.agency)),
      el('div', {}, el('dt', {}, 'How to report'), el('dd', {}, card.channel || 'Official form', el('br'), form)),
      el('div', {}, el('dt', {}, 'Already known?'), el('dd', {}, known))),
    ...sourceList(card),
    el('h4', {}, 'Email to the agency'),
    el('p', { class: 'pl-subject' }, card.draft_subject),
    el('pre', { class: 'pl-draft' }, card.draft_body),
    el('p', { class: 'pl-hint' }, DRAFT_NOTES[report.flaw ?? 'none']),
  ];
}

/** @param {Outcome} out @param {Report} report */
function resultCard(out, report) {
  if (out.emergency || !out.card) return emergencyCard(out);
  return out.status === 'routed' ? routedCard(out, out.card, report) : humanCard(out, out.card);
}

/** @param {string} id @param {string} label */
const chip = (id, label) => el('button', { type: 'button', class: 'pl-chip', 'data-id': id, 'aria-pressed': 'false' }, label);

/** Mark the chosen chip. The buttons stay in the page, so the keyboard's place is kept. @param {string} box @param {string} chosen */
function press(box, chosen) {
  for (const button of byId(box).querySelectorAll('.pl-chip')) button.setAttribute('aria-pressed', String(button.getAttribute('data-id') === chosen));
}

function draw() {
  const report = REPORTS.find(r => r.id === state.report);
  if (!report) return;
  const tamper = report.route ? TAMPERS[state.tamper] : undefined;
  const out = replay(report, report.pin, tamper?.apply);
  press('pl-reports', report.id);
  press('pl-tampers', tamper ? state.tamper : '');
  byId('pl-note').textContent = out.note;
  byId('pl-place').textContent = out.place ? `Pinned at ${out.place}, San Francisco.` : 'Pinned in San Francisco.';
  byId('pl-checks').replaceChildren(...checksFor(out, Boolean(tamper)).map(checkRow));
  byId('pl-result').replaceChildren(...resultCard(out, report));
  byId('pl-test').hidden = !report.route;
  byId('pl-changed').textContent = tamper ? `${tamper.changed} The source check now says: ${out.reason}. The pin needs a human.` : '';
}

/** @param {'report' | 'tamper'} key @returns {(event: Event) => void} */
const pick = key => event => {
  const button = /** @type {HTMLElement | null} */ (event.target instanceof Element ? event.target.closest('button[data-id]') : null);
  if (!button) return;
  const top = button.getBoundingClientRect().top;
  state[key] = button.dataset.id ?? '';
  if (key === 'report') state.tamper = '';
  draw();
  // The card above a pressed button changes height: keep the button where the visitor pressed it.
  window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
};

byId('pl-reports').append(...REPORTS.map(r => chip(r.id, r.label)));
byId('pl-tampers').append(...Object.entries(TAMPERS).map(([key, tamper]) => chip(key, tamper.label)),
  el('button', { type: 'button', class: 'pl-button', 'data-id': '' }, 'Restore the recorded card'));
byId('pl-reports').addEventListener('click', pick('report'));
byId('pl-tampers').addEventListener('click', pick('tamper'));
draw();
byId('pl-demo').hidden = false;
