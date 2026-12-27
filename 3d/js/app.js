'use strict';
/* the way in: one island floats in the evening sky (another one every night), with a small picture of the next one on each side.
   At the end of a world: the fox asleep under the moon, until 06:00. */
(() => {
const $ = i => document.getElementById(i), q = new URLSearchParams(location.search), { V, S, CAM } = G3, tr = window.tr || (s => s), LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
document.querySelectorAll('[data-t]').forEach(e => { e.textContent = tr(e.textContent); });
if (q.get('dev') === 'shoreket') LS.set('forestDev', '1'); if (q.get('dev') === 'off') LS.del('forestDev'); const DEV = LS.get('forestDev') === '1';
/* the trial has a lock of its own, so trying it never locks the painted app */
const LOCK = 'nightLockUntil3d'; if (q.has('unlock')) LS.del(LOCK); const locked = () => (+LS.get(LOCK) || 0) > Date.now(), morning = () => { const d = new Date(); d.setHours(6, 0, 0, 0); if (d <= Date.now()) d.setDate(d.getDate() + 1); return d.getTime(); };
const show = (id, on) => $(id).classList.toggle('off', !on);

/* ---------- the shelf's own sound: music, the names, one note per island ---------- */
const MA = (() => { let c = null, g, m, bufs = {}; const base = '../menu/audio/', nb = base + (window.EN ? 'en/' : ''), get = u => bufs[u] = bufs[u] || fetch(u).then(r => r.arrayBuffer()).then(b => new Promise((a, z) => c.decodeAudioData(b, a, z))).catch(() => null);
  return { wake() { if (!c) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; c = new AC(); g = c.createGain(); g.gain.value = appVolume(); g.connect(c.destination); m = c.createGain(); m.gain.value = .0001; m.connect(g); get(base + 'music.mp3').then(b => { if (!b) return; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(m); s.start(); m.gain.setTargetAtTime(.32, c.currentTime, 2); }); } if (c.state === 'suspended') c.resume().catch(() => {}); return c.state; },
    async line(n, v = 1) { if (!c) return; const b = await get((typeof n === 'number' ? nb + 'narration-' : base) + n + '.mp3'); if (!b) return; const s = c.createBufferSource(), k = c.createGain(); k.gain.value = v; s.buffer = b; s.connect(k); k.connect(g); s.start(); if (typeof n === 'number') { m.gain.setTargetAtTime(.15, c.currentTime, .3); m.gain.setTargetAtTime(.32, c.currentTime + b.duration + .5, 1); } return b.duration; },
    out(s = 3) { if (c) m.gain.setTargetAtTime(.0001, c.currentTime, s / 3); }, back() { if (c) m.gain.setTargetAtTime(.32, c.currentTime, 1.5); }, vol() { if (c) g.gain.value = appVolume(); } }; })();

/* ---------- islands ---------- */
const ALL = ['forest', 'sea', 'snow', 'mountain', 'lake'], evening = Math.floor((Date.now() - 6 * 3600e3 - new Date().getTimezoneOffset() * 60e3) / 864e5);
const order = ALL.map((_, i) => ALL[(i + (evening * 3) % 5) % 5]); let at = 0; const beside = d => order[(at + d + 5) % 5];
const SPOT = V(0, -1.0, 0), SIDE = d => V(d * (G3.W / G3.H < 1.6 ? 14.6 : 17.5), .4, -9), VIEW = [[0, .7, 0], 33, 0, .15]; // one island in the middle, a small picture on each side
let isl = [], farS = [], foxC = null, fox = null, state = 'boot', busy = false, mgr = null;
const imgs = {}; ALL.forEach(n => { imgs[n] = new THREE.TextureLoader().load(`img/${n}.webp`, t => { t.encoding = THREE.sRGBEncoding; }); });
const make = n => { G3.setOwner(n); const w = WORLDS[n].build(); w.id = n; G3.setOwner(null); return w; };
const foxCloud = () => { foxC = new THREE.Group(); G3.scene.add(foxC); const c = PROPS.cloud(foxC, 0, -.62, 0, 1.15, 0); c.userData.still = 1; fox = CAST.fox(foxC, .1, .1, 0, 1.15); G3.tick((dt, t) => { foxC.position.y += (foxC.userData.y + Math.sin(t * .4) * .22 - foxC.position.y) * clamp(dt * 2); }); };
const drop = w => { G3.scene.remove(w.W); w.W.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); };
const setFar = () => { farS.forEach(s => G3.scene.remove(s)); farS = [-1, 1].map(d => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: imgs[beside(d)], transparent: true, opacity: 0, depthWrite: false })); s.position.copy(SIDE(d)); s.scale.set(8.5, 8.5, 1); s.userData.d = d; G3.scene.add(s); return s; }); };
const label = () => { const w = isl[0]; $('names').innerHTML = ''; const b = document.createElement('b'); b.textContent = tr(WORLDS[w.id].name); b.style.opacity = 0; $('names').append(b); w.label = b; };
/** the island breathes in the air; its name sits right under it */
G3.shelfTick = () => { G3.tick((dt, t) => { const w = isl[0]; if (state !== 'shelf' || !w) return; if (!w.moving) w.W.position.set(SPOT.x, SPOT.y + Math.sin(t * .35) * .22, SPOT.z); w.W.rotation.y = Math.sin(t * .16) * .16; const p = G3.project(V(0, SPOT.y - 3.1, 7.5)); w.label.style.left = p.x + 'px'; w.label.style.top = Math.min(p.y, G3.H - 26) + 'px'; w.label.style.opacity = w.moving ? 0 : 1; farS.forEach(s => { s.material.opacity += ((busy ? 0 : .62) - s.material.opacity) * clamp(dt * 2); s.position.y = SIDE(s.userData.d).y + Math.sin(t * .3 + s.userData.d) * .25; }); }); };
const warm = w => { mgr = { id: w.id, a: G3.openAudio(WORLDS[w.id].audio), n: 0 }; const m = mgr; m.p = m.a.prefetch(() => { m.n++; }); };

