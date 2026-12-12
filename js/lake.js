'use strict';
/* ============================================================
   לילה טוב לאגם — Goodnight Lake · world 6 on the same engine
   One calm lake from sunset to night. Everything around it moves,
   splashes and stirs — the lake only waits, and becomes clear again.
   (uses particles.js, audio.js, entities.js helpers: SPR,
   Draggable, SkyStar, DreamBubble, drawGlow, drawHoldRing …)
   Virtual world 1600 × 900.
   ============================================================ */

const CONFIG = {
  W: 1600, H: 900,
  pauseAfterAction: 4,
  handAgainAfter: 20,
  stepGap: 2.5,
  introDelay: 1.5,
  transitionSec: [12, 12, 22],
  dreamLastLineAfter: 17,       // last line ~3s after the dream-entry line ends (it starts 2.2s in); was 30 — a ~17s empty gap (9.12.2026, NEW-SCREEN rule 32)
  nightlightMinutes: 20,
  lockAfterLastLine: 3,
  lockFadeSec: 8,
  breathIn: 4, breathOut: 6,    // be a lake: in 4s, out 6s
  restCycles: 1,                // rest: one full breath after the line ends (the cue starts with the line)
  waitSec: 3.5,                 // hands off: the mud settles while nobody touches (short — not a challenge)
  touchPause: 0.8,              // a touch during the wait only pauses it for a moment (never resets)
};

/* 22 narration points (lake/audio/narration-N.mp3)
    1 פתיחה             2 לפני הנופרים        3 עוד פרח (באמצע)          4 אחרי הנופרים
    5 לפני הברווזונים    6 אחרי הברווזונים     7 לפני האיילה              8 אחרי האיילה
    9 מעבר לדמדומים — האגם מתערבב
   10 לפני ההמתנה        11 אחרי ההמתנה        12 המים צלולים             13 גם אצלנו מתערבב
   14 נשימה — להיות אגם
   15 מעבר ללילה + לפני הגחליליות           16 אחרי הגחליליות
   17 לפני הירח (ליטוף) 18 אחרי הירח          19 לפני הכוכבים            20 אחרי הכוכבים
   21 כניסה לחלום        22 סיום */
// open and close on the same shot (9.12.2026, NEW-SCREEN rule 33); ?cz= to try another zoom
const CLOSE_ZOOM = +(new URLSearchParams(location.search).get('cz') || 0.9);
const NARRATION = { open: 1, transition: [9, 15, 21], last: 22 };

