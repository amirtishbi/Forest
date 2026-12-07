/* לילה טוב — the "good night" lock screen.
   After a world ends, the picture fades into a dark children's room (moon in the window, a dim night light)
   while the music keeps playing softly. Nothing can be started from it: a parent opens it by holding
   TWO fingers on the moon for 3 seconds. The lock survives closing and reopening the app, and lifts
   by itself at 06:00 the next morning.
   7.12.2026: once the room is in, one shared closing line is heard (menu/audio/narration-7.mp3,
   "כולם כבר נרדמו. נבוא לבקר שוב מחר." — silent until recorded), then the night light goes out slowly.
   The worlds on the shelf stay asleep (dim + 💤) until 06:00 even after a parent opens the lock ('worldsAsleepUntil'). */
// shared by every page (this file loads everywhere): the parents' corner volume, 0–1, default full
window.appVolume = () => { try { const v = parseFloat(localStorage.getItem('appVolume')); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; } catch (e) { return 1; } };

(() => {
  const KEY = 'nightLockUntil', SLEEP = 'worldsAsleepUntil', HOLD = 3, MORNING = 6;
  const base = (document.currentScript && document.currentScript.src.replace(/js\/nightlock\.js.*$/, '')) || './';

  const until = () => { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } };
  const isLocked = () => until() > Date.now();
  const nextMorning = () => {
    const d = new Date(); d.setHours(MORNING, 0, 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  };
  const lock = () => { try { const m = String(nextMorning()); localStorage.setItem(KEY, m); localStorage.setItem(SLEEP, m); } catch (e) {} };
  const clear = () => { try { localStorage.removeItem(KEY); } catch (e) {} };
  if (/[?&]unlock\b/.test(location.search)) { clear(); try { localStorage.removeItem(SLEEP); } catch (e) {} } // dev escape hatch

  const CSS = `
  #nightLock { position: fixed; inset: 0; z-index: 100; overflow: hidden; touch-action: none; -webkit-user-select: none; user-select: none;
    background: #0b0a1f; color: #fff4e6; opacity: 0; transition: opacity var(--fade, 8s) ease-in-out;
    font-family: "Varela Round", "Rubik", "Assistant", system-ui, -apple-system, "Segoe UI", Arial, sans-serif; }
  #nightLock.on { opacity: 1; }
  #nightLock .nl-wall { position: absolute; inset: 0; background: url(${base}menu/room-wall.webp) center / cover no-repeat; filter: brightness(.32) saturate(.8); }
  #nightLock .nl-shade { position: absolute; inset: 0; background: radial-gradient(ellipse at 30% 25%, rgba(60,70,140,.10), rgba(6,5,20,.55) 70%); }
  #nightLock .nl-win { position: absolute; top: 50%; left: 50%; width: 30vmin; height: 47.5vmin; transform: translate(-50%, -58%);
    background: url(${base}menu/room-window.webp) center / contain no-repeat; filter: brightness(.9) drop-shadow(0 0 7vmin rgba(160,180,255,.28));
    animation: nlMoon 7s ease-in-out infinite alternate; }
  #nightLock .nl-ring { position: absolute; top: 50%; left: 50%; width: 46vmin; height: 46vmin; transform: translate(-50%, calc(-50% - 3.8vmin)) rotate(-90deg); pointer-events: none; opacity: 0; transition: opacity .4s; }
  #nightLock .nl-ring.show { opacity: 1; }
  /* a very faint dashed ring around the moon: a quiet hint for parents, it slowly breathes */
  #nightLock .nl-hint { position: absolute; top: 50%; left: 50%; width: 40vmin; height: 40vmin; margin: calc(-20vmin - 3.8vmin) 0 0 -20vmin; border-radius: 50%; pointer-events: none;
    border: 1px dashed rgba(255,243,209,.35); animation: nlHint 6s ease-in-out infinite; transition: opacity .4s; }
  #nightLock .nl-ring.show ~ .nl-hint { opacity: 0 !important; animation: none; }
  #nightLock .nl-ring circle { fill: none; stroke-linecap: round; }
  #nightLock .nl-ring .nl-bg { stroke: rgba(255,244,230,.12); stroke-width: 1.2; }
  #nightLock .nl-ring .nl-fg { stroke: #ffe2b4; stroke-width: 1.6; stroke-dasharray: 100; stroke-dashoffset: 100; filter: drop-shadow(0 0 1.5px rgba(255,226,180,.9)); }
  #nightLock .nl-lamp { position: absolute; bottom: 7vmin; right: max(7vmin, env(safe-area-inset-right)); width: 13vmin; height: 12vmin;
    background: url(${base}menu/room-lamp.webp) center / contain no-repeat; filter: brightness(.55); }
  #nightLock .nl-lamp::before { content: ""; position: absolute; left: 50%; top: 40%; width: 2vmin; height: 2vmin; margin: -1vmin; border-radius: 50%; z-index: -1;
    box-shadow: 0 0 12vmin 6vmin rgba(255,180,110,.13); animation: nlLamp 8s ease-in-out infinite alternate; }
  #nightLock .nl-gn { position: absolute; left: 0; right: 0; bottom: 15vmin; margin: 0; text-align: center; font-size: 7vmin; font-weight: 600; opacity: .55;
    text-shadow: 0 0 6vmin rgba(255,210,170,.45); }
  #nightLock .nl-par { position: absolute; left: 0; right: 0; bottom: max(3vmin, env(safe-area-inset-bottom)); margin: 0; text-align: center; font-size: max(11px, 2.4vmin); opacity: .22; }
  #nightLock .nl-st { position: absolute; width: .7vmin; height: .7vmin; border-radius: 50%; background: #fff3d8; box-shadow: 0 0 1.2vmin #fff3d8; animation: nlTw 4s ease-in-out infinite alternate; }
  #nightLock .nl-dot { position: absolute; width: 9vmin; height: 9vmin; margin: -4.5vmin 0 0 -4.5vmin; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle, rgba(255,236,200,.35), rgba(255,236,200,0) 70%); animation: nlDot 1.6s ease-out forwards; }
  /* the night light goes out slowly after the closing line */
  #nightLock .nl-lamp, #nightLock .nl-lamp::before { transition: filter 7s ease, opacity 7s ease; }
  #nightLock.lamp-off .nl-lamp { filter: brightness(.14); }
  #nightLock.lamp-off .nl-lamp::before { opacity: 0; animation: none; }
  #nightLock.wake .nl-wall { filter: brightness(.6); transition: filter 1.2s; }
  @keyframes nlMoon { to { filter: brightness(1) drop-shadow(0 0 10vmin rgba(170,190,255,.4)); } }
  @keyframes nlLamp { to { box-shadow: 0 0 15vmin 7vmin rgba(255,180,110,.2); } }
  @keyframes nlTw { from { opacity: .15; } to { opacity: .8; } }
  @keyframes nlHint { 0%, 100% { opacity: .2; transform: scale(.97); } 50% { opacity: .45; transform: scale(1.03); } }
  @keyframes nlDot { from { opacity: 1; transform: scale(.4); } to { opacity: 0; transform: scale(1.3); } }
  @media (orientation: portrait) { #nightLock .nl-win { width: 38vmin; height: 60vmin; } #nightLock .nl-ring { width: 58vmin; height: 58vmin; transform: translate(-50%, calc(-50% - 4.8vmin)) rotate(-90deg); } #nightLock .nl-hint { width: 50vmin; height: 50vmin; margin: calc(-25vmin - 4.8vmin) 0 0 -25vmin; } }
  @media (prefers-reduced-motion: reduce) { #nightLock .nl-win, #nightLock .nl-lamp::before, #nightLock .nl-st, #nightLock .nl-hint { animation: none; } }`;

  let el = null, onOpen = null;

  function build() {
    if (el) return el;
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    el = document.createElement('div'); el.id = 'nightLock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', window.tr ? tr('לילה טוב') : 'לילה טוב');
    el.innerHTML = `<div class="nl-wall"></div><div class="nl-shade"></div>
      <div class="nl-win" id="nlMoon" aria-label="${window.tr ? tr('להורים: שתי אצבעות על הירח') : 'להורים: שתי אצבעות על הירח'}"></div>
      <svg class="nl-ring" viewBox="0 0 40 40" aria-hidden="true"><circle class="nl-bg" cx="20" cy="20" r="18" pathLength="100"/><circle class="nl-fg" cx="20" cy="20" r="18" pathLength="100"/></svg>
      <div class="nl-hint" aria-hidden="true"></div>
      <div class="nl-lamp" aria-hidden="true"></div>
      <p class="nl-gn">${window.tr ? tr('לילה טוב') : 'לילה טוב'}</p>
      <p class="nl-par">${window.tr ? tr('להורים: שתי אצבעות על הירח') : 'להורים: שתי אצבעות על הירח'}</p>`;
    // a few quiet stars on the wall
    for (let i = 0; i < 14; i++) {
      const st = document.createElement('span'); st.className = 'nl-st';
      st.style.left = (6 + Math.random() * 88) + '%'; st.style.top = (4 + Math.random() * 55) + '%';
      st.style.animationDelay = (-Math.random() * 4).toFixed(2) + 's'; st.style.animationDuration = (3 + Math.random() * 3).toFixed(2) + 's';
      el.appendChild(st);
    }
    document.body.appendChild(el);
    bindUnlock();
    return el;
  }

  function bindUnlock() {
    const moon = el.querySelector('#nlMoon'), ring = el.querySelector('.nl-ring'), fg = ring.querySelector('.nl-fg');
    const pts = new Map(); let t0 = 0, raf = 0, done = false;
    const onMoon = (x, y) => {
      const r = moon.getBoundingClientRect(), pad = Math.min(r.width, r.height) * 0.35;
      return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
    };
    const count = () => [...pts.values()].filter(p => onMoon(p.x, p.y)).length;
    const reset = () => { cancelAnimationFrame(raf); raf = 0; t0 = 0; ring.classList.remove('show'); fg.style.strokeDashoffset = 100; };
    const tick = ts => {
      if (count() < 2) { reset(); return; }
      if (!t0) t0 = ts;
      const k = Math.min(1, (ts - t0) / (HOLD * 1000));
      fg.style.strokeDashoffset = (100 * (1 - k)).toFixed(1);
      if (k >= 1) { open(); return; }
      raf = requestAnimationFrame(tick);
    };
    el.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // any single touch only gets a soft glow, nothing starts
      if (pts.size === 1) { const d = document.createElement('span'); d.className = 'nl-dot'; d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; el.appendChild(d); setTimeout(() => d.remove(), 1700); }
      if (count() >= 2 && !raf) { ring.classList.add('show'); raf = requestAnimationFrame(tick); }
      e.preventDefault();
    });
    el.addEventListener('pointermove', e => { if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    const up = e => { pts.delete(e.pointerId); if (count() < 2) reset(); };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, up));
    el.addEventListener('contextmenu', e => e.preventDefault());
    function open() {
      if (done) return; done = true;
      cancelAnimationFrame(raf);
      clear();
      el.classList.add('wake');
      const cb = onOpen;
      if (cb) cb(); else location.href = base;
    }
  }

  /** fade the world into the locked good-night room (fadeSec of crossfade) */
  function show(fadeSec = 8, opts = {}) {
    lock();
    onOpen = opts.onOpen || null;
    build();
    el.style.setProperty('--fade', fadeSec + 's');
    if (fadeSec <= 0) { el.classList.add('lamp-off'); el.style.transition = 'none'; el.classList.add('on'); void el.offsetWidth; el.style.transition = ''; }
    else requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  }

  /** remove the overlay (used on the shelf after unlocking) */
  function hide(fadeSec = 1.5) {
    if (!el) return;
    const node = el; el = null;
    node.style.setProperty('--fade', fadeSec + 's');
    node.classList.remove('on');
    setTimeout(() => node.remove(), fadeSec * 1000 + 50);
  }

  /** a world has ended: music carries on softly while everything fades into the locked room */
  function fromWorld(audio, fadeSec = 8) {
    if (el) return;
    if (audio && audio.toNightMusic) audio.toNightMusic(fadeSec);
    // the shared closing line, once the room is in; then the night light goes out
    const bye = new Audio(base + 'menu/audio/' + (window.EN ? 'en/' : '') + 'narration-7.mp3'); bye.preload = 'auto';
    const lampOut = () => { if (el) el.classList.add('lamp-off'); };
    let lampTimer = 0;
    setTimeout(() => {
      if (!el) return;
      bye.volume = 0.9 * appVolume();
      bye.onended = () => { clearTimeout(lampTimer); lampTimer = setTimeout(lampOut, 1500); };
      bye.play().catch(() => { clearTimeout(lampTimer); lampTimer = setTimeout(lampOut, 3000); });
      lampTimer = setTimeout(lampOut, 7000); // no file yet / blocked: the light still goes out
    }, (fadeSec + 1.5) * 1000);
    show(fadeSec, { onOpen: () => {
      try { bye.pause(); } catch (e) {}
      if (audio && audio.fadeOutAll) audio.fadeOutAll(1);
      setTimeout(() => { location.href = base; }, 1100);
    } });
  }

  window.NightLock = { isLocked, show, hide, clear, fromWorld, get active() { return !!el && el.classList.contains('on'); } };

  // opening any page while it is still night → straight back into the locked room
  if (isLocked()) {
    const go = () => show(0, { onOpen: window.nightLockOnOpen || (() => { location.href = base; }) });
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }
})();
