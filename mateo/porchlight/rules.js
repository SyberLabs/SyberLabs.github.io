// @ts-check
// PorchLight's local rules in JavaScript, for the demo on /mateo/porchlight/. Each function is a copy of the Python in
// the project's repository (app/guardrails.py and app/llm.py; vendor/recorded.js names the commit), quirks included,
// and test/porchlight/rules.test.mjs checks each against what that Python returns (test/porchlight/fixtures.json).
// When the Python changes, regenerate the fixtures and make this file pass. Never edit a rule here to behave better
// than the project does.
//
// Python's regular expressions treat letters, digits and spaces of every script alike, so the patterns below spell
// those classes out: W is Python's \w, D its \d and S its \s. START and END are its \b next to a word character.

/** @typedef {{ title: string, url: string }} Source */
/** @typedef {{ category: string, severity: string, summary: string, agency: string, channel: string, channel_url: string, already_reported: string, sources: Source[], draft_subject: string, draft_body: string }} Card */
/** @typedef {{ title?: string, url?: string, excerpt?: string }} Snippet */

const W = '\\p{L}\\p{N}_';
const D = '\\p{Nd}';
const S = '\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const START = `(?<![${W}])`;
const END = `(?![${W}])`;

// app/guardrails.py, EMERGENCY_PATTERNS, in its order.
const EMERGENCY = [
  `${START}fire${END}`, `${START}smoke${END}`, 'gas leak', 'smell(?:s|ing)? (?:of )?gas', 'explosion',
  `${START}injur(?:y|ed|ies)${END}`, `${START}bleeding${END}`, 'unconscious', 'not breathing',
  `${START}assault${END}`, `${START}gun${END}`, `${START}shoot(?:ing|er)${END}`, `${START}stabb`, 'break ?in in progress',
  'crime in progress', `${START}active (?:shooter|threat)${END}`, 'downed (?:power )?line',
  'live wire', 'someone is trapped', `${START}drowning${END}`, 'medical emergency',
].map(source => new RegExp(source, 'u'));

export const EMERGENCY_MESSAGE = 'Call 911 now. This report describes a possible emergency, so the agent did not route it. '
  + 'After you are safe, drop a follow up pin for any non urgent damage.';
// app/jev.py: the second emergency check stops a report at this probability or above.
export const EMERGENCY_THRESHOLD = 0.5;

/** The words that make a note an emergency by the keyword rules, or null. @param {string} note */
export function emergencyWords(note) {
  const low = String(note ?? '').toLowerCase();
  for (const pattern of EMERGENCY) {
    const found = pattern.exec(low);
    if (found) return found[0];
  }
  return null;
}

/** guardrails.is_emergency. @param {string} note */
export const isEmergency = note => emergencyWords(note) !== null;

const EMAIL = new RegExp(`[${W}.+-]+@[${W}-]+\\.[${W}.]+`, 'gu');
const PHONE = new RegExp(`(?<!${D})(?:\\+?1[-. ]?)?\\(?${D}{3}\\)?[-. ]?${D}{3}[-. ]?${D}{4}(?!${D})`, 'gu');
const ID_NUMBER = new RegExp(`(?<!${D})${D}{3}-${D}{2}-${D}{4}(?!${D})`, 'gu');
const UNIT = new RegExp(`${START}(?:apt\\.?|apartment|unit|suite|ste\\.?)[${S}]*#?[${S}]*[${W}-]+`, 'giu');
const SPACES = new RegExp(`[${S}]+`, 'gu');
const EDGES = new RegExp(`^[${S}]+|[${S}]+$`, 'gu');

/** Python's str.strip(). @param {string} text */
const strip = text => text.replace(EDGES, '');
/** Python's text[:count], which counts characters, not UTF-16 units. @param {string} text @param {number} count */
const head = (text, count) => [...text].slice(0, count).join('');

/** guardrails.scrub: personal details out of a note before anything is stored. @param {string | null | undefined} text */
export function scrub(text) {
  const out = String(text ?? '').replace(EMAIL, '[email removed]').replace(PHONE, '[phone removed]')
    .replace(ID_NUMBER, '[id removed]').replace(UNIT, '[unit removed]');
  return head(strip(out.replace(SPACES, ' ')), 500);
}

// app/llm.py, _RULES: the rule-based classifier behind the model. Order matters: the first match wins.
/** @type {[RegExp, string][]} */
const CATEGORY_RULES = /** @type {[string, string][]} */ ([
  ['street ?light|lamp ?post|light (?:is )?out|dark at night', 'streetlight'],
  ['pothole|road (?:is )?crack|pavement|sinkhole', 'road_pothole'],
  ['sidewalk|curb ?ramp|wheelchair|accessib|tripping', 'sidewalk_accessibility'],
  [`graffiti|tag(?:ged|ging)?${END}|spray ?paint`, 'graffiti'],
  ['dumping|mattress|couch|trash pile|debris|abandoned (?:sofa|furniture)', 'illegal_dumping'],
  ['tree|branch|limb|canopy|root', 'tree'],
  ['bus (?:stop|shelter)|muni|transit|bart|shelter glass', 'transit_stop'],
  ['water|sewer|hydrant|leak|flood|drain|catch basin', 'water_sewer'],
  ['noise|loud|music|alarm', 'noise'],
  ['parking|blocked driveway|double ?park|abandoned (?:car|vehicle)', 'parking'],
]).map(([source, category]) => /** @type {[RegExp, string]} */ ([new RegExp(source, 'u'), category]));
const HIGH = /danger|unsafe|hazard|exposed wire|live wire|deep|injur|blocking the (?:whole )?sidewalk|flood/u;
const LOW = /minor|small|cosmetic|faded|slight/u;