const HORIZON = 480;     // taps above this count as "sky"
const BG = { x0: -50, w: 1700, y0: -120 }; // the painted lake (1536 × 1024) in world units
const BK = BG.w / 1536;
const MIRROR = 498;      // the far shore line: reflections fold around it
// the water of the painting, in world units (measured from the clear/murky pair)
const WATER = [[-50, 583], [3, 576], [56, 535], [109, 514], [162, 513], [216, 506], [269, 506], [322, 503], [375, 503], [428, 502], [481, 499], [534, 500], [588, 499], [641, 498], [694, 498], [747, 496], [800, 496], [853, 496], [906, 494], [959, 492], [1012, 492], [1066, 491], [1119, 494], [1172, 493], [1225, 494], [1278, 495], [1331, 498], [1384, 501], [1438, 503], [1491, 505], [1544, 506], [1597, 554], [1649, 555], [1649, 894], [1597, 896], [1544, 928], [1491, 936], [1438, 959], [1384, 956], [1331, 969], [1278, 976], [1225, 968], [1172, 964], [1119, 961], [1066, 956], [1012, 947], [959, 936], [906, 929], [853, 924], [800, 913], [747, 905], [694, 899], [641, 890], [588, 875], [534, 863], [481, 864], [428, 854], [375, 838], [322, 832], [269, 825], [216, 814], [162, 794], [109, 782], [56, 700], [3, 679], [-50, 657]];
function inWater(x, y) { // point in polygon
  let c = false;
  for (let i = 0, j = WATER.length - 1; i < WATER.length; j = i++) {
    const [xi, yi] = WATER[i], [xj, yj] = WATER[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function waterPath(ctx) { ctx.beginPath(); WATER.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
const reflY = (y, k = 0.8) => MIRROR + (MIRROR - y) * k;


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
SPR.depth.mountain = 1.5; SPR.depth['mountain-autumn'] = 1.5; SPR.depth['mountain-winter'] = 1.3;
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
DreamBubble.prototype._lily = function (ctx, w) { ctx.rotate(Math.sin(w.t * 0.6) * 0.12); SPR.draw(ctx, null, 'lily', 0, 2, 40, 36); };
DreamBubble.prototype._reeds = function (ctx, w) { ctx.rotate(Math.sin(w.t * 0.7) * 0.1); SPR.draw(ctx, null, 'reeds', 0, 0, 26, 40); };
DreamBubble.prototype._shell = function (ctx, w) { ctx.rotate(Math.sin(w.t * 0.6) * 0.15); SPR.draw(ctx, null, 'shell', 0, 2, 38, 26); };

/* ============================================================
   Scene — sky, sun/moon, the lake (clear ↔ stirred), light on the water
   ============================================================ */
class LakeScene {
  constructor() {
    const r = seeded(20261202);
    this.bgStars = Array.from({ length: 170 }, () => ({ x: -500 + r() * 2600, y: -300 + r() * 720, s: 0.6 + r() * 1.6, ph: r() * TAU }));
    this.clouds = [
      { x: 80, y: 120, s: 0.9, v: 6, k: 0 }, { x: 560, y: 50, s: 0.7, v: 5, k: 1 },
      { x: 1350, y: 100, s: 0.85, v: 7, k: 0 }, { x: 1900, y: 170, s: 0.7, v: 6, k: 1 },
    ];
    this.sun = { x: 1265, y: 230, a: 1 };
    // soft glints that drift over the water (always a little motion in the picture)
    this.glints = Array.from({ length: 46 }, () => ({ x: r() * 1600, y: 0, k: r(), ph: r() * TAU, s: 0.5 + r() * 0.8 }));
    this.glints.forEach(g => { g.y = this.randomWaterY(g.x, r); });
    // the stirred water: slow round swirls of silt
    this.swirls = Array.from({ length: 14 }, () => ({ x: 120 + r() * 1400, y: 560 + r() * 300, rr: 40 + r() * 90, ph: r() * TAU, v: 0.25 + r() * 0.35, s: 70 + r() * 80 }));
    this.swirls = this.swirls.filter(s => inWater(s.x, s.y));
    // night: the waves that break the moon, bin by bin across the lake
    this.NB = 36; this.WX0 = -100; this.WBW = 1800 / 36;
    this.waves = new Float32Array(this.NB).fill(1); this.wavesT = new Float32Array(this.NB).fill(1);
  }
  /** settling: the water clears from the top down — 1 where the clearing front has already passed */
  clearF(y) { return this.clearLine == null ? 1 : clamp((this.clearLine - y) / 90); }
  randomWaterY(x, r = Math.random) { for (let i = 0; i < 30; i++) { const y = 520 + r() * 380; if (inWater(x, y)) return y; } return 700; }

  drawSky(ctx, w) {
    const p = w.pal;
    const g = ctx.createLinearGradient(0, -250, 0, 520);
    g.addColorStop(0, rgba(p.skyTop)); g.addColorStop(0.55, rgba(p.skyMid)); g.addColorStop(1, rgba(p.skyBot));
    ctx.fillStyle = g;
    ctx.fillRect(-1500, -3000, 4600, 4200);
  }
  drawBgStars(ctx, w) {
    const vis = clamp((w.phaseF - 1.1) / 1.3);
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
    const sx = this.sun.x, sy = 200 + 70 * w.sunSink + 200 * clamp(w.phaseF);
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

  /** the painting (one layer), mirrored to the sides for wide screens */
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
  img(w, name) { return SPR.has(name) ? (w.tint ? SPR.tinted(name, w.tint) : SPR.img[name]) : null; }
  /** clear lake ↔ stirred lake: the same painting, only the water differs */
  drawLand(ctx, w, murk) {
    if (murk < 0.995) this.layer(ctx, this.img(w, 'lake'), 1);
    if (murk > 0.005) this.layer(ctx, this.img(w, 'lake-murky'), murk);
  }

  /** soft slow swirls of silt in the stirred water */
  drawSwirls(ctx, w, murk) {
    if (murk < 0.02) return;
    ctx.save(); waterPath(ctx); ctx.clip();
    for (const s of this.swirls) {
      const st = clamp(1 - murk), an = w.t * s.v * (1 - 0.7 * st) + s.ph; // settling: the silt slows, shrinks and sinks
      for (let i = 0; i < 3; i++) {
        const a2 = an + i * 2.1, x = s.x + Math.cos(a2) * s.rr * (1 - 0.5 * st), y = s.y + 70 * st + Math.sin(a2) * s.rr * 0.35 * (1 - 0.5 * st);
        const left = 1 - this.clearF(y); // above the clearing front the silt is gone
        drawGlow(ctx, x, y, s.s, w.tc([120, 96, 60]), 0.22 * murk * left);
        drawGlow(ctx, x + 20, y - 6, s.s * 0.45, w.tc([196, 170, 120]), 0.16 * murk * left);
      }
    }
    ctx.restore();
  }

  /** glints drifting on the water (sunset gold → moonlight silver) */
  drawGlints(ctx, w, amt) {
    if (amt < 0.01) return;
    const night = clamp((w.phaseF - 1.3) / 1);
    const c = mixRgb([255, 236, 200], [210, 224, 255], night);
    for (const g of this.glints) {
      g.k = (g.k + 0.0016) % 1;
      const a = Math.sin(Math.PI * g.k) * (0.5 + 0.5 * Math.sin(w.t * 1.3 + g.ph)) * this.clearF(g.y);
      const x = g.x + Math.sin(w.t * 0.2 + g.ph) * 12, y = g.y;
      ctx.strokeStyle = rgba(c, 0.32 * a * amt);
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x - 16 * g.s, y); ctx.quadraticCurveTo(x, y - 2.5, x + 16 * g.s, y); ctx.stroke();
    }
  }

  /** the sun's road on the water (sunset): a broken column of warm light */
  drawSunRoad(ctx, w, murk) {
    const S = this.sun;
    if (S.a < 0.01) return;
    const a0 = S.a * (1 - 0.75 * (this.clearLine == null ? murk : 0));
    for (let y = MIRROR + 10; y < 900; y += 16) {
      const k = (y - MIRROR) / 400;
      const x = S.x + Math.sin(w.t * 1.1 + y * 0.07) * 14 * (0.4 + k);
      if (!inWater(x, y)) continue;
      const a = a0 * (this.clearLine == null ? 1 : this.clearF(y)); // settling: the road returns as the water clears
      drawGlow(ctx, x, y, 70 * (1 - k * 0.4), [255, 214, 160], 0.2 * a * (1 - k * 0.7));
      ctx.strokeStyle = `rgba(255,236,200,${0.45 * a * (1 - k * 0.8)})`; ctx.lineWidth = 3;
      const L = 40 * (1 - k * 0.5) * (0.6 + 0.4 * Math.sin(w.t * 1.7 + y));
      ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.stroke();
    }
  }

  waveAt(x) {
    const f = (x - this.WX0) / this.WBW - 0.5, i = Math.floor(f), t = f - i;
    const a = this.waves[clamp(i, 0, this.NB - 1)], b = this.waves[clamp(i + 1, 0, this.NB - 1)];
    return clamp(lerp(a, b, ease(clamp(t))));
  }
  waveLevel(x0 = 0, x1 = 1600) {
    let s = 0, n = 0;
    for (let i = 0; i < this.NB; i++) { const bx = this.WX0 + (i + 0.5) * this.WBW; if (bx >= x0 && bx <= x1) { s += this.waves[i]; n++; } }
    return n ? s / n : 0;
  }
  /** night: rows of moonlit waves across the lake — they calm exactly where the hand strokes */
  drawWaves(ctx, w, vis) {
    if (vis < 0.01) return;
    ctx.lineCap = 'round';
    for (let row = 0; row < 9; row++) {
      const y0 = 540 + row * 38;
      for (let x = -60; x < 1680; x += 46) {
        const wv = this.waveAt(x), y = y0 + Math.sin(w.t * 1.6 + x * 0.02 + row) * 6 * wv;
        if (!inWater(x, y)) continue;
        const L = 18 + 10 * wv, a = vis * (0.12 + 0.38 * wv) * (0.6 + 0.4 * Math.sin(w.t * 2 + x * 0.05 + row * 1.7));
        ctx.strokeStyle = rgba(w.tc([235, 242, 255]).map(c => Math.min(255, c * 1.6)), a);
        ctx.lineWidth = 2 + wv * 1.5;
        ctx.beginPath(); ctx.moveTo(x - L, y); ctx.quadraticCurveTo(x, y - 5 * wv - 1, x + L, y); ctx.stroke();
      }
    }
  }
}

/* ============================================================
   Entities
   ============================================================ */
/* living characters of the lake (eyes in sprite pixels, see LIVE in entities.js) */
Object.assign(SPR.walk, { duckling: { n: 10, m: 0.25 }, frog: { n: 24, m: 0.7 }, deer: { n: 11, m: 0.25, fps: 10 } }); // paddling; the frog's one real jump (AI video, 7.12.2026); the deer's real walk in (12.12.2026)
const FROG_LEAP = [0.22, 0.62]; // the part of the painted jump where the frog is really in the air (it travels only then)
/* painted one-shot clips for the lake (AI video → frames, 7.12.2026) — see CLIPS in entities.js */
Object.assign(CLIPS, {
  'deer-drink': { base: 'deer', n: 41, m: 0.25, fps: 8 }, // bows to the water, sips, lifts her head again
  'deer-nap': { base: 'deer', n: 41, m: 0.25, fps: 8, sleep: true },
  'frog-nap': { base: 'frog', n: 41, m: 0.25, fps: 8, sleep: true },
  'duck-mom-nap': { base: 'duck-mom', n: 41, m: 0.25, fps: 8, sleep: true },
  'duck-dad-nap': { base: 'duck-dad', n: 41, m: 0.25, fps: 8, sleep: true },
  'duckling-nap': { base: 'duckling', n: 41, m: 0.25, fps: 8, sleep: true },
  'duck-mom-sleepyawn': { base: 'duck-mom', n: 41, m: 0.25, fps: 9, sleep: true }, // yawning in their sleep, inside the closing close-up (12.12.2026)
  'duck-dad-sleepyawn': { base: 'duck-dad', n: 41, m: 0.25, fps: 9, sleep: true },
});
/** start a falling-asleep clip, or doze off the old way when its frames aren't there */
function napOrDoze(c, name) { if (c.sleep > 0.5 || c.clip) return; if (!clipStart(c, name)) c.sleepTarget = 1; }
Object.assign(LIVE, {
  frog: { eyes: [[273, 55, 17, 18, 1.4], [372, 41, 10, 13, 1.45]], belly: 0.6 }, // the new side-view frog (7.12.2026)
  'duck-mom': { eyes: [[302, 76, 10, 9, 1.45]], belly: 0.6 },
  'duck-dad': { eyes: [[310, 88, 9, 10, 1.45]], belly: 0.6 },
  duckling: { eyes: [[166, 74, 7, 8, 1.5]], belly: 0.6 },
  deer: { eyes: [[70, 127, 11, 11, 1.4]], belly: 0.55 },
  fish: { eyes: [[248, 116, 10, 11, 1.4]], belly: 0.5 },
});

/** an animal with an awake + asleep painting. dir: 1 = painted facing right, -1 = facing left */
class Critter {
  constructor(name, x, y, wd, ht, dir = 1) {
    Object.assign(this, { name, x, y, wd, ht, dir });
    this.sleep = 0; this.sleepTarget = 0; this.blinkT = 0; this.wig = 0; this.flip = 1; this.scale = 1; this.lean = 0; this.lift = 0;
    this.go = null; this.eyes = new Eyes((x * 0.013) % 2); this.bob = 0; this.floats = false;
  }
  get pos() { return { x: this.x, y: this.y - this.ht * this.scale * 0.95 }; }
  get moving() { return !!this.go; }
  hit(px, py) { return dist(px, py, this.x, this.y - this.ht * 0.5) < Math.max(55, this.ht * 0.6); }
  blink() { if (this.blinkT > 0) return false; this.blinkT = 0.5; return true; }
  face(tx) { if (Math.abs(tx - this.x) > 4) this.flip = (tx >= this.x ? 1 : -1) * this.dir; }
  /** hop/walk/swim to (tx, ty) in `dur` seconds with `hops` little jumps */
  moveTo(tx, ty, dur, hops = 3, h = 26, done) {
    this.go = { x0: this.x, y0: this.y, tx, ty, k: 0, dur, hops, h, done };
    this.face(tx);
  }
  update(dt, t = 0) {
    this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6));
    clipTick(this, dt);
    this.blinkT = Math.max(0, this.blinkT - dt); this.wig *= Math.exp(-dt * 2);
    this.bob = this.floats ? Math.sin(t * 1.1 + this.x * 0.01) * 2.5 : 0;
    const m = this.go;
    const painted = this.hopPaint && SPR.hasWalk(this.name);
    if (m) {
      m.k = Math.min(1, m.k + dt / m.dur);
      if (painted) { // one painted jump per move, frame by frame: crouch, leap (it travels only in the air), land, settle
        const kl = clamp((m.k - FROG_LEAP[0]) / (FROG_LEAP[1] - FROG_LEAP[0])), e = ease(kl);
        this.x = lerp(m.x0, m.tx, e); this.y = lerp(m.y0, m.ty, e);
        this.lift = Math.sin(Math.PI * kl) * m.h * 0.3; // the painting carries most of the jump
      } else {
        const e = smoothWalk(m.k);
        this.x = lerp(m.x0, m.tx, e); this.y = lerp(m.y0, m.ty, e);
        this.lift = m.hops && !this.walkPaint ? Math.abs(Math.sin(Math.PI * m.hops * m.k)) * m.h : 0; // painted walk: the legs carry it, no code hops
      }
      if (m.k >= 1) { this.go = null; this.lift = 0; if (m.done) m.done(this); }
    }
    if (this.walkPaint) SPR.walkStep(this, !!this.go, dt); // a real walk cycle while she moves (deer, 12.12.2026)
    if (this.hopPaint) {
      SPR.walkStep(this, !!this.go, dt);
      if (this.go && painted) this.walkT = Math.min(0.999, this.go.k) * SPR.walk[this.name].n / 12;
    }
  }
  draw(ctx, w, shadow = true, a = 1) {
    if (a <= 0.01) return;
    const s = this.sleep, sc = this.scale;
    if (shadow) groundShadow(ctx, w, this.x, this.y - 2, this.wd * 0.36 * sc * (1 - this.lift / 90), 7);
    ctx.save(); ctx.globalAlpha *= a;
    ctx.translate(this.x, this.y - this.lift + this.bob);
    ctx.rotate(Math.sin(this.wig * 10) * 0.05 * this.wig + this.lean);
    const sq = this.sq || 0;
    ctx.scale(this.flip * sc * (1 + sq), sc * (1 - sq));
    const lid = Math.max(this.eyes.at(w), this.blinkT > 0 ? Math.sin(Math.PI * clamp(this.blinkT / 0.5)) * 1.2 : 0);
    const still = this.go || this.still;
    const br = still ? 0 : w.breath(this.x * 0.01, s);
    const pair = () => drawWithClip(ctx, w, this, 0, -this.ht / 2, this.wd, this.ht, () =>
      SPR.drawLivePairWalk(ctx, w, this, this.name, this.name + '-sleep', 0, -this.ht / 2, this.wd, this.ht, s, br, lid));
    const N = this.neck, bend = N ? N.bend : 0;
    if (bend < 0.005) pair();
    else { // head and neck bow down as one piece around the base of the neck (in painted space, facing left)
      const P = ([u, v]) => [(u - 0.5) * this.wd, (v - 1) * this.ht];
      const poly = pts => { ctx.beginPath(); pts.map(P).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
      const [px, py] = P(N.pivot);
      const piece = (a, clipExtra) => {
        ctx.save(); ctx.translate(px, py); ctx.rotate(-a); ctx.translate(-px, -py);
        poly(N.head); ctx.clip();
        if (clipExtra) { poly(N.collar); ctx.clip(); } // only a thin band of neck just above the joint
        pair(); ctx.restore();
      };
      ctx.save(); poly(N.body); ctx.clip(); pair(); ctx.restore();
      for (let i = 1; i < 14; i++) piece(bend * i / 14, true); // fills the bend with neck fur, no gap at the joint
      piece(bend, false);
    }
    ctx.restore();
  }
}

/** soft rings on the water around anything that floats */
function waterRing(ctx, w, x, y, rx, a = 1, t = 0) {
  for (let i = 0; i < 2; i++) {
    const k = ((t * 0.35 + i * 0.5) % 1);
    ctx.strokeStyle = rgba(w.tc([235, 245, 250]).map(c => Math.min(255, c * 1.4)), 0.28 * a * (1 - k));
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, rx * (0.8 + 0.5 * k), rx * (0.8 + 0.5 * k) * 0.22, 0, 0, TAU); ctx.stroke();
  }
}

/** a tall painting that bends from its root in the wind: drawn in thin bands, each one shifted more the higher it is */
function bendDraw(ctx, w, name, cx, cy, wd, ht, t, amp = 9) {
  const N = 16, top = cy - ht / 2;
  const sway = Math.sin(t * 0.8) * 0.65 + Math.sin(t * 1.9 + 1) * 0.25 + Math.sin(t * 0.31) * 0.35;
  for (let i = 0; i < N; i++) {
    const y0 = top + ht * i / N, h = ht / N + 1, v = 1 - (i + 0.5) / N; // v: 1 at the tips, 0 at the root
    ctx.save(); ctx.beginPath(); ctx.rect(cx - wd, y0, wd * 2, h); ctx.clip();
    ctx.translate(amp * sway * v * v, 0);
    SPR.draw(ctx, w, name, cx, cy, wd, ht); ctx.restore();
  }
}
/** a fish (painted facing right) whose tail half sways up and down while the head stays still */
function tailDraw(ctx, w, name, cx, cy, wd, ht, ph, amp) {
  const N = 12, left = cx - wd / 2;
  for (let i = 0; i < N; i++) {
    const x0 = left + wd * i / N, u = 1 - (i + 0.5) / N, k = Math.max(0, (u - 0.45) / 0.55); // k: 0 from mid-body to the head, 1 at the tail tip
    ctx.save(); ctx.beginPath(); ctx.rect(x0, cy - ht, wd / N + 1, ht * 2); ctx.clip();
    ctx.translate(0, Math.sin(ph - u * 2) * amp * k * k);
    SPR.draw(ctx, w, name, cx, cy, wd, ht); ctx.restore();
  }
}

/** a closed water-lily bud on its pad that opens into a flower */
class Lily {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.open = false; this.k = 0; }
  get top() { return { x: this.x, y: this.y - 40 }; }
  hit(px, py) { return !this.open && dist(px, py, this.x, this.y - 34) < 72; }
  force() { this.open = true; this.k = 1; }
  update(dt) { if (this.open) this.k = Math.min(1, this.k + dt / 3); } // opens slowly, so the unfurling is seen
  bob(t) { return Math.sin(t * 0.9 + this.i * 2) * 2.2; }
  draw(ctx, w, t) {
    const y = this.y + this.bob(t), pop = 1 + 0.12 * Math.sin(Math.PI * this.k);
    waterRing(ctx, w, this.x, y + 6, 70, 0.7, t + this.i);
    ctx.save(); ctx.translate(this.x, y); ctx.scale(pop, pop);
    const a0 = ctx.globalAlpha;
    // opening (7.12.2026): the bud swells a little and fades, while the flower unfurls from its heart outward —
    // it grows from small and turns softly into place, seen through a widening soft window (flower heart ≈ (0, -57))
    const e = ease(this.k), FY = -57;
    if (this.k < 0.99) {
      ctx.save(); ctx.globalAlpha = a0 * (1 - ease(clamp((this.k - 0.2) / 0.6)));
      ctx.translate(0, FY); ctx.scale(1 + 0.16 * e, 1 - 0.08 * e); ctx.translate(0, -FY);
      SPR.draw(ctx, w, 'lily-bud', 0, -40, 150, 132); ctx.restore();
    }
    if (this.k > 0.01) {
      ctx.save(); ctx.globalAlpha = a0 * ease(clamp(this.k / 0.4));
      if (this.k < 0.99) { const rx = lerp(16, 130, e); ctx.beginPath(); ctx.ellipse(0, FY, rx, rx * 0.8, 0, 0, TAU); ctx.clip(); }
      ctx.translate(0, FY); ctx.rotate((1 - e) * 0.3); ctx.scale(0.55 + 0.45 * e, 0.55 + 0.45 * e); ctx.translate(0, -FY);
      SPR.draw(ctx, w, 'lily', 0, -40, 150, 132); ctx.restore();
    }
    ctx.globalAlpha = a0;
    ctx.restore();
  }
}

/** expanding soft rings where something touched the water */
class Ripples {
  constructor() { this.list = []; }
  add(x, y, n = 3, size = 1, delay = 0.45) { for (let i = 0; i < n; i++) this.list.push({ x, y, k: -i * delay, size }); }
  update(dt) { this.list = this.list.filter(r => (r.k += dt / 2.6) < 1); }
  draw(ctx, w) {
    for (const r of this.list) {
      if (r.k <= 0) continue;
      const R = (14 + 120 * ease(r.k)) * r.size;
      ctx.strokeStyle = rgba(w.tc([240, 248, 255]).map(c => Math.min(255, c * 1.5)), 0.55 * (1 - r.k));
      ctx.lineWidth = 3 * (1 - r.k) + 1;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, R, R * 0.3, 0, 0, TAU); ctx.stroke();
    }
  }
}

