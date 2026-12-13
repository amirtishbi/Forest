'use strict';
/* ============================================================
   Entities — every character / object has its own draw()
   so self-made PNG sprites can replace it later (see SPR).
   Colours are "day" colours; w.col() tints them per phase.
   ============================================================ */

/* ---------- optional sprite hook ----------
   Put PNGs in assets/img/ and list their names in
   assets/img/sprites.json, e.g. ["bird","bird-sleep","oak"].
   Nothing is requested unless that file exists.            */
const SPR = {
  img: {},
  /** loads every sprite and resolves once ALL are decoded; onStart(total) / onFile() drive the progress bar */
  load(base = 'assets/img/', onStart, onFile) {
    return fetch(base + 'sprites.json')
      .then(r => (r.ok ? r.json() : []))
      .then(names => {
        names = names || [];
        if (onStart) onStart(names.length);
        return Promise.all(names.map(n => {
          // entries may be "bird" (→ bird.png) or carry their own extension ("oak-full.webp")
          const key = n.replace(/\.(png|webp|jpe?g)$/i, '');
          const im = new Image();
          im.src = base + (key === n ? n + '.png' : n);
          return (im.decode ? im.decode() : new Promise((res, rej) => { im.onload = res; im.onerror = rej; }))
            .then(() => this.keep(key, im))
            .catch(() => {})
            .finally(() => onFile && onFile());
        }));
      })
      .catch(() => {});
  },
  has(name) { return !!this.img[name]; },
  /* Painted clips / walk cycles come as one long strip (up to ~13,500 px wide). That is wider than a tablet's
     GPU can hold, so drawing from it re-uploads the whole strip every frame — the lake stuttered at night when
     the duck family dozed off together (7.12.2026). So every strip is cut once, at load, into its own small
     frames (ImageBitmaps), and the big strip is dropped. SPR.img[strip] becomes a tiny stand-in {width,height}. */
  frames: {},
  stripN(key) {
    if (typeof CLIPS !== 'undefined' && CLIPS[key]) return CLIPS[key].n;
    const b = key.endsWith('-walk') && key.slice(0, -5);
    return b && this.walk && this.walk[b] ? this.walk[b].n : 0;
  },
  keep(key, im) {
    const n = this.stripN(key);
    if (!n) { this.img[key] = im; return; }
    return SPR.cutStrip(im, n).then(fr => { this.frames[key] = fr; this.img[key] = { width: im.width, height: im.height, strip: true }; });
  },
  /** one frame of a strip: { src, sx, fw, fh } — a small frame when cut, else the strip itself */
  frameOf(key, sheet, n, i) {
    const fr = this.frames[key];
    if (fr && fr[i]) return { src: fr[i], sx: 0, fw: fr[i].width, fh: fr[i].height };
    return { src: sheet, sx: i * (sheet.width / n), fw: sheet.width / n, fh: sheet.height };
  },
  _tinted: new Map(),
  /** the sprite multiplied by the phase tint (same maths as w.col), cached per tint step */
  // how deep each sprite sinks into the night (1 = same as the drawn parts; higher = darker & bluer)
  selfLit: { 'lantern-lit': true },
  depth: { landscape: 1.6, 'oak-full': 1.7, 'berry-bush': 1.5, 'firefly-bush': 1.5, stone: 1.5, default: 1.3 },
  tinted(name, tint0, lvl = 0) {
    const im = lvl ? this.level(name, lvl) : this.img[name];
    const e = this.depth[name] || this.depth.default;
    const tint = tint0.map(c => 255 * Math.pow(c / 255, e));
    const q = c => Math.round(c / 6) * 6;
    const key = `${name}|${lvl}|${q(tint[0])}|${q(tint[1])}|${q(tint[2])}`;
    let c = this._tinted.get(key);
    if (c) return c;
    if (this._tinted.size > 90) this._tinted.clear();
    c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = `rgb(${q(tint[0])},${q(tint[1])},${q(tint[2])})`;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(im, 0, 0);
    this._tinted.set(key, c);
    return c;
  },
  /** fits the sprite inside the box centred on (cx, cy), keeping its proportions;
      returns false if there is no sprite so the caller draws procedurally */
  draw(ctx, w, name, cx, cy, wd, ht) {
    const im = this.img[name];
    if (!im) return false;
    const k = Math.min(wd / im.width, ht / im.height);
    const dw = im.width * k, dh = im.height * k;
    const lvl = this.pickLevel(ctx, name, dw);
    const src = w && w.tint && !this.selfLit[name] ? this.tinted(name, w.tint, lvl) : this.level(name, lvl);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, cx - dw / 2, cy + ht / 2 - dh, dw, dh); // sits on the bottom of its box
    ctx.restore();
    return true;
  },

  /* ---------- crisp small sprites (4.12.2026) ----------
     The paintings are 512–640 px but a crab or a shell shows at ~60–100 px on a phone. One big
     drawImage step from 640 → 80 px aliases (jagged edges, mushy faces). Each sprite gets a little
     pyramid instead: every level is half the one above, scaled with high-quality smoothing, and the
     small ones get a gentle unsharp mask so painted lines stay clear (still soft, never "digital").
     A draw picks the smallest level that is still ≥ the size on screen. */
  _lv: {},
  level(name, lvl) {
    const im = this.img[name];
    if (!lvl || !im) return im;
    let L = this._lv[name];
    if (!L || L[0] !== im) L = this._lv[name] = [im];
    for (let i = L.length; i <= lvl; i++) {
      const p = L[i - 1], c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(p.width / 2)); c.height = Math.max(1, Math.round(p.height / 2));
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(p, 0, 0, c.width, c.height);
      this.sharpen(g, c.width, c.height, i === 1 ? 0.25 : 0.4);
      L[i] = c;
    }
    return L[lvl];
  },
  /** level for a sprite shown `dw` units wide in the current transform (0 = the full painting) */
  pickLevel(ctx, name, dw) {
    const im = this.img[name];
    if (!im || this.noMip[name]) return 0;
    const t = ctx.getTransform(), px = dw * Math.hypot(t.a, t.b);
    let lvl = 0, wd = im.width;
    while (lvl < 4 && wd / 2 >= px * 1.05 && wd / 2 >= 48) { wd /= 2; lvl++; }
    return lvl;
  },
  noMip: {},
  /** alpha-aware unsharp mask (3×3); transparent neighbours don't darken or brighten the edges */
  sharpen(g, W, H, amt) {
    if (amt <= 0 || W * H > 400000) return;
    let d;
    try { d = g.getImageData(0, 0, W, H); } catch (e) { return; }
    const a = d.data, o = new Uint8ClampedArray(a);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = (y * W + x) * 4;
      if (a[i + 3] < 8) continue;
      let r = 0, gg = 0, b = 0, wsum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + (dy * W + dx) * 4, al = a[j + 3] * (dx || dy ? 1 : 2);
        r += a[j] * al; gg += a[j + 1] * al; b += a[j + 2] * al; wsum += al;
      }
      if (!wsum) continue;
      o[i] = a[i] + amt * (a[i] - r / wsum);
      o[i + 1] = a[i + 1] + amt * (a[i + 1] - gg / wsum);
      o[i + 2] = a[i + 2] + amt * (a[i + 2] - b / wsum);
    }
    d.data.set(o);
    g.putImageData(d, 0, 0);
  },

  /* ---------- the painted sun (shared by every world) ----------
     r = radius of the old drawn disc; warm 0 (golden) … 1 (deep sunset orange-red).
     The rays turn very slowly and the whole sun breathes a little (8 s, like the breathing exercise).
     Returns false without the sprite so the world draws its old disc. */
  _sunC: [],
  sun(ctx, x, y, r, a, warm = 0) {
    const im = this.img.sun;
    if (!im) return false;
    if (a <= 0.005) return true;
    const q = Math.round(clamp(warm) * 12);
    let c = this._sunC[q];
    if (!c) {
      c = document.createElement('canvas');
      c.width = im.width; c.height = im.height;
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(255,96,52,${(q / 12) * 0.42})`;
      g.fillRect(0, 0, c.width, c.height);
      this._sunC[q] = c;
    }
    const t = performance.now() / 1000;
    const k = (r * 2) / (0.73 * im.width) * (1 + 0.025 * Math.sin((t * TAU) / 8));
    ctx.save();
    ctx.globalAlpha *= Math.min(1, a);
    ctx.translate(x, y);
    ctx.rotate(t * 0.02);
    ctx.drawImage(c, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k);
    ctx.restore();
    return true;
  },
  /** sun glow radius multiplier — breathes with the sun */
  sunBreath() { return 1 + 0.07 * Math.sin((performance.now() / 1000) * TAU / 8); },

  /* ---------- the painted helper hand (shared by every world) ----------
     Called inside drawHand after translate/rotate/scale: the fingertip sits at (0, 0), the hand hangs below it. */
  HAND: { tipX: 0.36, tipY: 0.01, h: 84 },
  /** the painted hand with a dark soft outline + shadow, so it reads clearly even on bright sand/snow and inside a glow */
  handOutlined() {
    const im = this.img.hand;
    if (!im) return null;
    if (this._handOut && this._handOut.src === im) return this._handOut;
    const pad = 30, o = 10, W = im.width + pad * 2, Hh = im.height + pad * 2;
    const sil = document.createElement('canvas'); sil.width = W; sil.height = Hh;
    const s = sil.getContext('2d');
    s.drawImage(im, pad, pad);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#4a2a1c'; s.fillRect(0, 0, W, Hh);
    const c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d');
    // soft shadow under the hand
    g.save(); g.filter = 'blur(10px)'; g.globalAlpha = 0.55; g.drawImage(sil, 8, 12); g.restore();
    // outline: the dark silhouette stamped around the edge
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.drawImage(sil, Math.cos(a) * o, Math.sin(a) * o); }
    g.drawImage(im, pad, pad);
    this._handOut = { src: im, c, pad };
    return this._handOut;
  },
  hand(ctx) {
    const o = this.handOutlined();
    if (!o) return false;
    const im = o.src, H = this.HAND, k = H.h / im.height;
    ctx.drawImage(o.c, (-H.tipX * im.width - o.pad) * k, (-H.tipY * im.height - o.pad) * k, o.c.width * k, o.c.height * k);
    this.handShown = { a: ctx.globalAlpha, at: performance.now() }; // the light pass softens the target's glow while the hand shows
    return true;
  },
  /** how visible the helper hand is right now (0…1) */
  handVis() { const h = this.handShown; return h && performance.now() - h.at < 120 ? h.a : 0; },
  /** tap hint (shared by every world): the hand comes from below-right and presses on the EDGE of the target,
      outside its glow, pointing in; each press sends a soft ripple out of the target. */
  tapHint(ctx, pt, vis, t, drawHand) {
    const cyc = (t % 2.4) / 2.4;
    const press = cyc > 0.35 && cyc < 0.6 ? 1 : 0;
    const lift = press ? 0 : 22 * Math.sin(Math.PI * Math.min(1, cyc / 0.35));
    const R = Math.max(26, Math.min(70, pt.r || 40));
    if (cyc > 0.4) {
      const r = (cyc - 0.4) / 0.6;
      ctx.save();
      ctx.strokeStyle = `rgba(255,246,225,${vis * 0.75 * (1 - r)})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, R * 0.5 + r * (R + 30), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // fingertip rests on the ring's lower-right edge; lifting moves it out along the finger
    const ex = pt.x + R * 0.42, ey = pt.y + R * 0.62;
    drawHand(ctx, ex + lift * 0.25, ey + lift, 1, vis, press);
  },
};

/* ---------- living characters: breathing + eyelids (drawn from the painting itself) ---------- */
// eyes in sprite pixels [x, y, rx, ry, lid size]; belly = where the body swells most (0 top … 1 bottom)
const LIVE = {
  hedgehog: { eyes: [[386, 232, 15, 15]], belly: 0.62 },
  bunny: { eyes: [[119, 267, 21, 22, 1.3]], belly: 0.78 },
  bird: { eyes: [[382, 155, 19, 20, 1.42]], belly: 0.62 },
  owl: { eyes: [[133, 188, 61, 61], [333, 186, 61, 61]], belly: 0.68 },
};

/** draws eyelids on g (sprite pixels). map(ex, ey) → {x, y, sx, sy} places each eye after any body deformation.
    Each eye: [x, y, rx, ry, size = 1.1, colour?, from?] — without a colour the fur just above the eye slides down over it;
    with a colour (eyes with nothing painted above them, e.g. on stalks, or a dark cap over a light face) it is a soft fill.
    from = [x, y] in sprite pixels: take the lid's "skin" from there instead of just above the eye (e.g. a shadow sits above it). */