/** llm.rule_category. @param {string} note */
export function ruleCategory(note) {
  const low = note.toLowerCase();
  return CATEGORY_RULES.find(([pattern]) => pattern.test(low))?.[1] ?? 'other';
}

/** llm.rule_severity. @param {string} note */
export function ruleSeverity(note) {
  const low = note.toLowerCase();
  if (HIGH.test(low)) return 'high';
  return LOW.test(low) ? 'low' : 'medium';
}

/** "road_pothole" as "Road pothole" (Python's replace and capitalize). @param {string} category */
const label = category => category.replaceAll('_', ' ');
/** @param {string} text */
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

const OLD_TAG = new RegExp(`^\\[PIN-[^\\]]*\\][${S}]*`, 'u');

/**
 * llm._retag: the [PIN-<id>] tag at the front of a draft's subject, so a reply can be matched to its pin.
 * @param {string} subject @param {string} pinId @param {{ category: string, place: string }} pin
 */
export function retag(subject, pinId, pin) {
  const body = strip(subject ?? '').replace(OLD_TAG, '') || `${capitalize(label(pin.category))} at ${pin.place || 'reported location'}`;
  return head(`[PIN-${pinId}] ${body}`, 200);
}

/**
 * llm.fallback_card: the card PorchLight writes by rule when the model gives no usable answer. It names no agency.
 * @param {{ pinId: string, note: string, place: string }} pin @param {Snippet[]} snippets @returns {Card}
 */
export function fallbackCard(pin, snippets) {
  const category = ruleCategory(pin.note);
  const where = pin.place || 'the reported location';
  return {
    category, severity: ruleSeverity(pin.note), summary: `Reported ${label(category)} at ${where}.`,
    agency: '', channel: '', channel_url: '', already_reported: 'unknown',
    sources: snippets.filter(s => s.url).map(s => ({ title: String(s.title || s.url), url: String(s.url) })).slice(0, 4),
    draft_subject: `[PIN-${pin.pinId}] ${capitalize(label(category))} at ${where}`,
    draft_body: `Hello,\n\nA neighbor reported the following issue at ${where} (${label(category)}):\n\n${pin.note}`
      + '\n\nCould you confirm the correct queue for this report?\n\nThank you.',
  };
}

const TRUSTED_ENDINGS = ['.gov', '.ca.gov', '.org', '.us', '.com'];

/** An IPv6 address in brackets, as Python accepts one, or ''. @param {string} address */
const bracketed = address => (/^\[([0-9a-f:.]*:[0-9a-f:.]*)\]/i.exec(address)?.[1] ?? '').toLowerCase();

/** guardrails._host: the site a link is on, as Python's urlparse(url).hostname reads it, or ''. @param {string} url */
export function siteOf(url) {
  const text = String(url ?? '').replace(/^[\x00-\x20]+/, '').replace(/[\t\r\n]/g, '');
  const rest = text.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:/, '');
  if (!rest.startsWith('//')) return '';
  const address = (rest.slice(2).split(/[/?#]/)[0] ?? '').split('@').at(-1) ?? '';
  if (/[[\]]/.test(address)) return bracketed(address);
  return (address.split(':')[0] ?? '').toLowerCase();
}

/** guardrails.url_is_plausible. @param {string} url */
export function urlIsPlausible(url) {
  const site = siteOf(url);
  return Boolean(site) && TRUSTED_ENDINGS.some(ending => site.endsWith(ending));
}

/**
 * guardrails.enforce_sources: drop every source the search did not return, and a reporting link on a site that no
 * search result came from. @param {Card} card @param {Set<string>} allowedUrls @returns {Card}
 */
export function enforceSources(card, allowedUrls) {
  const sources = card.sources.filter(s => allowedUrls.has(s.url)).slice(0, 5);
  const link = card.channel_url;
  const kept = !link || allowedUrls.has(link) || [...allowedUrls].some(url => siteOf(url) === siteOf(link));
  return { ...card, sources, channel_url: kept ? link : '' };
}

/** guardrails.verify_card: no source, no claim. @param {Card} card @returns {{ verified: boolean, reason: string }} */
export function verifyCard(card) {
  const no = (/** @type {string} */ reason) => ({ verified: false, reason });
  if (!strip(card.agency)) return no("Couldn't verify the right agency");
  if (!strip(card.channel_url)) return no("Couldn't verify a reporting channel");
  if (!urlIsPlausible(card.channel_url)) return no("Couldn't verify a reporting channel on an official domain");
  const cited = new Set(card.sources.filter(s => s.url).map(s => siteOf(s.url)));
  if (!cited.size) return no("Couldn't verify the right agency, no citation returned");
  if (!cited.has(siteOf(card.channel_url))) return no('Reporting link was not backed by any cited source');
  return { verified: true, reason: '' };
}
