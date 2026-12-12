'use strict';
/* ============================================================
   לילה טוב לשלג — Goodnight Snow · world 3 on the same engine
   (uses particles.js, audio.js, entities.js helpers: SPR,
   Draggable, SkyStar, DreamBubble, drawGlow …)
   Virtual world 1600 × 900.
   ============================================================ */

const CONFIG = {
  W: 1600, H: 900,
  pauseAfterAction: 4,
  hugSec: 4.2,                  // the chick and its mother: come close, hug, settle
  handAgainAfter: 20,
  stepGap: 2.5,
  introDelay: 1.5,
  transitionSec: [12, 12, 22],
  dreamFadeSec: 80,
  dreamMidLineAfter: 14,        // narration 23 (~2s after the ~11s dream-entry line 22; was 26 — too empty, 8.12.2026)
  dreamLastLineAfter: 27,       // narration 24 (~3s after line 23; was 52)
  nightlightMinutes: 20,
  lockAfterLastLine: 3,         // seconds after the last line before fading into the good-night room
  lockFadeSec: 8,               // crossfade from the world into the room
  breathIn: 4, breathOut: 6,    // breathe with the little bear: in 4s, out 6s (a puff of steam)
  restCycles: 1,                // rest: one full breath after the line ends (the cue starts with the line)
  holdSec: 3,                   // press-and-hold the cloud to uncover the moon
};

/* 24 narration points (snow/audio/narration-N.mp3)
    1 פתיחה           2 לפני השלג        3 אחרי השלג        4 נשימה עם הדובון
    5 לפני האפרוח      6 אחרי האפרוח      7 לפני בובת השלג   8 עוד כדור למעלה   9 אחרי בובת השלג
   10 מעבר לדמדומים   11 לפני הפינגווינים 12 אחרי (כלב הים)  13 לפני פנסי הקרח
   14 לפני הצעיף                         15 אחרי הצעיף
   16 מעבר ללילה      17 לפני הירח        18 אחרי הירח       19 לפני הזוהר      20 אחרי הזוהר
   21 לפני הכוכבים    22 כניסה לחלום      23 באמצע החלום     24 סיום */
// open and close on the same shot (9.12.2026, NEW-SCREEN rule 33); ?cz= to try another zoom
const CLOSE_ZOOM = +(new URLSearchParams(location.search).get('cz') || 2.2);
const NARRATION = { open: 1, transition: [10, 16, 22], mid: 23, last: 24 };

const HORIZON = 480;     // above this = sky
const GROUND_Y0 = 430;   // top of the painted snowfield

const SNOW_PAL = [
  { skyTop: '#a98ac8', skyMid: '#f0a9bd', skyBot: '#ffdcc0', tint: [255, 240, 240] },
  { skyTop: '#28285e', skyMid: '#625698', skyBot: '#c398c2', tint: [184, 170, 224] },
  { skyTop: '#060b28', skyMid: '#111f4c', skyBot: '#2a4480', tint: [126, 146, 204] },
  { skyTop: '#03071c', skyMid: '#09143c', skyBot: '#1a2d5e', tint: [100, 116, 176] },
].map(p => { const o = {}; for (const k in p) o[k] = Array.isArray(p[k]) ? p[k] : hexRgb(p[k]); return o; });
function getPalette(f) {
  f = clamp(f, 0, 3);
  const i = Math.min(2, Math.floor(f)), t = f - i, A = SNOW_PAL[i], B = SNOW_PAL[i + 1], o = {};
  for (const k in A) o[k] = mixRgb(A[k], B[k], t);
  return o;
}
SPR.depth.snowfield = 1.15; SPR.depth.cave = 1.3; SPR.depth.pine = 1.5; SPR.depth.cabin = 1.4; SPR.depth.branch = 1.6;
Object.assign(SPR.selfLit, { aurora: true });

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

