'use strict';
/* the cast: soft toy animals, each built from painted parts on a few moving joints.
   Every animal faces +z, stands on y = 0, and knows how to breathe, blink, walk, yawn and fall asleep. */
const CAST = (() => {
const { V, node, put, seal, sph, blob, cyl, cone, tor, pill, lathe, ss, smooth, run, tick, wait, S, B } = G3, PI = Math.PI;

const eyesOf = (head, o) => { // o: { x, y, z, r, iris }
  const n = node(head, 0, o.y, 0), shut = node(head, 0, o.y, 0), yaw = o.turn === undefined ? Math.atan2(o.x, o.z) * .75 : o.turn;
  for (const q of [-1, 1]) {
    put(n, sph(o.r, 18, 14), [q * o.x, 0, o.z], { c: [o.iris || '#2a1a1c', '#1d1216'], s: [.92, 1.08, .6], r: [0, q * yaw, 0], m: 'gloss', shadow: false });
    if (o.ring) put(n, sph(o.r * 1.35, 18, 12), [q * o.x * .985, 0, o.z - o.r * .3], { c: o.ring, s: [1, 1, .5], r: [0, q * yaw, 0], shadow: false });
    const c = Math.cos(q * yaw), s = Math.sin(q * yaw), hl = (dx, dy, dz, r) => put(n, sph(r, 10, 8), [q * o.x + dx * c + dz * s, dy, o.z - dx * s + dz * c], { c: ['#ffffff', '#ffffff'], m: 'gloss', shadow: false });
    hl(o.r * .3, o.r * .42, o.r * .5, o.r * .3); hl(-o.r * .3, -o.r * .35, o.r * .5, o.r * .15);
    put(shut, tor(o.r * 1.02, o.r * .17, 6, 16, PI * .84), [q * o.x + s * o.r * .35, o.r * .5, o.z + c * o.r * .3], { c: ['#3b2630', '#3b2630'], r: [0, q * yaw, PI + PI * .08], shadow: false });
  }
  if (o.cheeks) for (const q of [-1, 1]) put(head, sph(o.cheeks.r, 14, 10), [q * o.cheeks.x, o.cheeks.y, o.cheeks.z], { c: [o.cheeks.c || '#f0a08c', o.cheeks.c || '#f4ae98'], s: [1, .72, .3], r: [0, q * Math.atan2(o.cheeks.x, o.cheeks.z), 0], shadow: false });
  return { n, shut };
};

/* half width, half length, height: how much room each body takes */
const SIZE = { hedgehog: [.62, .8, 1.05], bird: [.42, .5, 1.1], rabbit: [.46, .6, 1.6], owl: [.5, .45, 1.6], turtle: [.95, 1.15, .7], star: [.6, .35, .8], crab: [.72, .45, .9], gull: [.42, .6, 1.2], bear: [.62, 1.1, 1.7], penguin: [.5, .45, 1.55], seal: [.55, 1.15, 1.1], squirrel: [.42, .6, 1.4], lizard: [.4, .95, .8], deer: [.4, .85, 2.3], duck: [.5, .75, 1.15], frog: [.5, .5, 1], fox: [.5, .6, 1.5] };
const animal = (W, name, x, z, y, scale, build, o = {}) => {
  const g = node(W, x, y, z); g.scale.setScalar(scale); const body = node(g), c = { name, g, body, head: null, legs: [], wings: [], ears: [], tail: null, scale, gait: 'walk', lie: 0, nod: .3, asleep: 0, awake: 1, moving: 0, yawnK: 0, look: 0, tired: 1 };
  build(c, body); const E = c.eyes; if (!c.mouth && c.mouthAt) c.mouth = node(c.head, ...c.mouthAt), put(c.mouth, sph(.1, 14, 10), [0, 0, 0], { c: ['#c96a6e', '#6b2c36'], s: [1, 1, .5], shadow: false });
  seal(g); const inHead = o => { for (; o && o !== g; o = o.parent) if (o === c.head) return true; return false; }, skins = {};
  g.traverse(o => { if (!o.isMesh || (o.material !== G3.MAT.base && o.material !== G3.MAT.both)) return; const k = (inHead(o) ? 'h' : 'b') + (o.material === G3.MAT.both ? 2 : ''); o.material = skins[k] = skins[k] || G3.skin(k[0] === 'h' ? .74 : .32, k[1]); });
  c.lit = 1; let litNow = 1; tick(dt => { litNow += (c.lit - litNow) * clamp(dt * 1.1); const v = litNow * ss(.35, 1, S.night); for (const k in skins) skins[k].userData.lit(v); });
  if (c.mouth) c.mouth.scale.setScalar(.001);
  const bodyY = body.position.y, head = c.head, hp = head && head.position.clone(), hr = head && head.rotation.x, legY = c.legs.map(l => l.scale.y);
  const [hw, hl, tall] = SIZE[name] || [.45, .5, 1]; Object.assign(c, { hw: hw * scale, hl: hl * scale, rad: Math.max(hw, hl * .8) * scale, tall: tall * scale }); g.userData.actor = 1; (W.userData.cast = W.userData.cast || []).push(c);
  let nx = rand(1, 4), bl = -1, bd = .2, ph = rand(0, 6), wig = 0, br = 0;
  tick((dt, t) => {
    /* breath: its own, slower with the night; together with the lead while we breathe */
    const own = Math.sin(t * lerp(1.7, .85, S.night) + ph), k = c.asleep ? 0 : B.on; br = lerp(own * .014, B.lead * .062, k);
    if (c.moving) br *= .2; body.scale.set(1 + br, 1 + br * 1.05, 1 + br * .7);
    /* blinking gets slower and heavier */
    const tired = c.tired * S.night; let lid = tired * .38; if ((nx -= dt) < 0) { bl = 0; bd = lerp(.2, .7, tired); nx = rand(2.6, 5) * (1 + tired); } if (bl >= 0) { bl += dt; const p = bl / bd; lid = Math.max(lid, p < .4 ? smooth(p / .4) : p < .6 ? 1 : 1 - smooth(clamp((p - .6) / .4))); if (p >= 1) bl = -1; }
    lid = Math.max(lid, c.asleep, ss(.15, .5, c.yawnK)); if (E) { const open = 1 - lid; E.n.scale.y = Math.max(.07, open); E.n.visible = open > .13; E.shut.visible = open <= .13; }
    if (wig > 0) wig = Math.max(0, wig - dt * .8 * G3.calm());
    const m = c.moving, w = t * (c.pace || 7);
    if (c.gait !== 'hop' && c.gait !== 'fly') c.legs.forEach((l, i) => { l.rotation.x = Math.sin(w + (i % 2 ? PI : 0) + (i > 1 ? PI * .5 : 0)) * .5 * m; });
    const s = c.asleep; body.position.y = bodyY - c.lie * s + (c.gait === 'walk' ? Math.abs(Math.sin(w)) * .03 * m : 0); body.rotation.z = (c.gait === 'waddle' ? Math.sin(w * .8) * .13 * m : 0) + Math.sin(wig * 9) * .06 * wig * G3.calm();
    c.legs.forEach((l, i) => { l.scale.y = legY[i] * (1 - s * (c.fold === undefined ? .62 : c.fold)); });
    if (head) { head.position.set(hp.x, hp.y - (c.headDrop || 0) * s, hp.z); head.rotation.x = hr + (c.headX || 0) + c.nod * s - c.yawnK * .3 + Math.sin(t * .5 + ph) * .02 * (1 - s); head.rotation.y += (c.look * (1 - s) + (c.tilt || 0) * s - head.rotation.y) * clamp(dt * 2); }
    if (c.mouth) c.mouth.scale.set(Math.max(.001, c.yawnK), Math.max(.001, c.yawnK * 1.25), Math.max(.001, c.yawnK));
    if (c.tail && !c.tailStill) c.tail.rotation.y = Math.sin(t * .9 + ph) * .1 * (1 - s * .8);
    c.ears.forEach((e, i) => { e.rotation.z = (e.userData.z = e.userData.z === undefined ? e.rotation.z : e.userData.z) + Math.sin(t * .7 + i + ph) * .03; });
    if (c.wings.length) { const f = c.flap || 0; c.wings.forEach((q, i) => { const d = i ? -1 : 1; q.rotation.z = d * (f * (.5 + Math.sin(t * 13) * .85) + (1 - f) * Math.sin(t * 1.2 + ph) * .02); }); }
    if (c.onTick) c.onTick(dt, t);
  });
  if (c.ears.length) tick(dt => { c.earK = (c.earK || 0) + ((c.earBack || 0) - (c.earK || 0)) * clamp(dt * 3); c.ears.forEach(e => { e.rotation.x = -1.25 * c.earK; }); });
  c.wiggle = () => { wig = 1; };
  c.sleep = (d = 2.6) => { if (c.awake === 0) return Promise.resolve(); c.awake = 0; const a = c.asleep; return run(d, t => { c.asleep = lerp(a, 1, smooth(t)); }); };
  c.doze = v => { const a = c.asleep; return run(2, t => { c.asleep = lerp(a, v, smooth(t)); }); };
  c.yawn = () => run(4.4, t => { c.yawnK = Math.pow(Math.sin(PI * clamp(t * 1.05)), 1.4); }).then(() => { c.yawnK = 0; });
  c.face = (ry, d = 1.2) => { const a = g.rotation.y, q = Math.atan2(Math.sin(ry - a), Math.cos(ry - a)); return run(d, t => { g.rotation.y = a + q * smooth(t); }); };
  /** walk a path (list of points); always faces where it is going. o: { speed, max, h(x,z), hops, arc } */
  c.go = async (pts, o = {}) => {
    if (G3.cur && G3.cur.h && c.gait !== 'fly' && !o.jump) pts = NAV.route(G3.cur, pts, { mode: c.gait === 'swim' ? 'water' : 'land', r: Math.max(c.hw, c.hl * .62), skip: c, onto: o.onto });
    const P = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[pts.length - 1]), L = P.getLength(), slow = G3.calm(), /* the later it gets, the slower and lower everyone moves */ d = clamp(L / (o.speed || 1.1), 1.4, o.max || 8) / slow, hops = c.gait === 'hop' ? Math.max(1, Math.round(L / (o.hop || 1.1))) : 0; c.pace = clamp(L / d / scale * 5, 4.5 * slow, lerp(6, 9, slow));
    c.g.position.copy(pts[0]); const n = V(); await run(d, t => { const e = t < .5 ? 2 * t * t * (1.5 - t) * 1 + 0 : 1 - (2 * (1 - t) * (1 - t) * (.5 + t)), u = clamp(e); P.getPointAt(u, n); if (o.h) n.y = o.h(n.x, n.z) + (o.lift || 0);
      const hp = hops ? (u * hops) % 1 : 0; if (hops) { n.y += Math.sin(PI * hp) * .42 * scale * lerp(.35, 1, slow); c.body.scale.y *= 1 + Math.sin(PI * hp) * .1; c.legs.forEach(l => { l.rotation.x = Math.sin(PI * hp) * .7; }); }
      if (o.arc) n.y += Math.sin(PI * u) * o.arc * lerp(.5, 1, slow); g.position.copy(n); c.moving = Math.min(1, Math.min(t, 1 - t) * 8); if (c.gait === 'fly') c.flap = Math.min(1, Math.min(t * 6, (1 - t) * 5));
      if (!o.noTurn) { const q = P.getTangentAt(Math.min(.999, u)), a = Math.atan2(q.x, q.z), dd = Math.atan2(Math.sin(a - g.rotation.y), Math.cos(a - g.rotation.y)); g.rotation.y += dd * .09; } if (o.each) o.each(u, g); });
    c.moving = 0; c.flap = 0; c.legs.forEach(l => { l.rotation.x = 0; }); };
  return c;
};
const legs = (c, par, list, r, h, col, foot) => list.forEach(([x, y, z]) => { const l = node(par, x, y, z); put(l, pill(r, h - r), [0, -h / 2, 0], { c: col }); if (foot) put(l, sph(r * 1.12, 12, 8), [0, -h + r * .5, r * .4], { c: foot, s: [1, .6, 1.3] }); c.legs.push(l); });
const ear = (c, x, y, z, rz, f) => { const e = node(c.head, x, y, z); e.rotation.z = rz; f(e); c.ears.push(e); return e; };

const hedgehog = (W, x, z, y, s) => animal(W, 'hedgehog', x, z, y, s, (c, b) => {
  const bd = node(b, 0, .5, -.08); c.lie = .1; c.nod = .16; c.gait = 'walk'; c.fold = .5;
  put(bd, blob(.6, .02), [0, 0, 0], { c: ['#c9a182', '#8a6a58'], s: [1, .84, 1.12] });
  const N = 330; for (let k = 0; k < N; k++) { const yy = 1 - 2 * (k + .5) / N, q = Math.sqrt(1 - yy * yy), a = k * 2.39996, v = V(Math.cos(a) * q, yy, Math.sin(a) * q); if (v.z > .5 - Math.max(0, v.y) * .12 || v.y < -.4) continue; const d = v.clone().add(V(0, .06, -.62)).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)), sh = k % 3; put(bd, cone(.062, .3, 5), [v.x * .6 + d.x * .06, v.y * .5 + d.y * .06, v.z * .67 + d.z * .06], { c: [['#5e453f', '#6e5148', '#7b5c50'][sh], ['#d9b793', '#e9cba6', '#c39d7e'][sh]], r: [e.x, e.y, e.z] }); }
  c.head = node(b, 0, .42, .42); const h = c.head; put(h, sph(.36), [0, 0, 0], { c: ['#f1d2ae', '#f9e4c8'], s: [1.05, .95, .95] }); put(h, sph(.2), [0, -.06, .3], { c: ['#f1d2ae', '#fbe8cf'], s: [.85, .75, 1.1] }); put(h, sph(.085), [0, 0, .53], { c: ['#2c1c20', '#5b434a'], m: 'gloss' });
  for (const q of [-1, 1]) { put(h, sph(.13), [q * .29, .25, -.02], { c: ['#b98766', '#d9ab88'], s: [1, 1, .45] }); put(h, sph(.085), [q * .285, .245, .035], { c: ['#f0b9a0', '#f4c6b0'], s: [1, 1, .4], shadow: false }); }
  c.eyes = eyesOf(h, { x: .165, y: .08, z: .28, r: .068, cheeks: { x: .235, y: -.075, z: .25, r: .075 } }); c.mouthAt = [0, -.15, .43]; legs(c, b, [[-.26, .16, .26], [.26, .16, .26], [-.27, .16, -.35], [.27, .16, -.35]], .1, .17, ['#c99b7b', '#dcb492'], ['#d9ab88', '#e8c3a2']);
});
const bird = (W, x, z, y, s) => animal(W, 'bird', x, z, y, s, (c, b) => {
  c.gait = 'fly'; c.lie = .1; c.nod = .28; c.fold = .9; const o = ['#d9743c', '#f29a5e'];
  put(b, blob(.42, .02), [0, .42, 0], { c: ['#fbe6c8', '#f0935a'], s: [1, .95, 1.1] }); put(b, sph(.3), [0, .34, .16], { c: ['#fff0d8', '#fbe3c2'], s: [1, 1, .9] }); put(b, pill(.12, .34), [0, .42, -.56], { c: o, r: [1.25, 0, 0], s: [1.2, 1, .4] });
  c.head = node(b, 0, .78, .12); put(c.head, sph(.33), [0, 0, 0], { c: ['#f6b27c', '#ef8e54'] }); put(c.head, sph(.2), [0, -.08, .17], { c: ['#fff0d8', '#fde6c6'], s: [1.05, .8, .75] }); put(c.head, cone(.06, .15, 10), [0, -.02, .38], { c: ['#f0a93e', '#f9c768'], r: [1.57, 0, 0] });
  for (const k of [-1, 0, 1]) put(c.head, pill(.03, .12), [k * .04, .34, -.02], { c: o, r: [-.3, 0, -k * .5] });
  c.eyes = eyesOf(c.head, { x: .175, y: .055, z: .26, r: .062, cheeks: { x: .235, y: -.06, z: .215, r: .075 } }); c.mouthAt = [0, -.11, .33];
  for (const q of [-1, 1]) { const w = node(b, q * .3, .56, .02); put(w, sph(.3), [q * .07, -.13, -.1], { c: ['#c6612f', '#e58446'], s: [.32, .75, 1.1], r: [.3, 0, 0] }); put(w, sph(.2), [q * .09, -.1, -.02], { c: ['#e58446', '#f5a56c'], s: [.3, .7, 1] }); c.wings.push(w); }
  legs(c, b, [[-.13, .1, .04], [.13, .1, .04]], .03, .1, ['#e0933c', '#f0ab52'], ['#e0933c', '#f0ab52']);
});
const rabbit = (W, x, z, y, s, white) => animal(W, 'rabbit', x, z, y, s, (c, b) => {
  const a = white ? ['#dfe3ee', '#ffffff'] : ['#b8a48f', '#dccab4'], l = ['#f3e8da', '#fffaf0']; c.gait = 'hop'; c.lie = .06; c.nod = .25; c.fold = .35; c.headDrop = .16;
  put(b, blob(.44, .02), [0, .46, -.12], { c: a, s: [.95, 1, 1.15], r: [-.2, 0, 0] }); put(b, sph(.3), [0, .42, .18], { c: l, s: [.9, 1.05, .8] }); put(b, blob(.17, .06), [0, .36, -.62], { c: l }); for (const q of [-1, 1]) put(b, sph(.26), [q * .29, .26, -.18], { c: a, s: [.7, .9, 1.15] });
  c.head = node(b, 0, .98, .14); put(c.head, sph(.36), [0, 0, 0], { c: a, s: [1, .94, .98] }); put(c.head, sph(.18), [0, -.11, .24], { c: l, s: [1.15, .8, .85] }); put(c.head, sph(.05), [0, -.035, .395], { c: ['#e58d8d', '#f3aaa6'], s: [1.2, .8, .8] });
  c.eyes = eyesOf(c.head, { x: .195, y: .05, z: .275, r: .072, cheeks: { x: .245, y: -.095, z: .235, r: .08, c: '#f5b5ac' } }); c.mouthAt = [0, -.16, .35];
  for (const q of [-1, 1]) ear(c, q * .15, .26, -.05, -q * .2, e => { put(e, pill(.11, .52), [0, .3, 0], { c: a, s: [1, 1, .55] }); put(e, pill(.065, .4), [0, .3, .04], { c: ['#f0b3a8', '#f7cbc0'], s: [1, 1, .5], shadow: false }); });
  legs(c, b, [[-.15, .24, .3], [.15, .24, .3]], .09, .24, a, l); legs(c, b, [[-.27, .12, -.05], [.27, .12, -.05]], .1, .12, a, l);
});
const owl = (W, x, z, y, s) => animal(W, 'owl', x, z, y, s, (c, b) => {
  const a = ['#7d6656', '#a88b73']; c.lie = 0; c.nod = .18; c.tired = .4; put(b, blob(.5, .02), [0, .5, 0], { c: a, s: [1, 1.12, .9] }); put(b, sph(.4), [0, .45, .16], { c: ['#f6ead6', '#fff6e6'], s: [.95, 1.1, .8] });
  for (let i = 0; i < 9; i++) put(b, sph(.04), [((i % 3) - 1) * .16 + (i > 5 ? .08 : 0), .3 + (i / 3 | 0) * .16, .47 - Math.abs((i % 3) - 1) * .05], { c: ['#c9ab8c', '#c9ab8c'], s: [1, .7, .4], shadow: false });
  c.head = node(b, 0, 1.08, .04); put(c.head, sph(.42), [0, 0, 0], { c: a, s: [1.08, .88, .95] }); for (const q of [-1, 1]) { put(c.head, sph(.2), [q * .17, .01, .27], { c: ['#f3e3ca', '#fff4e0'], s: [1, 1.05, .5] }); put(c.head, cone(.12, .26, 8), [q * .3, .36, 0], { c: a, r: [0, 0, -q * .45] }); }
  put(c.head, cone(.055, .13, 8), [0, -.07, .42], { c: ['#e39a3c', '#f2b85e'], r: [2.5, 0, 0] }); c.eyes = eyesOf(c.head, { x: .17, y: .02, z: .355, r: .085, turn: .2, ring: ['#eaa23a', '#f6c25a'], cheeks: { x: .32, y: -.13, z: .27, r: .06 } });
  for (const q of [-1, 1]) put(b, sph(.36), [q * .43, .52, -.03], { c: ['#6b5547', '#8f745f'], s: [.35, 1.1, .85], r: [0, 0, q * .12] }); for (const q of [-1, 1]) put(b, sph(.09), [q * .16, .03, .24], { c: ['#e39a3c', '#f2b85e'], s: [1, .5, 1.2] });
});
const turtle = (W, x, z, y, s) => animal(W, 'turtle', x, z, y, s, (c, b) => {
  const k = ['#b9c87a', '#dfe5a2'], sh = ['#4f8050', '#7fae62']; c.gait = 'swim'; c.lie = 0; c.nod = .2; c.fold = 0; c.headDrop = .05;
  put(b, sph(.62, 26, 16), [0, .16, 0], { c: sh, s: [1, .62, 1.15] }); put(b, sph(.6), [0, .08, 0], { c: ['#e4d99a', '#f0e8b8'], s: [1.02, .32, 1.17] });
  [[0, 0], [.31, .22], [-.31, .22], [.3, -.26], [-.3, -.26], [0, .45], [0, -.48], [.5, -.02], [-.5, -.02]].forEach(([u, v]) => { const yy = .16 + .385 * Math.sqrt(Math.max(.05, 1 - (u / .62) ** 2 - (v / .713) ** 2)), nx = u / .38, nz = v / .5; put(b, new THREE.CylinderGeometry(.115, .16, .045, 6), [u, yy, v], { c: ['#6d9d58', '#9cc474'], r: [nz * .75, 0, -nx * .75], shadow: false }); });
  c.head = node(b, 0, .34, .86); put(c.head, sph(.31), [0, 0, 0], { c: k, s: [1, .92, 1] }); put(b, pill(.15, .3), [0, .2, .62], { c: k, r: [1.1, 0, 0] }); c.eyes = eyesOf(c.head, { x: .175, y: .055, z: .225, r: .072, cheeks: { x: .235, y: -.075, z: .185, r: .07 } }); c.mouthAt = [0, -.12, .27];
  put(c.head, tor(.08, .012, 6, 12, PI * .8), [0, -.05, .3], { c: ['#7f7a3c', '#7f7a3c'], r: [-.15, 0, PI + PI * .1], shadow: false });
  c.flip = []; for (const q of [-1, 1]) for (const f of [1, 0]) { const n = node(b, q * .5, .08, f ? .42 : -.55); put(n, sph(.3), [q * (f ? .32 : .16), 0, f ? -.05 : -.08], { c: k, s: f ? [1.35, .2, .6] : [.8, .18, .55], r: [0, q * (f ? .55 : -.5), 0] }); c.flip.push([n, q, f]); }
  c.onTick = (dt, t) => c.flip.forEach(([n, q, f]) => { const a = (c.asleep ? .3 : 1); n.rotation.z = Math.sin(t * 1.1 + f) * .22 * a * q; n.rotation.y = Math.sin(t * 1.1 + f * 1.4) * q * .2 * a; });
});
const crab = (W, x, z, y, s) => animal(W, 'crab', x, z, y, s, (c, b) => {
  const a = ['#dd6a52', '#f7977a']; c.gait = 'waddle'; c.lie = .12; c.nod = 0; const h = c.head = node(b, 0, .42, 0); put(h, blob(.48, .015), [0, 0, 0], { c: a, s: [1.22, .8, .95] }); put(h, sph(.36), [0, -.13, .16], { c: ['#fbe0c2', '#ffefda'], s: [1.05, .6, .85] });
  c.eyes = eyesOf(h, { x: .19, y: .11, z: .375, r: .085, cheeks: { x: .37, y: -.03, z: .335, r: .09, c: '#ee6a58' } }); put(h, tor(.08, .014, 6, 12, PI * .8), [0, .015, .455], { c: ['#8d3b34', '#8d3b34'], r: [-.1, 0, PI + PI * .1], shadow: false }); c.mouthAt = [0, -.04, .43];
  for (const q of [-1, 1]) { const w = node(b, q * .55, .5, .1); put(w, pill(.075, .2), [q * .08, .02, .04], { c: a, r: [0, 0, -q * 1] }); put(w, sph(.21), [q * .2, .24, .06], { c: a, s: [.9, 1.15, .65] }); put(w, sph(.1), [q * .06, .4, .08], { c: a, s: [.7, 1.3, .6], r: [0, 0, -q * .4] }); put(w, sph(.1), [q * .3, .43, .08], { c: a, s: [.7, 1.2, .6], r: [0, 0, q * .3] }); c.claw = (c.claw || []).concat(w); }
  legs(c, b, [[-.45, .22, .2], [.45, .22, .2], [-.52, .22, -.02], [.52, .22, -.02], [-.44, .22, -.22], [.44, .22, -.22]], .07, .22, a, a); c.onTick = (dt, t) => c.claw.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (Math.sin(t * 1.3 + i) * .06 + c.asleep * .5); });
});
const gull = (W, x, z, y, s) => animal(W, 'gull', x, z, y, s, (c, b) => {
  c.lie = .12; c.nod = .3; c.gait = 'fly'; put(b, blob(.42, .015), [0, .46, -.04], { c: ['#e9e4e0', '#ffffff'], s: [.92, .88, 1.25], r: [-.15, 0, 0] }); put(b, pill(.12, .3), [0, .42, -.62], { c: ['#7d8494', '#a9b0bf'], r: [1.35, 0, 0], s: [1.2, 1, .4] });
  c.head = node(b, 0, .92, .28); put(c.head, sph(.3), [0, 0, 0], { c: ['#f3eeea', '#ffffff'] }); put(b, pill(.2, .2), [0, .7, .2], { c: ['#f3eeea', '#ffffff'], r: [.25, 0, 0] }); put(c.head, cone(.07, .24, 10), [0, -.05, .37], { c: ['#e98a3a', '#f7ab55'], r: [1.65, 0, 0] }); c.eyes = eyesOf(c.head, { x: .155, y: .05, z: .235, r: .058, cheeks: { x: .21, y: -.06, z: .19, r: .065, c: '#f8c2ae' } }); c.mouthAt = [0, -.12, .28];
  for (const q of [-1, 1]) { const w = node(b, q * .3, .56, 0); put(w, sph(.34), [q * .06, -.1, -.14], { c: ['#8a92a3', '#b7bfcd'], s: [.28, .62, 1.3], r: [.12, 0, 0] }); c.wings.push(w); } legs(c, b, [[-.13, .13, 0], [.13, .13, 0]], .03, .13, ['#e0833c', '#f0a052'], ['#e0833c', '#f0a052']);
});
const cub = (W, x, z, y, s, brown) => animal(W, 'bear', x, z, y, s, (c, b) => { // sitting (polar) or walking (brown)
  const a = brown ? ['#7a4a2c', '#a8703f'] : ['#e3dcd6', '#fffdf6'], l = brown ? ['#c89263', '#e0b283'] : ['#f6efe4', '#ffffff'], blush = brown ? '#d98663' : '#f5bda8';
  if (brown) { c.lie = .34; c.headDrop = .24; c.nod = .24; c.fold = .75; put(b, blob(.62, .02), [0, .8, -.15], { c: a, s: [.95, .86, 1.25] }); put(b, sph(.5), [0, .92, .32], { c: a, s: [1, .9, .9] }); legs(c, b, [[-.32, .6, .42], [.32, .6, .42], [-.33, .56, -.62], [.33, .56, -.62]], .2, .58, a, a); put(b, sph(.12), [0, .9, -.95], { c: a }); c.head = node(b, 0, 1.22, .78); }
  else { c.gait = 'waddle'; c.lie = .1; c.nod = .3; c.headDrop = .08; put(b, blob(.56, .02), [0, .56, 0], { c: a, s: [1.02, 1.05, .95] }); put(b, sph(.4), [0, .5, .22], { c: l, s: [1, 1.05, .82] });
    for (const q of [-1, 1]) { put(b, pill(.17, .26), [q * .36, .16, .48], { c: a, r: [1.35, 0, q * -.2] }); put(b, sph(.17), [q * .4, .19, .7], { c: a, s: [1, 1, .55] }); put(b, sph(.075), [q * .4, .165, .79], { c: ['#d9977f', '#eeb39c'], s: [1.1, .85, .3], shadow: false }); for (const k of [-1, 0, 1]) put(b, sph(.03), [q * .4 + k * .07, .275 - Math.abs(k) * .02, .775], { c: ['#d9977f', '#eeb39c'], s: [1, 1, .4], shadow: false }); put(b, pill(.13, .3), [q * .4, .62, .3], { c: a, r: [-.75, 0, q * .35] }); } c.head = node(b, 0, 1.26, .06); }
  const h = c.head; put(h, blob(.47, .012), [0, 0, 0], { c: a, s: [1.06, .94, .95] }); put(h, sph(.22), [0, -.12, .35], { c: l, s: [1.1, .8, .85] }); put(h, sph(.078), [0, -.055, .535], { c: ['#2a1b20', '#57424a'], s: [1.25, .85, .8], m: 'gloss' }); put(h, tor(.05, .011, 6, 10, PI * .8), [0, -.165, .53], { c: ['#5b4048', '#5b4048'], r: [0, 0, PI + PI * .1], shadow: false });
  c.eyes = eyesOf(h, { x: .2, y: .06, z: .375, r: .066, cheeks: { x: .3, y: -.08, z: .32, r: .085, c: blush } }); c.mouthAt = [0, -.2, .47]; for (const q of [-1, 1]) { put(h, sph(.16), [q * .36, .36, -.04], { c: a, s: [1, 1, .6] }); put(h, sph(.1), [q * .355, .35, .04], { c: brown ? ['#c98f68', '#d9a27a'] : ['#f0c4b4', '#f6d3c4'], s: [1, 1, .5], shadow: false }); }
});
const penguin = (W, x, z, y, s, chick, dad) => animal(W, 'penguin', x, z, y, s, (c, b) => {
  const k = chick ? ['#8d929f', '#b9bec9'] : ['#30343f', '#4a4f5c'], bl = chick ? ['#d3d6dd', '#eceef2'] : ['#fdf6e4', '#ffffff']; c.gait = 'waddle'; c.lie = .05; c.nod = .3; c.fold = .3; c.headDrop = .05;
  put(b, blob(.46, .012), [0, .56, 0], { c: k, s: [1, 1.2, .92] }); put(b, sph(.4), [0, .52, .14], { c: bl, s: [.95, 1.2, .85] }); if (!chick) put(b, sph(.3), [0, .93, .13], { c: ['#fff2c8', '#fbc94e'], s: [1.05, .5, .9] });
  c.head = node(b, 0, 1.2, .03); put(c.head, sph(.34), [0, 0, 0], { c: chick ? ['#3b3f4b', '#3b3f4b'] : k, s: [1.02, .96, 1] }); for (const q of [-1, 1]) put(c.head, sph(.17), [q * .135, -.015, .22], { c: ['#ffffff', '#ffffff'], s: [1, 1.12, .62], r: [0, q * .35, 0] }); if (!chick) for (const q of [-1, 1]) put(c.head, sph(.1), [q * .27, -.12, .13], { c: ['#fbc94e', '#ffdf86'], s: [.7, 1.1, .8] });
  put(c.head, cone(.055, .15, 10), [0, -.07, .37], { c: ['#33343d', '#5a5560'], r: [1.7, 0, 0] }); c.eyes = eyesOf(c.head, { x: .135, y: .02, z: .315, r: .05, turn: .3, cheeks: { x: .19, y: -.105, z: .27, r: .05, c: '#f7bcae' } }); c.mouthAt = [0, -.14, .3];
  for (const q of [-1, 1]) { const w = node(b, q * .44, .86, 0); put(w, sph(.3), [q * .03, -.27, 0], { c: k, s: [.26, 1.1, .62], r: [0, 0, q * .12] }); c.wings.push(w); } if (dad) { put(b, tor(.34, .1, 8, 24), [0, .98, .02], { c: ['#4f86b8', '#79add6'], r: [1.57, 0, 0], s: [1, 1, .8] }); put(b, pill(.08, .3), [.16, .78, .36], { c: ['#4f86b8', '#79add6'], r: [-.2, 0, .1], s: [1.1, 1, .5] }); }
  legs(c, b, [[-.17, .1, .1], [.17, .1, .1]], .1, .1, ['#3b3a42', '#55525c'], ['#4a4750', '#6b6670']);
});
const seal_ = (W, x, z, y, s) => animal(W, 'seal', x, z, y, s, (c, b) => {
  const a = ['#ddd5cd', '#fffaf2']; c.gait = 'crawl'; c.lie = .04; c.nod = .22; c.headDrop = .13; put(b, blob(.46, .012), [0, .4, 0], { c: a, s: [1.05, .82, 1.35] }); put(b, blob(.3, .01), [0, .28, -.72], { c: a, s: [.9, .75, 1.3] }); for (const q of [-1, 1]) { put(b, sph(.2), [q * .17, .2, -1.15], { c: a, s: [.7, .3, 1.1], r: [0, -q * .5, 0] }); put(b, sph(.24), [q * .44, .14, .25], { c: a, s: [1.1, .3, .7], r: [0, q * .5, q * -.25] }); }
  c.head = node(b, 0, .72, .48); put(c.head, sph(.38), [0, 0, 0], { c: a, s: [1.04, .95, 1] }); for (const q of [-1, 1]) { put(c.head, sph(.13), [q * .09, -.12, .3], { c: ['#f6eee6', '#ffffff'], s: [1, .85, .8] }); for (const k of [-1, 0, 1]) put(c.head, cyl(.005, .005, .2, 4), [q * .24, -.11 + k * .035, .36], { c: ['#7d7074', '#7d7074'], r: [0, 0, 1.57 + q * k * .2], shadow: false }); }
  put(c.head, sph(.055), [0, -.045, .4], { c: ['#2a1b20', '#57424a'], s: [1.3, .85, .7], m: 'gloss' }); c.eyes = eyesOf(c.head, { x: .185, y: .06, z: .285, r: .085, cheeks: { x: .27, y: -.09, z: .235, r: .08, c: '#f8c8b8' } }); c.mouthAt = [0, -.2, .33];
});
const squirrel = (W, x, z, y, s) => animal(W, 'squirrel', x, z, y, s, (c, b) => {
  const a = ['#b4542a', '#dc7c3e'], l = ['#fbe4c4', '#fff2dc']; c.gait = 'hop'; c.lie = .08; c.nod = .3; c.headDrop = .12; put(b, blob(.38, .02), [0, .48, -.04], { c: a, s: [.95, 1.15, 1] }); put(b, sph(.27), [0, .45, .15], { c: l, s: [.9, 1.2, .75] }); for (const q of [-1, 1]) { put(b, sph(.22), [q * .25, .24, .04], { c: a, s: [.75, .95, 1.2] }); put(b, pill(.06, .18), [q * .22, .6, .26], { c: a, r: [-.9, 0, q * .4] }); }
  c.head = node(b, 0, 1.0, .1); put(c.head, sph(.33), [0, 0, 0], { c: a, s: [1.02, .93, .98] }); put(c.head, sph(.17), [0, -.1, .21], { c: l, s: [1.2, .8, .85] }); put(c.head, sph(.045), [0, -.03, .36], { c: ['#3a2226', '#6b4a4e'], s: [1.2, .9, .8], m: 'gloss' }); c.eyes = eyesOf(c.head, { x: .175, y: .05, z: .255, r: .068, cheeks: { x: .235, y: -.08, z: .215, r: .07 } }); c.mouthAt = [0, -.15, .31];
  for (const q of [-1, 1]) ear(c, q * .2, .24, -.02, -q * .3, e => { put(e, cone(.1, .28, 10), [0, .11, 0], { c: a, s: [1, 1, .55] }); put(e, cone(.05, .16, 6), [0, .27, 0], { c: ['#8a3d20', '#8a3d20'], s: [1, 1, .6] }); });
  c.tail = node(b, 0, .25, -.36); [[0, .02, -.1, .16], [0, .22, -.26, .23], [0, .5, -.34, .28], [0, .8, -.32, .3], [0, 1.06, -.2, .26], [0, 1.2, -.02, .18]].forEach(([u, v, w, r]) => put(c.tail, blob(r, .05, v), [u, v, w], { c: ['#c8652f', '#f0a062'] })); legs(c, b, [[-.2, .1, .2], [.2, .1, .2]], .09, .1, a, a);
});
const lizard = (W, x, z, y, s) => animal(W, 'lizard', x, z, y, s, (c, b) => {
  const a = ['#b98b32', '#e2bd62']; c.gait = 'walk'; c.lie = .08; c.nod = .2; c.headDrop = .06; put(b, blob(.32, .01), [0, .3, -.1], { c: a, s: [1, .8, 1.7] }); put(b, sph(.27), [0, .23, -.05], { c: ['#f7e6b0', '#f7e6b0'], s: [1, .7, 1.75] }); for (let i = 0; i < 16; i++) put(b, sph(.035), [(i % 4 - 1.5) * .12, .545 - Math.abs(i % 4 - 1.5) * .05 - Math.abs((i / 4 | 0) - 1.5) * .03, -.45 + (i / 4 | 0) * .2 + (i % 2) * .08], { c: ['#fff2c4', '#fff2c4'], s: [1, .5, 1], shadow: false });
  c.head = node(b, 0, .5, .56); put(c.head, sph(.32), [0, 0, 0], { c: a, s: [1.05, .82, 1.1] }); c.eyes = eyesOf(c.head, { x: .2, y: .08, z: .215, r: .078, cheeks: { x: .255, y: -.045, z: .2, r: .07 } }); put(c.head, tor(.14, .013, 6, 14, PI * .75), [0, .0, .325], { c: ['#7a5520', '#7a5520'], r: [0, 0, PI + PI * .125], shadow: false }); c.mouthAt = [0, -.1, .31];
  c.tail = node(b, 0, .28, -.6); let px = 0, pz = 0; for (let i = 0; i < 9; i++) { put(c.tail, sph(.19 - i * .017), [px, -.02 * i, pz], { c: a }); const t = i * .24; px += Math.sin(t) * .14; pz -= Math.cos(t) * .14; } legs(c, b, [[-.28, .22, .25], [.28, .22, .25], [-.28, .22, -.4], [.28, .22, -.4]], .075, .22, a, a);
});
const deer = (W, x, z, y, s) => animal(W, 'deer', x, z, y, s, (c, b) => {
  const a = ['#c17a3c', '#e0a05c'], l = ['#fbe8cc', '#fff5e4']; c.lie = .78; c.nod = .5; c.fold = .82; c.headDrop = .42; put(b, blob(.4, .012), [0, 1.18, -.1], { c: a, s: [.85, .85, 1.35] }); put(b, sph(.32), [0, 1.04, -.08], { c: l, s: [.85, .7, 1.35] }); for (let i = 0; i < 14; i++) { const q = i % 2 ? 1 : -1, k = i >> 1; put(b, sph(.036), [q * (.17 + (k % 3) * .045), 1.44 - (k % 3) * .075, -.5 + k * .11], { c: ['#fff5e0', '#fff5e0'], s: [1, .8, 1], shadow: false }); } put(b, sph(.1), [0, 1.28, -.66], { c: l, s: [.8, 1.1, .8] });
  c.neck = node(b, 0, 1.3, .3); put(c.neck, sph(.23), [0, 0, 0], { c: a, s: [.95, 1.1, 1] }); put(c.neck, pill(.155, .62), [0, .4, .12], { c: a, r: [.3, 0, 0] }); c.head = node(c.neck, 0, .86, .28); put(c.head, sph(.29), [0, 0, 0], { c: a, s: [.98, .95, 1.02] }); put(c.head, sph(.16), [0, -.09, .25], { c: l, s: [.95, .8, 1.05] }); put(c.head, sph(.055), [0, -.045, .405], { c: ['#33211f', '#604744'], s: [1.2, .85, .8], m: 'gloss' }); c.eyes = eyesOf(c.head, { x: .175, y: .05, z: .205, r: .07, cheeks: { x: .215, y: -.07, z: .17, r: .06 } }); c.mouthAt = [0, -.15, .34];
  for (const q of [-1, 1]) ear(c, q * .23, .16, -.06, -q * 1, e => { put(e, sph(.17), [0, .16, 0], { c: a, s: [.62, 1.25, .35] }); put(e, sph(.11), [0, .16, .035], { c: ['#f3c0a4', '#f8d2ba'], s: [.6, 1.25, .3], shadow: false }); }); legs(c, b, [[-.2, 1.0, .28], [.2, 1.0, .28], [-.2, 1.0, -.45], [.2, 1.0, -.45]], .075, .98, ['#b87538', '#dc9a58'], ['#5a3a28', '#6d4833']);
  /* drinking: the neck comes all the way down, the front legs open a little, small swallows */
  c.sip = 0; c.onTick = (dt, t) => { const k = c.sip, w = k > .95 ? Math.sin(t * 3.1) * .035 : 0; c.neck.rotation.x = 1.98 * k + w + (c.asleep * .25); c.headX = -1.02 * k - w * .6; b.rotation.x = .33 * k; if (k > .001) { b.position.y -= .06 * k; b.position.z = .1 * k; } [0, 1].forEach(i => { c.legs[i].rotation.z = (i ? 1 : -1) * .3 * k; c.legs[i].rotation.x += -.42 * k * (c.moving ? 0 : 1); c.legs[i].scale.y *= 1 - .16 * k; }); if (!c.moving && k > 0) [2, 3].forEach(i => { c.legs[i].rotation.x = -.33 * k; }); };
  c.drink = (v, d = 2.2) => { const a = c.sip; return run(d, t => { c.sip = lerp(a, v, smooth(t)); }); };
});
const duck = (W, x, z, y, s, kind) => animal(W, 'duck', x, z, y, s, (c, b) => { // mom, dad, baby
  const K = { mom: [['#a37a4c', '#c9a26e'], ['#b98d5a', '#d9b684'], ['#b98d5a', '#cda370'], '#e8923c'], dad: [['#a89a88', '#cbbfae'], ['#8a5138', '#a96a4a'], ['#256149', '#3f8a68'], '#f0b93a'], baby: [['#f2c64a', '#ffe38a'], ['#f7d466', '#ffe89a'], ['#f7d05a', '#ffe896'], '#f09a3c'] }[kind], [a, br, hd, bk] = K, bb = kind === 'baby'; c.gait = 'swim'; c.lie = 0; c.nod = .3; c.fold = 0; c.headDrop = bb ? .05 : .14;
  put(b, blob(.5, .012), [0, .2, -.05], { c: a, s: [.88, .72, 1.28] }); put(b, sph(.36), [0, .28, .3], { c: br, s: [1, .95, .85] }); put(b, cone(.2, .42, 10), [0, .36, -.72], { c: a, r: [-1.0, 0, 0], s: [1, 1, .55] }); for (const q of [-1, 1]) { const w = node(b, q * .34, .3, -.05); put(w, sph(.34), [q * .02, 0, -.12], { c: kind === 'mom' ? ['#8a6239', '#b88c58'] : a, s: [.3, .6, 1.25], r: [.12, 0, 0] }); if (!bb) put(w, sph(.12), [q * .115, -.03, -.16], { c: ['#3f62a0', '#5f86c4'], s: [.25, .55, 1.2] }); c.wings.push(w); }
  const hy = bb ? .66 : .86; if (!bb) put(b, pill(.17, .3), [0, .58, .36], { c: hd }); if (kind === 'dad') put(b, tor(.17, .035, 6, 20), [0, .5, .36], { c: ['#ffffff', '#ffffff'], r: [1.5, 0, 0] }); c.head = node(b, 0, hy, .38); put(c.head, sph(bb ? .32 : .28), [0, 0, 0], { c: hd }); if (kind === 'mom') put(c.head, sph(.27), [0, .06, -.02], { c: ['#8a6239', '#9c7448'], s: [.9, .95, .98] });
  put(c.head, sph(.12), [0, -.07, bb ? .34 : .31], { c: [bk, bk], s: [1.05, .38, 1.25] }); c.eyes = eyesOf(c.head, { x: .17, y: .05, z: bb ? .245 : .205, r: bb ? .062 : .055, cheeks: { x: .215, y: -.055, z: bb ? .205 : .165, r: .06, c: '#f3a184' } }); c.mouthAt = [0, -.12, .3];
});
const frog = (W, x, z, y, s) => animal(W, 'frog', x, z, y, s, (c, b) => {
  const a = ['#6f9a3a', '#a3c65a']; c.gait = 'hop'; c.lie = .06; c.nod = .14; put(b, blob(.42, .012), [0, .36, -.06], { c: a, s: [1.05, .85, 1.05], r: [-.25, 0, 0] }); put(b, sph(.34), [0, .3, .1], { c: ['#eaf0b4', '#f4f7cc'], s: [1, .85, .9] }); for (const q of [-1, 1]) { put(b, sph(.24), [q * .36, .2, -.14], { c: a, s: [.7, .8, 1.25], r: [0, q * .3, 0] }); put(b, sph(.12), [q * .42, .04, .18], { c: a, s: [.9, .35, 1.4], r: [0, q * .4, 0] }); }
  for (let i = 0; i < 7; i++) put(b, sph(.05), [Math.sin(i * 2.4) * .24, .64 - (i % 3) * .05, -.28 + (i % 4) * .08], { c: ['#587f2e', '#6d963c'], s: [1, .5, 1], shadow: false }); c.head = node(b, 0, .66, .16); put(c.head, sph(.36), [0, 0, 0], { c: a, s: [1.12, .78, .95] }); put(c.head, sph(.3), [0, -.09, .08], { c: ['#eaf0b4', '#dfe99a'], s: [1.12, .55, .95] }); for (const q of [-1, 1]) put(c.head, sph(.14), [q * .22, .22, .07], { c: a });
  c.eyes = eyesOf(c.head, { x: .235, y: .235, z: .155, r: .085, turn: .45, cheeks: { x: .3, y: -.02, z: .26, r: .07 } }); put(c.head, tor(.2, .013, 6, 16, PI * .7), [0, .08, .325], { c: ['#4f6b2a', '#4f6b2a'], r: [-.1, 0, PI + PI * .15], shadow: false }); c.mouthAt = [0, -.09, .33]; legs(c, b, [[-.2, .2, .3], [.2, .2, .3]], .06, .2, a, a);
});
const fox = (W, x, z, y, s) => animal(W, 'fox', x, z, y, s, (c, b) => {
  const a = ['#cf6426', '#f28d42'], l = ['#fbe9d4', '#fff8ee']; c.lie = .3; c.nod = .22; c.headDrop = .36; c.tilt = .45; put(b, blob(.42, .012), [0, .5, -.08], { c: a, s: [.95, 1.1, 1.05] }); put(b, sph(.28), [0, .56, .17], { c: l, s: [.85, 1.15, .75] }); for (const q of [-1, 1]) put(b, sph(.24), [q * .27, .24, .0], { c: a, s: [.75, .9, 1.2] }); legs(c, b, [[-.14, .3, .28], [.14, .3, .28]], .085, .3, ['#5c3a30', '#c9652c'], ['#4a2f2a', '#5c3a30']);
  c.head = node(b, 0, 1.12, .12); put(c.head, sph(.37), [0, 0, 0], { c: a, s: [1.1, .9, .95] }); for (const q of [-1, 1]) put(c.head, sph(.17), [q * .19, -.1, .2], { c: l, s: [1, .8, .75] }); put(c.head, cone(.15, .32, 14), [0, -.09, .4], { c: l, r: [1.62, 0, 0] }); put(c.head, sph(.05), [0, -.075, .56], { c: ['#2a1b20', '#57424a'], m: 'gloss' }); c.eyes = eyesOf(c.head, { x: .19, y: .05, z: .295, r: .066, cheeks: { x: .275, y: -.085, z: .26, r: .07 } }); c.mouthAt = [0, -.19, .38];
  for (const q of [-1, 1]) ear(c, q * .24, .24, -.04, -q * .28, e => { put(e, cone(.16, .36, 12), [0, .14, 0], { c: a, s: [1, 1, .5] }); put(e, cone(.095, .23, 10), [0, .11, .045], { c: ['#fbe0cc', '#fff0e0'], s: [1, 1, .4], shadow: false }); }); c.tail = node(b, .1, .2, -.36); [[.1, 0, -.05, .15, 0], [.3, 0, -.05, .19, 0], [.5, .01, .1, .22, 0], [.62, .02, .33, .21, 0], [.6, .02, .56, .16, 1]].forEach(([u, v, w, r, t]) => put(c.tail, blob(r, .03, u), [u, v, w], { c: t ? l : a }));
});
const snowman = (W, x, z, y) => { const g = node(W, x, y, z); return g; };
return { eyesOf, animal, hedgehog, bird, rabbit, owl, turtle, crab, gull, cub, penguin, seal: seal_, squirrel, lizard, deer, duck, frog, fox, snowman };
})();
