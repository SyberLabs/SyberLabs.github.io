// @ts-check
// The homepage's script. The page is complete HTML before this runs (src/home/page.js). Each visual is fetched when it
// nears the screen: Elan beside the heading, the Line (src/home/line.js), and the phase field behind contact.
import './home.css';

/** @param {Element | null} el @param {() => void} load */
function near(el, load, margin = '50% 0px') {
  if (!el) return;
  if (!('IntersectionObserver' in window)) { load(); return; }
  const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: margin });
  io.observe(el);
}
/** @param {string} s */
const $ = s => document.querySelector(s);

// Elan: a press lets the figure go and starts the next form.
const elan = $('canvas[data-visual="elan"]');
near(elan, () => import('../visuals/elan.js').then(m => m.mount(elan, { pad: 0, fill: 0.62, zoom: false, maxDpr: 3, minDpr: 2 })));

const card = $('[data-line]');
near(card, () => import('./line.js').then(m => m.line(card)));

// The phase field. Without WebGL the section keeps its plain ground.
const field = $('canvas[data-visual="field"]');
if (field instanceof HTMLCanvasElement) near(field, () => import('../visuals/phase.js').then(m => { if (!m.mount(field)) field.hidden = true; }));
