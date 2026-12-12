'use strict';
/* ============================================================
   לילה טוב לפרפר — Goodnight Butterfly · world 4 on the same engine
   One little butterfly ("פרפרון") follows the child's finger through
   the whole world: every move it makes is part of a task.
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
  dreamFadeSec: 80,
  dreamMidLineAfter: 22,        // narration 23
  dreamLastLineAfter: 42,       // narration 24
  nightlightMinutes: 20,
  lockAfterLastLine: 3,
  lockFadeSec: 8,
  breathIn: 4, breathOut: 6,    // breathe with the butterfly: wings open on the in-breath, fold on the out-breath
  restCycles: 1,                // rest: one full breath after the line ends (the cue starts with the line)
  holdSec: 3,                   // press-and-hold the moon flower until it opens
  flySec: 3.2,                  // the butterfly's flight to the next flower
  lightNeed: 1900,              // how much stroking the sky fills it with butterflies of light
};

/* 24 narration points (butterfly/audio/narration-N.mp3)
    1 פתיחה            2 לפני הניצן        3 לפני הצוף        4 עוד פרח אחד        5 אחרי הצוף
    6 לפני הליטוף      7 אחרי הליטוף       8 נשימה עם פרפרון
    9 מעבר לדמדומים   10 לפני סגירת הפרחים 11 אחרי             12 לפני פנסי הפטריות
   13 לפני השמיכה     14 אחרי השמיכה
   15 מעבר ללילה      16 לפני פרח הירח    17 אחרי פרח הירח    18 לפני פרפרי האור   19 אחרי
   20 לפני הכוכבים    21 אחרי הכוכבים
   22 כניסה לחלום     23 באמצע החלום      24 סיום */
const NARRATION = { open: 1, transition: [9, 15, 22], mid: 23, last: 24 };

const HORIZON = 500;     // above this = sky
const GROUND_Y0 = 462;   // top of the painted garden

const PAL = [
  { skyTop: '#a08cc6', skyMid: '#f4b48e', skyBot: '#ffe0ae', tint: [255, 244, 228] },
  { skyTop: '#2e2a66', skyMid: '#7a5c9c', skyBot: '#dc9fae', tint: [192, 168, 214] },
  { skyTop: '#070b2a', skyMid: '#141c50', skyBot: '#33397c', tint: [128, 138, 200] },
  { skyTop: '#04061c', skyMid: '#0c1240', skyBot: '#20275e', tint: [104, 112, 172] },
].map(p => { const o = {}; for (const k in p) o[k] = Array.isArray(p[k]) ? p[k] : hexRgb(p[k]); return o; });
function getPalette(f) {
  f = clamp(f, 0, 3);
  const i = Math.min(2, Math.floor(f)), t = f - i, A = PAL[i], B = PAL[i + 1], o = {};
  for (const k in A) o[k] = mixRgb(A[k], B[k], t);
  return o;
}
SPR.depth.garden = 2.0; SPR.depth.willow = 1.5; SPR.depth.fern = 1.5; SPR.depth['flower-clump'] = 1.4;
Object.assign(SPR.selfLit, { 'mushroom-lit': true });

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
  ctx.fillStyle = w.col([60, 80, 40], a);
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