/** a firefly hiding by the shore — lit by a touch, then it glows twice: in the air and in the water */
class Firefly {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.on = false; this.lit = 0; this.ph = i * 1.7; }
  hit(px, py) { return !this.on && dist(px, py, this.x, this.y) < 70; }
  force() { this.on = true; this.lit = 1; }
  update(dt) { this.lit += ((this.on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 1.2)); }
  /** a firefly's own soft blink (7.12.2026): glows up gently, stays a moment, fades slowly, rests dim — each at its own pace */
  flash(t) {
    const P = 3.1 + (this.i % 3) * 0.85, u = ((t + this.ph * 1.3) % P) / P;
    const b = u < 0.2 ? ease(u / 0.2) : u < 0.42 ? 1 : u < 0.78 ? 1 - ease((u - 0.42) / 0.36) : 0;
    return 0.42 + 0.58 * b;
  }
  /** where it is: x, y on screen, and gy = the water surface under it (its double lies as far below gy as it flies above) */
  at(t) {
    const home = { x: this.x + Math.sin(t * 0.7 + this.ph) * 26 * this.lit, y: this.y + Math.sin(t * 1.1 + this.ph * 2) * 14 * this.lit, gy: MIRROR };
    if (this.flyAt == null) return home;
    const u = t - this.flyAt - this.i * FLY.gap; // a chain of lights: each one follows the one before
    if (u <= 0 || u >= FLY.out + FLY.loop + FLY.back) return home;
    const ring = th => ({ x: FLY.cx + FLY.rx * Math.cos(th), gy: FLY.cy + FLY.ry * Math.sin(th), h: FLY.h });
    const hm = { x: home.x, gy: MIRROR, h: MIRROR - home.y }, start = ring(Math.PI);
    let q;
    if (u < FLY.out) { // out over the water to the broken moon, in a soft arc
      const k = ease(u / FLY.out);
      q = { x: lerp(hm.x, start.x, k), gy: lerp(hm.gy, start.gy, k), h: lerp(hm.h, start.h, k) + 50 * Math.sin(Math.PI * k) };
    } else if (u < FLY.out + FLY.loop) { // one slow ring around the moon in the water
      const k = (u - FLY.out) / FLY.loop;
      q = ring(Math.PI + TAU * k); q.h += 10 * Math.sin(TAU * 2 * k);
    } else { // home again, to the very same spot
      const k = ease((u - FLY.out - FLY.loop) / FLY.back);
      q = { x: lerp(start.x, hm.x, k), gy: lerp(start.gy, hm.gy, k), h: lerp(start.h, hm.h, k) + 50 * Math.sin(Math.PI * k) };
    }
    const bob = Math.sin(t * 3 + this.ph) * 4;
    return { x: q.x, y: q.gy - q.h + bob, gy: q.gy };
  }
  flying(t) { return this.flyAt != null && t > this.flyAt && t < this.flyAt + this.i * FLY.gap + FLY.out + FLY.loop + FLY.back; }
  drawGlow(ctx, w, vis) { // additive
    if (vis <= 0.01) return;
    const p = this.at(w.t), pulse = this.flash(w.t);
    const nb = this.isNext && !this.on ? 0.5 + 0.5 * Math.sin(w.t * 3) : 0;
    if (!this.on) { // hiding: a faint flicker; the next one pulses big and bright
      drawGlow(ctx, p.x, p.y, 14 + nb * 30, [255, 230, 140], (0.18 + 0.1 * Math.sin(w.t * 1.7 + this.ph) + nb * 0.5) * vis);
      return;
    }
    const l = this.lit * vis;
    drawGlow(ctx, p.x + 8, p.y + 8, 90, [255, 214, 120], 0.35 * l * pulse);
    drawGlow(ctx, p.x + 8, p.y + 8, 22, [255, 246, 200], 0.8 * l * pulse);
  }
  /** …and once more in the water — drawn in the water layer, so lilies and the pad cover it (never on top of them) */
  drawReflection(ctx, w, vis) { // additive
    if (vis <= 0.01 || !this.on) return;
    const p = this.at(w.t), pulse = this.flash(w.t), l = this.lit * vis;
    const ry = p.gy + (p.gy - p.y) * 0.8; // mirrored around the water right under it, all along the flight
    if (!inWater(p.x, ry)) return;
    const wob = Math.sin(w.t * 2 + this.ph) * 4, fb = this.flying(w.t) ? 1.4 : 1; // in flight the double glows a little brighter, so it's seen all the way
    drawGlow(ctx, p.x + 8 + wob, ry, 70, [255, 214, 120], 0.22 * l * pulse * fb);
    drawGlow(ctx, p.x + 8 + wob, ry, 16, [255, 240, 190], Math.min(0.85, 0.55 * l * pulse * fb));
  }
  draw(ctx, w, vis) {
    if (this.lit < 0.05 || vis <= 0.01) return;
    const p = this.at(w.t);
    if (this.flying(w.t)) { const p2 = this.at(w.t + 0.05); if (Math.abs(p2.x - p.x) > 0.3) this.face = p2.x < p.x ? -1 : 1; } else this.face = 1;
    ctx.save(); ctx.globalAlpha *= this.lit * vis; ctx.translate(p.x, p.y);
    if (this.face === -1) ctx.scale(-1, 1); // looks where it flies
    ctx.rotate(Math.sin(w.t * 1.4 + this.ph) * 0.12);
    SPR.draw(ctx, null, 'firefly', 0, 0, 54, 48);
    ctx.globalCompositeOperation = 'lighter'; // the glowing tail breathes with the blink
    drawGlow(ctx, -19, 13, 13, [255, 236, 150], 0.55 * this.flash(w.t));
    ctx.restore();
  }
}


