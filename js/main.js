'use strict';
Object.assign(SPR.walk, { bird: { n: 9, m: 0.25 } }); // painted wing beats while it flies (from an AI video, 7.12.2026)
Object.assign(SPR.walk, { bunny: { n: 28, m: 0.25 } }); // one painted hop per jump: starts and ends on the painted pose, played along the hop (AI video, 7.12.2026)
Object.assign(CLIPS, { // painted one-shot clips (AI video, 7.12.2026) — see CLIPS in entities.js
  'bird-nap': { base: 'bird', n: 41, m: 0.25, fps: 8, sleep: true },
  'hedgehog-nap': { base: 'hedgehog', n: 41, m: 0.25, fps: 8, sleep: true },
  'hedgehog-sleepyawn': { base: 'hedgehog', n: 41, m: 0.25, fps: 9, sleep: true }, // a big yawn in his sleep, inside the closing close-up (12.12.2026)
  'owl-fluff': { base: 'owl', n: 41, m: 0.25, fps: 12 },
  'sunflower-close': { base: 'sunflower', n: 37, m: 0.25, fps: 12 }, // played by the fold, not by time
});
/* ============================================================
   לילה טוב ליער — Goodnight Forest · game flow, input, render
   ============================================================ */

const CONFIG = {
  W: 1600, H: 900,
  pauseAfterAction: 4,          // breathing pause after each completed action (4–6s)
  handAgainAfter: 20,           // after the first success, the helper hand returns only if the child is idle this long
  stepGap: 2.5,                   // seconds before the NEXT item of a multi-item task starts to glow
  introDelay: 1.5,                // calm before the first focus of a phase
  transitionSec: [12, 12, 22],  // 1→2, 2→3, 3→dream (slow, meditative)
  minPhaseSec: [0, 0, 0],       // optional extra floor per phase (0 = move on right after the breathing pause)
  dreamFadeSec: 80,             // audio fade to silence (60–90s)
  dreamLastLineAfter: 16.5,       // last line ~3s after the dream-entry line ends (it starts 2.2s in); was 30 — a ~17s empty gap (9.12.2026, NEW-SCREEN rule 32)
  nightlightMinutes: 20,        // keep the screen awake this long in the dream state
  lockAfterLastLine: 3,         // seconds after the last line before fading into the good-night room
  lockFadeSec: 8,               // crossfade from the world into the room
  // the world opens and ends on the same shot (9.12.2026): a close-up of the hedgehog — awake in daylight at the start,
  // opening to the whole forest during the hello line; asleep at night at the end, the camera closing in through the dream
  closeZoom: +(new URLSearchParams(location.search).get('cz') || 2.6),
  closeFocus: { x: 560, y: 812 },
};

/* ------------------------------------------------------------
   17 narration points — assets/audio/narration-N.mp3 (or .m4a)
    1 פתיחה                 game opens, sunset
    2 לפני הפרחים            3 אחרי הפרחים
    4 לפני הציפור            5 לפני הפירות
    6 מעבר לדמדומים (big)
    7 לפני הקיפוד            8 לפני הארנב        9 אחרי הארנב
   10 לפני הפנסים
   11 מעבר ללילה (big)
   12 לפני הרוח             13 אחרי הרוח
   14 לפני השיח             15 לפני הכוכבים
   16 כניסה לחלום (big)     17 סיום, לפני שהמוזיקה נעלמת
   Tasks carry `before: N` (spoken before the first glow) and
   `after: N` (spoken once done). Missing file → soft chime,
   or silence for the "before" invitations.
   ------------------------------------------------------------ */
const NARRATION = { open: 1, transition: [6, 11, 16], last: 17 };

/** a soft, friendly pointing hand (index finger up), tip at (x, y) */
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
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  const rr = (x0, y0, w0, h0, r) => { ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w0, y0, x0 + w0, y0 + h0, r); ctx.arcTo(x0 + w0, y0 + h0, x0, y0 + h0, r); ctx.arcTo(x0, y0 + h0, x0, y0, r); ctx.arcTo(x0, y0, x0 + w0, y0, r); ctx.closePath(); };
  ctx.beginPath();
  rr(-7, 0, 14, 36, 7);              // index finger
  rr(-8, 24, 40, 34, 12);            // palm + folded fingers
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-10, 40, 7, 12, -0.5, 0, TAU); ctx.fill(); ctx.stroke(); // thumb
  ctx.beginPath();
  ctx.moveTo(6, 30); ctx.lineTo(6, 38); ctx.moveTo(16, 30); ctx.lineTo(16, 38); ctx.moveTo(25, 31); ctx.lineTo(25, 38);
  ctx.stroke();
  ctx.restore();
}

