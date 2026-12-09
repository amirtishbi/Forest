'use strict';
/* ============================================================
   לילה טוב ליער — shared helpers, particles & fireflies
   (loaded first; everything here is global on purpose so the
   game runs from plain <script> tags, even without a bundler)
   ============================================================ */

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const lerpAngle = (a, b, t) => a + angDiff(b, a) * t;

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function rgba(c, a = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}
function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/* ---------- soft glow sprites (cached per colour) ---------- */
const _glowCache = new Map();
function glowSprite(rgb) {
  const key = `${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0}`;
  let c = _glowCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${key},1)`);
  gr.addColorStop(0.18, `rgba(${key},0.6)`);
  gr.addColorStop(0.45, `rgba(${key},0.2)`);
  gr.addColorStop(1, `rgba(${key},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  _glowCache.set(key, c);
  return c;
}
function drawGlow(ctx, x, y, r, rgb, a) {
  if (a <= 0.003 || r <= 0) return;
  const pa = ctx.globalAlpha;
  ctx.globalAlpha = pa * Math.min(1, a);
  ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = pa;
}

/* ---------- generic particles ---------- */
class Particles {
  constructor() { this.list = []; }

  add(o) {
    const p = {
      x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1.5, size: 6,
      rgb: [255, 240, 200], type: 'spark', drag: 0.97, grav: 0,
      rot: Math.random() * TAU, vr: 0, a: 1, width: 2, speed: 60,
    };
    Object.assign(p, o);
    this.list.push(p);
    if (this.list.length > 700) this.list.shift();
    return p;
  }

  sparkles(x, y, n = 12, rgb = [255, 236, 180], spread = 60) {
    for (let i = 0; i < n; i++) {
      this.add({
        x: x + rand(-10, 10), y: y + rand(-10, 10),
        vx: rand(-1, 1) * spread, vy: rand(-1, 1) * spread - 20,
        max: rand(1.1, 2.4), size: rand(6, 14), rgb, type: 'spark', drag: 0.94,
      });
    }
  }

  petals(x, y, rgb) {
    for (let i = 0; i < 5; i++) {
      this.add({
        x: x + rand(-20, 20), y: y + rand(-10, 10), vx: rand(-25, 25), vy: rand(-30, -5),
        grav: 22, max: rand(2.5, 4), size: rand(6, 9), rgb, type: 'petal', vr: rand(-2, 2), drag: 0.985,
      });
    }
  }

  ring(x, y, rgb, size = 10, speed = 60, max = 2.2, width = 2, a = 1) {
    this.add({ x, y, rgb, size, speed, max, width, a, type: 'ring' });
  }

  leaf(x, y, rgb) {
    this.add({
      x, y, vx: rand(-15, 15), vy: rand(5, 20), grav: 6, max: rand(5, 8),
      size: rand(5, 8), rgb, type: 'leaf', vr: rand(-1.5, 1.5), drag: 0.99,
    });
  }

  mote(x, y, rgb = [255, 230, 170]) {
    this.add({
      x, y, vx: rand(-6, 6), vy: rand(-8, -2), max: rand(4, 7), size: rand(3, 6),
      rgb, type: 'mote', drag: 1,
    });
  }

  /** a soft column of light that floats up toward the sky */
  skyward(x, y, rgb = [210, 225, 255]) {
    for (let i = 0; i < 3; i++) this.ring(x, y - i * 8, rgb, 8 + i * 6, 34 + i * 10, 2.4 + i * 0.4, 1.6, 0.8);
    for (let i = 0; i < 10; i++) {
      this.add({
        x: x + rand(-14, 14), y: y - rand(0, 20), vx: rand(-6, 6), vy: rand(-140, -80),
        max: rand(2.2, 3.4), size: rand(7, 13), rgb, type: 'spark', drag: 0.995,
      });
    }
  }

