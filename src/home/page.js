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
// Since December 2, 2026 one sentence under the two links says who founded SyberLabs and links to his page (/mateo/):
// his LinkedIn profile sends readers to this address for his work, and until then the page named nobody.
import { menu } from '../../projects/project-template.js';
import { workWithUs, FOUNDER } from '../../projects/site-data.js';

// Everything inside <body>, between the email_off comments index.html already carries.
export const renderHome = () => `<main id="main" class="home">
    <a class="home-view" href="/elan/" aria-label="Open Elan full screen"><canvas class="home-elan" data-visual="elan" role="img" aria-label="Loose dots drift, then dock one by one into a branching figure in which each finished strand forks into two. The figure lights, lets go and builds again in another form."></canvas></a>
    <h1 class="home-name">SyberLabs</h1>
    <p class="home-line">Construct possibility.</p>
    <p class="home-acts"><a class="sy-btn sy-btn--solid" href="${workWithUs.href}">${workWithUs.label}</a><a class="sy-btn sy-btn--line" href="/overview/">See what we make</a></p>
    <p class="home-founder"><span>Founded by ${FOUNDER.name}<span class="home-founder__open">, who is open to full&#8209;time roles in the Bay&nbsp;Area</span>.</span> <a href="${FOUNDER.href}">Interview Mateo</a></p>
    ${menu('/', { cls: 'home-menu', icon: false })}
  </main>`;