/* ============================================================
   Game
   ============================================================ */
const LILIES = [[560, 650, 0], [800, 684, 1], [1040, 640, 2]];
const DUCKLINGS = [[930, 812], [700, 850], [480, 808], [330, 790]];
const NEST = [[1150, 806], [1214, 822], [1282, 828], [1348, 818]]; // beside mum and dad
const DEER_SPOT = { x: 185, y: 846 }, DRINK = { x: 290, y: 800 };
const DRINK_SIPS = [2, 2.5, 3.2]; // seconds into the painted drink where her muzzle touches the water
const DRINK_MUZZLE = { u: 0.03, v: 0.66 }; // her muzzle at the lowest point, as a fraction of one clip frame (measured from the strip)
const DEER_NECK = {
  head: [[-0.1, -0.1], [0.6, -0.1], [0.6, 0.33], [0.5, 0.36], [0.19, 0.52], [-0.1, 0.52]],
  body: [[0.6, -0.1], [1.1, -0.1], [1.1, 1.1], [-0.1, 1.1], [-0.1, 0.52], [0.19, 0.52], [0.5, 0.36], [0.6, 0.33]],
  collar: [[0.17, 0.53], [0.52, 0.355], [0.5, 0.27], [0.17, 0.43]],
  pivot: [0.37, 0.45], bend: 0,
};
// once all four glow: they fly in a chain to the broken moon in the water, ring it once, and go home (once only)
const FLY = { gap: 0.8, out: 2.6, loop: 5.2, back: 3, cx: 1030, cy: 800, rx: 140, ry: 42, h: 110 };
const FIREFLIES = [[300, 446], [680, 408], [920, 432], [1330, 414]]; // x chosen so each double in the water falls between the lilies
const STARS = [[250, 175], [400, 100], [560, 152], [720, 92], [860, 168]];
const MOON = { x: 1010, y: 112 }, MOON_REFL = { x: 1010, y: 808 }; // the moon's double lies in open water, clear of the ducks
const BOTTOM = { fish: [[620, 842, 0.9], [880, 862, 1], [1110, 846, 0.85]], shells: [[760, 884], [1010, 892], [470, 846]] };

