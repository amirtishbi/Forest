'use strict';
/* ============================================================
   Scene — layered enchanted forest, drawn procedurally.
   Virtual world: 1600 × 900 (layers extend beyond for any
   aspect ratio). Each layer checks SPR first so a self-made
   PNG (e.g. assets/img/oak.png) can replace it.
   ============================================================ */

const PALETTES = [
  { // 0 — זהב של שקיעה
    skyTop: '#ee8577', skyMid: '#f8b27c', skyBot: '#ffe0a2', cloud: '#ffd9c0',
    hillFar: '#d48c86', hillNear: '#ad6d72', backTree: '#7b4f5e',
    trunk: '#6e4838', trunkDark: '#47302a', canopyDark: '#4d5832', canopyMid: '#6e7a3b', canopyLight: '#aaa352',
    ground: '#8c7c40', groundDark: '#5c5230', grass: '#a09848', water: '#e6ae8a', waterLight: '#fff0c8',
    tint: [255, 240, 224],
  },
  { // 1 — סגול של דמדומים
    skyTop: '#2a2356', skyMid: '#6a4a8f', skyBot: '#d88aa6', cloud: '#9a7ab8',
    hillFar: '#6a5a92', hillNear: '#4b4075', backTree: '#342b58',
    trunk: '#4a3550', trunkDark: '#2e2238', canopyDark: '#2b3350', canopyMid: '#3b4666', canopyLight: '#62628a',
    ground: '#403b5f', groundDark: '#292544', grass: '#4b4b72', water: '#8a78b8', waterLight: '#d8bce2',
    tint: [176, 156, 214],
  },
  { // 2 — כחול של לילה
    skyTop: '#060b26', skyMid: '#0f1d4a', skyBot: '#26417a', cloud: '#2a3b6c',
    hillFar: '#1d2b57', hillNear: '#152045', backTree: '#0f183a',
    trunk: '#2b2b4a', trunkDark: '#181a32', canopyDark: '#0f1a33', canopyMid: '#17264a', canopyLight: '#2d4476',
    ground: '#17213f', groundDark: '#0e152e', grass: '#1e2c52', water: '#2c4a86', waterLight: '#90b2ea',
    tint: [108, 128, 188],
  },
  { // 3 — חלום / מנורת לילה
    skyTop: '#03061a', skyMid: '#08123a', skyBot: '#172650', cloud: '#18244a',
    hillFar: '#121c40', hillNear: '#0d1534', backTree: '#0a1029',
    trunk: '#1e1f3a', trunkDark: '#111226', canopyDark: '#0a1226', canopyMid: '#101c3a', canopyLight: '#1f3059',
    ground: '#0f1631', groundDark: '#0a0f24', grass: '#132040', water: '#1f3466', waterLight: '#7090d0',
    tint: [84, 98, 152],
  },
].map(p => {
  const o = {};
  for (const k in p) o[k] = Array.isArray(p[k]) ? p[k] : hexRgb(p[k]);
  return o;
});

function getPalette(f) {
  f = clamp(f, 0, 3);
  const i = Math.min(2, Math.floor(f)), t = f - i;
  const A = PALETTES[i], B = PALETTES[i + 1], o = {};
  for (const k in A) o[k] = mixRgb(A[k], B[k], t);
  return o;
}