SPR.lids = function (g, src, eyes, lid, w, map) {
  if (lid <= 0.02) return;
  lid = Math.min(lid, 0.9); // fully shut = a soft closed-eye curve along the bottom (not a blank patch of fur)
  for (const [ex, ey, rx, ry, grow = 1.1, col, from] of eyes) {
    const m = map ? map(ex, ey) : { x: ex, y: ey, sx: 1, sy: 1 };
    const X = m.x, Y = m.y, RX = rx * m.sx * grow, RY = ry * m.sy * grow;
    const edge = Y - RY + 2 * RY * Math.min(1, lid);
    g.save();
    g.beginPath(); g.ellipse(X, Y, RX, RY, 0, 0, TAU); g.clip();
    g.beginPath(); g.rect(X - RX - 2, Y - RY - 2, RX * 2 + 4, edge - (Y - RY) + 2); g.clip();
    if (col) {
      // same night tint as the sprite itself (tinted() sinks sprites by depth 1.3), so the lid never glows lighter than the face
      const e = SPR.depth.default, c = w && w.tint ? col.map((v, i) => v * Math.pow(w.tint[i] / 255, e)) : col;
      const gr = g.createLinearGradient(0, Y - RY, 0, edge);
      gr.addColorStop(0, rgba(c.map(v => v * 0.9))); gr.addColorStop(1, rgba(c));
      g.fillStyle = gr; g.fillRect(X - RX - 2, Y - RY - 2, RX * 2 + 4, edge - (Y - RY) + 2);
    } else {
      // the fur just above the eye slides down over it
      const fx = from ? from[0] : ex, fy = from ? from[1] + ry * 2.25 : ey; // same patch size, centred on `from`
      g.drawImage(src, fx - rx * 1.4, fy - ry * 3.4, rx * 2.8, ry * 2.3, X - RX * 1.3, edge - RY * 2.15, RX * 2.6, RY * 2.15);
    }
    g.restore();
    // a soft lash line on the lid's edge
    const c = w && w.tc ? w.tc([70, 46, 38]) : [70, 46, 38];
    const la = 0.85 * clamp((lid - 0.18) / 0.3); // no line while the lid is still above the eye (it read as a frown)
    g.strokeStyle = rgba(c, la);
    g.lineWidth = Math.max(1.2, ry * 0.16);
    g.lineCap = 'round';
    const half = RX * Math.sqrt(Math.max(0, 1 - ((edge - Y) / RY) ** 2)) * 0.95;
    if (half > 1 && la > 0.01) {
      g.beginPath(); g.moveTo(X - half, edge);
      g.quadraticCurveTo(X, edge + RY * (lid > 0.85 ? 0.35 : 0.12), X + half, edge);
      g.stroke();
    }
  }
};

/** like SPR.draw, but the body breathes (v ≈ ±0.03) and the eyes close by `lid` (0 open … 1 closed).
    Built on a small offscreen canvas in sprite pixels, then drawn once (clean with fades / globalAlpha). */
SPR._live = {};
SPR.drawLive = function (ctx, w, name, cx, cy, wd, ht, v = 0, lid = 0) {
  const im0 = this.img[name];
  if (!im0) return false;
  const spec0 = LIVE[name] || { eyes: [], belly: 0.65 };
  const k0 = Math.min(wd / im0.width, ht / im0.height), yb = cy + ht / 2;
  // work on the pyramid level that matches the size on screen (crisp face + eyes), in that level's pixels
  const lvl = this.pickLevel(ctx, name, im0.width * k0);
  const im = this.level(name, lvl), r = im.width / im0.width;
  const spec = lvl ? (spec0._lv || (spec0._lv = {}))[lvl] || (spec0._lv[lvl] = {
    belly: spec0.belly,
    eyes: spec0.eyes.map(([x, y, rx, ry, gr, col, from]) => [x * r, y * r, rx * r, ry * r, gr, col, from && [from[0] * r, from[1] * r]]),
  }) : spec0;
  const iw = im.width, ih = im.height, k = k0 / r;
  const src = w && w.tint && !this.selfLit[name] ? this.tinted(name, w.tint, lvl) : im;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (Math.abs(v) < 0.0005 && lid <= 0.02) { ctx.drawImage(src, cx - (iw * k) / 2, yb - ih * k, iw * k, ih * k); return true; }
  const cw = Math.ceil(iw * 1.12), ch = Math.ceil(ih * 1.06);
  const okey = name + '|' + lvl;
  let off = this._live[okey];
  if (!off) { off = this._live[okey] = document.createElement('canvas'); off.width = cw; off.height = ch; }
  const g = off.getContext('2d');
  g.clearRect(0, 0, cw, ch);
  const sy = 1 + v * 0.55; // the chest rises a little, feet stay on the ground
  const sxAt = t => 1 + v * (0.35 + 0.9 * Math.exp(-(((t - spec.belly) / 0.24) ** 2)));
  const N = 18, sh = ih / N, mid = cw / 2;
  for (let i = 0; i < N; i++) {
    const sx = sxAt((i + 0.5) / N);
    g.drawImage(src, 0, i * sh, iw, sh, mid - (iw * sx) / 2, ch - (ih - i * sh) * sy, iw * sx, sh * sy + 0.8);
  }
  this.lids(g, src, spec.eyes, lid, w, (ex, ey) => {
    const sx = sxAt(ey / ih);
    return { x: mid + (ex - iw / 2) * sx, y: ch - (ih - ey) * sy, sx, sy };
  });
  ctx.drawImage(off, cx - (cw * k) / 2, yb - ch * k, cw * k, ch * k);
  return true;
};

/** the usual awake ↔ asleep cross-fade, alive: the awake picture closes its eyes as sleep comes */
SPR.drawLivePair = function (ctx, w, awake, asleep, cx, cy, wd, ht, sleep, v = 0, lid = 0, wd2, ht2, cx2, cy2) {
  const a0 = ctx.globalAlpha;
  if (sleep < 0.99) { ctx.globalAlpha = a0 * (1 - sleep); this.drawLive(ctx, w, awake, cx, cy, wd, ht, v, Math.max(lid, sleep * 2)); }
  if (sleep > 0.01) { ctx.globalAlpha = a0 * sleep; this.drawLive(ctx, w, asleep, cx2 ?? cx, cy2 ?? cy, wd2 ?? wd, ht2 ?? ht, v); }
  ctx.globalAlpha = a0;
  return true;
};

/** shared evening rhythm for every world: call liveTick(game, dt) in update and spread liveView(game) into view() */
function liveTick(g, dt) {
  g.tired = clamp((g.phaseF - 0.55) / 1.7);
  g.brPh = (g.brPh || 0) + dt * TAU / lerp(3.4, 8, g.dreamAmt > 0.3 ? 1 : g.tired);
  // the breathing exercise: every awake character on screen joins the leader's rhythm right away
  // (world sets g.breathJoin = true while the rest runs, and g.breathLead = -1 out … 1 in)
  g.joinAmt = (g.joinAmt || 0) + ((g.breathJoin ? 1 : 0) - (g.joinAmt || 0)) * (1 - Math.exp(-dt * 2.2));
}
function liveView(g) {
  const tired = g.tired || 0;
  return {
    tired, // characters get sleepier through the evening…
    breath: (off, sleep) => { // …their breathing slows and falls into step with the 4s/4s breath
      const sync = Math.max(tired, sleep || 0);
      const own = lerp(0.012, 0.06, sync) * lerp(Math.sin((g.brPh || 0) + off), Math.sin(g.t * TAU / 8), sync);
      // breathing together with the leader, a little bigger than usual — sleepers keep their own sleepy breath
      const j = (g.joinAmt || 0) * (1 - clamp((sleep || 0) * 2));
      if (j < 0.001) return own;
      const lead = g.breathLead == null ? Math.sin(g.t * TAU / 8) : g.breathLead;
      return lerp(own, 0.075 * lead, j);
    },
  };
}

/* ---------- walk cycles from short AI videos (7.12.2026) ----------
   A horizontal strip "<name>-walk.webp" of n frames; each frame is the sprite's own box padded by m on every side,
   so the frame sits exactly where the sprite sits. Played while the animal travels, cross-faded in and out. */
SPR.walk = {}; // name → { n, m, fps }
/** cut a horizontal strip of n frames into n small images (ImageBitmap, or canvases where that's missing) */
SPR.cutStrip = function (im, n) {
  const fw = im.width / n, fh = im.height, out = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(i * fw), w = Math.round((i + 1) * fw) - x;
    // cut with a canvas from the ALREADY-decoded strip. createImageBitmap(img, crop…) re-decoded the whole strip for
    // every single frame on the main thread — that alone made loading take 15–25 s (13.12.2026)
    out.push(Promise.resolve(SPR.cutCanvas(im, x, w, fh)));
  }
  return Promise.all(out);
};
SPR.cutCanvas = function (im, x, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(im, x, 0, w, h, 0, 0, w, h); return c;
};
/** one reusable scratch canvas per frame size (several clips at once no longer resize a shared one every draw) */
SPR._scratch = {};
SPR.scratch = function (w, h) {
  const k = w + 'x' + h;
  let c = this._scratch[k];
  if (!c) { c = this._scratch[k] = document.createElement('canvas'); c.width = w; c.height = h; }
  return c;
};
SPR.hasWalk = function (name) { return !!(this.walk[name] && this.img[name + '-walk']); };
/** call from update(): keeps o.walkT (seconds walking) and o.walkK (0 = still sprite … 1 = walk frames) */
SPR.walkStep = function (o, on, dt, name) {
  const has = this.hasWalk(name || o.name);
  o.walkT = on ? (o.walkT || 0) + dt : 0;
  o.walkK = clamp((o.walkK || 0) + ((on && has ? 1 : -1) * dt) / 0.25);
  return has;
};
SPR._walkOff = null;
/** draws walk frame (t seconds in) in the same box as SPR.draw/drawLive, with alpha k and the night tint */
SPR.drawWalk = function (ctx, w, name, t, cx, cy, wd, ht, k = 1) {
  const meta = this.walk[name], sheet = this.img[name + '-walk'], im = this.img[name];
  if (!meta || !sheet || !im || k <= 0.01) return false;
  const sc = Math.min(wd / im.width, ht / im.height), dw = im.width * sc, dh = im.height * sc;
  const x0 = cx - dw / 2, y0 = cy + ht / 2 - dh, m = meta.m;
  const i = Math.floor(t * (meta.fps || 12)) % meta.n;
  let { src, sx, fw, fh } = this.frameOf(name + '-walk', sheet, meta.n, i);
  const sheetSrc = src;
  if (w && w.tint) { // tint just this frame (a tinted copy of the whole strip per tint step would eat memory)
    const e = this.depth[name] || this.depth.default;
    const tint = w.tint.map(c => Math.round(255 * Math.pow(c / 255, e)));
    const off = this.scratch(Math.ceil(fw), fh);
    const g = off.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, off.width, fh);
    g.drawImage(sheetSrc, sx, 0, fw, fh, 0, 0, fw, fh);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`; g.fillRect(0, 0, off.width, fh);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(sheetSrc, sx, 0, fw, fh, 0, 0, fw, fh);
    g.globalCompositeOperation = 'source-over';
    src = off; sx = 0;
  }
  ctx.save(); ctx.globalAlpha *= k;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, 0, fw, fh, x0 - m * dw, y0 - m * dh, dw * (1 + 2 * m), dh * (1 + 2 * m));
  ctx.restore();
  return true;
};
/** the still (breathing) sprite cross-faded with the walk frames — drop-in for SPR.drawLivePair */
SPR.drawLivePairWalk = function (ctx, w, o, name, sleepName, cx, cy, wd, ht, s, v, lid) {
  const wk = o.walkK || 0;
  if (wk < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - wk; this.drawLivePair(ctx, w, name, sleepName, cx, cy, wd, ht, s, v, lid); ctx.restore(); }
  if (wk > 0.01) this.drawWalk(ctx, w, name, o.walkT || 0, cx, cy, wd, ht, wk);
  return true;
};

/* ---------- painted one-shot clips from AI video (7.12.2026, "ALL IN": mountain, then forest) ----------
   A strip "<clip>.webp" of n frames in the sprite's own box (padded by m), played once:
   falling asleep (the video's last frame is the sleep painting, so it ends there without a jump),
   or a small action in place that starts and ends on the awake painting (sniff, nibble).
   Made with tools/walksheet.py (LOOP=0:121 STEP=3). */
const CLIPS = {}; // clip name → { base, n, m, fps, sleep? } — each world adds its own
/** start a clip on o (anything with sleep/sleepTarget); returns false when its strip isn't loaded */
/**
 * How long a narration line holds the next step (12.12.2026, Amir: "allow the touch already right at the end of the line,
 * so there's no long pause"). An invitation ('prompt') opens the task PROMPT_EARLY s before the voice ends — the child
 * may touch on the last words. Nothing clashes: an action sound during the voice plays at half level (audio.play), and
 * the next line always waits for this one to end (audio.narrate). Every other line still holds until 1.2 s after it.
 * NEW-SCREEN rule 35 — every world's narrate() goes through this.
 */
const PROMPT_EARLY = 1.5;
function narrHold(v, mode) {
  if (!v) return 0;
  return mode === 'prompt' ? Math.max(v * 0.55, v - PROMPT_EARLY) : v + 1.2;
}
/** the same, by the audio clock — a slow frame rate must not make the child wait longer (the game clock can lag) */
function promptOpen(g) {
  const a = g.audio;
  return !!(a && a.ctx && a.voiceOn && a.voiceOn() && a.voiceEnd - a.ctx.currentTime <= PROMPT_EARLY);
}

function clipStart(o, name, onEnd) {
  if (!CLIPS[name] || !SPR.has(name)) return false;
  o.clip = { name, t: 0, k: o.clip ? o.clip.k : 0, onEnd, ended: false };
  return true;
}
/** fade a running clip out quickly (when the animal is sent somewhere) */
function clipStop(o) { if (o.clip) { o.clip.ended = true; o.clip.fast = true; } }
function clipTick(o, dt) {
  const c = o.clip;
  if (!c) return;
  const C = CLIPS[c.name], dur = C.n / C.fps;
  c.t += dt;
  if (!c.ended && c.t >= dur) {
    c.ended = true;
    if (C.sleep) { o.sleep = 1; o.sleepTarget = 1; } // the last frame is the sleep painting
    if (c.onEnd) c.onEnd(o);
  }
  c.k = clamp(c.k + (c.ended ? -dt / (c.fast ? 0.15 : 0.35) : dt / 0.2));
  if (c.ended && c.k <= 0) o.clip = null;
}
/** draws frame (clip time) in the same box as SPR.draw, alpha k, night tint per frame */
function drawClip(ctx, w, name, t, cx, cy, wd, ht, k) {
  const C = CLIPS[name], sheet = SPR.img[name], im = SPR.img[C.base];
  if (!sheet || !im || k <= 0.01) return;
  const sc = Math.min(wd / im.width, ht / im.height), dw = im.width * sc, dh = im.height * sc;
  const x0 = cx - dw / 2, y0 = cy + ht / 2 - dh, m = C.m;
  const i = Math.min(C.n - 1, Math.floor(t * C.fps));
  let { src, sx, fw, fh } = SPR.frameOf(name, sheet, C.n, i);
  const sheetSrc = src;
  if (w && w.tint) {
    const e = SPR.depth[C.base] || SPR.depth.default;
    const tint = w.tint.map(c => Math.round(255 * Math.pow(c / 255, e)));
    const off = SPR.scratch(Math.ceil(fw), fh);
    const g = off.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, off.width, fh);
    g.drawImage(sheetSrc, sx, 0, fw, fh, 0, 0, fw, fh);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`; g.fillRect(0, 0, off.width, fh);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(sheetSrc, sx, 0, fw, fh, 0, 0, fw, fh);
    g.globalCompositeOperation = 'source-over';
    src = off; sx = 0;
  }
  ctx.save(); ctx.globalAlpha *= k;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, 0, fw, fh, x0 - m * dw, y0 - m * dh, dw * (1 + 2 * m), dh * (1 + 2 * m));
  ctx.restore();
}
/** the usual painting (drawStill) cross-faded with a running clip */
function drawWithClip(ctx, w, o, cx, cy, wd, ht, drawStill) {
  const c = o.clip, k = c ? c.k : 0;
  if (k < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - k; drawStill(); ctx.restore(); }
  if (k > 0.01) drawClip(ctx, w, c.name, c.t, cx, cy, wd, ht, k);
}

