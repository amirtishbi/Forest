'use strict';
/* ============================================================
   לילה טוב לים — Goodnight Sea · world 2 on the same engine
   (uses particles.js, audio.js, entities.js helpers: SPR,
   SkyStar, DreamBubble, drawGlow …)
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
  dreamMidLineAfter: 19,        // narration 23 (~2s after the ~16s dream-entry line 22; was 26 — too empty, 8.12.2026)
  dreamLastLineAfter: 33,       // narration 24 (~3s after line 23; was 52)
  nightlightMinutes: 20,
  lockAfterLastLine: 3,         // seconds after the last line before fading into the good-night room
  lockFadeSec: 8,               // crossfade from the world into the room
  breathIn: 4, breathOut: 6,    // the waves: in 4s (up the sand), out 6s (back to sea)
  restCycles: 1,                // "breathe with the sea" rest: one full wave after the line ends (the light starts with the line)
  holdSec: 3,                   // press-and-hold to light the lighthouse
};

/* 24 narration points (sea/audio/narration-N.mp3)
    1 פתיחה          2 לפני הגלים      3 אחרי הגלים       4 נשימה עם הים
    5 לפני כוכב הים   6 אחרי כוכב הים   7 לפני הסירות      8 עוד סירה אחת   9 אחרי הסירות
   10 מעבר לדמדומים  11 לפני הצדפים    12 אחרי הצדפים     13 לפני הפנסים
   14 לפני שמיכת האצות                 15 אחרי שמיכת האצות
   16 מעבר ללילה     17 לפני המגדלור   18 אחרי המגדלור    19 לפני הים הזוהר  20 אחרי הים הזוהר
   21 לפני הכוכבים   22 כניסה לחלום    23 באמצע החלום     24 סיום */
// open and close on the same shot (9.12.2026, NEW-SCREEN rule 33); ?cz= to try another zoom
const CLOSE_ZOOM = +(new URLSearchParams(location.search).get('cz') || 2.1);
const NARRATION = { open: 1, transition: [10, 16, 22], mid: 23, last: 24 };
const POOL = { x: 420, y: 858 };
const CAM_STRONG = new URLSearchParams(location.search).get('cam') === 'strong'; // preview only (9.12.2026)

const HORIZON = 460, SHORE = 738;
// seagull path: enters from the left, soars in long gentle swells, fades out before the right edge
const GULL_X0 = -80, GULL_X1 = 1380;
const gullY = x => 250 + 26 * Math.sin(x / 190) + 10 * Math.sin(x / 83 + 1);
const smooth01 = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
const gullAway = x => smooth01(((x - GULL_X0) / (GULL_X1 - GULL_X0) - 0.62) / 0.38);
const gullPathY = x => gullY(x) - 70 * gullAway(x);

const SEA_PAL = [
  { skyTop: '#ee8577', skyMid: '#f8b27c', skyBot: '#ffe0a2', tint: [255, 240, 224] },
  { skyTop: '#2a2356', skyMid: '#6a4a8f', skyBot: '#d88aa6', tint: [176, 156, 214] },
  { skyTop: '#060b26', skyMid: '#0f1d4a', skyBot: '#26417a', tint: [108, 128, 188] },
  { skyTop: '#03061a', skyMid: '#08123a', skyBot: '#172650', tint: [84, 98, 152] },
].map(p => { const o = {}; for (const k in p) o[k] = Array.isArray(p[k]) ? p[k] : hexRgb(p[k]); return o; });
function getPalette(f) {
  f = clamp(f, 0, 3);
  const i = Math.min(2, Math.floor(f)), t = f - i, A = SEA_PAL[i], B = SEA_PAL[i + 1], o = {};
  for (const k in A) o[k] = mixRgb(A[k], B[k], t);
  return o;
}
SPR.depth.beach = 1.5; SPR.depth.water = 1.5; SPR.depth.pier = 1.4; SPR.depth.lighthouse = 1.4;