const shelf = async () => {
  G3.reset(); isl.forEach(drop); isl = []; farS.forEach(s => G3.scene.remove(s)); if (foxC) G3.scene.remove(foxC); G3.origin = V(); G3.setPal('forest'); S.sun = [-17, 6]; S.moon = [15, 15]; S.night = S.nightTo = .1; S.nightRate = .02; busy = false;
  const w = make(order[at]); w.W.position.copy(SPOT); isl = [w]; $('load').firstChild.style.width = '100%'; setFar(); label(); G3.shelfTick(); state = 'shelf'; S.nightTo = .2;
  G3.cut(VIEW[0], VIEW[1] * 1.08, 0, .19); G3.glide(...VIEW, 4); ['head', 'gear'].forEach(i => show(i, 1)); ['back', 'dev'].forEach(i => show(i, 0)); $('load').classList.remove('on'); G3.freeTouch = shelfTouch;
  if (MA.wake() === 'running') hello(); };
let greeted = false; const hello = () => { if (!greeted) { greeted = true; setTimeout(() => MA.line(8), 500); } };
/** one touch, one meaning: the island in the middle = go there; a small island at the side = it comes to the middle and says its name.
    (the very first touch only opens the sound: the question is asked, and the island nods) */
const shelfTouch = p => { MA.wake(); if (state !== 'shelf' || busy) return; const first = !greeted; hello();
  const side = farS.find(s => { const c = G3.project(s.position); return Math.hypot(c.x - p.x, c.y - p.y) < Math.max(56, G3.H * .24); }); if (side) return bring(side.userData.d, first);
  const w = isl[0], c = G3.project(w.W.position.clone().add(V(0, 1, 0))); if (Math.hypot((c.x - p.x) / 1.35, c.y - p.y) > G3.H * .42) return;
  if (first) { if (!mgr || mgr.id !== w.id) warm(w); G3.run(1.6, t => { w.W.scale.setScalar(1 + .045 * Math.sin(t * Math.PI)); }); return; } enter(w); };
const bring = async (d, quiet) => { busy = true; MA.line('book-' + (2 + d), .8); const old = isl[0], out = SIDE(-d), from = SIDE(d); at = (at + d + 5) % 5; if (!quiet) setTimeout(() => MA.line(WORLDS[order[at]].key), 900);
  old.moving = 1; old.label.style.opacity = 0; await G3.wait(.25); const w = make(order[at]); w.moving = 1; w.W.position.copy(from); w.W.scale.setScalar(.4); isl = [w]; label();
  await G3.run(1.7, t => { const e = G3.smooth(t); old.W.position.lerpVectors(SPOT, out, e); old.W.scale.setScalar(1 - .6 * e); w.W.position.lerpVectors(from, SPOT, e); w.W.scale.setScalar(.4 + .6 * e); });
  const a = old.W; await G3.run(.35, t => { a.scale.setScalar(.4 * (1 - t) + .001); }); drop(old); G3.dropOwner([old.id]); w.moving = 0; setFar(); busy = false; warm(w); };

