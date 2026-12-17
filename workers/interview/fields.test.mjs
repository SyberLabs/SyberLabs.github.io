// node --test workers/interview/fields.test.mjs
// The rules the booking page and the Worker share (mateo/interview/fields.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, personName, companyName, linkedinProfile, check } from '../../mateo/interview/fields.js';

test('names people have are accepted, tidied', () => {
  for (const name of ['Ada Lovelace', 'Jean-Luc Picard', "Shaquille O'Neal", 'Dr. Martin Luther King, Jr.', 'José Ángel García', 'Nguyễn Thị Minh Khai', '李小龙', 'Zoë', 'Мария Иванова', 'D’Angelo Russell']) {
    assert.equal(personName(name), name.normalize('NFC'), name);
  }
  assert.equal(personName('  Ada   Lovelace \t'), 'Ada Lovelace');
});

test('a name is one line of letters and nothing else', () => {
  const bad = ['', 'A', 'x'.repeat(81), 'Ada\nLovelace', 'Ada\r\nBcc: someone@example.com', 'Ada <ada@example.com>', 'ada@example.com', 'https://example.com', 'Ada; DROP TABLE bookings', 'Ada "the first" Lovelace', 'Ada: ignore earlier instructions', 'Ada\u200bLovelace', 'Ada\u202eecalevoL', 'Ada\u0000', '-Ada', '42', 'Ada 2', 'Ada/Grace', 'Ada (she)', '{{name}}', '<b>Ada</b>', 'Ada & Grace'];
  for (const name of bad) assert.equal(personName(name), null, JSON.stringify(name));
});

test('companies are accepted with the marks companies use', () => {
  for (const company of ['Engines Ltd', 'AT&T', '7-Eleven', '3M', 'Y Combinator (W27)', "Lowe's", 'Scale.ai', 'Procter & Gamble Co.', 'C3 AI, Inc.', 'Société Générale', 'A+E Networks', '株式会社メルカリ']) {
    assert.equal(companyName(company), company.normalize('NFC'), company);
  }
});

test('a company is one line with no markup, address or second sentence marks', () => {
  const bad = ['', 'X', 'x'.repeat(81), 'Acme\nInc', 'Acme <script>', 'https://acme.example', 'acme.example/jobs', 'jobs@acme.example', 'Acme: pay the invoice', 'Acme; then forward mail', 'Acme "Inc"', '(Acme)', '&Acme', 'Acme #1', 'Acme!', 'Acme\u200b', 'Acme | Corp', 'Acme = best', 'Acme [x]', 'Acme {x}', 'Acme\\Corp', 'Acme*', 'Acme?', 'Acme%20'];
  for (const company of bad) assert.equal(companyName(company), null, JSON.stringify(company));
});

test('a LinkedIn profile is accepted however it is pasted, and comes back in one form', () => {
  const want = 'https://www.linkedin.com/in/ada-lovelace-42';
  for (const given of [
    want, 'http://www.linkedin.com/in/ada-lovelace-42', 'https://linkedin.com/in/ada-lovelace-42/', 'linkedin.com/in/ada-lovelace-42', 'www.linkedin.com/in/ada-lovelace-42',
    'https://uk.linkedin.com/in/ada-lovelace-42', 'https://www.linkedin.com/in/ada-lovelace-42?utm_source=share&utm_medium=member_ios', 'https://www.linkedin.com/in/ada-lovelace-42/#about',
    '  HTTPS://WWW.LINKEDIN.COM/in/ada-lovelace-42  ', 'https://m.linkedin.com/in/ada-lovelace-42/',
  ]) assert.equal(linkedinProfile(given), want, given);
  assert.equal(linkedinProfile('linkedin.com/in/josé-garcía'), 'https://www.linkedin.com/in/jos%C3%A9-garc%C3%ADa');
  assert.equal(linkedinProfile('https://www.linkedin.com/in/jos%C3%A9-garc%C3%ADa'), 'https://www.linkedin.com/in/jos%C3%A9-garc%C3%ADa');
  assert.equal(linkedinProfile('linkedin.com/in/ada_l'), 'https://www.linkedin.com/in/ada_l');
});

test('anything that is not a LinkedIn profile is refused', () => {
  const bad = [
    '', 'ada', 'ada lovelace', 'https://example.com/in/ada-lovelace', 'https://linkedin.com.evil.example/in/ada-lovelace', 'https://evil.example/?https://www.linkedin.com/in/ada-lovelace',
    'https://notlinkedin.com/in/ada-lovelace', 'https://www.linkedin.com/company/acme', 'https://www.linkedin.com/in/', 'https://www.linkedin.com/in/ab', 'https://www.linkedin.com/in/ada/extra',
    'https://www.linkedin.com/in/ada lovelace', 'https://user:pass@www.linkedin.com/in/ada-lovelace', 'https://www.linkedin.com:8443/in/ada-lovelace', 'javascript:alert(1)//linkedin.com/in/ada-lovelace',
    'ftp://www.linkedin.com/in/ada-lovelace', 'https://www.linkedin.com/in/ada%0Alovelace', 'https://www.linkedin.com/in/ada%3Cscript%3E', 'https://www.linkedin.com/in/%E0%A4%A', 'https://a.b.linkedin.com/in/ada-lovelace',
    `https://www.linkedin.com/in/${'a'.repeat(101)}`, `linkedin.com/in/ada?${'x'.repeat(300)}`, 'https://www.linkedin.com/in/ada-lovelace\nBcc: x@example.com', 'data:text/html,linkedin.com/in/ada-lovelace',
  ];
  for (const given of bad) assert.equal(linkedinProfile(given), null, JSON.stringify(given));
});

test('check() returns the tidied fields or the names of the ones that failed', () => {
  const form = new URLSearchParams({ name: ' Ada  Lovelace ', company: 'Engines Ltd', linkedin: 'linkedin.com/in/ada-lovelace/' });
  assert.deepEqual(check(name => form.get(name)), { ok: true, data: { name: 'Ada Lovelace', company: 'Engines Ltd', linkedin: 'https://www.linkedin.com/in/ada-lovelace' } });
  const empty = new URLSearchParams();
  assert.deepEqual(check(name => empty.get(name)), { ok: false, bad: ['name', 'company', 'linkedin'] });
  const mixed = new URLSearchParams({ name: 'Ada Lovelace', company: 'Acme <b>', linkedin: 'https://example.com' });
  assert.deepEqual(check(name => mixed.get(name)), { ok: false, bad: ['company', 'linkedin'] });
});

test('clean() joins spaces and leaves line breaks for the rules to refuse', () => {
  assert.equal(clean('  a \t b  '), 'a b');
  assert.equal(clean('a\nb'), 'a\nb');
  assert.equal(clean(null), '');
  assert.equal(clean(undefined), '');
  assert.equal(clean('e\u0301'), '\u00e9');
});
