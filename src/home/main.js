// The homepage's script. The page is complete HTML before this runs (src/home/page.js); this file gives the Menu its
// keyboard and focus behaviour and plays the threshold (src/visuals/threshold.js): the points gather into the name,
// pour into the Aizawa attractor, fall into one point and land as the period of "Construct possibility.". Where it
// cannot play (no WebGL, reduced motion) the words stand as they are.
import { boot } from '../site/site.js';
import { mount } from '../visuals/threshold.js';
import './home.css';

boot();

const home = document.querySelector('main.home');
if (home && !mount(home)) home.classList.add('home--done');
