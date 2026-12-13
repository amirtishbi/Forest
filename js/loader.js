/* לילה טוב ליער — a loading screen that belongs to the story (12.12.2026, forest first).
   While the world loads, the start screen already shows the world's OPENING SHOT: the same close-up of the main
   character that the game opens on (NEW-SCREEN rule 33), painted from a capture of the game's first frame.
   The character breathes and blinks; fireflies light up one by one with the real loading progress; when everything is
   in, the character gives a small happy hop and the start button fades in. On "התחל" the panel and the dusk veil lift,
   and the game underneath begins on exactly the same frame — no jump between the loading screen and the world.

   A world turns it on with window.LOADER (before this file), all numbers in pixels of the captured image:
     { bg, hero,            // capture without the character / the character cut out of the capture
       img: [w, h],         // capture size
       unit,                // capture pixels per world unit (capture zoom × capture dpr)
       focal: [x, y],       // where the close-up focus sits in the capture (screen centre x, 55% height)
       zoom,                // the game's close-up: 1 + closeZoom
       hero: …, box: [x, y, w, h],  eye: [x, y, w, h] (optional, inside box) }
   Making the capture: tools/loader_capture.py (prints the numbers for window.LOADER). */
(function () {
  const C = window.LOADER, start = document.getElementById('start');
  if (!C || !start) { window.Loader = { progress() {}, ready() {}, minWait: Promise.resolve() }; return; }

  start.classList.add('scened');
  const scene = document.createElement('div');
  scene.className = 'ld-scene'; scene.setAttribute('aria-hidden', 'true');
  const [IW, IH] = C.img, [bx, by, bw, bh] = C.box;
  const pc = (v, of) => `${(v / of) * 100}%`;
  let eye = '';
  if (C.eye) {
    const [ex, ey, ew, eh] = C.eye;
    eye = `<i class="ld-lid" style="left:${pc(ex, bw)};top:${pc(ey, bh)};width:${pc(ew, bw)};height:${pc(eh, bh)}"></i>`;
  }
  const FLIES = [[-0.18, 0.05], [0.12, -0.32], [0.55, -0.42], [0.95, -0.3], [-0.42, -0.3]]; // around the character, in box units
  scene.innerHTML =
    `<img class="ld-bg" src="${C.bg}" alt="">` +
    `<div class="ld-hero" style="left:${pc(bx, IW)};top:${pc(by, IH)};width:${pc(bw, IW)};height:${pc(bh, IH)}">` +
    `<div class="ld-body"><img src="${C.hero}" alt="">${eye}</div></div>` +
    FLIES.map(([fx, fy], i) => `<b class="ld-fly" style="left:${pc(bx + fx * bw, IW)};top:${pc(by + fy * bh, IH)};--d:${(i * 1.37) % 3}s"></b>`).join('') +
    `<div class="ld-veil"></div>`;
  if (C.glow) scene.style.setProperty('--g', C.glow); // the little lights' colour: fireflies, sea sparkles, snow glints…
  start.prepend(scene);
  const flies = [...scene.querySelectorAll('.ld-fly')];

  // the same framing as the game's close-up: focus at (centre, 55%), zoom × the base fit of the 1600×900 world
  function place() {
    const cw = innerWidth, ch = innerHeight;
    const s0 = Math.min(cw / 1600, ch / 900);
    const k = (C.zoom * s0) / C.unit; // screen px per capture px
    scene.style.width = `${IW * k}px`; scene.style.height = `${IH * k}px`;
    scene.style.left = `${cw / 2 - C.focal[0] * k}px`; scene.style.top = `${ch * 0.55 - C.focal[1] * k}px`;
  }
  place();
  addEventListener('resize', place);
  addEventListener('orientationchange', () => setTimeout(place, 250));

  // slow, uneven blinks (a sleepy evening)
  if (C.eye) {
    const lid = scene.querySelector('.ld-lid');
    const blink = () => {
      lid.classList.add('on');
      setTimeout(() => lid.classList.remove('on'), 260);
      setTimeout(blink, 3200 + Math.random() * 2600);
    };
    setTimeout(blink, 1800);
  }

  window.Loader = {
    // never just a flash: the screen stays at least this long even when everything comes from the cache
    minWait: new Promise(r => setTimeout(r, 1500)), // was 2.6 s — too long for a child (13.12.2026)
    progress(p) { flies.forEach((f, i) => f.classList.toggle('on', p >= (i + 1) / flies.length - 0.001)); },
    ready() { flies.forEach(f => f.classList.add('on')); start.classList.add('hop'); },
  };
})();
