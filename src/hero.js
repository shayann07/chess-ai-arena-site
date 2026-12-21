// The hero's background: the game's own menu scene (hall, board and pieces in the starting
// position) with the menu's slow camera orbit. It reuses the app's 3D modules unchanged, so
// what the page shows is what the game shows. Built by build.mjs into hero.js at the site root.
import * as THREE from 'three';
import { buildHall, buildBoard, sqPos } from '../../Chess With Ai/src/scene.js';
import { makeContactShadow, syncContactShadow } from '../../Chess With Ai/src/effects.js';
import { createPost } from '../../Chess With Ai/src/post.js';
import { createMaterials, makePiece } from '../../Chess With Ai/src/pieces.js';
import { CameraRig } from '../../Chess With Ai/src/camera.js';
import { CAMERA } from '../../Chess With Ai/src/motion.js';
import { TIERS, BASIC, LOWEST, firstLevel, probeRenderer, pixelRatioFor, applyTier, createGovernor } from '../../Chess With Ai/src/quality.js';

const V3 = THREE.Vector3;
// The menu's orbit (main.js frame(), screen 'menu'): 0.045 rad/s, height 5, aimed at the board's centre.
const ORBIT_SPEED = 0.045;
const START_ANGLE = 0.5;
// The menu shifts the board right of the title on wide windows (main.js resize()).
const SHIFT = 0.26;
const SHIFT_MIN_WIDTH = 760;

// The hero sits behind a dark gradient, so the game's top picture (twice the pixels, 4096
// shadows) buys nothing here: the page starts at 'medium' at best, a phone one step lower.
const BEST = TIERS.findIndex((t) => t.name === 'medium');
// While the page scrolls the orbit holds still, so scrolling never waits on the graphics card.
const SCROLL_REST_MS = 150;

const host = document.querySelector('[data-board]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if (host) whenIdle(() => {
  const gpu = probeRenderer();
  if (gpu !== null) start(host, gpu);
});

// Building the scene takes a few hundred milliseconds of the page's time, so it waits until
// the page has loaded and has nothing else to do. The still picture shows until then.
function whenIdle(run) {
  const later = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200));
  if (document.readyState === 'complete') later();
  else addEventListener('load', later, { once: true });
}

