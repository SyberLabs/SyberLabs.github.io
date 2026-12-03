// The homepage, as HTML. The build writes this into index.html (vite.config.js), so the page a browser receives is
// complete without JavaScript. src/home/main.js then mounts the visual.
//
// From November 25 to December 1, 2026 the homepage was Elan (src/visuals/elan.js) alone on the Midnight ground with
// Menu under it, and its name was out of sight: a first visitor saw a cloud of dots and one small word, and nothing
// said whose page it was, what SyberLabs makes or what to do next. Since December 1, 2026 the page keeps the visual
// and says three things under it: the name, the line the overview page and the <title> already carry, and the site's
// one conversion action beside a link to the overview page. Menu stays under them: the site's one directory
// (projects/project-template.js), which opens and closes without JavaScript and lists every product, the research,
// the overview page, privacy and the account route. There is still no header and no footer here.
// The visual is itself a link: a press opens Elan full screen at /elan/ (src/elan/), where it starts close and draws
// back as the figure grows.
// Since December 2, 2026 the line under the name is "Construct possibility.", by the owner's direction (CLAUDE.md,
// "Wording"). It is also the <title> and the line on the overview page.
// Since December 3, 2026 the page is a threshold: the figure and one word, Enter, lead to the overview page, and Book a
// consultation lives one step in (CLAUDE.md, "Homepage").
// Since December 2, 2026 one sentence under the links says who founded SyberLabs and links to his page (/mateo/):
// his LinkedIn profile sends readers to this address for his work, and until then the page named nobody.
// Since December 3, 2026 the page opens on the coda of the film "Construct Possibility", computed in the browser
// (src/visuals/threshold.js): the name in points, the Aizawa attractor, one point that lands as the period of the
// line. The words below are the page; the sequence only brings them in, and a press or a key ends it.
import { menu } from '../../projects/project-template.js';
import { FOUNDER } from '../../projects/site-data.js';

// Everything inside <body>, between the email_off comments index.html already carries.
export const renderHome = () => `<main id="main" class="home" data-visual="threshold">
    <h1 class="home-name">SyberLabs</h1>
    <p class="home-line">Construct possibility.</p>
    <p class="home-enter"><a href="/overview/">Enter</a></p>
    <p class="home-founder">Founded by <a href="${FOUNDER.href}">${FOUNDER.name}</a>.</p>
    ${menu('/', { cls: 'home-menu' })}
  </main>`;