/* ---------- the dream camera (7.12.2026): in the dream the view drifts in very slowly toward the sleepers, like the end of a film ----------
   Each world keeps its base view (s0/ox0/oy0, set in resize) and calls camPush(this, dt, focus) right after update().
   It scales s/ox/oy themselves, so taps (dream bubbles) still land where they look. Back to normal quickly if the dream ends. */
const CAM_ZOOM = 0.14, CAM_SEC = 45;
function camPush(g, dt, focus) {
  if (g.s0 == null) return;
  // a real close-up (9.12.2026): the sleeper drifts to the middle of the screen. g.camPlan = { t0, dur | tEnd, zoom, focus?, out? }
  //   in:  from the normal view into the close-up (the dream; the world leaves right as it ends)
  //   out: the opening shot (forest, 9.12.2026) — holds the close-up until t0 is set, then opens to the whole world and clears itself
  if (g.camPlan && (g.camPlan.t0 != null || g.camPlan.out)) {
    const P = g.camPlan, f0 = P.focus || focus, f = typeof f0 === 'function' ? f0() : f0; // focus may follow a moving character
    const len = P.tEnd != null ? P.tEnd - P.t0 : P.dur;
    let k = P.t0 == null ? 0 : ease(clamp((g.t - P.t0) / Math.max(0.1, len)));
    if (P.out) k = 1 - k;
    const z = 1 + P.zoom * k;
    g.s = g.s0 * z;
    const fx = g.ox0 + f.x * g.s0, fy = g.oy0 + f.y * g.s0;                   // where the sleeper is on screen now
    const tx = fx + (g.cw / 2 - fx) * k, ty = fy + (g.ch * 0.55 - fy) * k;    // … slides toward the middle
    g.ox = tx - f.x * g.s; g.oy = ty - f.y * g.s;
    if (P.out && P.t0 != null && g.t >= P.t0 + len) g.camPlan = null;         // opened: back to the normal view
    return;
  }
  g.camK = clamp((g.camK || 0) + ((g.dreamAmt || 0) > 0.5 ? dt / CAM_SEC : -dt / 1.5));
  const z = 1 + CAM_ZOOM * ease(g.camK);
  g.s = g.s0 * z;
  g.ox = g.ox0 + focus.x * g.s0 * (1 - z);
  g.oy = g.oy0 + focus.y * g.s0 * (1 - z);
}

/* ---------- open and close on the same shot (9.12.2026, all worlds - NEW-SCREEN rule 33) ----------
   camOpen in build(): only the main character, close; camOpenGo right after the hello line starts: it opens to the whole world
   as the line ends; camClose at the dream entry: back to the same character, same framing, asleep; camCloseLand each frame:
   once the last line has played (lockAt known), the close-up lands exactly as the world leaves. */
function camOpen(g, zoom, focus) { g.camPlan = { out: true, t0: null, dur: 4, zoom, focus }; }
function camOpenGo(g) { const P = g.camPlan; if (P && P.out && P.t0 == null) { P.t0 = g.t; P.dur = Math.max(4, g.narrUntil - 1.2 - g.t); } }
/**
 * The contagious yawn — INSIDE the closing close-up, in every world (12.12.2026, Amir: "no yawn in the zoom"; "one uniform thing
 * across the worlds"). Not by the clock but by the camera: once the close-up is YAWN_AT of the way in (~1.8–2× zoom, the main
 * character big and the second animal still in the frame), the main character yawns, and `delay` s later the next one catches it.
 * plan: [[character, clipName, delay], …]; call yawnPlan(g, plan) at the dream entry and yawnTick(g) every frame after camPush.
 * Then each falls asleep `napAfter` s after its own yawn (onNap(character)). NEW-SCREEN rule 36.
 */
const YAWN_AT = 0.4, YAWN_SLOW = 0.75; // how far into the close-up; how much the camera slows while they yawn
function yawnPlan(g, plan, napAfter, onNap, at = YAWN_AT) { g.yawns = { plan, napAfter, onNap, at, t0: null }; } // at: a world with a mild close-up can wait longer
/** while they yawn the shot eases over to frame both (the middle between them), then back onto the main character */
function yawnFocus(g, Y, P) {
  const base = P.focus, [a, b] = [Y.plan[0][0], Y.plan[Y.plan.length - 1][0]];
  const end = Y.t0 + Math.max(...Y.plan.map(s => s[2])) + 4.5;
  P.focus = () => {
    const f = typeof base === 'function' ? base() : base;
    const w = ease(clamp((g.t - Y.t0) / 1.5)) * (1 - ease(clamp((g.t - end) / 2.5)));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 30;
    return { x: lerp(f.x, mx, w), y: lerp(f.y, my, w) };
  };
}
function yawnTick(g, dt) {
  const Y = g.yawns, P = g.camPlan;
  if (!Y) return;
  if (Y.t0 == null) {
    if (!P || P.out || P.t0 == null) return;
    const z = (g.s / g.s0 - 1) / P.zoom; // 0 → 1 across the close-up
    if (z < Y.at) return;
    Y.t0 = g.t;
    if (Y.plan.length > 1) yawnFocus(g, Y, P);
  }
  // the camera almost holds still from the first yawn until the last one is over (a painted yawn is ~4.5 s)
  const last = Math.max(...Y.plan.map(s => s[2]));
  if (P && !P.out && P.t0 != null && !P.fixed && g.t < Y.t0 + last + 4.5) { P.t0 += dt * YAWN_SLOW; if (P.tEnd != null) P.tEnd += dt * YAWN_SLOW; }
  for (const step of Y.plan) {
    const [c, clip, delay] = step;
    if (!step.yawned && g.t >= Y.t0 + delay) { step.yawned = g.t; const d = CLIPS[clip]; if (!c.clip && (c.sleep < 0.5 || (d && d.sleep))) clipStart(c, clip); } // a sleeper yawns in its sleep (a clip that starts and ends asleep)
    if (step.yawned && !step.napped && Y.napAfter != null && g.t >= step.yawned + Y.napAfter) { step.napped = true; if (Y.onNap) Y.onNap(c); }
  }
}
/** soft moonlight on whoever is yawning in the close-up (so the yawn reads on a dark night screen) — call in lightParams' extra */
function yawnLight(g, add) {
  if (!g.yawns) return;
  for (const [c] of g.yawns.plan) if (c.clip && /yawn/.test(c.clip.name)) add(c.x, c.y - (c.ht || 90) * 0.55, 300, [210, 222, 255], 0.6 * (c.clip.k || 1));
}
function camClose(g, zoom, focus, estSec) { g.camPlan = { t0: g.t, tEnd: g.t + estSec, zoom, focus }; }
function camCloseLand(g) {
  const P = g.camPlan;
  if (!(g.lockAt > 0 && P && !P.out && !P.fixed)) return;
  P.fixed = true;
  const end = Math.max(g.lockAt, g.t + 2), p = P.tEnd != null ? clamp((g.t - P.t0) / Math.max(0.1, P.tEnd - P.t0)) : 0;
  // keep the shot where it is (no jump when the end moves): same progress now, landing exactly at the new end
  if (p > 0 && p < 1) P.t0 = (g.t - p * end) / (1 - p);
  P.tEnd = end;
}

/** blinking that gets slower and heavier as the evening goes on (tired: 0 sunset … 1 night) */
class Eyes {
  constructor(seed = 0) { this.t = 0; this.next = 1.5 + seed * 1.3; this.b = -1; this.dur = 0.2; this.lid = 0; }
  /** for characters whose update() has no dt/w: ticks from the frame time */
  at(w, k = 1) { const dt = this._last == null ? 0 : clamp(w.t - this._last, 0, 0.1); this._last = w.t; return this.update(dt, (w.tired || 0) * k); }
  update(dt, tired) {
    this.t += dt;
    if (this.b < 0 && this.t > this.next) {
      this.b = 0;
      const long = tired > 0.55 && Math.random() < 0.35; // a slow, sleepy blink now and then
      this.dur = long ? rand(1.4, 2.2) : lerp(0.18, 0.65, tired);
      this.next = this.t + this.dur + rand(2.6, 5) * (1 + tired * 0.9);
    }
    let blink = 0;
    if (this.b >= 0) {
      this.b += dt;
      const p = this.b / this.dur;
      blink = p < 0.4 ? ease(p / 0.4) : p < 0.6 ? 1 : 1 - ease((p - 0.6) / 0.4);
      if (p >= 1) this.b = -1;
    }
    const heavy = 0.42 * ease(clamp(tired)); // lids hang half-closed by night
    this.lid = Math.max(heavy, blink);
    return this.lid;
  }
}

function drawEye(ctx, w, x, y, r, sleep) {
  if (sleep > 0.5) {
    ctx.strokeStyle = w.col([50, 30, 25]);
    ctx.lineWidth = Math.max(1.4, r * 0.65);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y - r * 0.6, r * 1.1, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else {
    ctx.fillStyle = w.col([40, 24, 20]);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (1 - sleep * 1.5), 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(x + r * 0.35, y - r * 0.35, r * 0.35, 0, TAU);
    ctx.fill();
  }
}

function leafPath(ctx, L, W) {
  ctx.beginPath();
  ctx.moveTo(-L, 0);
  ctx.quadraticCurveTo(0, -W, L, 0);
  ctx.quadraticCurveTo(0, W, -L, 0);
}

/* ---------- drag helper: magnetic snap + auto-glide ----------
   opt.travel = { speed, arc } → an animal that finishes the trip by itself:
   the child drags it at least half the way, lets go, and it walks / flies / crawls
   the rest in its own way. Two misses (let go before halfway) → tap mode:
   one touch on the animal and it makes the whole trip on its own. */
/** even spacing along a drawn line (ends kept), so smoothing gives soft round curves, not small kinks */
function resampleLine(pts, step) {
  if (pts.length < 3) return pts.slice();
  const out = [pts[0]]; let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = dist(a.x, a.y, b.x, b.y);
    let d = step - carry;
    while (d <= L) { out.push({ x: lerp(a.x, b.x, d / L), y: lerp(a.y, b.y, d / L) }); d += step; }
    carry = L - (d - step);
  }
  const last = pts[pts.length - 1], o = out[out.length - 1];
  if (dist(o.x, o.y, last.x, last.y) < step * 0.4 && out.length > 1) out.pop();
  out.push(last);
  return out;
}
/* ---------- generous touch (7.12.2026, playtest: tap areas should be bigger) ----------
   If a touch misses what the task expects, it is moved onto the nearest glowing focus mark when it landed
   close enough (≥ 2.2 × the mark's radius, at least 120 units) — so "almost" counts on a phone. */