class LakeGame {
  constructor(canvas, audio) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio;
    this.scene = new LakeScene();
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
    this.haloA = 0; this.dreamTarget = 0; this.dreamAmt = 0; this.dreamT = 0; this.deerLie = 0;
    this.cueT = -1; this.cueLen = 16; this.totalT = 0;
    this.narrUntil = 0; this.openSaid = false; this.quietUntil = 0; this.dreamLines = null; this.lockAt = 0;
    const S = this.scene;
    S.waves.fill(1); S.wavesT.fill(1);
    this.murk = 0; this.murkT = 0; this.stirAt = -1; this.clarity = 0;
    this.wait = { k: 0, pauseUntil: 0, started: false, soundAt: -99, done: false };
    this.moonWhole = false;
    this.ripples = new Ripples();
    this.lilies = LILIES.map(([x, y, i]) => new Lily(x, y, i));
    this.pad = { x: 340, y: 704 };
    this.frog = new Critter('frog', this.pad.x, this.pad.y + 4, 140, 103, 1); // side view, facing right (7.12.2026)
    this.frog.floats = false; this.frog.hopPaint = true;
    this.mom = new Critter('duck-mom', 1262, 750, 152, 120, 1); this.mom.flip = -1; this.mom.floats = true;
    this.dad = new Critter('duck-dad', 1412, 760, 152, 126, 1); this.dad.flip = -1; this.dad.floats = true;
    this.ducklings = DUCKLINGS.map(([x, y], i) => {
      const c = new Critter('duckling', x, y, 68, 58, 1); c.floats = true; c.i = i;
      c.drag = new Draggable(x, y, NEST[i][0], NEST[i][1], { hitR: 70, snap: 140, path: true, travel: { speed: 95 }, zone: (x, y) => { y = clamp(y, 735, 885); return { x: clamp(x, 180 + (y - 740) * 1.1, 1480), y }; }, /* in the water only, not on the grass bank; its wake is drawn by the world */ onArrive: f => this.ducklingHome(c, f) });
      return c;
    });
    this.deer = new Critter('deer', -160, DEER_SPOT.y, 172, 226, -1);
    this.deer.shown = false; this.deer.walkPaint = true; this.drinkT = -1; this.deer.neck = { ...DEER_NECK };
    this.fish = new Critter('fish', 700, 780, 92, 74, 1); this.fishLeap = null;
    this.fireflies = FIREFLIES.map(([x, y], i) => new Firefly(x, y, i));
    this.stars = STARS.map(([x, y], i) => new SkyStar(x, y, i));
    this.shooting = []; this.nextShoot = 30;
    const g2 = this;
    const inDream = o => ({ get sleep() { return g2.dreamAmt > 0.4 ? o.sleep : 0; }, get pos() { return o.pos; } });
    const family = { get sleep() { return g2.dreamAmt > 0.4 ? g2.mom.sleep : 0; }, get pos() { return { x: 1290, y: 660 }; } };
    const fishBed = { get sleep() { return g2.dreamAmt > 0.4 ? 1 : 0; }, get pos() { return { x: 880, y: 790 }; } };
    this.bubbles = [
      new DreamBubble(inDream(this.frog), 'lily', 0, 0, -40),
      new DreamBubble(family, 'moon', 1, 0, -30),
      new DreamBubble(inDream(this.deer), 'reeds', 2, 10, -40),
      new DreamBubble(fishBed, 'shell', 3, 0, -40),
    ];
    camOpen(this, CLOSE_ZOOM, () => ({ x: (this.mom.x + this.dad.x) / 2, y: (this.mom.y + this.dad.y) / 2 - 55 })); // the opening shot: only the main character
    this.particles = new Particles();
    this.tasks = [
      [this.taskLilies(), this.taskDucklings(), this.taskDeer()],
      [this.taskWait(), this.taskRest()],
      [this.taskFireflies(), this.taskMoon(), this.taskStars()],
    ];
    document.body.classList.remove('dream');
  }

  /* --- sunset 1: three water-lily buds open one by one; the frog hops to every new flower --- */
  taskLilies() {
    const g = this, F = () => g.frog;
    const q = this.seq(() => g.lilies, b => b.open);
    let saidMid = false;
    return {
      before: 2, after: 4,
      focus: () => { if (F().moving) return []; const b = q.next(); return b ? [{ x: b.x, y: b.y - 34 + b.bob(g.t), r: 62, a: q.fade(), strong: true }] : []; },
      down(p) {
        if (F().moving) return false;
        const b = q.next();
        if (!b || !b.hit(p.x, p.y)) return false;
        b.open = true;
        const n = g.lilies.filter(x => x.open).length;
        g.audio.play('seq-lilies', n - 1);
        g.particles.sparkles(b.x, b.y - 40, 10, [255, 206, 222], 40);
        g.particles.petals(b.x, b.y - 40, [255, 220, 230]);
        // the frog hops over and sits on the open flower's pad
        setTimeout(() => F().moveTo(b.x + 34, b.y + 2, 1.7, 1, 90, f => {
          f.wig = 0.5; f.lily = b;
          g.ripples.add(f.x, f.y + 4, 2, 0.6);
          if (n === 1 && !saidMid) { saidMid = true; g.narrate(3, 'prompt'); }
        }), 500);
        return true;
      },
      get done() { return g.lilies.every(b => b.open) && !F().moving && !!F().lily && F().lily === g.lilies[2]; },
      force() { g.lilies.forEach(b => b.force()); const b = g.lilies[2]; F().go = null; F().x = b.x + 34; F().y = b.y + 2; F().lily = b; },
    };
  }

  /* --- sunset 2: four ducklings drift apart — drag each (half way is enough) back to mum and dad --- */
  taskDucklings() {
    const g = this;
    const cur = () => g.ducklings.find(c => !c.drag.done);
    const q = this.seq(() => g.ducklings, c => c.drag.done);
    let holding = null;
    const T = {
      before: 5, after: 6,
      focus: () => {
        const c = q.next();
        if (!c || g.ducklings.some(x => x.drag.travelling)) return [];
        const d = c.drag, pts = [];
        if (holding !== d) pts.push({ x: d.x, y: d.y - 30, r: 56, a: q.fade(), strong: d.tapMode });
        pts.push(d.tapMode ? { x: d.tx, y: d.ty - 26, r: 50, a: 0.5 } : { x: d.tx, y: d.ty - 26, r: 50, weak: !holding, strong: !!holding, a: q.fade() });
        return pts;
      },
      down(p) {
        const c = q.next();
        if (!c || g.ducklings.some(x => x.drag.travelling) || !c.drag.hit(p.x, p.y + 28)) return false;
        holding = c.drag; c.drag.down(p.x, p.y); g.audio.play('drag');
        return true;
      },
      move(p) { if (holding) holding.move(p.x, p.y); },
      up() { if (holding) { holding.up(); if (holding.tapMode && !holding.tapHinted) { holding.tapHinted = true; T._acted = false; } } holding = null; },
      get done() { return g.ducklings.every(c => c.drag.done) && g.t - (g.lastDuckAt || 0) > 1.5; },
      force() { g.ducklings.forEach(c => { if (!c.drag.done) c.drag.force(); c.x = c.drag.x; c.y = c.drag.y; c.flip = 1; }); g.lastDuckAt = -9; },
    };
    return T;
  }
  ducklingHome(c, forced) {
    c.flip = 1; c.wig = 0.6; this.lastDuckAt = this.t;
    if (forced) return;
    const n = this.ducklings.filter(x => x.drag.done).length;
    this.audio.play('seq-ducklings', n - 1);
    this.particles.sparkles(c.x, c.y - 30, 8, [255, 236, 170], 30);
    this.ripples.add(c.x, c.y, 2, 0.5);
    this.mom.wig = 0.4; this.dad.wig = 0.3;
  }

  /* --- sunset 3: the deer comes to drink — touch the water beside her, and the rings spread slowly --- */
  taskDeer() {
    const g = this, D = () => g.deer;
    let touched = -1;
    return {
      before: 7, after: 8,
      onPrompt() { // she walks in while the line plays
        D().shown = true;
        D().moveTo(DEER_SPOT.x, DEER_SPOT.y, 4.2, 7, 4, d => { d.face(DRINK.x + 200); d.arrived = true; }); // stops facing the water
      },
      focus: () => (D().arrived && touched < 0 ? [{ x: DRINK.x, y: DRINK.y, r: 62, strong: true }] : []),
      down(p) {
        if (!D().arrived || touched >= 0 || dist(p.x, p.y, DRINK.x, DRINK.y) > 130) return false;
        touched = g.t;
        if (clipStart(D(), 'deer-drink')) g.drinkClip = 0; else g.drinkT = 0; // the painted drink (AI video), or the old bowing neck
        g.audio.play('ripple');
        g.ripples.add(DRINK.x, DRINK.y, 4, 1.25, 0.6);
        return true;
      },
      get done() { return touched >= 0 && g.t - touched > 5.5; },
      force() { touched = 1; Object.assign(D(), { go: null, x: DEER_SPOT.x, y: DEER_SPOT.y, shown: true, arrived: true }); D().face(DRINK.x + 200); g.drinkT = 99; },
    };
  }

  /* --- dusk 1: the lake got all stirred up — hands off and wait: the mud settles by itself --- */
  taskWait() {
    const g = this, W = () => g.wait;
    return {
      before: 10, after: [12, 13], // line 11 ("the mud settles slowly…") plays DURING the settling, not after it
      focus: () => [],
      hint() {},
      down(p) { // a touch only pauses the settling for a moment (and makes a little ring) — never resets it
        if (W().done) return false;
        W().pauseUntil = g.t + CONFIG.touchPause;
        if (inWater(p.x, p.y)) g.ripples.add(p.x, p.y, 1, 0.6);
        g.audio.fadeCurrent(0.4);
        return true;
      },
      onUpdate(dt) {
        const w = W();
        if (w.done) return;
        if (g.pid === null && g.t >= w.pauseUntil) {
          if (!w.started) { // the first hands-off moment: one settle sound, and the voice tells it while it happens
            w.started = true; g.audio.play('settle');
            const t0 = g.narrUntil; g.narrate(11, 'soft');
            // the mud takes as long as the line (a touch pauses it, the voice goes on) — never shorter than waitSec
            w.dur = Math.max(CONFIG.waitSec, g.narrUntil > t0 ? g.narrUntil - g.t - 0.6 : 0);
          }
          w.k = Math.min(1, w.k + dt / (w.dur || CONFIG.waitSec));
        }
        if (w.k >= 1) {
          w.done = true; g.clearAt = g.t;
          g.audio.play('clear');
          g.particles.sparkles(820, 812, 16, [230, 245, 255], 160);
        }
      },
      get done() { return W().done && g.murk < 0.08; },
      force() { Object.assign(W(), { k: 1, done: true, started: true }); g.murk = g.murkT = 0; g.clearAt = null; },
    };
  }

  /* --- dusk 2: be a lake — the water rises and falls with the breath --- */
  taskRest() {
    const g = this;
    const L = (CONFIG.breathIn + CONFIG.breathOut) * CONFIG.restCycles;
    return {
      before: 14, activeWithLine: true,
      focus: () => [], hint() {}, down() { return false; },
      get done() { return g.state === 'active' && g.t > (g.lineEnd || 0) + L; },
      force() { g.activeAt = -1e9; g.narrUntil = 0; g.lineEnd = -1e9; },
      breathe: true,
    };
  }

  /* --- night 1: fireflies hide by the shore — each touch lights one, in the air and in the water --- */
  taskFireflies() {
    const g = this;
    const q = this.seq(() => g.fireflies, f => f.on);
    return {
      after: 16,
      focus: () => { const f = q.next(); g.fireflies.forEach(x => { x.isNext = x === f; }); return f ? [{ x: f.x, y: f.y, r: 60, a: q.fade(), hand: true }] : []; },
      down(p) {
        const f = q.next();
        if (!f || !f.hit(p.x, p.y)) return false;
        f.on = true;
        g.audio.play('seq-fireflies', g.fireflies.filter(x => x.on).length - 1);
        if (g.fireflies.every(x => x.on)) { // the last one: soon all four fly to the moon together
          const at = g.t + 1.6; g.fireflies.forEach(x => { x.flyAt = at; });
          g.busyUntil = at + 3 * FLY.gap + FLY.out + FLY.loop + FLY.back + 0.5;
        }
        g.particles.sparkles(f.x, f.y, 8, [255, 226, 140], 36);
        return true;
      },
      get done() { return g.fireflies.every(f => f.on) && g.t - (g.lastAct || 0) > 1.2; },
      force() { g.fireflies.forEach(f => f.force()); },
    };
  }

  /* --- night 2 (WOW): the moon is broken in the waves — stroke the water slowly, and it becomes whole --- */
  taskMoon() {
    const g = this, S = this.scene;
    let held = false, last = null, fx = 0, fill = false, st = 0;
    const calmAt = (p, amt) => {
      for (let i = 0; i < S.NB; i++) {
        const bx = S.WX0 + (i + 0.5) * S.WBW, d = Math.abs(bx - p.x);
        if (d < 180) S.wavesT[i] = clamp(S.wavesT[i] - amt * (1 - d / 180));
      }
    };
    const stir = (p, amt) => { // a fast hand breaks it again, gently
      for (let i = 0; i < S.NB; i++) {
        const bx = S.WX0 + (i + 0.5) * S.WBW, d = Math.abs(bx - p.x);
        if (d < 140) S.wavesT[i] = clamp(S.wavesT[i] + amt * (1 - d / 140), 0, 0.6);
      }
    };
    const moonCalm = () => S.waveLevel(MOON_REFL.x - 260, MOON_REFL.x + 260);
    return {
      before: 17, after: 18,
      focus: () => [],
      hint(ctx, w, a) {
        if (held || !g.handIdle(g.curTask())) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(620, 1400, k), y: 790 + Math.sin(k * Math.PI * 2) * 24 }));
      },
      down(p) { if (p.y < MIRROR + 10) return false; held = true; last = p; g.touchGlow = { x: p.x, y: p.y, a: 1 }; return true; },
      move(p) {
        if (!held) return;
        const d = dist(p.x, p.y, last.x, last.y), dts = Math.max(1, p.time - last.time) / 1000, sp = d / dts;
        if (sp > 1700) stir(p, d / 1600); else calmAt(p, d / 950);
        st += strokeDt(last, p, d);
        fx += d;
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        if (fx > 90) { fx = 0; g.particles.sparkles(p.x, p.y, 3, [220, 232, 255], 26); }
        if (!fill) g.audio.strokeTouch(clamp(d / 40, 0.5, 1));
        last = p;
      },
      up() { held = false; if (!fill && strokeLift(this, st / STROKE_SEC)) st = STROKE_SEC + 3; },
      onUpdate() {
        if (!fill && st >= STROKE_SEC && (moonCalm() < 0.5 || st >= STROKE_SEC + 3)) {
          fill = true; held = false; g.moonWhole = true;
          g.audio.strokeEnd(); g.audio.play('moon');
          g.particles.sparkles(MOON_REFL.x, MOON_REFL.y, 16, [220, 232, 255], 120);
        }
        if (fill) for (let i = 0; i < S.NB; i++) S.wavesT[i] += (0 - S.wavesT[i]) * 0.02;
      },
      get spent() { return fill; },
      get done() { return fill && S.waveLevel() < 0.05; },
      force() { fill = true; g.moonWhole = true; S.wavesT.fill(0); S.waves.fill(0); },
    };
  }

  /* --- night 3: five stars light up — and each one again in the lake --- */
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
      before: 19, after: 20,
      focus: () => { const s = q.next(); g.stars.forEach(x => { x.isNext = x === s; }); return s ? [{ x: s.x, y: s.y, r: 70, a: q.fade(), hand: true }] : []; },
      down(p) { if (p.y > HORIZON) return false; held = true; light(p); return true; },
      move(p) { if (held) light(p); },
      up() { held = false; },
      get done() { return g.stars.every(s => s.on); },
      force() { g.stars.forEach(s => s.force()); },
    };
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
    if (t && t.before && !t._said) { t._said = true; if (t.onPrompt) t.onPrompt(); this.narrate(t.before, 'prompt'); if (t.activeWithLine) this.setState('active'); return; }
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
          if (task.after) [].concat(task.after).forEach(n => this.narrate(n)); // each waits for the line before it (never two voices at once)
        }
        break;
      }
      case 'pause': {
        const task = this.curTask();
        if (task && task.onUpdate) task.onUpdate(dt);
        if (this.stateT >= (task.breathe ? 1 : CONFIG.pauseAfterAction) && this.t >= this.narrUntil && !(this.t < (this.busyUntil || 0))) { // busyUntil: a short show still going (the fireflies' flight)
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
    if (next === 1) this.stirAt = this.t; // dusk: everyone jumps and splashes — the lake gets all stirred up
    if (next === 2) { // night: the duck family dozes off together, each a moment after the other (painted clips)
      this.napQueue = [[this.mom, 'duck-mom-nap'], [this.dad, 'duck-dad-nap'], ...this.ducklings.map(c => [c, 'duckling-nap'])]
        .map(([c, n], i) => [this.t + 1.5 + i * 0.9 + rand(0, 0.4), c, n]);
    }
    if (next < 3) this.audio.setPhase(next, this.transSec);
    else this.enterDream(CONFIG.transitionSec[2]);
  }
  enterDream(dur) {
    this.dreamTarget = 1;
    document.body.classList.add('dream');
    this.napQueue = null;
    [this.mom, this.dad, this.fish, ...this.ducklings].forEach(c => { if (!c.clip) c.sleepTarget = 1; });
    napOrDoze(this.frog, 'frog-nap'); // the frog nods off on its lily
    if (this.deer.shown) napOrDoze(this.deer, 'deer-nap'); else this.deer.sleepTarget = 1; // she nods off where she stands
    this.audio.setPhase(3, dur);
    this.dreamLines = [[this.t + CONFIG.dreamLastLineAfter, NARRATION.last, 'soft']];
    // 12.12.2026 (rule 36): inside the close-up (75% in) mom duck yawns in her sleep, and dad catches it 2s later
    yawnPlan(this, [[this.mom, 'duck-mom-sleepyawn', 0], [this.dad, 'duck-dad-sleepyawn', 2]], null, null, 0.75); // the lake's close-up is mild (0.9): wait until they are big
    camClose(this, CLOSE_ZOOM, () => ({ x: (this.mom.x + this.dad.x) / 2, y: (this.mom.y + this.dad.y) / 2 - 55 }), CONFIG.dreamLastLineAfter + 11 + CONFIG.lockAfterLastLine); // the closing shot: same framing as the opening, now asleep
  }

  jumpTo(k) {
    this.build();
    for (let p = 0; p < Math.min(k, 3); p++) this.tasks[p].forEach(t => t.force());
    if (k === 1) { this.murk = this.murkT = 1; this.stirAt = -99; this.clearAt = null; this.wait = { k: 0, pauseUntil: 0, started: false, soundAt: -99, done: false }; }
    if (k >= 2) [this.mom, this.dad, ...this.ducklings].forEach(c => { c.sleepTarget = c.sleep = 1; c.clip = null; });
    this.napQueue = null;
    this.particles.list.length = 0; this.ripples.list.length = 0; this.busyUntil = 0;
    this.quietUntil = this.t + 4;
    this.phase = k; this.phaseF = k; this.phaseT = 0; this.taskIdx = 0;
    this.running = true;
    this.audio.restore();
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
    } else if (this.state === 'pause') { this.stateT = CONFIG.pauseAfterAction; this.busyUntil = 0; }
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
    for (const c of [this.frog, this.mom, this.dad, this.deer, ...this.ducklings]) {
      if (c === this.deer && !c.shown) continue;
      if (!c.moving && c.hit(p.x, p.y) && c.sleep < 0.5 && this.t - (c._tapAt || -9) > 3) {
        c._tapAt = this.t; c.blink(); c.wig = 0.6;
        this.particles.sparkles(c.x, c.y - c.ht * 0.7, 5, [255, 240, 220], 24);
        return;
      }
    }
    if (p.y < HORIZON - 60 && this.phaseF > 1.8 && this.stars.every(s => s.on) && this.t - (this._shootAt || -9) > 4) { this._shootAt = this.t; this.shoot(); this.audio.play('star', 2, 0.6, 'surprise'); return; }
    if (inWater(p.x, p.y) && this.t - (this._rippleAt || -9) > 1.2) { // a soft ring on the water
      this._rippleAt = this.t; this.ripples.add(p.x, p.y, 2, 0.7);
      this.audio.play('ripple', 0, 0.6, 'surprise');
      return;
    }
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
    camPush(this, dt, { x: 800, y: 760 }); yawnTick(this, dt); // the slow dream push-in; the yawn inside the close-up (rule 36)
    if (this.render() && this.fx) this.fx.render(this.lightParams());
    requestAnimationFrame(t => this.frame(t));
  }
  view() {
    const pal = getPalette(this.phaseF), tint = pal.tint;
    const tc = c => [c[0] * tint[0] / 255, c[1] * tint[1] / 255, c[2] * tint[2] / 255];
    return {
      ...liveView(this),
      t: this.t, pal, phaseF: this.phaseF,
      dream: this.dreamAmt > 0.3, dreamAmt: this.dreamAmt,
      sunSink: clamp(this.phase === 0 ? this.phaseT / 140 : 1),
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
    // asleep at last, the deer lies down in her nook among the reeds (7.12.2026: sleeping standing in the open felt sad)
    if (this.dreamTarget > 0 && this.deer.shown && !this.deer.clip && !this.deer.go && this.deer.sleep > 0.85) this.deerLie = Math.min(1, this.deerLie + dt / 2.6);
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
    this.breathJoin = !!(rest && rest.breathe && (this.state === 'active' || this.state === 'pause')); // the lake leads: everyone awake breathes with it (rule 19)
    this.breathLead = 2 * this.breath - 1;
    const w = (this._w = this.view());
    const S = this.scene;

    // dusk: the frog jumps, a fish leaps, the ducklings splash — the lake gets stirred up
    if (this.stirAt >= 0) {
      const s = this.t - this.stirAt, F = this.frog;
      if (s > 0.4 && !this._stir1) {
        this._stir1 = true;
        F.moveTo(F.x + 1, F.y, 1.3, 1, 90, f => { this.splash(f.x, f.y, 1.2); });
        this.audio.play('stir');
      }
      if (s > 1.5 && !this._stir2) { this._stir2 = true; this.fishLeap = { k: 0, x0: 640, x1: 920, y: 806, h: 150 }; this.splash(640, 806, 1); }
      if (s > 2.6 && !this._stir3) {
        this._stir3 = true;
        this.ducklings.forEach((c, i) => setTimeout(() => { c.wig = 0.9; this.splash(c.x, c.y, 0.7); }, i * 220));
      }
      if (s > 0.5) this.murkT = 1;
      if (s > 6) this.stirAt = -1;
    }
    const W = this.wait;
    if (W.started) this.murkT = 1 - ease(W.k);
    this.murk += (this.murkT - this.murk) * (1 - Math.exp(-dt * (W.started ? 2.4 : 0.6)));
    // settling: a clearing front sinks from the far shore to the near shore (the murky water stays below it)
    S.clearLine = W.started && this.phase === 1 && this.murk > 0.003 ? lerp(420, 1070, W.k) : null;
    this.bottomA = (W.started || this.phase >= 2 ? 1 : 0) * (S.clearLine != null ? 1 : clamp(1 - this.murk * 1.4));

    // the animals
    this.frog.update(dt, this.t);
    if (this.frog.lily && !this.frog.go) this.frog.bob = this.frog.lily.bob(this.t);
    this.lilies.forEach(b => b.update(dt));
    this.ducklings.forEach(c => {
      const ox = c.x, oy = c.y;
      c.drag.update(dt); SPR.walkStep(c, c.drag.travelling, dt);
      c.x = c.drag.x; c.y = c.drag.y;
      c.update(dt, this.t);
      // swimming: driven by how fast the duckling really moves (under the finger or by itself)
      const vx = dt > 0 ? (c.x - ox) / dt : 0, vy = dt > 0 ? (c.y - oy) / dt : 0;
      c.spd = (c.spd || 0) + (Math.hypot(vx, vy) - (c.spd || 0)) * (1 - Math.exp(-dt * 6));
      const swim = c.drag.moving && c.spd > 6;
      c.swimK = (c.swimK || 0) + ((swim ? clamp(c.spd / 55) : 0) - (c.swimK || 0)) * (1 - Math.exp(-dt * 5));
      c.still = c.swimK > 0.08;
      if (Math.abs(vx) > 18) c.flip = vx > 0 ? 1 : -1; // always looks where it swims
      const K = c.swimK;
      c.paddle = (c.paddle || 0) + dt * (5 + Math.min(c.spd, 240) * 0.03) * (K > 0.02 ? 1 : 0);
      const st = Math.sin(c.paddle * 2); // two strokes per cycle: dip forward, push, glide up
      c.lean = K * (0.06 + 0.07 * st) * c.flip;
      c.lift = K * (2 + 3 * Math.max(0, st));
      c.sq = K * 0.06 * Math.sin(c.paddle * 2 + 1.2);
      c.wake = K;
      if (K > 0.25 && this.t - (c.wakeAt || 0) > 0.28) { // little rings + drops from the paddling feet
        c.wakeAt = this.t;
        const tx = c.x - c.flip * c.wd * 0.38;
        this.ripples.add(tx, c.y + c.bob, 1, 0.28, 0);
        for (let i = 0; i < 2; i++) this.particles.add({ x: tx + rand(-6, 6), y: c.y - 4, vx: -c.flip * rand(20, 60), vy: rand(-90, -40), max: rand(0.35, 0.55), size: rand(2.5, 4), rgb: [225, 240, 250], type: 'spark', drag: 0.98, grav: 300 });
      }
    });
    if (this.napQueue) this.napQueue = this.napQueue.filter(([at, c, n]) => (this.t >= at ? (napOrDoze(c, n), false) : true));
    this.mom.update(dt, this.t); this.dad.update(dt, this.t);
    const D = this.deer;
    D.update(dt, this.t);
    if (D.go) { D.still = true; D.lean = Math.sin(this.t * 6) * 0.015; }
    else {
      D.still = false;
      if (this.drinkT >= 0) { // she lowers her head to the water, takes a few sips, then lifts it again
        const t0 = this.drinkT; this.drinkT += dt; const t1 = this.drinkT;
        const k = t1 < 4.2 ? ease(clamp((t1 - 0.3) / 1.3)) : 1 - ease(clamp((t1 - 4.2) / 1.4));
        const sip = t1 > 1.6 && t1 < 4.2 ? Math.max(0, Math.sin((t1 - 1.6) * TAU / 0.9)) : 0;
        D.neck.bend = 1.05 * k - 0.06 * sip;
        D.lean = 0.05 * k * -D.flip * D.dir; // the whole body leans a little toward the water
        for (const at of [1.6, 2.5, 3.4]) if (t0 < at && t1 >= at) { // each sip makes rings at her muzzle
          const m = this.deerMuzzle();
          this.ripples.add(m.x, m.y, at === 1.6 ? 3 : 1, at === 1.6 ? 0.75 : 0.4, 0.5);
        }
      } else { D.lean = 0; D.neck.bend = 0; }
      if (this.drinkClip != null && D.clip && D.clip.name === 'deer-drink') { // rings at her muzzle with each sip of the painted drink
        const t0 = this.drinkClip; this.drinkClip += dt; const t1 = this.drinkClip;
        for (const at of DRINK_SIPS) if (t0 < at && t1 >= at) {
          const m = this.clipPoint(D, 'deer-drink', DRINK_MUZZLE);
          this.ripples.add(m.x, m.y, at === DRINK_SIPS[0] ? 3 : 1, at === DRINK_SIPS[0] ? 0.75 : 0.4, 0.5);
        }
      }
    }
    if (this.fishLeap) {
      const L = this.fishLeap;
      L.k += dt / 1.3;
      if (L.k >= 1) { this.splash(L.x1, L.y, 1); this.fishLeap = null; }
    }
    this.fireflies.forEach(f => f.update(dt));
    this.stars.forEach(s => s.update(dt));
    this.ripples.update(dt);
    for (let i = 0; i < S.NB; i++) S.waves[i] += (S.wavesT[i] - S.waves[i]) * (1 - Math.exp(-dt * 2.2));

    this.bubbles.forEach(b => {
      b.update(dt, w);
      if (!b._chimed && b.show > 0.25) { b._chimed = true; if (this.running && this.t > this.quietUntil && this.dreamAmt < 0.5) this.audio.play('bubble'); }
    });
    if (this.running && this.phaseF > 2.2 && this.dreamAmt < 0.9 && this.t > this.nextShoot) { this.nextShoot = this.t + rand(25, 45); this.shoot(); }
    this.shooting = this.shooting.filter(s => { s.k += dt / 1.4; return s.k < 1; });
    this.particles.update(dt, w);
  }

  /** a point of a clip frame (u, v = fraction of the frame) in the world — same box maths as drawClip */
  clipPoint(c, name, { u, v }) {
    const C = CLIPS[name], im = SPR.img[C.base], m = C.m;
    const sc = Math.min(c.wd / im.width, c.ht / im.height) * c.scale, dw = im.width * sc, dh = im.height * sc;
    const lx = -dw / 2 - m * dw + u * dw * (1 + 2 * m), ly = -dh - m * dh + v * dh * (1 + 2 * m);
    return { x: c.x + lx * c.flip, y: c.y + ly };
  }
  /** where the fawn's muzzle is in the world (follows the bowing neck) */
  /** the deer: standing as always, crossfading into the lying-down sleeper at the very end */
  drawDeer(ctx, w) {
    const D = this.deer, k = ease(this.deerLie);
    if (k < 0.995) D.draw(ctx, w, true, 1 - k);
    if (k > 0.005 && SPR.has('deer-lie')) {
      const wd = 236, ht = wd * 256 / 420;
      if (k > 0.5) groundShadow(ctx, w, D.x, D.y - 2, wd * 0.42, 9, 0.2 * k);
      ctx.save(); ctx.globalAlpha *= k; ctx.translate(D.x, D.y - (1 - k) * 10);
      ctx.scale(D.flip, 1);
      SPR.drawLive(ctx, w, 'deer-lie', 0, -ht / 2, wd, ht, w.breath(D.x * 0.01, 1)); // slow sleepy breathing
      ctx.restore();
    }
  }
  deerMuzzle(bend) {
    const D = this.deer, N = { ...D.neck, bend: bend == null ? D.neck.bend : bend };
    const P = ([u, v]) => [(u - 0.5) * D.wd, (v - 1) * D.ht];
    const [mx, my] = P([0.03, 0.29]), [px, py] = P(N.pivot), a = -N.bend;
    const dx = mx - px, dy = my - py;
    const lx = px + dx * Math.cos(a) - dy * Math.sin(a), ly = py + dx * Math.sin(a) + dy * Math.cos(a);
    return { x: D.x + lx * D.flip, y: D.y + ly };
  }

  /** water jumps up in soft drops, and rings spread */
  splash(x, y, s = 1) {
    this.ripples.add(x, y, 3, s, 0.35);
    for (let i = 0; i < 10 * s; i++) this.particles.add({ x: x + rand(-20, 20) * s, y: y - 6, vx: rand(-70, 70) * s, vy: rand(-170, -80) * s, max: rand(0.7, 1.1), size: rand(4, 8), rgb: [225, 240, 250], type: 'spark', drag: 0.98, grav: 330 });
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
    this.stars.forEach(s => s.draw(ctx, w));
    ctx.globalCompositeOperation = 'source-over';
    S.drawSun(ctx, w);
    this.drawMoon(ctx, w);
    S.drawClouds(ctx, w);

    // the lake: clear ↔ stirred, and what lives under its surface
    if (S.clearLine != null) this.drawLandSettling(ctx, w, S.clearLine); else S.drawLand(ctx, w, this.murk);
    this.drawBottom(ctx, w);
    S.drawSwirls(ctx, w, this.murk);
    ctx.globalCompositeOperation = 'lighter';
    S.drawSunRoad(ctx, w, this.murk);
    this.drawMoonReflection(ctx, w);
    this.drawStarReflections(ctx, w);
    { const ffv = clamp((this.phaseF - 1.6) / 0.5); this.fireflies.forEach(f => f.drawReflection(ctx, w, ffv)); }
    ctx.globalCompositeOperation = 'source-over';
    const night = clamp((this.phaseF - 1.55) / 0.6);
    S.drawWaves(ctx, w, night * (1 - this.dreamAmt * 0.5));
    S.drawGlints(ctx, w, (S.clearLine != null ? 1 : 1 - this.murk) * (1 - night * 0.7));
    this.drawSheen(ctx);
    this.ripples.draw(ctx, w);

    // everything floating or standing, back to front
    const items = [];
    // the fish jumps (dusk) — it leaps from the near water, so it's drawn in front of the lilies, never hidden behind one
    if (this.fishLeap) items.push([1995, () => {
      const L = this.fishLeap; if (!L) return;
      const k = L.k, x = lerp(L.x0, L.x1, k), y = L.y - L.h * Math.sin(Math.PI * k);
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.9 + 1.8 * k); SPR.draw(ctx, w, 'fish', 0, 0, 92, 74); ctx.restore();
    }]);
    items.push([this.pad.y - 2, () => { waterRing(ctx, w, this.pad.x, this.pad.y + 6, 66, 0.7, this.t); SPR.draw(ctx, w, 'lilypad', this.pad.x, this.pad.y - 12 + Math.sin(this.t * 0.8) * 2, 150, 83); }]);
    this.lilies.forEach(b => items.push([b.y - 1, () => b.draw(ctx, w, this.t)]));
    const F = this.frog;
    items.push([F.moving ? 2000 : F.y, () => F.draw(ctx, w, false)]);
    for (const c of [this.mom, this.dad, ...this.ducklings]) {
      items.push([c.drag && c.drag.moving ? 1990 : c.y, () => {
        if (c.wake > 0.05) { // a soft V of water opening behind it
          const f = c.flip, x0 = c.x + f * c.wd * 0.28, y0 = c.y + c.bob - 2, L = c.wd * (0.9 + 0.8 * c.wake);
          ctx.strokeStyle = rgba(w.tc([240, 248, 255]).map(v => Math.min(255, v * 1.4)), 0.45 * c.wake);
          ctx.lineWidth = 2.5; ctx.lineCap = 'round';
          for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 - f * L * 0.5, y0 + sgn * 6, x0 - f * L, y0 + sgn * 16); ctx.stroke(); }
        }
        waterRing(ctx, w, c.x, c.y + c.bob - 2, c.wd * 0.42, 0.8, this.t + c.x * 0.01); c.draw(ctx, w, false);
      }]);
    }
    // two clumps of reeds behind the deer's spot: her sheltered nook for the night
    for (const [rx, ry, rw, rh, ph] of [[112, 836, 120, 220, 0], [246, 824, 104, 196, 2.1]]) { ctx.save(); ctx.translate(rx, ry); bendDraw(ctx, w, 'reeds', 0, -rh / 2, rw, rh, this.t + ph, 6); ctx.restore(); }
    if (this.deer.shown) items.push([this.deer.y, () => this.drawDeer(ctx, w)]);
    items.sort((a, b) => a[0] - b[0]).forEach(it => it[1]());
    this.ducklings.forEach(c => c.drag.drawTrail(ctx, undefined, 10)); // the way the child draws
    // reeds in front, at the right edge of the lake
    ctx.save(); ctx.translate(1560, 912); bendDraw(ctx, w, 'reeds', 0, -120, 140, 250, this.t); ctx.restore();

    const ffVis = clamp((this.phaseF - 1.6) / 0.5);
    this.fireflies.forEach(f => f.draw(ctx, w, ffVis));
    this.particles.drawSolid(ctx);

    // light pass
    ctx.globalCompositeOperation = 'lighter';
    this.fireflies.forEach(f => f.drawGlow(ctx, w, ffVis));
    this.particles.drawGlow(ctx);
    if (this.touchGlow && this.touchGlow.a > 0.01) drawGlow(ctx, this.touchGlow.x, this.touchGlow.y, 85, [255, 244, 225], this.touchGlow.a * 0.8);
    this.drawWaitRing(ctx, w);
    this.drawHalos(ctx, w);
    this.drawBreathCue(ctx, w);
    ctx.globalCompositeOperation = 'source-over';
    this.bubbles.forEach(b => b.draw(ctx, w));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const Wc = this.cv.width, Hh = this.cv.height;
    const va = 0.12 + 0.25 * clamp(this.phaseF / 3) + 0.25 * this.dreamAmt;
    const g = ctx.createRadialGradient(Wc / 2, Hh * 0.55, Math.min(Wc, Hh) * 0.35, Wc / 2, Hh * 0.55, Math.max(Wc, Hh) * 0.75);
    g.addColorStop(0, 'rgba(2,3,14,0)'); g.addColorStop(1, `rgba(2,3,14,${va})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wc, Hh);
    return true;
  }
  lightParams() {
    const S = this.scene, f = this.phaseF, mk = clamp((f - 1.4) / 1.2);
    return Lighting.collect(this, {
      sun: S.sun.a > 0.01 ? { x: S.sun.x, y: S.sun.y, a: S.sun.a } : null,
      thr: [0.95, 0.86], bloom: [0.2, 0.5], rays: 0.2, cool: 0.45, sunK: 0.55,
      moon: { ...this.moonPos, a: mk },
      extra: add => {
        yawnLight(this, add); // moonlight on the yawners in the close-up (rule 36)
        const v = clamp((f - 1.6) / 0.5);
        this.fireflies.forEach(ff => { if (ff.lit > 0.05) { const p = ff.at(this.t); add(p.x, p.y, 170, [255, 214, 120], 0.3 * ff.lit * v); } });
        if (this.moonWhole) add(MOON_REFL.x, MOON_REFL.y, 220, [200, 214, 255], 0.25 * mk);
      },
    });
  }

  get moonPos() { return MOON; }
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
  /** the moon in the lake: cut into strips by the waves — whole again when the water is calm */
  drawMoonReflection(ctx, w) {
    const mk = clamp((w.phaseF - 1.4) / 1.2) * (1 - 0.8 * this.murk);
    const im = SPR.img.moon;
    if (mk <= 0.01 || !im) return;
    const { x, y } = MOON_REFL, sz = 118, N = 16, sh = im.height / N, S = this.scene;
    const wv = S.waveLevel(x - 200, x + 200);
    drawGlow(ctx, x, y, 170, [170, 190, 255], 0.2 * mk * (1 - 0.5 * wv));
    // the fireflies ringing it light the broken moon warmly
    let near = 0; for (const f of this.fireflies) if (f.flying(this.t)) { const p = f.at(this.t); near += clamp(1 - dist(p.x, p.gy, x, y) / 240); }
    if (near > 0.01) drawGlow(ctx, x, y, 190, [255, 220, 150], 0.09 * Math.min(near, 3));
    ctx.save();
    if (wv < 0.04) { // calm: one whole moon in the water
      ctx.globalAlpha = mk * 0.8; ctx.translate(x, y); ctx.scale(1, -0.9);
      ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz); ctx.restore(); return;
    }
    for (let i = 0; i < N; i++) {
      const off = (Math.sin(this.t * 2.2 + i * 1.15) * 46 + Math.sin(this.t * 1.3 + i * 2.7) * 18) * wv;
      const gap = clamp((wv - 0.04) * 1.2) * (i % 2 ? 0.55 : 0.1);
      ctx.globalAlpha = mk * 0.8 * (1 - gap);
      // flipped vertically: the top strip of the moon lies lowest in the water
      const dy = y + sz / 2 - (i + 1) * (sz / N) * 0.9;
      ctx.drawImage(im, 0, i * sh, im.width, sh, x - sz / 2 + off, dy, sz, (sz / N) * 0.9 + 0.6);
    }
    ctx.restore();
  }
  drawStarReflections(ctx, w) {
    const vis = clamp((w.phaseF - 1.5) / 0.8) * (1 - 0.8 * this.murk);
    if (vis <= 0.01) return;
    for (const s of this.stars) {
      if (s.lit < 0.02) continue;
      const wv = this.scene.waveAt(s.x), ry = reflY(s.y, 0.8); // 0.8: lands below the lilies and the pad, in open water
      if (!inWater(s.x, ry)) continue;
      const wob = Math.sin(this.t * 2 + s.i) * (3 + 14 * wv);
      drawGlow(ctx, s.x + wob, ry, 34 * s.lit, [190, 205, 255], 0.35 * s.lit * vis * (1 - 0.5 * wv));
      drawGlow(ctx, s.x + wob, ry, 7, [255, 255, 255], 0.6 * s.lit * vis * (1 - 0.5 * wv));
    }
  }
  /** once the water is clear: fish asleep at the bottom, little shells */
  drawBottom(ctx, w) {
    const a = this.bottomA || 0;
    if (a <= 0.01) return;
    const S = this.scene, sharp = this.clearAt == null ? (this.wait.done || this.phase >= 2 ? 1 : 0) : clamp((this.t - this.clearAt - 0.6) / 2.6);
    ctx.save();
    if (sharp < 0.99) ctx.filter = `blur(${(7 * (1 - ease(sharp)) * this.dpr * this.s).toFixed(1)}px)`; // seen through the water: soft, then sharp
    for (const [x, y] of BOTTOM.shells) { ctx.globalAlpha = 0.45 * a * S.clearF(y); SPR.draw(ctx, w, 'shell', x, y, 60, 34); }
    BOTTOM.fish.forEach(([x, y, s], i) => { // asleep, but drifting slowly to and fro, turning round softly, tails swaying (7.12.2026)
      ctx.globalAlpha = 0.45 * a * S.clearF(y);
      const ph = this.t * 0.11 + i * 2.1, dir = clamp(Math.cos(ph) * 3, -1, 1) * (i === 1 ? -1 : 1);
      ctx.save(); ctx.translate(x + Math.sin(ph) * 38, y + Math.sin(this.t * 0.6 + i * 2) * 3);
      ctx.scale(Math.abs(dir) < 0.15 ? Math.sign(dir || 1) * 0.15 : dir, 1);
      tailDraw(ctx, w, 'fish-sleep', 0, 0, 92 * s, 74 * s, this.t * 1.6 + i, 3.5 * s);
      ctx.restore();
    });
    ctx.restore();
  }
  /** settling: the murky painting only below the clearing front, with a soft edge (the clear one shows above it) */
  drawLandSettling(ctx, w, line) {
    const S = this.scene, cv = this.cv;
    S.layer(ctx, S.img(w, 'lake'), 1);
    const im = S.img(w, 'lake-murky');
    if (!im) return;
    const mc = this._mc || (this._mc = document.createElement('canvas'));
    if (mc.width !== cv.width || mc.height !== cv.height) { mc.width = cv.width; mc.height = cv.height; }
    const m = mc.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1;
    m.clearRect(0, 0, mc.width, mc.height);
    m.setTransform(ctx.getTransform());
    S.layer(m, im, Math.min(1, this.murk * 1.5));
    m.globalCompositeOperation = 'destination-in';
    const g = m.createLinearGradient(0, line - 90, 0, line + 90);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    m.fillStyle = g; m.fillRect(-2000, -1000, 5600, 3000);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(mc, 0, 0); ctx.restore();
  }
  /** once it's clear: one soft band of light glides down the water — the lake is a mirror again */
  drawSheen(ctx) {
    if (this.clearAt == null) return;
    const k = (this.t - this.clearAt) / 2.6;
    if (k <= 0 || k >= 1) return;
    const y = lerp(470, 1000, ease(k)), a = 0.13 * Math.sin(Math.PI * k);
    ctx.save(); waterPath(ctx); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, y - 130, 0, y + 130);
    g.addColorStop(0, 'rgba(255,240,220,0)'); g.addColorStop(0.5, `rgba(255,240,220,${a})`); g.addColorStop(1, 'rgba(255,240,220,0)');
    ctx.fillStyle = g; ctx.fillRect(-100, y - 130, 1800, 260);
    ctx.restore();
  }
  /** hands off: a big ring in the middle of the lake fills while nobody touches */
  drawWaitRing(ctx, w) {
    const t = this.curTask();
    if (!t || t !== this.tasks[1][0] || this.state !== 'active') return;
    const W = this.wait;
    if (W.done) return;
    // no progress ring here on purpose: in every world a ring means "press and keep holding", and here
    // the child should keep hands OFF — the settling shows only in the water (the silt sinks, the lake clears)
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


  /** be a lake: a big soft light on the water grows and shrinks with the breath, and the surface rises and falls */
  drawBreathCue(ctx, w) {
    const task = this.curTask();
    const rest = task && task.breathe && (this.state === 'active' || this.state === 'pause') ? clamp((this.t - this.activeAt) / 2) * (this.state === 'pause' ? clamp(1 - this.stateT) : 1) : 0;
    const cue = this.cueT >= 0 ? clamp(this.cueT / 1.5) * clamp((this.cueLen - this.cueT) / 2) : 0;
    const env = Math.max(rest, cue * 0.5);
    if (env < 0.01) return;
    const b = this.breath;
    drawGlow(ctx, 800, 720, 380 + 170 * b, [255, 236, 205], 0.14 * env * (0.45 + 0.55 * b));
    // the water line breathes: a band of light rises with the in-breath and sinks with the out-breath
    const y = 640 - 40 * b;
    ctx.save(); waterPath(ctx); ctx.clip();
    for (let x = 0; x <= 1600; x += 80) drawGlow(ctx, x, y + Math.sin(x * 0.01 + this.t) * 4, 70, [255, 246, 225], 0.12 * env * (0.5 + 0.5 * b));
    ctx.restore();
  }
}

/* ---------------- boot ---------------- */
(function boot() {
  const canvas = document.getElementById('game');
  const audio = new AudioManager();
  const game = new LakeGame(canvas, audio);
  window.__game = game;
  if (typeof Lighting !== 'undefined') game.fx = Lighting.create(canvas);

  const startScreen = document.getElementById('start');
  const startBtn = document.getElementById('startBtn');
  const bar = document.getElementById('loadFill');
  let total = audio.fileCount + 26, done = 0;
  const L = window.Loader; // the story loading screen (js/loader.js): the little lights follow the progress
  const tick = () => { done++; const p = Math.min(1, done / total); bar.style.width = `${p * 100}%`; if (L) L.progress(p); };
  Promise.all([SPR.load('lake/img/', n => { total += n - 26; }, tick), audio.prefetch(tick), L ? L.minWait : null]).then(() => {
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
