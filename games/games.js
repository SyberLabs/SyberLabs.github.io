// /games/: plays Stampede, the SyberZoo Parade's opening, over its poster. The recording is muted, loops, and only
// decorates: the page reads the same without it. It is added only when motion is allowed and the visitor has not asked
// to save data, and it plays only while it is on screen and the tab is visible. Phones (640px and narrower) get the
// square cut. The clip has no caption; its pause button sits in its corner, and the browser's own picture-in-picture
// and cast buttons are turned off so nothing else is drawn over it. If the browser refuses autoplay, the poster stays and the first tap or key press starts the clip; a media
// error leaves the poster. The button pauses and resumes it. The script asks this site for its own files only.
(() => {
  const stage = document.querySelector('[data-stage]');
  if (!stage) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const saveData = navigator.connection && navigator.connection.saveData;
  if (reduced.matches || saveData) return;
  const CUTS = { wide: '/games/media/stampede-v1.mp4', square: '/games/media/stampede-square-v2.mp4' };
  const narrow = matchMedia('(max-width: 640px)');
  const media = stage.querySelector('.g-stage__media');
  const video = document.createElement('video');
  Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'none', tabIndex: -1 });
  video.className = 'g-stage__clip';
  video.setAttribute('aria-hidden', 'true'); video.setAttribute('disablepictureinpicture', ''); video.setAttribute('disableremoteplayback', ''); video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'g-motion'; button.textContent = 'PAUSE'; button.hidden = true;
  button.setAttribute('aria-label', 'Pause the recording');
  let paused = false, inView = true, blocked = false, failed = false;
  const setSource = () => {
    const src = narrow.matches ? CUTS.square : CUTS.wide;
    if (video.getAttribute('src') !== src) { video.classList.remove('is-ready'); video.src = src; }
  };
  const fail = () => { failed = true; video.remove(); button.remove(); };
  const attempt = () => video.play().then(() => { blocked = false; }).catch(error => {
    if (error.name === 'NotAllowedError') { blocked = true; button.hidden = true; } else if (error.name !== 'AbortError') fail();
  });
  const sync = () => {
    if (failed) return;
    if (paused || !inView || document.hidden) video.pause(); else attempt();
  };
  video.addEventListener('playing', () => { video.classList.add('is-ready'); button.hidden = false; });
  video.addEventListener('error', fail);
  button.addEventListener('click', () => {
    paused = !paused;
    button.textContent = paused ? 'PLAY' : 'PAUSE';
    button.setAttribute('aria-label', paused ? 'Play the recording' : 'Pause the recording');
    sync();
  });
  const gesture = () => { if (blocked && !paused) attempt(); };
  addEventListener('pointerdown', gesture, { passive: true }); addEventListener('keydown', gesture);
  narrow.addEventListener('change', () => { setSource(); sync(); });
  reduced.addEventListener('change', () => { if (reduced.matches) fail(); });
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }).observe(stage);
  setSource();
  media.append(video);
  media.append(button);
  sync();
})();
