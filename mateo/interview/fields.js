// @ts-check
// What the interview booking page asks for, and the rule for each: contact details and a fixed call topic.
// The browser and the Worker share validation. Only normalized, single-line
// fields may enter a booking or staff notification.

export const LENGTHS = { name: [2, 80], company: [2, 80] };

// A name: letters of any script, with spaces and the marks names carry (O'Neil, Jean-Luc, Smith, Jr.).
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .,'’-]*$/u;
// A company: the same, and digits, an ampersand, brackets and a plus sign (7-Eleven, AT&T, Y Combinator (W27)).
const COMPANY = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'’()+-]*$/u;
// The last part of a profile's address, as LinkedIn writes it: letters, digits, hyphens and underscores.
const SLUG = /^[\p{L}\p{M}\p{N}_-]{3,100}$/u;
const LINKEDIN = /^(?:[a-z0-9-]+\.)?linkedin\.com$/i;

// Trims, joins runs of spaces and tabs into one space, and puts accents in one form. A line break or any other
// control character is left in, so that the rules below refuse it.
/** @param {unknown} value */
export function clean(value) {
  return String(value ?? '').normalize('NFC').replace(/[ \t]+/g, ' ').trim();
}

/** @param {string} text @param {RegExp} rule @param {number[]} length */
const fits = (text, rule, length) => text.length >= (length[0] ?? 0) && text.length <= (length[1] ?? 0) && rule.test(text);

/** @param {unknown} value @returns {string | null} the name, or null when it breaks the rule */
export function personName(value) {
  const text = clean(value);
  return fits(text, NAME, LENGTHS.name) ? text : null;
}

/** @param {unknown} value @returns {string | null} */
export function companyName(value) {
  const text = clean(value);
  return fits(text, COMPANY, LENGTHS.company) ? text : null;
}

/** @param {string} text @returns {URL | null} */
function parse(text) {
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
}

/** @param {string} part @returns {string | null} */
function slugOf(part) {
  try {
    const slug = decodeURIComponent(part).normalize('NFC');
    return SLUG.test(slug) ? slug : null;
  } catch {
    return null;
  }
}

/** @param {URL} url */
const bare = url => !url.username && !url.password && !url.port;

// Accepts a profile address the way people paste it (with or without https, www, a country prefix, a trailing
// slash or tracking text) and returns it in one form, https://www.linkedin.com/in/NAME. Anything that is not a
// LinkedIn profile is null, so the value that is stored and emailed can only be a link to linkedin.com.
/** @param {unknown} value @returns {string | null} */
export function linkedinProfile(value) {
  const text = clean(value);
  const url = text.length <= 300 ? parse(text) : null;
  if (!url || !bare(url) || !LINKEDIN.test(url.hostname)) return null;
  const part = /^\/in\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  const slug = part ? slugOf(part) : null;
  return slug ? `https://www.linkedin.com/in/${encodeURIComponent(slug)}` : null;
}

/** @param {unknown} value */
export function emailAddress(value) {
  const text = clean(value);
  const [local, domain, extra] = text.split('@');
  if (!local || !domain || extra !== undefined || text.length > 254) return null;
  if (local.length > 64 || !/^[a-z0-9_+'%-]+(?:\.[a-z0-9_+'%-]+)*$/i.test(local)) return null;
  return validDomain(domain) ? text : null;
}

/** @param {string} domain */
function validDomain(domain) {
  const labels = domain.split('.');
  return labels.length >= 2 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

const TOPICS = ['Tool evaluation', 'Claude project', 'Pilot', 'Interview', 'Other'];
/** @param {unknown} value */
const topic = value => TOPICS.includes(String(value)) ? String(value) : null;

/** @type {Record<string, (value: unknown) => string | null>} */
export const RULES = { name: personName, email: emailAddress, company: companyName, linkedin: linkedinProfile, topic };

/** @param {unknown} raw @param {(value: unknown) => string | null} rule */
const optionalValue = (raw, rule) => clean(raw) ? rule(raw) : '';

// A cached LinkedIn-only form has neither an email nor a topic field.
/** @param {(name: string) => unknown} read */
export function check(read) {
  /** @type {Record<string, string>} */
  const data = {};
  /** @type {string[]} */
  const bad = [];
  const legacy = read('email') == null && read('topic') == null;
  const fields = legacy ? { name: personName, company: companyName, linkedin: linkedinProfile } : RULES;
  const optional = new Set(['company', 'linkedin']);
  if (legacy) optional.delete('linkedin');
  for (const [name, rule] of Object.entries(fields)) {
    const raw = read(name);
    const value = optional.has(name) ? optionalValue(raw, rule) : rule(raw);
    if (value === null) bad.push(name);
    else data[name] = value;
  }
  return bad.length ? { ok: /** @type {const} */ (false), bad } : { ok: /** @type {const} */ (true), data };
}
