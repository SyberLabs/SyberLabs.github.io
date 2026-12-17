// @ts-check
// Two homepage sections kept out of page.js: the risk-by-size chart (#size) and the Engines gallery (#art).
// DOM contract with src/home/hero.js: [data-size-chart] > button[data-size-band] (data-band|rate|note) feeding
// [data-size-out-band|rate|note]. Both render complete without JavaScript: the default band is pre-filled.
import { esc } from '../../projects/project-template.js';

export const plate = (/** @type {string} */ slug) => `/art/plates/${slug}.webp`;

// RFC-0009 E6: share of changes later touched by a fix, by lines changed (size-v1 bands).
/** @type {[band: string, rate: string, height: number, note: string][]} */
const SIZE_BANDS = [
  ['<20', '2.6%', 7, 'The baseline. Routine tests and review.'],
  ['20-49', '6.4%', 17, '2.5x the baseline. A focused, single-purpose diff.'],
  ['50-99', '10.1%', 27, '3.9x the baseline. Check edge cases and test coverage.'],
  ['100-199', '14.5%', 39, '5.6x the baseline. Check cross-file invariants and error paths.'],
  ['200-399', '19.8%', 54, '7.6x the baseline. Consider splitting unrelated refactors.'],
  ['400-799', '25.4%', 69, '9.8x the baseline. Review it before anything else.'],
  ['800-1599', '31.2%', 85, '12.0x the baseline. Past the 800-line cliff: split it or give it a dedicated review.'],
  ['1600+', '36.8%', 100, '14.2x the baseline. size-v1 flags it for decomposition.'],
];
const SIZE_DEFAULT = SIZE_BANDS.length - 1;
const sizeBar = (/** @type {typeof SIZE_BANDS[number]} */ [band, rate, h, note], /** @type {number} */ i) => `
          <button type="button" class="bar" data-size-band data-band="${esc(band)}" data-rate="${rate}" data-note="${esc(note)}" style="--h: ${h}%; --i: ${i}" aria-pressed="${i === SIZE_DEFAULT}"><span class="bar__fill"></span><span class="bar__rate">${rate}</span><span class="bar__label">${esc(band)}</span></button>`;
const [dBand, dRate, , dNote] = /** @type {typeof SIZE_BANDS[number]} */ (SIZE_BANDS[SIZE_DEFAULT]);

export const sizeSection = () => `  <section id="size" class="part sy-wrap" aria-labelledby="size-title">
    <header class="part-head">
      <p class="part-kicker">size-v1 · 97,693 open-source changes</p>
      <h2 id="size-title">Bigger changes break more.</h2>
      <p class="part-lede">The larger the diff, the more often a follow-up fix touches it. SyberCore ships size-v1 free, as review priority.</p>
    </header>
    <div class="size" data-size-chart>
      <div class="size__bars" role="group" aria-label="Lines changed per pull request">${SIZE_BANDS.map(sizeBar).join('')}
      </div>
      <div class="size__out" aria-live="polite">
        <p class="size__rate" data-size-out-rate>${dRate}</p>
        <p class="size__band">of changes with <b data-size-out-band>${esc(dBand)}</b> lines were later touched by a fix.</p>
        <p class="size__note" data-size-out-note>${esc(dNote)}</p>
        <p class="size__foot">Counts changes later touched by a fix, not confirmed bugs.</p>
      </div>
    </div>
  </section>`;

// Engines, by Mateo Robles: the seven live pieces under /art/, each with its plate in /art/plates/.
/** @type {[slug: string, name: string, note: string, ratio: string][]} */
const ART = [
  ['ostensoria', 'Ostensoria', 'Reliquary forms grown from chaos.', '1'],
  ['interferentia', 'Interferentia', 'Wave interference fields drawn from phase math.', '1.6'],
  ['gyre', 'Gyre', 'One thread of light, cast into depth.', '1'],
  ['civitas', 'Civitas', 'A city seen as light.', '1.6'],
  ['sophia', 'Sophia', 'The earliest piece here.', '1'],
  ['vestigia', 'Vestigia', 'Growth that keeps what it rejected.', '1.51'],
  ['interpres', 'Interpres', 'A self-portrait, by Claude.', '1.56'],
];

export const artSection = () => `  <section id="art" class="art" aria-labelledby="art-title">
    <header class="part-head sy-wrap">
      <p class="part-kicker">SyberAesthetics · Engines by Mateo Robles</p>
      <h2 id="art-title"><span class="spectrum">Mathematics, rendered live.</span></h2>
      <p class="part-lede">The same lab that verifies code makes art from equations. Seven Engines, each running live in your browser. <a href="/studio/">Explore Studio</a></p>
    </header>
    <ul class="art__reel" aria-label="Engines">${ART.map(([slug, name, note, ratio]) => `
      <li style="--r: ${ratio}"><a href="/art/${slug}/"><img src="${plate(slug)}" alt="${name}, a generative plate" loading="lazy"><span class="art__cap"><b>${name}</b>${esc(note)}</span></a></li>`).join('')}
    </ul>
  </section>`;
