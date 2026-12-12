'use strict';
/* ============================================================
   לילה טוב להר — Goodnight Mountain · world 5 on the same engine
   One big, steady mountain; the seasons pass over it through the
   evening: spring → summer (sunset) → autumn (dusk) → winter (night).
   (uses particles.js, audio.js, entities.js helpers: SPR,
   Draggable, SkyStar, DreamBubble, drawGlow …)
   Virtual world 1600 × 900.
   ============================================================ */

const CONFIG = {
  W: 1600, H: 900,
  pauseAfterAction: 4,
  handAgainAfter: 20,
  stepGap: 2.5,
  introDelay: 1.5,
  transitionSec: [12, 12, 22],
  dreamLastLineAfter: 16.5,       // last line ~3s after the dream-entry line ends (it starts 2.2s in); was 30 — a ~17s empty gap (9.12.2026, NEW-SCREEN rule 32)
  nightlightMinutes: 20,
  lockAfterLastLine: 3,
  lockFadeSec: 8,
  breathIn: 4, breathOut: 6,    // be a mountain: in 4s, out 6s
  restCycles: 1,                // rest: one full breath after the line ends (the cue starts with the line)
  holdSec: 3.5,                 // press-and-hold the mountain while the clouds pass
  meltSec: 3,                   // the snow cap melts away
  flowSec: 5,                   // then the meltwater runs from the peak down to the meadow
};

/* 24 narration points (mountain/audio/narration-N.mp3)
    1 פתיחה             2 לפני השלג          3 אחרי השלג + לפני הניצנים   4 עוד ניצן      5 אחרי הניצנים
    6 לפני הלטאה (קיץ)   7 אחרי הלטאה          8 נשימה — להיות הר
    9 מעבר לסתיו + ליטוף הרוח               10 אחרי הרוח
   11 לפני הבלוטים       12 אחרי הבלוטים       13 לפני שמיכת העלים          14 אחרי השמיכה
   15 לפני העננים        16 אחרי העננים        17 גם אצלנו עובר ענן
   18 מעבר לחורף + הדוב  19 אחרי הדוב          20 לפני השלג (ליטוף)        21 אחרי השלג
   22 לפני הכוכבים
   23 כניסה לחלום        24 סיום */
// open and close on the same shot (9.12.2026, NEW-SCREEN rule 33); ?cz= to try another zoom
const CLOSE_ZOOM = +(new URLSearchParams(location.search).get('cz') || 1.7);
const NARRATION = { open: 1, transition: [9, 18, 23], last: 24 };

const HORIZON = 470;     // taps above this count as "sky"
const BG = { x0: -50, w: 1700, y0: -60 }; // the painted mountain (1536 × 1024) in world units
const BK = BG.w / 1536;
const PEAK = { x: 808, y: 136 };
const IX = x => BG.x0 + x * BK, IY = y => BG.y0 + y * BK;
// the meltwater stream (its own painted layer, mountain/img/stream.webp, revealed when the snow melts):
// from the peak down the slope and across the meadow, widening toward the child. Picture px → world units.
const STREAM_W = y => 12 + Math.pow(Math.max(0, y - 250) / 774, 1.6) * 150;   // water width in picture px
const STREAM = [[722, 248], [700, 268], [690, 292], [662, 322], [642, 350], [620, 380], [584, 402], [556, 424],
  [520, 446], [490, 475], [465, 510], [452, 550], [458, 590], [478, 635], [505, 690], [540, 745], [572, 800],
  [600, 860], [628, 930], [655, 1024]].map(([x, y]) => ({ x: IX(x), y: IY(y), w: STREAM_W(y) * BK }));
const STREAM_IMG = { x: 298, y: 190, w: 615, h: 834 };   // where the stream layer sits in the picture

const PAL = [
  { skyTop: '#9c8cc8', skyMid: '#f3b18c', skyBot: '#ffe2b0', tint: [255, 246, 232] },
  { skyTop: '#33296a', skyMid: '#8a5c96', skyBot: '#e7a08a', tint: [204, 170, 196] },
  { skyTop: '#060b2a', skyMid: '#111c4e', skyBot: '#2c3e7c', tint: [126, 140, 202] },
  { skyTop: '#03071c', skyMid: '#0a1440', skyBot: '#1c2a5e', tint: [102, 114, 176] },
].map(p => { const o = {}; for (const k in p) o[k] = Array.isArray(p[k]) ? p[k] : hexRgb(p[k]); return o; });
function getPalette(f) {
  f = clamp(f, 0, 3);
  const i = Math.min(2, Math.floor(f)), t = f - i, A = PAL[i], B = PAL[i + 1], o = {};
  for (const k in A) o[k] = mixRgb(A[k], B[k], t);
  return o;
}
SPR.depth.mountain = 1.5; SPR.depth['mountain-autumn'] = 1.5; SPR.depth.stream = 1.5; SPR.depth['tree-snow'] = 1.3; SPR.depth['cave-snow'] = 1.3; SPR.depth['stream-water'] = 1.5; SPR.depth['mountain-winter'] = 1.3;
SPR.depth.tree = 1.5; SPR.depth['tree-autumn'] = 1.5; SPR.depth.cave = 1.4; SPR.depth.rock = 1.4;

function breathAt(t) { // 0 (out) … 1 (in)
  const L = CONFIG.breathIn + CONFIG.breathOut, c = ((t % L) + L) % L;
  return c < CONFIG.breathIn ? ease(c / CONFIG.breathIn) : 1 - ease((c - CONFIG.breathIn) / CONFIG.breathOut);
}

function drawHand(ctx, x, y, s = 1, a = 1, press = 0) {
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over'; // the hand is painted, never added as light (it washed out to a white blob)
  ctx.translate(x, y);
  ctx.scale(s * (press ? 0.92 : 1), s * (press ? 0.92 : 1));
  ctx.rotate(-0.25);
  ctx.globalAlpha = a;
  if (SPR.hand(ctx)) { ctx.restore(); return; } // painted hand (falls back to the drawn one)
  ctx.fillStyle = 'rgba(255,250,240,0.95)';
  ctx.strokeStyle = 'rgba(120,90,80,0.55)';
  ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
  const rr = (x0, y0, w0, h0, r) => { ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w0, y0, x0 + w0, y0 + h0, r); ctx.arcTo(x0 + w0, y0 + h0, x0, y0 + h0, r); ctx.arcTo(x0, y0 + h0, x0, y0, r); ctx.arcTo(x0, y0, x0 + w0, y0, r); ctx.closePath(); };
  ctx.beginPath(); rr(-7, 0, 14, 36, 7); rr(-8, 24, 40, 34, 12); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-10, 40, 7, 12, -0.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, 30); ctx.lineTo(6, 38); ctx.moveTo(16, 30); ctx.lineTo(16, 38); ctx.moveTo(25, 31); ctx.lineTo(25, 38);
  ctx.stroke();
  ctx.restore();
}