  update(dt, w) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life += dt;
      if (p.life >= p.max) { L.splice(i, 1); continue; }
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vy *= d;
      p.vy += p.grav * dt;
      if (p.type === 'leaf' || p.type === 'petal') {
        p.vx += Math.sin(w.t * 1.3 + p.rot) * w.wind * 10 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  /** leaves & petals (normal blending) */
  drawSolid(ctx) {
    for (const p of this.list) {
      if (p.type !== 'leaf' && p.type !== 'petal') continue;
      const k = p.life / p.max;
      const a = Math.min(1, (1 - k) * 2.5) * Math.min(1, p.life * 3);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = rgba(p.rgb, a);
      ctx.beginPath();
      if (p.type === 'leaf') {
        ctx.moveTo(-p.size, 0);
        ctx.quadraticCurveTo(0, -p.size * 0.7, p.size, 0);
        ctx.quadraticCurveTo(0, p.size * 0.7, -p.size, 0);
      } else {
        ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, TAU);
      }
      ctx.fill();
      ctx.restore();
    }
  }

  /** sparks, rings, motes (additive) */
  drawGlow(ctx) {
    for (const p of this.list) {
      const k = p.life / p.max;
      if (p.type === 'spark' || p.type === 'mote') {
        const a = Math.sin(Math.PI * k) * p.a;
        drawGlow(ctx, p.x, p.y, p.size * 2.2, p.rgb, a * 0.9);
      } else if (p.type === 'ring') {
        const r = p.size + p.life * p.speed;
        ctx.strokeStyle = rgba(p.rgb, (1 - k) * 0.55 * p.a);
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.stroke();
      }
    }
  }
}

/* ---------- fireflies with soft trails ---------- */
class FireflySwarm {
  constructor() { this.list = []; }

  release(x, y, n = 22) {
    for (let i = 0; i < n; i++) {
      this.list.push({
        x: x + rand(-30, 30), y: y + rand(-30, 30),
        a: rand(0, TAU), sp: rand(16, 32), ph: rand(0, TAU),
        trail: [], tt: 0, born: -i * 0.3,
        hx: rand(150, 1450), hy: rand(380, 800),
      });
    }
  }

  update(dt, w) {
    for (const f of this.list) {
      f.born += dt;
      if (f.born < 0) continue;
      f.a += (Math.sin(w.t * 0.6 + f.ph) * 0.9 + Math.sin(w.t * 1.7 + f.ph * 2) * 0.5) * dt;
      const dx = f.hx - f.x, dy = f.hy - f.y;
      if (Math.hypot(dx, dy) > 140) f.a += angDiff(Math.atan2(dy, dx), f.a) * dt * 0.9;
      if (Math.random() < dt * 0.04) { f.hx = rand(150, 1450); f.hy = rand(380, 800); }
      const sp = f.sp * (w.dream ? 0.45 : 1);
      f.x += Math.cos(f.a) * sp * dt;
      f.y += Math.sin(f.a) * sp * dt;
      f.tt += dt;
      if (f.tt > 0.07) {
        f.tt = 0;
        f.trail.push(f.x, f.y);
        if (f.trail.length > 40) f.trail.splice(0, 2);
      }
    }
  }

  draw(ctx, w) {
    for (const f of this.list) {
      if (f.born < 0) continue;
      const blink = 0.55 + 0.45 * Math.sin(w.t * 2.1 + f.ph);
      const fade = Math.min(1, f.born / 1.5);
      const n = f.trail.length;
      for (let j = 0; j < n; j += 2) {
        const a = (j / n) * 0.22 * blink * fade;
        drawGlow(ctx, f.trail[j], f.trail[j + 1], 6, [200, 255, 140], a);
      }
      drawGlow(ctx, f.x, f.y, 26, [200, 255, 130], 0.75 * blink * fade);
      drawGlow(ctx, f.x, f.y, 6, [250, 255, 220], blink * fade);
    }
  }
}

/* ---------- press-and-hold ring (shared by every world) ----------
   A BIG ring, well outside the child's finger, so on a phone the child sees right away that the
   touch "caught" and that the light must fill all the way round: a dim full track (the whole way
   to go) + a thick bright arc that fills + a warm light growing inside + a glowing dot at the tip. */
const HOLD_RING_R = 150;
/* Stroking (ליטוף) lasts the same in every world: STROKE_SEC seconds of the finger actually moving.
   strokeDt() returns how much stroke time one move event adds (pauses and a still finger add nothing). */