/* ---------- into a world ---------- */
const enter = async w => { if (busy) return; busy = true; const def = WORLDS[w.id]; state = 'in'; let a = null; if (mgr && mgr.id === w.id) { a = mgr.a; } else { a = G3.openAudio(def.audio); mgr = { a, n: 0 }; const m = mgr; a.prefetch(() => { m.n++; }); } const m = mgr; const ready = Promise.resolve(a.init()).catch(() => {}); // init inside the touch, so the sound may start
  MA.out(3); MA.line('book-last-2', .8); ['head', 'gear'].forEach(i => show(i, 0)); isl.forEach(x => { x.label.style.opacity = 0; }); G3.freeTouch = null; const fs = farS.map(s => [s, s.material.opacity]); G3.run(1.4, t => fs.forEach(([s, o]) => { s.material.opacity = o * (1 - t); })); G3.setPal(w.id); S.sun = w.sun || [-17, 6]; S.moon = w.moon || [15, 15]; S.moonK = w.moonK || 1; S.nightTo = 0; S.nightRate = .05; let ok = false; ready.then(() => { ok = true; });
  const r0 = w.W.rotation.y, home = w.W.position.clone(); G3.moveOrigin(home); G3.run(3, t => { w.W.rotation.y = r0 * (1 - G3.smooth(t)); }); G3.setOwner(w.id); const hv = w.heroView(false); G3.glide(...hv, 6.5);
  $('load').firstChild.style.width = 0; const bar = G3.tick(() => { $('load').firstChild.style.width = Math.min(100, 100 * m.n / a.fileCount) + '%'; $('load').classList.toggle('on', !ok); });
  await G3.wait(3.4); isl.filter(x => x !== w).forEach(drop); farS.forEach(s => G3.scene.remove(s)); farS = []; G3.only(w.id); isl = [w]; await G3.wait(3.2); await G3.until(() => ok); bar(); $('load').classList.remove('on'); G3.audio = a; G3.pre = w.pre ? w.pre() : null; a.setPhase(0, 1); wake(); show('back', 1); if (DEV) show('dev', 1); G3.world = w; w.W.rotation.y = 0; G3.flow(w, G3.epoch); };
let wl = null; const wake = async () => { try { wl = await navigator.wakeLock.request('screen'); } catch (e) {} }; document.addEventListener('visibilitychange', () => { if (!document.hidden && state === 'in') wake(); });
const fade = (v, s) => { $('fade').style.transition = `opacity ${s}s ease-in-out`; $('fade').style.opacity = v; };
$('back').onclick = async () => { if (state !== 'in') return; state = 'out'; const a = G3.audio; if (a) a.fadeOutAll(1); fade(1, 1); show('back', 0); show('dev', 0); await new Promise(r => setTimeout(r, 1100)); if (a) { a.silent = true; clearInterval(a.timer); a.ctx && a.ctx.close().catch(() => {}); } G3.audio = null; MA.back(); await shelf(); fade(0, 1.5); };
$('skip').onclick = () => G3.skip();

/* ---------- the good-night sky ---------- */
const nightRoom = async (fast) => { state = 'night'; $('names').innerHTML = ''; LS.set(LOCK, morning()); show('back', 0); show('dev', 0); show('gear', 0); show('head', 0); if (!fast) { const a = G3.audio; if (a) a.toNightMusic(8); fade(1, 6); await G3.wait(6.2); }
  G3.reset(); isl.forEach(drop); isl = []; farS.forEach(s => G3.scene.remove(s)); if (foxC) G3.scene.remove(foxC); G3.origin = V(); foxCloud(); foxC.userData.y = 0; foxC.position.set(-1.5, 0, 0); fox.asleep = 1; fox.awake = 0; S.night = S.nightTo = 1; S.moon = [15, 15]; G3.setPal('forest'); PROPS.cloud(foxC, -7, 3.2, -9, 1.3); PROPS.cloud(foxC, 9, -1.2, -7, 1.5); G3.cut([0, .9, 0], 12, 0, .05); $('load').classList.remove('on'); show('night', 1); fade(.28, fast ? .5 : 5);
  if (!fast) { await G3.wait(2.5); if (MA.wake()) await MA.line(7); await G3.wait(9); fade(.5, 7); } if (wl) wl.release().catch(() => {}); };
