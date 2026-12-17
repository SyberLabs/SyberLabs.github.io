// @ts-check
// What the interview booking page asks for, and the rule for each: a name, a company and a LinkedIn profile.
// The page (interview.js) and the Worker (workers/interview/) both import this file, so the page cannot accept
// what the Worker refuses. Each rule is a list of the characters allowed: a value is typed by a stranger and is
// emailed to a person and to an AI assistant, so it may hold a name and nothing that reads as markup, a link or a
// second line.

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

export const RULES = { name: personName, company: companyName, linkedin: linkedinProfile };

// Checks the three fields. `read` returns what was typed for a field's name.
/** @param {(name: string) => unknown} read */
export function check(read) {
  /** @type {Record<string, string>} */
  const data = {};
  /** @type {string[]} */
  const bad = [];
  for (const [name, rule] of Object.entries(RULES)) {
    const value = rule(read(name));
    if (value === null) bad.push(name);
    else data[name] = value;
  }
  return bad.length ? { ok: /** @type {const} */ (false), bad } : { ok: /** @type {const} */ (true), data };
}