const TOUCH_REACH = 3, TOUCH_MIN = 170; // 9.12.2026 (Amir: the circles needed too precise a tap) — was 2.2 / 120
function taskDown(task, p) {
  if (task.down(p)) return true;
  const pts = typeof task.focus === 'function' ? task.focus() : null;
  if (!pts || !pts.length) return false;
  let best = null, bd = Infinity;
  for (const f of pts) {
    if (!f || f.x == null) continue;
    const d = dist(p.x, p.y, f.x, f.y);
    if (d < Math.max(TOUCH_MIN, (f.r || 50) * TOUCH_REACH) && d < bd) { bd = d; best = f; }
  }
  return !!best && task.down({ ...p, x: best.x, y: best.y });
}

class Draggable {
  constructor(x, y, tx, ty, opt = {}) {
    this.hx = x; this.hy = y;
    this.x = x; this.y = y;
    this.tx = tx; this.ty = ty;
    this.snap = opt.snap || 150;
    this.hitR = opt.hitR || 60;
    this.onArrive = opt.onArrive;
    this.travel = opt.travel || null;
    this.tether = opt.tether || 0; // >0: the animal stays (almost) home while the finger shows the way, then walks it all
    // path: the child draws the way with a finger (a soft trail of light); on lifting the finger the animal
    // walks/flies/swims along exactly that drawn path (smoothed), joined to the target at the end
    this.path = !!opt.path; if (this.path && !this.tether) this.tether = 22;
    if (this.path) this.hitR *= 1.35; // starting a little beside the animal still draws the way
    // zone(x, y) → {x, y}: where this animal may go (ground / water); the drawn way sticks to it. none = anywhere (flying)
    this.zone = opt.zone || null;
    // mark: what the animal leaves behind on the way — { kind: 'paws' | 'feathers' | 'groove', step, scale, rgb }
    this.mark = opt.mark || null; this.marks = []; this._markAt = null; this._markSide = 1;
    this.maxDur = opt.maxDur || 6; // a long or loopy way is walked a bit faster, never a long wait
    this.trail = []; this.trailA = 0; this.route = null;
    this.fails = 0; this.tk = 0;
    this.state = 'idle'; // idle | drag | glide | travel | return | done
    this.px = x; this.py = y; this.offx = 0; this.offy = 0;
  }
  get done() { return this.state === 'done'; }
  get moving() { return this.state === 'drag' || this.state === 'glide' || this.state === 'return' || this.state === 'travel' || this.state === 'fly'; }
  get travelling() { return this.state === 'travel'; }
  /** after two misses one touch is enough */
  get tapMode() { return !!this.travel && this.fails >= 2; }
  hit(px, py) {
    if (this.state === 'done' || this.state === 'glide' || this.state === 'travel' || this.state === 'rest' || this.state === 'fly') return false;
    if (dist(px, py, this.x, this.y) < this.hitR) { this._tgt = false; return true; }
    // a touch on the glowing target sends it there too — an animal walks, an object floats in (7.12.2026)
    this._tgt = this.state === 'idle' && dist(px, py, this.tx, this.ty) < Math.max(this.snap * 0.8, 95);
    return this._tgt;
  }
  down(px, py) {
    if (this._tgt && !this.travel) { this._tgt = false; this.startFly(); return; }
    if (this.tapMode || this._tgt) { this._tgt = false; this.trail = []; this.startTravel(); return; }
    this.state = 'drag';
    this.offx = this.x - px; this.offy = this.y - py;
    this.px = this.x; this.py = this.y;
    if (this.path) { this.trail = [{ x: this.hx, y: this.hy }]; this.trailA = 1; this.route = null; }
  }
  inZone(x, y) { return this.zone ? this.zone(x, y) : { x, y }; }
  move(px, py) {
    if (this.state !== 'drag') return;
    this.px = px + this.offx; this.py = py + this.offy;
    if (this.path) { // a new trail point every few units, so the drawn way is kept as drawn
      const l = this.trail[this.trail.length - 1];
      const p = this.inZone(this.px, this.py); // the way sticks to the ground / water, but follows the finger's direction
      if (!l || dist(l.x, l.y, p.x, p.y) >= 14) this.trail.push(p);
    }
  }
  up() {
    if (this.state !== 'drag') return;
    const total = dist(this.hx, this.hy, this.tx, this.ty);
    const remain = dist(this.x, this.y, this.tx, this.ty);
    if (this.travel) { // at least half the way (by the finger, not the magnet) → the animal goes on by itself
      // one try is enough (7.12.2026, after the playtest: leading the animal frustrated her): a drawn way that got
      // far enough is walked as drawn; any other try still counts — the animal goes straight to its target by itself
      if (!this.reached(this.px, this.py, total)) { this.trail = []; this.fails++; }
      this.startTravel();
      return;
    }
    // an object: one try is enough too, like showing an animal the way (7.12.2026, Amir: "a success every time").
    // Near the target it glides in; from anywhere else — a short drag, the wrong way, even just a touch —
    // it floats to its place by itself in a soft arc, and never goes back home.
    if (remain < this.snap * 1.15) this.state = 'glide';
    else this.startFly();
  }
  /** an object floats to its place in a soft arc (a little faster from far, never a long wait) */
  startFly() {
    this.state = 'fly'; this.tk = 0;
    this.fx = this.x; this.fy = this.y;
    const L = dist(this.x, this.y, this.tx, this.ty);
    this.tdur = clamp(L / 520, 0.8, 1.5);
    this.farc = Math.min(110, 30 + L * 0.18);
  }
  /** did the finger get the animal far enough? Counts progress along the way, so dropping it right on the
   *  parent — or a little past the target — is a success too (a straight-line distance check called that a miss) */
  reached(px, py, total) {
    const dx = this.tx - this.hx, dy = this.ty - this.hy;
    const along = ((px - this.hx) * dx + (py - this.hy) * dy) / (total * total || 1); // 0 at home, 1 at target
    const side = Math.abs((px - this.hx) * dy - (py - this.hy) * dx) / (total || 1);  // how far off the line
    return dist(px, py, this.tx, this.ty) <= Math.max(total * 0.5, this.snap) || (along >= 0.5 && side < Math.max(total * 0.6, 220));
  }
  startTravel() {
    this.state = 'travel'; this.tk = 0;
    this.fx = this.x; this.fy = this.y;
    this.route = this.path && this.trail.length > 2 ? this.buildRoute() : null;
    if (!this.route) this.trail = [];
    const len = this.route ? this.route.len : dist(this.x, this.y, this.tx, this.ty);
    this.tdur = clamp(len / this.travel.speed, 1.4, Math.max(1.4, this.maxDur));
    this._markAt = null;
    this.tdir = this.tx >= this.x ? 1 : -1;
  }
  /** the drawn trail → a smooth walkable route: starts at the animal, ends exactly on the target */
  buildRoute() {
    let pts = [{ x: this.x, y: this.y }, ...this.trail.slice(1)];
    // cut the trail where it comes closest to the target (a scribble past it is not walked)
    let bi = pts.length - 1, bd = Infinity;
    pts.forEach((p, i) => { const d = dist(p.x, p.y, this.tx, this.ty); if (d < bd) { bd = d; bi = i; } });
    pts = pts.slice(0, bi + 1);
    // little loops and back-and-forth scribbles are not walked: where the line comes back near itself, skip the loop
    for (let i = 0; i < pts.length; i++) {
      for (let j = pts.length - 1; j > i + 3; j--) {
        if (dist(pts[i].x, pts[i].y, pts[j].x, pts[j].y) < 34) { pts.splice(i + 1, j - i - 1); break; }
      }
    }
    const last = pts[pts.length - 1], gap = dist(last.x, last.y, this.tx, this.ty);
    for (let i = 1, n = Math.floor(gap / 30); i <= n; i++) pts.push({ x: lerp(last.x, this.tx, i / (n + 1)), y: lerp(last.y, this.ty, i / (n + 1)) });
    pts.push({ x: this.tx, y: this.ty });
    pts = resampleLine(pts, 38);
    for (let it = 0; it < 3; it++) { // Chaikin: round off the corners of a child's line, keep both ends
      const o = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        o.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      o.push(pts[pts.length - 1]); pts = o;
    }
    if (this.zone) pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : this.inZone(p.x, p.y)));
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
    return { pts, cum, len: cum[cum.length - 1] || 1 };
  }
  /** point on the route at distance s (and the walking direction there) */
  routeAt(s) {
    const { pts, cum } = this.route;
    let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
    const a = pts[i - 1], b = pts[i], f = clamp((s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), 0, 1);
    return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), dx: b.x - a.x };
  }
  /** the way the finger draws: a soft ribbon of warm light, as if painted with a brush of light.
   *  While the animal walks, the ribbon behind it goes out and the animal's own marks stay for a while. */
  drawTrail(ctx, rgb = [255, 178, 70], oy = 0) {
    if (!this.path) return;
    ctx.save(); ctx.translate(0, oy);
    this.drawMarks(ctx);
    if (this.trailA > 0.01) {
      let pts;
      if (this.route) {
        const from = this.state === 'travel' ? this.route.len * smoothWalk(this.tk) + 16 : this.route.len;
        pts = []; const { pts: rp, cum } = this.route;
        for (let i = 0; i < rp.length; i++) if (cum[i] >= from) { if (!pts.length && i > 0) { const q = this.routeAt(from); pts.push(q); } pts.push(rp[i]); }
      } else { // while drawing: round off the corners of the child's line for the eye (the walk is smoothed later)
        pts = resampleLine(this.trail, 30);
        for (let it = 0; it < 3 && pts.length > 2; it++) {
          const o = [pts[0]];
          for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 }); }
          o.push(pts[pts.length - 1]); pts = o;
        }
      }
      if (pts.length >= 2) {
        const A = this.trailA;
        const line = () => { // a smooth line through the midpoints, so the child's line has no corners
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        };
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        // painted over (not added), so the warm light shows on white snow and on a dark night alike
        for (const [w, c, a] of [[46, rgb, 0.12], [24, [255, 196, 110], 0.26], [11, [236, 146, 52], 0.5], [5, [255, 244, 214], 0.95]]) {
          ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${a * A})`; ctx.lineWidth = w; line(); ctx.stroke();
        }
        drawGlow(ctx, pts[pts.length - 1].x, pts[pts.length - 1].y, 26, rgb, 0.6 * A); // the tip glows a little
      }
    }
    ctx.restore();
  }
  /** the animal's own marks: paw prints, a few soft feathers, or a groove in the sand — they stay a few seconds, then fade */
  dropMarks(dt) {
    const m = this.mark;
    this.marks = this.marks.filter(k => (k.t += dt) < 6.5);
    if (!m || this.state !== 'travel') return;
    const step = m.step || 30, lp = this._markAt;
    if (!lp) { this._markAt = { x: this.x, y: this.y }; return; }
    const dx = this.x - lp.x, dy = this.y - lp.y, L = Math.hypot(dx, dy);
    if (L < step) return;
    const s = this._markSide = -this._markSide, ang = Math.atan2(dy, dx);
    const side = m.kind === 'paws' ? (m.spread || 9) * (m.scale || 1) : 0;
    this.marks.push({ x: this.x - dy / L * side * s, y: this.y + dx / L * side * s * 0.5, ang, s, t: 0, x0: lp.x, y0: lp.y, sway: Math.random() * 6 });
    this._markAt = { x: this.x, y: this.y };
  }
  drawMarks(ctx) {
    if (!this.marks.length) return;
    const m = this.mark, sc = m.scale || 1;
    for (const k of this.marks) {
      // appear softly, stay, fade out — and stay faint right under the walker, so they never cover it
      let a = clamp(k.t / 0.35) * clamp((6.5 - k.t) / 1.6);
      if (this.state === 'travel') a *= clamp((dist(k.x, k.y, this.x, this.y) - 22) / 30);
      if (a <= 0.01) continue;
      const c = m.rgb || [92, 64, 38];
      ctx.save();
      if (m.kind === 'paws') { // a soft pad and four toes, pressed into the ground, pointing the way it walked
        ctx.translate(k.x, k.y); ctx.scale(1, 0.55); ctx.rotate(k.ang + Math.PI / 2);
        const paw = (dy, fill) => {
          ctx.fillStyle = fill;
          ctx.beginPath(); ctx.ellipse(0, 3 * sc + dy, 6.5 * sc, 5.5 * sc, 0, 0, Math.PI * 2); ctx.fill();
          for (const tx of [-6.5, -2.2, 2.2, 6.5]) { ctx.beginPath(); ctx.arc(tx * sc, (Math.abs(tx) > 4 ? -4 : -6.5) * sc + dy, 2.3 * sc, 0, Math.PI * 2); ctx.fill(); }
        };
        paw(2.2, `rgba(255,236,200,${0.22 * a})`); // a faint lit rim, so a print shows on dark night ground too
        paw(0, `rgba(${c[0]},${c[1]},${c[2]},${0.58 * a})`);
      } else if (m.kind === 'feathers') { // a small feather that floats down slowly, swaying
        const fall = Math.min(k.t, 4) * 14, sw = Math.sin(k.t * 1.6 + k.sway) * 10;
        ctx.translate(k.x + sw, k.y + 18 + fall); ctx.rotate(Math.sin(k.t * 1.6 + k.sway) * 0.5 + 0.6);
        ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.85 * a})`;
        ctx.beginPath(); ctx.moveTo(0, -10 * sc); ctx.quadraticCurveTo(5.5 * sc, -2 * sc, 0, 10 * sc); ctx.quadraticCurveTo(-5.5 * sc, -2 * sc, 0, -10 * sc); ctx.fill();
        ctx.strokeStyle = `rgba(255,248,232,${0.8 * a})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -9 * sc); ctx.lineTo(0, 12 * sc); ctx.stroke();
      } else if (m.kind === 'groove') { // a soft double line drawn in the sand
        const nx = -Math.sin(k.ang) * 6 * sc, ny = Math.cos(k.ang) * 6 * sc * 0.6;
        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.45 * a})`; ctx.lineWidth = 3.6 * sc; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(k.x0 + nx, k.y0 + ny); ctx.lineTo(k.x + nx, k.y + ny); ctx.moveTo(k.x0 - nx, k.y0 - ny); ctx.lineTo(k.x - nx, k.y - ny); ctx.stroke();
      }
      ctx.restore();
    }
  }
  update(dt) {
    if (this.state === 'done') this.doneT = (this.doneT || 0) + dt; // time since it reached its place (a cover unfolds onto the animal)
    if (this.path) this.dropMarks(dt);
    if (this.path && this.state !== 'drag' && this.state !== 'travel') this.trailA = Math.max(0, this.trailA - dt * 1.5); // a missed or finished way fades
    if (this.state === 'drag') {
      let gx = this.px, gy = this.py;
      const d = dist(gx, gy, this.tx, this.ty);
      if (d < this.snap) { // magnetic pull
        const m = (1 - d / this.snap) * 0.65;
        gx = lerp(gx, this.tx, m); gy = lerp(gy, this.ty, m);
      }
      if (this.tether) { // only a small lean toward the finger: the walk itself starts from home
        const dx = this.px - this.hx, dy = this.py - this.hy, L = Math.hypot(dx, dy) || 1, m = Math.min(this.tether, L * 0.15);
        gx = this.hx + dx / L * m; gy = this.hy + dy / L * m;
      }
      const k = 1 - Math.exp(-dt * 8); // a little floaty, never twitchy
      this.x += (gx - this.x) * k; this.y += (gy - this.y) * k;
    } else if (this.state === 'travel') {
      this.tk = Math.min(1, this.tk + dt / this.tdur);
      if (this.route) { // along the drawn way: soft start and stop, facing where it goes
        const p = this.routeAt(this.route.len * smoothWalk(this.tk));
        this.x = p.x; this.y = p.y;
        if (Math.abs(p.dx) > 1.5) this.tdir = p.dx > 0 ? 1 : -1;
      } else {
        const k = this.travel.arc ? ease(this.tk) : smoothWalk(this.tk);
        this.x = lerp(this.fx, this.tx, k);
        this.y = lerp(this.fy, this.ty, k) - (this.travel.arc || 0) * Math.sin(Math.PI * k);
      }
      if (this.tk >= 1) {
        this.x = this.tx; this.y = this.ty;
        if (Draggable.practice && this.path) { this.state = 'rest'; this.restT = 1.6; this.fails = 0; return; } // practice: never done, back home to try again
        this.state = 'done';
        if (this.onArrive) this.onArrive(false);
      }
    } else if (this.state === 'rest') {
      if ((this.restT -= dt) <= 0) { this.state = 'return'; this.route = null; this.trail = []; }
    } else if (this.state === 'fly') {
      this.tk = Math.min(1, this.tk + dt / this.tdur);
      const k = ease(this.tk);
      this.x = lerp(this.fx, this.tx, k);
      this.y = lerp(this.fy, this.ty, k) - this.farc * Math.sin(Math.PI * k);
      if (this.tk >= 1) {
        this.x = this.tx; this.y = this.ty; this.state = 'done';
        if (this.onArrive) this.onArrive(false);
      }
    } else if (this.state === 'glide') {
      const k = 1 - Math.exp(-dt * 1.7);
      this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k;
      if (dist(this.x, this.y, this.tx, this.ty) < 1.5) {
        this.x = this.tx; this.y = this.ty; this.state = 'done';
        if (this.onArrive) this.onArrive(false);
      }
    } else if (this.state === 'return') {
      const k = 1 - Math.exp(-dt * 2);
      this.x += (this.hx - this.x) * k; this.y += (this.hy - this.y) * k;
      if (dist(this.x, this.y, this.hx, this.hy) < 1.5) { this.x = this.hx; this.y = this.hy; this.state = 'idle'; }
    }
  }
  force() {
    if (this.state === 'done') return;
    this.x = this.tx; this.y = this.ty; this.state = 'done'; this.doneT = 99; // skipped: already tucked in
    if (this.onArrive) this.onArrive(true);
  }
  /** 0→1 over the few seconds after arriving: a blanket / scarf / leaf unfolds gently onto the animal (8.12.2026) */
  get drape() { return this.state === 'done' ? clamp((this.doneT || 0) / DRAPE_SEC) : 0; }
}
const DRAPE_SEC = 1.9;

