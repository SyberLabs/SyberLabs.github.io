// @ts-check
// The seven recorded reports on /mateo/porchlight/ and what PorchLight's pipeline makes of each one (app/pipeline.py in
// the project's repository), step for step, with no search, model or other service called. The search results and the
// model's routing cards come from the repository's committed cache (vendor/recorded.js); the rules that run here are
// in rules.js. test/porchlight/replay.test.mjs compares the outcome with the app's own run of the same reports.
import { AGENCY, ROUTES, TRIAGE } from './vendor/recorded.js';
import {
  EMERGENCY_MESSAGE, EMERGENCY_THRESHOLD, emergencyWords, enforceSources, fallbackCard, retag, ruleCategory, scrub, verifyCard,
} from './rules.js';

/** @typedef {import('./rules.js').Card} Card */
/** @typedef {import('./rules.js').Snippet} Snippet */
/** @typedef {{ id: string, label: string, note: string, place: string, pin: string, route?: string, flaw?: 'placeholder' | 'date' }} Report */
/** @typedef {{ file: string, note: string, hint: string, model: string, prompt: string | null, snippets: Snippet[], card: Card }} Route */
/** @typedef {{ note: string, emergency_p: number, category: string, category_confidence: number }} ModelCheck */
/**
 * @typedef {object} Outcome
 * @property {string} note the note as stored, with personal details removed
 * @property {string} place
 * @property {boolean} emergency
 * @property {'routed' | 'needs_human'} status
 * @property {string} reason why a person is needed, or ''
 * @property {string} summary
 * @property {string | null} words the emergency words the keyword rules found
 * @property {ModelCheck | null} model the recorded second emergency check for this note
 * @property {Card | null} card the routing card after the source check; null for an emergency
 * @property {'recorded' | 'fallback' | null} origin who wrote the card: the model, as recorded, or the rule-based fallback
 * @property {number} results how many search results the card was checked against
 */

const routes = /** @type {Route[]} */ (ROUTES);
const checks = /** @type {ModelCheck[]} */ (TRIAGE);
const agencyResults = /** @type {Record<string, Snippet[]>} */ (AGENCY);

/** A report whose routing card is in the repository's cache. @param {string} id @param {string} label @param {string} file @returns {Report} */
function recorded(id, label, file) {
  const route = routes.find(r => r.file === file);
  if (!route) throw new Error(`porchlight: no recorded routing card ${file}`);
  // The pin's own id, from the tag the recorded draft carries, so the page shows the draft as it was recorded.
  const pin = /^\[PIN-([^\]]*)\]/.exec(route.card.draft_subject)?.[1] ?? '';
  return { id, label, note: route.note, place: route.hint, pin, route: file };
}

/** @type {Report[]} */
export const REPORTS = [
  // The first three show the three outcomes: routed, stopped as a possible emergency, left for a person.
  recorded('streetlight', 'Streetlight out', 'llm_route_7fba47c75f458d13d6ba.json'),
  { id: 'gas', label: 'Gas smell', note: 'Strong gas leak smell near the corner store', place: '', pin: '' },
  // The repository's seeded pin seed08: no routing card is recorded for it.
  { id: 'generator', label: 'Loud generator', note: 'Loud generator running overnight behind the building, unclear who owns it.', place: 'Dolores St and 18th St', pin: 'seed08' },
  recorded('phone', 'Note with a phone number', 'llm_route_ea9b597059f5e0ae7d69.json'),
  // These three drafts were recorded with a mistake in them, and the page says which (porchlight.js, DRAFT_NOTES).
  { ...recorded('pothole', 'Pothole', 'llm_route_691a3634c5f67b4f6053.json'), flaw: 'placeholder' },
  { ...recorded('graffiti', 'Graffiti on a mural', 'llm_route_9db0d923b0f0c83cb2d6.json'), flaw: 'placeholder' },
  { ...recorded('branch', 'Hanging branch', 'llm_route_9f3a58707021d2335a86.json'), flaw: 'date' },
];

// What the two test buttons change on a recorded card before the source check runs. example.net is reserved for
// examples: nothing is at that address.
const INVENTED = 'https://sf-report-center.example.net/report';
/** @type {Record<string, { label: string, changed: string, apply: (card: Card) => Card }>} */
export const TAMPERS = {
  link: {
    label: 'Make up the reporting link',
    changed: `The reporting link was replaced with ${INVENTED}, a site no search result came from.`,
    apply: card => ({ ...card, channel_url: INVENTED }),
  },
  sources: {
    label: 'Cite a source the search never returned',
    changed: `The sources were replaced with ${INVENTED}, which the search did not return.`,
    apply: card => ({ ...card, sources: [{ title: 'City report centre', url: INVENTED }] }),
  },
};

/** The card for a report and the search results it must be checked against. @param {Report} report @param {string} pinId */
function draftCard(report, pinId) {
  const note = scrub(report.note);
  const route = routes.find(r => r.file === report.route);
  if (!route) {
    const snippets = agencyResults[ruleCategory(note)] ?? [];
    return { card: fallbackCard({ pinId, note, place: report.place }, snippets), snippets, origin: /** @type {const} */ ('fallback') };
  }
  const subject = retag(route.card.draft_subject, pinId, { category: route.card.category, place: report.place });
  return { card: { ...route.card, draft_subject: subject }, snippets: route.snippets, origin: /** @type {const} */ ('recorded') };
}

/**
 * One report through the pipeline: personal details out, the two emergency checks, the routing card, the source check.
 * @param {Report} report @param {string} pinId @param {(card: Card) => Card} [tamper] @returns {Outcome}
 */
export function replay(report, pinId, tamper) {
  const note = scrub(report.note);
  const words = emergencyWords(note);
  const model = checks.find(check => check.note === note) ?? null;
  const base = { note, place: report.place, words, model };
  if (words !== null || (model?.emergency_p ?? 0) >= EMERGENCY_THRESHOLD) {
    return { ...base, emergency: true, status: 'needs_human', reason: 'Possible emergency, call 911', summary: EMERGENCY_MESSAGE, card: null, origin: null, results: 0 };
  }
  const { card, snippets, origin } = draftCard(report, pinId);
  const checked = enforceSources(tamper ? tamper(card) : card, new Set(snippets.map(s => String(s.url))));
  const { verified, reason } = verifyCard(checked);
  return { ...base, emergency: false, status: verified ? 'routed' : 'needs_human', reason, summary: checked.summary, card: checked, origin, results: snippets.length };
}
