// @ts-check
// Vite writes the complete homepage at build time. Only copying the prompt needs JavaScript.
import { esc, footer, header, icon } from '../../projects/project-template.js';
import { BOOK, FOUNDER, RISE_IN_CLAUDE } from '../../projects/site-data.js';

const rise = () => `  <section id="rise" class="home-product" aria-labelledby="home-title">
    <div>
      <h1 id="home-title">RISE <em>in Claude</em></h1>
      <p class="sy-body-lg">Turn a Claude answer into a short reading. Press Play in the chat to hear it aloud as the words appear over moving images.</p>
      <div class="sy-actions">
        <a class="sy-btn sy-btn--solid" href="${RISE_IN_CLAUDE.directory}" rel="noopener" aria-label="Add RISE in Claude from the connector directory">Add RISE in Claude${icon('external', 18)}</a>
        <a class="home-link" href="${RISE_IN_CLAUDE.app}" rel="noopener">Open RISE${icon('external', 18)}</a>
      </div>
      <div class="prompt">
        <div class="prompt__head">
          <p class="sy-eyebrow">Try this in Claude</p>
          <button type="button" data-copy hidden>Copy prompt</button>
        </div>
        <p id="prompt-text">Use RISE to explain how a black hole bends light from a distant star.</p>
        <p class="sy-small" role="status" data-feedback></p>
      </div>
    </div>
    <figure class="reading">
      <img src="/mateo/work/rise-composer.webp" width="960" height="540" fetchpriority="high" alt="Two lines of a poem framed by ribbons of violet light in the RISE player.">
      <figcaption class="sy-small">A poem playing in the RISE web app.</figcaption>
    </figure>
  </section>`;

const founder = () => `  <section id="mateo" class="home-founder" aria-labelledby="founder-title">
    <img src="/mateo/mateo-robles-320.webp" width="84" height="84" loading="lazy" alt="">
    <div>
      <h2 id="founder-title">${esc(FOUNDER.name)}</h2>
      <p class="sy-body">SyberLabs co-founder. Mateo led product decisions for RISE Composer and makes <a id="art" href="${FOUNDER.href}#engines">generative art</a>.</p>
    </div>
    <div class="sy-actions">
      <a class="home-link" href="${FOUNDER.href}">Work &amp; résumés${icon('arrow', 18)}</a>
      <a class="home-link" href="${BOOK}">Interview Mateo${icon('arrow', 18)}</a>
    </div>
  </section>`;

export const renderHome = () => `${header('', '/')}
<main id="main" class="home sy-wrap">
  <div id="products">
${rise()}
  </div>
${founder()}
</main>
${footer('/')}`;
