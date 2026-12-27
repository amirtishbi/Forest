'use strict';
/* the way in: three islands float in the evening sky (they take turns every night), the other two wait far behind,
   and the fox keeps watch on his cloud. At the end of a world: the fox asleep under the moon, until 06:00. */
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
const order = ALL.map((_, i) => ALL[(i + (evening * 3) % 5) % 5]); let tonight = order.slice(0, 3), far = order.slice(3);
const SPOT = [V(14.8, -.6, .5), V(0, 1.2, -7.5), V(-14.8, -.6, .5)], FAR = [V(29, 12, -40), V(-29, 12, -40)];
let isl = [], farS = [], foxC = null, fox = null, state = 'boot', pick = null, busy = false, mgr = null;
const imgs = {}; ALL.forEach(n => { imgs[n] = new THREE.TextureLoader().load(`img/${n}.webp`, t => { t.encoding = THREE.sRGBEncoding; }); });
const make = n => { G3.setOwner(n); const w = WORLDS[n].build(); w.id = n; G3.setOwner(null); return w; };
const foxCloud = () => { foxC = new THREE.Group(); G3.scene.add(foxC); const c = PROPS.cloud(foxC, 0, -.62, 0, 1.15, 0); c.userData.still = 1; fox = CAST.fox(foxC, .1, .1, 0, 1.15); G3.tick((dt, t) => { foxC.position.y += (foxC.userData.y + Math.sin(t * .4) * .22 - foxC.position.y) * clamp(dt * 2); }); };
const place = (w, i) => { w.W.position.copy(SPOT[i]); w.slot = i; w.lift = 0; };
const drop = w => { G3.scene.remove(w.W); w.W.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); };
const setFar = () => { farS.forEach(s => G3.scene.remove(s)); farS = far.map((n, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: imgs[n], transparent: true, opacity: .92, depthWrite: false })); s.position.copy(FAR[i]); s.scale.set(15, 15, 1); s.userData.n = n; G3.scene.add(s); return s; }); };
const names = () => { $('names').innerHTML = ''; isl.forEach(w => { const b = document.createElement('b'); b.textContent = tr(WORLDS[w.id].name); b.style.opacity = 0; $('names').append(b); w.label = b; }); };
G3.shelfTick = () => { G3.tick((dt, t) => { if (state !== 'shelf') return; isl.forEach((w, i) => { const on = pick === w; w.lift += ((on ? 1 : 0) - w.lift) * clamp(dt * 2.2); const s = SPOT[w.slot]; if (!w.moving) w.W.position.set(s.x * (1 - .06 * w.lift), s.y + Math.sin(t * .35 + i * 2) * .28 + w.lift * 1.5, s.z + w.lift * 2.4); w.W.rotation.y = Math.sin(t * .16 + i * 2) * .22 * (1 - w.lift * .4) - s.x * .012; const p = G3.project(w.W.position.clone().add(V(0, -4.1, 7.5))); w.label.style.left = p.x + 'px'; w.label.style.top = p.y + 'px'; w.label.style.opacity = pick && !on ? .45 : 1; }); farS.forEach((s, i) => { s.position.y = FAR[i].y + Math.sin(t * .3 + i) * .4; }); }); };

const shelf = async (first) => {
  G3.reset(); isl.forEach(drop); isl = []; if (foxC) G3.scene.remove(foxC); G3.origin = V(); G3.setPal('forest'); S.sun = [-17, 6]; S.moon = [15, 15]; S.night = S.nightTo = .1; S.nightRate = .02; pick = null; busy = false; ALL.length;
  for (let i = 0; i < 3; i++) { const w = make(tonight[i]); place(w, i); isl.push(w); $('load').firstChild.style.width = (i + 1) * 33 + '%'; await new Promise(r => setTimeout(r, 20)); }
  foxCloud(); foxC.userData.y = -5.0; foxC.position.set(0, -5, 8.5); foxC.scale.setScalar(1.25); setFar(); names(); G3.shelfTick(); state = 'shelf'; S.nightTo = .2;
  G3.cut([0, .2, 0], 50, first ? .1 : 0, .2); G3.glide([0, .2, 0], 47, 0, .13, 4); ['head', 'gear'].forEach(i => show(i, 1)); ['back', 'dev'].forEach(i => show(i, 0)); $('load').classList.remove('on'); G3.freeTouch = shelfTouch;
  if (MA.wake() === 'running') hello(); };
let greeted = false; const hello = () => { if (!greeted) { greeted = true; setTimeout(() => MA.line(8), 700); } };
const shelfTouch = p => { MA.wake(); if (state !== 'shelf' || busy) return; const first = !greeted; hello(); const v = new THREE.Vector2(p.x / G3.W * 2 - 1, 1 - p.y / G3.H * 2), rc = new THREE.Raycaster(); rc.setFromCamera(v, G3.cam); const sp = new THREE.Sphere(), hit = isl.filter(w => { sp.set(w.W.position.clone().add(V(0, .5, 0)), 8); return rc.ray.intersectsSphere(sp); }).sort((a, b) => a.W.position.distanceTo(G3.cam.position) - b.W.position.distanceTo(G3.cam.position));
  const f = G3.project(foxC.position.clone().add(V(0, 1, 0))); if (Math.hypot(f.x - p.x, f.y - p.y) < G3.H * .15) { fox.wiggle(); fox.look = Math.random() < .5 ? .6 : -.6; MA.line('lamp', .7); return; }
  const fr = farS.find(s => { const c = G3.project(s.position); return Math.hypot(c.x - p.x, c.y - p.y) < G3.H * .17; }); if (fr) return bring();
  const w = hit[0]; if (!w) { if (pick) { pick = null; show('again', 0); } return; } if (pick === w) return enter(w);
  pick = w; show('again', 1); fox.look = -w.W.position.x * .05; MA.line('book-' + (w.slot + 1), .8); if (!first) setTimeout(() => MA.line(WORLDS[w.id].key), 350); mgr = { id: w.id, a: G3.openAudio(WORLDS[w.id].audio), n: 0 }; const m = mgr; m.p = m.a.prefetch(() => { m.n++; }); };