/** draws the front-view butterfly with its wings open by `open` (0 folded … 1 spread); the body stays put */
/** the butterfly's middle (body + wing roots) with soft sides, cached per source image */
function wingBody(src) {
  const m = wingBody.m || (wingBody.m = new WeakMap());
  let c = m.get(src);
  if (c) return c;
  const W = src.width, H = src.height, bw = 0.26;
  c = document.createElement('canvas'); c.width = Math.round(W * bw); c.height = H;
  const g = c.getContext('2d');
  g.drawImage(src, W * (0.5 - bw / 2), 0, W * bw, H, 0, 0, c.width, H);
  const gr = g.createLinearGradient(0, 0, c.width, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = gr; g.fillRect(0, 0, c.width, H);
  m.set(src, c);
  return c;
}
/** draws the front-view butterfly with its wings open by `open` (0 folded … 1 spread); the body stays put */
/* living characters of the garden (eyes in sprite pixels, see LIVE in entities.js) */
Object.assign(LIVE, {
  butterfly: { eyes: [[272, 167, 12, 12, 1.4], [361, 168, 12, 12, 1.4]], belly: 0.6 },
  fairy: { eyes: [[227, 117, 11, 10, 1.3], [188, 164, 12, 10, 1.3]], belly: 0.62 },
  snail: { eyes: [[34, 171, 8, 12, 1.35], [125, 175, 10, 12, 1.35], [34, 40, 16, 12, 1.25, [200, 186, 90]], [139, 39, 16, 14, 1.25, [200, 186, 90]]], belly: 0.7 },
});

function drawWings(ctx, w, name, x, y, wd, open, alpha = 1, lid = 0) {
  const im = SPR.img[name];
  if (!im || alpha <= 0.01) return;
  const src = w && w.tint && !SPR.selfLit[name] ? SPR.tinted(name, w.tint) : im;
  const ht = wd * im.height / im.width;
  const s = 0.4 + 0.6 * clamp(open);
  // composed off-screen first, so a see-through butterfly has no double-drawn seams
  const c = drawWings.cv || (drawWings.cv = document.createElement('canvas'));
  if (c.width !== im.width || c.height !== im.height) { c.width = im.width; c.height = im.height; }
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const W = im.width, H = im.height, b = wingBody(src);
  g.drawImage(src, W * (1 - s) / 2, 0, W * s, H);
  g.drawImage(b, (W - b.width) / 2, 0); // the fuzzy body never squeezes
  if (lid > 0.02 && LIVE[name]) SPR.lids(g, src, LIVE[name].eyes, lid, w); // the body never squeezes, so the eyes stay put
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.drawImage(c, x - wd / 2, y - ht / 2, wd, ht);
  ctx.restore();
}

/* dream symbols for this world */
DreamBubble.prototype._flower = function (ctx, w) {
  ctx.rotate(Math.sin(w.t * 0.6) * 0.12);
  SPR.draw(ctx, null, 'bud-open', 0, -2, 28, 40);
};
DreamBubble.prototype._leafy = function (ctx, w) {
  ctx.rotate(-0.3 + Math.sin(w.t * 0.5) * 0.1);
  SPR.draw(ctx, null, 'leaf-blanket', 0, 0, 44, 18);
};
DreamBubble.prototype._wings = function (ctx, w) {
  drawWings(ctx, null, 'butterfly', 0, Math.sin(w.t * 0.9) * 2, 38, 0.6 + 0.4 * Math.sin(w.t * 1.6));
};

/* ============================================================
   Scene — sky, sun/moon, painted garden, floating seeds and pollen
   ============================================================ */
class GardenScene {
  constructor() {
    const r = seeded(20261201);
    this.bgStars = Array.from({ length: 160 }, () => ({ x: -500 + r() * 2600, y: -300 + r() * 760, s: 0.6 + r() * 1.6, ph: r() * TAU }));
    this.clouds = [
      { x: 160, y: 200, s: 1.0, v: 6, k: 0 }, { x: 700, y: 100, s: 0.8, v: 4.5, k: 1 },
      { x: 1350, y: 240, s: 0.85, v: 7, k: 0 }, { x: 1850, y: 140, s: 0.7, v: 5, k: 1 },
    ];
    // a few dandelion seeds drift across the sky, and golden pollen floats over the garden
    this.seeds = Array.from({ length: 7 }, () => ({ x: r() * 2000 - 200, y: 120 + r() * 520, s: 0.6 + r() * 0.6, ph: r() * TAU }));
    this.pollen = Array.from({ length: 46 }, () => ({ x: r() * 1900 - 150, y: 380 + r() * 500, s: 0.5 + r(), ph: r() * TAU, v: 6 + r() * 10 }));
    this.sun = { x: 820, y: 400 };
    this.ripples = []; this.nextRipple = 2;
  }

  drawSky(ctx, w) {
    const p = w.pal;
    const g = ctx.createLinearGradient(0, -250, 0, HORIZON + 40);
    g.addColorStop(0, rgba(p.skyTop)); g.addColorStop(0.55, rgba(p.skyMid)); g.addColorStop(1, rgba(p.skyBot));
    ctx.fillStyle = g;
    ctx.fillRect(-1500, -3000, 4600, 3000 + HORIZON + 300);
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
    const a = 0.8 * (1 - clamp((w.phaseF - 0.8) / 1.8)) + 0.12;
    ctx.save(); ctx.globalAlpha = a;
    for (const c of this.clouds) {
      const x = ((c.x + w.t * c.v + 700) % 2900) - 700;
      const y = c.y + Math.sin(w.t * 0.15 + c.x) * 4;
      const wd = (c.k ? 340 : 300) * c.s;
      SPR.draw(ctx, w, c.k ? 'cloud-2' : 'cloud-1', x, y, wd, wd * 0.6);
    }
    ctx.restore();
  }

  drawSun(ctx, w) {
    if (w.phaseF >= 1.2) { this.sun.a = 0; return; }
    const a = 1 - clamp(w.phaseF / 1.15);
    const sx = this.sun.x, sy = 400 + 70 * w.sunSink + 200 * clamp(w.phaseF);
    this.sun.y = sy; this.sun.a = a;
    const sb = SPR.sunBreath();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, sx, sy, sb * 480, [255, 196, 140], 0.45 * a);
    drawGlow(ctx, sx, sy, sb * 170, [255, 230, 180], 0.7 * a);
    ctx.globalCompositeOperation = 'source-over';
    if (!SPR.sun(ctx, sx, sy, 64, a, clamp(w.phaseF / 1.1))) { // painted sun; old drawn disc as fallback
      const g = ctx.createRadialGradient(sx, sy - 10, 5, sx, sy, 56);
      g.addColorStop(0, `rgba(255,248,224,${a})`); g.addColorStop(1, `rgba(255,198,140,${a})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 54, 0, TAU); ctx.fill();
    }
  }

  /** the painted garden, mirrored to the sides for wide screens and downward for tall ones */
  get gk() { const im = SPR.img.garden; return im ? 1700 / im.width : 1; }
  drawGarden(ctx, w) {
    const im = SPR.has('garden') ? (w.tint ? SPR.tinted('garden', w.tint) : SPR.img.garden) : null;
    if (!im) return;
    const k = 1700 / im.width, x0 = -50, y0 = GROUND_Y0, dw = 1700, dh = im.height * k;
    ctx.drawImage(im, x0, y0, dw, dh);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side < 0 ? x0 : x0 + dw * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(im, 0, y0, dw, dh);
      ctx.restore();
    }
    const sy = Math.round(im.height * 0.55), sh = im.height - sy, bottom = y0 + dh;
    ctx.save();
    ctx.translate(0, bottom * 2);
    ctx.scale(1, -1);
    for (const [xx, fl] of [[x0 - dw, 1], [x0, 0], [x0 + dw, 1]]) {
      if (fl) { ctx.save(); ctx.translate(xx + dw / 2, 0); ctx.scale(-1, 1); ctx.drawImage(im, 0, sy, im.width, sh, -dw / 2, bottom - sh * k, dw, sh * k); ctx.restore(); }
      else ctx.drawImage(im, 0, sy, im.width, sh, xx, bottom - sh * k, dw, sh * k);
    }
    ctx.restore();
  }

  /** soft rings spreading on the pond */
  updateRipples(dt, t, calm) {
    if (t > this.nextRipple) {
      this.nextRipple = t + rand(2.5, 5);
      this.ripples.push({ x: POND.x + rand(-POND.rx * 0.6, POND.rx * 0.6), y: POND.y + rand(-POND.ry * 0.4, POND.ry * 0.4), k: 0, big: 0 });
    }
    this.ripples = this.ripples.filter(r => { r.k += dt / (r.big ? 3.2 : 4.5); return r.k < 1; });
  }
  drawRipples(ctx, w) {
    for (const r of this.ripples) {
      const a = Math.sin(Math.PI * r.k) * (r.big ? 0.5 : 0.28);
      ctx.strokeStyle = w.col([255, 250, 235], a); ctx.lineWidth = 2;
      for (const m of [1, 0.6]) {
        ctx.beginPath(); ctx.ellipse(r.x, r.y, (14 + 70 * r.k) * m * (r.big ? 1.4 : 1), (5 + 22 * r.k) * m * (r.big ? 1.4 : 1), 0, 0, TAU); ctx.stroke();
      }
    }
  }

  updateDrift(dt, w) {
    for (const s of this.seeds) {
      s.x += dt * (14 + 10 * s.s); s.y += Math.sin(w.t * 0.4 + s.ph) * dt * 8;
      if (s.x > 1900) { s.x = -300; s.y = 120 + Math.random() * 500; }
    }
    for (const p of this.pollen) {
      p.x += dt * (p.v * 0.6) + Math.sin(w.t * 0.5 + p.ph) * dt * 6; p.y += Math.cos(w.t * 0.37 + p.ph) * dt * 5 - dt * 2;
      if (p.x > 1800) p.x = -200;
      if (p.y < 340) p.y = 880;
    }
  }
  drawSeeds(ctx, w, a) {
    if (a <= 0.01) return;
    ctx.save();
    for (const s of this.seeds) {
      ctx.save(); ctx.globalAlpha = a * 0.85; ctx.translate(s.x, s.y); ctx.rotate(Math.sin(w.t * 0.8 + s.ph) * 0.3);
      SPR.draw(ctx, w, 'seed', 0, 0, 34 * s.s, 40 * s.s); ctx.restore();
    }
    ctx.restore();
  }
  drawPollen(ctx, w) {
    const night = clamp(w.phaseF - 1.2);
    const col = mixRgb([255, 226, 150], [190, 210, 255], night);
    const a = lerp(0.55, 0.3, night) * (1 - 0.5 * w.dreamAmt);
    for (const p of this.pollen) {
      const tw = 0.6 + 0.4 * Math.sin(w.t * 0.9 + p.ph);
      drawGlow(ctx, p.x, p.y, 3 + p.s * 4, col, a * tw);
    }
  }
}
const POND = { x: 728, y: 712, rx: 300, ry: 62 };

/* ============================================================
   Entities
   ============================================================ */
/** a flower that sways in the wind and can close for the night */
class Flower {
  constructor(name, x, base, wd, ht, i) {
    Object.assign(this, { name, x, base, wd, ht, i });
    this.close = 0; this.closeTarget = 0; this.sway = 0; this.swayV = 0; this.wig = 0;
  }
  get head() { // the middle of the blossom (follows the sway)
    const L = this.ht * 0.86, a = this.ang || 0;
    return { x: this.x + Math.sin(a) * L, y: this.base - Math.cos(a) * L };
  }
  get perch() { const h = this.head; return { x: h.x, y: h.y - 22 }; }
  hit(px, py) { const h = this.head; return dist(px, py, h.x, h.y + 10) < 62; }
  update(dt, w, wind) {
    this.close += (this.closeTarget - this.close) * (1 - Math.exp(-dt * 0.9));
    this.wig *= Math.exp(-dt * 1.6);
    this.ang = Math.sin(w.t * (0.9 + this.i * 0.13) + this.i * 1.7) * 0.07 * wind + this.sway + Math.sin(this.wig * 9) * 0.06 * this.wig;
    this.sway *= Math.exp(-dt * 1.2);
  }
  draw(ctx, w) {
    groundShadow(ctx, w, this.x, this.base - 2, this.wd * 0.32, 6, 0.12);
    ctx.save(); ctx.translate(this.x, this.base); ctx.rotate(this.ang || 0);
    const cl = this.closedName || this.name + '-closed';
    if (this.close < 0.99) { ctx.globalAlpha = 1 - this.close; SPR.draw(ctx, w, this.name, 0, -this.ht / 2, this.wd, this.ht); }
    if (this.close > 0.01) { ctx.globalAlpha = this.close; SPR.draw(ctx, w, cl, 0, -this.ht / 2, this.wd, this.ht); }
    ctx.restore();
  }
}

/** the little butterfly — it only ever moves to where the child sends it */
class Butterfly {
  constructor(x, y) {
    this.x = x; this.y = y; this.state = 'hidden'; this.k = 0; this.wd = 150;
    this.open = 0.8; this.flap = 0; this.sleep = 0; this.sleepTarget = 0; this.show = 0; this.dir = 1; this.wig = 0;
    this.breath = null; this.small = 1;
  }
  get pos() { return { x: this.x, y: this.y - 20 }; }
  hit(px, py) { return this.state !== 'hidden' && dist(px, py, this.x, this.y) < 60; }
  /** fly along a soft arc (with a gentle flutter) to (tx, ty); onArrive when it lands */
  flyTo(tx, ty, dur = CONFIG.flySec, onArrive = null, lift = 120) {
    this.fx = this.x; this.fy = this.y; this.tx = tx; this.ty = ty; this.k = 0; this.dur = dur;
    this.lift = lift; this.state = 'fly'; this.onArrive = onArrive; this.dir = tx >= this.x ? 1 : -1;
  }
  perchAt(o) { this.anchor = o; }
  update(dt, w) {
    this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6));
    this.wig *= Math.exp(-dt * 2);
    if (this.state === 'fly') {
      this.k = Math.min(1, this.k + dt / this.dur);
      const e = ease(this.k);
      const bx = lerp(this.fx, this.tx, e), by = lerp(this.fy, this.ty, e) - Math.sin(Math.PI * e) * this.lift;
      const wob = Math.sin(this.k * Math.PI * 5) * 14 * Math.sin(Math.PI * this.k);
      this.x = bx; this.y = by + wob;
      this.flap += dt * 7.5;
      this.open = 0.55 + 0.45 * Math.cos(this.flap * TAU / 2.2);
      if (this.k >= 1) { this.state = 'perch'; const f = this.onArrive; this.onArrive = null; if (f) f(); }
      return;
    }
    if (this.state === 'perch' && this.anchor) { const p = this.anchor.perch || this.anchor; this.x = p.x; this.y = p.y; }
    // resting: the wings "breathe" slowly — alive, never wandering
    let target;
    if (this.breath !== null) target = 0.25 + 0.75 * this.breath;
    else { // the resting wings breathe slower as the evening gets sleepier
      this.wph = (this.wph || 0) + dt * TAU / lerp(5, 8, w.tired || 0);
      target = lerp(0.62 + 0.3 * Math.sin(this.wph), 0.12, this.sleep);
    }
    if (this.wig > 0.05) target = 0.5 + 0.5 * Math.cos(w.t * 14);
    this.open += (target - this.open) * (1 - Math.exp(-dt * 4));
  }
  draw(ctx, w) {
    if (this.state === 'hidden' || this.show <= 0.01) return;
    const bob = this.state === 'fly' ? 0 : Math.sin(w.t * 1.3) * 2 * (1 - this.sleep);
    const wd = this.wd * this.small * (0.6 + 0.4 * this.show);
    ctx.save(); ctx.globalAlpha = this.show;
    ctx.translate(this.x, this.y + bob);
    ctx.rotate(this.state === 'fly' ? this.dir * 0.12 + Math.sin(this.k * 20) * 0.05 : 0);
    const s = this.sleep;
    const eyes = this.eyes || (this.eyes = new Eyes(0.5));
    const lid = this.state === 'fly' ? 0 : Math.max(eyes.at(w), s * 2);
    if (s < 0.99) drawWings(ctx, w, 'butterfly', 0, 0, wd, this.open, 1 - s, lid);
    if (s > 0.01) drawWings(ctx, w, 'butterfly-sleep', 0, 0, wd, this.open, s);
    ctx.restore();
  }
}

/** a sprite with an awake + asleep version that crossfades */
class Sleeper {
  constructor(name, x, y, wd, ht) { Object.assign(this, { name, x, y, wd, ht }); this.sleep = 0; this.sleepTarget = 0; this.wig = 0; }
  get pos() { return { x: this.x, y: this.y - this.ht * 0.85 }; }
  hit(px, py) { return dist(px, py, this.x, this.y - this.ht * 0.5) < Math.max(50, this.ht * 0.55); }
  update(dt) { this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6)); this.wig *= Math.exp(-dt * 2); }
  draw(ctx, w, shadow = true) {
    const s = this.sleep;
    if (shadow) groundShadow(ctx, w, this.x, this.y - 2, this.wd * 0.4, 7);
    ctx.save(); ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.wig * 10) * 0.04 * this.wig);
    const eyes = this.eyes || (this.eyes = new Eyes((this.x * 0.013) % 2));
    SPR.drawLivePair(ctx, w, this.name, this.name + '-sleep', 0, -this.ht / 2, this.wd, this.ht, s, w.breath(this.x * 0.01, s), eyes.at(w));
    ctx.restore();
  }
}

/** a little mushroom that lights up when the butterfly flutters by */
class MushLamp {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.on = false; this.lit = 0; this.h = 66; }
  get perch() { return { x: this.x, y: this.y - this.h * 0.9 }; }
  get px() { return this.x; } get py() { return this.y - this.h * 0.55; }
  hit(px, py) { return !this.on && dist(px, py, this.px, this.py) < 62; }
  force() { this.on = true; this.lit = 1; }
  update(dt) { this.lit += ((this.on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 1.2)); }
  draw(ctx, w) {
    groundShadow(ctx, w, this.x, this.y - 2, 30, 6);
    if (this.lit < 0.99) { ctx.globalAlpha = 1 - this.lit; SPR.draw(ctx, w, 'mushroom', this.x, this.y - this.h / 2, this.h * 1.05, this.h); }
    if (this.lit > 0.01) { ctx.globalAlpha = this.lit; SPR.draw(ctx, w, 'mushroom-lit', this.x, this.y - this.h / 2, this.h * 1.05, this.h); }
    ctx.globalAlpha = 1;
  }
  drawGlow(ctx, w) {
    if (this.lit < 0.01) return;
    const f = 0.9 + 0.1 * Math.sin(w.t * 1.7 + this.i * 2);
    drawGlow(ctx, this.px, this.py, 90 * this.lit, [255, 206, 140], 0.5 * this.lit * f);
    ctx.save(); ctx.translate(this.x, this.y + 4); ctx.scale(2.2, 0.45);
    drawGlow(ctx, 0, 0, 40, [255, 206, 150], 0.3 * this.lit * f);
    ctx.restore();
  }
}

class Blanket {
  constructor(x, y, tx, ty) { this.drag = new Draggable(x, y, tx, ty, { hitR: 75, snap: 150, onArrive: f => this.onArrive && this.onArrive(f) }); }
  update(dt) { this.drag.update(dt); }
  draw(ctx, w) {
    const d = this.drag, on = d.done;
    if (!on) groundShadow(ctx, w, d.x, d.y + 14, 60, 7, 0.12);
    ctx.save(); ctx.translate(d.x, d.y);
    const r = Math.sin(w.t * 0.8) * 0.04, k = d.drape, e = ease(k);
    if (!on) this.r0 = r;
    ctx.rotate(on ? lerp(this.r0 || 0, -0.04, e) : r);
    // only over the legs and body: the face stays free. It unfolds onto the fairy, no jump to size (8.12.2026)
    if (on) SPR.drawDrape(ctx, w, 'leaf-blanket', 0, 0, lerp(170, 150, e), lerp(50, 44, e), k);
    else SPR.draw(ctx, w, 'leaf-blanket', 0, 0, 170, 50);
    ctx.restore();
  }
}

/* ============================================================
   Game
   ============================================================ */
class GardenGame {
  constructor(canvas, audio) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio;
    this.scene = new GardenScene();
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
    this.haloA = 0; this.calm = 0; this.windAmp = 1;
    this.dreamTarget = 0; this.dreamAmt = 0; this.dreamT = 0;
    this.cueT = -1; this.cueLen = 16; this.totalT = 0;
    this.narrUntil = 0; this.openSaid = false; this.quietUntil = 0; this.dreamLines = null; this.lockAt = 0;
    const A = this.audio, g = this;
    // the bud the butterfly sleeps in at the start (it opens into a flower)
    this.bud = new Flower('bud-open', 300, 846, 104, 176, 0); this.bud.closedName = 'bud'; this.bud.close = 1; this.bud.closeTarget = 1;
    this.flowers = [
      this.bud,
      new Flower('flower-a', 450, 878, 86, 236, 1),
      new Flower('flower-b', 600, 858, 96, 222, 2),
      new Flower('flower-a', 790, 886, 86, 226, 3),
      new Flower('flower-b', 960, 864, 92, 230, 4),
    ];
    this.feed = [this.flowers[1], this.flowers[2], this.flowers[3]];
    this.clumps = [[60, 706, 0.9], [205, 676, 0.75], [1010, 690, 0.8], [1140, 712, 0.95], [1260, 668, 0.7], [1590, 700, 0.85]]
      .map(([x, y, s], i) => ({ x, y, s, i, sway: 0 }));
    this.bfly = new Butterfly(this.bud.perch.x, this.bud.perch.y);
    this.fairy = new Sleeper('fairy', 1408, 884, 260, 136);
    this.snail = new Sleeper('snail', 1546, 786, 84, 56);
    this.house = { x: 1440, y: 776, sleep: 0, get pos() { return { x: 1440, y: 560 }; } };
    this.blanket = new Blanket(1190, 870, 1468, 846);
    this.blanket.onArrive = f => { this.fairy.sleepTarget = 0.6; if (!f) { A.play('calm'); this.particles.sparkles(1460, 840, 10, [200, 240, 200]); } };
    this.lamps = [[1030, 850, 0], [1125, 826, 1], [1218, 800, 2]].map(([x, y, i]) => new MushLamp(x, y, i));
    this.moonflower = { x: 1138, base: 742, wd: 150, ht: 270, k: 0, held: false, light: 0, open: false,
      get head() { return { x: 1138, y: 742 - 270 * 0.78 }; }, get perch() { return { x: 1138, y: 742 - 270 * 0.74 }; } };
    this.dandelion = { x: 92, y: 884, blown: 0 };
    this.willowShake = 0;
    this.lights = []; this.lightAcc = 0;
    this.stars = [[300, 186], [392, 104], [478, 168], [566, 104], [656, 186]].map(([x, y], i) => new SkyStar(x, y, i));
    this.shooting = []; this.nextShoot = 30;
    const inDream = o => ({ get sleep() { return g.dreamAmt > 0.4 ? o.sleep : 0; }, get pos() { return o.pos; } });
    this.bubbles = [
      new DreamBubble(inDream(this.bfly), 'flower', 0, 0, -60),
      new DreamBubble(inDream(this.fairy), 'moon', 1, -40, -30),
      new DreamBubble(inDream(this.snail), 'leafy', 2, -10, -20),
      new DreamBubble(inDream(this.house), 'wings', 3, 0, -30),
    ];
    this.particles = new Particles();
    this.tasks = [
      [this.taskBud(), this.taskFeed(), this.taskStroke(), this.taskRest()],
      [this.taskClose(), this.taskLamps(), this.taskBlanket()],
      [this.taskMoonflower(), this.taskLights(), this.taskStars()],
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
      drawGlow(ctx, q.x, q.y + 26, 22 - i, [255, 244, 220], vis * 0.45 * (1 - i / 16));
    }
    const q = path(head);
    drawGlow(ctx, q.x, q.y + 26, 40, [255, 246, 225], vis * 0.5);
    drawHand(ctx, q.x, q.y, 1.15, vis, 0);
  }
  /** the drawn hand only shows until the child has done the gesture once (or is stuck for a while) */
  handOk() { const t = this.curTask(); return !(t && t._acted && this.t - (this.lastAct || 0) < CONFIG.handAgainAfter); }

  /* --- 1: the glowing bud opens and the little butterfly comes out --- */
  taskBud() {
    const g = this, B = this.bud;
    let opened = false, done = false;
    return {
      before: 2,
      focus: () => (opened ? [] : [{ x: B.head.x, y: B.head.y + 6, r: 66, strong: true }]),
      down(p) {
        if (opened || !B.hit(p.x, p.y)) return false;
        opened = true;
        B.closeTarget = 0; B.wig = 1;
        g.audio.play('bloom');
        g.particles.sparkles(B.head.x, B.head.y, 14, [255, 226, 240], 50);
        const bf = g.bfly;
        setTimeout(() => {
          bf.state = 'perch'; bf.perchAt(B); bf.wig = 1; g.audio.play('flutter', 0, 0.8);
          setTimeout(() => { done = true; }, 1600);
        }, 1300);
        return true;
      },
      get done() { return done; },
      force() { opened = done = true; B.closeTarget = 0; B.close = 0; g.bfly.state = 'perch'; g.bfly.show = 1; g.bfly.perchAt(B); },
    };
  }

  /** send the butterfly to a flower (or mushroom); it lands there and does its little job */
  sendTo(target, onLand, lift) {
    const b = this.bfly, p = target.perch;
    b.anchor = null;
    b.flyTo(p.x, p.y, CONFIG.flySec, () => { b.perchAt(target); if (onLand) onLand(); }, lift);
    this.audio.play('flutter', 0, 0.7);
  }
  get flying() { return this.bfly.state === 'fly'; }

  /* --- 2: dinner — the butterfly flies to each glowing flower and sips nectar --- */
  taskFeed() {
    const g = this;
    let n = 0, saidMid = false, busy = false;
    const q = this.seq(() => g.feed, f => f._fed);
    return {
      before: 3, after: 5,
      focus: () => { if (busy) return []; const f = q.next(); return f ? [{ x: f.head.x, y: f.head.y + 6, r: 58, a: q.fade(), strong: true }] : []; },
      down(p) {
        if (busy) return false;
        const f = q.next();
        if (!f || !f.hit(p.x, p.y)) return false;
        busy = true; f.wig = 0.6;
        g.particles.sparkles(f.head.x, f.head.y, 6, [255, 236, 200], 30);
        g.sendTo(f, () => {
          g.audio.play('seq-sip', n); n++;
          g.particles.sparkles(f.head.x, f.head.y - 6, 10, [255, 220, 150], 34);
          g.bfly.wig = 0.6;
          setTimeout(() => { f._fed = true; busy = false; }, 900);
        });
        return true;
      },
      onUpdate() {
        if (!saidMid && n === 2 && !busy && !g.feed[2]._fed) { saidMid = true; setTimeout(() => g.narrate(4, 'prompt'), 1200); }
      },
      get done() { return g.feed.every(f => f._fed) && !busy; },
      force() { g.feed.forEach(f => { f._fed = true; }); busy = false; g.bfly.state = 'perch'; g.bfly.show = 1; g.bfly.perchAt(g.feed[2]); },
    };
  }

  /* --- 3: stroke the swaying flowers until the garden stands still --- */
  taskStroke() {
    const g = this;
    let swiping = false, last = null, acc = 0, sinceFx = 0;
    return {
      before: 6, after: 7,
      focus: () => [],
      hint(ctx, w, a) {
        if (swiping || !g.handOk()) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(170, 1060, k), y: 640 + Math.sin(k * Math.PI * 2) * 16 }));
      },
      down(p) { if (p.y < 380 || p.y > 900) return false; swiping = true; last = p; return true; },
      move(p) {
        if (!swiping) return;
        const d = dist(p.x, p.y, last.x, last.y);
        const speed = d / (Math.max(1, p.time - last.time) / 1000);
        const slow = speed < 1100 ? 1 : Math.max(0.7, 1100 / speed);
        acc += strokeDt(last, p, d); sinceFx += d;
        g.calm = clamp(acc / STROKE_SEC);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        // the flowers under the hand lean along with it
        const dx = p.x - last.x;
        for (const f of g.flowers) if (Math.abs(f.head.x - p.x) < 110 && Math.abs(f.head.y - p.y) < 200) f.sway = clamp(f.sway + dx * 0.0016, -0.22, 0.22);
        for (const c of g.clumps) if (Math.abs(c.x - p.x) < 120 && Math.abs(c.y - 90 - p.y) < 180) c.sway = clamp(c.sway + dx * 0.002, -0.25, 0.25);
        if (sinceFx > 100) {
          sinceFx = 0;
          g.particles.sparkles(p.x, p.y, 3, [255, 232, 170], 30);
          for (let i = 0; i < 2; i++) g.particles.add({ x: p.x + rand(-16, 16), y: p.y + rand(-10, 10), vx: dx * 0.5 + rand(-12, 12), vy: rand(-22, -6), max: rand(1.6, 2.4), size: rand(2, 3.5), rgb: [255, 230, 160], type: 'spark', drag: 0.97, grav: -4 });
        }
        g.audio.strokeTouch(slow); // the stroke plays the lullaby: it rises with the finger, rests with it
        last = p;
        if (g.calm >= 1 && !this._chimed) { this._chimed = true; g.audio.strokeEnd(); g.audio.play('calm'); }
      },
      up() {
        swiping = false;
        if (g.calm < 1 && strokeLift(this, acc / STROKE_SEC)) {
          acc = STROKE_SEC; g.calm = 1;
          if (!this._chimed) { this._chimed = true; g.audio.strokeEnd(); g.audio.play('calm'); }
        }
      },
      get done() { return g.calm >= 1; },
      force() { g.calm = 1; acc = STROKE_SEC; },
    };
  }

  /* --- 4: rest — breathe with the butterfly (wings open on the in-breath) --- */
  taskRest() {
    const g = this;
    const L = (CONFIG.breathIn + CONFIG.breathOut) * CONFIG.restCycles;
    return {
      before: 8, activeWithLine: true,
      focus: () => [],
      hint() {},
      down() { return false; },
      get done() { return g.state === 'active' && g.t > (g.lineEnd || 0) + L; },
      force() { g.activeAt = -1e9; g.narrUntil = 0; g.lineEnd = -1e9; },
      breathe: true,
    };
  }

  /* --- 5: the flowers close for the night — the butterfly flutters to each one --- */
  taskClose() {
    const g = this;
    let busy = false, n = 0;
    const q = this.seq(() => g.flowers, f => f.closeTarget > 0.5 && !f._closing);
    return {
      before: 10, after: 11,
      focus: () => { if (busy) return []; const f = q.next(); return f ? [{ x: f.head.x, y: f.head.y + 6, r: 58, a: q.fade(), strong: true }] : []; },
      down(p) {
        if (busy) return false;
        const f = q.next();
        if (!f || !f.hit(p.x, p.y)) return false;
        busy = true; f._closing = true;
        g.sendTo(f, () => {
          g.bfly.wig = 1;
          f.closeTarget = 1;
          g.audio.play('seq-close', n); n++;
          g.particles.sparkles(f.head.x, f.head.y, 12, [240, 220, 255], 40);
          setTimeout(() => { f._closing = false; busy = false; }, 1400);
        });
        return true;
      },
      get done() { return g.flowers.every(f => f.closeTarget > 0.5) && !busy; },
      force() { g.flowers.forEach(f => { f.closeTarget = 1; f.close = 1; f._closing = false; }); busy = false; g.bfly.state = 'perch'; g.bfly.show = 1; g.bfly.perchAt(g.flowers[4]); },
    };
  }

  /* --- 6: mushroom lamps along the path home — the butterfly lights each one --- */
  taskLamps() {
    const g = this;
    let busy = false;
    const q = this.seq(() => g.lamps, l => l.on);
    return {
      before: 12,
      focus: () => { if (busy) return []; const l = q.next(); return l ? [{ x: l.px, y: l.py, r: 50, a: q.fade(), strong: true }] : []; },
      down(p) {
        if (busy) return false;
        const l = q.next();
        if (!l || !l.hit(p.x, p.y)) return false;
        busy = true;
        g.sendTo(l, () => {
          l.on = true; g.bfly.wig = 0.8;
          g.audio.play('seq-lamps', g.lamps.filter(x => x.on).length - 1);
          g.particles.sparkles(l.px, l.py, 10, [255, 214, 150]);
          setTimeout(() => { busy = false; }, 700);
        }, 70);
        return true;
      },
      get done() { return g.lamps.every(l => l.on) && !busy; },
      force() { g.lamps.forEach(l => l.force()); busy = false; g.bfly.state = 'perch'; g.bfly.show = 1; g.bfly.perchAt(g.lamps[2]); },
    };
  }

  /* --- 7: a leaf blanket for the little fairy (body only — the face stays free) --- */
  taskBlanket() {
    const g = this;
    let cur = null;
    const d = () => g.blanket.drag;
    return {
      before: 13, after: 14,
      focus: () => {
        if (d().done) return [];
        const pts = [];
        if (!cur) pts.push({ x: d().x, y: d().y - 6, r: 60 });
        pts.push({ x: d().tx, y: d().ty - 6, r: 60, weak: !cur, strong: !!cur, a: 1 });
        return pts;
      },
      down(p) {
        if (d().done || !d().hit(p.x, p.y + 10)) return false;
        cur = d(); cur.down(p.x, p.y); g.audio.play('drag');
        return true;
      },
      move(p) { if (cur) cur.move(p.x, p.y); },
      up() { if (cur) cur.up(); cur = null; },
      get done() { return d().done; },
      force() { d().force(); g.fairy.sleepTarget = 0.6; },
    };
  }

  /* --- 8: hold the moon flower until it opens; the butterfly flies in to sleep --- */
  taskMoonflower() {
    const g = this, M = () => g.moonflower;
    let inside = false;
    return {
      before: 16, after: 17,
      focus: () => (M().open ? [] : [{ x: M().head.x, y: M().head.y, r: 80, strong: true }]),
      hint(ctx, w, a) {
        if (M().held || !g.handOk()) return;
        const idle = g.t - Math.max(g.lastAct || 0, g.activeAt || 0);
        const vis = a * clamp((idle - 1.2) / 1.2);
        if (vis < 0.01) return;
        const cyc = (w.t % 5) / 5, press = cyc > 0.15 && cyc < 0.85, fill = clamp((cyc - 0.15) / 0.65);
        const c = M().head;
        if (press) {
          drawHoldRing(ctx, c.x, c.y, fill, 0.85 * vis, w.t);
        }
        drawGlow(ctx, c.x, c.y + 10, 34, [255, 246, 225], vis * 0.45);
        drawHand(ctx, c.x + 6, c.y + 20 + (press ? 0 : 14), 1.1, vis * Math.min(1, Math.sin(Math.PI * cyc) * 2.5), press ? 1 : 0);
      },
      down(p) {
        if (M().open || dist(p.x, p.y, M().head.x, M().head.y) > 130) return false;
        M().held = true;
        g.audio.play('beacon-fill');
        return true;
      },
      up() { M().held = false; if (!M().open) g.audio.fadeCurrent(); },
      get done() { return inside; },
      force() { M().open = true; M().light = 1; M().k = 1; inside = true; g.bfly.state = 'perch'; g.bfly.show = 1; g.bfly.perchAt(M()); g.bfly.small = 0.8; g.bfly.sleepTarget = 0.5; },
      onUpdate() {
        if (!M().open && M().light >= 1) {
          M().open = true; M().held = false;
          g.audio.play('beacon-on');
          g.particles.sparkles(M().head.x, M().head.y, 16, [235, 240, 255], 80);
          setTimeout(() => {
            g.sendTo(M(), () => { g.bfly.sleepTarget = 0.5; g.audio.play('chime-soft', 2, 0.6); setTimeout(() => { inside = true; }, 1200); }, 90);
            g.bfly.shrink = true;
          }, 1500);
        }
      },
    };
  }

  /* --- 9: the WOW — stroke the night sky and butterflies of light are born under the finger --- */
  taskLights() {
    const g = this;
    let held = false, last = null, fx = 0, full = false;
    const inSky = p => p.y < HORIZON + 60;
    return {
      before: 18, after: 19,
      focus: () => [],
      hint(ctx, w, a) {
        if (held || !g.handOk()) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(250, 1350, k), y: 300 + Math.sin(k * Math.PI * 2) * 30 }));
      },
      down(p) {
        if (!inSky(p)) return false;
        held = true; last = p; g.spawnLight(p.x, p.y);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        return true;
      },
      move(p) {
        if (!held || !inSky(p)) return;
        const d = dist(p.x, p.y, last.x, last.y);
        g.lightAcc += strokeDt(last, p, d) * CONFIG.lightNeed / STROKE_SEC; fx += d;
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        if (fx > 70) { fx = 0; g.spawnLight(p.x, p.y); g.particles.sparkles(p.x, p.y, 2, [210, 220, 255], 24); }
        if (!full) g.audio.strokeTouch(clamp(d / 40, 0.5, 1)); // the sky-stroke plays the lullaby too
        last = p;
      },
      up() { held = false; if (!full && strokeLift(this, g.lightAcc / CONFIG.lightNeed)) g.lightAcc = CONFIG.lightNeed; },
      onUpdate() {
        if (!full && g.lightAcc >= CONFIG.lightNeed) {
          full = true; g.audio.strokeEnd(); g.audio.play('glow');
          // a last little flight of light rises from the moon flower
          for (let i = 0; i < 8; i++) setTimeout(() => g.spawnLight(g.moonflower.head.x + rand(-60, 60), g.moonflower.head.y - rand(0, 60)), i * 260);
        }
      },
      get spent() { return full; },
      get done() { return full; },
      force() { full = true; g.lightAcc = CONFIG.lightNeed; },
    };
  }
  spawnLight(x, y) {
    if (this.lights.length >= 34) return;
    const cols = [[170, 200, 255], [210, 170, 255], [255, 226, 160], [160, 240, 220]];
    this.lights.push({ x, y, vx: rand(-14, 14), vy: rand(-34, -20), t: 0, life: rand(9, 13), ph: rand(0, TAU), size: rand(34, 54), c: Math.floor(rand(0, 4)) % 4, col: cols[Math.floor(rand(0, 4)) % 4] });
  }

  /* --- 10: five stars — they join into a butterfly in the sky --- */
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
      before: 20, after: 21,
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
        if (task && task.onUpdate) task.onUpdate();
        if (task && task.done) { this.setState('pause'); if (task.after) this.narrate(task.after); }
        break;
      }
      case 'pause': {
        const task = this.curTask();
        if (task && task.onUpdate) task.onUpdate();
        if (this.stateT >= (task.breathe ? 1 : CONFIG.pauseAfterAction) && this.t >= this.narrUntil) {
          this.taskIdx++;
          this.setState(this.taskIdx < this.tasks[this.phase].length ? 'prompt' : 'waitPhase');
        }
        break;
      }
      case 'waitPhase': this.beginTransition(); break;
      case 'transition': {
        const k = clamp(this.stateT / CONFIG.transitionSec[this.phase]);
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
    if (next < 3) this.audio.setPhase(next, CONFIG.transitionSec[this.phase]);
    else this.enterDream(CONFIG.transitionSec[2]);
  }
  enterDream(dur) {
    this.dreamTarget = 1;
    document.body.classList.add('dream');
    this.bfly.sleepTarget = 1; this.fairy.sleepTarget = 1; this.snail.sleepTarget = 1; this.house.sleepTarget = 1;
    this.audio.setPhase(3, dur);
    this.dreamLines = [[this.t + CONFIG.dreamMidLineAfter, NARRATION.mid, 'prompt'], [this.t + CONFIG.dreamLastLineAfter, NARRATION.last, 'soft']];
  }

  jumpTo(k) {
    this.build();
    for (let p = 0; p < Math.min(k, 3); p++) this.tasks[p].forEach(t => t.force());
    this.particles.list.length = 0;
    this.quietUntil = this.t + 4;
    this.phase = k; this.phaseF = k; this.phaseT = 0; this.taskIdx = 0;
    this.running = true;
    this.audio.restore();
    if (k >= 3) {
      this.dreamAmt = 1; this.setState('dream'); this.enterDream(2);
      this.bfly.sleep = 1; this.fairy.sleep = 1;
      this.dreamLines = [[this.t + 6, NARRATION.mid, 'prompt'], [this.t + 20, NARRATION.last, 'soft']];
    } else { this.audio.setPhase(k, 2); this.setState('intro'); }
    this.openSaid = k > 0;
  }

  skip() {
    const t = this.curTask();
    if (this.state === 'active' || this.state === 'intro' || this.state === 'prompt') {
      if (this.state !== 'active') { t._said = true; this.narrUntil = 0; this.setState('active'); }
      t.force();
    } else if (this.state === 'pause') this.stateT = CONFIG.pauseAfterAction;
    else if (this.state === 'transition') this.stateT = CONFIG.transitionSec[this.phase];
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
    // after a stroking task is complete the screen stays quiet until the next task — no sparkles that feel like "keep going"
    const cur = this.curTask();
    if (cur && cur.move && (cur.spent || cur.done)) return;
    if (task && !task.spent && taskDown(task, p)) { this.activeTask = task; this.lastAct = this.t; task._acted = true; return; }
    // a few quiet surprises — each answers once, then rests
    const D = this.dandelion;
    if (dist(p.x, p.y, D.x, D.y - 120) < 60 && D.blown < 0.05 && this.phaseF < 2.2) { this.blowDandelion(); return; }
    if (dist(p.x, p.y, 150, 520) < 130 && this.willowShake < 0.2) { this.shakeWillow(); return; }
    if (this.snail.hit(p.x, p.y) && this.snail.wig < 0.2 && this.t - (this._snailAt || -9) > 6) { this._snailAt = this.t; this.snail.wig = 1; this.particles.sparkles(this.snail.x, this.snail.y - 40, 5, [255, 240, 220], 25); return; }
    if (Math.pow((p.x - POND.x) / POND.rx, 2) + Math.pow((p.y - POND.y) / POND.ry, 2) < 1 && this.t - (this._pondAt || -9) > 3) {
      this._pondAt = this.t; this.scene.ripples.push({ x: p.x, y: p.y, k: 0, big: 1 }); this.particles.sparkles(p.x, p.y, 5, [255, 250, 230], 20); return;
    }
    if (p.y < HORIZON - 40 && this.phaseF > 1.8 && this.stars.every(s => s.on) && this.t - (this._shootAt || -9) > 4) { this._shootAt = this.t; this.shoot(); this.audio.play('chime-soft', 4, 0.4, 'surprise'); return; }
    this.puff(p, false);
  }
  onMove(p) {
    const t = this.activeTask;
    if (!t) return;
    // once a stroking task has had enough, the finger is let go: no more sparkles or notes, the world moves on
    if (this.state !== 'active' || t.spent || t.done) {
      if (t.up) t.up(p); this.activeTask = null;
      // a clear "that's it": one soft ring where the finger was, and the glow under it goes out
      this.particles.ring(p.x, p.y, [255, 246, 225], 12, 70, 1.8, 2.4, 0.8);
      if (this.touchGlow) this.touchGlow.a = 0;
      return;
    }
    if (t.move) { t.move(p); this.lastAct = this.t; }
  }
  onUp(p) { if (this.activeTask && this.activeTask.up) this.activeTask.up(p); this.activeTask = null; }
  puff(p, sound) {
    this.particles.sparkles(p.x, p.y, 4, [255, 240, 210], 25);
    if (sound && this.t - (this._whisperAt || -99) > 8) { this._whisperAt = this.t; this.audio.play('whisper', 0, 1, 'surprise'); }
  }
  blowDandelion() {
    const D = this.dandelion; D.blown = 1;
    this.audio.play('seeds', 0, 0.8, 'surprise');
    for (let i = 0; i < 14; i++) this.scene.seeds.push({ x: D.x + rand(-20, 20), y: D.y - 130 + rand(-20, 20), s: rand(0.4, 0.7), ph: rand(0, TAU), tmp: true });
    if (this.scene.seeds.length > 40) this.scene.seeds.splice(7, this.scene.seeds.length - 40);
  }
  shakeWillow() {
    this.willowShake = 1;
    this.audio.play('chime-soft', 1, 0.4, 'surprise');
    for (let i = 0; i < 14; i++) this.particles.add({ x: 150 + rand(-120, 120), y: 470 + rand(-60, 80), vx: rand(5, 25), vy: rand(10, 40), max: rand(2, 3.2), size: rand(3, 6), rgb: [255, 200, 220], type: 'spark', drag: 0.99, grav: 20 });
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
  }
  frame(ts) {
    const dt = Math.min(0.05, (ts - this.last) / 1000);
    this.last = ts;
    this.update(dt);
    if (this.render() && this.fx) this.fx.render(this.lightParams());
    requestAnimationFrame(t => this.frame(t));
  }
  view() {
    const pal = getPalette(this.phaseF), tint = pal.tint;
    const tc = c => [c[0] * tint[0] / 255, c[1] * tint[1] / 255, c[2] * tint[2] / 255];
    return {
      ...liveView(this),
      t: this.t, pal, phaseF: this.phaseF, wind: this.windAmp,
      dream: this.dreamAmt > 0.3, dreamAmt: this.dreamAmt,
      sunSink: clamp(this.phase === 0 ? this.phaseT / 110 : 1),
      tint, tc, col: (c, a = 1) => rgba(tc(c), a),
    };
  }

  update(dt) {
    this.t += dt;
    liveTick(this, dt);
    if (this.running) { this.totalT += dt; this.phaseT += dt; this.stateT += dt; this.updateFlow(dt); }
    this.audio.setPhaseF(this.phaseF);
    const wt = this.dreamTarget > 0 ? 0.15 : lerp(1.5, 0.4, this.calm) * (1 - 0.15 * this.phaseF);
    this.windAmp += (wt - this.windAmp) * (1 - Math.exp(-dt * 0.6));
    this.audio.setWind(clamp(this.windAmp / 1.8));
    this.dreamAmt += (this.dreamTarget - this.dreamAmt) * (1 - Math.exp(-dt * 0.25));
    if (this.touchGlow) this.touchGlow.a *= Math.exp(-dt * 2.5);
    this.haloA += ((this.state === 'active' && this.running ? 1 : 0) - this.haloA) * (1 - Math.exp(-dt * 1.2));
    if (this.cueT >= 0) { this.cueT += dt; if (this.cueT > this.cueLen) this.cueT = -1; }
    if (this.running && !this.openSaid && this.totalT > 2.2) { this.openSaid = true; this.narrate(NARRATION.open); }
    if (this.dreamLines && this.dreamLines.length && this.t >= this.dreamLines[0][0]) { const [, n, m] = this.dreamLines.shift(); this.narrate(n, m); }
    if (this.dreamLines && !this.dreamLines.length && !this.lockAt) this.lockAt = Math.max(this.narrUntil, this.t + 1) + CONFIG.lockAfterLastLine;
    if (this.lockAt > 0 && this.t >= this.lockAt) { this.lockAt = -1; if (window.NightLock) NightLock.fromWorld(this.audio, CONFIG.lockFadeSec); }

    this.breath = breathAt(this.t);
    const w = (this._w = this.view());
    const S = this.scene;
    const task = this.curTask();
    const resting = task && task.breathe && (this.state === 'active' || this.state === 'pause');
    this.breathJoin = resting; this.breathLead = 2 * this.breath - 1; // the fairy and the snail breathe with the wings
    this.bfly.breath = resting ? this.breath : null;
    // on every out-breath a little puff of golden dust leaves the wings
    const out = this._prevBreath !== undefined && this.breath < this._prevBreath;
    if (resting && out && this.t - (this._dustAt || -9) > 0.3) {
      this._dustAt = this.t;
      this.particles.add({ x: this.bfly.x + rand(-30, 30), y: this.bfly.y + rand(-6, 10), vx: rand(-10, 10), vy: rand(-20, -8), max: rand(2, 3), size: rand(2.5, 4), rgb: [255, 228, 160], type: 'spark', drag: 0.98, a: 0.7 });
    }
    this._prevBreath = this.breath;

    // the butterfly shows itself as soon as it leaves the bud, and shrinks a little to fit into the moon flower
    const bf = this.bfly;
    if (bf.state !== 'hidden') bf.show = Math.min(1, bf.show + dt / 1.2);
    if (bf.shrink) bf.small += (0.8 - bf.small) * (1 - Math.exp(-dt * 0.8));
    bf.update(dt, w);
    this.flowers.forEach(f => f.update(dt, w, this.windAmp));
    for (const c of this.clumps) c.sway *= Math.exp(-dt * 1.2);
    this.fairy.update(dt); this.snail.update(dt); this.blanket.update(dt);
    this.house.sleep += ((this.house.sleepTarget || 0) - this.house.sleep) * (1 - Math.exp(-dt * 0.6));
    this.lamps.forEach(l => l.update(dt));
    this.stars.forEach(s => s.update(dt));
    const M = this.moonflower;
    if (M.held && !M.open) M.light = Math.min(1, M.light + dt / CONFIG.holdSec);
    // let go midway: the ring keeps what it filled, the child presses again to finish it
    if (M.open) M.k = Math.min(1, M.k + dt / 3);
    // butterflies of light flutter slowly up and fade away
    this.lights = this.lights.filter(L => {
      L.t += dt;
      L.x += (L.vx + Math.sin(L.t * 0.9 + L.ph) * 16) * dt; L.y += L.vy * dt;
      L.vy *= Math.exp(-dt * 0.08);
      return L.t < L.life;
    });
    this.bubbles.forEach(b => {
      b.update(dt, w);
      if (!b._chimed && b.show > 0.25) { b._chimed = true; if (this.running && this.t > this.quietUntil && this.dreamAmt < 0.5) this.audio.play('bubble'); }
    });
    this.willowShake *= Math.exp(-dt * 0.7);
    this.dandelion.blown = Math.max(0, this.dandelion.blown - dt / 14);
    S.updateDrift(dt, w);
    S.seeds = S.seeds.filter(s => !s.tmp || s.x < 1800);
    S.updateRipples(dt, this.t);
    if (this.running && this.phaseF > 2.2 && this.dreamAmt < 0.9 && this.t > this.nextShoot) { this.nextShoot = this.t + rand(25, 45); this.shoot(); }
    this.shooting = this.shooting.filter(s => { s.k += dt / 1.4; return s.k < 1; });
    this.particles.update(dt, w);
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
    this.drawConstellation(ctx, w);
    this.stars.forEach(s => s.draw(ctx, w));
    for (const s of this.shooting) {
      const x = s.x + 260 * s.k, y = s.y + 110 * s.k, a = Math.sin(Math.PI * s.k);
      for (let i = 0; i < 10; i++) drawGlow(ctx, x - i * 14, y - i * 6, 10 - i * 0.7, [230, 236, 255], a * 0.6 * (1 - i / 10));
    }
    ctx.globalCompositeOperation = 'source-over';
    S.drawSun(ctx, w);
    this.drawMoon(ctx, w);
    S.drawClouds(ctx, w);
    S.drawSeeds(ctx, w, 1 - clamp((w.phaseF - 1.6) / 0.8));

    S.drawGarden(ctx, w);
    S.drawRipples(ctx, w);
    // moonlight on the pond
    const ml = clamp((w.phaseF - 1.6) / 0.8) + 0.6 * ease(this.moonflower.k);
    if (ml > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.save(); ctx.translate(POND.x, POND.y); ctx.scale(2.6, 0.5);
      drawGlow(ctx, 0, 0, 110, [170, 190, 255], 0.12 * Math.min(1, ml) * (0.85 + 0.15 * Math.sin(this.t * 0.6)));
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }
    // back row: willow, fern, the grass clumps
    ctx.save(); ctx.translate(150, 652); ctx.rotate(Math.sin(this.willowShake * 12) * 0.03 * this.willowShake + Math.sin(this.t * 0.35) * 0.008 * this.windAmp);
    SPR.draw(ctx, w, 'willow', 0, -210, 330, 420); ctx.restore();
    SPR.draw(ctx, w, 'fern', 360, 700 - 80, 190, 160);
    for (const c of this.clumps) {
      ctx.save(); ctx.translate(c.x, c.y);
      ctx.rotate(Math.sin(this.t * (0.8 + c.i * 0.1) + c.i * 2) * 0.06 * this.windAmp + c.sway);
      SPR.draw(ctx, w, 'flower-clump', 0, -90 * c.s, 110 * c.s, 180 * c.s);
      ctx.restore();
    }
    SPR.draw(ctx, w, 'mushroom-house', this.house.x, this.house.y - 140, 300, 280);
    if (this.phaseF > 1.2) drawGlow(ctx, this.house.x + 62, this.house.y - 106, 26, [255, 200, 130], 0.45 * clamp(this.phaseF - 1.2) * (1 - 0.5 * this.dreamAmt));
    this.drawMoonflower(ctx, w);

    // everything standing on the ground, back to front
    const items = [];
    this.flowers.forEach(f => items.push([f.base, () => f.draw(ctx, w)]));
    this.lamps.forEach(l => items.push([l.y, () => l.draw(ctx, w)]));
    items.push([this.snail.y, () => this.snail.draw(ctx, w, false)]);
    items.push([this.fairy.y, () => { this.fairy.draw(ctx, w); if (this.blanket.drag.done) this.blanket.draw(ctx, w); }]);
    if (!this.blanket.drag.done) items.push([this.blanket.drag.moving ? 2001 : this.blanket.drag.y + 30, () => this.blanket.draw(ctx, w)]);
    items.push([this.dandelion.y, () => this.drawDandelion(ctx, w)]);
    items.sort((a, b) => a[0] - b[0]).forEach(it => it[1]());

    this.particles.drawSolid(ctx);
    // the butterfly is always in front of everything
    this.bfly.draw(ctx, w);

    // light pass
    ctx.globalCompositeOperation = 'lighter';
    S.drawPollen(ctx, w);
    this.lamps.forEach(l => l.drawGlow(ctx, w));
    this.drawLights(ctx, w);
    this.particles.drawGlow(ctx);
    if (this.touchGlow && this.touchGlow.a > 0.01) drawGlow(ctx, this.touchGlow.x, this.touchGlow.y, 80, [255, 240, 210], this.touchGlow.a * 0.7);
    this.drawHoldProgress(ctx, w);
    this.drawHalos(ctx, w);
    this.drawBreathCue(ctx, w);
    ctx.globalCompositeOperation = 'source-over';
    this.bubbles.forEach(b => b.draw(ctx, w));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const W = this.cv.width, H = this.cv.height;
    const va = 0.12 + 0.25 * clamp(this.phaseF / 3) + 0.25 * this.dreamAmt;
    const g = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(2,3,14,0)'); g.addColorStop(1, `rgba(2,3,14,${va})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    return true;
  }
  /** light sources for the WebGL light pass (js/lighting.js) */
  lightParams() {
    const S = this.scene, f = this.phaseF, mk = clamp((f - 1.4) / 1.2), M = this.moonflower;
    return Lighting.collect(this, {
      sun: S.sun.a > 0.01 ? { x: S.sun.x, y: S.sun.y, a: S.sun.a } : null,
      thr: [0.9, 0.6], bloom: [0.25, 0.7],
      moon: { x: 1250, y: 150, a: mk },
      extra: add => {
        this.lamps.forEach(l => add(l.px, l.py, 280, [255, 195, 120], 0.7 * l.lit));
        const glow = Math.max(ease(M.k), M.light * 0.5);
        if (M.head) add(M.head.x, M.head.y, 420, [180, 205, 255], 0.8 * glow);
        add(this.house.x + 62, this.house.y - 106, 260, [255, 190, 110], 0.7 * clamp(f - 1.2) * (1 - 0.5 * this.dreamAmt));
        for (let i = 0; i < this.lights.length; i += 4) { const L = this.lights[i]; add(L.x, L.y, 180, L.col, 0.35 * clamp(L.t / 0.8) * clamp((L.life - L.t) / 3)); }
      },
    });
  }


  drawDandelion(ctx, w) {
    const D = this.dandelion;
    ctx.save(); ctx.translate(D.x, D.y); ctx.rotate(Math.sin(this.t * 0.9) * 0.04 * this.windAmp);
    ctx.globalAlpha = 1;
    SPR.draw(ctx, w, 'dandelion', 0, -85, 70, 170);
    ctx.restore();
  }

  drawMoonflower(ctx, w) {
    const M = this.moonflower, k = ease(M.k);
    groundShadow(ctx, w, M.x, M.base - 2, 40, 6, 0.12);
    ctx.save(); ctx.translate(M.x, M.base); ctx.rotate(Math.sin(this.t * 0.7) * 0.02 * this.windAmp);
    if (k < 0.99) { ctx.globalAlpha = 1 - k; SPR.draw(ctx, w, 'moonflower-bud', 0, -M.ht / 2, M.wd, M.ht); }
    if (k > 0.01) { ctx.globalAlpha = k; SPR.draw(ctx, w, 'moonflower', 0, -M.ht / 2, M.wd * 1.25, M.ht); }
    ctx.restore();
    // the flower is the night light: it glows softly once open (and a little while held)
    const glow = Math.max(k, M.light * 0.5) * (1 - 0.3 * this.dreamAmt * 0);
    if (glow > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      const h = M.head, f = 0.9 + 0.1 * Math.sin(this.t * 0.8);
      drawGlow(ctx, h.x, h.y, 200 * glow, [190, 210, 255], 0.32 * glow * f);
      drawGlow(ctx, h.x, h.y, 60 * glow, [240, 244, 255], 0.5 * glow * f);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  drawHoldProgress(ctx, w) {
    const M = this.moonflower;
    if (M.open || (!M.held && M.light < 0.01)) return;
    const h = M.head;
    drawHoldRing(ctx, h.x, h.y, M.light, 1, w.t);
  }

  /** one coloured "light" copy of the butterfly per colour (cached) */
  lightSprite(c, col) {
    this._ls = this._ls || [];
    if (this._ls[c]) return this._ls[c];
    const im = SPR.img.butterfly;
    if (!im) return null;
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const g = cv.getContext('2d');
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.75;
    g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; g.fillRect(0, 0, cv.width, cv.height);
    SPR.img['light-' + c] = cv; SPR.selfLit['light-' + c] = true;
    return (this._ls[c] = cv);
  }
  drawLights(ctx, w) {
    for (const L of this.lights) {
      const a = clamp(L.t / 0.8) * clamp((L.life - L.t) / 3);
      if (a <= 0.01) continue;
      drawGlow(ctx, L.x, L.y, L.size * 1.2, L.col, 0.28 * a);
      if (this.lightSprite(L.c, L.col)) {
        ctx.save(); ctx.globalAlpha = a * 0.9;
        drawWings(ctx, null, 'light-' + L.c, L.x, L.y, L.size, 0.5 + 0.5 * Math.cos(L.t * 5 + L.ph));
        ctx.restore();
      }
    }
  }

  drawMoon(ctx, w) {
    const mk = clamp((w.phaseF - 1.4) / 1.2);
    if (mk <= 0) return;
    const x = 1250, y = 150;
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, x, y, 320, [170, 190, 255], 0.26 * mk);
    drawGlow(ctx, x, y, 110, [210, 220, 255], 0.3 * mk);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = mk; SPR.draw(ctx, null, 'moon', x, y, 110, 110); ctx.globalAlpha = 1;
  }

  /** soft lines join the lit stars, and a butterfly of light appears around them */
  drawConstellation(ctx, w) {
    const vis = clamp((w.phaseF - 1.5) / 0.8);
    if (vis <= 0) return;
    const st = this.stars;
    ctx.lineCap = 'round';
    for (let i = 1; i < st.length; i++) {
      const a = Math.min(st[i - 1].lit, st[i].lit) * vis;
      if (a < 0.01) continue;
      ctx.strokeStyle = `rgba(210,222,255,${0.4 * a})`; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(st[i - 1].x, st[i - 1].y); ctx.lineTo(st[i].x, st[i].y); ctx.stroke();
    }
    const all = Math.min(...st.map(s => s.lit)) * vis;
    if (all > 0.01 && SPR.img.butterfly) {
      ctx.save(); ctx.globalAlpha = 0.12 * all * (0.85 + 0.15 * Math.sin(this.t * 0.6));
      SPR.draw(ctx, null, 'butterfly', 478, 150, 420, 270);
      ctx.restore();
    }
  }

  drawHalos(ctx, w) {
    if (this.haloA < 0.01 || this.dreamTarget > 0) return;
    const task = this.curTask();
    if (!task) return;
    const a = this.haloA;
    for (const pt of task.focus()) {
      const b = 0.5 + 0.5 * Math.sin(w.t * TAU / 4);
      const k = (pt.weak ? 0.45 : 1) * (pt.a === undefined ? 1 : pt.a);
      if (k <= 0.01) continue;
      const st = pt.strong ? 1 : 0;
      drawGlow(ctx, pt.x, pt.y, pt.r * (1.5 + 0.25 * b), [255, 236, 190], a * (0.22 + 0.22 * b) * k * (1 + st * 1.4));
      if (st) drawGlow(ctx, pt.x, pt.y, pt.r * 0.8, [255, 246, 220], a * (0.35 + 0.3 * b) * k);
      const rp = ((w.t + pt.x * 0.003) / 3.2) % 1;
      if (!pt.weak) {
        ctx.strokeStyle = rgba([255, 246, 220], a * (0.55 + 0.3 * b) * k);
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (0.78 + 0.06 * b), 0, TAU); ctx.stroke();
      }
      ctx.strokeStyle = rgba([255, 244, 215], a * (0.6 + st * 0.3) * (1 - rp) * k);
      ctx.lineWidth = 5 + st * 2;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (0.8 + rp * 0.7), 0, TAU); ctx.stroke();
    }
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

  /** narration moments + the breathing rest: a soft light around the butterfly grows and shrinks with the breath */
  drawBreathCue(ctx, w) {
    const task = this.curTask();
    const rest = task && task.breathe && this.state === 'active' ? clamp((this.t - this.activeAt) / 2) : 0;
    const cue = this.cueT >= 0 ? clamp(this.cueT / 1.5) * clamp((this.cueLen - this.cueT) / 2) : 0;
    const env = Math.max(rest, cue * 0.6);
    if (env < 0.01 || this.bfly.state === 'hidden') return;
    const b = this.breath;
    drawGlow(ctx, this.bfly.x, this.bfly.y, 80 + 60 * b, [255, 240, 220], 0.22 * env * (0.5 + 0.5 * b));
  }
}

/* ---------------- boot ---------------- */
(function boot() {
  const canvas = document.getElementById('game');
  const audio = new AudioManager();
  const game = new GardenGame(canvas, audio);
  window.__game = game;
  if (typeof Lighting !== 'undefined') game.fx = Lighting.create(canvas);

  const startScreen = document.getElementById('start');
  const startBtn = document.getElementById('startBtn');
  const bar = document.getElementById('loadFill');
  let total = audio.fileCount + 30, done = 0;
  const tick = () => { done++; bar.style.width = `${Math.min(100, (done / total) * 100)}%`; };
  Promise.all([SPR.load('butterfly/img/', n => { total += n - 30; }, tick), audio.prefetch(tick)]).then(() => {
    bar.style.width = '100%';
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