const STROKE_SEC = 5;
/* Lifting the finger in the middle of a stroke (7.12.2026, Amir): from 75% of the stroke time on it already counts
   (returns true → the task finishes as if the child had gone on); below that the stroking hand shows again at once,
   so the child sees right away to keep going. */
const STROKE_ENOUGH = 0.75;
function strokeLift(task, frac) {
  if (frac >= STROKE_ENOUGH) return true;
  if (task) task._acted = false;
  return false;
}
function strokeDt(last, p, d) {
  if (!last || d < 0.5) return 0;
  return Math.min(0.08, Math.max(0, (p.time - last.time) / 1000));
}

function drawHoldRing(ctx, x, y, k, a = 1, t = 0) {
  if (a <= 0.01) return;
  const TWO_PI = Math.PI * 2;
  // stay whole on screen (virtual world 1600 × 900)
  const R = Math.max(105, Math.min(HOLD_RING_R, x - 16, 1600 - x - 16, y - 16, 900 - y - 16));
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.save();
  drawGlow(ctx, x, y, R * (0.7 + 0.5 * k), [255, 226, 160], (0.16 + 0.34 * k) * a);
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(255,240,205,${(0.26 + 0.12 * pulse) * a})`; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(x, y, R, 0, TWO_PI); ctx.stroke();
  if (k > 0.004) {
    ctx.strokeStyle = `rgba(255,236,190,${0.95 * a})`; ctx.lineWidth = 18;
    ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k); ctx.stroke();
    const ang = -Math.PI / 2 + TWO_PI * k;
    drawGlow(ctx, x + R * Math.cos(ang), y + R * Math.sin(ang), 38, [255, 246, 220], 0.85 * a * Math.min(1, k * 20));
  }
  ctx.restore();
}

/* ---------- the "touch me" mark (4.12.2026, sea + forest) ----------
   The old mark poured additive white light over the target, so on light sand a shell burned out
   into a white smudge. Now the item itself stays clean and visible: a soft warm halo that sits
   AROUND it (hollow in the middle), one steady bold ring (6 px, breathing) with a faint warm-brown
   shadow under it so it reads on sand and snow too, and one gentle ripple going out.
   pt = { x, y, r, a?, weak?, strong? } · a = the world's halo fade · t = world time */
const _haloC = new Map();
function haloSprite(rgb) {
  const key = rgb.join(',');
  let c = _haloC.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, rgba(rgb, 0)); gr.addColorStop(0.36, rgba(rgb, 0));
  gr.addColorStop(0.56, rgba(rgb, 0.85)); gr.addColorStop(0.72, rgba(rgb, 0.45)); gr.addColorStop(1, rgba(rgb, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _haloC.set(key, c);
  return c;
}
function drawFocusMark(ctx, pt, a, t) {
  const k = (pt.weak ? 0.45 : 1) * (pt.a === undefined ? 1 : pt.a) * a;
  if (k <= 0.01) return;
  const b = 0.5 + 0.5 * Math.sin(t * TAU / 4), st = pt.strong ? 1 : 0, R = pt.r * 1.2; // 9.12.2026: bigger ring — a child aims at what they see
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  // warm halo around the item, never over its face
  const hr = R * (1.75 + 0.12 * b);
  ctx.globalAlpha = k * (0.32 + 0.16 * b) * (0.8 + 0.35 * st);
  ctx.drawImage(haloSprite([255, 196, 120]), pt.x - hr, pt.y - hr, hr * 2, hr * 2);
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  const ring = (rad, lw, al) => {
    ctx.strokeStyle = rgba([120, 66, 34], (0.3 + 0.18 * st) * al); ctx.lineWidth = lw + 4; // soft warm-brown edge: reads on light sand/snow
    ctx.beginPath(); ctx.arc(pt.x, pt.y + 1, rad, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba([255, 240, 208], al); ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, rad, 0, TAU); ctx.stroke();
  };
  if (!pt.weak) ring(R * (0.8 + 0.05 * b), 6, k * (0.7 + 0.25 * b));
  const rp = ((t + pt.x * 0.003) / 3.2) % 1;
  const rk = Math.sin(Math.PI * rp) * (1 - rp * 0.4);
  ring(R * (0.86 + rp * 0.6), 4 + st, k * (0.55 + 0.2 * st) * rk);
  ctx.restore();
}
