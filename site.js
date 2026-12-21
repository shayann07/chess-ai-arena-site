// The background match and the trailer player. Without this file the page still reads:
// the hero shows a still from the match and the trailer buttons do nothing.
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Background match: plays only when motion is welcome, and can always be paused.
const film = document.getElementById('film');
const toggle = document.getElementById('film-toggle');
function showToggle(playing) {
  toggle.querySelector('.pause').toggleAttribute('hidden', !playing);
  toggle.querySelector('.play').toggleAttribute('hidden', playing);
  toggle.setAttribute('aria-label', playing ? 'Pause the background video' : 'Play the background video');
}
if (film && toggle) {
  toggle.hidden = false;
  const start = () => film.play().then(() => showToggle(true)).catch(() => showToggle(false));
  if (still.matches) showToggle(false); else start();
  toggle.addEventListener('click', () => (film.paused ? start() : (film.pause(), showToggle(false))));
}

// Trailer: a modal dialog. Closing plays the app's conceal (shorter than the reveal), then stops the video.
const dialog = document.getElementById('trailer');
const trailer = dialog?.querySelector('video');
const EXIT_MS = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-normal-exit')) || 133;
let filmWasPlaying = false;
function closeTrailer() {
  if (!dialog.open || dialog.classList.contains('closing')) return;
  trailer.pause();
  if (still.matches) return dialog.close();
  dialog.classList.add('closing');
  setTimeout(() => { dialog.classList.remove('closing'); dialog.close(); }, EXIT_MS);
}
if (dialog && trailer) {
  for (const b of document.querySelectorAll('[data-trailer]')) {
    b.addEventListener('click', () => {
      filmWasPlaying = film && !film.paused;
      if (filmWasPlaying) film.pause(); // nothing moves behind the trailer
      dialog.showModal();
      trailer.play().catch(() => {}); // the person asked for it, so it may start with sound
    });
  }
  dialog.querySelector('[data-close]').addEventListener('click', closeTrailer);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeTrailer(); }); // Escape
  dialog.addEventListener('click', (e) => { if (e.target === dialog) closeTrailer(); }); // the dimmed area
  dialog.addEventListener('close', () => {
    trailer.pause();
    if (filmWasPlaying) film.play().catch(() => {});
  });
}
