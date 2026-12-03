/* SyberLabs: the Menu's field. Since December 3, 2026 it is Elan (src/visuals/elan.js), by the owner's direction: loose
   dots dock one by one into a branching figure in which each finished strand forks into two; the figure lights, lets
   go and builds again in the next of four forms. Until then the field was a cloud of points that made the name
   SyberLabs and then four strange attractors; the attractor now plays once on the homepage (src/visuals/threshold.js).

   mount(atlas, { onForm }) adds a canvas to the Menu, beside the links on a wide screen and in a band above them on a
   narrow one, and returns { open, close, show, pin, again, next, layout }, or null where a canvas cannot be drawn
   (the Menu is then as it was). onForm(form, count) is told each form as it starts, with the caption's words and the
   number of dots. Elan draws only while the canvas is on screen, so it draws only while the Menu is open.
   src/site/nav.js drives it. */
import { mount as elan } from '../visuals/elan.js';

const root = typeof window !== 'undefined' ? window : globalThis;

// The caption's words for a form: the rule's own numbers, which are the ones elan.js builds from.
const words = s => ({ name: 'Elan', text: `${s.n} strands, fork ±${s.th}°, ratio ${s.r}, ${s.d} generations` });

export function mount(atlas, { onForm } = {}) {
  const panel = atlas.querySelector('.sy-atlas__panel');
  if (!panel) return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'sy-atlas__field'; canvas.setAttribute('aria-hidden', 'true');
  if (!canvas.getContext('2d')) return null;
  atlas.insertBefore(canvas, panel);

  let band = false, size = 0, form = 0;
  // Where the figure stands: beside the links on a wide screen, in a band above them on a narrow one. The zone ends at
  // the panel's content edge, inside its scrollbar and its right padding, the line the close button ends on.
  function layout() {
    const vw = root.innerWidth, vh = root.innerHeight, p = panel.getBoundingClientRect(), head = atlas.querySelector('.sy-atlas__head');
    band = vw < 1100;
    const top = head ? head.getBoundingClientRect().bottom + panel.scrollTop : 64;
    let cx, cy;
    // the band holds the figure, 16px of air, the caption's two lines, and room under them before the first heading
    if (band) { const h = Math.round(Math.min(360, Math.max(vh < 500 ? 220 : 260, vh * 0.4))); atlas.style.setProperty('--sy-stage', `${h}px`); size = Math.min(vw * 0.84, h - 84); cx = vw / 2; cy = top + 14 + size / 2; }
    else {
      atlas.style.removeProperty('--sy-stage');
      const bar = panel.offsetWidth - panel.clientWidth, pad = parseFloat(getComputedStyle(panel).paddingRight) || 0;
      const right = p.right - bar - pad, zone = (right - p.left - pad) * 0.42;
      size = Math.min(zone * 0.92, vh - top - 150); cx = right - zone / 2; cy = Math.max(top + 40 + size / 2, vh * 0.5);
    }
    size = Math.max(120, Math.round(size));
    Object.assign(canvas.style, { left: `${Math.round(cx - size / 2)}px`, top: `${Math.round(cy - size / 2)}px`, width: `${size}px`, height: `${size}px` });
    // the caption (src/site/nav.js adds it) stands under the figure: these say where that is
    atlas.style.setProperty('--sy-fx', `${Math.round(cx)}px`); atlas.style.setProperty('--sy-fy', `${Math.round(cy)}px`); atlas.style.setProperty('--sy-fr', `${Math.round(size / 2)}px`);
    scrolled();
  }
  // On a narrow screen the links scroll over the band, so the figure dims as they do.
  function scrolled() {
    const fade = band ? Math.max(0.12, 1 - panel.scrollTop / Math.max(1, size * 1.1)) : 1;
    canvas.style.opacity = fade.toFixed(3); atlas.style.setProperty('--sy-fade', (band ? Math.max(0, 1 - panel.scrollTop / 60) : 1).toFixed(3));
  }
  layout();
  const view = elan(canvas, { pad: 0, fill: 0.9, zoom: false, press: false, maxDpr: 2, minDpr: 1, onForm(spec, count) { if (onForm) onForm(words(spec), count); } });
  panel.addEventListener('scroll', scrolled, { passive: true });
  root.addEventListener('resize', layout);

  return {
    // The Menu has opened: the figure builds from its seed, in the next form each time.
    open() { layout(); view.restart(form); },
    close() { view.hold(false); form += 1; },
    // A group of links asks for its own form, and holds it lit while the pointer is there.
    show(i) { form = i; view.show(i); },
    pin(on) { view.hold(on); },
    // Build the present form again from its seed, or move on to the next.
    again() { view.restart(); },
    next() { form += 1; view.next(); },
    layout,
  };
}
