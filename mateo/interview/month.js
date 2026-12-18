// The month calendar on the booking page (/mateo/interview/): the visitor's own calendar dates, grouped from the open
// times the Worker sends, drawn as a seven-column month in which a date with open times is a button.
// It keeps nothing: interview.js owns the state and passes it in.

const DAY = 86_400_000;
const pad = part => String(part).padStart(2, '0');

/** @param {number} year @param {number} month 1 to 12 @param {number} date @returns {string} 2026-12-18 */
export const ymd = (year, month, date) => `${year}-${pad(month)}-${pad(date)}`;
/** @param {number} ms @returns {string} the visitor's own date for a time: a time late in the founder's day can be tomorrow here */
export const dayOf = ms => { const date = new Date(ms); return ymd(date.getFullYear(), date.getMonth() + 1, date.getDate()); };
/** @param {string} day @returns {number} noon on that date on the visitor's clock, so no zone shift moves the date */
export const noonOf = day => { const [y = 0, m = 1, d = 1] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
/** @param {string} day @returns {string} 2026-12 */
export const monthOf = day => day.slice(0, 7);

/** @param {number[]} slots @returns {Map<string, number[]>} the open times of each date, soonest date first */
export function byDay(slots) {
  /** @type {Map<string, number[]>} */
  const days = new Map();
  for (const start of slots) {
    const day = dayOf(start);
    days.set(day, [...(days.get(day) || []), start]);
  }
  return days;
}

/** @param {Map<string, number[]>} days @param {string} month @returns {string} the first date with open times in a month */
export const firstOpenIn = (days, month) => [...days.keys()].find(day => monthOf(day) === month) || '';

/** @param {Map<string, number[]>} days @param {string} month @param {number} by -1 or 1 @returns {string} the nearest month with open times that way */
export function nextMonth(days, month, by) {
  const months = [...new Set([...days.keys()].map(monthOf))];
  return (by < 0 ? months.filter(m => m < month).pop() : months.find(m => m > month)) || '';
}

/** @param {Map<string, number[]>} days @param {string} from a date @param {number} step days, signed @returns {string} the nearest open date that way */
export function step(days, from, by) {
  const open = [...days.keys()];
  const wanted = noonOf(from) + by * DAY;
  return (by > 0 ? open.find(day => noonOf(day) >= wanted) : open.filter(day => noonOf(day) <= wanted).pop()) || '';
}

/** @param {(ms: number, options: Intl.DateTimeFormatOptions) => string} label @returns {HTMLElement[]} the weekday initials, Sunday first */
export function weekHeads(label) {
  const sunday = new Date(2026, 10, 1, 12).getTime();
  return Array.from({ length: 7 }, (_, i) => Object.assign(document.createElement('span'), { textContent: label(sunday + i * DAY, { weekday: 'short' }).slice(0, 2) }));
}

/**
 * One date in the month: a button when it has open times, plain and dimmed when it has none.
 * @param {string} day @param {{ days: Map<string, number[]>, chosen: string, today: string, off: boolean, name: (day: string) => string, pick: (day: string) => void }} view
 */
function cell(day, view) {
  const open = view.days.get(day);
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'book__date', textContent: String(Number(day.slice(8))), value: day });
  button.classList.toggle('is-open', Boolean(open));
  button.classList.toggle('is-today', day === view.today);
  button.disabled = !open || view.off;
  button.setAttribute('aria-label', `${view.name(day)}, ${open ? `${open.length} open times` : 'no open times'}`);
  if (open) {
    button.setAttribute('aria-pressed', String(day === view.chosen));
    button.tabIndex = day === view.chosen ? 0 : -1;
    button.addEventListener('click', () => view.pick(day));
  }
  return button;
}

/**
 * Every date of a month, after blanks for the weekdays before the first.
 * @param {string} month 2026-12 @param {Parameters<typeof cell>[1]} view @returns {HTMLElement[]}
 */
export function monthCells(month, view) {
  const [year = 0, number = 1] = month.split('-').map(Number);
  const blanks = Array.from({ length: new Date(year, number - 1, 1).getDay() }, () => document.createElement('span'));
  const dates = Array.from({ length: new Date(year, number, 0).getDate() }, (_, i) => cell(ymd(year, number, i + 1), view));
  return [...blanks, ...dates];
}

/**
 * Puts new items in a list. A new list fades in from the top; the same list redrawn by a refresh keeps its scroll.
 * @param {HTMLElement} list @param {HTMLElement[]} items @param {boolean} keep
 */
export function refill(list, items, keep) {
  const top = list.scrollTop;
  list.classList.remove('is-fresh');
  list.replaceChildren(...items);
  if (keep) {
    list.scrollTop = top;
    return;
  }
  void list.offsetWidth;
  list.classList.add('is-fresh');
  list.scrollTop = 0;
}

// The zone's everyday name, such as Pacific Time. An older browser may only know the dated one, or none.
export function zoneWords(ms) {
  for (const timeZoneName of ['longGeneric', 'long']) {
    try {
      const part = new Intl.DateTimeFormat(undefined, { timeZoneName }).formatToParts(ms).find(item => item.type === 'timeZoneName');
      if (part) return part.value;
    } catch { /* this browser does not know that style */ }
  }
  return '';
}


// Redrawing the month and times replaces the buttons. Keep the keyboard at the same choice if possible.
/** @param {HTMLElement} group @param {string} value */
export function restoreChoice(group, value) {
  const choices = Array.from(group.querySelectorAll('button')).filter(button => !button.disabled);
  const next = choices.find(button => button.value === value) || choices[0];
  next?.focus();
  return next?.value === value;
}