/** the two far islands float forward and change places with two of tonight's */
const bring = async () => { busy = true; pick = null; show('again', 0); MA.line('book-last-3', .7); const old = [isl[0], isl[2]], nx = far.slice(); await G3.run(2.2, t => { const e = G3.smooth(t); old.forEach((w, i) => { w.moving = 1; w.label.style.opacity = 0; w.W.position.lerpVectors(SPOT[w.slot], FAR[i], e); w.W.scale.setScalar(1 - .5 * e); }); farS.forEach(s => { s.material.opacity = .92 * (1 - e); }); });
  old.forEach(drop); G3.dropOwner(old.map(w => w.id)); far = old.map(w => w.id); tonight = [nx[0], tonight[1], nx[1]]; const a = [make(nx[0]), make(nx[1])]; [0, 2].forEach((s, i) => { place(a[i], s); a[i].moving = 1; a[i].W.position.copy(FAR[i]); a[i].W.scale.setScalar(.5); isl[s] = a[i]; }); setFar(); farS.forEach(s => { s.material.opacity = 0; }); names();
  await G3.run(3, t => { const e = G3.smooth(t); a.forEach((w, i) => { w.W.position.lerpVectors(FAR[i], SPOT[w.slot], e); w.W.scale.setScalar(.5 + .5 * e); }); farS.forEach(s => { s.material.opacity = .92 * e; }); }); a.forEach(w => { w.moving = 0; }); busy = false; };

/* ---------- into a world ---------- */
const enter = async w => { if (busy) return; busy = true; const def = WORLDS[w.id]; state = 'in'; let a = null; if (mgr && mgr.id === w.id) { a = mgr.a; } else { a = G3.openAudio(def.audio); mgr = { a, n: 0 }; const m = mgr; a.prefetch(() => { m.n++; }); } const m = mgr; const ready = Promise.resolve(a.init()).catch(() => {}); // init inside the touch, so the sound may start
  MA.out(3); MA.line('book-last-' + (w.slot + 1), .8); ['head', 'gear', 'again'].forEach(i => show(i, 0)); isl.forEach(x => { x.label.style.opacity = 0; }); G3.freeTouch = null; G3.setPal(w.id); S.sun = w.sun || [-17, 6]; S.moon = w.moon || [15, 15]; S.moonK = w.moonK || 1; S.nightTo = 0; S.nightRate = .05; let ok = false; ready.then(() => { ok = true; });
  const r0 = w.W.rotation.y, home = w.W.position.clone(); G3.moveOrigin(home); G3.run(3, t => { w.W.rotation.y = r0 * (1 - G3.smooth(t)); }); G3.setOwner(w.id); const hv = w.heroView(false); G3.glide(...hv, 6.5);
  $('load').firstChild.style.width = 0; const bar = G3.tick(() => { $('load').firstChild.style.width = Math.min(100, 100 * m.n / a.fileCount) + '%'; $('load').classList.toggle('on', !ok); });
  await G3.wait(3.4); isl.filter(x => x !== w).forEach(drop); farS.forEach(s => G3.scene.remove(s)); G3.scene.remove(foxC); G3.only(w.id); isl = [w]; await G3.wait(3.2); await G3.until(() => ok); bar(); $('load').classList.remove('on'); G3.audio = a; G3.pre = w.pre ? w.pre() : null; a.setPhase(0, 1); wake(); show('back', 1); if (DEV) show('dev', 1); G3.world = w; w.W.rotation.y = 0; G3.flow(w, G3.epoch); };
let wl = null; const wake = async () => { try { wl = await navigator.wakeLock.request('screen'); } catch (e) {} }; document.addEventListener('visibilitychange', () => { if (!document.hidden && state === 'in') wake(); });
const fade = (v, s) => { $('fade').style.transition = `opacity ${s}s ease-in-out`; $('fade').style.opacity = v; };
$('back').onclick = async () => { if (state !== 'in') return; state = 'out'; const a = G3.audio; if (a) a.fadeOutAll(1); fade(1, 1); show('back', 0); show('dev', 0); await new Promise(r => setTimeout(r, 1100)); if (a) { a.silent = true; clearInterval(a.timer); a.ctx && a.ctx.close().catch(() => {}); } G3.audio = null; MA.back(); await shelf(); fade(0, 1.5); };
$('skip').onclick = () => G3.skip();

/* ---------- the good-night sky ---------- */
const nightRoom = async (fast) => { state = 'night'; $('names').innerHTML = ''; show('again', 0); LS.set(LOCK, morning()); show('back', 0); show('dev', 0); show('gear', 0); show('head', 0); if (!fast) { const a = G3.audio; if (a) a.toNightMusic(8); fade(1, 6); await G3.wait(6.2); }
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
(async () => { try { $('load').classList.add('on'); G3.resize(); await G3.loadAudioSrc(); photoHand(); if (locked()) { await nightRoom(true); } else await shelf(true); G3.start(); } catch (e) { console.error(e); $('head').classList.remove('off'); $('head').querySelector('p').textContent = 'המכשיר הזה לא הצליח לפתוח את העולמות.'; } })();
})();