/** a soft painted-looking shadow on the snow */
function snowShadow(ctx, w, x, y, rx, ry = 8, a = 0.16) {
  ctx.fillStyle = w.col([120, 130, 190], a);
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

/* two extra dream symbols for this world */
DreamBubble.prototype._fish = function (ctx, w) {
  ctx.translate(Math.sin(w.t * 0.8) * 3, Math.sin(w.t * 0.6) * 2);
  ctx.rotate(Math.sin(w.t * 0.7) * 0.15);
  SPR.draw(ctx, null, 'fish', 0, 0, 34, 26);
};
DreamBubble.prototype._flake = function (ctx, w) {
  ctx.rotate(w.t * 0.15);
  SPR.draw(ctx, null, 'snowflake', 0, 0, 30, 30);
};

/* ============================================================
   Scene — sky, sun/moon, painted snowfield, falling snow, aurora
   ============================================================ */
class SnowScene {
  constructor() {
    const r = seeded(20261130);
    this.bgStars = Array.from({ length: 170 }, () => ({ x: -500 + r() * 2600, y: -300 + r() * 760, s: 0.6 + r() * 1.6, ph: r() * TAU }));
    this.clouds = [
      { x: 120, y: 190, s: 1.0, v: 7, k: 0 }, { x: 650, y: 90, s: 0.8, v: 5, k: 1 },
      { x: 1300, y: 250, s: 0.85, v: 8, k: 0 }, { x: 1800, y: 130, s: 0.7, v: 6, k: 1 },
    ];
    this.flakes = Array.from({ length: 150 }, () => ({ x: r() * 2000 - 200, y: r() * 1000 - 100, s: 0.3 + r() * 0.9, ph: r() * TAU, push: 0, pvx: 0, pvy: 0 }));
    this.sun = { x: 760, y: 380 };
    this.smoke = [];
    this.NB = 44; this.AX0 = -300; this.ABW = 2200 / 44;
    this.aur = new Float32Array(this.NB);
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
    const sx = this.sun.x, sy = 380 + 70 * w.sunSink + 200 * clamp(w.phaseF);
    this.sun.a = a; this.sun.dy = sy; // where it is drawn — the sunbeams start here
    const sb = SPR.sunBreath();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, sx, sy, sb * 460, [255, 180, 170], 0.45 * a);
    drawGlow(ctx, sx, sy, sb * 170, [255, 224, 190], 0.7 * a);
    ctx.globalCompositeOperation = 'source-over';
    if (!SPR.sun(ctx, sx, sy, 64, a, clamp(w.phaseF / 1.1))) { // painted sun; old drawn disc as fallback
      const g = ctx.createRadialGradient(sx, sy - 10, 5, sx, sy, 56);
      g.addColorStop(0, `rgba(255,246,226,${a})`); g.addColorStop(1, `rgba(255,186,160,${a})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 54, 0, TAU); ctx.fill();
    }
  }

  /** additive sunbeams fanning out from the setting sun over the snow (like the forest's) — fade out by dusk */
  drawSunbeams(ctx, w) {
    const a = 1 - clamp(w.phaseF / 0.9);
    if (a <= 0 || !this.sun.dy) return;
    const x = this.sun.x, y = this.sun.dy;
    const g = ctx.createRadialGradient(x, y, 50, x, y, 1700);
    g.addColorStop(0, `rgba(255,214,176,${0.11 * a})`);
    g.addColorStop(0.5, `rgba(255,200,180,${0.04 * a})`);
    g.addColorStop(1, 'rgba(255,200,180,0)');
    ctx.fillStyle = g;
    for (let i = 0; i < 9; i++) {
      const base = -0.3 + i * 0.47 + Math.sin(w.t * 0.04 + i) * 0.025;
      const half = 0.034 + 0.014 * Math.sin(w.t * 0.3 + i * 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(base - half) * 1800, y + Math.sin(base - half) * 1800);
      ctx.lineTo(x + Math.cos(base + half) * 1800, y + Math.sin(base + half) * 1800);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** the painted snowfield, mirrored to the sides for wide screens and downward for tall ones */
  drawSnowfield(ctx, w) {
    const im = SPR.has('snowfield') ? (w.tint ? SPR.tinted('snowfield', w.tint) : SPR.img.snowfield) : null;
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
    const sy = Math.round(im.height * 0.75), sh = im.height - sy, bottom = y0 + dh;
    ctx.save();
    ctx.translate(0, bottom * 2);
    ctx.scale(1, -1);
    for (const xx of [x0 - dw, x0, x0 + dw]) ctx.drawImage(im, 0, sy, im.width, sh, xx, bottom - sh * k, dw, sh * k);
    ctx.restore();
  }

  /** falling snow: wild before the child strokes it, slow and soft after */
  updateFlakes(dt, w, calm, touch) {
    const vy = lerp(190, 30, calm), vx = lerp(150, 10, calm);
    for (const f of this.flakes) {
      if (touch && touch.a > 0.3) {
        const d = dist(f.x, f.y, touch.x, touch.y);
        if (d < 160) {
          f.push = Math.min(1, f.push + dt * 4);
          // the flakes near the finger swirl along with the hand (like the treetop leaning with it)
          const k = Math.min(1, dt * 5) * (1 - d / 160);
          f.pvx += ((touch.vx || 0) * 0.45 - f.pvx) * k;
          f.pvy += ((touch.vy || 0) * 0.3 - f.pvy) * k;
        }
      }
      f.push *= Math.exp(-dt * 0.6);
      f.pvx *= Math.exp(-dt * 1.4); f.pvy *= Math.exp(-dt * 1.4);
      const slow = 1 - 0.8 * f.push;
      f.x += ((vx * f.s + Math.sin(w.t * 0.6 + f.ph) * 18) * slow + f.pvx) * dt;
      f.y += (vy * (0.5 + f.s * 0.6) * slow + f.pvy) * dt;
      if (f.y > 960 || f.y < -200) { f.y = -40 - Math.random() * 60; f.x = Math.random() * 2000 - 300; f.push = 0; f.pvx = 0; f.pvy = 0; }
      if (f.x > 1850) f.x -= 2200;
      if (f.x < -400) f.x += 2200;
    }
  }
  drawFlakes(ctx, w, amt) {
    if (amt <= 0.01) return;
    const col = w.tc([255, 255, 255]);
    for (const f of this.flakes) {
      const a = amt * (0.45 + 0.5 * f.s) * (1 + f.push * 0.6);
      if (f.s > 1.0) {
        ctx.save(); ctx.globalAlpha = Math.min(1, a); ctx.translate(f.x, f.y); ctx.rotate(w.t * 0.4 + f.ph);
        SPR.draw(ctx, w, 'snowflake', 0, 0, 16 * f.s, 16 * f.s); ctx.restore();
      } else {
        drawGlow(ctx, f.x, f.y, 3 + f.s * 5, col, Math.min(1, a * 0.9));
      }
    }
  }

  /** the aurora (the snow world's fireflies): glowing ribbons that grow where the child strokes the sky */
  /** level of the aurora at world x (smooth between the painted bins) */
  aurAt(x) {
    const f = (x - this.AX0) / this.ABW - 0.5, i = Math.floor(f), t = f - i;
    const a = this.aur[clamp(i, 0, this.NB - 1)], b = this.aur[clamp(i + 1, 0, this.NB - 1)];
    return Math.min(1, lerp(a, b, ease(clamp(t))));
  }
  /** a vertical light ray: transparent top → violet → green → bright edge → quick fade (one column of the curtain) */
  rayStrip() {
    if (this._ray) return this._ray;
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(150,90,230,0)');
    gr.addColorStop(0.3, 'rgba(170,100,235,0.22)');
    gr.addColorStop(0.62, 'rgba(80,225,175,0.55)');
    gr.addColorStop(0.88, 'rgba(150,255,205,0.95)');
    gr.addColorStop(0.95, 'rgba(225,255,240,1)');
    gr.addColorStop(1, 'rgba(150,255,205,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    return (this._ray = c);
  }
  /** the aurora: curtains of light rays that grow where the child strokes the sky, shimmer, follow the finger,
      and burst into a travelling wave of colour when the sky is full. `quiet` (0..1) calms it around the star picture. */
  drawAurora(ctx, w, mul, quiet = 0) {
    if (mul <= 0.01) return;
    const K = 0.5, OY = -40, CW = 2200, CH = 480, t = w.t;
    if (!this._ac) {
      this._ac = document.createElement('canvas'); this._ac.width = CW * K; this._ac.height = CH * K;
      this._ab = document.createElement('canvas'); this._ab.width = CW / 8; this._ab.height = CH / 8; // tiny copy = soft halo
    }
    const c = this._ac, g = c.getContext('2d'), ray = this.rayStrip();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(K, 0, 0, K, -this.AX0 * K, -OY * K);
    const T = this.touch, W = this.wave; // finger + the big wave after the sky fills
    const COL = 4;
    // back curtain (higher, dimmer, slower), then the front curtain
    for (const [base, H, sp, al, ph, lay] of [[205, 215, -0.13, 0.55, 2.1, 0], [300, 250, 0.2, 1, 0, 1]]) {
      g.globalCompositeOperation = lay ? 'lighter' : 'source-over';
      for (let x = this.AX0; x < this.AX0 + CW; x += COL) {
        let v = this.aurAt(x + COL / 2);
        if (v < 0.01) continue;
        v = Math.min(1, v);
        // a calm, folded lower edge that drifts slowly
        const y = base + Math.sin(x * 0.0042 + t * sp + ph) * 42 + Math.sin(x * 0.0115 - t * 0.33 + ph) * 15 + Math.sin(x * 0.027 + t * 0.21) * 5;
        // rays: fine vertical streaks that slide along the curtain and shimmer
        const r1 = 0.5 + 0.5 * Math.sin(x * 0.083 + t * 0.9 + ph), r2 = 0.5 + 0.5 * Math.sin(x * 0.031 - t * 0.55 + ph * 2);
        const rays = 0.45 + 0.55 * r1 * r2;
        let boost = 0;
        if (T && T.a > 0.01) { const d = (x - T.x) / 170; boost += T.a * Math.exp(-d * d) * 0.9; }
        if (W && W.k < 1) {
          for (const dir of [1, -1]) { // two waves of light run outward from the middle
            const wx = 800 + dir * W.k * 1300, d = (x - wx) / 210;
            boost += Math.exp(-d * d) * 1.3 * Math.sin(Math.PI * W.k);
          }
        }
        const fold = 0.75 + 0.25 * Math.sin(x * 0.0042 + t * sp + ph + 1.3); // brighter where the curtain folds toward us
        let calm = 1;
        if (quiet > 0) { const d = (x - 455) / 330; calm = 1 - quiet * (0.35 + 0.55 * Math.exp(-d * d * d * d)); }
        const h = H * (0.35 + 0.65 * v) * (0.7 + 0.45 * rays) * (1 + boost * 0.35);
        g.globalAlpha = Math.min(1, v * al * fold * (0.5 + 0.5 * rays + boost) * calm);
        g.drawImage(ray, 0, 0, 4, 256, x, y - h, COL, h);
      }
    }
    // living colour: violet / pink / green bands drifting along the sky
    g.setTransform(K, 0, 0, K, -this.AX0 * K, -OY * K);
    g.globalCompositeOperation = 'source-atop';
    const hx = this.AX0 - 900 + ((t * 40) % 900);
    if (!this._hg) {
      const hg = this._hg = g.createLinearGradient(0, 0, 900, 0);
      hg.addColorStop(0, 'rgb(90,240,170)'); hg.addColorStop(0.35, 'rgb(120,200,255)'); hg.addColorStop(0.6, 'rgb(230,130,220)'); hg.addColorStop(1, 'rgb(90,240,170)');
    }
    g.fillStyle = this._hg; g.globalAlpha = 0.3 + (W && W.k < 1 ? 0.3 * Math.sin(Math.PI * W.k) : 0);
    for (let x0 = hx; x0 < this.AX0 + CW; x0 += 900) { g.save(); g.translate(x0, 0); g.fillRect(0, OY, 900, CH); g.restore(); }
    // halo: a tiny copy, stretched back up = cheap blur
    const b = this._ab.getContext('2d');
    b.globalCompositeOperation = 'copy'; b.drawImage(c, 0, 0, this._ab.width, this._ab.height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, mul) * 0.7; ctx.drawImage(this._ab, this.AX0, OY, CW, CH);
    ctx.globalAlpha = Math.min(1, mul); ctx.drawImage(c, this.AX0, OY, CW, CH);
    ctx.globalAlpha = Math.min(1, mul) * 0.35; ctx.drawImage(c, this.AX0, OY, CW, CH);
    ctx.restore();
  }
  auroraLevel() { let s = 0; for (let i = 8; i < 36; i++) s += Math.min(1, this.aur[i]); return s / 28; }
}

/* ============================================================
   Entities
   ============================================================ */
/* living characters of the snow (eyes in sprite pixels, see LIVE in entities.js) */
Object.assign(SPR.walk, { chick: { n: 10, m: 0.25 } }); // waddle (AI video, 7.12.2026)
Object.assign(SPR.walk, { penguin: { n: 7, m: 0.25 }, seal: { n: 13, m: 0.4 } }); // penguins waddle to the huddle, the seal galumphs (AI video, 7.12.2026 — snow ALL IN)
/* painted one-shot clips for the snow (AI video → frames, 7.12.2026) — see CLIPS in entities.js */
Object.assign(CLIPS, {
  'penguin-nap': { base: 'penguin', n: 41, m: 0.25, fps: 8, sleep: true }, // the 5 in the huddle + mom
  'seal-nap': { base: 'seal', n: 41, m: 0.25, fps: 8, sleep: true },
  'bear-nap': { base: 'bear', n: 41, m: 0.5, fps: 8, sleep: true }, // ends curled up (the sleep painting is wider: bigger margin)
  'chick-nap': { base: 'chick', n: 41, m: 0.25, fps: 8, sleep: true },
  'owl-fluff': { base: 'owl', n: 41, m: 0.25, fps: 12 }, // a tap: fluffs up and blinks
  'bear-yawn': { base: 'bear', n: 41, m: 0.4, fps: 9 },      // the contagious yawn at the start of the dream (bear first …
  'penguin-yawn': { base: 'penguin', n: 41, m: 0.4, fps: 9 }, // … then mom penguin catches it)
  'mom-hug': { base: 'hug-pair', n: 41, m: 0.25, fps: 9 },    // mom wraps a flipper round the chick (both in one painting)
});
const HUG_BOX = { x: 948, y: 832, wd: 136, ht: 182 }; // where hug-pair.webp sits: mom (930, 790) + chick close by (980, 832)
/** start a falling-asleep clip, or doze off the old way when its frames aren't there */
function napOrDoze(c, name) { if (c.sleep > 0.97 || (c.clip && !c.clip.ended)) return; if (!clipStart(c, name)) c.sleepTarget = 1; }
Object.assign(LIVE, {
  bear: { eyes: [[208, 222, 22, 20, 1.45], [372, 218, 22, 22, 1.45]], belly: 0.7 },
  penguin: { eyes: [[157, 108, 10, 12, 1.35], [280, 118, 12, 12, 1.35]], belly: 0.6 },
  chick: { eyes: [[188, 169, 20, 22, 1.25, [244, 224, 208]], [357, 170, 21, 22, 1.25, [244, 224, 208]]], belly: 0.62 },
  seal: { eyes: [[137, 155, 24, 25, 1.42], [257, 158, 27, 24, 1.42]], belly: 0.6 },
  'snowman-head': { eyes: [[252, 365, 19, 20, 1.35, null, [345, 322]], [439, 359, 17, 18, 1.35, null, [345, 322]]], belly: 0.6 },
  owl: { eyes: [[219, 176, 46, 42, 1.25], [405, 179, 47, 45, 1.25]], belly: 0.68 },
});

class Bear {
  constructor() { this.x = 1415; this.y = 812; this.sleep = 0; this.sleepTarget = 0; this.wig = 0; }
  get pos() { return { x: this.x - 10, y: this.y - (this.sleep > 0.5 ? 80 : 130) }; }
  get nose() { return { x: this.x - 2, y: this.y - 82 }; }
  hit(px, py) { return dist(px, py, this.x, this.y - 70) < 85; }
  update(dt) { this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.5)); this.wig *= Math.exp(-dt * 2); clipTick(this, dt); }
  draw(ctx, w, breath) {
    snowShadow(ctx, w, this.x, this.y - 2, 78, 10);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.wig * 10) * 0.04 * this.wig);
    const eyes = this.eyes || (this.eyes = new Eyes(0.2));
    const v = 0.065 * (2 * (breath || 0) - 1); // the bear is the breathing teacher: always the breathing-exercise rhythm
    const lid = eyes.at(w);
    drawWithClip(ctx, w, this, 0, -72, 140, 150, () => SPR.drawLivePair(ctx, w, 'bear', 'bear-sleep', 0, -72, 140, 150, this.sleep, v, lid, 210, 112, 18, -55));
    ctx.restore();
  }
}

/** a sprite with an awake + asleep version that crossfades */
class Sleeper {
  constructor(name, x, y, wd, ht) { Object.assign(this, { name, x, y, wd, ht }); this.sleep = 0; this.sleepTarget = 0; this.blinkT = 0; this.wig = 0; this.flip = 1; }
  get pos() { return { x: this.x, y: this.y - this.ht * 0.85 }; }
  hit(px, py) { return dist(px, py, this.x, this.y - this.ht * 0.5) < Math.max(50, this.ht * 0.55); }
  blink() { if (this.blinkT > 0) return false; this.blinkT = 0.5; return true; }
  update(dt) { this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6)); this.blinkT = Math.max(0, this.blinkT - dt); this.wig *= Math.exp(-dt * 2); clipTick(this, dt); }
  draw(ctx, w, shadow = true) {
    const s = this.sleep;
    if (shadow) snowShadow(ctx, w, this.x, this.y - 2, this.wd * 0.38, 7);
    ctx.save(); ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.wig * 10) * 0.05 * this.wig + (this.lean || 0));
    ctx.scale(this.flip * (1 + (this.squeeze || 0)), 1 - (this.squeeze || 0));
    const sl = this.sleepName || this.name + '-sleep';
    const eyes = this.eyes || (this.eyes = new Eyes((this.x * 0.013) % 2));
    // a tap = a slow blink; the owl is a night bird, only a little sleepy
    const lid = Math.max(eyes.at(w, this.name === 'owl' ? 0.6 : 1), this.blinkT > 0 ? Math.sin(Math.PI * clamp(this.blinkT / 0.5)) * 1.2 : 0);
    const still = this.state === 'walk' || (this.squeeze || 0) > 0.002; // (the hug's sine leaves a tiny squeeze behind — that's not 'still')
    const v = still || this.clip ? 0 : w.breath(this.x * 0.01, s);
    drawWithClip(ctx, w, this, 0, -this.ht / 2, this.wd, this.ht, () => SPR.drawLivePairWalk(ctx, w, this, this.name, sl, 0, -this.ht / 2, this.wd, this.ht, s, v, lid));
    ctx.restore();
  }
}

/** a penguin that waddles to the huddle */
class Waddler extends Sleeper {
  constructor(x, y, tx, ty, i) { super('penguin', x, y, 70, 96); this.hx = x; this.hy = y; this.tx = tx; this.ty = ty; this.i = i; this.k = 0; this.state = 'wait'; this.flip = tx < x ? -1 : 1; }
  go() { this.state = 'walk'; this.k = 0; }
  get home() { return this.state === 'home'; }
  hit(px, py) { return this.state === 'wait' && dist(px, py, this.x, this.y - 48) < 70; }
  force() { this.state = 'home'; this.k = 1; this.x = this.tx; this.y = this.ty; }
  update(dt) {
    super.update(dt);
    SPR.walkStep(this, this.state === 'walk', dt);
    if (this.state === 'walk') {
      this.k = Math.min(1, this.k + dt / 4.5);
      const e = ease(this.k);
      this.x = lerp(this.hx, this.tx, e); this.y = lerp(this.hy, this.ty, e);
      if (this.k >= 1) { this.state = 'home'; if (this.onHome) this.onHome(this); }
    }
  }
  draw(ctx, w) {
    const walking = this.state === 'walk', painted = SPR.hasWalk('penguin'); // with the painted waddle the code rock is only a whisper
    const sway = walking ? Math.sin(w.t * 9 + this.i) * (painted ? 0.02 : 0.09) : Math.sin(w.t * 0.8 + this.i) * 0.015;
    const hop = walking && !painted ? Math.abs(Math.sin(w.t * 9 + this.i)) * 4 : 0;
    snowShadow(ctx, w, this.x, this.y - 2, 26, 6);
    ctx.save(); ctx.translate(this.x, this.y - hop); ctx.rotate(sway); ctx.translate(-this.x, -this.y);
    super.draw(ctx, w, false);
    ctx.restore();
  }
}

class IceLantern {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.on = false; this.lit = 0; this.h = 70; this.px = x; this.py = y - 30; }
  hit(px, py) { return !this.on && dist(px, py, this.px, this.py) < 60; }
  force() { this.on = true; this.lit = 1; }
  update(dt) { this.lit += ((this.on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 1.2)); }
  draw(ctx, w) {
    snowShadow(ctx, w, this.x, this.y - 2, 30, 6);
    if (this.lit < 0.99) { ctx.globalAlpha = 1 - this.lit; SPR.draw(ctx, w, 'lantern', this.x, this.y - this.h / 2, this.h, this.h); }
    if (this.lit > 0.01) { ctx.globalAlpha = this.lit; SPR.draw(ctx, w, 'lantern-lit', this.x, this.y - this.h / 2, this.h, this.h); }
    ctx.globalAlpha = 1;
  }
  drawGlow(ctx, w) {
    if (this.lit < 0.01) return;
    const f = 0.9 + 0.1 * Math.sin(w.t * 1.7 + this.i * 2);
    drawGlow(ctx, this.px, this.py, 80 * this.lit, [255, 200, 130], 0.5 * this.lit * f);
    drawGlow(ctx, this.px, this.py, 16 * this.lit, [255, 244, 210], 0.8 * this.lit);
    ctx.save(); ctx.translate(this.x, this.y + 6); ctx.scale(2.2, 0.45); // warm light on the snow
    drawGlow(ctx, 0, 0, 40, [255, 200, 140], 0.3 * this.lit * f);
    ctx.restore();
  }
}

/** a snowball the child carries onto the snowman */
class Ball {
  constructor(name, x, y, tx, ty, wd, ht, i) {
    this.name = name; this.wd = wd; this.ht = ht; this.i = i;
    this.drag = new Draggable(x, y, tx, ty, { hitR: Math.max(70, ht * 0.62), snap: 150, onArrive: f => this.onArrive && this.onArrive(f) });
  }
  get x() { return this.drag.x; } get y() { return this.drag.y; }
  draw(ctx, w) {
    const d = this.drag, lift = d.moving ? 8 : 0;
    if (!d.done) snowShadow(ctx, w, d.x, d.y + this.ht / 2 - 4 + lift, this.wd * 0.42, 9);
    ctx.save(); ctx.translate(d.x, d.y - lift);
    if (!d.done && d.state === 'drag') ctx.rotate(Math.sin(w.t * 3) * 0.04);
    SPR.draw(ctx, w, this.name, 0, 0, this.wd, this.ht);
    ctx.restore();
  }
}

class Scarf {
  constructor() { this.drag = new Draggable(1268, 866, 1012, 818, { hitR: 70, snap: 150, onArrive: f => this.onArrive && this.onArrive(f) }); }
  update(dt) { this.drag.update(dt); }
  draw(ctx, w) {
    const d = this.drag, on = d.done;
    if (!on) snowShadow(ctx, w, d.x, d.y + 12, 46, 7, 0.12);
    ctx.save(); ctx.translate(d.x, d.y);
    const r = Math.sin(w.t * 0.8) * 0.04, k = d.drape, e = ease(k);
    if (!on) this.r0 = r;
    ctx.rotate(on ? lerp(this.r0 || 0, 0, e) : r);
    // only around the lower body: the face stays free. It wraps on softly, no jump to size (8.12.2026)
    if (on) SPR.drawDrape(ctx, w, 'scarf', 0, 0, lerp(110, 84, e), lerp(40, 30, e), k);
    else SPR.draw(ctx, w, 'scarf', 0, 0, 110, 40);
    ctx.restore();
  }
}

/* ============================================================
   Game
   ============================================================ */
class SnowGame {
  constructor(canvas, audio) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio;
    this.scene = new SnowScene();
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
    this.narrUntil = 0; this.openSaid = false; this.quietUntil = 0; this.dreamLines = null; this.lockAt = 0; this.camPlan = null;
    const A = this.audio, g = this;
    this.scene.aur.fill(0); this.scene.wave = null; this.scene.touch = null; this.aurQuiet = 0;
    this.auroraOn = 0;
    this.bear = new Bear();
    this.mom = new Sleeper('penguin', 930, 790, 100, 140);
    this.chick = new Sleeper('chick', 1530, 836, 72, 84);
    // show the chick the way (drag at least half of it): it stays home, then waddles the whole way to mom,
    // leaving little footprints in the snow (two misses → one touch is enough)
    this.prints = []; this._printAt = null; this._printSide = 1;
    this.chickDrag = new Draggable(1530, 836, 1012, 792, { hitR: 70, snap: 160, path: true, travel: { speed: 88 }, zone: (x, y) => ({ x: clamp(x, 300, 1580), y: clamp(y, 760, 890) }), /* on the snow in front; its own footprints are drawn by the world (drawPrints) */ onArrive: f => { g.hugT = f ? 99 : 0; if (!f) { A.play('huddle'); g.particles.ring(1012, 832, [235, 240, 255], 10, 50, 2, 1.6); } } });
    this.hugT = -1; this.hugDx = 0; this._hugSaid = false; this.hug = { sleep: 0 }; // the painted hug clip runs on this
    this.seal = new Sleeper('seal', 470, 712, 150, 72);
    this.snowman = { x: 262, sleep: 0, sleepTarget: 0, get pos() { return { x: 262, y: 520 }; } };
    this.balls = [
      new Ball('snowball-big', 520, 826, 262, 768, 150, 136, 0),
      new Ball('snowball-mid', 640, 850, 262, 664, 180, 112, 1),
      new Ball('snowman-head', 730, 846, 262, 574, 94, 98, 2),
    ];
    this.balls.forEach(b => { b.onArrive = f => { if (!f) { A.play('seq-snowballs', (g._ballN = (g._ballN || 0) + 1) - 1); g.particles.sparkles(b.x, b.y - 10, 10, [235, 242, 255]); g.particles.ring(b.x, b.y + b.ht / 2 - 8, [235, 240, 255], 10, 50, 2, 1.6); } }; });
    this.huddle = [[560, 612, 600, 652, 0], [700, 600, 650, 640, 1], [1020, 612, 700, 654, 2], [1120, 630, 750, 642, 3], [1230, 612, 800, 656, 4]]
      .map(([x, y, tx, ty, i]) => new Waddler(x, y, tx, ty, i));
    this.huddle.forEach(p => { p.onHome = q => { q.flip = q.i % 2 ? 1 : -1; A.play('seq-penguins', (g._homeN = (g._homeN || 0) + 1) - 1); g.particles.sparkles(q.x, q.y - 60, 6, [255, 240, 220], 30); }; });
    this.scarf = new Scarf();
    this.scarf.onArrive = f => { this.chick.sleepTarget = 0.6; if (!f) { A.play('calm'); this.particles.sparkles(1012 + this.hugDx, 812, 10, [190, 240, 210]); } };
    this.lanterns = [[1092, 812, 0], [1192, 792, 1], [1288, 772, 2]].map(([x, y, i]) => new IceLantern(x, y, i));
    this.owl = new Sleeper('owl', 118, 432, 62, 62); this.owl.sleepName = 'owl-blink';
    this.fox = { x: 905, y: 552, wig: 0 };
    this.hare = { x: -9999, y: 884, on: false, stop: 0, off: true }; // removed: a hare hopping around distracted the child
    this.branchShake = 0;
    this.moonCloud = { k: 0, held: false, light: 0, gone: false };
    this.stars = [[250, 150], [355, 100], [470, 128], [548, 205], [660, 178]].map(([x, y], i) => new SkyStar(x, y, i));
    this.shooting = []; this.nextShoot = 30;
    const g2 = this;
    const inDream = o => ({ get sleep() { return g2.dreamAmt > 0.4 ? o.sleep : 0; }, get pos() { return o.pos; } });
    this.bubbles = [
      new DreamBubble(this.bear, 'moon', 0, 0, -50),
      new DreamBubble(inDream(this.chick), 'fish', 1, 10, -40),
      new DreamBubble(inDream(this.seal), 'cloud', 2, 0, -50),
      new DreamBubble(inDream(this.snowman), 'flake', 3, 30, -40),
    ];
    camOpen(this, CLOSE_ZOOM, () => ({ x: this.bear.x, y: this.bear.y - 72 })); // the opening shot: only the main character
    this.particles = new Particles();
    this.tasks = [
      [this.taskChick(), this.taskSnow(), this.taskRest(), this.taskSnowman()],
      [this.taskHuddle(), this.taskLanterns(), this.taskScarf()],
      [this.taskMoon(), this.taskAurora(), this.taskStars()],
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

  /** a stroking hint: a hand glides from side to side along a path */
  strokeHint(ctx, w, a, path) {
    const cyc = (w.t % 7) / 7, fwd = cyc < 0.5;
    const k0 = ease(clamp((fwd ? cyc : cyc - 0.5) / 0.42));
    const head = fwd ? k0 : 1 - k0;
    const vis = a * Math.min(1, Math.sin(Math.PI * clamp((fwd ? cyc : cyc - 0.5) / 0.48)) * 1.6);
    for (let i = 1; i < 16; i++) {
      const k = head + (fwd ? -1 : 1) * i * 0.02;
      if (k < 0 || k > 1) break;
      const q = path(k);
      drawGlow(ctx, q.x, q.y + 26, 22 - i, [235, 248, 255], vis * 0.45 * (1 - i / 16));
    }
    const q = path(head);
    drawGlow(ctx, q.x, q.y + 26, 40, [240, 250, 255], vis * 0.5);
    drawHand(ctx, q.x, q.y, 1.15, vis, 0);
  }

  /* --- 1: stroke the wild snow until it falls softly --- */
  taskSnow() {
    const g = this;
    let swiping = false, last = null, acc = 0, sinceFx = 0;
    return {
      before: 2, after: 3,
      focus: () => [],
      hint(ctx, w, a) {
        if (swiping) return;
        const t = g.curTask();
        if (t && t._acted && g.t - (g.lastAct || 0) < CONFIG.handAgainAfter) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(460, 1140, k), y: 330 + Math.sin(k * Math.PI * 2) * 18 }));
      },
      down(p) { if (p.y < 40 || p.y > 880) return false; swiping = true; last = p; return true; },
      move(p) {
        if (!swiping) return;
        const d = dist(p.x, p.y, last.x, last.y);
        const speed = d / (Math.max(1, p.time - last.time) / 1000);
        const slow = speed < 1100 ? 1 : Math.max(0.7, 1100 / speed);
        acc += strokeDt(last, p, d); sinceFx += d;
        g.calm = clamp(acc / STROKE_SEC);
        const dts = Math.max(1, p.time - last.time) / 1000;
        g.touchGlow = { x: p.x, y: p.y, a: 1, vx: clamp((p.x - last.x) / dts, -700, 700), vy: clamp((p.y - last.y) / dts, -500, 500) };
        if (sinceFx > 110) {
          sinceFx = 0;
          g.particles.sparkles(p.x, p.y, 4, [235, 245, 255], 34);
          // a few soft flakes swirl off the fingertip and drift down slowly
          for (let i = 0; i < 2; i++) g.particles.add({ x: p.x + rand(-20, 20), y: p.y + rand(-10, 10), vx: (p.x - last.x) * 0.6 + rand(-15, 15), vy: rand(-15, 10), max: rand(1.6, 2.4), size: rand(2, 3.5), rgb: [245, 248, 255], type: 'spark', drag: 0.97, grav: 25 });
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

  /* --- 2: rest — breathe with the little bear (a puff of steam on every out-breath) --- */
  taskRest() {
    const g = this;
    const L = (CONFIG.breathIn + CONFIG.breathOut) * CONFIG.restCycles;
    return {
      before: 4, activeWithLine: true,
      focus: () => [],
      hint() {},
      down() { return false; },
      get done() { return g.state === 'active' && g.t > (g.lineEnd || 0) + L; },
      force() { g.activeAt = -1e9; g.narrUntil = 0; g.lineEnd = -1e9; },
      breathe: true,
    };
  }

  /** drag helper (chick, scarf) */
  dragTask(item, target, before, after, sound) {
    const g = this;
    let cur = null;
    const T = {
      before, after,
      focus: () => {
        const d = item();
        if (d.done || d.travelling) return [];
        const pts = [];
        if (d !== cur) pts.push({ x: d.x, y: d.y - 20, r: 56, strong: d.tapMode });
        const t = target();
        // tap mode: the place still shows, but softly — and the hand shows a tap, not a drag
        pts.push(d.tapMode ? { x: t.x, y: t.y, r: t.r, a: 0.5 } : { x: t.x, y: t.y, r: t.r, weak: !cur, strong: !!cur, a: 1 });
        return pts;
      },
      down(p) {
        const d = item();
        if (d.done || !d.hit(p.x, p.y + 20)) return false;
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
  taskChick() {
    const g = this, t = this.dragTask(() => this.chickDrag, () => ({ x: 1012, y: 792, r: 60 }), 5, 6, 'drag');
    Object.defineProperty(t, 'done', { get: () => g.chickDrag.done && g.hugT >= CONFIG.hugSec });
    const f = t.force; t.force = () => { f(); g.hugT = 99; };
    return t;
  }

  /** little three-toed prints pressed into the snow (toes point the way the chick walked) */
  drawPrints(ctx, w) {
    if (!this.prints.length) return;
    ctx.save(); ctx.lineCap = 'round';
    for (const p of this.prints) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, 0.5); ctx.rotate(p.ang);
      for (const [col, lw, oy] of [[w.col([255, 255, 255], 0.45 * p.a), 2.2, 2.2], [w.col([100, 114, 176], 0.55 * p.a), 3.6, 0]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
        for (const t of [-0.6, 0, 0.6]) { ctx.moveTo(0, oy); ctx.lineTo(Math.cos(t) * 12, oy + Math.sin(t) * 12); }
        ctx.moveTo(0, oy); ctx.lineTo(-5, oy);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** the chick comes home: it shuffles close, mother and chick lean into a hug, then stay snuggled */
  updateHug(dt) {
    if (this.hugT < 0) return;
    const prev = this.hugT;
    this.hugT += dt;
    const T = this.hugT;
    const near = ease(clamp(T / 1.8));                       // slowly come close
    const hug = Math.sin(Math.PI * clamp((T - 1.5) / 2.6));  // lean in … and ease back
    const rest = clamp((T - 2.8) / 1.3);                    // stay snuggled
    this.hugDx = -32 * near;
    if (prev < 1.7 && T >= 1.7 && !this.hug.clip) clipStart(this.hug, 'mom-hug'); // the painted hug (AI video) takes over from here
    clipTick(this.hug, dt);
    const painted = this.hug.clip ? this.hug.clip.k : 0; // while it plays, the code lean/squeeze fades out
    const step = T < 1.8 ? Math.sin(T * 7) * 0.06 * (1 - near) : 0;
    this.mom.lean = (0.17 * hug + 0.05 * rest) * (1 - painted);
    this.chick.lean = (-0.13 * hug - 0.035 * rest + step) * (1 - painted);
    this.mom.squeeze = 0.03 * hug * (1 - painted); this.chick.squeeze = 0.04 * hug * (1 - painted);
    this.hugGlow = hug;
    if (prev < 1.6 && T >= 1.6) {
      this.audio.play('chime-soft', 2);
      this.particles.sparkles(968, 742, 12, [255, 222, 190], 40);
    }
  }
  taskScarf() { return this.dragTask(() => this.scarf.drag, () => ({ x: 1012 + this.hugDx, y: 816, r: 54 }), 14, 15, 'scarf'); }

  /* --- 3: build the snowman — three balls, one after the other --- */
  taskSnowman() {
    const g = this;
    let cur = null, saidMid = false;
    const next = () => g.balls.find(b => !b.drag.done);
    return {
      before: 7, after: 9,
      focus: () => {
        const b = next();
        if (!b) return [];
        const prev = g.balls[b.i - 1];
        if (prev && !prev.drag.done) return [];
        const pts = [];
        if (b !== cur) pts.push({ x: b.x, y: b.y, r: Math.max(50, b.ht * 0.55) });
        pts.push({ x: b.drag.tx, y: b.drag.ty, r: Math.max(46, b.ht * 0.5), weak: !cur, strong: !!cur, a: 1 });
        return pts;
      },
      down(p) {
        const b = next();
        if (!b || !b.drag.hit(p.x, p.y)) return false;
        cur = b; b.drag.down(p.x, p.y); g.audio.play('drag');
        return true;
      },
      move(p) { if (cur) cur.drag.move(p.x, p.y); },
      up() { if (cur) cur.drag.up(); cur = null; },
      onUpdate() {
        if (!saidMid && g.balls[1].drag.done && !g.balls[2].drag.done) { saidMid = true; setTimeout(() => g.narrate(8, 'prompt'), 1500); }
      },
      get done() { return g.balls.every(b => b.drag.done); },
      force() { g.balls.forEach(b => b.drag.force()); },
    };
  }

  /* --- 4: the penguins huddle up, one at a time; then the child taps the seal and it galumphs over to lie down beside them --- */
  taskHuddle() {
    const g = this, SL = () => g.seal;
    const q = this.seq(() => g.huddle, p => p.state !== 'wait');
    let sealReadyAt = -1, sealDone = false;
    const sealTurn = () => g.huddle.every(p => p.home) && !SL().go;
    return {
      before: 11, after: 12,
      focus: () => {
        if (sealTurn()) {
          if (sealReadyAt < 0) sealReadyAt = g.t + CONFIG.stepGap;
          const a = clamp((g.t - sealReadyAt) / 1.5);
          return a > 0 ? [{ x: SL().x, y: SL().y - 36, r: 70, a, strong: true }] : [];
        }
        const p = q.next(); return p ? [{ x: p.x, y: p.y - 50, r: 56, a: q.fade(), strong: true }] : [];
      },
      down(pt) {
        if (sealTurn()) {
          if (sealReadyAt < 0 || g.t < sealReadyAt || dist(pt.x, pt.y, SL().x, SL().y - 36) > 95) return false;
          SL().go = { k: 0, x0: SL().x, y0: SL().y, x1: 588, y1: 718 };
          SL().flip = -1; SL().wig = 0.6;
          g.audio.play('hop', 5);
          g.particles.sparkles(SL().x, SL().y - 40, 8, [230, 236, 255]);
          return true;
        }
        const p = q.next();
        if (!p || !p.hit(pt.x, pt.y)) return false;
        p.go();
        g.audio.play('hop', g.huddle.filter(x => x.state !== 'wait').length - 1);
        g.particles.sparkles(p.x, p.y - 50, 8, [255, 240, 220]);
        return true;
      },
      onUpdate(dt = 0) {
        const S = SL(), m = S.go;
        if (m && !m.arrived) {
          m.k = Math.min(1, m.k + dt / 3.2);
          const e = ease(m.k), ph = m.k * Math.PI * 7;
          const pk = SPR.hasWalk('seal') ? 0.25 : 1; // the painted galumph carries the motion; the code hop stays as a hint
          S.x = lerp(m.x0, m.x1, e); S.y = lerp(m.y0, m.y1, e) - Math.abs(Math.sin(ph)) * 7 * (1 - m.k) * pk;
          S.squeeze = Math.sin(ph) * 0.07 * (1 - m.k) * pk; S.state = 'walk';
          if (m.k >= 1) {
            m.arrived = true; S.squeeze = 0; S.state = null; S.y = m.y1;
            napOrDoze(S, 'seal-nap'); g.audio.play('burrow');
            g.particles.ring(S.x, S.y - 6, [235, 240, 255], 12, 60, 2, 1.6);
            g.particles.sparkles(S.x, S.y - 40, 10, [230, 236, 255]);
            setTimeout(() => { sealDone = true; }, 1200);
          }
        }
      },
      get done() { return sealDone; },
      force() { g.huddle.forEach(p => p.force()); sealDone = true; Object.assign(g.seal, { x: 588, y: 718, flip: -1, go: { arrived: true }, sleepTarget: 1, sleep: 1 }); },
    };
  }

  /* --- 5: ice lanterns along the path to the cave --- */
  taskLanterns() {
    const g = this;
    const q = this.seq(() => g.lanterns, l => l.on);
    return {
      before: 13,
      focus: () => { const l = q.next(); return l ? [{ x: l.px, y: l.py, r: 46, a: q.fade(), strong: true }] : []; },
      down(p) {
        const l = q.next();
        if (!l || !l.hit(p.x, p.y)) return false;
        l.on = true;
        g.audio.play('seq-lanterns', g.lanterns.filter(x => x.on).length - 1);
        g.particles.sparkles(l.px, l.py, 10, [255, 210, 140]);
        return true;
      },
      get done() { return g.lanterns.every(l => l.on); },
      force() { g.lanterns.forEach(l => l.force()); },
    };
  }

  /* --- 6: hold the cloud until it slides away from the moon --- */
  get moonPos() { return { x: 1185, y: 165 }; }
  taskMoon() {
    const g = this, M = () => g.moonCloud;
    const C = () => ({ x: 1185 + 520 * ease(M().k), y: 172 });
    return {
      before: 17, after: 18, hold: true,
      focus: () => (M().gone ? [] : [{ x: C().x, y: C().y, r: 95, strong: true }]),
      hint(ctx, w, a) {
        const t = g.curTask();
        if (M().held) return;
        if (t && t._acted && g.t - (g.lastAct || 0) < CONFIG.handAgainAfter) return;
        const idle = g.t - Math.max(g.lastAct || 0, g.activeAt || 0);
        const vis = a * clamp((idle - 1.2) / 1.2);
        if (vis < 0.01) return;
        const cyc = (w.t % 5) / 5, press = cyc > 0.15 && cyc < 0.85, fill = M().light + (1 - M().light) * clamp((cyc - 0.15) / 0.65);
        const c = C();
        if (press) {
          drawHoldRing(ctx, c.x, c.y, fill, 0.85 * vis, w.t);
        }
        drawGlow(ctx, c.x, c.y + 10, 34, [255, 246, 225], vis * 0.45);
        drawHand(ctx, c.x + 6, c.y + 20 + (press ? 0 : 14), 1.1, vis * Math.min(1, Math.sin(Math.PI * cyc) * 2.5), press ? 1 : 0);
      },
      down(p) {
        if (M().gone || dist(p.x, p.y, C().x, C().y) > 140) return false;
        M().held = true;
        g.audio.play('beacon-fill');
        return true;
      },
      up() { M().held = false; if (!M().gone) { g.audio.fadeCurrent(); const t = g.curTask(); if (t) t._acted = false; } },
      get done() { return M().gone; },
      force() { M().gone = true; M().light = 1; M().k = 1; },
      onUpdate() {
        if (!M().gone && M().light >= 1) {
          M().gone = true; M().held = false;
          g.audio.play('beacon-on');
          g.particles.sparkles(g.moonPos.x, g.moonPos.y, 16, [230, 235, 255], 80);
        }
      },
    };
  }

  /* --- 7: the WOW — stroke the night sky and the northern lights unfold under the finger --- */
  taskAurora() {
    const g = this, S = this.scene;
    let held = false, last = null, fx = 0, fill = false, st = 0;
    const inSky = p => p.y < HORIZON - 10;
    const paint = (p, amt) => {
      for (let i = 0; i < S.NB; i++) {
        const bx = S.AX0 + (i + 0.5) * S.ABW, d = Math.abs(bx - p.x);
        if (d < 150) S.aur[i] = Math.min(1.2, S.aur[i] + amt * (1 - d / 150));
      }
    };
    return {
      before: 19, after: 20,
      focus: () => [],
      hint(ctx, w, a) {
        if (held) return;
        const t = g.curTask();
        if (t && t._acted && g.t - (g.lastAct || 0) < CONFIG.handAgainAfter) return;
        g.strokeHint(ctx, w, a, k => ({ x: lerp(250, 1350, k), y: 250 + Math.sin(k * Math.PI * 2) * 30 }));
      },
      down(p) {
        if (!inSky(p)) return false;
        held = true; last = p; paint(p, 0.12);
        g.touchGlow = { x: p.x, y: p.y, a: 1 }; S.touch = { x: p.x, a: 1 };
        return true;
      },
      move(p) {
        if (!held || !inSky(p)) return;
        const d = dist(p.x, p.y, last.x, last.y);
        paint(p, d / 1300); fx += d; st += strokeDt(last, p, d);
        g.touchGlow = { x: p.x, y: p.y, a: 1 }; S.touch = { x: p.x, a: 1 };
        if (fx > 60) { fx = 0; g.particles.sparkles(p.x, p.y, 2, [150, 255, 200], 26); }
        if (!fill) g.audio.strokeTouch(clamp(d / 40, 0.5, 1)); // the sky-stroke plays the lullaby too
        last = p;
      },
      up() { held = false; if (!fill && strokeLift(this, st / STROKE_SEC)) st = STROKE_SEC + 3; },
      onUpdate() {
        if (!fill && st >= STROKE_SEC && (S.auroraLevel() > 0.4 || st >= STROKE_SEC + 3)) {
          fill = true; held = false; g.audio.strokeEnd(); g.audio.play('aurora');
          S.wave = { k: 0 }; // the WOW: two waves of colour run across the whole sky
        }
        if (fill) for (let i = 0; i < S.NB; i++) S.aur[i] += (1 - S.aur[i]) * 0.01;
      },
      get spent() { return fill; },
      get done() { return fill && S.auroraLevel() > 0.97; },
      force() { fill = true; S.aur.fill(1); },
    };
  }

  /* --- 8: five stars — they join into a little bear in the sky --- */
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
      before: 21,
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
        if (task && task.done) { this.setState('pause'); if (task.after) this.narrate(task.after); }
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
    if (next < 3) this.audio.setPhase(next, this.transSec);
    else this.enterDream(CONFIG.transitionSec[2]);
  }
  enterDream(dur) {
    this.dreamTarget = 1;
    document.body.classList.add('dream');
    // everyone falls asleep one after another (painted clips, ~2 s apart so only 2–3 run at once)
    // 12.12.2026 (rule 36, the same in every world): everyone outside the shot falls asleep first; the yawn comes INSIDE the
    // close-up (~40% in): the bear yawns, the shot eases over to frame mom penguin too, she catches it 2s later and nods off;
    // the camera then closes in on the bear alone, who falls asleep as the world leaves
    const D = CONFIG.dreamLastLineAfter + 0.4 + 5.1 + CONFIG.lockAfterLastLine;
    const early = [[this.chick, 'chick-nap'], ...this.huddle.map(p => [p, 'penguin-nap']), [this.seal, 'seal-nap']];
    yawnPlan(this, [[this.bear, 'bear-yawn', 0], [this.mom, 'penguin-yawn', 2]], 5, c => { if (c === this.mom) napOrDoze(c, 'penguin-nap'); });
    this.napQueue = [
      ...early.map(([c, n], i) => [this.t + 5 + i * 1.8, () => napOrDoze(c, n)]),
      [this.t + D - 6.5, () => this.napWhenFree(this.bear, 'bear-nap')]];
    camClose(this, CLOSE_ZOOM, () => ({ x: this.bear.x, y: this.bear.y - 72 }), D); // the closing shot: same framing as the opening, now asleep
    this.snowman.sleepTarget = 1; this.owl.sleepTarget = 1;
    this.audio.setPhase(3, dur);
    this.dreamLines = [[this.t + CONFIG.dreamMidLineAfter, NARRATION.mid, 'prompt'], [this.t + CONFIG.dreamLastLineAfter, NARRATION.last, 'soft']];
  }

  /** fall asleep — but not in the middle of another painted clip (a late yawn): try again a moment later */
  napWhenFree(c, clip) { if (c.clip) this.napQueue.push([this.t + 0.5, () => this.napWhenFree(c, clip)]); else napOrDoze(c, clip); }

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
      this.bear.sleep = 1;
      this.dreamLines = [[this.t + 6, NARRATION.mid, 'prompt'], [this.t + 20, NARRATION.last, 'soft']];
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
    // after a stroking task is complete the screen stays quiet until the next task — no sparkles that feel like "keep going"
    const cur = this.curTask();
    if (cur && cur.move && (cur.spent || cur.done)) return;
    if (task && !task.spent && taskDown(task, p)) { this.activeTask = task; this.lastAct = this.t; task._acted = true; return; }
    // little surprises
    if (dist(p.x, p.y, this.branchPos.x, this.branchPos.y) < 120 && this.branchShake < 0.2) { this.shakeBranch(); return; }
    if (this.owl.hit(p.x, p.y) && this.phaseF < 2.9) { const O = this.owl; if (!O.clip && (clipStart(O, 'owl-fluff') || O.blink())) this.particles.sparkles(O.x, O.y - 40, 4, [255, 245, 225], 20); return; }
    if (dist(p.x, p.y, this.fox.x, this.fox.y - 30) < 50 && this.fox.wig < 0.2) { this.fox.wig = 1; this.audio.play('flake', 0, 0.6, 'surprise'); this.particles.sparkles(this.fox.x, this.fox.y - 40, 6, [255, 236, 210], 25); return; }
    if (this.hare.on && dist(p.x, p.y, this.hare.x, this.hare.y - 30) < 60) { this.hare.stop = 3; this.audio.play('flake', 1, 0.6, 'surprise'); this.particles.sparkles(this.hare.x, this.hare.y - 40, 6, [255, 240, 230], 25); return; }
    if (this.bear.hit(p.x, p.y) && this.t - (this._bearAt || -9) > 2.5) { this._bearAt = this.t; this.bear.wig = 1; this.audio.play('huddle', 2, 0.6, 'surprise'); this.particles.sparkles(this.bear.x, this.bear.y - 120, 6, [255, 244, 230], 30); return; }
    if (this.chickDrag.done && dist(p.x, p.y, this.chickDrag.x, this.chickDrag.y - 20) < 45) { this.chick.wig = 1; this.particles.sparkles(this.chickDrag.x, this.chickDrag.y - 40, 5, [255, 236, 210], 25); return; }
    if (p.y < HORIZON - 40 && this.phaseF > 1.8 && this.stars.every(s => s.on) && this.t - (this._shootAt || -9) > 4) { this._shootAt = this.t; this.shoot(); this.audio.play('flake', 2, 0.6, 'surprise'); return; }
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
    const ground = p.y > HORIZON;
    if (ground) for (let i = 0; i < 6; i++) this.particles.add({ x: p.x + rand(-12, 12), y: p.y, vx: rand(-30, 30), vy: rand(-60, -20), max: rand(0.8, 1.4), size: rand(4, 8), rgb: [240, 245, 255], type: 'spark', drag: 0.95, grav: 90 });
    this.particles.sparkles(p.x, p.y, 4, [235, 242, 255], 25);
    if (sound && this.t - (this._whisperAt || -99) > 8) { this._whisperAt = this.t; this.audio.play('whisper', 0, 1, 'surprise'); }
  }
  shakeBranch() {
    this.branchShake = 1;
    this.audio.play('branch', 0, 0.9, 'surprise');
    const bp = this.branchPos;
    for (let i = 0; i < 26; i++) this.particles.add({ x: bp.x + rand(-130, 140), y: bp.y + rand(-10, 40), vx: rand(-10, 25), vy: rand(10, 60), max: rand(1.6, 2.8), size: rand(4, 9), rgb: [245, 248, 255], type: 'spark', drag: 0.99, grav: 60 });
  }
  /** the snowy branch hangs from the top-left corner of the SCREEN (any aspect ratio) */
  get branchPos() { return { x: -this.ox / this.s + 110, y: -this.oy / this.s + 70 }; }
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
    camPush(this, dt, { x: 1140, y: 665 }); yawnTick(this, dt); // the dream close-up: between the bear (cave) and mom penguin — both in the shot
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
    const wt = this.dreamTarget > 0 ? 0.15 : lerp(1.4, 0.45, this.calm) * (1 - 0.15 * this.phaseF);
    this.windAmp += (wt - this.windAmp) * (1 - Math.exp(-dt * 0.6));
    this.audio.setWind(clamp(this.windAmp / 1.8));
    this.dreamAmt += (this.dreamTarget - this.dreamAmt) * (1 - Math.exp(-dt * 0.25));
    if (this.touchGlow) this.touchGlow.a *= Math.exp(-dt * 2.5);
    this.haloA += ((this.state === 'active' && this.running ? 1 : 0) - this.haloA) * (1 - Math.exp(-dt * 1.2));
    if (this.cueT >= 0) { this.cueT += dt; if (this.cueT > this.cueLen) this.cueT = -1; }
    if (this.running && !this.openSaid && this.totalT > 2.2) { this.openSaid = true; this.narrate(NARRATION.open); camOpenGo(this); }
    if (this.dreamLines && this.dreamLines.length && this.t >= this.dreamLines[0][0]) { const [, n, m] = this.dreamLines.shift(); this.narrate(n, m); }
    // after the last line: straight into the locked good-night room (music keeps playing)
    if (this.dreamLines && !this.dreamLines.length && !this.lockAt) this.lockAt = Math.max(this.narrUntil, this.t + 1) + CONFIG.lockAfterLastLine;
    camCloseLand(this);
    if (this.lockAt > 0 && this.t >= this.lockAt) { this.lockAt = -1; if (window.NightLock) NightLock.fromWorld(this.audio, CONFIG.lockFadeSec); }

    this.breath = breathAt(this.t);
    const w = (this._w = this.view());
    const S = this.scene;
    // the bear's breathing rest: a puff of steam on every out-breath
    const task = this.curTask();
    const resting = task && task.breathe && (this.state === 'active' || this.state === 'pause');
    this.breathJoin = resting; this.breathLead = 2 * this.breath - 1; // everyone awake breathes with the little bear
    const out = this._prevBreath !== undefined && this.breath < this._prevBreath;
    if (resting && out && this.t - (this._steamAt || -9) > 0.35) {
      this._steamAt = this.t;
      const n = this.bear.sleep > 0.5 ? { x: this.bear.x - 70, y: this.bear.y - 50 } : this.bear.nose;
      this.particles.add({ x: n.x + rand(-4, 4), y: n.y, vx: rand(-22, -8), vy: rand(-16, -8), max: rand(2.2, 3.2), size: rand(10, 16), rgb: [250, 252, 255], type: 'spark', drag: 0.985, a: 0.35 });
      // mother and chick breathe out with him — a smaller puff from each beak
      for (const [c, dx, dy, k] of [[this.mom, 5, -112, 0.8], [this.chick, 0, -40, 0.6]]) {
        if (c.sleep > 0.5) continue;
        this.particles.add({ x: c.x + dx + rand(-3, 3), y: c.y + dy, vx: rand(-7, 7), vy: rand(-14, -7), max: rand(2, 2.8), size: rand(9, 13) * k, rgb: [250, 252, 255], type: 'spark', drag: 0.985, a: 0.3 });
      }
    }
    this._prevBreath = this.breath;

    S.updateFlakes(dt, w, this.dreamAmt > 0.5 ? 1 : this.calm, this.touchGlow);
    if (this.napQueue) { const due = []; this.napQueue = this.napQueue.filter(([at, fn]) => (this.t >= at ? (due.push(fn), false) : true)); due.forEach(fn => fn()); } // (a step may queue a retry)
    this.bear.update(dt); this.mom.update(dt); this.chick.update(dt); this.seal.update(dt); this.owl.update(dt);
    SPR.walkStep(this.seal, this.seal.state === 'walk', dt); // the painted galumph while it goes to the penguins
    this.chickDrag.update(dt); this.updateHug(dt);
    this.chick.x = this.chickDrag.x + this.hugDx; this.chick.y = this.chickDrag.y + 40;
    const chickAnim = SPR.walkStep(this.chick, this.chickDrag.travelling, dt);
    if (this.chickDrag.travelling) { // a little waddle: rock side to side with a tiny hop on every step
      // footprints pressed into the snow, one per little step, left–right
      const fx = this.chick.x, fy = this.chickDrag.y + 40, lp = this._printAt;
      if (!lp) this._printAt = { x: fx, y: fy };
      else if (dist(fx, fy, lp.x, lp.y) >= 24) {
        const dx = fx - lp.x, dy = fy - lp.y, L = Math.hypot(dx, dy) || 1, s = this._printSide = -this._printSide;
        this.prints.push({ x: fx - dy / L * 8 * s, y: fy + dx / L * 4 * s, ang: Math.atan2(dy, dx), a: 0 });
        this._printAt = { x: fx, y: fy };
      }
      const ph = this.t * 9, kk = chickAnim ? 0.25 : 1; // the painted waddle does most of it
      this.chick.lean = Math.sin(ph) * 0.12 * kk;
      this.chick.y -= Math.abs(Math.sin(ph)) * 4 * kk;
    } else if (this.hugT < 0) this.chick.lean = 0;
    this.prints.forEach(p => { p.a = Math.min(1, p.a + dt * 2.5); });
    this.scarf.drag.tx = 1012 + this.hugDx; this.scarf.drag.ty = 818;
    this.balls.forEach(b => b.drag.update(dt));
    this.snowman.sleep += (this.snowman.sleepTarget - this.snowman.sleep) * (1 - Math.exp(-dt * 0.6));
    this.huddle.forEach(p => p.update(dt));
    this.scarf.update(dt);
    this.lanterns.forEach(l => l.update(dt));
    this.stars.forEach(s => s.update(dt));
    const M = this.moonCloud;
    if (M.held && !M.gone) M.light = Math.min(1, M.light + dt / CONFIG.holdSec);
    // finger lifted: the ring keeps its progress (standing rule, 2.12.2026) — no draining
    if (M.gone) M.k = Math.min(1, M.k + dt / 7);
    else M.k = Math.max(M.k, M.light * 0.25); // the cloud starts sliding off the moon from the first moment (7.12.2026)
    // aurora: the finger's glow fades; the big wave runs out and sprinkles light dust over the snow
    if (S.touch) S.touch.a *= Math.exp(-dt * 1.6);
    if (S.wave && S.wave.k < 1) {
      S.wave.k = Math.min(1, S.wave.k + dt / 5);
      if (Math.random() < dt * 9) for (const dir of [1, -1]) {
        const wx = 800 + dir * S.wave.k * 1300;
        if (wx > -50 && wx < 1650) this.particles.sparkles(wx + rand(-60, 60), rand(200, 320), 2, [170, 255, 215], 50);
      }
    }
    // once the star picture begins, the aurora calms down around it (so the stars stay clear)
    const starsOn = this.phase === 2 && this.taskIdx >= 2 || this.phase > 2;
    this.aurQuiet = (this.aurQuiet || 0) + ((starsOn ? 1 : 0) - (this.aurQuiet || 0)) * (1 - Math.exp(-dt * 0.8));
    // the aurora stays as a soft night light in the dream
    this.auroraMul = this.dreamAmt > 0.01 ? lerp(1, 0.5, this.dreamAmt) : 1;
    this.bubbles.forEach(b => {
      b.update(dt, w);
      if (!b._chimed && b.show > 0.25) { b._chimed = true; if (this.running && this.t > this.quietUntil && this.dreamAmt < 0.5) this.audio.play('bubble'); }
    });
    this.branchShake *= Math.exp(-dt * 0.7);
    this.fox.wig *= Math.exp(-dt * 1.5);
    // a little hare hops across the snow now and then (sunset and dusk)
    const H = this.hare;
    if (H.off) H.on = false;
    else if (H.stop > 0) H.stop -= dt;
    else if (this.phaseF < 1.8 || (H.x > -150 && H.x < 1750)) { H.x += dt * 70; if (H.x > 1900) H.x = -1500; }
    if (!H.off) H.on = H.x > -100 && H.x < 1700;
    // smoke from the cabin chimney
    if (Math.random() < dt * 1.6) S.smoke.push({ x: 396, y: 452, k: 0, s: rand(0.8, 1.2) });
    S.smoke = S.smoke.filter(s => { s.k += dt / 7; s.x += dt * (6 + 10 * s.k); s.y -= dt * 16; return s.k < 1; });
    // shooting stars at night
    if (this.running && this.phaseF > 2.2 && this.dreamAmt < 0.9 && this.t > this.nextShoot) { this.nextShoot = this.t + rand(25, 45); this.shoot(); }
    this.shooting = this.shooting.filter(s => { s.k += dt / 1.4; return s.k < 1; });
    this.particles.update(dt, w);
  }

  /* ---------------- render ---------------- */
  render() {
    // hidden under the good-night room: stop drawing (battery)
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
    ctx.globalCompositeOperation = 'source-over';
    S.drawAurora(ctx, w, this.auroraMul * clamp((this.phaseF - 1.6) / 0.6), this.aurQuiet || 0);
    // the star picture is drawn over the aurora, so the aurora never hides it
    ctx.globalCompositeOperation = 'lighter';
    this.drawConstellation(ctx, w);
    this.stars.forEach(s => s.draw(ctx, w));
    ctx.globalCompositeOperation = 'source-over';
    S.drawSun(ctx, w);
    this.drawMoon(ctx, w);
    S.drawClouds(ctx, w);
    this.drawMoonCloud(ctx, w);

    S.drawSnowfield(ctx, w);
    // aurora light on the snow
    const al = S.auroraLevel() * this.auroraMul * clamp((this.phaseF - 1.6) / 0.6);
    if (al > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      for (let x = -100; x <= 1700; x += 200) {
        ctx.save(); ctx.translate(x, 640 + Math.sin(x * 0.01) * 30); ctx.scale(2.4, 0.5);
        drawGlow(ctx, 0, 0, 160, [110, 230, 170], 0.1 * al * S.aurAt(x) * (0.8 + 0.2 * Math.sin(this.t * 0.5 + x)));
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // cabin + chimney smoke
    SPR.draw(ctx, w, 'cabin', 420, 545 - 56, 120, 112);
    for (const s of S.smoke) {
      drawGlow(ctx, s.x, s.y, (16 + 34 * s.k) * s.s, w.tc([238, 238, 246]), 0.3 * Math.sin(Math.PI * s.k));
    }
    // the fox on the far snow
    ctx.save(); ctx.translate(this.fox.x, this.fox.y - Math.abs(Math.sin(this.fox.wig * 8)) * 10 * this.fox.wig);
    SPR.draw(ctx, w, 'fox', 0, -30, 56, 60); ctx.restore();
    // pines
    // the pines lean softly in the breeze (skewed from the foot of the trunk), a little more while the snow is still wild (7.12.2026)
    const wind = 0.45 + 0.55 * (1 - clamp(this.calm || 0));
    const pine = (x, foot, wd, ht) => {
      const sk = (Math.sin(this.t * 0.7 + x * 0.013) * 0.016 + Math.sin(this.t * 1.6 + x * 0.007) * 0.005) * wind;
      if (x === 70) this._pineSk = sk; // the owl sits in this tree: it sways with it
      ctx.save(); ctx.translate(x, foot); ctx.transform(1, 0, -sk, 1, 0, 0); ctx.translate(-x, -foot);
      SPR.draw(ctx, w, 'pine', x, foot - ht / 2, wd, ht); ctx.restore();
    };
    pine(70, 700, 280, 380); pine(1590, 690, 300, 400); pine(640, 560, 100, 140);
    { const dx = -(this._pineSk || 0) * (this.owl.y - 700); ctx.save(); ctx.translate(dx, 0); this.owl.draw(ctx, w, false); ctx.restore(); }
    SPR.draw(ctx, w, 'cave', 1430, 770 - 115, 360, 230);

    // pressed into the snow: the chick's footprints (the drawn way of light is drawn above, after the characters)
    this.drawPrints(ctx, w);

    // everything standing on the snow, back to front
    const items = [];
    this.huddle.forEach(p => items.push([p.y, () => p.draw(ctx, w)]));
    items.push([this.seal.y, () => this.seal.draw(ctx, w)]);
    this.lanterns.forEach(l => items.push([l.y, () => l.draw(ctx, w)]));
    const hk = this.hug.clip ? this.hug.clip.k : 0; // the painted hug: mom + chick in one clip, the two paintings fade under it
    items.push([this.mom.y, () => { if (hk < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - hk; this.mom.draw(ctx, w); ctx.restore(); } }]);
    items.push([this.bear.y, () => this.bear.draw(ctx, w, this.breath)]);
    items.push([this.chickDrag.moving ? 2000 : this.chick.y, () => {
      if (hk < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - hk; this.chick.draw(ctx, w); ctx.restore(); }
      if (hk > 0.01) drawClip(ctx, w, 'mom-hug', this.hug.clip.t, HUG_BOX.x, HUG_BOX.y - HUG_BOX.ht / 2, HUG_BOX.wd, HUG_BOX.ht, hk);
      if (this.scarf.drag.done) this.scarf.draw(ctx, w);
    }]);
    if (!this.scarf.drag.done) items.push([this.scarf.drag.moving ? 2001 : this.scarf.drag.y + 30, () => this.scarf.draw(ctx, w)]);
    items.push([845, () => this.drawSnowman(ctx, w)]);
    this.balls.forEach(b => { if (!b.drag.done) items.push([b.drag.moving ? 2002 : b.y + b.ht / 2, () => b.draw(ctx, w)]); });
    if (this.hare.on) items.push([this.hare.y, () => this.drawHare(ctx, w)]);
    items.sort((a, b) => a[0] - b[0]).forEach(it => it[1]());
    this.chickDrag.drawTrail(ctx, undefined, 40); // the way the child draws for the chick

    ctx.globalCompositeOperation = 'lighter';
    S.drawFlakes(ctx, w, 1 - 0.4 * this.dreamAmt);
    ctx.globalCompositeOperation = 'source-over';
    this.particles.drawSolid(ctx);
    // the snowy branch framing the top-left corner
    const bp = this.branchPos; ctx.save(); ctx.translate(bp.x, bp.y); ctx.rotate(Math.sin(this.branchShake * 14) * 0.05 * this.branchShake + Math.sin(this.t * 0.4) * 0.008);
    SPR.draw(ctx, w, 'branch', 0, 0, 330, 120); ctx.restore();

    // light pass
    ctx.globalCompositeOperation = 'lighter';
    S.drawSunbeams(ctx, w);
    if (this.hugGlow > 0.01) drawGlow(ctx, 966, 752, 120, [255, 196, 150], 0.17 * this.hugGlow); // a warm glow in the hug
    if (this.phaseF > 1.2) drawGlow(ctx, 432, 512, 26, [255, 200, 130], 0.5 * clamp(this.phaseF - 1.2)); // the cabin window
    this.lanterns.forEach(l => l.drawGlow(ctx, w));
    this.particles.drawGlow(ctx);
    if (this.touchGlow && this.touchGlow.a > 0.01) drawGlow(ctx, this.touchGlow.x, this.touchGlow.y, 60, [235, 245, 255], this.touchGlow.a * 0.45); // soft, small: no white smear on the snow
    this.drawMoonProgress(ctx, w);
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
    const S = this.scene, f = this.phaseF, mk = clamp((f - 1.4) / 1.2), M = this.moonCloud;
    return Lighting.collect(this, {
      sun: S.sun.a > 0.01 ? { x: S.sun.x, y: S.sun.y, a: S.sun.a } : null,
      thr: [0.97, 0.9], bloom: [0.15, 0.4], rays: 0.12, cool: 0.35, sunK: 0.3,
      moon: { ...this.moonPos, a: mk * (0.3 + 0.7 * Math.max(ease(M.k), M.light * 0.6)) },
      extra: add => {
        this.lanterns.forEach(l => add(l.px, l.py, 240, [255, 175, 100], 0.45 * l.lit));
        const al = S.auroraLevel() * this.auroraMul * clamp((f - 1.6) / 0.6);
        if (al > 0.01) add(800, 700, 1100, [120, 230, 200], 0.18 * al); // aurora light on the snow
        for (const [c, dy] of [[this.bear, -72], [this.mom, -70]]) if (c.clip && /yawn/.test(c.clip.name)) add(c.x, c.y + dy, 280, [210, 222, 255], 0.5 * c.clip.k); // moonlight on the yawner
      },
    });
  }


  drawSnowman(ctx, w) {
    const b = this.balls;
    if (!b[0].drag.done) return;
    snowShadow(ctx, w, 262, 836, 82, 10);
    b[0].draw(ctx, w);
    if (b[1].drag.done) b[1].draw(ctx, w);
    if (b[2].drag.done) {
      const s = this.snowman.sleep, hd = b[2];
      ctx.save(); ctx.translate(hd.x, hd.y);
      const eyes = this.snowman.eyes || (this.snowman.eyes = new Eyes(1.6));
      SPR.drawLivePair(ctx, w, 'snowman-head', 'snowman-head-sleep', 0, 0, hd.wd, hd.ht, s, 0, eyes.at(w)); // snow doesn't breathe — it only blinks
      ctx.restore();
    }
  }

  drawHare(ctx, w) {
    const H = this.hare, hop = H.stop > 0 ? 0 : Math.abs(Math.sin(H.x / 40)) * 26;
    snowShadow(ctx, w, H.x, H.y - 2, 24, 5, 0.12);
    ctx.save(); ctx.translate(H.x, H.y - hop); ctx.scale(-1, 1);
    SPR.draw(ctx, w, 'hare', 0, -32, 50, 66); ctx.restore();
  }

  drawMoon(ctx, w) {
    const mk = clamp((w.phaseF - 1.4) / 1.2);
    if (mk <= 0) return;
    const { x, y } = this.moonPos, M = this.moonCloud, open = ease(M.k);
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, x, y, 340, [170, 190, 255], (0.08 + 0.26 * open) * mk);
    drawGlow(ctx, x, y, 120, [210, 220, 255], (0.1 + 0.3 * open) * mk);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = mk; SPR.draw(ctx, null, 'moon', x, y, 118, 118); ctx.globalAlpha = 1;
  }
  drawMoonCloud(ctx, w) {
    const vis = clamp((w.phaseF - 1.3) / 0.6);
    const M = this.moonCloud;
    if (vis <= 0 || M.k >= 1) return;
    const x = 1185 + 520 * ease(M.k), y = 172 + Math.sin(this.t * 0.3) * 3;
    ctx.save(); ctx.globalAlpha = vis * (1 - clamp((M.k - 0.6) / 0.4));
    SPR.draw(ctx, w, 'cloud-1', x, y, 330, 170);
    ctx.restore();
    if (M.light > 0.01 && !M.gone) { // the moon shines through more and more while the child holds
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, x, y, 160, [210, 220, 255], 0.35 * M.light);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  drawMoonProgress(ctx, w) {
    const M = this.moonCloud;
    const cur = this.state === 'active' && this.curTask() && this.curTask().hold;
    if (M.gone || (!cur && !M.held && M.light < 0.01)) return;
    drawHoldRing(ctx, 1185, 172, M.light, M.held ? 1 : 0.6 + 0.15 * Math.sin(w.t * 2.4), w.t);
  }

  /** soft lines join the lit stars, and a little bear of light appears around them */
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
    if (all > 0.01 && SPR.img.bear) {
      ctx.save(); ctx.globalAlpha = 0.1 * all * (0.85 + 0.15 * Math.sin(this.t * 0.6));
      SPR.draw(ctx, null, 'bear', 455, 150, 340, 300);
      ctx.restore();
    }
  }

  drawHalos(ctx, w) {
    if (this.haloA < 0.01 || this.dreamTarget > 0) return;
    const task = this.curTask();
    if (!task) return;
    const a = this.haloA;
    for (const pt of task.focus()) drawFocusMark(ctx, pt, a, w.t); // clean mark: halo around the item, bold ring, one ripple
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
    if (tgt) { // drag: the hand carries from the item to its place
      const cyc = (w.t % 3.4) / 3.4, k = ease(clamp((cyc - 0.2) / 0.6));
      const x = lerp(pt.x, tgt.x, k), y = lerp(pt.y, tgt.y, k), fade = Math.sin(Math.PI * clamp(cyc / 0.95));
      drawGlow(ctx, x, y, 30, [255, 246, 225], vis * 0.5 * fade);
      drawHand(ctx, x + 6, y + 8, 1, vis * fade, cyc > 0.15 && cyc < 0.85 ? 1 : 0);
      return;
    }
    SPR.tapHint(ctx, pt, vis, w.t, drawHand);
  }

  /** narration moments + the breathing rest: a soft light around the little bear grows and shrinks with the breath */
  drawBreathCue(ctx, w) {
    const task = this.curTask();
    const rest = task && task.breathe && this.state === 'active' ? clamp((this.t - this.activeAt) / 2) : 0;
    const cue = this.cueT >= 0 ? clamp(this.cueT / 1.5) * clamp((this.cueLen - this.cueT) / 2) : 0;
    const env = Math.max(rest, cue * 0.6);
    if (env < 0.01) return;
    const b = this.breath;
    drawGlow(ctx, this.bear.x, this.bear.y - 70, 110 + 70 * b, [230, 240, 255], 0.22 * env * (0.5 + 0.5 * b));
  }
}

/* ---------------- boot ---------------- */
(function boot() {
  const canvas = document.getElementById('game');
  const audio = new AudioManager();
  const game = new SnowGame(canvas, audio);
  window.__game = game;
  if (typeof Lighting !== 'undefined') game.fx = Lighting.create(canvas);

  const startScreen = document.getElementById('start');
  const startBtn = document.getElementById('startBtn');
  const bar = document.getElementById('loadFill');
  let total = audio.fileCount + 32, done = 0;
  const L = window.Loader; // the story loading screen (js/loader.js): the little lights follow the progress
  const tick = () => { done++; const p = Math.min(1, done / total); bar.style.width = `${p * 100}%`; if (L) L.progress(p); };
  Promise.all([SPR.load('snow/img/', n => { total += n - 32; }, tick), audio.prefetch(tick), L ? L.minWait : null]).then(() => {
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