G3.onEnd = () => nightRoom(false);
{ /* parents: two fingers on the moon, three seconds */ const P = new Map(); let k = 0; const on = () => { const m = G3.project(G3.moon.getWorldPosition(V())); return [...P.values()].filter(p => Math.hypot(p[0] - m.x, p[1] - m.y) < G3.H * .3).length; };
  for (const e of ['pointerdown', 'pointermove']) addEventListener(e, v => { if (state === 'night' && (e === 'pointerdown' || P.has(v.pointerId))) P.set(v.pointerId, [v.clientX, v.clientY]); }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, v => P.delete(v.pointerId));
  setInterval(async () => { if (state !== 'night') return; if (!locked()) return open(); k = on() >= 2 ? k + .1 : 0; const h = $('hold'); if (k > 0) { const m = G3.project(G3.moon.getWorldPosition(V())); h.style.opacity = 1; h.style.transform = `translate(${m.x}px,${m.y}px)`; h.querySelector('.fg').style.strokeDashoffset = 100 * (1 - k / 3); } else h.style.opacity = ''; if (k >= 3) { k = 0; open(); } }, 100);
  const open = async () => { state = 'opening'; $('hold').style.opacity = ''; LS.del(LOCK); const a = G3.audio; if (a) { a.fadeOutAll(1); setTimeout(() => a.ctx && a.ctx.close().catch(() => {}), 1300); } G3.audio = null; fade(1, 1); show('night', 0); await new Promise(r => setTimeout(r, 1200)); MA.back(); await shelf(); fade(0, 1.5); }; G3.openNight = open; }

/* ---------- parents' corner ---------- */
{ const g = $('gear'), fg = g.querySelector('.fg'); let t0 = 0, iv = 0; const stop = e => { clearInterval(iv); iv = 0; fg.style.strokeDashoffset = 100; if (e && t0 && Date.now() - t0 < 900) { show('tip', 1); setTimeout(() => show('tip', 0), 2600); } t0 = 0; };
  g.onpointerdown = e => { e.preventDefault(); t0 = Date.now(); iv = setInterval(() => { const k = (Date.now() - t0) / 1600; fg.style.strokeDashoffset = 100 * (1 - Math.min(1, k)); if (k >= 1) { t0 = 0; stop(); $('vol').value = appVolume() * 100; show('panel', 1); } }, 40); }; g.onpointerup = g.onpointercancel = g.onpointerleave = stop; g.onkeydown = e => { if (e.key === 'Enter') show('panel', 1); };
  $('vol').oninput = e => { LS.set('appVolume', e.target.value / 100); MA.vol(); }; $('close').onclick = () => show('panel', 0); document.querySelectorAll('[data-l]').forEach(b => { b.classList.toggle('sel', b.dataset.l === window.LANG); b.onclick = () => window.setLang(b.dataset.l); }); }

/* the pointing hand, modelled like everyone else and photographed once */
const photoHand = () => { const { T, node, put, seal, sph, pill } = G3, s = new T.Scene(), g = node(s), a = ['#eeb184', '#ffd9b4']; put(g, sph(.5), [0, 0, 0], { c: a, s: [1, 1.05, .55] }); put(g, pill(.15, .72), [-.2, .78, .06], { c: a }); [[.07, .42, .15], [.29, .37, .14], [.47, .26, .125]].forEach(([x, y, r]) => put(g, sph(r * 1.25), [x, y, .16], { c: a, s: [.95, 1.25, 1] })); put(g, pill(.135, .3), [-.46, .12, .2], { c: a, r: [0, 0, .5] }); put(g, pill(.36, .3), [.04, -.62, -.02], { c: ['#7f9fd0', '#b4cbee'], s: [1.1, .8, .75] }); put(g, sph(.07), [-.2, 1.14, .16], { c: ['#ffe6d4', '#ffeadb'], s: [1, 1.2, .5] }); seal(g); g.rotation.z = .06; s.add(new T.HemisphereLight(0xffffff, 0xd9a98a, .85)); const l = new T.DirectionalLight(0xfff0dc, .7); l.position.set(-2, 3, 4); s.add(l); const c = new T.OrthographicCamera(-.85, .85, 1.4, -1.3, .1, 10); c.position.z = 5; const R = G3.R, pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(340, 540, false); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.render(s, c); $('hand').src = G3.canvas.toDataURL('image/png'); R.setPixelRatio(pr); G3.resize(); };

G3.app = { shelf, enter, nightRoom, get isl() { return isl; }, get state() { return state; }, make, drop };
(async () => { try { $('load').classList.add('on'); G3.resize(); await G3.loadAudioSrc(); photoHand(); if (locked()) { await nightRoom(true); } else await shelf(); G3.start(); } catch (e) { console.error(e); $('head').classList.remove('off'); $('head').querySelector('p').textContent = 'המכשיר הזה לא הצליח לפתוח את העולמות.'; } })();
})();