class Scene {
  constructor() {
    const r = seeded(20261126);
    this.backTrees = [];
    for (let i = 0; i < 36; i++) {
      const x = -650 + i * 86 + r() * 40;
      this.backTrees.push({ x, h: 70 + r() * 95, pine: r() < 0.6, ph: r() * TAU, w: 0.8 + r() * 0.5 });
    }
    this.canopy = [];
    for (let i = 0; i < 70; i++) {
      const u = Math.sqrt(r()), a = r() * TAU;
      const cx = 800 + Math.cos(a) * u * 320, cy = 300 + Math.sin(a) * u * 180;
      this.canopy.push({ cx, cy, rad: 48 + r() * 42, ph: r() * TAU });
    }
    this.canopy.sort((a, b) => a.cy - b.cy);
    this.bgStars = Array.from({ length: 170 }, () => ({
      x: -500 + r() * 2600, y: -300 + r() * 820, s: 0.6 + r() * 1.6, ph: r() * TAU,
    }));
    this.grass = Array.from({ length: 140 }, () => {
      const x = -500 + r() * 2600;
      return { x, y: this.groundY(x) + 8 + r() * 190, h: 8 + r() * 14, ph: r() * TAU };
    }).filter(g => !(g.x > 880 && g.y > this.streamY(g.x) - 6 && g.y < this.streamY(g.x) + 70));
    // v = drift speed in world px / second (slow, but you can see it move)
    // soft mist ribbons drifting slowly through the valley (a calm, ever-moving background layer)
    this.mist = [
      { x: 100, y: 668, w: 520, h: 46, v: 5.5, ph: 0 },
      { x: 900, y: 690, w: 640, h: 52, v: 4.2, ph: 2 },
      { x: 1500, y: 650, w: 460, h: 40, v: 6.5, ph: 4 },
      { x: 2100, y: 702, w: 560, h: 44, v: 3.6, ph: 1 },
    ];
    this.clouds = [
      { x: 200, y: 150, s: 1.2, v: 10, k: 0 }, { x: 760, y: 70, s: 0.9, v: 7, k: 1 },
      { x: 1250, y: 210, s: 1.0, v: 12, k: 0 }, { x: 1600, y: 110, s: 0.8, v: 8, k: 1 },
      { x: 2150, y: 260, s: 0.7, v: 6, k: 1 },
    ];
    this.sun = { x: 1330, y: 440 };
  }

  hillFarY(x) { return 548 - 34 * Math.sin(x / 270 + 1.1) - 20 * Math.sin(x / 105 + 2.3) - 26 * Math.exp(-(((x - 260) / 380) ** 2)); }
  hillNearY(x) { return 632 - 30 * Math.sin(x / 330 + 0.4) - 16 * Math.sin(x / 128 + 1.7); }
  groundY(x) { return 704 - 12 * Math.sin(x / 390 + 0.8) - 7 * Math.sin(x / 160); }
  streamY(x) { return 880 - (x - 900) * 0.115 + 4 * Math.sin(x / 90); }