function groundShadow(ctx, w, x, y, rx, ry = 8, a = 0.16) {
  ctx.fillStyle = w.col([90, 80, 60], a);
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

/* dream symbols of this world */
DreamBubble.prototype._acorn = function (ctx, w) { ctx.rotate(Math.sin(w.t * 0.7) * 0.2); SPR.draw(ctx, null, 'acorn', 0, 0, 22, 30); };
DreamBubble.prototype._flower = function (ctx, w) { ctx.rotate(Math.sin(w.t * 0.6) * 0.15); SPR.draw(ctx, null, 'flower', 0, 2, 32, 36); };
DreamBubble.prototype._leaf = function (ctx, w) { ctx.translate(Math.sin(w.t * 0.8) * 3, 0); ctx.rotate(-0.4 + Math.sin(w.t * 0.7) * 0.25); SPR.draw(ctx, null, 'leaf', 0, 0, 28, 32); };

/* ============================================================
   Scene — sky, sun/moon, the mountain through the seasons
   ============================================================ */
class MountainScene {
  constructor() {
    const r = seeded(20261201);
    this.bgStars = Array.from({ length: 170 }, () => ({ x: -500 + r() * 2600, y: -300 + r() * 700, s: 0.6 + r() * 1.6, ph: r() * TAU }));
    this.clouds = [
      { x: 80, y: 150, s: 0.9, v: 6, k: 0 }, { x: 560, y: 70, s: 0.7, v: 5, k: 1 },
      { x: 1350, y: 120, s: 0.85, v: 7, k: 0 }, { x: 1900, y: 210, s: 0.7, v: 6, k: 1 },
    ];
    this.sun = { x: 1265, y: 250, a: 1 };
    // winter, bin by bin: the snow settles where the child strokes the sky
    this.NB = 40; this.SX0 = -100; this.SBW = 1800 / 40;
    this.snowT = new Float32Array(this.NB); this.snow = new Float32Array(this.NB);
    this.flakes = Array.from({ length: 120 }, () => ({ x: r() * 2000 - 200, y: r() * 1000 - 100, s: 0.3 + r() * 0.9, ph: r() * TAU }));
    this.shimmer = [];
  }

  drawSky(ctx, w) {
    const p = w.pal;
    const g = ctx.createLinearGradient(0, -250, 0, 520);
    g.addColorStop(0, rgba(p.skyTop)); g.addColorStop(0.55, rgba(p.skyMid)); g.addColorStop(1, rgba(p.skyBot));
    ctx.fillStyle = g;
    ctx.fillRect(-1500, -3000, 4600, 4200);
  }
  drawBgStars(ctx, w) {
    const vis = clamp((w.phaseF - 1.1) / 1.3) * (1 - 0.6 * w.overcast);
    if (vis <= 0) return;
    for (const s of this.bgStars) {
      const tw = 0.6 + 0.4 * Math.sin(w.t * (0.6 + s.s * 0.4) + s.ph);
      drawGlow(ctx, s.x, s.y, 3 + s.s * 2.5, [220, 228, 255], vis * tw * 0.8);
    }
  }
  drawClouds(ctx, w) {
    const a = 0.85 * (1 - clamp((w.phaseF - 0.9) / 1.6)) + 0.1;
    ctx.save(); ctx.globalAlpha = a;
    for (const c of this.clouds) {
      const x = ((c.x + w.t * c.v + 700) % 2900) - 700;
      const y = c.y + Math.sin(w.t * 0.15 + c.x) * 4;
      const wd = (c.k ? 320 : 290) * c.s;
      SPR.draw(ctx, w, c.k ? 'cloud-2' : 'cloud-1', x, y, wd, wd * 0.6);
    }
    ctx.restore();
  }
  drawSun(ctx, w) {
    if (w.phaseF >= 1.2) { this.sun.a = 0; return; }
    const a = 1 - clamp(w.phaseF / 1.15);
    const sx = this.sun.x, sy = 230 + 90 * w.sunSink + 220 * clamp(w.phaseF);
    this.sun.y = sy; this.sun.a = a;
    const sb = SPR.sunBreath();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, sx, sy, sb * 480, [255, 190, 150], 0.45 * a);
    drawGlow(ctx, sx, sy, sb * 170, [255, 228, 190], 0.7 * a);
    ctx.globalCompositeOperation = 'source-over';
    if (!SPR.sun(ctx, sx, sy, 62, a, clamp(w.phaseF / 1.1))) { // painted sun; old drawn disc as fallback
      const g = ctx.createRadialGradient(sx, sy - 10, 5, sx, sy, 56);
      g.addColorStop(0, `rgba(255,248,226,${a})`); g.addColorStop(1, `rgba(255,190,150,${a})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 52, 0, TAU); ctx.fill();
    }
  }

  /** one season layer of the painting, mirrored to the sides for wide screens */
  layer(ctx, im, a) {
    if (!im || a <= 0.005) return;
    const dh = im.height * (BG.w / im.width);
    ctx.save(); ctx.globalAlpha *= Math.min(1, a);
    ctx.drawImage(im, BG.x0, BG.y0, BG.w, dh);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side < 0 ? BG.x0 : BG.x0 + BG.w * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(im, 0, BG.y0, BG.w, dh);
      ctx.restore();
    }
    ctx.restore();
  }
  snowAt(x) {
    const f = (x - this.SX0) / this.SBW - 0.5, i = Math.floor(f), t = f - i;
    const a = this.snow[clamp(i, 0, this.NB - 1)], b = this.snow[clamp(i + 1, 0, this.NB - 1)];
    return clamp(lerp(a, b, ease(clamp(t))));
  }
  snowLevel() { let s = 0; for (let i = 4; i < 36; i++) s += this.snow[i]; return s / 32; }
  img(w, name) { return SPR.has(name) ? (w.tint ? SPR.tinted(name, w.tint) : SPR.img[name]) : null; }

  /** a soft snow cap on the peak (spring): the winter painting through a round, feathered mask */
  cap(w) {
    const src = this.img(w, 'mountain-winter');
    if (!src) return null;
    const q = w.tint.map(c => Math.round(c / 12)).join(',');
    if (this._cap && this._capKey === q) return this._cap;
    const c = this._cap || (this._cap = document.createElement('canvas'));
    c.width = src.width; c.height = Math.round(src.height * 0.5);
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const gr = g.createRadialGradient(775, 150, 40, 775, 210, 230);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
    this._capKey = q;
    return c;
  }

  drawLand(ctx, w, autumn, capA, flow) {
    const spring = this.img(w, 'mountain'), fall = this.img(w, 'mountain-autumn'), winter = this.img(w, 'mountain-winter');
    if (autumn < 0.995) this.layer(ctx, spring, 1);
    if (autumn > 0.005) this.layer(ctx, fall, autumn);
    this.drawStreamLayer(ctx, w, autumn, flow);
    // spring: the last snow on the peak (melts at the child's touch)
    if (capA > 0.005) {
      const c = this.cap(w);
      if (c) {
        ctx.save(); ctx.globalAlpha = capA;
        // the cap shrinks toward the very top as it melts
        const s = lerp(0.82, 1, capA), cx = IX(775), cy = IY(130);
        ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
        ctx.drawImage(c, BG.x0, BG.y0, BG.w, c.height * BK);
        ctx.restore();
      }
    }
    // winter: the snow settles strip by strip where the child stroked the sky
    const lvl = this.snowLevel();
    if (lvl > 0.995) { this.layer(ctx, winter, 1); return; }
    if (!winter || Math.max(...this.snow) < 0.005) return;
    const iw = winter.width, ih = winter.height, k = BG.w / iw, dh = ih * k, SW = 20;
    ctx.save();
    for (let x = BG.x0; x < BG.x0 + BG.w; x += SW) {
      const a = this.snowAt(x + SW / 2);
      if (a < 0.005) continue;
      ctx.globalAlpha = a;
      const sx = (x - BG.x0) / k;
      ctx.drawImage(winter, sx, 0, SW / k + 0.6, ih, x, BG.y0, SW + 0.6, dh);
    }
    ctx.restore();
    // the mirrored sides follow the snow at the edges
    const edge = Math.min(this.snowAt(BG.x0 + 30), this.snowAt(BG.x0 + BG.w - 30));
    if (edge > 0.005) {
      ctx.save(); ctx.globalAlpha = edge;
      for (const side of [-1, 1]) {
        ctx.save(); ctx.translate(side < 0 ? BG.x0 : BG.x0 + BG.w * 2, 0); ctx.scale(-1, 1);
        ctx.drawImage(winter, 0, BG.y0, BG.w, dh); ctx.restore();
      }
      ctx.restore();
    }
  }

  /** the meltwater stream: with its grassy, pebbly banks in spring, only the water in autumn.
      While it is still flowing (flow < 1) only the part above the water front shows, with a soft edge. */
  drawStreamLayer(ctx, w, autumn, flow) {
    if (!(flow > 0.001)) return;
    const X = IX(STREAM_IMG.x), Y = IY(STREAM_IMG.y), W = STREAM_IMG.w * BK, H = STREAM_IMG.h * BK;
    const parts = [[this.img(w, 'stream'), 1 - autumn], [this.img(w, 'stream-water'), autumn]];
    if (flow >= 1) {
      for (const [im, a] of parts) if (im && a > 0.005) { ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(im, X, Y, W, H); ctx.restore(); }
      return;
    }
    // the water front: everything above it shows, a soft 60px edge below it
    const fy = (this.streamAt(flow).y - Y) / BK, soft = 60;
    const c = this._flowC || (this._flowC = document.createElement('canvas'));
    if (c.width !== STREAM_IMG.w) { c.width = STREAM_IMG.w; c.height = STREAM_IMG.h; }
    const g = c.getContext('2d');
    for (const [im, a] of parts) {
      if (!im || a <= 0.005) continue;
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height);
      g.drawImage(im, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'destination-in';
      const gr = g.createLinearGradient(0, fy - soft, 0, fy);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
      ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(c, X, Y, W, H); ctx.restore();
    }
  }

  /** soft glints running down the stream (always a little motion in the picture) */
  updateStream(dt, on) {
    if (on > 0.05 && Math.random() < dt * 9 * on) this.shimmer.push({ k: 0, v: rand(0.05, 0.08), o: rand(-0.32, 0.32) });
    this.shimmer = this.shimmer.filter(s => (s.k += dt * s.v) < 1);
  }
  streamAt(k) {
    const f = k * (STREAM.length - 1), i = Math.min(STREAM.length - 2, Math.floor(f)), t = f - i;
    return { x: lerp(STREAM[i].x, STREAM[i + 1].x, t), y: lerp(STREAM[i].y, STREAM[i + 1].y, t), w: lerp(STREAM[i].w, STREAM[i + 1].w, t) };
  }
  drawStream(ctx, w, on, flow) {
    if (on < 0.01 || !(flow > 0)) return;
    for (const s of this.shimmer) {
      if (s.k > flow) continue; // no glints below the water front
      const p = this.streamAt(s.k), a = Math.sin(Math.PI * Math.min(1, s.k * 1.15)) * on;
      drawGlow(ctx, p.x + s.o * p.w, p.y, 6 + p.w * 0.08, w.tc([230, 245, 255]), 0.5 * a);
    }
  }

  updateFlakes(dt, w) {
    for (const f of this.flakes) {
      f.x += (12 * f.s + Math.sin(w.t * 0.6 + f.ph) * 16) * dt;
      f.y += 34 * (0.5 + f.s * 0.6) * dt;
      if (f.y > 960) { f.y = -40 - Math.random() * 60; f.x = Math.random() * 2000 - 300; }
      if (f.x > 1850) f.x -= 2200;
    }
  }
  drawFlakes(ctx, w, amt) {
    if (amt <= 0.01) return;
    for (const f of this.flakes) {
      const a = amt * (0.4 + 0.5 * f.s);
      if (f.s > 1.0) {
        ctx.save(); ctx.globalAlpha = Math.min(1, a); ctx.translate(f.x, f.y); ctx.rotate(w.t * 0.4 + f.ph);
        SPR.draw(ctx, null, 'snowflake', 0, 0, 15 * f.s, 15 * f.s); ctx.restore();
      } else drawGlow(ctx, f.x, f.y, 3 + f.s * 5, [245, 248, 255], Math.min(1, a * 0.9));
    }
  }
}

/* ============================================================
   Entities
   ============================================================ */
/* living characters of the mountain (eyes in sprite pixels, see LIVE in entities.js; the hedgehog comes from the forest) */
Object.assign(SPR.walk, { bear: { n: 14, m: 0.25 }, lizard: { n: 13, m: 0.4 } }); // walk cycles (AI video, 7.12.2026)
Object.assign(SPR.walk, { rabbit: { n: 15, m: 0.25 }, squirrel: { n: 13, m: 0.25 } }); // hop / scamper while they move (AI video, 7.12.2026)

/* painted one-shot clips for the mountain (falling asleep / small actions in place) — see CLIPS in entities.js */
Object.assign(CLIPS, {
  'bear-nap': { base: 'bear', n: 41, m: 0.25, fps: 8, sleep: true },
  'lizard-nap': { base: 'lizard', n: 41, m: 0.25, fps: 8, sleep: true },
  'hedgehog-nap': { base: 'hedgehog', n: 41, m: 0.25, fps: 8, sleep: true },
  'rabbit-sniff': { base: 'rabbit', n: 41, m: 0.25, fps: 12 },
  'bear-sleepyawn': { base: 'bear', n: 41, m: 0.25, fps: 9, sleep: true }, // the bear yawns in his sleep in the cave, inside the closing close-up (12.12.2026)
  'rabbit-yawn': { base: 'rabbit', n: 41, m: 0.4, fps: 9 },               // … and the rabbit by the bush catches it
  'squirrel-nibble': { base: 'squirrel', n: 41, m: 0.25, fps: 12 },
  'bud-open': { base: 'bud', n: 41, m: 0.25, fps: 12 }, // played by the opening, not by time
});
Object.assign(LIVE, {
  rabbit: { eyes: [[91, 131, 15, 16, 1.32]], belly: 0.7 },
  lizard: { eyes: [[87, 83, 16, 16, 1.35]], belly: 0.62 },
  squirrel: { eyes: [[77, 142, 14, 14, 1.38]], belly: 0.62 },
  bear: { eyes: [[28, 133, 7, 9, 1.5], [103, 149, 10, 12, 1.45]], belly: 0.62 },
});

/** an animal with an awake + asleep painting (faces left as painted; flip = -1 faces right) */
class Critter {
  constructor(name, x, y, wd, ht) {
    Object.assign(this, { name, x, y, wd, ht });
    this.sleep = 0; this.sleepTarget = 0; this.blinkT = 0; this.wig = 0; this.flip = 1; this.scale = 1; this.lean = 0; this.lift = 0;
    this.go = null; this.eyes = new Eyes((x * 0.013) % 2);
  }
  get pos() { return { x: this.x, y: this.y - this.ht * this.scale * 0.95 }; }
  get moving() { return !!this.go; }
  hit(px, py) { return dist(px, py, this.x, this.y - this.ht * 0.5) < Math.max(55, this.ht * 0.6); }
  blink() { if (this.blinkT > 0) return false; this.blinkT = 0.5; return true; }
  /** hop/run to (tx, ty) in `dur` seconds with `hops` little jumps */
  moveTo(tx, ty, dur, hops = 3, h = 26, done) {
    clipStop(this);
    this.go = { x0: this.x, y0: this.y, tx, ty, k: 0, dur, hops, h, done };
    if (Math.abs(tx - this.x) > 4) this.flip = tx < this.x ? 1 : -1;
  }
  update(dt) {
    this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6));
    this.blinkT = Math.max(0, this.blinkT - dt); this.wig *= Math.exp(-dt * 2);
    clipTick(this, dt);
    if (this.autoWalk) this.walking = SPR.walkStep(this, !!this.go, dt); // painted hops/scamper while it moves
    const m = this.go;
    if (m) {
      m.k = Math.min(1, m.k + dt / m.dur);
      const e = smoothWalk(m.k);
      this.x = lerp(m.x0, m.tx, e); this.y = lerp(m.y0, m.ty, e);
      this.lift = Math.abs(Math.sin(Math.PI * m.hops * m.k)) * m.h * (this.walking ? 0.55 : 1); // the painted hop carries part of the jump
      if (m.k >= 1) { this.go = null; this.lift = 0; if (m.done) m.done(this); }
    }
  }
  draw(ctx, w, shadow = true, a = 1) {
    if (a <= 0.01) return;
    const s = this.sleep, sc = this.scale;
    if (shadow) groundShadow(ctx, w, this.x, this.y - 2, this.wd * 0.36 * sc * (1 - this.lift / 90), 7);
    ctx.save(); ctx.globalAlpha *= a;
    ctx.translate(this.x, this.y - this.lift);
    ctx.rotate(Math.sin(this.wig * 10) * 0.05 * this.wig + this.lean);
    ctx.scale(this.flip * sc, sc);
    const lid = Math.max(this.eyes.at(w), this.blinkT > 0 ? Math.sin(Math.PI * clamp(this.blinkT / 0.5)) * 1.2 : 0);
    const still = this.go || this.still;
    drawWithClip(ctx, w, this, 0, -this.ht / 2, this.wd, this.ht, () =>
      SPR.drawLivePairWalk(ctx, w, this, this.name, this.name + '-sleep', 0, -this.ht / 2, this.wd, this.ht, this.sleep, still ? 0 : w.breath(this.x * 0.01, this.sleep), lid));
    ctx.restore();
  }
}

/** a bud on the slope that opens into a flower */
class Bud {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.open = false; this.k = 0; this.px = x; this.py = y - 40; }
  hit(px, py) { return !this.open && dist(px, py, this.px, this.py) < 62; }
  force() { this.open = true; this.k = 1; }
  update(dt) { if (this.open) this.k = Math.min(1, this.k + dt / (SPR.has('bud-open') ? 3 : 2.2)); } // the painted bloom takes 3 s
  /** the bud swells, then the flower unfolds out of it from the stem up (7.12.2026: slower, like a real flower opening) */
  draw(ctx, w, a) {
    if (a <= 0.01) return;
    const k = this.k, sway = Math.sin(w.t * 0.9 + this.i * 2) * 0.05 + Math.sin(w.t * 2.1 + this.i) * 0.012;
    const swell = clamp(k / 0.35), open = clamp((k - 0.2) / 0.8);
    const back = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2); // ease out with a soft overshoot
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(this.x, this.y); ctx.rotate(sway);
    if (SPR.has('bud-open') && CLIPS['bud-open']) { // the painted blooming (AI video bud → flower, 7.12.2026), frame by frame with k
      const C = CLIPS['bud-open'];
      if (k <= 0.002) SPR.draw(ctx, w, 'bud', 0, -40, 64, 80);
      else if (k >= 0.998) SPR.draw(ctx, w, 'flower', 0, -40, 64, 80);
      else drawClip(ctx, w, 'bud-open', k * C.n / C.fps, 0, -40, 64, 80, 1);
      ctx.restore();
      return;
    }
    if (open < 0.99) { // the bud: swells and fades as the petals come out
      const a0 = ctx.globalAlpha, sb = 1 + 0.16 * Math.sin(Math.PI * 0.5 * swell);
      ctx.globalAlpha = a0 * (1 - ease(open));
      ctx.save(); ctx.scale(sb, sb); SPR.draw(ctx, w, 'bud', 0, -40, 64, 80); ctx.restore(); ctx.globalAlpha = a0;
    }
    if (open > 0.01) { // the flower: grows from the stem, the head widens a little before the height catches up
      const a0 = ctx.globalAlpha, e = back(open);
      ctx.globalAlpha = a0 * clamp(open * 2.2);
      ctx.save(); ctx.scale(0.3 + 0.7 * e, 0.45 + 0.55 * ease(open)); SPR.draw(ctx, w, 'flower', 0, -40, 64, 80); ctx.restore(); ctx.globalAlpha = a0;
    }
    ctx.restore();
  }
}

/** x-ranges on the ground where no leaf may land: the hedgehog (x 128) and the leaf blanket waiting for it (x 470) */
const LEAF_KEEP_OUT = [[10, 250], [395, 545]];

/** an autumn leaf in the wind: wild until the child's hand calms it, then it floats down to the ground */
class WindLeaf {
  constructor(r, i) {
    this.i = i; this.x = r() * 2000 - 200; this.y = 160 + r() * 520; this.s = 0.6 + r() * 0.7; this.ph = r() * TAU;
    this.rot = r() * TAU; this.vr = 0; this.state = 'wild'; this.vx = 0; this.vy = 0; this.gy = 770 + r() * 120;
    this.hue = r();
  }
  update(dt, t, wind) {
    if (this.state === 'wild') {
      // gusty loops across the sky
      this.x += (190 + 90 * Math.sin(t * 0.7 + this.ph)) * this.s * dt * wind;
      this.y += Math.sin(t * 1.6 + this.ph * 3) * 90 * dt * wind;
      this.rot += dt * (3 + this.s * 2) * wind;
      if (this.x > 1800) { this.x = -300; this.y = 160 + Math.random() * 520; }
      if (this.y < 120) this.y += 60 * dt; if (this.y > 720) this.y -= 60 * dt;
    } else if (this.state === 'calm') {
      // follows the hand a little, then rocks gently down like a feather
      this.vx *= Math.exp(-dt * 1.2); this.vy += (26 - this.vy) * (1 - Math.exp(-dt * 0.8));
      this.x += (this.vx + Math.sin(t * 1.3 + this.ph) * 26) * dt;
      this.y += this.vy * dt;
      this.rot = Math.sin(t * 1.3 + this.ph) * 0.7;
      // never settle on the hedgehog or on its leaf blanket: near the ground the leaf drifts aside (7.12.2026, Amir)
      const z = LEAF_KEEP_OUT.find(([a, b]) => this.x > a && this.x < b);
      if (z && this.y > this.gy - 170) { const dir = this.x - z[0] < z[1] - this.x ? -1 : 1; this.x += dir * 110 * dt; }
      if (this.y >= this.gy) { this.y = this.gy; if (!z) { this.state = 'ground'; this.rot = rand(-0.6, 0.6); } }
    }
  }
  calm(vx, vy) { if (this.state !== 'wild') return false; this.state = 'calm'; this.vx = clamp(vx * 0.35, -220, 220); this.vy = clamp(vy * 0.2, -80, 60); return true; }
  draw(ctx, w, a) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    const sz = 44 * this.s * (this.state === 'ground' ? 0.7 : 1); // big and clear: the child must see what the hand calms
    SPR.draw(ctx, w, 'leaf', 0, 0, sz, sz * 1.2);
    ctx.restore();
  }
}

/* ============================================================
   Game
   ============================================================ */
class MountainGame {
  constructor(canvas, audio) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio;
    this.scene = new MountainScene();
    this.t = 0; this.running = false; this.pid = null; this.activeTask = null;
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.build();
    this.bindInput();
    this.last = performance.now();
    requestAnimationFrame(ts => this.frame(ts));
  }

  build() {
    this.phase = 0; this.phaseF = 0; this.phaseT = 0;
    this.state = 'intro'; this.stateT = 0; this.taskIdx = 0;
    this.haloA = 0; this.dreamTarget = 0; this.dreamAmt = 0; this.dreamT = 0;
    this.cueT = -1; this.cueLen = 16; this.totalT = 0;
    this.narrUntil = 0; this.openSaid = false; this.quietUntil = 0; this.dreamLines = null; this.lockAt = 0;
    const A = this.audio, g = this, S = this.scene;
    S.snowT.fill(0); S.snow.fill(0); S.shimmer.length = 0;
    this.melt = { on: false, k: 0, f: 0 };
    this.treeSnow = 0; this.caveSnow = 0; // snow piling up on the tree and on the cave (follows the snow on the ground, slowly)
    this.capA = 1; this.streamOn = 0.25;
    this.tree = { x: 230, y: 745, wd: 400, ht: 412, shake: 0 };
    this.hollow = { x: 262, y: 748 };
    this.rabbit = new Critter('rabbit', 650, 712, 92, 103); this.rabbit.autoWalk = true;
    this.buds = [[570, 592, 0], [710, 556, 1], [870, 580, 2]].map(([x, y, i]) => new Bud(x, y, i));
    this.rock = { x: 1000, y: 868, wd: 230, ht: 114 };
    // the bunny's flowering bush with a burrow (7.12.2026, playtest: she fell asleep out in the open and it felt sad).
    // In autumn the bunny hops into the burrow's mouth and the lizard curls up beside it; in winter it wears snow.
    this.bush = { x: 1080, y: 650, wd: 360, ht: 208, snow: 0 };
    this.burrow = { x: 1076, y: 622 }; this.lizNook = { x: 1188, y: 654 };
    this.lizFree = false; this.atBush = false;
    this.lizard = new Critter('lizard', 1555, 888, 140, 96);
    this.lizDrag = new Draggable(1555, 888, 995, 822, { hitR: 75, snap: 150, path: true, travel: { speed: 75 }, maxDur: 8, zone: (x, y) => ({ x: clamp(x, 770, 1580), y: clamp(y, 760, 892) }), mark: { kind: 'paws', step: 22, scale: 0.8, spread: 8, rgb: [96, 70, 34] }, /* from the bottom-right corner across the meadow — at least twice the old way (NEW-SCREEN rule 24) */ onArrive: f => this.lizardHome(f) });
    this.lizT = -1;
    this.squirrel = new Critter('squirrel', 380, 820, 108, 107); this.squirrel.autoWalk = true;
    this.acorns = [[480, 842, 0], [770, 866, 1], [880, 836, 2]].map(([x, y, i]) => ({ x, y, i, taken: false, a: 1 }));
    this.squirrelHome = false;
    this.hedgehog = { x: 128, y: 878, sleep: 0, sleepTarget: 0, eyes: new Eyes(0.7), get pos() { return { x: this.x, y: this.y - 70 }; } };
    this.blanket = new Draggable(470, 872, 100, 848, { hitR: 75, snap: 150, onArrive: f => { if (f || !clipStart(this.hedgehog, 'hedgehog-nap')) this.hedgehog.sleepTarget = 1; if (!f) { A.play('blanket'); this.particles.sparkles(100, 840, 10, [255, 214, 150]); } } });
    this.cave = { x: 1430, y: 772, wd: 360, ht: 257 };
    this.bear = new Critter('bear', 905, 742, 175, 147);
    this.bearDrag = new Draggable(905, 742, 1432, 770, { hitR: 85, snap: 160, path: true, travel: { speed: 58 }, maxDur: 9, zone: (x, y) => ({ x: clamp(x, 770, 1590), y: clamp(y, 730, 892) }), mark: { kind: 'paws', step: 36, scale: 1.6, rgb: [70, 44, 24] }, /* on the meadow */ onArrive: f => this.bearHome(f) });
    this.bearT = -1;
    this.leaves = []; this.leafCalm = 0; this.windOn = 0;
    this.grey = { k: 0, light: 0, held: false, gone: false, in: 0, startAt: -1 };
    this.stars = [[490, 180], [650, 104], [808, 58], [966, 104], [1126, 180]].map(([x, y], i) => new SkyStar(x, y, i));
    this.shooting = []; this.nextShoot = 30;
    this.glints = []; this.nextGlint = 0; this.falling = []; this.nextAcorn = 0; this.puffs = []; this.puffPrev = 0; // closing the mountain (8.12.2026)
    const g2 = this;
    const inDream = o => ({ get sleep() { return g2.dreamAmt > 0.4 ? o.sleep : 0; }, get pos() { return o.pos; } });
    this.bubbles = [
      new DreamBubble(inDream(this.bear), 'moon', 0, 0, -30),
      new DreamBubble(inDream(this.squirrel), 'acorn', 1, 20, -40),
      new DreamBubble(inDream(this.hedgehog), 'leaf', 2, 30, -30),
      new DreamBubble(inDream(this.rabbit), 'flower', 3, 0, -40),
    ];
    camOpen(this, CLOSE_ZOOM, () => ({ x: this.bear.x, y: this.bear.y - this.bear.ht * (this.bear.scale || 1) * 0.5 })); // the opening shot: only the main character
    this.particles = new Particles();
    this.tasks = [
      [this.taskMelt(), this.taskBuds(), this.taskLizard(), this.taskRest()],
      [this.taskWind(), this.taskAcorns(), this.taskBlanket(), this.taskClouds()],
      [this.taskBear(), this.taskSnow(), this.taskStars()],
    ];
    document.body.classList.remove('dream');
  }

  seq(list, isDone) {
    const g = this;
    const s = {
      readyAt: 0, last: 0,
      sync() { const n = list().filter(isDone).length; if (n !== s.last) { s.last = n; s.readyAt = g.t + CONFIG.stepGap; } },
      next() { s.sync(); if (g.t < s.readyAt) return null; const n = list().find(x => !isDone(x)); return n === undefined ? null : n; },
      fade() { return clamp((g.t - s.readyAt) / 1.5); },
    };
    return s;
  }

  strokeHint(ctx, w, a, path) {
    const cyc = (w.t % 7) / 7, fwd = cyc < 0.5;
    const k0 = ease(clamp((fwd ? cyc : cyc - 0.5) / 0.42));
    const head = fwd ? k0 : 1 - k0;
    const vis = a * Math.min(1, Math.sin(Math.PI * clamp((fwd ? cyc : cyc - 0.5) / 0.48)) * 1.6);
    for (let i = 1; i < 16; i++) {
      const k = head + (fwd ? -1 : 1) * i * 0.02;
      if (k < 0 || k > 1) break;
      const q = path(k);
      drawGlow(ctx, q.x, q.y + 26, 22 - i, [255, 244, 225], vis * 0.45 * (1 - i / 16));
    }
    const q = path(head);
    drawGlow(ctx, q.x, q.y + 26, 40, [255, 246, 228], vis * 0.5);
    drawHand(ctx, q.x, q.y, 1.15, vis, 0);
  }
  handIdle(task) { return !(task && task._acted && this.t - (this.lastAct || 0) < CONFIG.handAgainAfter); }

  /* --- spring 1: touch the last snow on the peak — it melts into the stream --- */
  taskMelt() {
    const g = this, M = () => g.melt;
    return {
      before: 2,
      focus: () => (M().on ? [] : [{ x: PEAK.x - 6, y: PEAK.y + 66, r: 84, strong: true }]),
      down(p) {
        if (M().on || dist(p.x, p.y, PEAK.x - 6, PEAK.y + 66) > 130) return false;
        M().on = true; g.audio.play('melt');
        g.particles.sparkles(PEAK.x, PEAK.y + 60, 14, [240, 248, 255], 70);
        return true;
      },
      get done() { return M().on && M().k >= 1 && M().f >= 1; },
      force() { M().on = true; M().k = 1; M().f = 1; },
    };
  }

  /* --- spring 2: three buds open one by one; the rabbit hops to every new flower --- */
  taskBuds() {
    const g = this, R = () => g.rabbit;
    const q = this.seq(() => g.buds, b => b.open);
    let saidMid = false;
    return {
      before: 3, after: 5,
      focus: () => { if (R().moving) return []; const b = q.next(); return b ? [{ x: b.px, y: b.py, r: 56, a: q.fade(), strong: true }] : []; },
      down(p) {
        if (R().moving) return false;
        const b = q.next();
        if (!b || !b.hit(p.x, p.y)) return false;
        b.open = true;
        const n = g.buds.filter(x => x.open).length;
        g.audio.play('seq-buds', n - 1);
        g.particles.sparkles(b.px, b.py, 10, [255, 206, 222], 40);
        g.particles.petals(b.px, b.py, [255, 214, 226]);
        // the rabbit hops over and sits beside the flower
        R().moveTo(b.x + 62, b.y + 26, 1.9, 3, 28, r => {
          r.flip = 1; clipStart(r, 'rabbit-sniff') || (r.wig = 0.5); // she sniffs the new flower
          if (n === 1 && !saidMid) { saidMid = true; g.narrate(4, 'prompt'); }
        });
        return true;
      },
      get done() { return g.buds.every(b => b.open) && !R().moving; },
      force() { g.buds.forEach(b => b.force()); const b = g.buds[2]; R().go = null; R().x = b.x + 62; R().y = b.y + 26; R().flip = 1; },
    };
  }

  /* --- summer: drag the lizard (half way is enough) to the warm, sunny rock --- */
  taskLizard() {
    const g = this, t = this.dragTask(() => this.lizDrag, () => ({ x: 995, y: 812, r: 62 }), 6, 7, 'drag');
    Object.defineProperty(t, 'done', { get: () => g.lizDrag.done && g.lizT >= 2.2 });
    const f = t.force; t.force = () => { f(); g.lizT = 99; };
    return t;
  }
  /** autumn: the bunny hops into the burrow under the bush; then the lizard walks over and curls up beside it, asleep */
  goToBush(forced) {
    const R = this.rabbit, L = this.lizard, B = this.burrow, N = this.lizNook;
    this.lizFree = true; this.atBush = true;
    if (forced) {
      clipStop(R); clipStop(L); R.go = L.go = null;
      Object.assign(R, { x: B.x, y: B.y, flip: 1 }); Object.assign(L, { x: N.x, y: N.y, flip: 1, sleepTarget: 1, sleep: 1 });
      return;
    }
    clipStop(R); R.moveTo(B.x, B.y, 1.8, 2, 26, r => { r.flip = 1; r.wig = 0.5; });
    L.sleepTarget = 0;
    setTimeout(() => { // one after the other, never two moving at once for long
      clipStop(L); L.moveTo(N.x, N.y, 4.2, 0, 0, l => { l.flip = 1; if (!clipStart(l, 'lizard-nap')) l.sleepTarget = 1; });
    }, 1900);
  }
  lizardHome(forced) {
    this.lizT = forced ? 99 : 0;
    this.lizard.flip = 1;
    if (!forced) { this.audio.play('warm'); this.particles.sparkles(995, 790, 12, [255, 226, 150], 50); }
  }

  /* --- summer rest: be a mountain — breathe with it --- */
  taskRest() {
    const g = this;
    const L = (CONFIG.breathIn + CONFIG.breathOut) * CONFIG.restCycles;
    return {
      before: 8, activeWithLine: true,
      focus: () => [], hint() {}, down() { return false; },
      get done() { return g.state === 'active' && g.t > (g.lineEnd || 0) + L; },
      force() { g.activeAt = -1e9; g.narrUntil = 0; g.lineEnd = -1e9; },
      breathe: true,
    };
  }

  /* --- autumn 1: stroke the wind — every leaf the hand touches calms down and floats to the ground --- */
  taskWind() {
    const g = this;
    let swiping = false, last = null, fx = 0, chimed = false, acc = 0;
    const enough = () => acc >= STROKE_SEC; // the same stroke time in every world: then the wind lets go by itself
    return {
      after: 10,
      focus: () => [],
      hint(ctx, w, a) {
        if (swiping || !g.handIdle(g.curTask())) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(330, 1270, k), y: 380 + Math.sin(k * Math.PI * 2) * 40 }));
      },
      down(p) { if (p.y > 800) return false; swiping = true; last = p; return true; },
      move(p) {
        if (!swiping) return;
        const d = dist(p.x, p.y, last.x, last.y), dts = Math.max(1, p.time - last.time) / 1000;
        const vx = clamp((p.x - last.x) / dts, -900, 900), vy = clamp((p.y - last.y) / dts, -600, 600);
        let n = 0;
        for (const L of g.leaves) if (dist(L.x, L.y, p.x, p.y) < 190 && L.calm(vx, vy)) n++;
        fx += d; acc += strokeDt(last, p, d);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        if (fx > 110) { fx = 0; g.particles.sparkles(p.x, p.y, 3, [255, 226, 170], 30); }
        g.audio.strokeTouch(clamp(d / 40, 0.5, 1));
        last = p;
        if (enough() && !chimed) { chimed = true; g.audio.strokeEnd(); g.audio.play('calm'); }
      },
      up() {
        swiping = false;
        if (!enough() && strokeLift(this, acc / STROKE_SEC)) {
          acc = STROKE_SEC;
          if (!chimed) { chimed = true; g.audio.strokeEnd(); g.audio.play('calm'); }
        }
      },
      onUpdate() {
        // once the hand has calmed enough, the wind lets go by itself: the last leaves float down
        if (enough()) for (const L of g.leaves) if (L.state === 'wild' && Math.random() < 0.04) L.calm(rand(-40, 40), 0);
      },
      get spent() { return enough(); },
      get done() { return enough() && g.leafCalm >= 0.97; },
      force() { acc = STROKE_SEC; g.leaves.forEach(L => { L.state = 'ground'; L.y = L.gy; }); g.leafCalm = 1; },
    };
  }

  /* --- autumn 2: three acorns — the squirrel runs to each one, then into its burrow --- */
  taskAcorns() {
    const g = this, Q = () => g.squirrel;
    const q = this.seq(() => g.acorns, a => a.taken);
    let homeAt = -1;
    return {
      before: 11, after: 12,
      focus: () => { if (Q().moving || g.acorns.every(a => a.taken)) return []; const a = q.next(); return a ? [{ x: a.x, y: a.y - 22, r: 48, a: q.fade(), strong: true }] : []; },
      down(p) {
        if (Q().moving) return false;
        const a = q.next();
        if (!a || dist(p.x, p.y, a.x, a.y - 22) > 70) return false;
        a.picked = true;
        const n = g.acorns.filter(x => x.picked).length;
        g.audio.play('seq-acorns', n - 1);
        g.particles.sparkles(a.x, a.y - 22, 8, [255, 220, 160], 30);
        Q().moveTo(a.x + 40, a.y - 4, 1.4, 5, 14, s => {
          a.taken = true; s.flip = 1;
          if (n === 3 || !clipStart(s, 'squirrel-nibble')) s.wig = 0.6; // a little nibble (the last one he carries straight home)
          g.particles.sparkles(a.x, a.y - 22, 6, [255, 226, 170], 24);
          if (n === 3) setTimeout(() => {
            Q().moveTo(g.hollow.x, g.hollow.y, 2.4, 7, 14, s2 => {
              s2.flip = 1; s2.still = true; g.squirrelHome = true; s2.sleepTarget = 1;
              g.audio.play('home'); g.particles.sparkles(g.hollow.x - 30, g.hollow.y - 50, 10, [255, 226, 170], 30);
              homeAt = g.t;
            });
          }, 900);
        });
        return true;
      },
      get done() { return homeAt > 0 && g.t - homeAt > 1.6; },
      force() { g.acorns.forEach(a => { a.picked = a.taken = true; }); Q().go = null; Object.assign(Q(), { x: g.hollow.x, y: g.hollow.y, flip: 1, still: true, sleepTarget: 1 }); g.squirrelHome = true; homeAt = 1; },
    };
  }

  /** drag helper (lizard, blanket, bear) */
  dragTask(item, target, before, after, sound) {
    const g = this;
    let cur = null;
    const T = {
      before, after,
      focus: () => {
        const d = item();
        if (d.done || d.travelling) return [];
        const pts = [];
        if (d !== cur) pts.push({ x: d.x, y: d.y - 30, r: 60, strong: d.tapMode });
        const t = target();
        pts.push(d.tapMode ? { x: t.x, y: t.y, r: t.r, a: 0.5 } : { x: t.x, y: t.y, r: t.r, weak: !cur, strong: !!cur, a: 1 });
        return pts;
      },
      down(p) {
        const d = item();
        if (d.done || !d.hit(p.x, p.y + 30)) return false;
        cur = d; d.down(p.x, p.y); g.audio.play(sound);
        return true;
      },
      move(p) { if (cur) cur.move(p.x, p.y); },
      up() { if (cur) { cur.up(); if (cur.tapMode && !cur.tapHinted) { cur.tapHinted = true; T._acted = false; } } cur = null; },
      get done() { return item().done; },
      force() { item().force(); },
    };
    return T;
  }
  taskBlanket() { return this.dragTask(() => this.blanket, () => ({ x: 100, y: 846, r: 56 }), 13, 14, 'drag'); }

  /* --- autumn 3: grey clouds come; hold a finger on the mountain — it stays, the clouds pass --- */
  get holdPt() { return { x: 808, y: 420 }; }
  taskClouds() {
    const g = this, C = () => g.grey;
    return {
      before: 15, after: 16, after2: 17, hold: true,
      focus: () => (C().gone ? [] : [{ x: g.holdPt.x, y: g.holdPt.y, r: 100, strong: true }]),
      hint(ctx, w, a) {
        if (C().held || !g.handIdle(g.curTask())) return;
        const idle = g.t - Math.max(g.lastAct || 0, g.activeAt || 0);
        const vis = a * clamp((idle - 1.2) / 1.2);
        if (vis < 0.01) return;
        const cyc = (w.t % 5) / 5, press = cyc > 0.15 && cyc < 0.85, fill = C().light + (1 - C().light) * clamp((cyc - 0.15) / 0.65), c = g.holdPt;
        if (press) {
          drawHoldRing(ctx, c.x, c.y, fill, 0.85 * vis, w.t);
        }
        drawGlow(ctx, c.x, c.y + 10, 34, [255, 246, 225], vis * 0.45);
        drawHand(ctx, c.x + 6, c.y + 20 + (press ? 0 : 14), 1.1, vis * Math.min(1, Math.sin(Math.PI * cyc) * 2.5), press ? 1 : 0);
      },
      down(p) {
        if (C().gone || dist(p.x, p.y, g.holdPt.x, g.holdPt.y) > 150) return false;
        C().held = true; g.audio.play('beacon-fill');
        return true;
      },
      up() { C().held = false; if (!C().gone) { g.audio.fadeCurrent(); const t = g.curTask(); if (t) t._acted = false; } },
      onUpdate() {
        if (!C().gone && C().light >= 1) {
          C().gone = true; C().held = false;
          g.audio.play('clouds'); // soft, warm, low swell as the sky clears (replaced 6.12: the old one felt scary)
          g.particles.sparkles(PEAK.x, PEAK.y + 40, 14, [255, 236, 210], 80);
        }
      },
      get done() { return C().gone && C().k > 0.55; },
      force() { Object.assign(C(), { gone: true, light: 1, k: 1, in: 1 }); },
    };
  }

  /* --- winter 1: the bear is very tired — drag it (half way) to the cave and it walks in to sleep --- */
  taskBear() {
    const g = this, t = this.dragTask(() => this.bearDrag, () => ({ x: 1432, y: 712, r: 70 }), 0, 19, 'drag');
    Object.defineProperty(t, 'done', { get: () => g.bearDrag.done && g.bearT >= 2.6 });
    const f = t.force; t.force = () => { f(); g.bearT = 99; };
    return t;
  }
  bearHome(forced) {
    this.bearT = forced ? 99 : 0;
    this.bear.flip = 1;
    if (forced || !clipStart(this.bear, 'bear-nap')) this.bear.sleepTarget = 1; // he lies down and curls up (painted clip ends asleep)
    if (!forced) { this.audio.play('home'); this.particles.sparkles(1432, 700, 12, [255, 236, 210], 50); }
  }

  /* --- winter 2 (WOW): stroke the sky — snow falls and covers the mountain where the hand goes --- */
  taskSnow() {
    const g = this, S = this.scene;
    let held = false, last = null, fx = 0, fill = false, st = 0;
    const paint = (p, amt) => {
      for (let i = 0; i < S.NB; i++) {
        const bx = S.SX0 + (i + 0.5) * S.SBW, d = Math.abs(bx - p.x);
        if (d < 170) S.snowT[i] = Math.min(1, S.snowT[i] + amt * (1 - d / 170));
      }
    };
    return {
      before: 20, after: 21,
      focus: () => [],
      hint(ctx, w, a) {
        if (held || !g.handIdle(g.curTask())) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(300, 1300, k), y: 260 + Math.sin(k * Math.PI * 2) * 30 }));
      },
      down(p) { if (p.y > 640) return false; held = true; last = p; paint(p, 0.06); g.touchGlow = { x: p.x, y: p.y, a: 1 }; return true; },
      move(p) {
        if (!held) return;
        const d = dist(p.x, p.y, last.x, last.y);
        paint(p, d / 650); fx += d; st += strokeDt(last, p, d);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        if (fx > 40) {
          fx = 0;
          for (let i = 0; i < 3; i++) g.particles.add({ x: p.x + rand(-30, 30), y: p.y + rand(-10, 10), vx: rand(-14, 14), vy: rand(30, 60), max: rand(2.4, 3.6), size: rand(4, 8), rgb: [250, 252, 255], type: 'spark', drag: 0.99, grav: 14 });
        }
        if (!fill) g.audio.strokeTouch(clamp(d / 40, 0.5, 1));
        last = p;
      },
      up() { held = false; if (!fill && strokeLift(this, st / STROKE_SEC)) st = STROKE_SEC + 3; },
      onUpdate() {
        if (!fill && st >= STROKE_SEC && (S.snowLevel() > 0.35 || st >= STROKE_SEC + 3)) { fill = true; held = false; g.audio.strokeEnd(); g.audio.play('snowfall'); g.snowWow = 0; }
        if (fill) for (let i = 0; i < S.NB; i++) S.snowT[i] += (1 - S.snowT[i]) * 0.012;
      },
      get spent() { return fill; },
      get done() { return fill && S.snowLevel() > 0.97; },
      force() { fill = true; S.snowT.fill(1); S.snow.fill(1); },
    };
  }

  /* --- winter 3: five stars light up over the peak — a mountain of stars --- */
  taskStars() {
    const g = this;
    let held = false;
    const q = this.seq(() => g.stars, s => s.on);
    const light = p => {
      const s = q.next();
      if (s && s.hit(p.x, p.y)) {
        s.on = true;
        g.audio.play('seq-stars', g.stars.filter(x => x.on).length - 1);
        g.particles.sparkles(s.x, s.y, 8, [210, 220, 255], 40);
      }
    };
    return {
      before: 22,
      focus: () => { const s = q.next(); g.stars.forEach(x => { x.isNext = x === s; }); return s ? [{ x: s.x, y: s.y, r: 70, a: q.fade(), hand: true }] : []; },
      down(p) { if (p.y > HORIZON) return false; held = true; light(p); return true; },
      move(p) { if (held) light(p); },
      up() { held = false; },
      get done() { return g.stars.every(s => s.on); },
      force() { g.stars.forEach(s => s.force()); },
    };
  }

  curTask() { return this.phase < 3 ? this.tasks[this.phase][this.taskIdx] : null; }

  /* ---------------- flow ---------------- */
  setState(s) { this.state = s; this.stateT = 0; if (s === 'active') this.activeAt = this.t; if (this.audio) this.audio.taskOn = s === 'prompt' || s === 'active'; }
  narrate(n, mode = 'soft') {
    const v = this.audio.narrate(n, mode);
    if (mode !== 'prompt') { this.cueT = 0; this.cueLen = mode === 'big' ? 16 : 8; }
    this.narrUntil = Math.max(this.narrUntil, this.t + narrHold(v, mode)); // invitations open just before the voice ends (rule 35)
    this.lineEnd = Math.max(this.lineEnd || 0, this.t + (v || 0)); // when the voice itself ends
  }
  activateTask() {
    const t = this.curTask();
    if (t && t.before && !t._said) { t._said = true; this.narrate(t.before, 'prompt'); if (t.activeWithLine) this.setState('active'); return; }
    if (this.t >= this.narrUntil || promptOpen(this)) this.setState('active'); // open on the last words of the invitation (rule 35)
  }
  start() { this.running = true; this.audio.setPhase(0, 1); this.requestWakeLock(); }

  updateFlow(dt) {
    switch (this.state) {
      case 'intro': if (this.stateT >= CONFIG.introDelay && this.openSaid && this.t >= this.narrUntil) this.setState('prompt'); break; // the hello comes first
      case 'prompt': this.activateTask(); break;
      case 'active': {
        const task = this.curTask();
        if (task && task.onUpdate) task.onUpdate(dt);
        if (task && task.done) {
          this.setState('pause');
          if (task.after) this.narrate(task.after);
          if (task.after2) this.narrate(task.after2); // waits for the line before it (never two voices at once)
        }
        break;
      }
      case 'pause': {
        const task = this.curTask();
        if (task && task.onUpdate) task.onUpdate(dt);
        if (this.stateT >= (task.breathe ? 1 : CONFIG.pauseAfterAction) && this.t >= this.narrUntil) {
          this.taskIdx++;
          this.setState(this.taskIdx < this.tasks[this.phase].length ? 'prompt' : 'waitPhase');
        }
        break;
      }
      case 'waitPhase': this.beginTransition(); break;
      case 'transition': {
        const k = clamp(this.stateT / (this.transSec || CONFIG.transitionSec[this.phase]));
        this.phaseF = this.phase + ease(k);
        if (k >= 1) {
          this.phase++; this.phaseF = this.phase; this.phaseT = 0; this.taskIdx = 0;
          this.setState(this.phase >= 3 ? 'dream' : 'intro');
        }
        break;
      }
      case 'dream':
        this.dreamT += dt;
        if (this.dreamT > CONFIG.nightlightMinutes * 60) this.releaseWakeLock();
        break;
    }
  }

  beginTransition() {
    const next = this.phase + 1;
    this.setState('transition');
    this.narrate(NARRATION.transition[next - 1], 'big');
    // no empty wait after the line (9.12.2026, NEW-SCREEN rule 32): the sky change ends with the line, so the next
    // invitation comes ~1.5s after it (intro 1.5 + 0.3); never shorter than 8s so the evening still changes slowly.
    // Into the dream: unchanged.
    { const v = Math.max(0, this.narrUntil - this.t - 1.2);
      this.transSec = next < 3 ? clamp(v - 0.3, 8, CONFIG.transitionSec[this.phase]) : CONFIG.transitionSec[this.phase]; }
    if (next === 1) { this.windOn = 1; this.goToBush(); } // autumn: the bunny and the lizard go home to the bush, the wind comes up
    if (next < 3) this.audio.setPhase(next, this.transSec);
    else this.enterDream(CONFIG.transitionSec[2]);
  }
  enterDream(dur) {
    this.dreamTarget = 1;
    document.body.classList.add('dream');
    [this.bear, this.squirrel, this.lizard, this.hedgehog].forEach(c => { c.sleepTarget = 1; });
    // 12.12.2026 (rule 36): inside the close-up the bear yawns in his sleep, the shot eases over to the rabbit by the bush,
    // she catches it 2s later and nods off 5s after her yawn
    this.dreamAt = this.t;
    yawnPlan(this, [[this.bear, 'bear-sleepyawn', 0], [this.rabbit, 'rabbit-yawn', 2]], 5, c => { if (c === this.rabbit) c.sleepTarget = 1; });
    this.audio.setPhase(3, dur);
    this.dreamLines = [[this.t + CONFIG.dreamLastLineAfter, NARRATION.last, 'soft']];
    camClose(this, CLOSE_ZOOM, () => ({ x: this.bear.x, y: this.bear.y - this.bear.ht * (this.bear.scale || 1) * 0.5 }), CONFIG.dreamLastLineAfter + 11 + CONFIG.lockAfterLastLine); // the closing shot: same framing as the opening, now asleep
  }

  jumpTo(k) {
    this.build();
    for (let p = 0; p < Math.min(k, 3); p++) this.tasks[p].forEach(t => t.force());
    if (k >= 1) { this.capA = 0; this.streamOn = 1; this.goToBush(true); }
    this.particles.list.length = 0;
    this.quietUntil = this.t + 4;
    this.phase = k; this.phaseF = k; this.phaseT = 0; this.taskIdx = 0;
    this.running = true;
    this.audio.restore();
    if (k === 1) this.windOn = 1;
    if (k >= 3) {
      this.dreamAmt = 1; this.setState('dream'); this.enterDream(2);
      this.dreamLines = [[this.t + 8, NARRATION.last, 'soft']];
    } else { this.audio.setPhase(k, 2); this.setState('intro'); }
    this.openSaid = k > 0;
    if (k > 0 && k < 3) this.camPlan = null; // jumped past the opening: the whole world
  }

  skip() {
    const t = this.curTask();
    if (this.state === 'active' || this.state === 'intro' || this.state === 'prompt') {
      if (this.state !== 'active') { t._said = true; this.narrUntil = 0; this.setState('active'); }
      t.force();
    } else if (this.state === 'pause') this.stateT = CONFIG.pauseAfterAction;
    else if (this.state === 'transition') this.stateT = this.transSec || CONFIG.transitionSec[this.phase];
  }

  async requestWakeLock() {
    try { if ('wakeLock' in navigator) this.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
    if (!this._wakeBound) {
      this._wakeBound = true;
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.running && this.dreamT < CONFIG.nightlightMinutes * 60) this.requestWakeLock(); });
    }
  }
  releaseWakeLock() { if (this.wake) { this.wake.release().catch(() => {}); this.wake = null; } }

  /* ---------------- input ---------------- */
  bindInput() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => {
      if (this.pid !== null) return;
      this.pid = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      this.onDown(this.toWorld(e));
      e.preventDefault();
    });
    cv.addEventListener('pointermove', e => { if (e.pointerId === this.pid) this.onMove(this.toWorld(e)); });
    const up = e => { if (e.pointerId !== this.pid) return; this.pid = null; this.onUp(this.toWorld(e)); };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
  }
  toWorld(e) {
    const r = this.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.ox) / this.s, y: (e.clientY - r.top - this.oy) / this.s, time: performance.now() };
  }
  onDown(p) {
    if (!this.running) return;
    this.audio.resume();
    for (const b of this.bubbles) {
      if (b.hit(p.x, p.y)) { if (b._done) return; b._done = true; b.tap(); this.audio.play('dream', b.i); this.particles.skyward(b.x, b.y - b.r, [215, 225, 255]); return; }
    }
    if (this.dreamTarget > 0) { this.puff(p, true); return; }
    const task = this.state === 'active' ? this.curTask() : null;
    const cur = this.curTask();
    if (cur && cur.move && (cur.spent || cur.done)) return;
    if (task && !task.spent && taskDown(task, p)) { this.activeTask = task; this.lastAct = this.t; task._acted = true; return; }
    // little surprises (quiet while a task or a voice runs)
    const T = this.tree;
    if (dist(p.x, p.y, T.x, T.y - 260) < 150 && T.shake < 0.2) { this.shakeTree(); return; }
    for (const c of [this.rabbit, this.squirrel, this.lizard, this.bear]) {
      if (!c.moving && c.hit(p.x, p.y) && c.sleep < 0.5 && this.t - (c._tapAt || -9) > 3) {
        c._tapAt = this.t; c.blink(); c.wig = 0.6;
        this.particles.sparkles(c.x, c.y - c.ht * 0.7, 5, [255, 240, 220], 24);
        return;
      }
    }
    if (p.y < HORIZON - 60 && this.phaseF > 1.8 && this.stars.every(s => s.on) && this.t - (this._shootAt || -9) > 4) { this._shootAt = this.t; this.shoot(); this.audio.play('star', 2, 0.6, 'surprise'); return; }
    this.puff(p, false);
  }
  onMove(p) {
    const t = this.activeTask;
    if (!t) return;
    // once a stroking task has had enough, the finger is let go: no more sparkles or notes, the world moves on
    if (this.state !== 'active' || t.spent || t.done) {
      if (t.up) t.up(p); this.activeTask = null;
      this.particles.ring(p.x, p.y, [255, 246, 225], 12, 70, 1.8, 2.4, 0.8);
      if (this.touchGlow) this.touchGlow.a = 0;
      return;
    }
    if (t.move) { t.move(p); this.lastAct = this.t; }
  }
  onUp(p) { if (this.activeTask && this.activeTask.up) this.activeTask.up(p); this.activeTask = null; }
  puff(p, sound) {
    this.particles.sparkles(p.x, p.y, 4, [255, 242, 220], 25);
    if (sound && this.t - (this._whisperAt || -99) > 8) { this._whisperAt = this.t; this.audio.play('whisper', 0, 1, 'surprise'); }
  }
  shakeTree() {
    const T = this.tree;
    T.shake = 1;
    this.audio.play('chime-soft', 1, 0.5, 'surprise');
    const fall = this.phaseF > 0.6;
    for (let i = 0; i < (fall ? 6 : 8); i++) {
      if (fall) this.particles.leaf(T.x + rand(-130, 130), T.y - rand(200, 360), [230, 140, 60]);
      else this.particles.petals(T.x + rand(-120, 120), T.y - rand(220, 360), [200, 226, 150]);
    }
  }
  shoot() { this.shooting.push({ x: rand(200, 1300), y: rand(40, 200), k: 0 }); }

  /* ---------------- loop ---------------- */
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = window.innerWidth, ch = window.innerHeight;
    this.dpr = dpr; this.cw = cw; this.ch = ch;
    this.cv.width = Math.round(cw * dpr); this.cv.height = Math.round(ch * dpr);
    this.cv.style.width = cw + 'px'; this.cv.style.height = ch + 'px';
    this.s = Math.min(cw / CONFIG.W, ch / CONFIG.H);
    this.ox = (cw - CONFIG.W * this.s) / 2;
    this.oy = (ch - CONFIG.H * this.s) * (ch > cw ? 0.45 : 0.75);
    this.s0 = this.s; this.ox0 = this.ox; this.oy0 = this.oy; // base view (camPush zooms from here in the dream)
  }
  frame(ts) {
    const dt = Math.min(0.05, (ts - this.last) / 1000);
    this.last = ts;
    this.update(dt);
    camPush(this, dt, { x: 900, y: 700 }); yawnTick(this, dt); // the slow dream push-in; the yawn inside the close-up (rule 36)
    if (this.dreamAt != null && this.t > this.dreamAt + CONFIG.dreamLastLineAfter) this.rabbit.sleepTarget = 1; // (if the yawn never came)
    if (this.render() && this.fx) this.fx.render(this.lightParams());
    requestAnimationFrame(t => this.frame(t));
  }
  get autumn() { return clamp(this.phaseF / 0.95); }
  view() {
    const pal = getPalette(this.phaseF), tint = pal.tint;
    const tc = c => [c[0] * tint[0] / 255, c[1] * tint[1] / 255, c[2] * tint[2] / 255];
    return {
      ...liveView(this),
      t: this.t, pal, phaseF: this.phaseF,
      dream: this.dreamAmt > 0.3, dreamAmt: this.dreamAmt,
      sunSink: clamp(this.phase === 0 ? this.phaseT / 140 : 1),
      overcast: this.overcast || 0,
      tint, tc, col: (c, a = 1) => rgba(tc(c), a),
    };
  }

  update(dt) {
    this.t += dt;
    liveTick(this, dt);
    if (this.running) { this.totalT += dt; this.phaseT += dt; this.stateT += dt; this.updateFlow(dt); }
    this.audio.setPhaseF(this.phaseF);
    this.audio.setWind(0.15);
    this.dreamAmt += (this.dreamTarget - this.dreamAmt) * (1 - Math.exp(-dt * 0.25));
    if (this.touchGlow) this.touchGlow.a *= Math.exp(-dt * 2.5);
    this.haloA += ((this.state === 'active' && this.running ? 1 : 0) - this.haloA) * (1 - Math.exp(-dt * 1.2));
    if (this.cueT >= 0) { this.cueT += dt; if (this.cueT > this.cueLen) this.cueT = -1; }
    if (this.running && !this.openSaid && this.totalT > 2.2) { this.openSaid = true; this.narrate(NARRATION.open); camOpenGo(this); }
    if (this.dreamLines && this.dreamLines.length && this.t >= this.dreamLines[0][0]) { const [, n, m] = this.dreamLines.shift(); this.narrate(n, m); }
    if (this.dreamLines && !this.dreamLines.length && !this.lockAt) this.lockAt = Math.max(this.narrUntil, this.t + 1) + CONFIG.lockAfterLastLine;
    camCloseLand(this);
    if (this.lockAt > 0 && this.t >= this.lockAt) { this.lockAt = -1; if (window.NightLock) NightLock.fromWorld(this.audio, CONFIG.lockFadeSec); }

    this.breath = breathAt(this.t);
    const rest = this.curTask();
    this.breathJoin = !!(rest && rest.breathe && (this.state === 'active' || this.state === 'pause')); // the mountain leads: everyone awake breathes with it (rule 19)
    this.breathLead = 2 * this.breath - 1;
    const w = (this._w = this.view());
    const S = this.scene;

    // spring: the snow cap melts into the stream
    const M = this.melt;
    if (M.on && M.k < 1) M.k = Math.min(1, M.k + dt / CONFIG.meltSec);
    if (M.on && M.f < 1) {
      // the meltwater runs down: slow at first by the peak, quicker down the slope, gentle into the meadow
      M.ft = (M.ft || 0) + dt;
      M.f = ease(clamp((M.ft - 0.6) / CONFIG.flowSec));
      if (M.f > 0 && Math.random() < dt * 16) {
        const q = S.streamAt(clamp(M.f - rand(0, 0.03)));
        this.particles.add({ x: q.x + rand(-0.4, 0.4) * q.w, y: q.y, vx: rand(-10, 10), vy: rand(-18, 6), max: rand(0.9, 1.6), size: rand(4, 7 + q.w * 0.05), rgb: [235, 246, 255], type: 'spark', drag: 0.95 });
      }
    }
    this.capA = M.on ? 1 - ease(M.k) : 1;
    this.streamOn += ((M.on ? 1 : 0) * (1 - 0.7 * clamp(S.snowLevel() * 1.5)) - this.streamOn) * (1 - Math.exp(-dt * 0.8));
    S.updateStream(dt, this.streamOn);
    { const pile = 1 - Math.exp(-dt * 0.4); // slower than the ground: it settles and builds up over a few seconds
      this.treeSnow += (S.snowAt(this.tree.x) - this.treeSnow) * pile;
      this.caveSnow += (S.snowAt(this.cave.x) - this.caveSnow) * pile;
      this.bush.snow += (S.snowAt(this.bush.x) - this.bush.snow) * pile; }

    // the animals
    this.rabbit.update(dt);
    this.buds.forEach(b => b.update(dt));
    this.lizDrag.update(dt);
    if (this.lizT >= 0) this.lizT += dt;
    if (!this.lizFree) { this.lizard.x = this.lizDrag.x; this.lizard.y = this.lizDrag.y; }
    this.lizard.update(dt);
    const lizAnim = SPR.walkStep(this.lizard, this.lizDrag.travelling || !!this.lizard.go, dt);
    if (this.lizard.go) { this.lizard.still = true; this.lizard.lean = lizAnim ? 0 : Math.sin(this.t * 10) * 0.05; }
    else if (this.lizDrag.travelling) { this.lizard.flip = -this.lizDrag.tdir; this.lizard.still = true; this.lizard.lean = lizAnim ? 0 : Math.sin(this.t * 10) * 0.05; }
    else { this.lizard.still = false; this.lizard.lean = 0; }
    this.squirrel.update(dt);
    if (this.squirrelHome) this.squirrel.scale += (0.8 - this.squirrel.scale) * (1 - Math.exp(-dt * 1.5));
    const H = this.hedgehog;
    clipTick(H, dt);
    H.sleep += (H.sleepTarget - H.sleep) * (1 - Math.exp(-dt * 0.6));
    this.blanket.update(dt);
    this.bearDrag.update(dt);
    if (this.bearT >= 0) this.bearT += dt;
    this.bear.x = this.bearDrag.x; this.bear.y = this.bearDrag.y;
    this.bear.update(dt);
    const bearAnim = SPR.walkStep(this.bear, this.bearDrag.travelling, dt);
    if (this.bearDrag.travelling) { // a slow, heavy, sleepy walk along the way the child drew (painted steps when we have them)
      this.bear.flip = -this.bearDrag.tdir; this.bear.still = true;
      this.bear.lean = bearAnim ? 0 : Math.sin(this.t * 4.5) * 0.035; this.bear.lift = bearAnim ? 0 : Math.abs(Math.sin(this.t * 4.5)) * 3;
    } else { this.bear.still = false; this.bear.lean = 0; if (!this.bear.go) this.bear.lift = 0; }
    this.stars.forEach(s => s.update(dt));

    // autumn wind: the leaves blow until the child's hand calms them
    if (this.windOn && !this.leaves.length) { const r = seeded(77); this.leaves = Array.from({ length: 52 }, (_, i) => new WindLeaf(r, i)); }
    const windK = clamp(this.phaseF - 0.35) * (1 - this.leafCalm * 0.6);
    this.leaves.forEach(L => L.update(dt, this.t, windK));
    if (this.leaves.length) this.leafCalm = this.leaves.filter(L => L.state !== 'wild').length / this.leaves.length;
    const T = this.tree;
    T.shake *= Math.exp(-dt * 0.8);

    // grey clouds over the peak (autumn): they come with their line, and pass while the child holds the mountain
    const C = this.grey;
    const cloudTask = this.phase === 1 && this.taskIdx === 3 && this.state !== 'intro';
    if (cloudTask && C.startAt < 0) C.startAt = this.t;
    if (C.startAt >= 0) C.in = Math.min(1, C.in + dt / 4);
    if (C.held && !C.gone) C.light = Math.min(1, C.light + dt / CONFIG.holdSec);
    // let go midway: the ring keeps what it filled, the child presses again to finish it
    C.k = C.gone ? Math.min(1, C.k + dt / 7) : Math.max(C.k, C.light * 0.45); // the clouds clearly start parting from the first moment (7.12.2026)
    this.overcast = C.in * (1 - ease(C.k)) * 0.8;

    // winter snow: the bins settle softly toward where the hand went
    for (let i = 0; i < S.NB; i++) S.snow[i] += (S.snowT[i] - S.snow[i]) * (1 - Math.exp(-dt * 1.6));
    this.snowFall = Math.max(this.snowFall || 0, clamp(S.snowLevel() * 2)) * (this.dreamAmt > 0.5 ? 0.9995 : 1);
    S.updateFlakes(dt, w);

    this.bubbles.forEach(b => {
      b.update(dt, w);
      if (!b._chimed && b.show > 0.25) { b._chimed = true; if (this.running && this.t > this.quietUntil && this.dreamAmt < 0.5) this.audio.play('bubble'); }
    });
    if (this.running && this.phaseF > 2.2 && this.dreamAmt < 0.9 && this.t > this.nextShoot) { this.nextShoot = this.t + rand(25, 45); this.shoot(); }
    this.shooting = this.shooting.filter(s => { s.k += dt / 1.4; return s.k < 1; });
    this.updateExtras(dt);
    this.particles.update(dt, w);
  }

  /* ---------- the last touches (code only, 8.12.2026): star glints, acorns dropping from the oak, the bear's breath in the cold ---------- */
  updateExtras(dt) {
    const S = this.scene;
    // a star now and then catches the light: a soft four-pointed glint that grows and fades (night only, not in the deep dream)
    if (this.phaseF > 2 && this.dreamAmt < 0.95 && this.t > this.nextGlint && S.bgStars && S.bgStars.length) {
      this.nextGlint = this.t + rand(1.4, 3.2);
      const vis = S.bgStars.filter(b => b.x > 40 && b.x < 1560 && b.y > 30 && b.y < HORIZON - 120);
      const st = vis[Math.floor(Math.random() * vis.length)] || S.bgStars[0];
      this.glints.push({ x: st.x, y: st.y, k: 0, r: rand(10, 18), rot: rand(-0.3, 0.3) });
    }
    this.glints = this.glints.filter(g => (g.k += dt / 1.3) < 1);
    // autumn, once the squirrel is home with its acorns: an acorn drops from the oak now and then, bounces once and rests a moment
    if (this.squirrelHome && this.phaseF > 1.2 && this.phaseF < 2.4 && this.t > this.nextAcorn && this.falling.length < 2) {
      this.nextAcorn = this.t + rand(5, 9);
      const T = this.tree, x = T.x + rand(-120, 140);
      this.falling.push({ x, y: T.y - rand(230, 300), vy: 0, vx: rand(-14, 14), gy: T.y + rand(8, 40), rot: rand(-0.4, 0.4), vr: rand(-2, 2), bounced: false, rest: 0, a: 1 });
    }
    this.falling = this.falling.filter(f => {
      if (f.rest > 0) { f.rest += dt; f.a = 1 - clamp((f.rest - 1.6) / 1.2); return f.a > 0; }
      f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.y >= f.gy) {
        f.y = f.gy;
        if (!f.bounced) { f.bounced = true; f.vy = -f.vy * 0.32; f.vx *= 0.5; f.vr *= 0.5; this.particles.sparkles(f.x, f.y - 6, 3, [230, 200, 150], 14); }
        else { f.rest = 0.001; f.rot *= 0.5; }
      }
      return true;
    });
    // winter: the sleeping bear's breath shows in the cold air — a soft puff from the cave on every breath out
    const B = this.bear, inCave = this.bearT != null && this.bearT >= 0 && this.phaseF > 2;
    const out = B.sleep > 0.5 ? 1 - breathAt(this.t * 0.8) : 0; // slow sleeping breath
    if (inCave && out > 0.55 && this.puffPrev <= 0.55 && this.dreamAmt < 0.98) this.puffs.push({ x: B.x - 52, y: B.y - 66, k: 0 });
    this.puffPrev = out;
    this.puffs = this.puffs.filter(p => (p.k += dt / 3.2) < 1);
  }
  drawGlints(ctx) {
    for (const g of this.glints) {
      const a = Math.sin(Math.PI * g.k), r = g.r * (0.5 + 0.5 * a);
      ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.rot);
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const gr = ctx.createLinearGradient(-r * dx, -r * dy, r * dx, r * dy);
        gr.addColorStop(0, 'rgba(230,236,255,0)'); gr.addColorStop(0.5, `rgba(240,244,255,${0.75 * a})`); gr.addColorStop(1, 'rgba(230,236,255,0)');
        ctx.fillStyle = gr; ctx.fillRect(dx ? -r : -1, dy ? -r : -1, dx ? r * 2 : 2, dy ? r * 2 : 2);
      }
      ctx.restore();
      drawGlow(ctx, g.x, g.y, r * 0.5, [235, 240, 255], 0.6 * a);
    }
  }
  drawPuffs(ctx) {
    for (const p of this.puffs) {
      const a = Math.sin(Math.PI * Math.min(1, p.k * 1.4)) * (1 - p.k) * 0.55;
      drawGlow(ctx, p.x - p.k * 22, p.y - p.k * 42, 10 + p.k * 26, [235, 240, 250], a);
    }
  }
  /** spring/summer: a breath of wind runs across the meadow — a soft band of light sweeping over the grass */
  drawMeadowWind(ctx) {
    const a = 1 - clamp((this.phaseF - 0.7) / 0.5);
    if (a <= 0) return;
    const P = 9, ph = (this.t % P) / P, x = -300 + ph * 2300, y0 = 760, y1 = 900;
    const k = Math.sin(Math.PI * ph) * a * 0.16;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createLinearGradient(x - 220, 0, x + 220, 0);
    gr.addColorStop(0, 'rgba(255,250,215,0)'); gr.addColorStop(0.5, `rgba(255,250,215,${k})`); gr.addColorStop(1, 'rgba(255,250,215,0)');
    ctx.fillStyle = gr; ctx.beginPath();
    ctx.moveTo(x - 260, y1); ctx.lineTo(x - 140, y0); ctx.lineTo(x + 260, y0); ctx.lineTo(x + 140, y1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---------------- render ---------------- */
  render() {
    if (this.lockAt === -1) { if (this._lockedSince == null) this._lockedSince = this.t; if (this.t - this._lockedSince > CONFIG.lockFadeSec + 1) return; }
    const ctx = this.ctx, w = this._w || this.view(), S = this.scene, d = this.dpr;
    ctx.setTransform(d * this.s, 0, 0, d * this.s, d * this.ox, d * this.oy);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    S.drawSky(ctx, w);
    ctx.globalCompositeOperation = 'lighter';
    S.drawBgStars(ctx, w);
    for (const s of this.shooting) {
      const x = s.x + 260 * s.k, y = s.y + 110 * s.k, a = Math.sin(Math.PI * s.k);
      for (let i = 0; i < 10; i++) drawGlow(ctx, x - i * 14, y - i * 6, 10 - i * 0.7, [230, 236, 255], a * 0.6 * (1 - i / 10));
    }
    this.drawGlints(ctx);
    this.drawConstellation(ctx, w);
    this.stars.forEach(s => s.draw(ctx, w));
    ctx.globalCompositeOperation = 'source-over';
    S.drawSun(ctx, w);
    this.drawMoon(ctx, w);
    S.drawClouds(ctx, w);

    S.drawLand(ctx, w, this.autumn, this.capA, this.melt.f);
    ctx.globalCompositeOperation = 'lighter';
    S.drawStream(ctx, w, this.streamOn, this.melt.f);
    ctx.globalCompositeOperation = 'source-over';
    this.drawMeadowWind(ctx);
    this.drawGreyClouds(ctx, w);

    // the cave, the tree and the warm rock
    const cv = this.cave;
    SPR.draw(ctx, w, 'cave', cv.x, cv.y - cv.ht / 2, cv.wd, cv.ht);
    { const s = cv.wd / 360; this.drawPiled(ctx, w, 'cave-snow', cv.x - cv.wd / 2 - 33.3 * s, cv.y - cv.ht - 145 * s, 427 * s, this.caveSnow); }
    this.drawTree(ctx, w);
    const R = this.rock;
    groundShadow(ctx, w, R.x, R.y - 6, R.wd * 0.46, 12, 0.18);
    SPR.draw(ctx, w, 'rock', R.x, R.y - R.ht / 2, R.wd, R.ht);

    // everything standing on the ground, back to front
    const items = [];
    const flowerA = 1 - 0.85 * clamp((this.phaseF - 0.3) / 0.8);
    this.buds.forEach(b => items.push([b.y - 40, () => b.draw(ctx, w, flowerA)]));
    items.push([this.bush.y - 40, () => this.drawBush(ctx, w)]);
    items.push([this.rabbit.moving ? 1990 : this.rabbit.y, () => this.rabbit.draw(ctx, w)]);
    items.push([this.lizDrag.moving || this.lizard.moving ? 2000 : this.lizard.y, () => this.lizard.draw(ctx, w)]);
    items.push([this.squirrelHome ? this.hollow.y - 30 : this.squirrel.moving ? 1995 : this.squirrel.y, () => this.squirrel.draw(ctx, w, !this.squirrelHome)]);
    const acornA = clamp((this.phaseF - 0.55) / 0.4);
    this.acorns.forEach(a => { if (!a.taken) items.push([a.y, () => { ctx.save(); ctx.globalAlpha = acornA; groundShadow(ctx, w, a.x, a.y - 2, 15, 4); SPR.draw(ctx, w, 'acorn', a.x, a.y - 24, 36, 50); ctx.restore(); }]); });
    items.push([this.hedgehog.y, () => this.drawHedgehog(ctx, w)]);
    if (!this.blanket.done) items.push([this.blanket.moving ? 2010 : this.blanket.y + 20, () => this.drawBlanket(ctx, w, acornA)]);
    items.push([this.bearDrag.moving ? 2005 : this.bear.y, () => this.bear.draw(ctx, w, this.bearT < 0)]);
    this.falling.forEach(f => items.push([f.rest > 0 ? f.gy : 1985, () => {
      ctx.save(); ctx.globalAlpha = f.a; if (f.rest > 0 || f.bounced) groundShadow(ctx, w, f.x, f.gy - 2, 10, 3);
      ctx.translate(f.x, f.y - 16); ctx.rotate(f.rot); SPR.draw(ctx, w, 'acorn', 0, 0, 24, 33); ctx.restore();
    }]));
    items.sort((a, b) => a[0] - b[0]).forEach(it => it[1]());
    this.drawPuffs(ctx);
    this.lizDrag.drawTrail(ctx); this.bearDrag.drawTrail(ctx); // the way the child draws

    // the leaves: on the ground first, the ones in the air in front of everything
    const leafA = clamp((this.phaseF - 0.4) / 0.4) * (1 - 0.6 * clamp(S.snowLevel() * 1.3));
    for (const L of this.leaves) if (L.state === 'ground') L.draw(ctx, w, leafA);
    for (const L of this.leaves) if (L.state !== 'ground') L.draw(ctx, w, leafA);
    ctx.globalCompositeOperation = 'lighter';
    S.drawFlakes(ctx, w, (this.snowFall || 0) * (1 - 0.4 * this.dreamAmt));
    ctx.globalCompositeOperation = 'source-over';
    this.particles.drawSolid(ctx);

    // light pass
    ctx.globalCompositeOperation = 'lighter';
    if (this.lizT >= 0 && this.phaseF < 1) drawGlow(ctx, 995, 800, 150, [255, 210, 140], 0.22 * clamp(this.lizT / 1.5) * (1 - clamp(this.phaseF))); // warm sun on the rock
    if (this.bearT >= 0) drawGlow(ctx, 1432, 712, 110, [255, 200, 150], 0.12 * clamp(this.bearT / 2)); // the cave is warm inside
    this.particles.drawGlow(ctx);
    if (this.touchGlow && this.touchGlow.a > 0.01) drawGlow(ctx, this.touchGlow.x, this.touchGlow.y, 85, [255, 244, 225], this.touchGlow.a * 0.8);
    this.drawHoldProgress(ctx, w);
    this.drawHalos(ctx, w);
    this.drawBreathCue(ctx, w);
    ctx.globalCompositeOperation = 'source-over';
    this.bubbles.forEach(b => b.draw(ctx, w));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const W = this.cv.width, Hh = this.cv.height;
    const va = 0.12 + 0.25 * clamp(this.phaseF / 3) + 0.25 * this.dreamAmt;
    const g = ctx.createRadialGradient(W / 2, Hh * 0.55, Math.min(W, Hh) * 0.35, W / 2, Hh * 0.55, Math.max(W, Hh) * 0.75);
    g.addColorStop(0, 'rgba(2,3,14,0)'); g.addColorStop(1, `rgba(2,3,14,${va})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
    return true;
  }
  lightParams() {
    const S = this.scene, f = this.phaseF, mk = clamp((f - 1.4) / 1.2);
    return Lighting.collect(this, {
      sun: S.sun.a > 0.01 ? { x: S.sun.x, y: S.sun.y, a: S.sun.a } : null,
      thr: [0.95, 0.86], bloom: [0.2, 0.5], rays: 0.2, cool: 0.45, sunK: 0.55,
      moon: { ...this.moonPos, a: mk * (1 - 0.7 * (this.overcast || 0)) },
      extra: add => {
        if (this.bearT >= 0) add(1432, 712, 200, [255, 190, 130], 0.25 * clamp(this.bearT / 2));
        yawnLight(this, add); // moonlight on the yawners in the close-up (rule 36)
        if (this.lizT >= 0 && f < 1) add(995, 800, 220, [255, 214, 150], 0.35 * (1 - f));
      },
    });
  }

  get moonPos() { return { x: 1300, y: 150 }; }
  drawMoon(ctx, w) {
    const mk = clamp((w.phaseF - 1.4) / 1.2);
    if (mk <= 0) return;
    const { x, y } = this.moonPos;
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, x, y, 340, [170, 190, 255], 0.3 * mk);
    drawGlow(ctx, x, y, 120, [210, 220, 255], 0.35 * mk);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = mk; SPR.draw(ctx, null, 'moon', x, y, 112, 112); ctx.globalAlpha = 1;
  }

  drawTree(ctx, w) {
    const T = this.tree, au = this.autumn;
    const wild = this.leaves.length ? 1 - this.leafCalm : 0;
    // the crown bends in the wind (the trunk stays rooted): a soft breeze in spring/summer, gusts in the autumn wind
    // while the leaves are wild, a shake when touched, and stiller once snow lies on it (7.12.2026)
    const breeze = (Math.sin(this.t * 0.7) * 0.016 + Math.sin(this.t * 1.9 + 1) * 0.006) * (1 - 0.7 * (this.treeSnow || 0));
    const B = breeze + (Math.sin(this.t * 2.2) * 0.05 + Math.sin(this.t * 3.7) * 0.015) * wild * clamp(this.phaseF - 0.4) + Math.sin(T.shake * 14) * 0.05 * T.shake;
    groundShadow(ctx, w, T.x + B * T.wd * 0.3, T.y - 8, 150, 16, 0.18);
    if (au < 0.995) this.drawBent(ctx, w, 'tree', B, 1);
    if (au > 0.005) this.drawBent(ctx, w, 'tree-autumn', B, au);
    // winter: snow piles up on the crown and the branches, from the top down (a painted snow layer), leaning with the crown
    const s = T.wd / 420;
    ctx.save(); ctx.translate(T.x, T.y); ctx.transform(1, 0, -B * 0.6 * T.wd / T.ht, 1, 0, 0); ctx.translate(-T.x, -T.y);
    this.drawPiled(ctx, w, 'tree-snow', T.x - T.wd / 2 - 46 * s, T.y - T.ht - 50 * s, 512 * s, this.treeSnow);
    ctx.restore();
  }
  /** the tree painting in thin horizontal bands, each shifted by bend·width·h² (h = height above the roots, 0…1) */
  drawBent(ctx, w, name, B, a) {
    const T = this.tree, im = SPR.img[name];
    if (!im || a <= 0.01) return;
    const src = w && w.tint && !SPR.selfLit[name] ? SPR.tinted(name, w.tint) : im;
    const k = Math.min(T.wd / im.width, T.ht / im.height), dw = im.width * k, dh = im.height * k;
    const x0 = T.x - dw / 2, y0 = T.y - dh, N = 30, sh = im.height / N, bh = dh / N;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < N; i++) {
      const h = 1 - (i + 0.5) / N, off = B * dw * h * h;
      ctx.drawImage(src, 0, i * sh, im.width, Math.min(sh + 1, im.height - i * sh), x0 + off, y0 + i * bh, dw, bh + 0.6);
    }
    ctx.restore();
  }

  /** a painted snow layer that settles gradually: it shows from the top down with a soft edge, and thickens */
  /** the bunny's bush: spring painting, crossfading to the snowy one as the snow settles on it */
  drawBush(ctx, w) {
    const B = this.bush, k = clamp(B.snow);
    groundShadow(ctx, w, B.x, B.y - 8, B.wd * 0.44, 12, 0.16);
    if (k < 0.995) SPR.draw(ctx, w, 'bush', B.x, B.y - B.ht / 2, B.wd, B.ht);
    if (k > 0.005 && SPR.has('bush-snow')) { ctx.save(); ctx.globalAlpha *= k; SPR.draw(ctx, w, 'bush-snow', B.x, B.y - B.ht / 2, B.wd, B.ht * 1.02); ctx.restore(); }
  }
  drawPiled(ctx, w, name, x, y, size, k) {
    if (!(k > 0.005) || !SPR.has(name)) return;
    const im = w.tint ? SPR.tinted(name, w.tint) : SPR.img[name];
    if (k >= 0.999) { ctx.drawImage(im, x, y, size, size); return; }
    const c = (this._pile || (this._pile = {}))[name] || (this._pile[name] = document.createElement('canvas'));
    if (c.width !== im.width) { c.width = im.width; c.height = im.height; }
    const g = c.getContext('2d'), H = c.height, f = k * 1.3 * H, soft = 0.3 * H;
    g.globalCompositeOperation = 'copy'; g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const gr = g.createLinearGradient(0, f - soft, 0, f);
    gr.addColorStop(0, `rgba(0,0,0,${0.35 + 0.65 * k})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, c.width, H);
    ctx.drawImage(c, x, y, size, size);
  }

  drawHedgehog(ctx, w) {
    const H = this.hedgehog;
    groundShadow(ctx, w, H.x, H.y - 2, 60, 8);
    const lid = H.eyes.at(w), v = w.breath(1.3, H.sleep);
    drawWithClip(ctx, w, H, H.x, H.y - 46, 150, 92, () => SPR.drawLivePair(ctx, w, 'hedgehog', 'hedgehog-sleep', H.x, H.y - 46, 150, 92, H.sleep, v, lid));
    if (this.blanket.done) this.drawBlanket(ctx, w, 1);
  }
  drawBlanket(ctx, w, a) {
    if (a <= 0.01) return;
    const d = this.blanket, on = d.done;
    if (!on) groundShadow(ctx, w, d.x, d.y + 18, 50, 7, 0.12);
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(d.x, d.y);
    const r = Math.sin(this.t * 0.8) * 0.04, k = d.drape, e = ease(k);
    if (!on) this.blanketR0 = r;
    ctx.rotate(on ? lerp(this.blanketR0 || 0, -0.08, e) : r);
    // only over the back: the face stays free. It unfolds onto the hedgehog, no jump to size (8.12.2026)
    if (on) SPR.drawDrape(ctx, w, 'leaf-blanket', 0, 0, lerp(120, 104, e), lerp(74, 64, e), k);
    else SPR.draw(ctx, w, 'leaf-blanket', 0, 0, 120, 74);
    ctx.restore();
  }

  drawGreyClouds(ctx, w) {
    const C = this.grey;
    if (C.in <= 0.01 || C.k >= 1) return;
    const k = ease(C.k), a = C.in * (1 - clamp((C.k - 0.55) / 0.45));
    const pts = [[-1, 640, 200, 340], [0, 820, 120, 380], [1, 990, 210, 330], [-1, 730, 300, 300], [1, 900, 310, 300]];
    ctx.save();
    for (const [dir, x0, y0, wd] of pts) {
      const x = x0 + dir * 900 * k + (dir === 0 ? -900 * k : 0) + Math.sin(this.t * 0.3 + x0) * 6;
      const y = y0 + Math.sin(this.t * 0.25 + x0) * 4 - (dir === 0 ? 0 : 0);
      ctx.globalAlpha = a * 0.92;
      const im = SPR.img['cloud-1'] ? SPR.tinted(wd > 330 ? 'cloud-2' : 'cloud-1', w.tint.map(c => c * 0.62)) : null;
      if (im) { const kk = wd / im.width; ctx.drawImage(im, x - wd / 2, y - im.height * kk / 2, wd, im.height * kk); }
    }
    ctx.restore();
  }
  drawHoldProgress(ctx, w) {
    const C = this.grey;
    const cur = this.state === 'active' && this.curTask() && this.curTask().hold;
    if (C.gone || (!cur && !C.held && C.light < 0.01)) return;
    const c = this.holdPt;
    drawHoldRing(ctx, c.x, c.y, C.light, C.held ? 1 : 0.6 + 0.15 * Math.sin(w.t * 2.4), w.t);
  }

  /** soft lines join the lit stars into a little mountain of light over the peak */
  drawConstellation(ctx, w) {
    const vis = clamp((w.phaseF - 1.5) / 0.8);
    if (vis <= 0) return;
    const st = this.stars;
    ctx.lineCap = 'round';
    for (let i = 1; i < st.length; i++) {
      const a = Math.min(st[i - 1].lit, st[i].lit) * vis;
      if (a < 0.01) continue;
      ctx.strokeStyle = `rgba(210,222,255,${0.45 * a})`; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(st[i - 1].x, st[i - 1].y); ctx.lineTo(st[i].x, st[i].y); ctx.stroke();
    }
    const all = Math.min(...st.map(s => s.lit)) * vis;
    if (all > 0.01) drawGlow(ctx, PEAK.x, 160, 300, [170, 190, 255], 0.12 * all * (0.85 + 0.15 * Math.sin(this.t * 0.6)));
  }

  drawHalos(ctx, w) {
    if (this.haloA < 0.01 || this.dreamTarget > 0) return;
    const task = this.curTask();
    if (!task) return;
    const a = this.haloA;
    for (const pt of task.focus()) drawFocusMark(ctx, pt, a, w.t); // the shared mark, same in every world (9.12.2026)
    if (task.hint) task.hint(ctx, w, a);
    else this.drawHelperHand(ctx, w, task, a);
  }

  drawHelperHand(ctx, w, task, a) {
    if (this.state !== 'active') return;
    const pts = task.focus();
    const pt = pts.find(q => !q.weak && (q.a === undefined || q.a > 0.6));
    if (!pt) return;
    const idle = this.t - Math.max(this.lastAct || 0, this.activeAt || 0);
    const wait = task._acted ? CONFIG.handAgainAfter : pt.hand ? 1.5 : 3;
    const vis = a * clamp((idle - wait) / 1.2);
    if (vis <= 0.01 || this.activeTask) return;
    const tgt = pts.find(q => q.weak);
    if (tgt) {
      const cyc = (w.t % 3.4) / 3.4, k = ease(clamp((cyc - 0.2) / 0.6));
      const x = lerp(pt.x, tgt.x, k), y = lerp(pt.y, tgt.y, k), fade = Math.sin(Math.PI * clamp(cyc / 0.95));
      drawGlow(ctx, x, y, 30, [255, 246, 225], vis * 0.5 * fade);
      drawHand(ctx, x + 6, y + 8, 1, vis * fade, cyc > 0.15 && cyc < 0.85 ? 1 : 0);
      return;
    }
    SPR.tapHint(ctx, pt, vis, w.t, drawHand);
  }

  /** be a mountain: a big soft light around the whole mountain grows and shrinks with the breath */
  drawBreathCue(ctx, w) {
    const task = this.curTask();
    const rest = task && task.breathe && (this.state === 'active' || this.state === 'pause') ? clamp((this.t - this.activeAt) / 2) * (this.state === 'pause' ? clamp(1 - this.stateT) : 1) : 0;
    const cue = this.cueT >= 0 ? clamp(this.cueT / 1.5) * clamp((this.cueLen - this.cueT) / 2) : 0;
    const env = Math.max(rest, cue * 0.5);
    if (env < 0.01) return;
    const b = this.breath;
    drawGlow(ctx, PEAK.x, 330, 300 + 160 * b, [255, 236, 205], 0.16 * env * (0.45 + 0.55 * b));
    drawGlow(ctx, PEAK.x, PEAK.y + 30, 90 + 50 * b, [255, 246, 225], 0.2 * env * (0.4 + 0.6 * b));
  }
}

/* ---------------- boot ---------------- */
(function boot() {
  const canvas = document.getElementById('game');
  const audio = new AudioManager();
  const game = new MountainGame(canvas, audio);
  window.__game = game;
  if (typeof Lighting !== 'undefined') game.fx = Lighting.create(canvas);

  const startScreen = document.getElementById('start');
  const startBtn = document.getElementById('startBtn');
  const bar = document.getElementById('loadFill');
  let total = audio.fileCount + 26, done = 0;
  const L = window.Loader; // the story loading screen (js/loader.js): the little lights follow the progress
  const tick = () => { done++; const p = Math.min(1, done / total); bar.style.width = `${p * 100}%`; if (L) L.progress(p); };
  Promise.all([SPR.load('mountain/img/', n => { total += n - 26; }, tick), audio.prefetch(tick), L ? L.minWait : null]).then(() => {
    bar.style.width = '100%';
    if (L) L.ready();
    startScreen.classList.add('ready');
    startBtn.disabled = false;
  });

  startBtn.addEventListener('click', () => {
    const ready = audio.init();
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen({ navigationUI: 'hide' })
        .then(() => (screen.orientation && screen.orientation.lock ? screen.orientation.lock('landscape') : null))
        .catch(() => {});
    }
    startBtn.disabled = true;
    startScreen.classList.add('starting');
    Promise.resolve(ready).then(() => {
      startScreen.classList.add('hide');
      setTimeout(() => startScreen.remove(), 1800);
      game.start();
    });
  }, { once: true });

  const toggle = document.getElementById('devToggle');
  const panel = document.getElementById('devPanel');
  const clock = document.getElementById('devClock');
  if (new URLSearchParams(location.search).get('dev') === '0') toggle.remove();
  toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; });
  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (!game.running) { if (!startBtn.disabled) startBtn.click(); return; }
    if (b.dataset.phase) game.jumpTo(+b.dataset.phase);
    if (b.dataset.act === 'skip') game.skip();
  });
  setInterval(() => {
    if (panel.hidden) return;
    const s = Math.floor(game.totalT);
    clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${game.state}`;
  }, 500);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
