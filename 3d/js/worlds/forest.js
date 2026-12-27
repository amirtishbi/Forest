'use strict';
/* לילה טוב ליער — the big oak, the hedgehog by its roots, the bird, the bunny, the owl. Same tasks and lines as forest.html. */
const WORLDS = window.WORLDS || (window.WORLDS = {});
WORLDS.forest = {
  name: 'היער', key: 1, title: 'לילה טוב ליער', trans: [6, 11, 16], dream: [[16.5, 17]],
  audio: { audio: '../assets/audio/', tune: { 'stroke-melody': 1, calm: 0.841 }, seq: { flowers: 4, berries: 3, bunny: 4, lanterns: 3, stars: 5 }, narrCount: 17 },
  build() {
    const { V, node, put, seal, sph, blob, cyl, cone, tor, lathe, pill, sprite, ss, smooth, rnd, run, wait, tick, row, hit1, guide, carry, stroke, play, SPK, S, MAT } = G3, P = PROPS, A = CAST, W = node(G3.scene), PI = Math.PI; G3.reseed(11);
    const h = (x, z) => { const r = Math.hypot(x, z); return .12 * Math.sin(x * .8 + 1) * Math.cos(z * .7) + 1.3 * Math.exp(-((x + 5.5) ** 2 + (z + 5.4) ** 2) / 9) + .9 * Math.exp(-((x - 5.5) ** 2 + (z + 5) ** 2) / 8) + .5 * Math.exp(-((x - .6) ** 2 + (z + 2.4) ** 2) / 5) - .6 * ss(7.8, 9, r); }, at = (x, z, y = 0) => V(x, h(x, z) + y, z);
    const path = (x, z) => { const k = clamp((x - .9) / 4.6), pz = lerp(-.6, 2.7, k); return ss(.75, .3, Math.abs(z - pz)) * (x > .8 && x < 5.6 ? 1 : 0); };
    P.island(W, h, (x, z, y) => { const c = new THREE.Color('#96a95f').lerp(new THREE.Color('#bcc573'), ss(-.2, 1, y + .35 * Math.sin(x * 1.3) * Math.cos(z))); c.lerp(new THREE.Color('#d8bf8c'), path(x, z) * .75).lerp(new THREE.Color('#7f8f54'), .5 * ss(2.6, 1.2, Math.hypot(x - .6, z + 2.2))); return '#' + c.getHexString(); }, ['#5b4660', '#a87a6a']);
    const st = node(W); /* everything that stays still */
    P.grass(W, h, 460, (x, z) => path(x, z) < .1 && Math.hypot(x - .6, z + 2.2) > 1.6);
    const pal = [['#3f6a5e', '#8fb07a'], ['#5d7a4e', '#c3c06d'], ['#9a5f4c', '#eaa765'], ['#4a6f73', '#8cb59a']], pn = [['#2f5a58', '#6a9a78'], ['#3a6660', '#7fa883']], trees = [];
    [[-6.9, -2.6, 1.15, 0], [-4.4, -5.9, 1.3, 2], [-7.6, .1, .8, 3], [6.9, -3.6, 1.1, 1], [3.9, -6.4, 1.25, 3], [-2.4, -4.7, .95, 1]].forEach(([x, z, s, p]) => trees.push(P.tree(W, x, z, h(x, z), s, pal[p])));
    [[-5.8, -4.4, 1.05, 0], [-2.6, -6.9, 1.25, 1], [.8, -7.3, 1.3, 0], [2.4, -6.9, 1.05, 1], [5.6, -5.4, 1.2, 0], [7.7, -1.2, .95, 1]].forEach(([x, z, s, p]) => trees.push(P.pine(W, x, z, h(x, z), s, pn[p])));
    const oak = P.oak(W, .6, -2.3, h(.6, -2.3), ['#6d8348', '#c6c36a'], { open: [1, 10], arms: [[-1.35, 3.15, .55, 1.15, .25, 2.6], [1.45, 3.3, .5, -1.1, .2, 2.7]] }); trees.push(oak);
    put(oak, sph(.62, 24, 16), [.35, .5, .98], { c: ['#3a2620', '#5a3d30'], s: [1, 1.05, .32], shadow: false }); put(oak, tor(.62, .11, 8, 26), [.35, .5, 1.05], { c: ['#7d5a47', '#b08362'], s: [1, 1.05, 1] });
    /* nest on the left arm */
    const nest = node(W, -1.72, h(.6, -2.3) + 3.72, -1.35); for (let i = 0; i < 6; i++) put(nest, tor(.44 + i * .025, .085, 6, 24), [0, i * .065 - .12, 0], { c: ['#8a6146', '#d2a672'], r: [PI / 2 + rnd(-.1, .1), rnd(-.1, .1), 0] }); put(nest, sph(.44), [0, -.1, 0], { c: ['#7e8a4e', '#a9b06a'], s: [1, .35, 1] }); for (let i = 0; i < 14; i++) put(nest, cyl(.015, .02, .5, 4), [Math.cos(i * .9) * .5, rnd(-.1, .18), Math.sin(i * .9) * .5], { c: ['#8a6146', '#d2a672'], r: [rnd(-.4, .4) + 1.5, i * .9, .2] });
    /* the bird's stump, stones, basket, bushes */
    const sx = 5.4, sz = .5; put(st, lathe([[.62, 0], [.46, .15], [.42, .75], [.36, .8], [.01, .8]], 18), [sx, h(sx, sz) - .05, sz], { c: ['#6d4c4a', '#a4755d'] }); put(st, cyl(.36, .36, .03, 18), [sx, h(sx, sz) + .76, sz], { c: ['#e0b98a', '#f0d0a4'] });
    P.rock(st, -7.2, h(-7.2, 2.6) + .1, 2.6, .5); P.rock(st, 7.3, h(7.3, 1.9) + .1, 1.9, .55); P.rock(st, 6.8, h(6.8, 2.5) + .05, 2.5, .3); P.rock(st, -.9, h(-.9, 5.9) + .05, 5.9, .3);
    const stones = [[4.35, 2.05], [3.2, 1.3], [2.1, .45]].map(([x, z]) => { const g = node(W, x, h(x, z) + .02, z); put(g, blob(.42, .05, x), [0, 0, 0], { c: ['#8b8799', '#d3cdd2'], s: [1.15, .36, .9] }); put(g, sph(.2), [-.25, .09, .12], { c: ['#7c9a56', '#a3b869'], s: [1, .3, .8] }); return seal(g); });
    const bk = node(W, 1.5, h(1.5, 4.2), 4.2); put(bk, lathe([[.01, .03], [.42, .03], [.56, .28], [.6, .5], [.54, .5], [.48, .28], [.36, .1], [.01, .1]], 30), [0, 0, 0], { c: ['#a86f36', '#e2ac5c'] }); for (let i = 0; i < 4; i++) put(bk, tor(.47 + i * .045, .035, 5, 40), [0, .1 + i * .12, 0], { c: ['#c58b46', '#efc27a'], r: [PI / 2, 0, 0] }); put(bk, tor(.55, .045, 7, 26, PI), [0, .48, 0], { c: ['#b57a3c', '#e8b468'], s: [1, .9, 1] }); seal(bk);
    P.bush(st, -5.1, h(-5.1, .9), .9, 1.5, ['#5f8444', '#a9c264']); const fb = P.sway(node(W, 4.4, h(4.4, -.2), -1.5)); P.bush(fb, 0, 0, 0, 1.55, ['#3f7068', '#86b39c']); seal(fb); const fbS = sprite(W, 4.4, h(4.4, -1.5) + .8, -1, 3, '#ffe28a', 0);
    const berries = [[-5.45, 1.55, .75], [-4.75, 1.75, .95], [-4.3, 1.5, .6]].map(([x, z, y]) => { const g = node(W, x, h(x, z) + y, z); put(g, sph(.19), [0, 0, 0], { c: ['#b52b38', '#ee5a58'], m: 'base' }); put(g, sph(.045), [.07, .1, .12], { c: ['#ffd0c4', '#ffe6de'], shadow: false }); put(g, cyl(.012, .015, .14, 5), [0, .22, 0], { c: ['#6b4a34', '#6b4a34'] }); put(g, sph(.09), [.08, .25, 0], { c: ['#6f9a48', '#a3c766'], s: [1.2, .3, .6], r: [0, 0, .4] }); g.userData.loose = 1; return seal(g); });
    seal(st); seal(oak); trees.forEach(t => seal(t)); seal(nest);
    /* sunflowers */
    const fl = [[-6.6, 3.4, 1.25], [-5.3, 4.9, 1.05], [4.4, 6.4, 1.1], [7.1, 4.0, 1.25]].map(([x, z, s]) => { const g = P.sway(node(W, x, h(x, z), z), .03); g.scale.setScalar(s); put(g, cyl(.045, .06, 1.15, 8), [0, .57, 0], { c: ['#5f7f4a', '#8aa65c'] }); for (const q of [-1, 1]) put(g, sph(.24), [q * .2, .42 + q * .08, 0], { c: ['#6f9152', '#a6c06a'], s: [1.1, .2, .55], r: [0, 0, q * .5] }); const hd = node(g, 0, 1.18, .02); hd.rotation.x = 1.2; const ps = []; for (let i = 0; i < 14; i++) { const p = node(hd); p.rotation.order = 'YXZ'; p.rotation.y = i / 14 * PI * 2; const g2 = sph(.17, 10, 8); g2.scale(.55, .16, 1.25); g2.translate(0, i % 2 ? .02 : -.01, .36); put(p, g2, [0, 0, 0], { c: i % 2 ? ['#f0a52c', '#ffd257'] : ['#f7b93a', '#ffdf78'] }); ps.push(p); } put(hd, sph(.23, 18, 12), [0, .02, 0], { c: ['#5a3a26', '#8a5c38'], s: [1, .42, 1] }); put(hd, tor(.15, .05, 6, 18), [0, .07, 0], { c: ['#a06a3a', '#c98f4e'], r: [PI / 2, 0, 0] }); seal(g); return { g, hd, ps, k: 0, off: V(0, 1.2, .1) }; });
    const close = f => run(2.6, t => { const e = smooth(t); f.ps.forEach((p, i) => { p.rotation.x = -(1.32 + (i % 2) * .08) * e; }); f.hd.rotation.x = lerp(1.2, 1.75, e); });
    /* lanterns */
    const lan = [[3.35, 3.35, -1.15], [2.0, 2.65, -.55], [-2.75, 2.75, -1.0]].map(([x, y, z], i) => { const g = P.sway(node(W, x, y + .95, z), .05), L = P.lamp(g, '#ff9e3d', 3.4, 0, -.95, .1); put(g, cyl(.012, .012, .75, 4), [0, -.35, 0], { c: ['#5c4240', '#5c4240'] }); const b = sph(.3, 24, 16), p = b.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + .05 * Math.abs(Math.sin(a * 6)); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); } b.computeVertexNormals(); put(g, b, [0, -.95, 0], { c: ['#c9743c', '#f0b06c'], s: [1, .95, 1], m: 'lit' }); for (const q of [-.68, -1.23]) put(g, cyl(.13, .13, .07, 14), [0, q, 0], { c: ['#5a3a30', '#7d5542'] }); put(g, cone(.05, .2, 8), [0, -1.35, 0], { c: ['#8a4a34', '#b8694a'], r: [PI, 0, 0] }); seal(g, { lit: L.m }); return { g, L }; });
    /* the leaf blanket */
    const leafAt = at(-3.9, 4.5, .22), leaf = node(W, leafAt.x, leafAt.y, leafAt.z); { const g = new THREE.PlaneGeometry(1.95, 2.3, 16, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / .975, v = p.getY(i) / 1.15, w = Math.sqrt(Math.max(0, 1 - v * v)) * (1 - .25 * Math.max(0, v)), x = u * w * .975; p.setXYZ(i, x, .16 - x * x * .8 - v * v * .34 - (Math.abs(u) < .07 ? .025 : 0) + .02 * Math.sin(v * 12 + Math.abs(u) * 5), -v * 1.15); } const n = g.toNonIndexed(); n.computeVertexNormals(); put(leaf, n, [0, 0, 0], { c: ['#5a8f3e', '#9cc65a'], m: 'both' }); put(leaf, cyl(.03, .045, .5, 6), [0, .05, 1.35], { c: ['#6d8a3e', '#8fae52'], r: [1.45, 0, 0] }); } seal(leaf); leaf.rotation.y = .5; leaf.userData.loose = 1;
    /* the animals */
    const hog = A.hedgehog(W, -1.9, 2.2, h(-1.9, 2.2), 1.15); hog.g.rotation.y = .28;
    const bird = A.bird(W, sx, sz, h(sx, sz) + .77, .8); bird.g.rotation.y = -.4;
    const bun = A.rabbit(W, 5.5, 3.0, h(5.5, 3), .95); bun.g.rotation.y = -.55;
    const owl = A.owl(W, 2.55, -1.72, h(.6, -2.3) + 3.56, .78); owl.g.rotation.y = .1;
    const ff = P.fireflies(W, 34, [6.5, .7, 3.6, -3, 5]); ff.from.set(4.4, h(4.4, -1.5) + .8, -1); ff.spread = 0;
    P.cloud(W, -9.5, 5.2, -7.5, 1.15); P.cloud(W, 9.8, 7.2, -9, 1.3); const star = P.stars(W, [[-8, 9.0, -8], [-5.6, 10.8, -9], [-2.9, 9.8, -8.5], [2.9, 10.9, -9], [8.0, 9.2, -8]]);
    tick((dt, t) => { fbS.material.opacity = ss(.8, 1, S.night) * (ff.spread ? 0 : .3 + .12 * Math.sin(t * 1.4)); });
    let windy = 0; tick(dt => { trees.forEach(t => { t.userData.wind = 1 + windy * 3.2; }); });
    const w = { W, def: WORLDS.forest, hero: hog, h, wet: 0, wide: { at: [0, 1.7, .4], w: 18.5, yaw: 0, pitch: .27 }, heroView: () => [[hog.g.position.x + .1, hog.g.position.y + .55, hog.g.position.z], 5.4, .16, .2], sun: [-10, 5.6], moon: [13.5, 15.5] };
    w.wide = { at: [0, 2.2, 0], w: 18.5, yaw: 0, pitch: .14 };
    w.shots = {
      2: [[-5.9, 1.15, 4.1], 6.8, -.2, .16], 3: [[0, 1.4, 2.8], 14.5, 0, .2], 4: [[0, [[5.3, 1.5, .5], 4.8, .5, .14]], [2.6, [[1.8, 2.5, -.3], 11.8, .12, .15]]], 5: [[-1.8, .95, 2.8], 10, -.12, .34],
      6: [[0, [[-.1, 2.2, 1.4], 10.6, -.08, .17]], [5.4, [[0, 2.8, 0], 17, 0, .09]]], 7: [[0, [[-1.8, .75, 2.3], 4.6, .12, .17]], [3.6, [[-2.8, .7, 3.2], 7, -.12, .33]]],
      8: [[3.4, .8, 1.3], 9, .22, .27], 9: [[1.0, .95, -.7], 4.8, .1, .12], 10: [[.6, 2.9, -.9], 9.4, -.06, .06], 11: [[.9, 3.9, -1.4], { d: 15 }, 0, -.02], 12: [[.2, 4.5, -2.4], 14, .04, .02],
      13: [[0, [[.2, 4.3, -2.2], 12.5, .02, .03]], [5.0, [[2.3, 4.3, -1.6], 5.0, .06, .06]]], 14: [[3.9, 1.3, -.9], 7.6, .2, .16], 15: [[.2, 7.4, -4.6], { d: 16.5 }, 0, -.08],
    };
    w.sleepers = [[[-1.6, 3.9, -1.2], 5.4, .06, .06], [[-1.8, .75, 2.2], 5.4, .1, .18], [[1.1, .95, -.7], 5.2, .1, .13]]; w.sleepT = 10.5;
    w.phases = [[
      { before: 2, after: 3, look: [[-5.4, 1.3, 3.6], 9.5, -.28, .24], run: () => row(fl.map(f => ({ o: f.g, off: f.off, r: .22 })), { sfx: 'seq-flowers', look: i => i === 2 && G3.view([5.7, 1.2, 5.1], 8, .16, .18, 2.2), act: i => close(fl[i]) }) },
      { before: 4, look: [[1.9, 2.5, -.2], 12.5, .2, .2], run: async () => { const t = nest.position.clone().add(V(0, .1, 0)); await guide(bird, t, { air: true, up: .4, r0: .2, go: async pts => { /* through open air: in front of the trees all the way, then in to the nest from the front */ const a = bird.g.position.clone(), mid = pts.slice(1, -1).map(p => V(p.x, Math.max(p.y, 1.9), Math.max(p.z, 1.5))).filter((_, i, L) => L.length < 5 || i % Math.ceil(L.length / 4) === 0); await bird.go([a, V(a.x - .35, a.y + .9, a.z + 1.0), ...(mid.length ? mid : [V(2.2, 3.0, 1.7)]), V(-1.0, 4.35, 1.1), t], { speed: 1.7, max: 7 }); await bird.face(.35); } }); play('nest'); SPK.at(t.clone().add(G3.origin), 10); bird.sleep(4); await wait(.6); } },
      { before: 5, look: [[-1.8, 1.0, 2.7], 10.5, -.16, .36], run: async () => { for (let i = 0; i < 3; i++) { await carry(berries[i], V(bk.position.x + [-.17, .18, .02][i], bk.position.y + [.24, .24, .42][i], bk.position.z + [.05, .02, .06][i]), { r: .19, arc: 1.4, floor: h }); play('seq-berries', i); SPK.at(G3.wp({ o: bk, off: V(0, .6, 0) }), 7, '#ffb0b8', .3); if (i < 2) await wait(2); } } },
    ], [
      { before: 7, look: [[-2.6, .9, 2.9], 7.2, -.2, .3], run: async () => { const t = hog.g.position.clone().add(V(-.08, 1.1, -.3)); await carry(leaf, t, { r: .24, arc: 1.1, floor: h, turn: (e, r0) => { leaf.rotation.y = lerp(r0.y, hog.g.rotation.y + PI, e); } }); play('leaf'); await P.drape(leaf, 2.2); SPK.at(t.clone().add(G3.origin), 10, '#d6f0a8'); hog.doze(.55); } },
      { before: 8, after: 9, look: [[3.3, .9, 1.2], 9.2, .3, .3], run: async () => { const T_ = [...stones.map(s => s.position.clone().add(V(0, .16, 0))), at(1.0, -.52, .05)]; await row(T_.map(p => ({ p: p.clone().add(V(0, .1, 0)), r: .2 })), { sfx: 'seq-bunny', wait: true, act: async i => { await bun.go([bun.g.position.clone(), T_[i]], { jump: 1, speed: 1.7, max: 1.7, hop: 9 }); if (i === 3) { await bun.face(.35, .9); play('burrow'); SPK.at(G3.wp({ o: bun.g, off: V(0, .7, 0) }), 10, '#e8dcff'); bun.doze(.5); } } }); } },
      { before: 10, look: [[.9, 2.9, -.8], 9.6, -.1, .08], run: () => row(lan.map(l => ({ o: l.g, off: V(0, -.95, 0), r: .19 })), { sfx: 'seq-lanterns', col: '#ffc878', act: i => lan[i].L.on() }) },
    ], [
      { before: 12, after: 13, look: [[.2, 4.6, -2.6], 15, .06, .02], run: async () => { await stroke({ y: .36, move: (p, dx, k, q) => { windy = 1 - k; trees.forEach(t => { const d = Math.abs(t.position.x - q.x + G3.origin.x); if (d < 4) t.userData.push = clamp(t.userData.push - dx * .16 * (1 - d / 4), -.09, .09); }); } }); const a = windy; run(2, t => { windy = a * (1 - t); }); } },
      { before: 14, look: [[3.6, 1.5, -.8], 9, .28, .2], run: () => hit1({ o: fb, off: V(0, .75, .3), r: .28 }, () => { play('sparkle'); fb.userData.push = .06; run(1, t => { ff.v = t; }); run(9, t => { ff.spread = t; }); G3.view([1.4, 2.2, .2], 14, .08, .2, 3); }) },
      { before: 15, look: [[.2, 8.4, -5], 19, 0, -.12], run: () => row(star.map(s => ({ o: s, r: .22 })), { sfx: 'seq-stars', col: '#dfe6ff', act: i => star[i].userData.on() }) },
    ]];
    w.onPhase = (p, d) => { if (p === 2) run(d, t => { windy = smooth(t); }); };
    w.dream = () => { hog.sleep(); bun.sleep(); owl.sleep(4); bird.sleep(); }; w.yawns = () => [hog]; w.dreams = [[bird, 'cloud', 1.3], [hog, 'flower', 1.9], [bun, 'moon', 1.7], [owl, 'star', 1.6]];
    freeOwl(); function freeOwl() { w.touch = p => { if (S.night > .7 && G3.near({ o: owl.g, off: V(0, .6, 0), r: .16 }, p)) { owl.wiggle(); play('hoot', 0, 1, 'surprise'); } }; }
    return w;
  },
};