class Game {
  constructor(canvas, audio) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.scene = new Scene();
    this.t = 0;
    this.running = false;
    this.pid = null;
    this.activeTask = null;
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.build();
    this.bindInput();
    this.last = performance.now();
    requestAnimationFrame(ts => this.frame(ts));
  }

  /* ---------------- world ---------------- */
  build() {
    this.phase = 0; this.phaseF = 0; this.phaseT = 0; this.tired = 0; this.brPh = this.brPh || 0;
    this.state = 'intro'; this.stateT = 0; this.taskIdx = 0;
    this.camPlan = { out: true, t0: null, dur: 4, zoom: CONFIG.closeZoom, focus: CONFIG.closeFocus }; // the opening shot: only the hedgehog
    this.haloA = 0; this.calm = 0; this.windAmp = 1;
    this.dreamTarget = 0; this.dreamAmt = 0; this.dreamT = 0;
    this.cueT = -1; this.cueLen = 16; this.totalT = 0;
    this.narrUntil = 0; this.lastLineAt = 0; this.lockAt = 0; this.openSaid = false; this.quietUntil = 0;

    const A = this.audio;
    this.flowers = [new Sunflower(95, 800, 115, 1), new Sunflower(205, 815, 96, 2), new Sunflower(1440, 772, 106, 3), new Sunflower(1540, 762, 122, 4)];
    this.nest = new Nest(985, 262);
    this.bird = new Bird(545, 597, 985, 234, f => { if (!f) { A.play('nest'); this.particles.sparkles(985, 240, 14); } });
    this.basket = new Basket(700, 805);
    this.berryBush = new BerryBush(390, 735);
    const berryDone = i => f => { if (!f) { A.play('seq-berries', i); this.particles.sparkles(700, 790, 8, [255, 170, 190]); } };
    this.berries = [
      new Berry(358, 706, 686, 797, berryDone(0)), // inside the basket, behind the front rim
      new Berry(398, 684, 714, 797, berryDone(1)),
      new Berry(428, 714, 700, 789, berryDone(2)), // the last one sits on top of the other two
    ];
    this.hedgehog = new Hedgehog(560, 842);
    this.leaf = new LeafBlanket(300, 858, 520, 808, f => {
      this.hedgehog.cozy = true;
      if (!f) {
        A.play('leaf'); this.particles.sparkles(520, 800, 10, [200, 235, 170]);
      }
    });
    this.stones = [new StepStone(1185, 826), new StepStone(1082, 836), new StepStone(985, 826)];
    this.burrow = { x: 888, y: 800 };
    this.bunny = new Bunny(1290, 812, this.burrow);
    this.lanterns = [new Lantern(480, 375, 448, 0), new Lantern(650, 488, 548, 1), new Lantern(1110, 400, 470, 2)];
    this.owl = new Owl(592, 214);
    this.mushroom = new Mushroom(440, 872);
    this.streamStone = new StreamStone(1400, 852);
    this.fireBush = new FireflyBush(1210, 705);
    this.stars = [[120, 120], [270, 230], [390, 60], [1240, 60], [1540, 260]].map(([x, y], i) => new SkyStar(x, y, i));
    this.bubbles = [
      new DreamBubble(this.bird, 'feather', 0, -10, -62),
      new DreamBubble(this.hedgehog, 'cloud', 1, 10, -95),
      new DreamBubble(this.bunny, 'hill', 2, 0, -70),
      new DreamBubble(this.owl, 'moon', 3, 52, -42),
    ];
    this.particles = new Particles();
    this.fireflies = new FireflySwarm();
    this.tasks = [
      [this.taskFlowers(), this.taskBird(), this.taskBerries()],
      [this.taskLeaf(), this.taskBunny(), this.taskLanterns()],
      [this.taskWind(), this.taskBush(), this.taskStars()],
    ];
    document.body.classList.remove('dream');
  }

  /* ---------------- tasks ---------------- */
  /** one-at-a-time helper: only the next item is awake, after a gentle gap */
  seq(list, isDone) {
    const g = this;
    const s = {
      readyAt: 0, last: 0,
      sync() {
        const n = list().filter(isDone).length;
        if (n !== s.last) { s.last = n; s.readyAt = g.t + CONFIG.stepGap; }
      },
      next() {
        s.sync();
        if (g.t < s.readyAt) return null;
        const n = list().find(x => !isDone(x));
        return n === undefined ? null : n;
      },
      fade() { return clamp((g.t - s.readyAt) / 1.5); },
    };
    return s;
  }

  taskFlowers() {
    const g = this;
    const q = this.seq(() => g.flowers, f => f.tapped);
    return {
      before: 2, after: 3,
      focus: () => { const f = q.next(); return f ? [{ x: f.hx, y: f.hy, r: 58, a: q.fade() }] : []; },
      down(p) {
        const f = q.next();
        if (!f || !f.hit(p.x, p.y)) return false;
        f.tap(); g.audio.play('seq-flowers', g.flowers.filter(x => x.tapped).length - 1);
        g.particles.petals(f.hx, f.hy, [255, 196, 70]);
        g.particles.sparkles(f.hx, f.hy, 6);
        return true;
      },
      get done() { return g.flowers.every(f => f.tapped); },
      force() { g.flowers.forEach(f => f.force()); },
    };
  }

  dragTask(items, targets) {
    const g = this;
    let cur = null;
    const q = this.seq(items, d => d.done);
    const T = {
      focus: () => {
        const d = cur || q.next();
        if (!d) return [];
        const pts = [];
        if (d.travelling) return [];
        if (d !== cur) pts.push({ x: d.x, y: d.y, r: 52, a: q.fade(), strong: d.tapMode });
        // tap mode: the place still shows, but softly — and the hand shows a tap, not a drag
        targets().forEach(t => pts.push(d.tapMode ? { x: t.x, y: t.y, r: t.r, a: 0.5 } : { x: t.x, y: t.y, r: t.r, weak: !cur, a: cur ? 1 : q.fade() }));
        return pts;
      },
      down(p) {
        const best = q.next(); // only the item that is glowing right now
        if (!best || !best.hit(p.x, p.y)) return false;
        cur = best; best.down(p.x, p.y);
        g.audio.play(best === g.bird.drag ? 'chirp' : 'pick');
        return true;
      },
      move(p) { if (cur) cur.move(p.x, p.y); },
      up() { if (cur) { cur.up(); if (cur.tapMode && !cur.tapHinted) { cur.tapHinted = true; T._acted = false; } } cur = null; },
      get done() { return items().every(d => d.done); },
      force() { items().forEach(d => d.force()); },
    };
    return T;
  }
  taskBird() { return Object.assign(this.dragTask(() => [this.bird.drag], () => [{ x: 985, y: 258, r: 60 }]), { before: 4 }); }
  taskBerries() { return Object.assign(this.dragTask(() => this.berries.map(b => b.drag), () => [{ x: 700, y: 795, r: 60 }]), { before: 5 }); }
  taskLeaf() { return Object.assign(this.dragTask(() => [this.leaf.drag], () => [{ x: 528, y: 812, r: 70 }]), { before: 7 }); }

  taskBunny() {
    const g = this;
    const next = () => (g.bunny.step < 3 ? g.stones[g.bunny.step] : g.burrow);
    const q = this.seq(() => [0, 1, 2, 3], i => g.bunny.step > i);
    const ready = () => !g.bunny.hopping && !g.bunny.inBurrow && q.next() !== null;
    return {
      before: 8, after: 9,
      focus: () => (ready() ? [{ x: next().x, y: next().y - 4, r: 56, a: q.fade(), strong: true }] : []),
      down(p) {
        if (!ready()) return false;
        const n = next();
        if (dist(p.x, p.y, n.x, n.y) < 75) {
          const last = g.bunny.step >= 3;
          g.bunny.hopTo(n.x, n.y + (last ? 6 : -4), last, l => {
            if (l) { g.audio.play('burrow'); g.particles.sparkles(n.x, n.y - 10, 10, [230, 220, 255]); }
          });
          g.audio.play('seq-bunny', g.bunny.step);
          return true;
        }
        return false;
      },
      get done() { return g.bunny.inBurrow; },
      force() { g.bunny.force(); },
    };
  }

  taskLanterns() {
    const g = this;
    const q = this.seq(() => g.lanterns, l => l.on);
    return {
      before: 10,
      focus: () => { const l = q.next(); return l ? [{ x: l.px, y: l.py, r: 50, a: q.fade() }] : []; },
      down(p) {
        const l = q.next();
        if (!l || !l.hit(p.x, p.y)) return false;
        l.on = true;
        g.audio.play('seq-lanterns', g.lanterns.filter(x => x.on).length - 1);
        g.particles.sparkles(l.px, l.py, 10, [255, 200, 120]);
        return true;
      },
      get done() { return g.lanterns.every(l => l.on); },
      force() { g.lanterns.forEach(l => l.force()); },
    };
  }

  taskWind() {
    const g = this;
    let swiping = false, last = null, acc = 0, sinceFx = 0;
    return {
      before: 12, after: 13,
      focus: () => [], // no circles here: a "stroking finger" light shows the gesture instead
      hint(ctx, w, a) {
        if (swiping) return; // the child is already stroking
        const t = g.curTask();
        if (t && t._acted && g.t - (g.lastAct || 0) < CONFIG.handAgainAfter) return; // shown once is enough
        // a soft hand strokes slowly back and forth across the treetops, leaving a glowing trail
        const path = k => ({ x: lerp(500, 1100, k), y: 190 - Math.sin(k * Math.PI) * 60 });
        const cyc = (w.t % 7) / 7;
        const fwd = cyc < 0.5;
        const k0 = ease(clamp((fwd ? cyc : cyc - 0.5) / 0.42));
        const head = fwd ? k0 : 1 - k0;
        const vis = a * Math.min(1, Math.sin(Math.PI * clamp((fwd ? cyc : cyc - 0.5) / 0.48)) * 1.6);
        for (let i = 1; i < 16; i++) {
          const k = head + (fwd ? -1 : 1) * i * 0.02;
          if (k < 0 || k > 1) break;
          const q = path(k);
          drawGlow(ctx, q.x, q.y + 26, 22 - i, [255, 244, 215], vis * 0.45 * (1 - i / 16));
        }
        const q = path(head);
        drawGlow(ctx, q.x, q.y + 26, 40, [255, 246, 225], vis * 0.5);
        drawHand(ctx, q.x, q.y, 1.15, vis, 0);
      },
      down(p) {
        if (p.y > 500) return false;
        swiping = true; last = p; return true;
      },
      move(p) {
        if (!swiping) return;
        const d = dist(p.x, p.y, last.x, last.y);
        const dtm = Math.max(1, p.time - last.time) / 1000;
        const speed = d / dtm;
        const slow = speed < 1100 ? 1 : Math.max(0.7, 1100 / speed); // slow swipes count most (fast still counts, no fail)
        acc += strokeDt(last, p, d); sinceFx += d;
        g.calm = clamp(acc / STROKE_SEC);
        // visible answer: the treetop leans with the hand, a warm glow follows the finger, a few leaves drift down
        g.treeV = clamp((g.treeV || 0) + (p.x - last.x) * 0.00022 * slow, -0.06, 0.06);
        g.touchGlow = { x: p.x, y: p.y, a: 1 };
        if (sinceFx > 110) {
          sinceFx = 0;
          g.particles.sparkles(p.x, p.y, 3, [220, 230, 255], 30);
          if (Math.random() < 0.7) g.particles.leaf(p.x + rand(-30, 30), p.y + rand(0, 25), g._w.tc(mixRgb([110, 150, 70], [200, 150, 70], Math.random() * 0.4)));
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

  taskBush() {
    const g = this;
    return {
      before: 14,
      focus: () => (g.fireBush.released ? [] : [{ x: g.fireBush.x, y: g.fireBush.y, r: 75 }]),
      down(p) {
        if (!g.fireBush.hit(p.x, p.y)) return false;
        g.fireBush.released = true;
        g.fireflies.release(g.fireBush.x, g.fireBush.y - 10, 24);
        g.audio.play('sparkle');
        return true;
      },
      get done() { return g.fireBush.released; },
      force() { if (!g.fireBush.released) { g.fireBush.released = true; g.fireflies.release(g.fireBush.x, g.fireBush.y, 24); } },
    };
  }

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
      before: 15,
      focus: () => {
        const s = q.next();
        g.stars.forEach(x => { x.isNext = x === s; });
        return s ? [{ x: s.x, y: s.y, r: 70, a: q.fade(), hand: true }] : [];
      },
      down(p) { if (p.y > 560) return false; held = true; light(p); return true; },
      move(p) { if (held) light(p); },
      up() { held = false; },
      get done() { return g.stars.every(s => s.on); },
      force() { g.stars.forEach(s => s.force()); },
    };
  }

  curTask() { return this.phase < 3 ? this.tasks[this.phase][this.taskIdx] : null; }

  /* ---------------- flow ---------------- */
  setState(s) {
    this.state = s; this.stateT = 0;
    if (this.audio) this.audio.taskOn = s === 'prompt' || s === 'active';
    if (s === 'active') this.activeAt = this.t;
  }

  /** speak narration point n; holds the next focus until the voice is done */
  narrate(n, mode = 'soft') {
    const v = this.audio.narrate(n, mode);
    if (mode !== 'prompt') { this.cueT = 0; this.cueLen = mode === 'big' ? 16 : 8; }
    this.narrUntil = this.t + narrHold(v, mode); // invitations open just before the voice ends (rule 35)
    this.lineEnd = Math.max(this.lineEnd || 0, this.t + (v || 0)); // when the voice itself ends
  }

  /** speak the task's invitation once, then let it glow after the voice ends */
  activateTask() {
    const t = this.curTask();
    if (t && t.before && !t._said) { t._said = true; this.narrate(t.before, 'prompt'); return; }
    if (this.t >= this.narrUntil || promptOpen(this)) this.setState('active'); // open on the last words of the invitation (rule 35)
  }

  start() {
    this.running = true;
    this.audio.setPhase(0, 1);
    this.requestWakeLock();
  }

  updateFlow(dt) {
    switch (this.state) {
      case 'intro':
        if (this.stateT >= CONFIG.introDelay && this.openSaid && this.t >= this.narrUntil) this.setState('prompt'); // the hello comes first
        break;
      case 'prompt':
        this.activateTask();
        break;
      case 'active': {
        const task = this.curTask();
        if (task && task.done) {
          this.setState('pause');
          if (task.after) this.narrate(task.after);
        }
        break;
      }
      case 'pause':
        if (this.stateT >= CONFIG.pauseAfterAction && this.t >= this.narrUntil) {
          this.taskIdx++;
          this.setState(this.taskIdx < this.tasks[this.phase].length ? 'prompt' : 'waitPhase');
        }
        break;
      case 'waitPhase':
        if (this.phaseT >= CONFIG.minPhaseSec[this.phase]) this.beginTransition();
        break;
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
    if (next < 3) {
      this.audio.setPhase(next, this.transSec);
    } else {
      this.dreamTarget = 1;          // UI disappears, everyone sleeps
      document.body.classList.add('dream');
      this.audio.setPhase(3, CONFIG.transitionSec[2]);
      this.lastLineAt = this.t + CONFIG.dreamLastLineAfter;
      // the closing shot: back to the hedgehog — the same framing as the opening, now asleep at night (end refined once the last line plays)
      this.camPlan = { t0: this.t, tEnd: this.t + CONFIG.dreamLastLineAfter + 10 + 1.2 + CONFIG.lockAfterLastLine, zoom: CONFIG.closeZoom, focus: CONFIG.closeFocus };
      // 12.12.2026 (rule 36): inside the close-up the hedgehog gives one big yawn in his sleep (nobody else is near enough to catch it)
      yawnPlan(this, [[this.hedgehog, 'hedgehog-sleepyawn', 0]]);
    }
  }

  jumpTo(k) {
    this.build();
    for (let p = 0; p < Math.min(k, 3); p++) this.tasks[p].forEach(t => t.force());
    this.particles.list.length = 0;
    this.quietUntil = this.t + 4; // no burst of bubble chimes when jumping ahead
    this.phase = k; this.phaseF = k; this.phaseT = 0; this.taskIdx = 0;
    this.running = true;
    if (k >= 3) {
      this.dreamTarget = 1; this.dreamAmt = 1;
      document.body.classList.add('dream');
      this.setState('dream');
      this.audio.restore();
      this.audio.setPhase(3, 2);
      this.lastLineAt = this.t + 8;
      this.camPlan = { t0: this.t, tEnd: this.t + 8 + 11 + CONFIG.lockAfterLastLine, zoom: CONFIG.closeZoom, focus: CONFIG.closeFocus };
    } else {
      this.audio.restore();
      this.audio.setPhase(k, 2);
      this.setState('intro');
    }
    this.openSaid = k > 0;
    if (k > 0 && k < 3) this.camPlan = null; // jumped past the opening: the whole world
  }

  skip() {
    if (this.state === 'active' || this.state === 'intro' || this.state === 'prompt') {
      if (this.state !== 'active') { this.curTask()._said = true; this.narrUntil = 0; this.setState('active'); }
      this.curTask().force();
    } else if (this.state === 'pause') {
      this.stateT = CONFIG.pauseAfterAction;
    } else if (this.state === 'waitPhase') {
      this.beginTransition();
    } else if (this.state === 'transition') {
      this.stateT = this.transSec || CONFIG.transitionSec[this.phase];
    }
  }

  /* ---------------- wake lock (nightlight) ---------------- */
  async requestWakeLock() {
    try { if ('wakeLock' in navigator) this.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
    if (!this._wakeBound) {
      this._wakeBound = true;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.running && this.dreamT < CONFIG.nightlightMinutes * 60) this.requestWakeLock();
      });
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
    const up = e => {
      if (e.pointerId !== this.pid) return;
      this.pid = null;
      this.onUp(this.toWorld(e));
    };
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
    // dream bubbles: always gentle, never wake anyone
    for (const b of this.bubbles) {
      if (b.hit(p.x, p.y)) {
        if (b._done) return; // each dream bubble answers once — no endless tapping
        b._done = true;
        b.tap();
        this.audio.play('dream', b.i);
        this.particles.skyward(b.x, b.y - b.r, [215, 225, 255]);
        return;
      }
    }
    if (this.dreamTarget > 0) { this.starRipple(p); return; }
    const task = this.state === 'active' ? this.curTask() : null;
    // after a stroking task is complete the screen stays quiet until the next task — no sparkles that feel like "keep going"
    const cur = this.curTask();
    if (cur && cur.move && (cur.spent || cur.done)) return;
    if (task && !task.spent && taskDown(task, p)) { this.activeTask = task; this.lastAct = this.t; task._acted = true; return; }
    if (this.tryEaster(p)) return;
    this.particles.sparkles(p.x, p.y, 4, [255, 240, 210], 25); // a tiny "hello" sparkle, silent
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

  tryEaster(p) {
    if (this.phaseF < 1.9) return false;
    if (this.owl.hit(p.x, p.y)) { if (this.owl.blink()) this.audio.play('hoot', 0, 1, 'surprise'); return true; }
    if (this.mushroom.hit(p.x, p.y)) {
      this.mushroom.tap(); this.audio.play('glow', 0, 1, 'surprise');
      this.particles.ring(this.mushroom.x, this.mushroom.y - 16, [120, 255, 220], 12, 50, 2.4, 2.5);
      return true;
    }
    if (this.streamStone.hit(p.x, p.y)) {
      this.audio.play('drop', 0, 1, 'surprise');
      const s = this.streamStone;
      this.particles.ring(s.x, s.y, [180, 210, 255], 8, 40, 1.8, 1.6);
      this.particles.ring(s.x, s.y, [180, 210, 255], 4, 30, 2.2, 1.2);
      return true;
    }
    return false;
  }

  starRipple(p) {
    this.particles.ring(p.x, p.y, [200, 215, 255], 6, 45, 2.6, 1.4, 0.7);
    this.particles.ring(p.x, p.y, [200, 215, 255], 2, 28, 3, 1, 0.5);
    this.particles.sparkles(p.x, p.y, 5, [210, 220, 255], 25);
    if (this.t - (this._whisperAt || -99) > 8) { this._whisperAt = this.t; this.audio.play('whisper', 0, 1, 'surprise'); }
  }

  /* ---------------- loop ---------------- */
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = window.innerWidth, ch = window.innerHeight;
    this.dpr = dpr; this.cw = cw; this.ch = ch;
    this.cv.width = Math.round(cw * dpr);
    this.cv.height = Math.round(ch * dpr);
    this.cv.style.width = cw + 'px';
    this.cv.style.height = ch + 'px';
    this.s = Math.min(cw / CONFIG.W, ch / CONFIG.H);
    this.ox = (cw - CONFIG.W * this.s) / 2;
    this.oy = (ch - CONFIG.H * this.s) * (ch > cw ? 0.45 : 0.75); // extra space goes mostly to the sky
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
    const pal = getPalette(this.phaseF);
    const tint = pal.tint;
    const tc = c => [c[0] * tint[0] / 255, c[1] * tint[1] / 255, c[2] * tint[2] / 255];
    const b = 0.45 + 0.55 * (tint[0] + tint[1] + tint[2]) / 765;
    return {
      t: this.t, pal, phaseF: this.phaseF, wind: this.windAmp, treePush: this.treeX || 0,
      breathe: Math.sin(this.t * TAU / 8), // 4s inhale / 4s exhale
      ...liveView(this),
      dream: this.dreamAmt > 0.3, dreamAmt: this.dreamAmt,
      sunSink: clamp(this.phase === 0 ? this.phaseT / 110 : 1),
      tint, tc, col: (c, a = 1) => rgba(tc(c), a),
      filter: `brightness(${b.toFixed(2)}) saturate(${(0.6 + 0.4 * b).toFixed(2)})`,
    };
  }

  update(dt) {
    this.t += dt;
    liveTick(this, dt);
    if (this.running) {
      this.totalT += dt; this.phaseT += dt; this.stateT += dt;
      this.updateFlow(dt);
    }
    this.audio.setPhaseF(this.phaseF);
    const wt = this.dreamTarget > 0 ? 0.15 : this.phaseF >= 1.6 ? lerp(1.8, 0.25, this.calm) : 1;
    this.windAmp += (wt - this.windAmp) * (1 - Math.exp(-dt * 0.6));
    this.audio.setWind(clamp(this.windAmp / 1.8));
    this.dreamAmt += (this.dreamTarget - this.dreamAmt) * (1 - Math.exp(-dt * 0.25));
    // the tree answers the child's stroke: a soft spring that leans with the hand and settles back
    this.treeX = this.treeX || 0; this.treeV = this.treeV || 0;
    this.treeV += (-this.treeX * 6 - this.treeV * 2.2) * dt;
    this.treeX = clamp(this.treeX + this.treeV * dt, -0.028, 0.028);
    if (this.touchGlow) this.touchGlow.a *= Math.exp(-dt * 2.5);
    this.haloA += ((this.state === 'active' && this.running ? 1 : 0) - this.haloA) * (1 - Math.exp(-dt * 1.2));
    if (this.cueT >= 0) { this.cueT += dt; if (this.cueT > this.cueLen) this.cueT = -1; }
    // the long breathing light between stages (4s in / 4s out): the animals breathe with it
    this.breathJoin = this.cueT >= 0 && this.cueLen >= 16 && this.cueT < this.cueLen - 1.5;
    this.breathLead = this.breathJoin ? -Math.cos((this.cueT / 8) * TAU) : null;
    if (this.running && !this.openSaid && this.totalT > 2.2) {
      this.openSaid = true; this.narrate(NARRATION.open);
      // the opening shot opens to the whole forest during the hello, and is wide right as the line ends
      if (this.camPlan && this.camPlan.out) { this.camPlan.t0 = this.t; this.camPlan.dur = Math.max(4, this.narrUntil - 1.2 - this.t); }
    }
    if (this.lastLineAt && this.t >= this.lastLineAt) { this.lastLineAt = 0; this.narrate(NARRATION.last); }
    // after the last line: straight into the locked good-night room (music keeps playing)
    if (this.lastLineAt === 0 && this.dreamTarget > 0 && !this.lockAt && this.t > 5) this.lockAt = Math.max(this.narrUntil, this.t + 1) + CONFIG.lockAfterLastLine;
    camCloseLand(this); // the close-up lands as the world leaves (shared: no jump when the end moves)
    if (this.lockAt > 0 && this.t >= this.lockAt) { this.lockAt = -1; if (window.NightLock) NightLock.fromWorld(this.audio, CONFIG.lockFadeSec); }

    const w = (this._w = this.view());
    for (const f of this.flowers) f.update(dt, w);
    this.bird.update(dt, w);
    this.berries.forEach(b => b.update(dt));
    this.hedgehog.update(dt, w);
    this.leaf.update(dt);
    this.bunny.update(dt, w);
    this.lanterns.forEach(l => l.update(dt, w));
    this.owl.update(dt, w);
    this.mushroom.update(dt);
    this.stars.forEach(s => s.update(dt));
    this.bubbles.forEach(b => {
      b.update(dt, w);
      if (!b._chimed && b.show > 0.25) { // a soft shimmer when a dream bubble appears
        b._chimed = true;
        if (this.running && this.t > this.quietUntil && this.dreamAmt < 0.5) this.audio.play('bubble');
      }
    });
    this.particles.update(dt, w);
    this.fireflies.update(dt, w);

    // ambient life
    if (Math.random() < dt * 0.35 * this.windAmp) {
      const c = mixRgb([200, 120, 60], [120, 150, 70], Math.random());
      this.particles.leaf(rand(480, 1120), rand(380, 480), w.tc(c));
    }
    if (this.phaseF < 0.9 && Math.random() < dt * 2) {
      this.particles.mote(rand(300, 1400), rand(250, 750), [255, 228, 170]);
    }
  }

  /* ---------------- render ---------------- */
  render() {
    // hidden under the good-night room: stop drawing (battery)
    if (this.lockAt === -1) { if (this._lockedSince == null) this._lockedSince = this.t; if (this.t - this._lockedSince > CONFIG.lockFadeSec + 1) return; }
    const ctx = this.ctx, w = this._w || this.view(), S = this.scene;
    const d = this.dpr;
    ctx.setTransform(d * this.s, 0, 0, d * this.s, d * this.ox, d * this.oy);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // sky
    S.drawSky(ctx, w);
    ctx.globalCompositeOperation = 'lighter';
    S.drawBgStars(ctx, w);
    this.stars.forEach(s => s.draw(ctx, w));
    ctx.globalCompositeOperation = 'source-over';
    S.drawSunMoon(ctx, w);
    S.drawClouds(ctx, w);

    // landscape
    S.drawHills(ctx, w);
    S.drawBackTrees(ctx, w);
    S.drawGround(ctx, w);
    S.drawLandscape(ctx, w);
    S.drawMist(ctx, w);
    S.drawStream(ctx, w);
    this.streamStone.draw(ctx, w);
    S.drawOak(ctx, w);
    S.drawCanopy(ctx, w);

    // tree life
    this.nest.drawBack(ctx, w);
    this.owl.draw(ctx, w);
    this.lanterns.forEach(l => l.draw(ctx, w));

    // ground life
    this.stones.forEach(s => s.draw(ctx, w));
    this.berryBush.draw(ctx, w);
    this.fireBush.draw(ctx, w);
    this.hedgehog.draw(ctx, w);
    this.mushroom.draw(ctx, w);
    this.flowers.forEach(f => f.draw(ctx, w));
    this.bunny.draw(ctx, w); // in front of the bushes so the hops are always visible
    this.basket.drawBack(ctx, w);
    this.berries.forEach(b => { if (b.inBasket) b.draw(ctx, w); });
    this.basket.drawFront(ctx, w);
    this.leaf.draw(ctx, w);
    this.berries.forEach(b => { if (!b.inBasket) b.draw(ctx, w); });
    this.bird.draw(ctx, w);
    this.bird.drag.drawTrail(ctx); // the way the child draws for the bird
    this.nest.drawFront(ctx, w);
    this.particles.drawSolid(ctx);
    S.drawForeground(ctx, w);

    // light pass
    ctx.globalCompositeOperation = 'lighter';
    S.drawSunbeams(ctx, w);
    this.flowers.forEach(f => f.drawGlow(ctx, w));
    this.berries.forEach(b => b.drawGlow(ctx, w));
    this.lanterns.forEach(l => l.drawGlow(ctx, w));
    this.mushroom.drawGlow(ctx, w);
    this.fireBush.drawGlow(ctx, w);
    this.fireflies.draw(ctx, w);
    this.particles.drawGlow(ctx);
    if (this.touchGlow && this.touchGlow.a > 0.01) drawGlow(ctx, this.touchGlow.x, this.touchGlow.y, 85, [255, 240, 205], this.touchGlow.a * 0.85);
    this.drawHalos(ctx, w);
    this.drawBreathCue(ctx, w);
    ctx.globalCompositeOperation = 'source-over';
    this.bubbles.forEach(b => b.draw(ctx, w));

    // screen-space vignette (deepens into the dream)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const W = this.cv.width, H = this.cv.height;
    const va = 0.12 + 0.25 * clamp(this.phaseF / 3) + 0.25 * this.dreamAmt;
    const g = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(2,3,14,0)');
    g.addColorStop(1, `rgba(2,3,14,${va})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return true;
  }

  /** light sources for the WebGL light pass (js/lighting.js) */
  lightParams() {
    const f = this.phaseF, sunA = 1 - clamp(f / 1.1), sp = this.scene.sun, mk = clamp((f - 1.25) / 1.55);
    return Lighting.collect(this, {
      sun: sp ? { x: sp.x, y: sp.y, a: sunA } : null,
      moon: { x: 1430, y: lerp(720, 140, ease(mk)), a: mk },
      extra: (add, t) => {
        yawnLight(this, add); // moonlight on the yawner in the close-up (rule 36)
        this.lanterns.forEach(l => add(l.px, l.py + 40, 420, [255, 160, 75], 1.25 * l.lit * (0.92 + 0.08 * Math.sin(t * 2.3 + l.ph))));
        add(this.mushroom.x, this.mushroom.y - 18, 230 + 120 * this.mushroom.pulse, [90, 255, 215], 0.5 * clamp((f - 1.5) / 1) + 0.9 * this.mushroom.pulse);
        if (!this.fireBush.released) add(this.fireBush.x, this.fireBush.y, 220, [190, 255, 130], 0.5 * clamp((f - 1.6) / 0.6));
        const ff = this.fireflies.list;
        for (let i = 0; i < ff.length && i < 15; i += 3) if (ff[i].born > 0) add(ff[i].x, ff[i].y, 150, [200, 255, 130], 0.35);
      },
    });
  }

  drawHalos(ctx, w) {
    if (this.haloA < 0.01 || this.dreamTarget > 0) return;
    const task = this.curTask();
    if (!task) return;
    const a = this.haloA;
    for (const pt of task.focus()) drawFocusMark(ctx, pt, a, w.t); // clean mark: halo around the item, bold ring, one ripple
    if (task.hint) task.hint(ctx, w, a);
    this.drawHelperHand(ctx, w, task, a);
  }

  /** a soft hand that shows the gesture: right away for stars, otherwise after a few quiet seconds */
  drawHelperHand(ctx, w, task, a) {
    if (task.hint || this.state !== 'active') return;
    const pts = task.focus();
    const pt = pts.find(q => !q.weak && (q.a === undefined || q.a > 0.6));
    if (!pt) return;
    const idle = this.t - Math.max(this.lastAct || 0, this.activeAt || 0);
    // the hand shows the gesture once; after the child's first success it stays away (unless stuck a long time)
    const wait = task._acted ? CONFIG.handAgainAfter : pt.hand ? 1.5 : 3;
    const vis = a * clamp((idle - wait) / 1.2);
    if (vis <= 0.01 || this.activeTask) return;
    const tgt = pts.find(q => q.weak);
    if (tgt) { // drag: carry from the item to its place
      const cyc = (w.t % 3.2) / 3.2;
      const k = ease(clamp((cyc - 0.2) / 0.6));
      const x = lerp(pt.x, tgt.x, k), y = lerp(pt.y, tgt.y, k);
      const fade = Math.sin(Math.PI * clamp(cyc / 0.95));
      drawGlow(ctx, x, y, 30, [255, 246, 225], vis * 0.5 * fade);
      drawHand(ctx, x + 6, y + 8, 1, vis * fade, cyc > 0.15 && cyc < 0.85 ? 1 : 0);
    } else { // tap: the hand presses gently, with a ring
      SPR.tapHint(ctx, pt, vis, w.t, drawHand);
    }
  }

  drawBreathCue(ctx, w) {
    if (this.cueT < 0) return;
    const T = this.cueT;
    const env = clamp(T / 1.5) * clamp((this.cueLen - T) / 2);
    const s = 0.5 - 0.5 * Math.cos((T / 8) * TAU); // in 4s, out 4s, twice
    drawGlow(ctx, 800, 420, 120 + 230 * s, [225, 210, 255], 0.22 * env);
    ctx.strokeStyle = `rgba(240,232,255,${0.25 * env})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(800, 420, 50 + 90 * s, 0, TAU); ctx.stroke();
  }
}

/* ---------------- boot ---------------- */
(function boot() {
  const canvas = document.getElementById('game');
  const audio = new AudioManager();
  const game = new Game(canvas, audio);
  window.__game = game; // handy for testing in the console
  if (typeof Lighting !== 'undefined') game.fx = Lighting.create(canvas);

  // everything (pictures + sounds) loads BEFORE the game can start, so nothing changes mid-game
  const startScreen = document.getElementById('start');
  const startBtn = document.getElementById('startBtn');
  const bar = document.getElementById('loadFill');
  let total = audio.fileCount + 25, done = 0; // 25 ≈ sprites until sprites.json says how many
  const L = window.Loader; // the story loading screen (js/loader.js): fireflies light up with the progress
  const tick = () => { done++; const p = Math.min(1, done / total); bar.style.width = `${p * 100}%`; if (L) L.progress(p); };
  Promise.all([
    SPR.load('assets/img/', n => { total += n - 25; }, tick),
    audio.prefetch(tick),
    L ? L.minWait : null,
  ]).then(() => {
    bar.style.width = '100%';
    if (L) L.ready();
    startScreen.classList.add('ready');
    startBtn.disabled = false;
  });

  startBtn.addEventListener('click', () => {
    const ready = audio.init(); // must run inside the tap (decodes the already-downloaded sounds)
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

  // tiny dev panel (corner dot)
  const toggle = document.getElementById('devToggle');
  const panel = document.getElementById('devPanel');
  const clock = document.getElementById('devClock');
  if (new URLSearchParams(location.search).get('dev') === '0') toggle.remove();
  toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; });
  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (!game.running) { if (!startBtn.disabled) startBtn.click(); return; } // starts once the sounds are decoded
    if (b.dataset.phase) game.jumpTo(+b.dataset.phase);
    if (b.dataset.act === 'skip') game.skip();
  });
  setInterval(() => {
    if (panel.hidden) return;
    const s = Math.floor(game.totalT);
    clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · ${game.state}`;
  }, 500);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