  /* ---------- sky ---------- */
  drawSky(ctx, w) {
    const p = w.pal;
    const g = ctx.createLinearGradient(0, -250, 0, 680);
    g.addColorStop(0, rgba(p.skyTop)); g.addColorStop(0.55, rgba(p.skyMid)); g.addColorStop(1, rgba(p.skyBot));
    ctx.fillStyle = g;
    ctx.fillRect(-1500, -3000, 4600, 4100);
    SPR.draw(ctx, null, 'sky', 800, 300, 1600, 700);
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
    if (SPR.has('cloud-1')) { // painted clouds drifting to the right and bobbing gently
      const a = 0.85 * (1 - clamp((w.phaseF - 0.8) / 1.8)) + 0.12;
      ctx.save();
      ctx.globalAlpha = a;
      for (const c of this.clouds) {
        const x = ((c.x + w.t * c.v + 700) % 2900) - 700;
        const y = c.y + Math.sin(w.t * 0.15 + c.x) * 4;
        const wd = (c.k ? 340 : 300) * c.s;
        SPR.draw(ctx, w, c.k ? 'cloud-2' : 'cloud-1', x, y, wd, wd * 0.6);
      }
      ctx.restore();
      return;
    }
    const a = 0.55 * (1 - clamp((w.phaseF - 0.8) / 1.6)) + 0.08;
    ctx.fillStyle = rgba(w.pal.cloud, a);
    for (const c of this.clouds) {
      const x = ((c.x + w.t * c.v * 0.4 + 600) % 2600) - 600;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 120 * c.s, 22 * c.s, 0, 0, TAU);
      ctx.ellipse(x - 50 * c.s, c.y + 6, 70 * c.s, 16 * c.s, 0, 0, TAU);
      ctx.ellipse(x + 60 * c.s, c.y - 8, 80 * c.s, 18 * c.s, 0, 0, TAU);
      ctx.fill();
    }
  }

  drawSunMoon(ctx, w) {
    if (w.phaseF < 1.2) {
      const a = 1 - clamp(w.phaseF / 1.1);
      const sx = 1330, sy = 430 + 50 * w.sunSink + 280 * clamp(w.phaseF);
      this.sun.x = sx; this.sun.y = sy;
      const sb = SPR.sunBreath();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, sx, sy, sb * 440, [255, 196, 130], 0.5 * a);
      drawGlow(ctx, sx, sy, sb * 170, [255, 232, 172], 0.75 * a);
      ctx.globalCompositeOperation = 'source-over';
      if (!SPR.sun(ctx, sx, sy, 68, a, clamp(w.phaseF / 1.1))) { // painted sun; old drawn disc as fallback
        const g = ctx.createRadialGradient(sx, sy - 10, 5, sx, sy, 60);
        g.addColorStop(0, `rgba(255,250,222,${a})`); g.addColorStop(1, `rgba(255,198,120,${a})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, 58, 0, TAU); ctx.fill();
      }
    }
    const mk = clamp((w.phaseF - 1.25) / 1.55);
    if (mk > 0) {
      const mx = 1430, my = lerp(720, 140, ease(mk));
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, mx, my, 320, [170, 190, 255], 0.32 * mk);
      drawGlow(ctx, mx, my, 110, [210, 220, 255], 0.4 * mk);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = mk; const painted = SPR.draw(ctx, null, 'moon', mx, my, 110, 110); ctx.globalAlpha = 1;
      if (!painted) {
        ctx.fillStyle = `rgba(238,240,252,${mk})`;
        ctx.beginPath(); ctx.arc(mx, my, 48, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(170,178,210,${0.25 * mk})`;
        for (const [dx, dy, r] of [[-14, -10, 9], [12, 8, 7], [-4, 18, 5], [16, -16, 4]]) {
          ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, TAU); ctx.fill();
        }
      }
    }
  }

  /* ---------- landscape ---------- */
  _fillCurve(ctx, fn, color, bottom = 4000) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-900, bottom);
    for (let x = -900; x <= 2500; x += 30) ctx.lineTo(x, fn.call(this, x));
    ctx.lineTo(2500, bottom);
    ctx.closePath();
    ctx.fill();
  }

  drawHills(ctx, w) {
    if (SPR.has('landscape')) { this._fillCurve(ctx, this.hillNearY, rgba(w.pal.hillNear)); return; } // the painting covers the rest
    if (!SPR.draw(ctx, w, 'hills-far', 800, 640, 1600, 260)) this._fillCurve(ctx, this.hillFarY, rgba(w.pal.hillFar));
    if (!SPR.draw(ctx, w, 'hills-near', 800, 700, 1600, 240)) this._fillCurve(ctx, this.hillNearY, rgba(w.pal.hillNear));
  }

  drawBackTrees(ctx, w) {
    if (SPR.has('landscape')) return;
    if (SPR.draw(ctx, w, 'backtrees', 800, 620, 1600, 220)) return;
    ctx.fillStyle = rgba(w.pal.backTree);
    for (const t of this.backTrees) {
      const base = this.hillNearY(t.x) + 14;
      const sw = Math.sin(w.t * 0.5 + t.ph) * 1.5 * w.wind;
      ctx.beginPath();
      if (t.pine) {
        const wd = 34 * t.w;
        for (let k = 0; k < 3; k++) {
          const y0 = base - k * t.h * 0.28;
          ctx.moveTo(t.x - wd * (1 - k * 0.22), y0);
          ctx.lineTo(t.x + sw * (k + 1), y0 - t.h * 0.5);
          ctx.lineTo(t.x + wd * (1 - k * 0.22), y0);
        }
      } else {
        ctx.rect(t.x - 4, base - t.h * 0.45, 8, t.h * 0.45);
        ctx.moveTo(t.x + 38 * t.w, base - t.h * 0.6);
        ctx.arc(t.x + sw, base - t.h * 0.62, 38 * t.w, 0, TAU);
      }
      ctx.fill();
    }
  }

  drawGround(ctx, w) {
    const p = w.pal;
    const g = ctx.createLinearGradient(0, 690, 0, 1000);
    g.addColorStop(0, rgba(p.ground)); g.addColorStop(1, rgba(p.groundDark));
    this._fillCurve(ctx, this.groundY, g);
    ctx.strokeStyle = rgba(p.grass); ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const b of this.grass) {
      const sw = Math.sin(w.t * 1.1 + b.ph) * 2 * w.wind;
      ctx.moveTo(b.x - 3, b.y); ctx.lineTo(b.x - 5 + sw, b.y - b.h);
      ctx.moveTo(b.x + 3, b.y); ctx.lineTo(b.x + 5 + sw, b.y - b.h * 0.8);
    }
    ctx.stroke();
  }

  /* painted hills + forest + meadow (transparent sky), laid over the drawn layers */
  drawLandscape(ctx, w) {
    if (!SPR.draw(ctx, w, 'landscape', 800, 470 + 380, 2000, 759)) return;
    // mirrored copies on both sides, so very wide screens never see an edge
    for (const cx of [-200, 1800]) {
      ctx.save();
      ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0);
      SPR.draw(ctx, w, 'landscape', cx + (cx < 0 ? 1000 : -1000), 470 + 380, 2000, 759);
      ctx.restore();
    }
  }

  _streamPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(880, this.streamY(880));
    for (let x = 905; x <= 2500; x += 25) ctx.lineTo(x, this.streamY(x));
    for (let x = 2500; x >= 905; x -= 25) ctx.lineTo(x, this.streamY(x) + 85 + 10 * Math.sin(x / 140));
    ctx.quadraticCurveTo(850, this.streamY(880) + 60, 880, this.streamY(880));
    ctx.closePath();
  }

  /* painted water that slowly flows, soft banks and little pebbles */
  _drawPaintedStream(ctx, w) {
    const p = w.pal;
    const tex = SPR.tinted('water', w.tint);
    if (tex !== this._waterTex) { this._waterTex = tex; this._waterPat = ctx.createPattern(tex, 'repeat'); }
    const pat = this._waterPat;
    if (pat.setTransform) pat.setTransform(new DOMMatrix().translate((w.t * 9) % 512, (w.t * 2) % 512).scale(0.55));
    // soft bank shadow under the water edge
    ctx.save();
    ctx.translate(0, -5);
    this._streamPath(ctx);
    ctx.fillStyle = rgba(mixRgb(p.groundDark, [0, 0, 0], 0.15), 0.55);
    ctx.fill();
    ctx.restore();
    ctx.save();
    this._streamPath(ctx);
    ctx.clip();
    ctx.fillStyle = pat;
    ctx.fillRect(850, 760, 1700, 400);
    const g = ctx.createLinearGradient(0, 790, 0, 960);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,10,40,0.25)');
    ctx.fillStyle = g; ctx.fillRect(850, 760, 1700, 400);
    // a few drifting light glints
    ctx.strokeStyle = rgba(p.waterLight, 0.35); ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const x = 920 + ((i * 151 + w.t * 16) % 1500);
      const y = this.streamY(x) + 18 + (i % 3) * 16;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y - 2, x + 22, y);
    }
    ctx.stroke();
    ctx.restore();
    // pebbles along the near bank, same painted stone as the stepping stones
    if (!this._pebbles) {
      const r = seeded(77); this._pebbles = [];
      for (let x = 930; x < 2450; x += 60 + r() * 70) this._pebbles.push([x, r(), 14 + r() * 16]);
    }
    for (const [x, k, s] of this._pebbles) {
      if (Math.abs(x - 1400) < 40) continue; // keep the tappable stream stone clear
      SPR.draw(ctx, w, 'stone', x, this.streamY(x) - 1 + k * 3, s * 2, s);
    }
  }

  drawMist(ctx, w) {
    const a = 0.38 + 0.2 * clamp(w.phaseF / 2) - 0.3 * (w.dreamAmt || 0);
    if (a <= 0.01) return;
    const rgb = w.tc([248, 242, 236]);
    for (const m of this.mist) {
      const x = ((m.x + w.t * m.v + 600) % 2800) - 600;
      const y = m.y + Math.sin(w.t * 0.12 + m.ph) * 5;
      const breathe = 0.8 + 0.2 * Math.sin(w.t * 0.09 + m.ph * 1.7);
      ctx.save();
      ctx.translate(x, y); ctx.scale(m.w / m.h, 1);
      drawGlow(ctx, 0, 0, m.h, rgb, a * breathe);
      ctx.restore();
    }
  }

  drawStream(ctx, w) {
    if (SPR.has('water')) return this._drawPaintedStream(ctx, w);
    if (SPR.draw(ctx, w, 'stream', 1300, 880, 900, 200)) return;
    const p = w.pal;
    // a band of water with a far bank, so it also looks right on tall screens
    ctx.beginPath();
    ctx.moveTo(880, this.streamY(880));
    for (let x = 905; x <= 2500; x += 25) ctx.lineTo(x, this.streamY(x));
    for (let x = 2500; x >= 905; x -= 25) ctx.lineTo(x, this.streamY(x) + 85 + 10 * Math.sin(x / 140));
    ctx.quadraticCurveTo(850, this.streamY(880) + 60, 880, this.streamY(880));
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 790, 0, 960);
    g.addColorStop(0, rgba(p.waterLight, 0.9)); g.addColorStop(0.35, rgba(p.water)); g.addColorStop(1, rgba(mixRgb(p.water, [0, 0, 0], 0.35)));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rgba(mixRgb(p.groundDark, p.water, 0.3)); ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 880; x <= 2500; x += 25) (x === 880 ? ctx.moveTo : ctx.lineTo).call(ctx, x, this.streamY(x));
    ctx.stroke();
    ctx.strokeStyle = rgba(p.waterLight, 0.4); ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const x = 920 + ((i * 97 + w.t * 22) % 1500);
      const y = this.streamY(x) + 14 + (i % 3) * 14;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 12, y - 3, x + 26, y);
    }
    ctx.stroke();
  }

  /* ---------- the ancient oak ---------- */
  _branch(ctx, x0, y0, cx, cy, x1, y1, w0, w1) {
    const N = 14, L = [], R = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, it = 1 - t;
      const x = it * it * x0 + 2 * it * t * cx + t * t * x1;
      const y = it * it * y0 + 2 * it * t * cy + t * t * y1;
      const dx = 2 * it * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * it * (cy - y0) + 2 * t * (y1 - cy);
      const len = Math.hypot(dx, dy) || 1, wd = lerp(w0, w1, t) / 2;
      L.push([x - (dy / len) * wd, y + (dx / len) * wd]);
      R.push([x + (dy / len) * wd, y - (dx / len) * wd]);
    }
    ctx.beginPath();
    L.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  drawOak(ctx, w) {
    const p = w.pal;
    // a painted tree (trunk + canopy + burrow) placed so its hole meets the bunny's burrow
    if (SPR.has('oak-full')) {
      // the painted tree leans gently with the wind (calming the wind visibly stills it)
      const sk = Math.sin(w.t * 0.7) * 0.009 * w.wind + Math.sin(w.t * 1.9) * 0.003 * w.wind + (w.treePush || 0);
      ctx.save();
      ctx.translate(776, 900); ctx.transform(1, 0, sk, 1, 0, 0); ctx.translate(-776, -900);
      SPR.draw(ctx, w, 'oak-full', 776, 500, 800, 800);
      ctx.restore();
      return;
    }
    if (!SPR.draw(ctx, w, 'oak', 800, 560, 520, 620)) {
      const g = ctx.createLinearGradient(700, 0, 900, 0);
      g.addColorStop(0, rgba(p.trunkDark)); g.addColorStop(0.45, rgba(p.trunk)); g.addColorStop(1, rgba(p.trunkDark));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(630, 838);
      ctx.quadraticCurveTo(718, 822, 735, 760);
      ctx.bezierCurveTo(755, 640, 760, 520, 770, 410);
      ctx.lineTo(832, 410);
      ctx.bezierCurveTo(842, 520, 846, 640, 866, 760);
      ctx.quadraticCurveTo(884, 822, 975, 834);
      ctx.quadraticCurveTo(800, 856, 630, 838);
      ctx.fill();
      ctx.fillStyle = rgba(p.trunk);
      this._branch(ctx, 775, 612, 680, 592, 520, 612, 26, 9);   // low branch (bird perch)
      this._branch(ctx, 780, 450, 690, 360, 590, 320, 30, 10);
      this._branch(ctx, 822, 450, 910, 350, 1010, 296, 30, 10);
      this._branch(ctx, 800, 430, 790, 320, 812, 210, 30, 12);
      ctx.strokeStyle = rgba(p.trunkDark, 0.6); ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [x, k] of [[775, 1], [796, -1], [818, 1], [840, 1]]) {
        ctx.moveTo(x, 800);
        ctx.bezierCurveTo(x + 6 * k, 700, x - 6 * k, 580, x + 2 * k, 470);
      }
      ctx.stroke();
      // knot
      ctx.fillStyle = rgba(p.trunkDark);
      ctx.beginPath(); ctx.ellipse(792, 690, 9, 14, 0, 0, TAU); ctx.fill();
    }
    // burrow between the roots
    ctx.fillStyle = rgba(mixRgb(p.trunkDark, [0, 0, 0], 0.55));
    ctx.beginPath(); ctx.ellipse(888, 800, 37, 26, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(p.groundDark); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(888, 800, 39, 28, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }

  drawCanopy(ctx, w) {
    const p = w.pal;
    if (SPR.has('oak-full')) return;
    if (SPR.draw(ctx, w, 'canopy', 800, 300, 800, 480)) return;
    const sway = c => Math.sin(w.t * 0.7 + c.ph) * w.wind * (2 + (1 - (c.cy - 110) / 380) * 7);
    ctx.fillStyle = rgba(p.canopyDark);
    ctx.beginPath();
    for (const c of this.canopy) { const x = c.cx + sway(c); ctx.moveTo(x + c.rad * 1.05, c.cy + 12); ctx.arc(x, c.cy + 12, c.rad * 1.05, 0, TAU); }
    ctx.fill();
    ctx.fillStyle = rgba(p.canopyMid);
    ctx.beginPath();
    for (const c of this.canopy) { const x = c.cx + sway(c) * 1.1; ctx.moveTo(x + c.rad * 0.92, c.cy); ctx.arc(x, c.cy, c.rad * 0.92, 0, TAU); }
    ctx.fill();
    ctx.fillStyle = rgba(p.canopyLight, 0.75);
    ctx.beginPath();
    for (const c of this.canopy) {
      if (c.cy > 360) continue;
      const x = c.cx + sway(c) * 1.2 + c.rad * 0.28, y = c.cy - c.rad * 0.3, r = c.rad * 0.5;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
    // visible branch stubs in front of the leaves (nest & owl perches)
    ctx.fillStyle = rgba(p.trunk);
    this._branch(ctx, 1050, 286, 1000, 270, 925, 276, 12, 6);
  }

  drawForeground(ctx, w) {
    if (SPR.has('landscape')) return; // the painted meadow has its own soft edges
    if (SPR.draw(ctx, w, 'foreground', 800, 860, 1600, 120)) return;
    ctx.fillStyle = rgba(mixRgb(w.pal.groundDark, [0, 0, 0], 0.35));
    const fern = (bx, by, dir, n) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + dir * (0.25 + i * 0.28) + Math.sin(w.t * 0.8 + i) * 0.03 * w.wind;
        const L = 120 - i * 14;
        ctx.save(); ctx.translate(bx, by); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(L * 0.5, -14, L, 0); ctx.quadraticCurveTo(L * 0.5, 10, 0, 0);
        ctx.fill(); ctx.restore();
      }
    };
    fern(-30, 930, 1, 5); fern(-60, 940, -1, 3); fern(1630, 930, -1, 5); fern(1670, 940, 1, 3);
  }

  /* additive sunbeams for the sunset */
  drawSunbeams(ctx, w) {
    const a = 1 - clamp(w.phaseF / 0.9);
    if (a <= 0) return;
    const { x, y } = this.sun;
    const g = ctx.createRadialGradient(x, y, 40, x, y, 1900);
    g.addColorStop(0, `rgba(255,222,160,${0.13 * a})`);
    g.addColorStop(1, 'rgba(255,222,160,0)');
    ctx.fillStyle = g;
    for (let i = 0; i < 6; i++) {
      const base = 2.72 + i * 0.12 + Math.sin(w.t * 0.04 + i) * 0.02;
      const half = 0.022 + 0.012 * Math.sin(w.t * 0.3 + i * 2) + 0.012;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(base - half) * 2000, y + Math.sin(base - half) * 2000);
      ctx.lineTo(x + Math.cos(base + half) * 2000, y + Math.sin(base + half) * 2000);
      ctx.closePath();
      ctx.fill();
    }
  }
}
