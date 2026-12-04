/* מסך הכניסה — החדר עובר מיום ללילה (4.12.2026).
   ציור על קנבס #room מתחת למדף: חדר יום→לילה, שמיים בחלון (שמש שוקעת, ירח, כוכבים), שועל, ניצוצות.
   Room.begin(full, hooks) — full=true: פתיחה מלאה (פעם ראשונה בערב); false: ישר ללילה. */
(() => {
  const cv = document.getElementById('room'), g = cv.getContext('2d');
  const IMG = {};
  const SRC = { day: 'menu/room-day.webp', night: 'menu/room-night.webp', win: 'menu/window.webp',
    sun: 'assets/img/sun.webp', moon: 'assets/img/moon.webp', sit: 'menu/fox-sit.webp', curl: 'menu/fox-curl.webp', closed: 'menu/fox-curl-closed.webp' };
  const load = () => Object.entries(SRC).map(([k, s]) => new Promise(res => { const i = new Image(); i.onload = () => { IMG[k] = i; res(); }; i.onerror = () => res(); i.src = s; }));

  let W = 0, H = 0, DPR = 1, vmin = 1;
  const resize = () => { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; vmin = Math.min(W, H) / 100; cv.width = W * DPR; cv.height = H * DPR; };
  addEventListener('resize', resize); resize();

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = x => .5 - .5 * Math.cos(Math.PI * clamp(x)); // soft sine in/out
  const mix = (a, b, t) => a + (b - a) * t;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const col = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(mix(v, B[i], t))).join(',')})`; };
  const sky3 = (p, d, s, n) => p < .5 ? col(d, s, ease(p * 2)) : col(s, n, ease((p - .5) * 2));

  // state
  let p = 1;                 // 0 = אחר צהריים, 1 = לילה
  let t0 = 0, full = false, hooks = {}, started = false, ready = false;
  let lampSaid = false, wakeIdx = 0, wakeT = 0, foxSleepAt = 0, foxAwakeUntil = 0, blinkAt = 3;
  const sparks = [], motes = [];
  const stars = Array.from({ length: 16 }, (_, i) => ({ x: Math.random(), y: Math.random() * .75, r: .5 + Math.random(), ph: Math.random() * 6, on: .6 + i * .022 }));
  let px = 0, py = 0, tx = 0, ty = 0;
  addEventListener('pointermove', e => { tx = (e.clientX / W - .5); ty = (e.clientY / H - .5); }, { passive: true });

  const rectOf = el => el ? el.getBoundingClientRect() : null;
  const books = () => [...document.querySelectorAll('#shelf .book')];

  const cover = (im, a, ox, oy) => {
    if (!im || a <= 0) return;
    const s = Math.max(W / im.width, H / im.height) * 1.04, w = im.width * s, h = im.height * s;
    g.globalAlpha = a; g.drawImage(im, (W - w) / 2 + ox, (H - h) / 2 + oy, w, h); g.globalAlpha = 1;
  };

  function drawWindow(T) {
    const r = rectOf(document.getElementById('moon')); if (!r) return;
    // glass area inside the painted frame (fractions of the window box)
    const iw = r.width, ih = IMG.win ? iw * IMG.win.height / IMG.win.width : r.height, iy = r.bottom - ih;
    const gx = r.left + iw * .25, gy = iy + ih * .1, gw = iw * .53, gh = ih * .71; // glass of menu/window.webp (+ a little under the frame)
    g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
    const sk = g.createLinearGradient(0, gy, 0, gy + gh);
    sk.addColorStop(0, sky3(p, '#8fbfe3', '#6d5aa3', '#121036'));
    sk.addColorStop(1, sky3(p, '#fde2ad', '#f5976a', '#3a2c6b'));
    g.fillStyle = sk; g.fillRect(gx, gy, gw, gh);
    // stars
    for (const s of stars) {
      const a = clamp((p - s.on) / .15) * (.55 + .45 * Math.sin(T * 1.3 + s.ph));
      if (a <= 0) continue;
      g.fillStyle = `rgba(255,244,214,${a})`; g.beginPath(); g.arc(gx + s.x * gw, gy + s.y * gh, s.r * vmin * .35, 0, 7); g.fill();
    }
    // sun: sinks behind the sill
    const sp = clamp(p / .8);
    if (IMG.sun && sp < 1) {
      const sr = gw * .5, sy = mix(gy + gh * .32, gy + gh + sr * .55, ease(sp));
      g.globalAlpha = 1 - clamp((sp - .85) / .15);
      g.filter = `hue-rotate(${-12 * sp}deg) saturate(${1 + .3 * sp})`;
      g.drawImage(IMG.sun, gx + gw / 2 - sr / 2, sy - sr / 2, sr, sr); g.filter = 'none'; g.globalAlpha = 1;
    }
    // moon: rises, then drifts very slowly
    const mp = clamp((p - .45) / .55);
    if (IMG.moon && mp > 0) {
      const mr = gw * .46, drift = Math.sin(T / 40) * gw * .06;
      const my = mix(gy + gh + mr, gy + gh * .3, ease(mp)) + Math.cos(T / 55) * gh * .02;
      g.globalAlpha = mp; g.drawImage(IMG.moon, gx + gw * .55 - mr / 2 + drift, my - mr / 2, mr, mr); g.globalAlpha = 1;
    }
    g.restore();
    // light from the window into the room (day) / moon glow (night)
    const cx = gx + gw / 2, cy = gy + gh / 2;
    const day = 1 - ease(p / .8);
    if (day > 0) { const L = g.createRadialGradient(cx, cy, 0, cx, cy, W * .7); L.addColorStop(0, `rgba(255,214,150,${.14 * day})`); L.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = L; g.fillRect(0, 0, W, H); }
    if (IMG.win) g.drawImage(IMG.win, r.left, iy, iw, ih);
  }

  function lampGlow(T) {
    const r = rectOf(document.querySelector('.lamp')); if (!r) return;
    const on = ease((p - .58) / .3); if (on <= 0) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height * .4, br = 1 + .06 * Math.sin(T * 2 * Math.PI / 8);
    const L = g.createRadialGradient(cx, cy, 0, cx, cy, 55 * vmin * br);
    L.addColorStop(0, `rgba(255,196,128,${.34 * on})`); L.addColorStop(.4, `rgba(255,170,110,${.12 * on})`); L.addColorStop(1, 'rgba(255,170,110,0)');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = L; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    // a few slow motes floating in the lamp light
    if (on > .9 && motes.length < 10 && Math.random() < .02) motes.push({ x: cx + (Math.random() - .5) * 40 * vmin, y: cy + Math.random() * 30 * vmin, v: .2 + Math.random() * .3, ph: Math.random() * 6, life: 0 });
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]; m.life += 1 / 60; m.y -= m.v * vmin * .05; m.x += Math.sin(T * .6 + m.ph) * vmin * .02;
      const a = Math.sin(Math.PI * clamp(m.life / 9)) * .5; if (m.life > 9) { motes.splice(i, 1); continue; }
      g.fillStyle = `rgba(255,230,180,${a})`; g.beginPath(); g.arc(m.x, m.y, vmin * .35, 0, 7); g.fill();
    }
  }

  function drawFox(T) {
    const bs = books(); if (!bs.length) return;
    const right = Math.max(...bs.map(b => b.getBoundingClientRect().right));
    const plank = rectOf(document.querySelector('.plank')); if (!plank) return;
    const bh = bs[0].getBoundingClientRect().height;
    const base = plank.top + plank.height * .42;           // the fox sits on the plank
    const cx = Math.min(W - 16 * vmin, right + bh * .62);
    const breath = Math.sin(T * 2 * Math.PI / 8);           // 4s in / 4s out
    const k = ease(clamp((p - .7) / .3));                   // sit → curl, slowly
    const draw = (im, a, w, sy) => {
      if (!im || a <= 0) return; const h = im.height * w / im.width;
      g.save(); g.globalAlpha = a; g.translate(cx, base); g.scale(1 - sy * .4, 1 + sy); g.drawImage(im, -w / 2, -h, w, h); g.restore();
    };
    const sitW = bh * .78, curlW = bh * 1.15;
    draw(IMG.sit, 1 - k, sitW, .012 * breath + (k > 0 ? -.05 * Math.sin(Math.PI * k) : 0));
    if (k > 0) {
      const asleep = T > foxSleepAt && T > foxAwakeUntil, blink = T % blinkAt < .16;
      const im = (asleep || (blink && k >= 1)) && IMG.closed ? IMG.closed : IMG.curl;
      draw(im, k, curlW, (k >= 1 ? .03 : .015) * breath);
    }
  }

  function drawSparks() {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.life += 1 / 60; s.x += s.vx; s.y += s.vy; s.vy -= .002 * vmin;
      const a = 1 - s.life / s.max; if (a <= 0) { sparks.splice(i, 1); continue; }
      g.fillStyle = `rgba(255,232,170,${a})`; g.beginPath(); g.arc(s.x, s.y, s.r * a, 0, 7); g.fill();
    }
  }
  const burst = el => {
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 22; i++) sparks.push({ x: r.left + Math.random() * r.width, y: r.top + r.height * (.2 + Math.random() * .8), vx: (Math.random() - .5) * .25 * vmin, vy: -(.1 + Math.random() * .3) * vmin, r: (.3 + Math.random() * .6) * vmin, life: 0, max: 2.2 + Math.random() * 1.2 });
  };

  function update(T) {
    if (!started) return;
    const e = T - t0;
    if (full) p = clamp((e - 2.2) / 10.5);  // ~2s afternoon, then a slow ~10.5s sunset (Amir: smooth and slow)
    if (p > .6 && !lampSaid) { lampSaid = true; hooks.lamp && hooks.lamp(); }
    const bs = books();
    if (p >= 1 && wakeIdx < bs.length && e > wakeT) {
      const b = bs[wakeIdx]; b.classList.add('woke'); if (full) burst(b); hooks.wake && hooks.wake(wakeIdx, wakeIdx === bs.length - 1);
      wakeIdx++; wakeT = e + (full ? 1.5 : 0); // each book's note rings out before the next
      if (wakeIdx === bs.length) { ready = true; document.getElementById('shelf').classList.remove('asleep'); hooks.ready && hooks.ready(); }
    }
  }

  let last = 0;
  function frame(ms) {
    const T = ms / 1000; last = T;
    update(T);
    px += (tx - px) * .04; py += (ty - py) * .04;
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
    const ox = -px * 1.6 * vmin, oy = -py * 1.2 * vmin;
    cover(IMG.day, 1, ox, oy); cover(IMG.night, ease(p), ox, oy);
    drawWindow(T); lampGlow(T); drawSparks(); drawFox(T);
    requestAnimationFrame(frame);
  }

  window.Room = {
    ready: () => ready,
    load: () => load(),
    begin(fullIntro, h) {
      hooks = h || {}; full = !!fullIntro; p = full ? 0 : 1; t0 = last; started = true; wakeT = full ? 0 : 0;
      foxSleepAt = last + (full ? 6 : 0) + 40; blinkAt = 3.3;
      document.documentElement.classList.toggle('room-day', full);
      if (!full) { lampSaid = true; }
    },
    // a book was picked: the fox opens its eyes for a while
    look() { foxAwakeUntil = last + 6; },
    p: () => p,
  };
  requestAnimationFrame(frame);
})();