/** A cover (blanket, leaf, scarf, seaweed) settling onto a sleepy animal — never a jump to its final size
 *  (8.12.2026, Amir; rule 31 in docs/NEW-SCREEN.md). k = drag.drape (0 = just arrived, 1 = tucked in).
 *  Like a parent tucking a child in: it gathers and lifts a little over the animal, then opens out to its full
 *  width while floating down, a soft ripple running through the cloth that fades as it settles.
 *  Call inside the caller's translate/rotate, with sizes already eased from "carried" to "tucked". */
SPR.drawDrape = function (ctx, w, name, cx, cy, wd, ht, k) {
  if (k >= 1) return SPR.draw(ctx, w, name, cx, cy, wd, ht);
  const im = SPR.img[name];
  if (!im) return false;
  const gather = clamp(k / 0.22), open = ease(clamp((k - 0.18) / 0.62));
  const sx = lerp(lerp(1, 0.62, ease(gather)), 1, open);          // folds in a little, then opens out
  const lift = -18 * Math.sin(Math.PI * clamp(k / 0.85));         // rises over the animal, floats down
  const amp = 6 * Math.sin(Math.PI * clamp(k / 0.9)) * (1 - ease(k)); // the cloth ripples, then lies still
  // paint it once (with the world's tint) on a scratch canvas at screen resolution, then lay it down in strips
  const m = ctx.getTransform(), res = clamp(Math.hypot(m.a, m.b), 0.5, 3);
  const pad = 4, cw = Math.ceil((wd + pad * 2) * res), ch = Math.ceil((ht + pad * 2) * res);
  const c = SPR._drapeCv || (SPR._drapeCv = document.createElement('canvas'));
  if (c.width < cw || c.height < ch) { c.width = Math.max(c.width, cw); c.height = Math.max(c.height, ch); }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(res, 0, 0, res, (wd / 2 + pad) * res, (ht / 2 + pad) * res);
  SPR.draw(g, w, name, 0, 0, wd, ht);
  const N = 18, sw = (wd + pad * 2) / N, phase = k * 9;
  ctx.save();
  ctx.translate(cx, cy + lift);
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, dy = Math.sin(u * TAU * 1.1 - phase) * amp * Math.sin(Math.PI * u); // edges stay calmer
    const x0 = -wd / 2 - pad + i * sw;
    ctx.drawImage(c, i * sw * res, 0, Math.min(Math.ceil(sw * res) + 1, cw - i * sw * res), ch, x0 * sx, -ht / 2 - pad + dy, (sw + 0.6) * sx, ht + pad * 2);
  }
  ctx.restore();
  return true;
};
/** walking pace: a soft start and stop, steady in the middle */
function smoothWalk(t) {
  const a = 0.18; // ease-in / ease-out share
  const v = 1 / (1 - a); // top speed so the area is 1
  if (t < a) return 0.5 * v * t * t / a;
  if (t > 1 - a) { const u = 1 - t; return 1 - 0.5 * v * u * u / a; }
  return 0.5 * v * a + v * (t - a);
}

/* ============================================================
   Phase 1 — Sunset
   ============================================================ */
/** a bush that leans softly with the breeze (skewed from its base, more when the wind is up) — 7.12.2026 */
function swayDraw(ctx, w, name, x, y, wd, ht) {
  const sk = (Math.sin(w.t * 0.8 + x * 0.013) * 0.018 + Math.sin(w.t * 1.7 + x * 0.007) * 0.006) * (0.45 + 0.55 * (w.wind || 0));
  ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, sk, 1, 0, 0); ctx.translate(-x, -y);
  SPR.draw(ctx, w, name, x, y - 5, wd, ht);
  ctx.restore();
}