async function start(host, gpu) {
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
  let level = Math.min(LOWEST, Math.max(BEST, firstLevel(gpu)) + (phone ? 1 : 0));
  const tier = () => TIERS[level];

  const canvas = document.createElement('canvas');
  canvas.className = 'board-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Boolean(tier().plain), powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // nothing on the board moves, so shadows are drawn once

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.baseFov, 1, 0.1, 220);
  const rig = new CameraRig(camera);
  const mats = createMaterials();
  const hall = buildHall(scene, renderer);
  const post = createPost(renderer, scene, camera);
  buildBoard(scene, '"Marcellus", "Palatino Linotype", serif');

  // The starting position.
  const BACK = 'rnbqkbnr';
  for (const [color, back, front] of [['w', '1', '2'], ['b', '8', '7']]) {
    for (let f = 0; f < 8; f++) {
      const file = 'abcdefgh'[f];
      place(BACK[f], color, file + back);
      place('p', color, file + front);
    }
  }
  function place(type, color, square) {
    const holder = new THREE.Group();
    holder.add(makePiece(type, color, mats));
    holder.position.copy(sqPos(square));
    const blob = makeContactShadow();
    scene.add(blob, holder);
    syncContactShadow(blob, holder, 0);
  }

  let width = 1;
  let height = 1;
  function resize() {
    const r = host.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width));
    height = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(pixelRatioFor(tier(), width, height, devicePixelRatio));
    renderer.setSize(width, height, false);
    post.resize(width, height, renderer.getPixelRatio());
    rig.shift.goal = width > SHIFT_MIN_WIDTH ? SHIFT : 0;
  }
  function setLevel(next) {
    level = next;
    applyTier(tier(), { renderer, scene, mats });
    post.setBloom(Boolean(tier().bloom));
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  let angle = START_ANGLE;
  const radius = () => 15.5 * Math.max(1, 1.75 / (width / height));
  function aim() {
    rig.pos.goal.set(Math.sin(angle) * radius(), 5.0, Math.cos(angle) * radius());
    rig.look.goal.set(0, 0.45, 0);
  }

  setLevel(level);
  rig.cut(new V3(Math.sin(angle) * radius(), 5.0, Math.cos(angle) * radius()), new V3(0, 0.45, 0));
  rig.shift.snap(rig.shift.goal);
  new ResizeObserver(resize).observe(host);

  // ?perf on the address records each drawn frame (gap since the last one, time spent drawing).
  const perf = new URLSearchParams(location.search).has('perf') ? (window.__hero = { frames: [], level: () => TIERS[level].name, ratio: () => renderer.getPixelRatio() }) : null;
  let lastDrawn = 0;
  function draw(dt) {
    const t0 = performance.now();
    rig.update(dt, width, height, reduced.matches);
    hall.update(dt, !reduced.matches);
    if (tier().post) post.render(dt);
    else renderer.render(scene, camera);
    if (perf) {
      renderer.getContext().finish(); // count the graphics card's work too, not only the queueing
      const t1 = performance.now();
      perf.frames.push([lastDrawn ? t0 - lastDrawn : 0, t1 - t0]);
      lastDrawn = t0;
    }
  }

  // Runs only while the hero is on screen and the tab is open.
  const governor = createGovernor();
  let visible = true;
  let last = 0;
  let running = false;
  function frame(now) {
    if (!running) return;
    const seconds = last ? (now - last) / 1000 : 1 / 60;
    const dt = Math.min(tier().plain ? 0.25 : 0.05, seconds);
    last = now;
    if (!reduced.matches) angle += dt * ORBIT_SPEED;
    aim();
    draw(dt);
    // The game's own rule (main.js frame()): step down on a slow device, back up if that gained nothing.
    const step = governor.sample(seconds);
    const next = level + step;
    const ruinous = next === BASIC && governor.fps > 18;
    if (step && next <= LOWEST && !ruinous && !(step < 0 && level === BASIC)) setLevel(next);
    else if (step) governor.stop();
    requestAnimationFrame(frame);
  }
  // The pause button (the orbit runs longer than five seconds, so it must be stoppable) and the trailer.
  let paused = false;
  let behindTrailer = false;
  const toggle = document.getElementById('film-toggle');
  function showToggle() {
    if (!toggle) return;
    toggle.hidden = reduced.matches;
    toggle.querySelector('.pause').toggleAttribute('hidden', paused);
    toggle.querySelector('.play').toggleAttribute('hidden', !paused);
    toggle.setAttribute('aria-label', paused ? 'Move the camera' : 'Pause the camera');
  }
  toggle?.addEventListener('click', () => { paused = !paused; showToggle(); setRunning(); });
  document.addEventListener('trailer:open', () => { behindTrailer = true; setRunning(); });
  document.addEventListener('trailer:close', () => { behindTrailer = false; setRunning(); });
  let scrolling = 0;
  addEventListener('scroll', () => {
    clearTimeout(scrolling);
    scrolling = setTimeout(() => { scrolling = 0; setRunning(); }, SCROLL_REST_MS);
    setRunning();
  }, { passive: true });
  function setRunning() {
    const want = visible && !document.hidden && !reduced.matches && !paused && !behindTrailer && !scrolling;
    if (want === running) return;
    running = want;
    last = 0;
    if (running) requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; setRunning(); }).observe(host);
  document.addEventListener('visibilitychange', setRunning);
  // Reduced motion: one still frame of the menu, redrawn only when the size changes.
  reduced.addEventListener('change', () => { aim(); draw(0); showToggle(); setRunning(); });
  new ResizeObserver(() => { if (!running) { aim(); draw(0); } }).observe(host);

  aim();
  // Shaders compile on the graphics driver's own threads where it can, instead of freezing the page.
  await renderer.compileAsync(scene, camera).catch(() => {});
  draw(1 / 60);
  host.appendChild(canvas);
  requestAnimationFrame(() => host.classList.add('live')); // the still picture fades into the live board
  showToggle();
  setRunning();
}
