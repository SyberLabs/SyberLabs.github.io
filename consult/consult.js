// The consultation form, with JavaScript (/consult/). The page works without this file: the form posts to
// /consult/send and the Worker answers with a redirect to /consult/sent/ or a page that keeps the message.
// With it, the form is checked in the page, sent in the background, and an error keeps everything typed.
// The form posts only to syberlabs.io/consult/send (workers/consult/).
const form = document.querySelector('[data-consult]');
if (form) {
  const status = form.querySelector('[data-status]');
  const button = form.querySelector('button[type="submit"]');
  const INBOX = 'syberlabs.support@gmail.com';
  const say = (html, error = false) => { status.innerHTML = html; status.classList.toggle('is-error', error); };

  // /consult/?topic=pilot (the product pages' "Discuss a pilot") chooses the topic.
  const wanted = new URLSearchParams(location.search).get('topic');
  if (wanted && form.topic.querySelector(`option[value="${CSS.escape(wanted)}"]`)) form.topic.value = wanted;

  const CHECKS = {
    name: v => v.length >= 1 && v.length <= 100,
    email: v => v.length <= 254 && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,63}$/.test(v),
    company: v => v.length <= 120,
    topic: v => v.length > 0,
    message: v => v.length >= 20 && v.length <= 5000,
  };
  const mark = (name, bad) => {
    const field = form.querySelector(`[data-field="${name}"]`);
    if (!field) return;
    field.classList.toggle('is-invalid', bad);
    field.querySelector('.sy-input')?.setAttribute('aria-invalid', String(bad));
  };
  const check = () => {
    const bad = Object.keys(CHECKS).filter(name => !CHECKS[name](String(form[name].value).trim()));
    Object.keys(CHECKS).forEach(name => mark(name, bad.includes(name)));
    return bad;
  };
  // A field's error clears as soon as it is fixed.
  form.addEventListener('input', e => { const n = e.target.name; if (CHECKS[n] && CHECKS[n](String(e.target.value).trim())) mark(n, false); });

  const fallback = () => {
    const body = encodeURIComponent(String(form.message.value).slice(0, 1800));
    return `<a href="mailto:${INBOX}?subject=${encodeURIComponent('AI consultation')}&amp;body=${body}">Send it by email instead</a>`;
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const bad = check();
    if (bad.length) { say('Some fields need another look.', true); form[bad[0]].focus(); return; }
    button.disabled = true; button.textContent = 'Sending';
    say('');
    let res = null;
    try {
      res = await fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: new URLSearchParams(new FormData(form)), credentials: 'omit' });
    } catch { /* offline, or the Worker did not answer */ }
    let data = null;
    try { data = res && await res.json(); } catch { /* not the Worker's JSON */ }
    if (data && data.ok) {
      const done = document.createElement('div');
      done.className = 'consult__done';
      done.setAttribute('role', 'status');
      done.tabIndex = -1;
      done.innerHTML = '<h2>Your message was sent.</h2><p>It is in the SyberLabs inbox. We reply by email to the address you gave.</p>';
      form.replaceWith(done);
      done.focus();
      return;
    }
    button.disabled = false; button.textContent = 'Send';
    if (data && data.error === 'invalid' && Array.isArray(data.fields)) {
      data.fields.forEach(name => mark(name, true));
      say('Some fields need another look.', true);
      form[data.fields[0]]?.focus();
    } else if (data && data.error === 'busy') {
      say('Several messages have come from your network in the last minute. Wait a minute and press Send again.', true);
    } else {
      say(`The message did not send. Everything you typed is still here. ${fallback()}.`, true);
    }
  });
}