class Sunflower {
  constructor(x, y, h, seed) {
    this.x = x; this.y = y; this.h = h; this.seed = seed;
    this.fold = 0; this.tapped = false;
    this.hx = x; this.hy = y - h;
  }
  hit(px, py) { return !this.tapped && dist(px, py, this.hx, this.hy) < 64; }
  tap() { this.tapped = true; }
  force() { this.tapped = true; this.fold = 1; }
  update(dt, w) {
    this.fold = this.tapped ? Math.min(1, this.fold + dt / 3.2) : Math.max(0, this.fold - dt / 3.2); // closes evenly over ~3 s, so the folding is seen
    const sw = Math.sin(w.t * 0.9 + this.seed * 1.7) * (2 + 3 * w.wind);
    this.hx = this.x + sw;
    this.hy = this.y - this.h + this.fold * 8;
  }
  /** the open painting while it closes (7.12.2026): the petals fold in around the dark centre and the head bows
      toward where the closed bud hangs; the stem stays as it is. Sprite pixels: head centre (113, 117), head above y 235. */
  drawClosing(ctx, w, cx, cy, H, c) {
    const im = SPR.img.sunflower;
    if (!im) return;
    const src = w && w.tint ? SPR.tinted('sunflower', w.tint) : im;
    const k = Math.min(110 / im.width, H / im.height), dw = im.width * k, dh = im.height * k;
    const x0 = cx - dw / 2, y0 = cy + H / 2 - dh, cut = 235, hcx = 113, hcy = 117;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, cut, im.width, im.height - cut, x0, y0 + cut * k, dw, (im.height - cut) * k); // the stem
    ctx.save();
    ctx.translate(x0 + hcx * k + 50 * k * c, y0 + hcy * k - 20 * k * c); // the head moves toward where the closed bud hangs
    ctx.rotate(0.55 * c);
    ctx.scale(1 - 0.65 * c, 1 - 0.45 * c); // petals fold inward
    ctx.drawImage(src, 0, 0, im.width, cut, -hcx * k, -hcy * k, dw, cut * k);
    ctx.restore();
  }
  draw(ctx, w) {
    const { x, y, hx, hy } = this;
    const f = this.fold;
    if (SPR.has('sunflower') && SPR.has('sunflower-close') && CLIPS['sunflower-close']) {
      // the painted closing (AI video open → closed, 7.12.2026): the frame follows the fold, it ends on the closed painting
      const cx = (hx + x) / 2, cy = y + 5 - (this.h + 70) / 2, H = this.h + 70, C = CLIPS['sunflower-close'];
      ctx.save(); ctx.translate(x, y); ctx.rotate((hx - x) * 0.002); ctx.translate(-x, -y);
      if (f <= 0.002) SPR.draw(ctx, w, 'sunflower', cx, cy, 110, H);
      else if (f >= 0.998) SPR.draw(ctx, w, 'sunflower-closed', cx, cy, 110, H);
      else drawClip(ctx, w, 'sunflower-close', f * C.n / C.fps, cx, cy, 110, H, 1);
      ctx.restore();
      return;
    }
    if (SPR.has('sunflower')) { // the head closes slowly: a soft cross-fade and a small bow, no jump (7.12.2026)
      const c = ease(clamp((f - 0.15) / 0.7)), cx = (hx + x) / 2, cy = y + 5 - (this.h + 70) / 2, H = this.h + 70;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.05 * Math.sin(Math.PI * f) + (hx - x) * 0.002); ctx.translate(-x, -y);
      const xf = ease(clamp((c - 0.62) / 0.38)); // the closed bud takes over only once the petals have mostly folded
      if (xf < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - xf; this.drawClosing(ctx, w, cx, cy, H, c); ctx.restore(); }
      if (xf > 0.01) { ctx.save(); ctx.globalAlpha *= xf; SPR.draw(ctx, w, 'sunflower-closed', cx, cy, 110, H); ctx.restore(); }
      ctx.restore();
      return;
    }
    ctx.strokeStyle = w.col([96, 138, 62]);
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (hx - x) * 0.2 + 6, y - this.h * 0.5, hx, hy + 8);
    ctx.stroke();
    ctx.fillStyle = w.col([110, 152, 70]);
    for (const [ox, a] of [[3, -0.6], [-3, Math.PI + 0.6]]) {
      ctx.save(); ctx.translate(x + ox, y - this.h * 0.38); ctx.rotate(a);
      ctx.translate(16, 0); leafPath(ctx, 16, 8); ctx.fill(); ctx.restore();
    }
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(f * 0.3);
    ctx.fillStyle = w.col([118, 70, 38]);
    ctx.beginPath(); ctx.arc(0, 0, 15 * (1 - 0.3 * f), 0, TAU); ctx.fill();
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = lerpAngle((i / n) * TAU, -Math.PI / 2, f * 0.84);
      const L = 34 * (1 - 0.3 * f), r0 = 14 * (1 - 0.5 * f);
      ctx.save(); ctx.rotate(a);
      ctx.fillStyle = w.col(i % 2 ? [255, 198, 66] : [248, 176, 48]);
      ctx.beginPath(); ctx.ellipse(r0 + L / 2, 0, L / 2, 8.5 * (1 - 0.35 * f), 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    if (f > 0.05) { // green sepal cup as it closes
      ctx.fillStyle = w.col([96, 138, 62], f);
      ctx.beginPath(); ctx.ellipse(0, 6, 15, 11, 0, 0, Math.PI); ctx.fill();
    }
    if (f < 0.6) {
      ctx.fillStyle = w.col([170, 110, 50], 1 - f);
      for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(Math.cos(k) * 6, Math.sin(k * 1.7) * 6, 1.6, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }
  drawGlow(ctx, w) {
    const a = 0.38 * (1 - this.fold) * (1 - clamp(w.phaseF));
    drawGlow(ctx, this.hx, this.hy, 85, [255, 205, 90], a);
  }
}

class Nest {
  constructor(x, y) { this.x = x; this.y = y; }
  // the bird sits IN the nest (9.12.2026): the whole nest behind it, only the front rim over its belly (like the basket, rule 30)
  drawBack(ctx, w) {
    if (SPR.has('nest-front')) { SPR.draw(ctx, w, 'nest', this.x, this.y + 8, 100, 50); return; }
    if (SPR.has('nest')) return;
    ctx.fillStyle = w.col([84, 58, 38]);
    ctx.beginPath(); ctx.ellipse(this.x, this.y, 40, 11, 0, 0, TAU); ctx.fill();
  }
  drawFront(ctx, w) {
    const { x, y } = this;
    if (SPR.has('nest-front')) { SPR.draw(ctx, w, 'nest-front', x, y + 8, 100, 50); return; }
    if (SPR.draw(ctx, w, 'nest', x, y + 8, 100, 50)) return;
    ctx.fillStyle = w.col([150, 106, 64]);
    ctx.beginPath(); ctx.ellipse(x, y, 47, 25, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = w.col([112, 78, 48]); ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.ellipse(x, y + 2 + i * 5, 44 - i * 6, 8 + i * 3, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    }
    ctx.strokeStyle = w.col([182, 136, 86]); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y, 46, 9, 0, 0, Math.PI); ctx.stroke();
  }
}

class Bird {
  constructor(x, y, tx, ty, onArrive) {
    this.inNest = false; this.nestT = 0; this.sleep = 0; this.flap = 0; this.eyes = new Eyes(0.3);
    this.drag = new Draggable(x, y, tx, ty, {
      snap: 170, hitR: 64, path: true, travel: { speed: 230, arc: 80 }, mark: { kind: 'feathers', step: 85, scale: 1.7, rgb: [236, 168, 118] }, // flies anywhere; a few feathers float down // flies the rest of the way, in a soft arc
      onArrive: forced => { this.inNest = true; this.nestT = forced ? 10 : 0; this.napped = forced; if (onArrive) onArrive(forced); },
    });
  }
  get pos() { return { x: this.drag.x, y: this.drag.y }; }
  update(dt, w) {
    this.drag.update(dt); SPR.walkStep(this, this.drag.travelling, dt, 'bird');
    if (this.drag.moving) this.flap += dt * (this.drag.travelling ? 22 : 16);
    if (this.inNest) this.nestT += dt;
    // in the nest it fluffs up and falls asleep (painted clip that ends on the sleep painting, 7.12.2026)
    if (this.inNest && !this.napped && this.nestT > 1) { this.napped = true; this.napClip = clipStart(this, 'bird-nap'); }
    clipTick(this, dt);
    const s = (this.inNest && (this.napClip ? this.sleep > 0.99 : this.nestT > 2.5)) || w.dream ? 1 : 0;
    this.sleep += (s - this.sleep) * (1 - Math.exp(-dt * 1.2));
    this.eyes.update(dt, w.tired);
  }
  draw(ctx, w) {
    const d = this.drag, moving = d.moving;
    const bob = moving ? Math.sin(this.flap * 0.5) * 3 : 0;
    const br = 1 + 0.045 * w.breathe * this.sleep;
    const v = moving ? 0 : w.breath(1.1, this.sleep);
    const lid = Math.max(this.eyes.lid, this.sleep * 2);
    if (d.travelling && SPR.has('bird')) { // flying: wing beats = a quick soft squash, the body leans into the flight
      const beat = Math.sin(this.flap);
      ctx.save();
      ctx.translate(d.x, d.y + bob);
      ctx.rotate(d.tdir * (-0.12 + 0.22 * d.tk)); // nose up as it rises, down as it lands
      const wk = this.walkK || 0, sq = 1 - wk; // the painted wing beats replace the squash
      ctx.scale((d.tdir < 0 ? -1 : 1) * (1 + 0.05 * beat * sq), 1 - 0.09 * beat * sq); // always faces where it flies (the drawing faces right)
      if (wk < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - wk; SPR.drawLive(ctx, w, 'bird', 0, 0, 90, 70, 0, lid); ctx.restore(); }
      if (wk > 0.01) SPR.drawWalk(ctx, w, 'bird', this.walkT || 0, 0, 0, 90, 70, wk);
      ctx.restore();
      return;
    }
    const sink = this.inNest ? 14 * ease(clamp(this.nestT / 0.7)) : 0; // it settles down into the nest, not on top of it (7.12.2026)
    if (SPR.has('bird')) { const by = d.y + bob + sink; drawWithClip(ctx, w, this, d.x, by, 90, 70, () => (this.sleep > 0.5 ? SPR.drawLive(ctx, w, 'bird-sleep', d.x, by, 90, 70, v) : SPR.drawLive(ctx, w, 'bird', d.x, by, 90, 70, v, lid))); return; }
    ctx.save();
    ctx.translate(d.x, d.y + bob);
    ctx.scale(br, br);
    ctx.fillStyle = w.col([196, 112, 62]);
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-40, -9); ctx.lineTo(-37, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = w.col([243, 160, 86]);
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 19, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([255, 216, 166]);
    ctx.beginPath(); ctx.ellipse(7, 6, 14, 11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([243, 160, 86]);
    ctx.beginPath(); ctx.arc(16, -14, 13, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([255, 192, 72]);
    ctx.beginPath(); ctx.moveTo(27, -17); ctx.lineTo(38, -12); ctx.lineTo(27, -9); ctx.closePath(); ctx.fill();
    const wa = moving ? Math.sin(this.flap) * 0.7 : 0.1;
    ctx.save(); ctx.translate(-4, -4); ctx.rotate(-wa);
    ctx.fillStyle = w.col([214, 124, 66]);
    ctx.beginPath(); ctx.ellipse(-6, 0, 16, 9, 0.3, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,140,140,0.35)';
    ctx.beginPath(); ctx.arc(22, -8, 3.5, 0, TAU); ctx.fill();
    drawEye(ctx, w, 20, -17, 2.7, this.sleep);
    ctx.restore();
  }
}

class Basket {
  constructor(x, y) { this.x = x; this.y = y; }
  drawBack(ctx, w) {
    const { x, y } = this;
    if (SPR.draw(ctx, w, 'basket', x, y - 5, 110, 80)) return;
    ctx.strokeStyle = w.col([150, 104, 60]); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(x, y - 12, 40, 40, 0, Math.PI, TAU); ctx.stroke();
    ctx.fillStyle = w.col([96, 64, 38]);
    ctx.beginPath(); ctx.ellipse(x, y - 10, 48, 11, 0, 0, TAU); ctx.fill();
  }
  drawFront(ctx, w) {
    const { x, y } = this;
    // the front wall and rim painted again over the berries inside, so they sit IN the basket (7.12.2026)
    if (SPR.has('basket')) { SPR.draw(ctx, w, 'basket-front', x, y - 5, 110, 80); return; }
    ctx.fillStyle = w.col([176, 124, 72]);
    ctx.beginPath();
    ctx.moveTo(x - 48, y - 10); ctx.lineTo(x + 48, y - 10);
    ctx.quadraticCurveTo(x + 44, y + 30, x + 30, y + 32);
    ctx.lineTo(x - 30, y + 32);
    ctx.quadraticCurveTo(x - 44, y + 30, x - 48, y - 10);
    ctx.fill();
    ctx.strokeStyle = w.col([132, 90, 52]); ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const yy = y - 2 + i * 9;
      ctx.beginPath(); ctx.moveTo(x - 46 + i * 3, yy); ctx.lineTo(x + 46 - i * 3, yy); ctx.stroke();
    }
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 13, y - 10); ctx.lineTo(x + i * 10, y + 31); ctx.stroke();
    }
    ctx.strokeStyle = w.col([200, 150, 96]); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(x, y - 10, 48, 10, 0, 0, Math.PI); ctx.stroke();
  }
}

class BerryBush {
  constructor(x, y) { this.x = x; this.y = y; this.blobs = [[-40, 5, 38], [0, -18, 46], [40, 4, 38], [-15, 18, 36], [22, 20, 34]]; }
  draw(ctx, w) {
    if (SPR.has('berry-bush')) { swayDraw(ctx, w, 'berry-bush', this.x, this.y, 190, 140); return; }
    for (const [i, c] of [[0, [62, 98, 52]], [1, [86, 128, 66]]]) {
      ctx.fillStyle = w.col(c);
      for (const [bx, by, r] of this.blobs) {
        ctx.beginPath(); ctx.arc(this.x + bx - i * 4, this.y + by - i * 6, r * (1 - i * 0.2), 0, TAU); ctx.fill();
      }
    }
  }
}

