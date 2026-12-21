// The trailer player. Without this file the page still reads; the trailer buttons do nothing.
// hero.js listens for 'trailer:open' and 'trailer:close' to rest the 3D board behind the trailer.
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Trailer: a modal dialog. Closing plays the app's conceal (shorter than the reveal), then stops the video.
const dialog = document.getElementById('trailer');
const trailer = dialog?.querySelector('video');
const EXIT_MS = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-normal-exit')) || 133;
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
      document.dispatchEvent(new Event('trailer:open')); // nothing moves behind the trailer
      dialog.showModal();
      trailer.play().catch(() => {}); // the person asked for it, so it may start with sound
    });
  }
  dialog.querySelector('[data-close]').addEventListener('click', closeTrailer);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeTrailer(); }); // Escape
  dialog.addEventListener('click', (e) => { if (e.target === dialog) closeTrailer(); }); // the dimmed area
  dialog.addEventListener('close', () => {
    trailer.pause();
    document.dispatchEvent(new Event('trailer:close'));
  });
}
