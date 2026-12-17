// @ts-check
// Two homepage sections kept out of page.js: the risk-by-size chart (#size) and the Engines gallery (#art).
// DOM contract with src/home/hero.js: [data-size-chart] > button[data-size-band] (data-band|rate|note) feeding
// [data-size-out-band|rate|note]; [data-art-stage] > button[data-art-pick] (data-src|href|name|note) feeding
// [data-art-img|name|note|link]. Both render complete without JavaScript: the default band and plate are pre-filled.
import { esc } from '../../projects/project-template.js';

// RFC-0009 E6: share of changes later touched by a fix, by lines changed (size-v1 bands).
/** @type {[band: string, rate: string, height: number, note: string][]} */
const SIZE_BANDS = [
  ['<20', '2.6%', 7, 'Low rework baseline. Standard automated tests and routine review.'],
  ['20-49', '6.4%', 17, '2.5x baseline. Focused single-purpose diff; fast review.'],
  ['50-99', '10.1%', 27, '3.9x baseline. Verify edge cases and test coverage.'],
  ['100-199', '14.5%', 39, '5.6x baseline. Check cross-file invariants and error paths.'],
  ['200-399', '19.8%', 54, '7.6x baseline. Consider splitting unrelated refactors.'],
  ['400-799', '25.4%', 69, '9.8x baseline. Elevated review priority before merge.'],
  ['800-1599', '31.2%', 85, '12.0x baseline. Past the 800-line cliff: split or require dedicated senior review.'],
  ['1600+', '36.8%', 100, '14.2x baseline. Highest rework band: strongly flagged by size-v1 for decomposition.'],
];
const SIZE_DEFAULT = SIZE_BANDS.length - 1;
const sizeBar = (/** @type {typeof SIZE_BANDS[number]} */ [band, rate, h, note], /** @type {number} */ i) => `
          <button type="button" class="size-bar" data-size-band data-band="${esc(band)}" data-rate="${rate}" data-note="${esc(note)}"${h >= 85 ? ' data-cliff="true"' : ''} aria-pressed="${i === SIZE_DEFAULT}"><span class="size-bar__fill" style="--h: ${h}%"></span><span class="size-bar__rate">${rate}</span><span class="size-bar__label">${esc(band)}</span></button>`;
const [dBand, dRate, , dNote] = /** @type {typeof SIZE_BANDS[number]} */ (SIZE_BANDS[SIZE_DEFAULT]);

export const sizeSection = () => `  <section id="size" class="home-part sy-wrap" aria-labelledby="size-title">
    <p class="sy-eyebrow">Empirical risk · size-v1</p>
    <h2 id="size-title">Why change size matters</h2>
    <p class="home-lede">Across 97,693 open-source changes, larger diffs get touched by a follow-up fix at sharply higher rates. SyberCore ships size-v1 free as advisory review priority.</p>
    <div class="size-shell" data-spotlight data-size-chart>
      <div class="size-bars" role="group" aria-label="Lines changed per pull request">${SIZE_BANDS.map(sizeBar).join('')}
      </div>
      <div class="size-detail" data-size-detail aria-live="polite">
        <p class="size-detail__band"><small>Lines changed</small><b data-size-out-band>${esc(dBand)}</b></p>
        <p class="size-detail__rate"><small>Later touched by a fix</small><b data-size-out-rate>${dRate}</b></p>
        <p class="size-detail__note" data-size-out-note>${esc(dNote)}</p>
        <p class="size-detail__foot">Measured across 97,693 open-source changes. Rate counts changes later touched by a fix, not confirmed bugs.</p>
      </div>
    </div>
  </section>`;

// Engines, by Mateo Robles: the seven live pieces under /art/, each with its plate in /art/plates/.
/** @type {[slug: string, name: string, note: string][]} */
const ART = [
  ['interferentia', 'Interferentia', 'Wave interference fields drawn from phase math.'],
  ['gyre', 'Gyre', 'One thread of light, cast into depth.'],
  ['ostensoria', 'Ostensoria', 'Reliquary forms grown from chaos.'],
  ['vestigia', 'Vestigia', 'Growth that keeps what it rejected.'],
  ['civitas', 'Civitas', 'A city seen as light.'],
  ['sophia', 'Sophia', 'The earliest piece here.'],
  ['interpres', 'Interpres', 'A self-portrait, by Claude.'],
];
const plate = (/** @type {string} */ slug) => `/art/plates/${slug}.webp`;
const artThumb = (/** @type {typeof ART[number]} */ [slug, name, note], /** @type {number} */ i) => `
          <button type="button" class="art-thumb" data-art-pick data-src="${plate(slug)}" data-href="/art/${slug}/" data-name="${name}" data-note="${esc(note)}" aria-pressed="${i === 0}"><img src="${plate(slug)}" alt="" loading="lazy"><span>${name}</span></button>`;
const [aSlug, aName, aNote] = /** @type {typeof ART[number]} */ (ART[0]);

export const artSection = () => `  <section id="art" class="home-art-band" aria-labelledby="art-title">
    <div class="sy-wrap">
      <p class="sy-eyebrow">SyberAesthetics · Engines by Mateo Robles</p>
      <h2 id="art-title">Living mathematics, <em class="sy-spectrum">rendered live.</em></h2>
      <p class="home-lede">SyberLabs pairs rigorous code verification with generative mathematical art. Seven interactive Engines run directly in your browser. The hero film above is rendered from Gyre.</p>
      <div class="art-stage" data-spotlight data-art-stage>
        <div class="art-stage__frame sy-plate"><img data-art-img src="${plate(aSlug)}" width="960" height="600" alt="${aName} generative plate" loading="lazy"></div>
        <div class="art-stage__info">
          <h3 data-art-name>${aName}</h3>
          <p data-art-note>${esc(aNote)}</p>
          <p class="art-stage__actions"><a class="sy-btn sy-btn--line" data-art-link href="/art/${aSlug}/">Launch live piece</a><a class="home-more" href="/studio/">Explore all of Studio</a></p>
        </div>
        <div class="art-thumbs" role="group" aria-label="Engines pieces">${ART.map(artThumb).join('')}
        </div>
      </div>
    </div>
  </section>`;
