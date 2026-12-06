// The homepage's script. The page is complete HTML before this runs (src/home/page.js). It starts the Line
// (src/home/line.js, src/visuals/line.js) when its card scrolls near, so nothing is fetched or drawn before then.
import './home.css';

function near(el, load, margin = '50% 0px') {
  if (!el) return;
  if (!('IntersectionObserver' in window)) { load(); return; }
  const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: margin });
  io.observe(el);
}

const card = document.querySelector('[data-line]');
near(card, () => import('./line.js').then(m => m.line(card)));