class Berry {
  constructor(x, y, tx, ty, onArrive) {
    this.drag = new Draggable(x, y, tx, ty, { snap: 130, hitR: 52, onArrive: f => { this.landT = f ? 9 : 0; if (onArrive) onArrive(f); } });
    this.ph = Math.random() * TAU; this.landT = 9;
  }
  get placed() { return this.drag.done; }
  /** coming down into the basket: drawn between its back and its front wall, so it drops in behind the rim */
  get inBasket() { const d = this.drag; return d.done || (d.state === 'fly' && d.tk > 0.5) || d.state === 'glide'; }
  update(dt) { this.drag.update(dt); this.landT += dt; }
  draw(ctx, w) {
    const d = this.drag;
    let { x, y } = d;
    // a little smaller inside the basket, so three fit; the size eases down on the way in
    const s = d.done ? 30 : d.state === 'fly' ? 36 - 6 * ease(d.tk) : d.state === 'glide' ? 30 + 6 * clamp(dist(x, y, d.tx, d.ty) / 80) : 36;
    if (this.landT < 0.4) y -= Math.sin(Math.PI * this.landT / 0.4) * 5; // one small bounce as it lands
    if (SPR.draw(ctx, w, 'berry', x, y, s, s)) return;
    ctx.strokeStyle = w.col([80, 110, 50]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 3, y - 19); ctx.stroke();
    ctx.fillStyle = w.col([222, 62, 88]);
    ctx.beginPath(); ctx.arc(x, y, 13, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(x - 4, y - 4, 3.6, 0, TAU); ctx.fill();
  }
  drawGlow(ctx, w) {
    if (this.placed) return;
    const a = 0.45 * (0.75 + 0.25 * Math.sin(w.t * 2 + this.ph)) * (1 - clamp(w.phaseF));
    drawGlow(ctx, this.drag.x, this.drag.y, 44, [255, 120, 150], a);
  }
}

/* ============================================================
   Phase 2 — Twilight
   ============================================================ */
class Hedgehog {
  constructor(x, y) { this.x = x; this.y = y; this.sleep = 0; this.cozy = false; this.eyes = new Eyes(0); }
  get pos() { return { x: this.x, y: this.y }; }
  update(dt, w) {
    // under the leaf blanket it yawns and curls up (painted clip that ends on the sleep painting, 7.12.2026)
    if (this.cozy && !this.napped) { this.napped = true; this.napClip = clipStart(this, 'hedgehog-nap'); }
    clipTick(this, dt);
    const s = (this.cozy && (!this.napClip || this.sleep > 0.99)) || w.dream ? 1 : 0;
    this.sleep += (s - this.sleep) * (1 - Math.exp(-dt * 1));
    this.eyes.update(dt, w.tired);
  }
  draw(ctx, w) {
    const br = 1 + 0.04 * w.breathe * Math.max(this.sleep, 0.3);
    const v = w.breath(0, this.sleep), lid = Math.max(this.eyes.lid, this.sleep * 2);
    if (SPR.has('hedgehog')) { drawWithClip(ctx, w, this, this.x, this.y - 25, 130, 80, () => (this.sleep > 0.5 ? SPR.drawLive(ctx, w, 'hedgehog-sleep', this.x, this.y - 25, 130, 80, v) : SPR.drawLive(ctx, w, 'hedgehog', this.x, this.y - 25, 130, 80, v, lid))); return; }
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(br, br);
    ctx.fillStyle = w.col([92, 66, 48]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (i / 24) * Math.PI;
      const r = i % 2 ? 46 : 57;
      ctx.lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.85);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = w.col([128, 94, 66]);
    ctx.beginPath(); ctx.ellipse(-4, -2, 44, 30, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = w.col([214, 182, 140]);
    ctx.beginPath(); ctx.ellipse(42, -12, 20, 15, -0.15, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(52, -20); ctx.quadraticCurveTo(68, -10, 62, -4); ctx.lineTo(50, -2); ctx.fill();
    ctx.fillStyle = w.col([50, 32, 28]);
    ctx.beginPath(); ctx.arc(63, -7, 3.6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,140,0.35)';
    ctx.beginPath(); ctx.arc(46, -6, 4, 0, TAU); ctx.fill();
    drawEye(ctx, w, 45, -16, 3, this.sleep);
    ctx.fillStyle = w.col([110, 80, 58]);
    ctx.beginPath(); ctx.ellipse(-20, 1, 8, 4, 0, 0, TAU); ctx.ellipse(18, 1, 8, 4, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

class LeafBlanket {
  constructor(x, y, tx, ty, onArrive) {
    this.drag = new Draggable(x, y, tx, ty, { snap: 160, hitR: 75, onArrive });
  }
  update(dt) { this.drag.update(dt); }
  draw(ctx, w) {
    const { x, y } = this.drag;
    const d = this.drag;
    // tucked in: a green leaf drapes over the hedgehog's back only — the sleeping face stays visible
    let rot = d.done ? -0.3 + Math.sin(w.t * TAU / 8) * 0.01 : d.moving ? Math.sin(w.t * 3) * 0.08 : 0.22;
    const k = d.drape;
    if (!d.done) this.rot0 = rot; else if (k < 1) rot = lerp(this.rot0 ?? rot, rot, ease(k)); // unfolds onto it, no jump
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    if (SPR.drawDrape(ctx, w, 'leaf', 0, 0, 136, 43, d.done ? k : 1)) { ctx.restore(); return; }
    const g = ctx.createLinearGradient(-60, 0, 60, 0);
    g.addColorStop(0, w.col([214, 96, 46])); g.addColorStop(1, w.col([242, 176, 70]));
    ctx.fillStyle = g;
    leafPath(ctx, 62, 44); ctx.fill();
    ctx.strokeStyle = w.col([170, 70, 36]); ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-70, 2); ctx.lineTo(58, 0); ctx.stroke();
    ctx.lineWidth = 1.4;
    for (let i = -3; i <= 3; i++) {
      if (!i) continue;
      const vx = i * 14;
      ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx + 14, -24 + Math.abs(i) * 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx + 14, 24 - Math.abs(i) * 3); ctx.stroke();
    }
    ctx.restore();
  }
}

class StepStone {
  constructor(x, y) { this.x = x; this.y = y; }
  draw(ctx, w) {
    if (SPR.draw(ctx, w, 'stone', this.x, this.y, 76, 34)) return;
    ctx.fillStyle = w.col([118, 116, 132]);
    ctx.beginPath(); ctx.ellipse(this.x, this.y + 2, 31, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([160, 158, 172]);
    ctx.beginPath(); ctx.ellipse(this.x - 3, this.y - 2, 26, 8, 0, 0, TAU); ctx.fill();
  }
}

class Bunny {
  constructor(x, y, burrow) {
    this.x = x; this.y = y; this.burrow = burrow;
    this.step = 0; this.hop = null; this.lift = 0;
    this.inBurrow = false; this.burrowT = 0; this.sleep = 0; this.scale = 1; this.eyes = new Eyes(0.7);
  }
  get pos() { return this.inBurrow ? { x: this.burrow.x, y: this.burrow.y - 4 } : { x: this.x, y: this.y - 30 }; }
  get hopping() { return !!this.hop; }
  hopTo(tx, ty, last, onLand) { this.hop = { fx: this.x, fy: this.y, tx, ty, t: 0, dur: last ? 2.4 : 1.9, last, onLand }; }
  force() { this.hop = null; this.x = this.burrow.x; this.y = this.burrow.y; this.step = 4; this.inBurrow = true; this.burrowT = 10; }
  update(dt, w) {
    if (this.hop) {
      const h = this.hop;
      h.t += dt / h.dur;
      const k = Math.min(1, h.t);
      // with the painted hop (7.12.2026): crouch, leap (k 0.17–0.45 — that is when it really travels), land, settle on the new stone
      const P = SPR.hasWalk('bunny'), kl = clamp((k - 0.17) / 0.28), e = P ? ease(kl) : ease(k);
      this.x = lerp(h.fx, h.tx, e); this.y = lerp(h.fy, h.ty, e);
      this.lift = P ? Math.sin(Math.PI * kl) * (h.last ? 16 : 22) : Math.sin(Math.PI * k) * (h.last ? 30 : 42);
      this.scale = h.last ? 1 - clamp((k - 0.6) / 0.4) * 0.35 : 1;
      if (k >= 1) {
        this.lift = 0; this.hop = null; this.step++; this.scale = 1;
        if (h.last) { this.inBurrow = true; this.burrowT = 0; }
        if (h.onLand) h.onLand(h.last);
      }
    }
    SPR.walkStep(this, !!this.hop, dt, 'bunny'); // painted hops (AI video, 7.12.2026)
    if (this.hop && SPR.walk.bunny) this.walkT = Math.min(0.999, this.hop.t) * SPR.walk.bunny.n / 12; // one painted hop, frame by frame along this jump
    if (this.inBurrow) this.burrowT += dt;
    const s = (this.inBurrow && this.burrowT > 1.2) || w.dream ? 1 : 0;
    this.sleep += (s - this.sleep) * (1 - Math.exp(-dt * 1.1));
    this.eyes.update(dt, w.tired);
  }
  draw(ctx, w) {
    if (this.inBurrow) return this.drawBurrow(ctx, w);
    const v = this.hop ? 0 : w.breath(2.3, 0);
    if (SPR.has('bunny')) {
      const wk = this.walkK || 0, sc = this.scale || 1;
      ctx.save(); ctx.translate(this.x, this.y - this.lift); ctx.scale(sc, sc); // it gets smaller on the last hop, into the burrow
      if (wk < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - wk; SPR.drawLive(ctx, w, 'bunny', 0, -40, 90, 100, v, this.eyes.lid); ctx.restore(); }
      if (wk > 0.01) SPR.drawWalk(ctx, w, 'bunny', this.walkT || 0, 0, -40, 90, 100, wk);
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(this.x, this.y + 2, 28 * (1 - this.lift / 90), 7, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(this.x, this.y - this.lift);
    ctx.scale(-this.scale, this.scale * (this.lift > 4 ? 1.05 : 1));
    this._body(ctx, w, 0);
    ctx.restore();
  }
  _body(ctx, w, sleep) {
    ctx.fillStyle = w.col([200, 184, 170]);
    ctx.beginPath(); ctx.ellipse(0, -24, 30, 24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([250, 246, 240]);
    ctx.beginPath(); ctx.arc(-30, -24, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([200, 184, 170]);
    ctx.beginPath(); ctx.arc(24, -44, 17, 0, TAU); ctx.fill();
    for (const [ex, a] of [[16, -0.25], [28, 0.12]]) {
      ctx.save(); ctx.translate(ex, -62); ctx.rotate(a);
      ctx.fillStyle = w.col([200, 184, 170]);
      ctx.beginPath(); ctx.ellipse(0, -14, 6.5, 20, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = w.col([236, 176, 180]);
      ctx.beginPath(); ctx.ellipse(0, -14, 3, 14, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = w.col([230, 140, 150]);
    ctx.beginPath(); ctx.arc(40, -42, 3, 0, TAU); ctx.fill();
    drawEye(ctx, w, 30, -48, 3, sleep);
  }
  drawBurrow(ctx, w) {
    const { x, y } = this.burrow;
    const br = 1 + 0.05 * w.breathe * this.sleep;
    if (SPR.has('bunny-sleep')) {
      // going in (7.12.2026): it lands at the mouth, sinks softly into the burrow while it fades,
      // and only then the curled-up sleeper shows inside — no jump from one drawing to the other
      const t = this.burrowT, go = ease(clamp(t / 1.1)), show = ease(clamp((t - 0.55) / 0.9));
      if (go < 1) {
        ctx.save(); ctx.globalAlpha *= 1 - go;
        const sc = 0.65 * (1 - 0.35 * go);
        ctx.translate(x, y + 6 + 14 * go); ctx.scale(sc, sc); // from where the last hop landed (feet at y + 6), at its size
        SPR.drawLive(ctx, w, 'bunny', 0, -40, 90, 100, 0, this.eyes.lid);
        ctx.restore();
      }
      if (show > 0) { ctx.save(); ctx.globalAlpha *= show; SPR.drawLive(ctx, w, 'bunny-sleep', x, y - 10, 60, 50, w.breath(2.3, 1)); ctx.restore(); }
      return;
    }
    if (!SPR.drawLive(ctx, w, 'bunny-sleep', x, y - 10, 60, 50, w.breath(2.3, 1))) {
      ctx.save();
      ctx.translate(x, y + 2); ctx.scale(br * 0.85, br * 0.85);
      ctx.fillStyle = w.col([200, 184, 170]);
      for (const a of [-1.2, -1.9]) { // ears folded back
        ctx.save(); ctx.rotate(a + Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, -22, 6, 17, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
      ctx.beginPath(); ctx.arc(0, -10, 17, 0, TAU); ctx.fill();
      ctx.fillStyle = w.col([230, 140, 150]);
      ctx.beginPath(); ctx.arc(0, -4, 2.6, 0, TAU); ctx.fill();
      drawEye(ctx, w, -7, -13, 2.8, this.sleep);
      drawEye(ctx, w, 7, -13, 2.8, this.sleep);
      ctx.restore();
    }
    if (!SPR.has('oak-full')) { // front lip of the burrow (the painted tree has its own)
      ctx.fillStyle = w.col([92, 66, 46]);
      ctx.beginPath(); ctx.ellipse(x, y + 8, 40, 11, 0, 0, Math.PI); ctx.fill();
    }
  }
}

class Lantern {
  constructor(x, ay, y, i) {
    this.x = x; this.ay = ay; this.y = y; this.i = i;
    this.on = false; this.lit = 0; this.ph = i * 1.7;
    this.px = x; this.py = y; this.ang = 0;
  }
  hit(px, py) { return !this.on && dist(px, py, this.px, this.py) < 62; }
  force() { this.on = true; this.lit = 1; }
  update(dt, w) {
    this.lit += ((this.on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 0.7));
    this.ang = Math.sin(w.t * 0.8 + this.ph) * 0.05 * w.wind;
    const L = this.y - this.ay;
    this.px = this.x + Math.sin(this.ang) * L;
    this.py = this.ay + Math.cos(this.ang) * L;
  }
  draw(ctx, w) {
    ctx.strokeStyle = w.col([60, 45, 40]); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(this.x, this.ay); ctx.lineTo(this.px, this.py - 20); ctx.stroke();
    ctx.save();
    ctx.translate(this.px, this.py); ctx.rotate(-this.ang);
    if (SPR.draw(ctx, w, this.lit > 0.5 ? 'lantern-lit' : 'lantern', 0, -4, 46, 70)) { ctx.restore(); return; }
    const body = mixRgb(w.tc([118, 88, 62]), [255, 196, 112], this.lit);
    ctx.fillStyle = rgba(body);
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 19, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(mixRgb(w.tc([80, 56, 40]), [220, 140, 70], this.lit)); ctx.lineWidth = 1.2;
    for (const k of [-7, 0, 7]) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(k) + 1, 19, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = w.col([54, 40, 34]);
    ctx.fillRect(-8, -23, 16, 5); ctx.fillRect(-7, 18, 14, 4);
    ctx.strokeStyle = rgba(mixRgb(w.tc([150, 60, 50]), [255, 150, 90], this.lit)); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(0, 32); ctx.stroke();
    ctx.restore();
  }
  drawGlow(ctx, w) {
    if (this.lit < 0.01) return;
    const pulse = 1 + 0.07 * Math.sin(w.t * 1.6 + this.ph);
    drawGlow(ctx, this.px, this.py, 130 * pulse, [255, 168, 78], 0.5 * this.lit);
    drawGlow(ctx, this.px, this.py, 30, [255, 232, 170], 0.85 * this.lit);
  }
}

/* ============================================================
   Phase 3 — Night
   ============================================================ */
class SkyStar {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.on = false; this.lit = 0; this.ph = Math.random() * TAU; }
  hit(px, py) { return !this.on && dist(px, py, this.x, this.y) < 58; }
  force() { this.on = true; this.lit = 1; }
  update(dt) { this.lit += ((this.on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 0.7)); }
  draw(ctx, w) { // additive, in the sky pass
    const vis = clamp((w.phaseF - 1.5) / 0.8);
    if (vis <= 0) return;
    const nb = this.isNext && !this.on ? 0.5 + 0.5 * Math.sin(w.t * 3) : 0; // the next star pulses big and bright
    drawGlow(ctx, this.x, this.y, 12 + nb * 26, [200, 210, 255], (0.35 + nb * 0.55) * vis * (1 - this.lit));
    if (nb) drawGlow(ctx, this.x, this.y, 6, [255, 255, 255], (0.5 + nb * 0.5) * vis);
    if (this.lit < 0.01) return;
    const tw = 0.85 + 0.15 * Math.sin(w.t * 1.7 + this.ph);
    const L = 22 * this.lit * tw;
    drawGlow(ctx, this.x, this.y, 60 * this.lit, [190, 205, 255], 0.55 * this.lit * vis);
    ctx.strokeStyle = `rgba(240,244,255,${0.7 * this.lit * vis})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(this.x - L, this.y); ctx.lineTo(this.x + L, this.y);
    ctx.moveTo(this.x, this.y - L); ctx.lineTo(this.x, this.y + L);
    ctx.stroke();
    drawGlow(ctx, this.x, this.y, 9, [255, 255, 255], this.lit * vis);
  }
}

class FireflyBush {
  constructor(x, y) {
    this.x = x; this.y = y; this.released = false;
    const r = seeded(77);
    this.dots = Array.from({ length: 9 }, () => [r() * 90 - 45, r() * 60 - 40, r() * TAU]);
  }
  hit(px, py) { return !this.released && dist(px, py, this.x, this.y) < 85; }
  draw(ctx, w) {
    if (SPR.has('firefly-bush')) { swayDraw(ctx, w, 'firefly-bush', this.x, this.y, 190, 140); return; }
    const blobs = [[-42, 8, 40], [0, -16, 50], [42, 6, 40], [0, 18, 42]];
    for (const [i, c] of [[0, [52, 86, 62]], [1, [70, 110, 76]]]) {
      ctx.fillStyle = w.col(c);
      for (const [bx, by, r] of blobs) { ctx.beginPath(); ctx.arc(this.x + bx - i * 4, this.y + by - i * 6, r * (1 - i * 0.2), 0, TAU); ctx.fill(); }
    }
  }
  drawGlow(ctx, w) {
    if (this.released) return;
    const vis = clamp((w.phaseF - 1.6) / 0.6);
    for (const [dx, dy, ph] of this.dots) {
      const b = 0.5 + 0.5 * Math.sin(w.t * 1.8 + ph);
      drawGlow(ctx, this.x + dx, this.y + dy, 14, [200, 255, 140], 0.6 * b * vis);
    }
  }
}

class Owl {
  constructor(x, y) { this.x = x; this.y = y; this.lid = 0; this.blinkT = -1; this.sleep = 0; this.eyes = new Eyes(1.4); }
  get pos() { return { x: this.x, y: this.y - 10 }; }
  hit(px, py) { return dist(px, py, this.x, this.y) < 52; }
  /** touched: it fluffs its feathers and blinks (painted clip, 7.12.2026); the old slow blink when there is none */
  blink() {
    if (this.clip || this.blinkT >= 0) return false;
    if (this.sleep < 0.5 && clipStart(this, 'owl-fluff')) return true;
    this.blinkT = 0; return true;
  }
  update(dt, w) {
    clipTick(this, dt);
    let target = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      target = this.blinkT < 1.4 ? 1 : 0;
      if (this.blinkT > 2.8) this.blinkT = -1;
    }
    if (w.dream) target = 1;
    this.lid += (target - this.lid) * (1 - Math.exp(-dt * 3));
    this.sleep += ((w.dream ? 1 : 0) - this.sleep) * (1 - Math.exp(-dt * 1));
    this.eyes.update(dt, w.tired * 0.7); // the owl is a night bird: only a little sleepy
  }
  draw(ctx, w) {
    const vis = clamp((w.phaseF - 0.7) / 0.8);
    if (vis <= 0) return;
    ctx.save();
    ctx.globalAlpha = vis;
    ctx.strokeStyle = w.col([70, 50, 40]); ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(this.x - 60, this.y + 34); ctx.lineTo(this.x + 55, this.y + 30); ctx.stroke();
    const br = 1 + 0.035 * w.breathe * this.sleep;
    const v = w.breath(3.4, this.sleep), lid = Math.max(this.eyes.lid, this.lid * 1.6);
    if (SPR.has('owl')) { drawWithClip(ctx, w, this, this.x, this.y, 75, 85, () => (lid > 0.97 ? SPR.drawLive(ctx, w, 'owl-sleep', this.x, this.y, 75, 85, v) : SPR.drawLive(ctx, w, 'owl', this.x, this.y, 75, 85, v, lid))); ctx.restore(); return; }
    ctx.translate(this.x, this.y); ctx.scale(br, br);
    ctx.fillStyle = w.col([122, 100, 82]);
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 34, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-22, -22); ctx.lineTo(-18, -40); ctx.lineTo(-8, -28); ctx.fill();
    ctx.beginPath(); ctx.moveTo(22, -22); ctx.lineTo(18, -40); ctx.lineTo(8, -28); ctx.fill();
    ctx.fillStyle = w.col([182, 162, 132]);
    ctx.beginPath(); ctx.ellipse(0, 10, 16, 20, 0, 0, TAU); ctx.fill();
    for (const ex of [-10, 10]) {
      const ey = -12;
      ctx.fillStyle = w.col([238, 214, 140]);
      ctx.beginPath(); ctx.arc(ex, ey, 9.5, 0, TAU); ctx.fill();
      ctx.fillStyle = w.col([40, 28, 24]);
      ctx.beginPath(); ctx.arc(ex, ey, 4.5, 0, TAU); ctx.fill();
      if (this.lid > 0.02) {
        ctx.save(); ctx.beginPath(); ctx.arc(ex, ey, 10, 0, TAU); ctx.clip();
        ctx.fillStyle = w.col([122, 100, 82]);
        ctx.fillRect(ex - 11, ey - 11, 22, 22 * this.lid);
        ctx.restore();
        if (this.lid > 0.9) {
          ctx.strokeStyle = w.col([60, 42, 34]); ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(ex, ey - 4, 8, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
        }
      }
    }
    ctx.fillStyle = w.col([220, 170, 80]);
    ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(4, -3); ctx.lineTo(0, 4); ctx.fill();
    ctx.restore();
  }
}

class Mushroom {
  constructor(x, y) { this.x = x; this.y = y; this.pulse = 0; }
  hit(px, py) { return dist(px, py, this.x, this.y - 14) < 46; }
  tap() { this.pulse = 1; }
  update(dt) { this.pulse *= Math.exp(-dt * 0.6); }
  draw(ctx, w) {
    if (SPR.draw(ctx, w, 'mushroom', this.x, this.y - 18, 60, 50)) return;
    ctx.fillStyle = w.col([226, 216, 196]);
    ctx.fillRect(this.x - 6, this.y - 18, 12, 18);
    const cap = mixRgb(w.tc([176, 96, 120]), [120, 230, 215], clamp(w.phaseF - 1.6) * 0.6 + this.pulse * 0.4);
    ctx.fillStyle = rgba(cap);
    ctx.beginPath(); ctx.ellipse(this.x, this.y - 18, 24, 18, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [dx, dy] of [[-10, -26], [6, -30], [12, -22]]) { ctx.beginPath(); ctx.arc(this.x + dx, this.y + dy, 2.6, 0, TAU); ctx.fill(); }
  }
  drawGlow(ctx, w) {
    const base = 0.15 * clamp((w.phaseF - 1.5) / 1);
    drawGlow(ctx, this.x, this.y - 18, 60 + 90 * this.pulse, [110, 255, 220], base + 0.65 * this.pulse);
  }
}

class StreamStone {
  constructor(x, y) { this.x = x; this.y = y; }
  hit(px, py) { return dist(px, py, this.x, this.y) < 44; }
  draw(ctx, w) {
    if (SPR.draw(ctx, w, 'stone', this.x, this.y, 64, 28)) return;
    ctx.fillStyle = w.col([110, 112, 128]);
    ctx.beginPath(); ctx.ellipse(this.x, this.y, 26, 11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = w.col([150, 152, 168]);
    ctx.beginPath(); ctx.ellipse(this.x - 4, this.y - 3, 18, 6, 0, 0, TAU); ctx.fill();
  }
}

/* ============================================================
   Dream Bubble ("חלום של חיה") — floats above a resting animal.
   Tapping never wakes the animal or pops the bubble: one soft
   pentatonic tone + a light ripple drifting up to the sky.
   ============================================================ */
class DreamBubble {
  /** owner: entity with .sleep and .pos; symbol: feather|cloud|hill|moon */
  constructor(owner, symbol, i, dx = 0, dy = -80) {
    this.owner = owner; this.symbol = symbol; this.i = i;
    this.dx = dx; this.dy = dy; this.show = 0; this.wob = 0;
    this.ph = i * 1.9; this.x = 0; this.y = 0; this.r = 30;
  }
  get active() { return this.show > 0.6; }
  hit(px, py) { return this.active && dist(px, py, this.x, this.y) < this.r + 16; }
  tap() { this.wob = 1; }
  update(dt, w) {
    const target = this.owner.sleep > 0.8 ? 1 : 0;
    this.show += (target - this.show) * (1 - Math.exp(-dt * 0.5));
    this.wob *= Math.exp(-dt * 1.4);
    const p = this.owner.pos;
    this.x = p.x + this.dx + Math.sin(w.t * 0.45 + this.ph) * 6;
    this.y = p.y + this.dy - this.show * 10 + Math.sin(w.t * 0.6 + this.ph) * 5;
  }
  draw(ctx, w) { // additive / translucent, drawn above everything
    if (this.show < 0.01) return;
    const a = this.show;
    const p = this.owner.pos;
    const s = 1 + 0.06 * Math.sin(w.t * TAU / 8) + this.wob * 0.12 * Math.sin(w.t * 9);
    const r = this.r * s;
    // little trail bubbles toward the sleeper
    for (let k = 1; k <= 2; k++) {
      const tx = lerp(p.x, this.x, k * 0.3), ty = lerp(p.y - 20, this.y + r, k * 0.33);
      ctx.strokeStyle = `rgba(225,232,255,${0.3 * a})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(tx, ty, 3 + k * 2.5, 0, TAU); ctx.stroke();
    }
    drawGlow(ctx, this.x, this.y, r * 2.2, [180, 195, 255], (0.18 + this.wob * 0.3) * a);
    const g = ctx.createRadialGradient(this.x - r * 0.3, this.y - r * 0.35, r * 0.1, this.x, this.y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.16 * a})`);
    g.addColorStop(0.7, `rgba(200,210,255,${0.06 * a})`);
    g.addColorStop(1, `rgba(220,228,255,${0.22 * a})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(235,240,255,${0.45 * a})`; ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(this.x, this.y, r * 0.75, -2.5, -1.9); ctx.stroke();
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.globalAlpha = a * 0.9;
    this['_' + this.symbol](ctx, w);
    ctx.restore();
  }
  _feather(ctx, w) {
    const t = w.t;
    ctx.translate(Math.sin(t * 0.7) * 4, Math.sin(t * 0.5) * 3);
    ctx.rotate(-0.6 + Math.sin(t * 0.8) * 0.25);
    ctx.fillStyle = 'rgba(255,236,214,0.9)';
    leafPath(ctx, 15, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(210,170,140,0.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-19, 1); ctx.lineTo(14, 0); ctx.stroke();
  }
  _cloud(ctx, w) {
    ctx.fillStyle = 'rgba(232,238,255,0.92)';
    ctx.beginPath();
    ctx.arc(-8, -2, 8, 0, TAU); ctx.arc(3, -6, 10, 0, TAU); ctx.arc(12, -1, 7, 0, TAU);
    ctx.fill();
    ctx.fillRect(-8, -2, 20, 7);
    ctx.strokeStyle = 'rgba(170,200,255,0.85)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const yy = ((w.t * 9 + k * 5) % 14);
      ctx.globalAlpha *= 1;
      ctx.beginPath(); ctx.moveTo(-6 + k * 7, 8 + yy); ctx.lineTo(-7 + k * 7, 11 + yy); ctx.stroke();
    }
  }
  _hill(ctx, w) {
    ctx.fillStyle = 'rgba(160,200,170,0.85)';
    ctx.beginPath(); ctx.moveTo(-20, 12); ctx.quadraticCurveTo(0, -12, 20, 12); ctx.closePath(); ctx.fill();
    for (const [sx, sy, ph] of [[-9, -14, 0], [10, -17, 2], [2, -6, 4]]) {
      drawGlow(ctx, sx, sy, 6 + Math.sin(w.t * 2 + ph) * 1.5, [255, 250, 210], 0.9);
    }
  }
  _moon(ctx, w) {
    ctx.beginPath();
    ctx.rect(-20, -20, 40, 40);
    ctx.arc(6, -4, 10, 0, TAU);
    ctx.clip('evenodd');
    ctx.fillStyle = 'rgba(250,240,200,0.95)';
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  }
}