/** the breathing sea: 0 (out) … 1 (in, highest up the sand) */
function waveAt(t) {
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

/* ============================================================
   Scene — sky, sun/moon, painted beach, living water
   ============================================================ */
class SeaScene {
  constructor() {
    const r = seeded(20261129);
    this.bgStars = Array.from({ length: 160 }, () => ({ x: -500 + r() * 2600, y: -300 + r() * 720, s: 0.6 + r() * 1.6, ph: r() * TAU }));
    this.clouds = [
      { x: 150, y: 170, s: 1.1, v: 9, k: 0 }, { x: 700, y: 80, s: 0.8, v: 6, k: 1 },
      { x: 1250, y: 230, s: 0.9, v: 11, k: 0 }, { x: 1750, y: 120, s: 0.7, v: 7, k: 1 },
    ];
    // little foam crests on a restless sea (they melt away as the child strokes the waves)
    this.crests = Array.from({ length: 16 }, (_, i) => {
      const y = lerp(HORIZON + 30, SHORE - 40, r());
      return { x: -100 + r() * 1800, y, s: 0.35 + 0.65 * (y - HORIZON) / (SHORE - HORIZON), ph: r() * TAU, gone: 0 };
    });
    // rows of real, rolling waves on the restless sea (they flatten where the child strokes)
    this.rows = [0.1, 0.22, 0.35, 0.48, 0.61, 0.74, 0.87].map((k, i) => ({
      y: lerp(HORIZON + 16, SHORE - 46, k), s: 0.3 + 0.75 * k, ph: r() * TAU, sp: (i % 2 ? -1 : 1) * (5 + 6 * k),
    }));
    this.FLAT_X0 = -500; this.FLAT_BIN = 40;
    this.flat = this.rows.map(() => new Float32Array(70)); // 0 = restless … 1 = stroked smooth
    this.sun = { x: 820, y: 360 };
    // outlines of the painted rocks in beach.webp (image px) — the water is never drawn over them
    const ROCKS = [
      [[0, 283], [40, 281], [80, 280], [110, 282], [130, 288], [145, 297], [155, 306], [165, 313], [200, 316], [215, 320], [225, 327],
       [240, 340], [255, 352], [270, 365], [285, 380], [295, 395], [305, 408], [318, 425], [330, 427], [345, 428], [360, 435],
       [368, 448], [368, 460], [360, 470], [340, 500], [0, 500]],
      [[1210, 500], [1210, 440], [1212, 420], [1220, 400], [1235, 385], [1255, 370], [1280, 358], [1300, 357], [1320, 362],
       [1335, 368], [1345, 350], [1350, 335], [1360, 318], [1375, 305], [1395, 296], [1420, 290], [1450, 287], [1480, 288],
       [1510, 292], [1536, 296], [1536, 500]],
    ];
    const k = 1700 / 1536, x0 = -50, y0 = 358, dw = 1700; // same placement as drawBeach (+ its mirrored copies)
    this.rockPolys = [];
    for (const map of [ix => x0 + ix * k, ix => x0 - ix * k, ix => x0 + 2 * dw - ix * k])
      for (const p of ROCKS) this.rockPolys.push(p.map(([ix, iy]) => [map(ix), y0 + iy * k]));
  }

  /** clip so that whatever is drawn next stays off the painted rocks */
  clipOutRocks(ctx) {
    ctx.beginPath();
    ctx.rect(-4000, -4000, 10000, 10000);
    for (const p of this.rockPolys) { ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); }
    ctx.clip('evenodd');
  }

  drawSky(ctx, w) {
    const p = w.pal;
    const g = ctx.createLinearGradient(0, -250, 0, HORIZON + 20);
    g.addColorStop(0, rgba(p.skyTop)); g.addColorStop(0.55, rgba(p.skyMid)); g.addColorStop(1, rgba(p.skyBot));
    ctx.fillStyle = g;
    ctx.fillRect(-1500, -3000, 4600, 3000 + HORIZON + 200);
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

  drawSunMoon(ctx, w) {
    if (w.phaseF < 1.2) { // the sun sinks into the sea
      const a = 1 - clamp(w.phaseF / 1.15);
      const sx = this.sun.x, sy = 360 + 60 * w.sunSink + 190 * clamp(w.phaseF);
      this.sun.y = sy; this.sun.a = a;
      const sb = SPR.sunBreath();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, sx, sy, sb * 460, [255, 196, 130], 0.5 * a);
      drawGlow(ctx, sx, sy, sb * 170, [255, 232, 172], 0.75 * a);
      ctx.globalCompositeOperation = 'source-over';
      if (!SPR.sun(ctx, sx, sy, 68, a, clamp(w.phaseF / 1.1))) { // painted sun; old drawn disc as fallback
        const g = ctx.createRadialGradient(sx, sy - 10, 5, sx, sy, 60);
        g.addColorStop(0, `rgba(255,250,222,${a})`); g.addColorStop(1, `rgba(255,198,120,${a})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, 58, 0, TAU); ctx.fill();
      }
    } else this.sun.a = 0;
    const mk = clamp((w.phaseF - 1.25) / 1.55);
    this.moon = null;
    if (mk > 0) {
      const mx = 1150, my = lerp(HORIZON + 60, 140, ease(mk));
      this.moon = { x: mx, y: my, a: mk };
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, mx, my, 320, [170, 190, 255], 0.3 * mk);
      drawGlow(ctx, mx, my, 110, [210, 220, 255], 0.38 * mk);
      ctx.globalCompositeOperation = 'source-over';
      SPR.draw(ctx, null, 'moon', mx, my, 110, 110);
    }
  }

  /** the painted beach, mirrored to the sides for wide screens and downward for tall ones */
  drawBeach(ctx, w) {
    const im = SPR.has('beach') ? (w.tint ? SPR.tinted('beach', w.tint) : SPR.img.beach) : null;
    if (!im) return;
    const k = 1700 / im.width, x0 = -50, y0 = 358, dw = 1700, dh = im.height * k;
    ctx.drawImage(im, x0, y0, dw, dh);
    for (const side of [-1, 1]) { // mirrored copies left and right
      ctx.save();
      ctx.translate(side < 0 ? x0 : x0 + dw * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(im, 0, y0, dw, dh);
      ctx.restore();
    }
    // below the picture (tall screens): the sand, mirrored downward
    const sy = Math.round(im.height * 0.8), sh = im.height - sy, bottom = y0 + dh;
    ctx.save();
    ctx.translate(0, bottom * 2);
    ctx.scale(1, -1);
    for (const xx of [x0 - dw, x0, x0 + dw]) ctx.drawImage(im, 0, sy, im.width, sh, xx, bottom - sh * k, dw, sh * k);
    ctx.restore();
  }

  _waterPattern(ctx, w) {
    if (!SPR.has('water')) return null;
    const src = SPR.tinted('water', w.tint);
    if (this._patSrc !== src) { this._patSrc = src; this._pat = ctx.createPattern(src, 'repeat'); }
    return this._pat;
  }

  /** slow moving painted ripples over the whole sea + sun / moon light on the water */
  drawWater(ctx, w, choppy) {
    const pat = this._waterPattern(ctx, w);
    if (pat) {
      ctx.save();
      ctx.beginPath(); ctx.rect(-1500, HORIZON + 4, 4600, SHORE - HORIZON - 10); ctx.clip();
      for (const [sp, a, sc] of [[9, 0.16, 0.55], [-6, 0.12, 0.8]]) {
        ctx.save();
        ctx.globalAlpha = a * (0.7 + 0.5 * choppy);
        ctx.translate((w.t * sp) % (1024 * sc), HORIZON + Math.sin(w.t * 0.3) * 3);
        ctx.scale(sc, sc * 0.45);
        ctx.fillStyle = pat;
        ctx.fillRect(-1500 / sc - 1024, -40, 4600 / sc + 2048, (SHORE - HORIZON) / (sc * 0.45) + 80);
        ctx.restore();
      }
      ctx.restore();
    }
    // a column of light on the water under the sun / the moon
    ctx.globalCompositeOperation = 'lighter';
    const col = (x, rgb, a) => {
      for (let i = 0; i < 14; i++) { // soft flat streaks that shimmer sideways
        const y = HORIZON + 8 + i * 19;
        const dx = Math.sin(w.t * 0.9 + i * 1.7) * (6 + i * 2);
        ctx.save(); ctx.translate(x + dx, y); ctx.scale(2.4 + i * 0.12, 0.32);
        drawGlow(ctx, 0, 0, 30 + i * 3, rgb, a * (1 - i / 16) * (0.75 + 0.25 * Math.sin(w.t * 1.7 + i)));
        ctx.restore();
      }
    };
    if (this.sun.a > 0.02) col(this.sun.x, [255, 214, 150], 0.32 * this.sun.a);
    if (this.moon) col(this.moon.x, [200, 214, 255], 0.22 * this.moon.a);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** the moon's path of light on the water (a painted layer, mountain-stream style): it is laid down from the
      far horizon toward the shore, then stays and shimmers — horizontal slices sway a little and twinkle */
  drawMoonPath(ctx, w, k) {
    if (!(k > 0.001) || !SPR.has('moonpath')) return;
    const im = SPR.img.moonpath, X = 1150, W = 500, Y0 = HORIZON + 6, H = SHORE - 2 - Y0;
    const front = Y0 + (H + 40) * k, N = 18, a0 = 0.95 * Math.max(0.6, this.moon ? this.moon.a : 1);
    ctx.save(); this.clipOutRocks(ctx); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      const y = Y0 + H * i / N, h = H / N + 0.6;
      if (y > front) break;
      const edge = clamp((front - y) / 40);                     // soft leading edge
      const dx = Math.sin(w.t * 0.8 + i * 1.3) * (1.5 + i * 0.5);
      ctx.globalAlpha = a0 * edge * (0.82 + 0.18 * Math.sin(w.t * 1.6 + i * 2.1));
      ctx.drawImage(im, 0, im.height * i / N, im.width, im.height / N, X - W / 2 + dx, y, W, h);
    }
    ctx.restore();
  }

  flatAt(i, x) {
    const f = this.flat[i], u = (x - this.FLAT_X0) / this.FLAT_BIN, j = Math.floor(u);
    if (j < 0 || j >= f.length - 1) return f[clamp(j, 0, f.length - 1)];
    return lerp(f[j], f[j + 1], u - j);
  }

  /** how much of the visible sea has been stroked smooth (0…1) */
  smoothShare() {
    let sum = 0, n = 0;
    for (const f of this.flat) for (let j = 0; j < f.length; j++) {
      const x = this.FLAT_X0 + j * this.FLAT_BIN;
      if (x < 40 || x > 1560) continue;
      sum += f[j]; n++;
    }
    return n ? sum / n : 1;
  }

  /** the finger smooths the waves around it */
  smoothAt(px, py, amt) {
    this.rows.forEach((row, i) => {
      const dy = Math.abs(row.y - py) / (95 + 85 * row.s);
      if (dy >= 1) return;
      const f = this.flat[i];
      for (let j = 0; j < f.length; j++) {
        const dx = Math.abs(this.FLAT_X0 + j * this.FLAT_BIN - px) / 150;
        if (dx >= 1) continue;
        f[j] = Math.min(1, f[j] + amt * (1 - dx) * (1 - dy));
      }
    });
  }

  /** rolling waves with white foam caps — clearly "naughty" at first, flat and glassy once stroked */
  drawWaveRows(ctx, w, choppy) {
    if (choppy < 0.02) return;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const STEP = 14, X0 = -300, X1 = 1900;
    this.rows.forEach((row, i) => {
      const A = 15 * row.s, len = 120 + 110 * row.s, off = w.t * row.sp + row.ph * 60;
      // waves come in sets: bigger here, smaller there, slowly shifting
      const amp = x => choppy * (1 - this.flatAt(i, x)) * A * (0.5 + 0.5 * Math.sin(x / 260 + row.ph * 3 + w.t * 0.15) ** 2 + 0.25 * Math.sin(x / 97 + row.ph));
      const ph = x => (x - off) / len * TAU + Math.sin(w.t * 0.8 + row.ph) * 0.6;
      // a swell: sharp peaks, long soft troughs
      const crestY = x => { const v = 0.5 + 0.5 * Math.sin(ph(x)); return row.y + Math.sin(w.t * 1.2 + row.ph + x * 0.004) * 2 - amp(x) * Math.pow(v, 2.2) * 1.6; };
      // the shaded face of each wave
      ctx.beginPath();
      ctx.moveTo(X0, row.y + 10 * row.s);
      for (let x = X0; x <= X1; x += STEP) ctx.lineTo(x, crestY(x));
      ctx.lineTo(X1, row.y + 10 * row.s); ctx.closePath();
      const g = ctx.createLinearGradient(0, row.y - A * 1.6, 0, row.y + 10 * row.s);
      g.addColorStop(0, rgba(w.tc([70, 150, 170]), 0.5 * choppy)); g.addColorStop(1, rgba(w.tc([70, 150, 170]), 0));
      ctx.fillStyle = g; ctx.fill();
      // white foam on the peaks only
      for (const [lw, a] of [[7 * row.s + 3, 0.18], [3 * row.s + 1.4, 0.65]]) {
        ctx.lineWidth = lw;
        let open = false;
        ctx.beginPath();
        for (let x = X0; x <= X1; x += STEP / 2) {
          const v = 0.5 + 0.5 * Math.sin(ph(x)), on = v > 0.62 && amp(x) > A * 0.12;
          if (on) { const y = crestY(x); if (!open) { ctx.moveTo(x, y); open = true; } else ctx.lineTo(x, y); }
          else open = false;
        }
        ctx.strokeStyle = w.col([255, 252, 244], a * choppy);
        ctx.stroke();
      }
    });
  }

  /** little foam crests — many while the sea is restless, fading as it calms */
  drawCrests(ctx, w, choppy, glow) {
    if (choppy < 0.02) return;
    ctx.lineCap = 'round';
    for (const c of this.crests) {
      const x = ((c.x + w.t * 8 * c.s + 400) % 2400) - 400 + (c.lean || 0);
      const life = 0.5 + 0.5 * Math.sin(w.t * 0.9 + c.ph);
      const a = choppy * life * (1 - c.gone) * 0.55;
      if (a < 0.02) continue;
      const L = 26 * c.s + 10, y = c.y + Math.sin(w.t * 1.3 + c.ph) * 3;
      ctx.strokeStyle = w.col([255, 252, 244], a);
      ctx.lineWidth = 3.2 * c.s + 1;
      ctx.beginPath(); ctx.moveTo(x - L, y + 3); ctx.quadraticCurveTo(x, y - 6 * c.s - 2, x + L, y + 3); ctx.stroke();
      if (glow) glow.push([x, y]);
    }
  }

  /** the breathing wave that comes up the sand (in) and slides back (out) */
  drawShoreWave(ctx, w, wave, choppy) {
    const edge = x => SHORE - 18 + 46 * wave + Math.sin(x / 90 + w.t * 0.6) * 5 + Math.sin(x / 37 - w.t * 0.9) * (2 + 7 * choppy);
    const pat = this._waterPattern(ctx, w);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-1500, SHORE - 70);
    for (let x = -1500; x <= 3100; x += 20) ctx.lineTo(x, edge(x));
    ctx.lineTo(3100, SHORE - 70); ctx.closePath();
    ctx.clip();
    const g = ctx.createLinearGradient(0, SHORE - 70, 0, SHORE + 40);
    const sea = w.tc([150, 205, 215]);
    g.addColorStop(0, rgba(sea, 0)); g.addColorStop(0.45, rgba(sea, 0.55)); g.addColorStop(1, rgba(w.tc([190, 228, 226]), 0.7));
    ctx.fillStyle = g; ctx.fillRect(-1500, SHORE - 70, 4600, 140);
    if (pat) {
      ctx.globalAlpha = 0.35;
      ctx.translate((w.t * 5) % 512, SHORE - 70);
      ctx.scale(0.5, 0.3);
      ctx.fillStyle = pat; ctx.fillRect(-4000, 0, 10000, 600);
    }
    ctx.restore();
    // the soft foam lip
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [lw, a] of [[12, 0.12], [6, 0.28], [2.5, 0.5]]) {
      ctx.strokeStyle = w.col([255, 253, 246], a * (0.75 + 0.25 * wave));
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let x = -1500; x <= 3100; x += 20) { const y = edge(x) - 2; if (x === -1500) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    }
    this.edgeY = edge;
  }
}

/* ============================================================
   Entities
   ============================================================ */
class Boat {
  constructor(name, x, y, h, tx, ty, th, i) {
    Object.assign(this, { name, x, y, h, hx: x, hy: y, h0: h, tx, ty, th, i });
    this.state = 'sea'; this.k = 0; this.ph = i * 2.1; this.glow = 0;
  }
  hit(px, py) { return this.state === 'sea' && dist(px, py, this.x, this.y - this.h * 0.45) < Math.max(70, this.h); }
  sail() { this.state = 'sail'; this.k = 0; }
  get docked() { return this.state === 'docked'; }
  force() { this.state = 'docked'; this.k = 1; this.x = this.tx; this.y = this.ty; this.h = this.th; }
  update(dt, w, rock) {
    if (this.state === 'sail') {
      this.k = Math.min(1, this.k + dt / 6.5);
      const e = ease(this.k);
      this.x = lerp(this.hx, this.tx, e); this.y = lerp(this.hy, this.ty, e) - Math.sin(Math.PI * e) * 10; this.h = lerp(this.h0, this.th, e);
      if (this.k >= 1) { this.state = 'docked'; if (this.onDock) this.onDock(); }
    }
    const amp = this.state === 'docked' ? 0.35 : 1;
    this.bob = Math.sin(w.t * 1.2 + this.ph) * 3 * rock * amp;
    this.tilt = Math.sin(w.t * 0.9 + this.ph) * 0.05 * rock * amp;
  }
  draw(ctx, w) {
    ctx.save();
    ctx.translate(this.x, this.y + this.bob);
    ctx.rotate(this.tilt);
    SPR.draw(ctx, w, this.name, 0, -this.h / 2, this.h * 1.2, this.h);
    ctx.restore();
    // a soft reflection under the boat
    ctx.fillStyle = w.col([255, 255, 255], 0.08);
    ctx.beginPath(); ctx.ellipse(this.x, this.y + this.bob + 4, this.h * 0.45, 5, 0, 0, TAU); ctx.fill();
  }
}

class Shell {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.closed = false; this.k = 0; this.sq = 0; }
  hit(px, py) { return !this.closed && dist(px, py, this.x, this.y - 22) < 62; }
  close() { this.closed = true; this.sq = 1; }
  force() { this.closed = true; this.k = 1; }
  update(dt) {
    this.k += ((this.closed ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 2.2));
    this.sq *= Math.exp(-dt * 3);
    // the shell the child should touch next lifts a little, breathing with its ring (focus() marks it)
    const inv = !this.closed && performance.now() - (this.nextAt || 0) < 250 ? 1 : 0;
    this.inv = (this.inv || 0) + (inv - (this.inv || 0)) * (1 - Math.exp(-dt * 3));
  }
  draw(ctx, w) {
    const s = 1 - 0.08 * this.sq * Math.sin(this.sq * 9);
    const lift = this.inv * (1.5 + 2.5 * (0.5 + 0.5 * Math.sin(w.t * TAU / 4)));
    ctx.save();
    ctx.translate(this.x, this.y);
    // a small, tight contact shadow right under the shell (shrinks a touch as it lifts)
    ctx.fillStyle = w.col([110, 76, 50], 0.2 - lift * 0.015);
    ctx.beginPath(); ctx.ellipse(0, 0, 27 - lift, 5, 0, 0, TAU); ctx.fill();
    ctx.translate(0, -lift);
    ctx.scale(1 / s, s);
    if (this.k < 0.99) { ctx.globalAlpha = 1 - this.k; SPR.draw(ctx, w, 'shell', 0, -24, 62, 50); }
    if (this.k > 0.01) { ctx.globalAlpha = this.k; SPR.draw(ctx, w, 'shell-closed', 0, -20, 58, 40); }
    ctx.restore();
  }
}

/* living characters of the sea (eyes in sprite pixels, see LIVE in entities.js) */
Object.assign(SPR.walk, { seastar: { n: 11, m: 0.25 } }); // rippling arms while it crawls (AI video, 7.12.2026)
// sea ALL IN (7.12.2026): the crab scuttles, the turtle paddles, the seagull flaps across the sunset
Object.assign(SPR.walk, { crab: { n: 9, m: 0.25 }, turtle: { n: 28, m: 0.25 }, 'seagull-fly': { n: 10, m: 0.5 } });
Object.assign(CLIPS, {
  'crab-nap': { base: 'crab', n: 41, m: 0.25, fps: 8, sleep: true },
  'turtle-nap': { base: 'turtle', n: 41, m: 0.25, fps: 8, sleep: true },
  'seagull-nap': { base: 'seagull', n: 41, m: 0.25, fps: 8, sleep: true },
  'turtle-yawn': { base: 'turtle', n: 41, m: 0.25, fps: 9 },   // the contagious yawn at the start of the dream (turtle first …
  'seagull-yawn': { base: 'seagull', n: 41, m: 0.4, fps: 9 }, // … then the seagull on the pier catches it)
});
Object.assign(SPR.walk, { dolphin: { n: 13, m: 0.3 } }); // flukes beating while it leaps (AI video)
/* two little dolphins leap once through the moon's path, right after the lighthouse paints it (a "wow" that follows the child's action) */
// 9.12.2026: Amir didn't see them at all — they were small, by the horizon, sea-coloured and quick. Now: in the front of the path,
// near the shore, twice the size, a slow high arc with a moonlit halo and droplets, the moment the path reaches the shore.
const DOLPHIN_LEAPS = [{ delay: 5.6, x0: 1010, x1: 1290, y: 712, h: 240, wd: 260, ht: 187, dur: 2.8 }, { delay: 6.3, x0: 1070, x1: 1300, y: 668, h: 190, wd: 200, ht: 144, dur: 2.5 }];
/** the jumping fish (painted facing right, tail on the left): the tail half flicks while the head stays still (7.12.2026) */
function fishTailDraw(ctx, w, name, cx, cy, wd, ht, ph, amp) {
  const N = 10, left = cx - wd / 2;
  for (let i = 0; i < N; i++) {
    const x0 = left + wd * i / N, u = 1 - (i + 0.5) / N, k = Math.max(0, (u - 0.45) / 0.55);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, cy - ht, wd / N + 0.6, ht * 2); ctx.clip();
    ctx.translate(0, Math.sin(ph - u * 2) * amp * k * k);
    SPR.draw(ctx, w, name, cx, cy, wd, ht); ctx.restore();
  }
}
/** start a falling-asleep clip, or doze off the old way when its frames aren't there */
function napOrDoze(c, name) { if (c.sleep > 0.97 || (c.clip && !c.clip.ended)) return; if (!clipStart(c, name)) c.sleepTarget = 1; }
Object.assign(LIVE, {
  crab: { eyes: [[219, 176, 32, 31, 1.25], [409, 173, 31, 31, 1.25]], belly: 0.6 },
  turtle: { eyes: [[149, 126, 30, 31, 1.3, [255, 243, 184]], [29, 114, 14, 22, 1.32, [255, 240, 168]]], belly: 0.6 }, // big near eye + the small far eye (both blink together)
  seastar: { eyes: [[244, 288, 28, 33, 1.25], [385, 290, 27, 31, 1.25]], belly: 0.55 },
  seagull: { eyes: [[190, 134, 33, 33, 1.25]], belly: 0.66 },
});

class Crab {
  constructor(x, y) { this.x = x; this.y = y; this.sleep = 0; this.sleepTarget = 0; this.walk = null; this.ph = 0; }
  get pos() { return { x: this.x, y: this.y - 40 }; }
  walkTo(x, y, done) { this.walk = { x0: this.x, y0: this.y, x, y, k: 0, done, dur: Math.max(1.6, dist(this.x, this.y, x, y) / 150) }; }
  force(x, y) { this.walk = null; this.x = x; this.y = y; this.sleepTarget = 1; this.sleep = 1; }
  update(dt, w) {
    if (this.walk) {
      const m = this.walk;
      m.k = Math.min(1, m.k + dt / (m.dur || 4));
      this.x = lerp(m.x0, m.x, ease(m.k)); this.y = lerp(m.y0, m.y, ease(m.k));
      this.ph += dt * 9;
      if (m.k >= 1) { this.walk = null; if (m.done) m.done(); }
    }
    this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.8));
    SPR.walkStep(this, !!this.walk, dt, 'crab');
    clipTick(this, dt);
  }
  draw(ctx, w) {
    const b = this.walk ? Math.abs(Math.sin(this.ph)) * (SPR.hasWalk('crab') ? 0.8 : 3) : Math.sin(w.t * TAU / 8) * 1.5 * (1 - this.sleep);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = w.col([120, 90, 60], 0.14);
    ctx.beginPath(); ctx.ellipse(0, 0, 40, 8, 0, 0, TAU); ctx.fill();
    const eyes = this.eyes || (this.eyes = new Eyes(0.4));
    const lid = eyes.at(w), v = this.walk || this.clip ? 0 : w.breath(0.5, this.sleep);
    drawWithClip(ctx, w, this, 0, -30 - b, 96, 60, () => SPR.drawLivePairWalk(ctx, w, this, 'crab', 'crab-sleep', 0, -30 - b, 96, 60, this.sleep, v, lid));
    ctx.restore();
  }
}

class Turtle {
  constructor() {
    this.x = 980; this.y = 640; this.dir = -1; this.sleep = 0; this.sleepTarget = 0; this.home = null; this.wig = 0;
  }
  get pos() { return { x: this.x, y: this.y - 30 }; }
  hit(px, py) { return dist(px, py, this.x, this.y - 20) < 70; }
  goHome(x, y) { this.home = { x, y }; }
  update(dt, w, rock) {
    if (this.home) {
      const k = 1 - Math.exp(-dt * 0.18);
      const dx = this.home.x - this.x;
      if (Math.abs(dx) > 4) this.dir = Math.sign(dx);
      this.x += dx * k; this.y += (this.home.y - this.y) * k;
    } else {
      this.x += this.dir * 11 * dt;
      if (this.x < 560) this.dir = 1;
      if (this.x > 1180) this.dir = -1;
      this.y = 640 + Math.sin(w.t * 0.12) * 18;
    }
    this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.5));
    SPR.walkStep(this, this.sleep < 0.5 && !this.clip, dt, 'turtle'); // paddles all the time while awake
    clipTick(this, dt);
    this.bob = Math.sin(w.t * 1.1) * 3 * (0.4 + rock);
    this.wig *= Math.exp(-dt * 2);
  }
  draw(ctx, w) {
    const y = this.y + this.bob;
    // soft rings in the water around the turtle
    ctx.strokeStyle = w.col([255, 255, 255], 0.12);
    ctx.lineWidth = 2;
    const r = (w.t * 10) % 30;
    ctx.beginPath(); ctx.ellipse(this.x, y + 2, 60 + r, 9 + r * 0.2, 0, 0, TAU); ctx.stroke();
    ctx.save();
    ctx.translate(this.x, y);
    ctx.rotate(Math.sin(this.wig * 10) * 0.05 * this.wig);
    ctx.scale(-this.dir, 1); // the painting looks left
    const eyes = this.eyes || (this.eyes = new Eyes(1.1));
    const lid = eyes.at(w), v = this.clip ? 0 : w.breath(1.7, this.sleep);
    drawWithClip(ctx, w, this, 0, -28, 150, 72, () => SPR.drawLivePairWalk(ctx, w, this, 'turtle', 'turtle-sleep', 0, -28, 150, 72, this.sleep, v, lid));
    ctx.restore();
    // a soft waterline across the body, so the turtle reads as swimming IN the sea (not hovering over it)
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const ph = w.t * 0.9 + i * 2.2, dx = Math.sin(ph) * 6;
      ctx.strokeStyle = w.col([255, 253, 246], 0.3 - i * 0.12);
      ctx.lineWidth = 3 - i;
      ctx.beginPath();
      ctx.ellipse(this.x + dx, y - 6 + i * 7, 62 - i * 6, 7, 0, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }
}

class Lighthouse {
  constructor() {
    this.x = 1475; this.base = 772; this.h = 330;
    this.lamp = { x: 1475, y: 772 - 330 * 0.84 };
    this.light = 0; this.on = false; this.beamA = 0; this.held = false;
  }
  hit(px, py) { return px > this.x - 110 && px < this.x + 110 && py > this.base - this.h - 30 && py < this.base + 10; }
  force() { this.light = 1; this.on = true; }
  update(dt, w) {
    if (this.held && !this.on) this.light = Math.min(1, this.light + dt / CONFIG.holdSec);
    this.beamA += ((this.on ? 1 : 0) - this.beamA) * (1 - Math.exp(-dt * 0.5));
  }
  draw(ctx, w) {
    SPR.draw(ctx, w, 'lighthouse', this.x, this.base - this.h / 2, this.h * 0.68, this.h);
  }
  drawGlow(ctx, w) {
    const L = this.light, d = w.dreamAmt;
    if (L < 0.01) return;
    const p = this.lamp, fl = 0.92 + 0.08 * Math.sin(w.t * 1.3);
    drawGlow(ctx, p.x, p.y, 40 + 110 * L, [255, 214, 140], (0.35 + 0.45 * L) * fl);
    drawGlow(ctx, p.x, p.y, 18 + 16 * L, [255, 246, 210], 0.9 * L);
    // a slow beam sweeping over the sea (stops and becomes a night light in the dream)
    const a = this.beamA * (1 - d);
    if (a > 0.01) {
      const ang = Math.PI + Math.sin(w.t * 0.18) * 0.55;
      const len = 1400;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, `rgba(255,232,170,${0.28 * a})`); g.addColorStop(1, 'rgba(255,232,170,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(len, -120); ctx.lineTo(len, 120); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (d > 0.01) drawGlow(ctx, p.x, p.y, 220, [255, 200, 130], 0.35 * d * fl);
  }
}

class SeaStar {
  constructor() {
    this.sleep = 0; this.sleepTarget = 0; this.wig = 0;
    // drag it at least half the way and it crawls the rest by itself (two misses → one touch is enough)
    this.drag = new Draggable(1090, 792, POOL.x, POOL.y - 6, { hitR: 70, snap: 160, path: true, travel: { speed: 105 }, zone: (x, y) => ({ x: clamp(x, 330, 1340), y: clamp(y, 780, 880) }), mark: { kind: 'groove', step: 14, rgb: [150, 104, 52] }, /* crawls on the sand only */ onArrive: f => this.onArrive && this.onArrive(f) });
    this.cph = 0;
  }
  get x() { return this.drag.x; } get y() { return this.drag.y; }
  get pos() { return { x: this.x, y: this.y - 50 }; }
  get crawling() { return this.drag.travelling; }
  hit(px, py) { return dist(px, py, this.x, this.y - 30) < 60; }
  update(dt) {
    if (this.crawling) this.cph += dt * 5; // slow, steady crawl with waving arms
    this.drag.update(dt); this.anim = SPR.walkStep(this, this.crawling, dt, 'seastar'); this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6)); this.wig *= Math.exp(-dt * 2); }
  draw(ctx, w) {
    const lift = this.drag.moving && !this.crawling ? 10 : 0, inPool = this.drag.done;
    ctx.save();
    ctx.translate(this.x, this.y - lift);
    if (!inPool) { ctx.fillStyle = w.col([120, 90, 60], 0.14); ctx.beginPath(); ctx.ellipse(0, lift + 2, 38, 8, 0, 0, TAU); ctx.fill(); }
    const ck = this.anim ? 0.3 : 1; // the painted arms do most of the crawl
    ctx.rotate(Math.sin(w.t * 0.5) * 0.04 + Math.sin(this.wig * 12) * 0.08 * this.wig + (this.crawling ? Math.sin(this.cph) * 0.16 * ck : 0));
    if (this.crawling) ctx.translate(0, -Math.abs(Math.sin(this.cph)) * 5 * ck);
    const eyes = this.eyes || (this.eyes = new Eyes(0));
    const still = this.drag.moving || this.crawling;
    SPR.drawLivePairWalk(ctx, w, this, 'seastar', 'seastar-sleep', 0, -32, 84, 76, this.sleep, still ? 0 : w.breath(2.9, this.sleep), eyes.at(w));
    ctx.restore();
  }
}

class Blanket {
  constructor() { this.drag = new Draggable(548, 872, POOL.x, POOL.y + 8, { hitR: 70, snap: 150, onArrive: f => this.onArrive && this.onArrive(f) }); }
  update(dt) { this.drag.update(dt); }
  draw(ctx, w) {
    const d = this.drag, on = d.done;
    ctx.save();
    ctx.translate(d.x, d.y);
    if (!on) { ctx.fillStyle = w.col([120, 90, 60], 0.12); ctx.beginPath(); ctx.ellipse(0, 6, 44, 8, 0, 0, TAU); ctx.fill(); }
    const r = Math.sin(w.t * 0.8) * 0.03, k = d.drape, e = ease(k);
    if (!on) this.r0 = r;
    ctx.rotate(on ? lerp(this.r0 || 0, 0, e) : r);
    // only over the lower arms: the face stays free. It unfolds onto the sea star, no jump to size (8.12.2026)
    if (on) SPR.drawDrape(ctx, w, 'seaweed', 0, lerp(-14, -6, e), lerp(100, 92, e), lerp(48, 40, e), k);
    else SPR.draw(ctx, w, 'seaweed', 0, -14, 100, 48);
    ctx.restore();
  }
}

class PierLamp {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.on = false; this.lit = 0; this.h = 92; this.px = x; this.py = y - this.h * 0.86; }
  hit(px, py) { return !this.on && dist(px, py, this.px, this.py + 18) < 62; }
  force() { this.on = true; this.lit = 1; }
  update(dt) { this.lit += ((this.on ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 1.2)); }
  draw(ctx, w) { SPR.draw(ctx, w, 'pier-lamp', this.x, this.y - this.h / 2, this.h * 0.32, this.h); }
  drawGlow(ctx, w) {
    if (this.lit < 0.01) return;
    const f = 0.9 + 0.1 * Math.sin(w.t * 1.7 + this.i * 2);
    drawGlow(ctx, this.px, this.py, 70 * this.lit, [255, 206, 130], 0.55 * this.lit * f);
    drawGlow(ctx, this.px, this.py, 14 * this.lit, [255, 246, 210], 0.95 * this.lit);
    ctx.save(); ctx.translate(this.px, 668 + (668 - this.py) * 0.08); ctx.scale(0.5, 1.6); // a warm streak on the water
    drawGlow(ctx, 0, 0, 30, [255, 200, 130], 0.22 * this.lit * f);
    ctx.restore();
  }
}

class Jelly {
  constructor(x, y, i) { this.x = x; this.y = y; this.i = i; this.k = 0; this.up = false; this.ph = i * 2.3; }
  update(dt) { this.k += ((this.up ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 0.35)); }
  draw(ctx, w) {
    if (this.k < 0.01) return;
    const pulse = Math.sin(w.t * 1.3 + this.ph);
    const x = this.x + Math.sin(w.t * 0.3 + this.ph) * 14, y = this.y + (1 - this.k) * 90 + pulse * 4;
    ctx.save();
    ctx.globalAlpha = 0.85 * this.k;
    ctx.translate(x, y);
    ctx.scale(1 - pulse * 0.04, 1 + pulse * 0.05);
    SPR.draw(ctx, null, 'jelly', 0, -36, 52, 78); // self-lit: it glows in the dark
    ctx.restore();
    this.gx = x; this.gy = y - 50;
  }
  drawGlow(ctx, w) {
    if (this.k < 0.01) return;
    drawGlow(ctx, this.gx, this.gy, 70, [150, 200, 255], 0.35 * this.k * (0.8 + 0.2 * Math.sin(w.t * 1.3 + this.ph)));
  }
}

class Seagull {
  constructor(x, y) { this.x = x; this.y = y; this.sleep = 0; this.sleepTarget = 0; this.blinkT = 0; }
  get pos() { return { x: this.x, y: this.y - 40 }; }
  hit(px, py) { return dist(px, py, this.x, this.y - 25) < 45; }
  blink() { if (this.blinkT > 0) return false; this.blinkT = 0.5; return true; }
  update(dt) { this.sleep += (this.sleepTarget - this.sleep) * (1 - Math.exp(-dt * 0.6)); this.blinkT = Math.max(0, this.blinkT - dt); clipTick(this, dt); }
  draw(ctx, w) {
    const s = this.sleep;
    const eyes = this.eyes || (this.eyes = new Eyes(0.8));
    const lid = Math.max(eyes.at(w), this.blinkT > 0 ? Math.sin(Math.PI * clamp(this.blinkT / 0.5)) * 1.2 : 0); // a tap = a slow blink
    ctx.save(); ctx.translate(this.x, this.y);
    drawWithClip(ctx, w, this, 0, -24, 56, 50, () => SPR.drawLivePair(ctx, w, 'seagull', 'seagull-sleep', 0, -24, 56, 50, s, this.clip ? 0 : w.breath(4.1, s), lid));
    ctx.restore();
  }
}

class Bottle {
  constructor() { this.x = 1110; this.y = 702; this.glow = 0; }
  hit(px, py) { return dist(px, py, this.cx || this.x, (this.cy || this.y) - 22) < 50; }
  update(dt, w) { this.glow *= Math.exp(-dt * 0.5); this.cx = this.x + Math.sin(w.t * 0.08) * 60; this.cy = this.y + Math.sin(w.t * 1.1 + 1) * 3; }
  draw(ctx, w) {
    ctx.save(); ctx.translate(this.cx, this.cy); ctx.rotate(0.5 + Math.sin(w.t * 0.9) * 0.12);
    SPR.draw(ctx, w, 'bottle', 0, -24, 40, 58);
    ctx.restore();
  }
  drawGlow(ctx) { if (this.glow > 0.01) { drawGlow(ctx, this.cx, this.cy - 18, 70, [255, 226, 160], 0.6 * this.glow); drawGlow(ctx, this.cx, this.cy - 18, 20, [255, 250, 220], 0.8 * this.glow); } }
}

/* ============================================================
   Game
   ============================================================ */
class SeaGame {
  constructor(canvas, audio) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio;
    this.scene = new SeaScene();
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
    this.haloA = 0; this.calm = 0; this.windAmp = 1; this.sheen = [];
    this.dreamTarget = 0; this.dreamAmt = 0; this.dreamT = 0;
    this.cueT = -1; this.cueLen = 16; this.totalT = 0;
    this.narrUntil = 0; this.openSaid = false; this.quietUntil = 0; this.dreamLines = null; this.lockAt = 0; this.camPlan = null;
    const A = this.audio, g = this;
    this.boats = [
      new Boat('boat-1', 720, 600, 58, 118, 676, 80, 0),
      new Boat('boat-3', 980, 572, 52, 250, 690, 76, 1),
      new Boat('boat-2', 1200, 612, 50, 385, 680, 68, 2),
    ];
    this.boats.forEach(b => { b.onDock = () => { A.play('boat'); this.particles.ring(b.x, b.y, [230, 245, 255], 10, 50, 2, 1.6); }; });
    this.shells = [[665, 826], [795, 862], [925, 830], [1050, 866], [1165, 832]].map(([x, y], i) => new Shell(x, y, i));
    this.seastar = new SeaStar();
    this.seastar.onArrive = f => { if (!f) { A.play('pool'); this.particles.ring(POOL.x, POOL.y - 10, [220, 245, 255], 10, 50, 2, 1.6); this.particles.sparkles(POOL.x, POOL.y - 20, 10); } };
    this.blanket = new Blanket();
    this.blanket.onArrive = f => { this.seastar.sleepTarget = 0.6; if (!f) { A.play('calm'); this.particles.sparkles(POOL.x, POOL.y - 10, 10, [200, 240, 170]); } };
    this.lamps = [[78, 566, 0], [182, 560, 1], [402, 566, 2]].map(([x, y, i]) => new PierLamp(x, y, i));
    this.gull = new Seagull(452, 548);
    this.jellies = [[520, 664, 0], [985, 616, 1], [1235, 680, 2]].map(([x, y, i]) => new Jelly(x, y, i));
    this.bottle = new Bottle();
    this.plank = 0; this.fishes = []; this.nextFish = 12; this.flyer = { on: false, x: 0, next: 5 };
    this.crab = new Crab(1290, 862);
    this.turtle = new Turtle();
    this.lighthouse = new Lighthouse();
    this.dolphins = DOLPHIN_LEAPS.map(d => ({ ...d, k: -1 })); this.moonPath = { start: -1, k: 0 }; // once the lighthouse is lit, the moon paints a path of light across the sea to the shore
    this.stars = [[150, 150], [380, 70], [610, 200], [880, 95], [1340, 215]].map(([x, y], i) => new SkyStar(x, y, i));
    const inDream = o => ({ get sleep() { return g.dreamAmt > 0.4 ? o.sleep : 0; }, get pos() { return o.pos; } });
    this.bubbles = [
      new DreamBubble(this.turtle, 'moon', 0, 10, -60),
      new DreamBubble(inDream(this.crab), 'cloud', 1, 0, -70),
      new DreamBubble(inDream(this.seastar), 'hill', 2, 0, -60),
      new DreamBubble(inDream(this.gull), 'feather', 3, 10, -55),
    ];
    camOpen(this, CLOSE_ZOOM, () => ({ x: this.turtle.x, y: this.turtle.y - 28 })); // the opening shot: only the main character
    this.particles = new Particles();
    this.tasks = [
      [this.taskSeastar(), this.taskWaves(), this.taskRest(), this.taskBoats()],
      [this.taskShells(), this.taskLamps(), this.taskBlanket()],
      [this.taskLighthouse(), this.taskGlowSea(), this.taskStars()],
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

  /* --- 1: stroke the waves calm --- */
  taskWaves() {
    const g = this;
    let swiping = false, last = null, acc = 0, sinceFx = 0;
    return {
      before: 2, after: 3,
      focus: () => [],
      hint(ctx, w, a) {
        if (swiping) return;
        const t = g.curTask();
        if (t && t._acted && g.t - (g.lastAct || 0) < CONFIG.handAgainAfter) return;
        const path = k => ({ x: lerp(480, 1120, k), y: 610 + Math.sin(k * Math.PI * 2) * 14 });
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
      },
      down(p) { if (p.y < HORIZON - 10 || p.y > SHORE + 40) return false; swiping = true; last = p; return true; },
      move(p) {
        if (!swiping) return;
        const d = dist(p.x, p.y, last.x, last.y);
        const speed = d / (Math.max(1, p.time - last.time) / 1000);
        const slow = speed < 1100 ? 1 : Math.max(0.7, 1100 / speed);
        acc += strokeDt(last, p, d); sinceFx += d;
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        // a smooth, glassy sheen is left on the water where the hand passed
        g._sheenD = (g._sheenD || 0) + d;
        if (g._sheenD > 40) { g._sheenD = 0; g.sheen.push({ x: p.x, y: p.y, a: 1 }); }
        // the waves under the finger flatten into smooth water
        g.scene.smoothAt(p.x, p.y, 0.018 * Math.min(d, 60) / 10 * slow);
        // the crests near the finger melt into smooth water
        for (const c of g.scene.crests) {
          const x = ((c.x + g.t * 8 * c.s + 400) % 2400) - 400;
          const dc = dist(x + (c.lean || 0), c.y, p.x, p.y);
          if (dc < 120) c.gone = Math.min(1, c.gone + 0.08);
          // and the water near the finger is carried along with the hand, then settles back
          if (dc < 200) c.lean = clamp((c.lean || 0) + (p.x - last.x) * 0.25 * slow * (1 - dc / 200), -40, 40);
        }
        if (sinceFx > 120) {
          sinceFx = 0;
          g.particles.ring(p.x, p.y + 6, [225, 245, 255], 8, 55, 1.8, 1.8, 0.8);
          g.particles.sparkles(p.x, p.y, 3, [225, 240, 255], 30);
        }
        // done when most of the sea is smooth — what the child sees is what counts
        // done after STROKE_SEC of stroking, once a good part of the sea is visibly smooth (the rest settles by itself)
        g.calm = acc >= STROKE_SEC && (g.scene.smoothShare() >= 0.35 || acc >= STROKE_SEC + 3) ? 1 : Math.min(0.99, acc / STROKE_SEC);
        g.audio.strokeTouch(slow); // the stroke plays the lullaby: it rises with the finger, rests with it
        last = p;
        if (g.calm >= 1 && !this._chimed) { this._chimed = true; g.audio.strokeEnd(); g.audio.play('calm'); }
      },
      up() {
        swiping = false;
        if (g.calm < 1 && strokeLift(this, acc / STROKE_SEC)) {
          acc = STROKE_SEC + 3; g.calm = 1; // the rest of the sea settles by itself
          if (!this._chimed) { this._chimed = true; g.audio.strokeEnd(); g.audio.play('calm'); }
        }
      },
      get done() { return g.calm >= 1; },
      force() { g.calm = 1; acc = STROKE_SEC; g.scene.crests.forEach(c => { c.gone = 1; }); g.scene.flat.forEach(f => f.fill(1)); },
    };
  }

  /* --- 2: rest — breathe with the sea for two waves --- */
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

  /* --- 3: bring the boats home --- */
  taskBoats() {
    const g = this;
    const q = this.seq(() => g.boats, b => b.state !== 'sea');
    let saidMid = false;
    return {
      before: 7, after: 9,
      focus: () => { const b = q.next(); return b ? [{ x: b.x, y: b.y - b.h * 0.45, r: 62, a: q.fade() }] : []; },
      down(p) {
        const b = q.next();
        if (!b || !b.hit(p.x, p.y)) return false;
        b.sail();
        const n = g.boats.filter(x => x.state !== 'sea').length;
        g.audio.play('seq-boats', n - 1);
        g.particles.sparkles(b.x, b.y - b.h * 0.4, 8, [255, 236, 190]);
        if (n === 2 && !saidMid) { saidMid = true; setTimeout(() => g.narrate(8, 'prompt'), 2500); }
        return true;
      },
      get done() { return g.boats.every(b => b.docked); },
      force() { g.boats.forEach(b => b.force()); },
    };
  }

  /* --- 4: close the shells, then the crab settles beside the last one --- */
  taskShells() {
    const g = this;
    const q = this.seq(() => g.shells, s => s.closed);
    let crabGo = false, crabHome = false;
    const home = { x: 1245, y: 852 };
    return {
      before: 11, after: 12,
      focus: () => { const s = q.next(); if (s) s.nextAt = performance.now(); return s ? [{ x: s.x, y: s.y - 22, r: 50, a: q.fade(), strong: true }] : []; },
      down(p) {
        const s = q.next();
        if (!s || !s.hit(p.x, p.y)) return false;
        s.close();
        const n = g.shells.filter(x => x.closed).length;
        g.audio.play('seq-shells', n - 1); // one sound per shell, growing into a little tune
        g.particles.sparkles(s.x, s.y - 20, 8, [255, 220, 230]);
        // the crab keeps the child company: it scuttles over to every shell that closes
        if (n < g.shells.length) g.crab.walkTo(s.x + 45, s.y + 26);
        else if (!crabGo) {
          crabGo = true;
          g.crab.walkTo(s.x + 45, s.y + 26, () => setTimeout(() => g.crab.walkTo(home.x, home.y, () => { crabHome = true; napOrDoze(g.crab, 'crab-nap'); g.audio.play('burrow'); }), 900));
        }
        return true;
      },
      get done() { return crabHome; },
      force() { g.shells.forEach(s => s.force()); crabGo = crabHome = true; g.crab.force(home.x, home.y); },
    };
  }

  /* --- 5: press and hold to light the lighthouse --- */
  taskLighthouse() {
    const g = this, L = () => g.lighthouse;
    return {
      before: 17, after: 18, hold: true,
      focus: () => (L().on ? [] : [{ x: L().x, y: L().base - L().h * 0.45, r: 80, strong: true }]),
      hint(ctx, w, a) {
        const t = g.curTask();
        if (L().held) return;
        if (t && t._acted && g.t - (g.lastAct || 0) < CONFIG.handAgainAfter) return;
        const idle = g.t - Math.max(g.lastAct || 0, g.activeAt || 0);
        const vis = a * clamp((idle - 1.2) / 1.2);
        if (vis < 0.01) return;
        // the hand presses and STAYS, while a ring of light fills around the lamp
        const cyc = (w.t % 5) / 5;
        const press = cyc > 0.15 && cyc < 0.85;
        const fill = L().light + (1 - L().light) * clamp((cyc - 0.15) / 0.65); // the demo continues from the child's own progress
        const px = L().x, py = L().base - L().h * 0.45;
        if (press) {
          drawHoldRing(ctx, L().lamp.x, L().lamp.y, fill, 0.85 * vis, w.t);
        }
        drawGlow(ctx, px, py, 34, [255, 246, 225], vis * 0.45);
        drawHand(ctx, px + 6, py + 10 + (press ? 0 : 14), 1.1, vis * Math.min(1, Math.sin(Math.PI * cyc) * 2.5), press ? 1 : 0);
      },
      down(p) {
        if (L().on || !L().hit(p.x, p.y)) return false;
        L().held = true;
        g.audio.play('beacon-fill');
        return true;
      },
      up() { L().held = false; if (!L().on) { g.audio.fadeCurrent(); const t = g.curTask(); if (t) t._acted = false; } }, // let go too soon → the hand shows "keep holding" again
      get done() { return L().on; },
      force() { L().force(); },
      onUpdate() {
        if (!L().on && L().light >= 1) {
          L().on = true; L().held = false;
          g.audio.play('beacon-on');
          g.particles.sparkles(L().lamp.x, L().lamp.y, 16, [255, 220, 150], 70);
        }
      },
    };
  }

  /* --- 6: stars, one at a time, each mirrored in the sea --- */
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

  /** drag helper shared by the sea star and the seaweed blanket */
  dragTask(item, target, before, after, sound) {
    const g = this;
    let cur = null;
    const T = {
      before, after,
      focus: () => {
        const d = item();
        if (d.done || d.travelling) return [];
        const pts = [];
        if (d !== cur) pts.push({ x: d.x, y: d.y - 30, r: 56, strong: d.tapMode });
        const t = target();
        // tap mode: the place still shows, but softly — and the hand shows a tap, not a drag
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
  /* the sea star: drag it at least halfway to the pool, then it crawls on by itself;
     after two misses one touch is enough (shared Draggable travel) */
  taskSeastar() { return this.dragTask(() => this.seastar.drag, () => ({ x: POOL.x, y: POOL.y - 20, r: 60 }), 5, 6, 'drag'); }
  taskBlanket() { return this.dragTask(() => this.blanket.drag, () => ({ x: POOL.x, y: POOL.y - 20, r: 58 }), 14, 15, 'drag'); }

  /* --- pier lamps, one at a time --- */
  taskLamps() {
    const g = this;
    const q = this.seq(() => g.lamps, l => l.on);
    return {
      before: 13,
      focus: () => { const l = q.next(); return l ? [{ x: l.px, y: l.py + 10, r: 48, a: q.fade(), strong: true }] : []; },
      down(p) {
        const l = q.next();
        if (!l || !l.hit(p.x, p.y)) return false;
        l.on = true;
        g.audio.play('seq-lamps', g.lamps.filter(x => x.on).length - 1);
        g.particles.sparkles(l.px, l.py, 10, [255, 200, 120]);
        return true;
      },
      get done() { return g.lamps.every(l => l.on); },
      force() { g.lamps.forEach(l => l.force()); },
    };
  }

  /* --- the glowing sea (the sea's fireflies): touch the dark water and it lights up --- */
  taskGlowSea() {
    const g = this;
    let held = false, last = null, fx = 0, moved = 0;
    const inSea = p => p.y > HORIZON + 10 && p.y < SHORE + 30;
    const glowAt = (p, n) => {
      for (let i = 0; i < n; i++) {
        g.particles.add({ x: p.x + rand(-25, 25), y: p.y + rand(-10, 10), vx: rand(-14, 14), vy: rand(-8, 4), max: rand(2.5, 4.5), size: rand(5, 10), rgb: [110, 255, 215], type: 'spark', drag: 0.985 });
      }
      g.particles.ring(p.x, p.y, [120, 255, 220], 6, 45, 2.4, 1.6, 0.8);
    };
    let ended = false;
    const bump = v => {
      g.plank = Math.min(1, g.plank + v);
      // the sea is full of light: the lullaby lets go, one glowing sound, and it's done
      if (g.plank >= 1 && !ended) { ended = true; g.audio.strokeEnd(); g.audio.play('plankton'); }
      if (g.plank > 0.55) g.jellies.forEach((j, i) => { if (!j.up) setTimeout(() => { j.up = true; }, i * 1600); });
    };
    return {
      before: 19, after: 20,
      focus: () => (g.plank < 0.05 ? [{ x: 820, y: 640, r: 80 }] : []),
      down(p) {
        if (!inSea(p)) return false;
        // the line says "touch the dark water" — so a plain tap counts: each touch lights a bright patch (5 touches fill the sea);
        // stroking still works too (8.12.2026, Amir: it waited for a long stroke, confusing)
        held = true; last = p; moved = 0; glowAt(p, 22); g.particles.ring(p.x, p.y, [140, 255, 225], 10, 90, 3, 2, 0.9);
        if (!ended) g.audio.strokeTouch(1);
        bump(0.2);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        return true;
      },
      move(p) {
        if (!held || !inSea(p)) return;
        const d = dist(p.x, p.y, last.x, last.y);
        fx += d; moved += d; bump(strokeDt(last, p, d) / STROKE_SEC);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        if (fx > 45) { fx = 0; glowAt(p, 3); }
        if (!ended) g.audio.strokeTouch(clamp(d / 40, 0.5, 1)); // the sea-stroke plays the lullaby too
        last = p;
      },
      up() { held = false; if (moved > 60 && g.plank < 1 && strokeLift(this, g.plank)) bump(1); }, // a tap just waits for the next tap
      get spent() { return g.plank >= 1; },
      get done() { return g.plank >= 1 && g.jellies.every(j => j.k > 0.5); },
      force() { g.plank = 1; g.jellies.forEach(j => { j.up = true; j.k = 1; }); },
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
      case 'pause':
        if (this.stateT >= (this.curTask().breathe ? 1 : CONFIG.pauseAfterAction) && this.t >= this.narrUntil) {
          this.taskIdx++;
          this.setState(this.taskIdx < this.tasks[this.phase].length ? 'prompt' : 'waitPhase');
        }
        break;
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
    this.turtle.goHome(770, 672);
    this.seastar.sleepTarget = 1;
    // one after another, painted (only 2 clips at once): the seagull on the pier, the crab if still awake, the turtle once it drifted home
    const D = CONFIG.dreamLastLineAfter + 0.4 + 5.1 + CONFIG.lockAfterLastLine; // ≈ until the world leaves
    // 12.12.2026 (Amir: "no yawn in the zoom" → one rule in every world, rule 36): the yawn comes INSIDE the close-up, once it is
    // ~30% in (turtle big in the middle, the seagull on the pier in the shot; the camera nearly holds while they yawn); the seagull catches it 2s later and
    // nods off 5s after its yawn, as the camera keeps closing in on the turtle alone
    yawnPlan(this, [[this.turtle, 'turtle-yawn', 0], [this.gull, 'seagull-yawn', 2]], 5, c => { if (c === this.gull) napOrDoze(c, 'seagull-nap'); });
    this.napQueue = [[this.t + 12, () => napOrDoze(this.crab, 'crab-nap')],
      [this.t + D - 6.5, () => this.napWhenFree(this.turtle, 'turtle-nap')]];
    this.audio.setPhase(3, dur);
    this.dreamLines = [[this.t + CONFIG.dreamMidLineAfter, NARRATION.mid, 'prompt'], [this.t + CONFIG.dreamLastLineAfter, NARRATION.last, 'soft']];
    // preview of the strong close-up: from here to the exit (last line + its delay + lockAfterLastLine)
    camClose(this, CLOSE_ZOOM, () => ({ x: this.turtle.x, y: this.turtle.y - 28 }), D); // the closing shot: same framing as the opening, now asleep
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
      this.turtle.x = 770; this.turtle.y = 672; this.turtle.sleep = 1;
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
    if (this.dreamTarget > 0) { this.ripple(p, true); return; }
    const task = this.state === 'active' ? this.curTask() : null;
    // after a stroking task is complete the screen stays quiet until the next task — no sparkles that feel like "keep going"
    const cur = this.curTask();
    if (cur && cur.move && (cur.spent || cur.done)) return;
    if (task && !task.spent && taskDown(task, p)) { this.activeTask = task; this.lastAct = this.t; task._acted = true; return; }
    if (this.bottle.hit(p.x, p.y) && this.bottle.glow < 0.3) {
      this.bottle.glow = 1; this.audio.play('sparkle', 0, 0.7, 'surprise');
      this.particles.sparkles(this.bottle.cx, this.bottle.cy - 20, 10, [255, 230, 170]); return;
    }
    if (this.gull.hit(p.x, p.y) && this.phaseF < 2.9) { if (this.gull.blink()) this.particles.sparkles(this.gull.x, this.gull.y - 30, 4, [255, 245, 225], 20); return; }
    if (this.seastar.hit(p.x, p.y) && this.seastar.drag.done) { this.seastar.wig = 1; this.particles.sparkles(this.seastar.x, this.seastar.y - 30, 5, [255, 210, 200], 25); return; }
    if (p.y > HORIZON + 30 && p.y < SHORE - 30 && this.t - (this._fishAt || -9) > 6 && Math.random() < 0.5) { this._fishAt = this.t; this.jumpFish(p.x, p.y); }
    if (this.turtle.hit(p.x, p.y) && this.t - (this._turtleAt || -9) > 2.5) { // a little hello from the turtle
      this._turtleAt = this.t; this.turtle.wig = 1; this.audio.play('turtle', 0, 0.8, 'surprise');
      this.particles.ring(this.turtle.x, this.turtle.y, [225, 245, 255], 10, 45, 2, 1.6); return;
    }
    this.ripple(p, false);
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
  ripple(p, sound) {
    const water = p.y > HORIZON && p.y < SHORE + 20;
    if (water) { this.particles.ring(p.x, p.y, [215, 235, 255], 6, 40, 2.2, 1.4, 0.7); this.particles.ring(p.x, p.y, [215, 235, 255], 2, 26, 2.6, 1, 0.5); }
    this.particles.sparkles(p.x, p.y, 4, water ? [215, 235, 255] : [255, 240, 210], 25);
    if (sound && this.t - (this._whisperAt || -99) > 8) { this._whisperAt = this.t; this.audio.play('whisper', 0, 1, 'surprise'); }
  }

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
    camPush(this, dt, { x: 630, y: 640 }); yawnTick(this, dt); // the dream close-up: between the turtle (home) and the seagull on the pier — both in the shot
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
  jumpFish(x, y, quiet) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.fishes.push({ x: x - dir * 65, y, dir, k: 0, quiet: !!quiet && Math.random() < 0.5 });
    this.particles.ring(x - dir * 65, y, [230, 245, 255], 6, 40, 1.8, 1.4);
  }
  get choppy() { return (1 - this.calm) * (this.dreamAmt > 0.5 ? 0 : 1); }
  /** how much of the wave rows is still up: local strokes do most of it, the rest settles as the task ends */
  get waveRest() { return (this.calmShow === undefined ? 1 : this.calmShow) * (this.dreamAmt > 0.5 ? 0 : 1); }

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
    for (const q of this.sheen) q.a -= dt / 2.2;
    this.sheen = this.sheen.filter(q => q.a > 0);
    for (const c of this.scene.crests) if (c.lean) c.lean *= Math.exp(-dt * 1.5);
    this.haloA += ((this.state === 'active' && this.running ? 1 : 0) - this.haloA) * (1 - Math.exp(-dt * 1.2));
    if (this.cueT >= 0) { this.cueT += dt; if (this.cueT > this.cueLen) this.cueT = -1; }
    if (this.running && !this.openSaid && this.totalT > 2.2) { this.openSaid = true; this.narrate(NARRATION.open); camOpenGo(this); }
    if (this.dreamLines && this.dreamLines.length && this.t >= this.dreamLines[0][0]) { const [, n, m] = this.dreamLines.shift(); this.narrate(n, m); }
    // after the last line: straight into the locked good-night room (music keeps playing)
    if (this.dreamLines && !this.dreamLines.length && !this.lockAt) this.lockAt = Math.max(this.narrUntil, this.t + 1) + CONFIG.lockAfterLastLine;
    camCloseLand(this);
    if (this.lockAt > 0 && this.t >= this.lockAt) { this.lockAt = -1; if (window.NightLock) NightLock.fromWorld(this.audio, CONFIG.lockFadeSec); }

    this.wave = waveAt(this.t);
    { // "breathe with the sea": the turtle, the crab, the sea star and the gull breathe with the waves
      const task = this.curTask();
      this.breathJoin = !!(task && task.breathe && (this.state === 'active' || this.state === 'pause'));
      this.breathLead = 2 * this.wave - 1;
    }
    // once the stroking is done the last waves lie down over ~2.5s
    const cTarget = this.calm >= 1 ? 0 : 1;
    this.calmShow = this.calmShow === undefined ? 1 : this.calmShow + (cTarget - this.calmShow) * (1 - Math.exp(-dt * 1.3));
    // the sound of the sea breathes with the waves
    const sf = this.audio.streamFile;
    if (sf && this.t - (this._bedAt || 0) > 0.2) {
      this._bedAt = this.t;
      const base = (window.WORLD && WORLD.streamGain) || 0.05;
      sf.gain.setTargetAtTime(base * (0.45 + 0.75 * this.wave) * (0.8 + 0.4 * this.choppy), this.audio.ctx.currentTime, 0.4);
    }
    const w = (this._w = this.view());
    const rock = 0.35 + 1.6 * this.choppy;
    this.boats.forEach(b => b.update(dt, w, rock));
    this.shells.forEach(s => s.update(dt));
    if (this.napQueue) { const due = []; this.napQueue = this.napQueue.filter(([at, fn]) => (this.t >= at ? (due.push(fn), false) : true)); due.forEach(fn => fn()); } // (a step may queue a retry)
    this.crab.update(dt, w);
    this.turtle.update(dt, w, rock);
    this.lighthouse.update(dt, w);
    const MP = this.moonPath;
    if (this.lighthouse.on && MP.start < 0) MP.start = this.t;
    if (MP.start >= 0) MP.k = ease(clamp((this.t - MP.start - 1.2) / 5)); // from the horizon down to the child, ~5s
    if (MP.start >= 0) for (const d of this.dolphins) { // once only: up out of the water, an arc, back in — a ring and a soft splash at both ends
      if (d.k < 0 && this.t >= MP.start + d.delay && d.k !== 2) { d.k = 0; this.particles.ring(d.x0, d.y, [220, 240, 255], 8, 46, 1.8, 1.4); this.audio.play('splash', 0, 0.4, 'surprise'); }
      if (d.k >= 0 && d.k < 1) { d.k = Math.min(1, d.k + dt / d.dur); d.t = (d.t || 0) + dt;
        if ((d.drop = (d.drop || 0) - dt) <= 0) { d.drop = 0.11; const dk = d.k, dx = lerp(d.x0, d.x1, dk), dy = d.y - Math.sin(Math.PI * dk) * d.h; this.particles.sparkles(dx - d.wd * 0.3, dy + d.ht * 0.1, 1, [215, 235, 255], 10); } if (d.k >= 1) { d.k = 2; this.particles.ring(d.x1, d.y, [220, 240, 255], 8, 46, 1.8, 1.4); this.audio.play('splash', 0, 0.35, 'surprise'); } }
    }
    this.stars.forEach(s => s.update(dt));
    this.bubbles.forEach(b => {
      b.update(dt, w);
      if (!b._chimed && b.show > 0.25) { b._chimed = true; if (this.running && this.t > this.quietUntil && this.dreamAmt < 0.5) this.audio.play('bubble'); }
    });
    this.seastar.update(dt); this.blanket.update(dt);
    this.lamps.forEach(l => l.update(dt));
    this.gull.update(dt); this.jellies.forEach(j => j.update(dt)); this.bottle.update(dt, w);
    if (this.dreamAmt > 0.5) this.plank += (0.55 - this.plank) * (1 - Math.exp(-dt * 0.2));
    // a fish jumps now and then; a seagull glides past at sunset
    if (this.running && this.dreamAmt < 0.3 && this.t > this.nextFish) { this.nextFish = this.t + rand(16, 30); this.jumpFish(rand(560, 1250), rand(HORIZON + 60, SHORE - 60), true); }
    this.fishes = this.fishes.filter(f => { f.k += dt / 1.5; if (f.k >= 1 && !f.landed) { f.landed = true; this.particles.ring(f.x + f.dir * 130, f.y, [230, 245, 255], 6, 40, 1.8, 1.4); if (!f.quiet) this.audio.play('splash', 0, 0.45, 'surprise'); } return f.k < 1.2; });
    // the seagull: one slow soaring pass at a time; no new pass once dusk deepens,
    // but a pass that has begun always finishes (it fades away at its end)
    const fl = this.flyer;
    if (!fl.on) { if (this.phaseF < 1.1 && this.t > fl.next) { fl.on = true; fl.x = GULL_X0; } }
    else {
      const slope = gullPathY(fl.x + 1) - gullPathY(fl.x); // + = gliding down, a bit faster; - = climbing, slower
      fl.x += dt * 34 * (1 + clamp(slope * 2.5, -0.3, 0.3)); fl.t = (fl.t || 0) + dt;
      if (fl.x >= GULL_X1) { fl.on = false; fl.next = this.t + rand(14, 26); }
    }
    this.particles.update(dt, w);
    if (this.phaseF < 0.9 && Math.random() < dt * 1.5) this.particles.mote(rand(200, 1400), rand(300, 700), [255, 228, 170]);
    if (this.dreamAmt < 0.5 && Math.random() < dt * 0.25 * (0.4 + this.choppy)) { // a sparkle on the water now and then
      this.particles.sparkles(rand(450, 1300), rand(HORIZON + 30, SHORE - 60), 1, [255, 246, 220], 10);
    }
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
    this.stars.forEach(s => s.draw(ctx, w));
    ctx.globalCompositeOperation = 'source-over';
    S.drawSunMoon(ctx, w);
    S.drawClouds(ctx, w);
    if (this.flyer.on) { // a seagull soaring slowly across the sunset, then fading into the distance
      const fx = this.flyer.x, away = gullAway(fx); // last stretch: climbs, shrinks, fades
      const fy = gullPathY(fx), tilt = Math.atan(gullPathY(fx + 1) - fy) * 0.9; // nose follows the path
      ctx.save(); ctx.globalAlpha = 1 - away; ctx.translate(fx, fy);
      ctx.rotate(tilt + Math.sin(this.t * 0.55) * 0.035); ctx.scale(1 - 0.35 * away, 1 - 0.35 * away);
      if (!SPR.drawWalk(ctx, w, 'seagull-fly', this.flyer.t || 0, 0, 0, 90, 46)) SPR.draw(ctx, w, 'seagull-fly', 0, 0, 90, 46); ctx.restore(); // painted wing beats (AI video)
    }

    S.drawBeach(ctx, w);
    ctx.save(); S.clipOutRocks(ctx); // the sea stays behind the painted rocks
    S.drawWater(ctx, w, this.choppy);
    S.drawMoonPath(ctx, w, this.moonPath.k);
    // stars mirrored in the sea
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.stars) {
      if (s.lit < 0.02) continue;
      const ry = HORIZON + (HORIZON - s.y) * 0.42 + 8, wob = Math.sin(this.t * 1.4 + s.i) * 5;
      drawGlow(ctx, s.x + wob, ry, 26 * s.lit, [200, 214, 255], 0.35 * s.lit);
      drawGlow(ctx, s.x - wob * 0.6, ry + 8, 14 * s.lit, [235, 240, 255], 0.3 * s.lit);
    }
    ctx.globalCompositeOperation = 'source-over';
    S.drawWaveRows(ctx, w, this.waveRest * (1 - clamp(this.phaseF - 0.5)));
    ctx.restore();

    SPR.draw(ctx, w, 'pier', 245, 640 - 102, 440, 205);
    this.lamps.forEach(l => l.draw(ctx, w));
    this.gull.draw(ctx, w);
    this.jellies.forEach(j => j.draw(ctx, w));
    this.bottle.draw(ctx, w);
    for (const f of this.fishes) {
      if (f.k > 1) continue;
      const k = f.k, fx = f.x + f.dir * 130 * k, fy = f.y - Math.sin(Math.PI * k) * 70;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(f.dir, 1); ctx.rotate(-Math.cos(Math.PI * k) * 0.8);
      fishTailDraw(ctx, w, 'fish', 0, -14, 44, 36, this.t * 18 + f.x, 2.6); ctx.restore(); // the tail flicks while it leaps
    }
    for (const d of this.dolphins) {
      if (!(d.k >= 0 && d.k < 1) || !SPR.has('dolphin')) continue;
      const k = d.k, x = lerp(d.x0, d.x1, k), y = d.y - Math.sin(Math.PI * k) * d.h;
      const ang = Math.atan2(-Math.cos(Math.PI * k) * Math.PI * d.h, d.x1 - d.x0); // the way it is moving: up, level, down
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, x, y, d.wd * 0.62, [190, 215, 255], 0.32 * Math.sin(Math.PI * k)); ctx.restore(); // moonlight on it
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, CONFIG.W, d.y + 2); ctx.clip(); // only the part above the water shows
      ctx.translate(x, y); ctx.rotate(ang + 0.62); // the painting already points ~35° up
      if (!SPR.drawWalk(ctx, w, 'dolphin', d.t || 0, 0, 0, d.wd, d.ht)) SPR.draw(ctx, w, 'dolphin', 0, 0, d.wd, d.ht);
      ctx.restore();
    }
    ctx.save(); S.clipOutRocks(ctx); // the wave washes around the rocks, never over them
    S.drawShoreWave(ctx, w, this.wave, this.choppy);
    ctx.restore();
    this.boats.forEach(b => b.draw(ctx, w)); // in front of the shore wave so they never look sunk
    this.turtle.draw(ctx, w); // in front of the boats and the wave — the turtle is never hidden
    this.lighthouse.draw(ctx, w);
    SPR.draw(ctx, w, 'tidepool', POOL.x, POOL.y - 22, 210, 84);
    this.shells.forEach(s => s.draw(ctx, w));
    if (this.blanket.drag.done) { this.seastar.draw(ctx, w); this.blanket.draw(ctx, w); }
    else if (this.blanket.drag.moving) { this.seastar.draw(ctx, w); this.blanket.draw(ctx, w); }
    else { this.blanket.draw(ctx, w); this.seastar.draw(ctx, w); }
    this.seastar.drag.drawTrail(ctx, undefined, 20); // the way the child draws for the sea star
    this.crab.draw(ctx, w);
    this.particles.drawSolid(ctx);

    // light pass
    ctx.globalCompositeOperation = 'lighter';
    this.lighthouse.drawGlow(ctx, w);
    this.lamps.forEach(l => l.drawGlow(ctx, w));
    this.bottle.drawGlow(ctx);
    this.jellies.forEach(j => j.drawGlow(ctx, w));
    ctx.save(); S.clipOutRocks(ctx); // sea light stays off the rocks
    if (this.plank > 0.01 && S.edgeY) { // the sea glows: soft blue-green light in the waves and along the shore
      for (let x = -200; x <= 1800; x += 38) {
        const tw = 0.5 + 0.5 * Math.sin(this.t * 1.6 + x * 0.05);
        drawGlow(ctx, x, S.edgeY(x) - 6, 26 + 14 * tw, [100, 255, 210], this.plank * 0.32 * tw);
      }
      for (let i = 0; i < 26; i++) {
        const x = ((i * 137 + this.t * 6) % 1500) + 50, y = HORIZON + 40 + ((i * 53) % (SHORE - HORIZON - 70));
        const tw = 0.5 + 0.5 * Math.sin(this.t * 1.1 + i * 2.1);
        drawGlow(ctx, x, y + Math.sin(this.t + i) * 4, 12 + 10 * tw, [110, 255, 220], this.plank * 0.22 * tw);
      }
    }
    this.particles.drawGlow(ctx);
    for (const q of this.sheen) { // flattened, glassy streaks of calm water
      ctx.save(); ctx.translate(q.x, q.y + 10); ctx.scale(2.2, 0.26);
      drawGlow(ctx, 0, 0, 40, [235, 248, 255], q.a * q.a * 0.13);
      ctx.restore();
    }
    ctx.restore();
    if (this.touchGlow && this.touchGlow.a > 0.01) drawGlow(ctx, this.touchGlow.x, this.touchGlow.y, 60, [255, 240, 215], this.touchGlow.a * 0.45); // soft, small: no white smear on the sand
    this.drawLighthouseProgress(ctx, w);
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
    const S = this.scene, f = this.phaseF;
    return Lighting.collect(this, {
      sun: S.sun.a > 0.01 ? { x: S.sun.x, y: S.sun.y, a: S.sun.a } : null,
      moon: S.moon,
      extra: (add, t) => {
        const lh = this.lighthouse;
        add(lh.lamp.x, lh.lamp.y, 520, [255, 200, 120], 1.1 * lh.light * (0.92 + 0.08 * Math.sin(t * 1.3)));
        this.lamps.forEach(l => add(l.px, l.py + 30, 320, [255, 190, 110], 1.1 * l.lit));
        this.jellies.forEach(j => add(j.gx, j.gy, 200, [140, 190, 255], 0.5 * j.k));
        const b = this.bottle; add(b.cx, b.cy - 18, 220, [255, 220, 150], 0.7 * b.glow);
        if (this.plank > 0.02) add(800, 760, 900, [100, 255, 215], 0.35 * this.plank);
        for (const [c, dy] of [[this.turtle, -30], [this.gull, -25]]) if (c.clip && /yawn/.test(c.clip.name)) add(c.x, c.y + dy, 260, [210, 222, 255], 0.55 * c.clip.k); // moonlight on the yawner
        for (const d of this.dolphins) if (d.k >= 0 && d.k < 1) add(lerp(d.x0, d.x1, d.k), d.y - Math.sin(Math.PI * d.k) * d.h, 300, [200, 220, 255], 0.6 * Math.sin(Math.PI * d.k));
      },
    });
  }


  /** while the child holds the lighthouse: a ring of light fills around the lamp */
  drawLighthouseProgress(ctx, w) {
    const L = this.lighthouse;
    const cur = this.state === 'active' && this.curTask() && this.curTask().hold;
    if (L.on || (!cur && !L.held && L.light < 0.01)) return;
    // the empty ring waits there from the start, so it's clear there is something to fill (7.12.2026)
    drawHoldRing(ctx, L.lamp.x, L.lamp.y, L.light, L.held ? 1 : 0.6 + 0.15 * Math.sin(w.t * 2.4), w.t);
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

  /** narration moments + the rest task: a soft light rides the wave in and out */
  drawBreathCue(ctx, w) {
    const task = this.curTask();
    const rest = task && task.breathe && this.state === 'active' ? clamp((this.t - this.activeAt) / 2) : 0;
    const cue = this.cueT >= 0 ? clamp(this.cueT / 1.5) * clamp((this.cueLen - this.cueT) / 2) : 0;
    const env = Math.max(rest, cue * 0.7);
    if (env < 0.01 || !this.scene.edgeY) return;
    for (let x = 300; x <= 1300; x += 50) {
      const y = this.scene.edgeY(x) - 6;
      drawGlow(ctx, x, y, 46 + 30 * this.wave, [230, 240, 255], 0.16 * env * (0.6 + 0.4 * this.wave));
    }
  }
}

/* ---------------- boot ---------------- */
(function boot() {
  const canvas = document.getElementById('game');
  const audio = new AudioManager();
  const game = new SeaGame(canvas, audio);
  if (CAM_STRONG) window.game = game;
  window.__game = game;
  if (typeof Lighting !== 'undefined') game.fx = Lighting.create(canvas);

  const startScreen = document.getElementById('start');
  const startBtn = document.getElementById('startBtn');
  const bar = document.getElementById('loadFill');
  let total = audio.fileCount + 18, done = 0;
  const L = window.Loader; // the story loading screen (js/loader.js): the little lights follow the progress
  const tick = () => { done++; const p = Math.min(1, done / total); bar.style.width = `${p * 100}%`; if (L) L.progress(p); };
  Promise.all([SPR.load('sea/img/', n => { total += n - 18; }, tick), audio.prefetch(tick), L ? L.minWait : null]).then(() => {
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
