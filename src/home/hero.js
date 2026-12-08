// @ts-check
// The homepage hero's motion (CLAUDE.md, "Homepage"): lays the looping gyre clip over the still the page loads with.
// Phones (600px and narrower) get the portrait cut. With reduced motion, data saver, a media error or blocked
// autoplay, the clip never appears and the still stays. The clip pauses when the hero is off screen or the tab is
// hidden.

const CLIPS = { wide: '/hero/gyre.mp4', narrow: '/hero/gyre-portrait.mp4' };

/** @returns {boolean} */
const motionAllowed = () => {
  const saveData = /** @type {{ connection?: { saveData?: boolean } }} */ (navigator).connection?.saveData;
  return !matchMedia('(prefers-reduced-motion: reduce)').matches && !saveData;
};

/** @param {HTMLElement} hero */
const makeClip = hero => {
  const video = document.createElement('video');
  Object.assign(video, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto' });
  video.className = 'home-hero__video';
  video.setAttribute('aria-hidden', 'true');
  video.tabIndex = -1;
  video.src = matchMedia('(max-width: 600px)').matches ? CLIPS.narrow : CLIPS.wide;
  video.addEventListener('playing', () => video.classList.add('is-ready'), { once: true });
  video.addEventListener('error', () => video.remove(), { once: true });
  hero.prepend(video);
  return video;
};

/** @param {HTMLVideoElement} video @param {HTMLElement} hero */
const keepInStep = (video, hero) => {
  let inView = true;
  const sync = () => {
    if (inView && !document.hidden) video.play().catch(() => video.remove());
    else video.pause();
  };
  new IntersectionObserver(entries => { inView = entries.some(e => e.isIntersecting); sync(); }).observe(hero);
  document.addEventListener('visibilitychange', sync);
};

const hero = /** @type {HTMLElement | null} */ (document.querySelector('.home-hero'));
if (hero && motionAllowed()) keepInStep(makeClip(hero), hero);
