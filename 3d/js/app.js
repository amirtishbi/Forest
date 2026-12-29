'use strict';
/* the way in: a dark child's room with one window. The curtain opens, and outside waits the world of this evening.
   The parent decides which worlds may appear (parents' corner); with no choice, another one comes by itself every night.
   At the end of a world: the fox asleep under the moon, until 06:00. */
(() => {
const $ = i => document.getElementById(i), q = new URLSearchParams(location.search), { V, S, CAM } = G3, EN3 = { 'מה מופיע בחלון': 'What appears in the window', 'מתחלף לבד': 'Changes by itself', 'בכל ערב מופיע בחלון עולם אחר.': 'A different world appears every evening.', 'רק העולם הזה יופיע בחלון.': 'Only this world will appear in the window.', 'בחלון יופיעו רק העולמות שבחרתם. נגיעה בווילון מחליפה ביניהם.': 'Only the worlds you chose will appear. Touching the curtain switches between them.' }, tr = s => (window.EN && EN3[s]) || (window.tr || (x => x))(s), LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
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
/** what may appear in the window: the parent's choice, or by itself another one every evening */
const PICK = 'worlds3d', picked = () => { try { return JSON.parse(LS.get(PICK) || '[]').filter(n => ALL.includes(n)); } catch (e) { return []; } };
const pool = () => { const l = picked(); return l.length ? l : [ALL[(evening * 3) % 5]]; }; let list = pool(), at = evening % list.length;
const SPOT = V(0, -1.0, 0), VIEW = () => G3.W / G3.H < 1.6 ? [[0, 1.0, 0], 31, 0, .15] : [[0, 1.1, 0], 41, 0, .15];
let isl = [], room = null, foxC = null, fox = null, state = 'boot', busy = false, mgr = null;
const make = n => { G3.setOwner(n); const w = WORLDS[n].build(); w.id = n; G3.setOwner(null); return w; };
const foxCloud = () => { foxC = new THREE.Group(); G3.scene.add(foxC); const c = PROPS.cloud(foxC, 0, -.62, 0, 1.15, 0); c.userData.still = 1; fox = CAST.fox(foxC, .1, .1, 0, 1.15); G3.tick((dt, t) => { foxC.position.y += (foxC.userData.y + Math.sin(t * .4) * .22 - foxC.position.y) * clamp(dt * 2); }); };
const drop = w => { G3.scene.remove(w.W); w.W.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); };
/* ---------- the room: hangs in front of the camera, so the window is always in the middle of every screen ---------- */
const HW = 4.05, TOP = 1.95, BOT = -2.3;
const buildRoom = () => {
  const { T, node, put, seal, colour, sprite, run, smooth } = G3; G3.setOwner('room'); const g = node(G3.cam, 0, 0, -10), w = node(g), wood = ['#6b4636', '#94694c'];
  const sh = new T.Shape(); sh.moveTo(-20, -6); sh.lineTo(20, -6); sh.lineTo(20, 6); sh.lineTo(-20, 6); const ho = new T.Path(); ho.moveTo(-HW, BOT); ho.lineTo(-HW, TOP); ho.lineTo(HW, TOP); ho.lineTo(HW, BOT); sh.holes.push(ho);
  put(w, new T.ShapeGeometry(sh), [0, 0, 0], { c: ['#2a2145', '#3b3160'] });
  const box = (a, b, c, x, y, z, col) => put(w, new T.BoxGeometry(a, b, c), [x, y, z], { c: col }), H = TOP - BOT, my = (TOP + BOT) / 2;
  for (const q of [-1, 1]) { box(.12, H, .7, q * (HW + .04), my, -.35, ['#4a3140', '#5c4050']); box(.3, H + .56, .22, q * (HW + .13), my, .08, wood); }
  box(HW * 2, .12, .7, 0, TOP + .05, -.35, ['#4a3140', '#4a3140']); box(HW * 2 + .5, .3, .22, 0, TOP + .13, .08, wood); box(HW * 2 + 1.1, .24, 1.7, 0, BOT - .1, .4, ['#7a5240', '#b58460']);
  put(w, G3.pill(.07, HW * 2 + 1.5), [0, TOP + .36, .52], { c: ['#8a6448', '#c89a6a'], r: [0, 0, Math.PI / 2] }); for (const q of [-1, 1]) put(w, G3.sph(.15), [q * (HW + .85), TOP + .36, .52], { c: ['#a87b52', '#dcb27c'] }); seal(w);
  /* two curtains, gathered to the sides or meeting in the middle */
  const cw = HW + .5, ch = TOP - BOT + .5, half = [-1, 1].map(q => { const c = new T.PlaneGeometry(cw, ch, 72, 10); c.translate(-q * cw / 2, -ch / 2, 0); const a = c.attributes.position; for (let i = 0; i < a.count; i++) { const u = Math.abs(a.getX(i)) / cw, d = -a.getY(i) / ch; a.setZ(i, Math.sin(u * Math.PI * 2 * 8 + Math.sin(d * 3) * .5) * (.07 + .07 * d)); } c.computeVertexNormals(); colour(c, '#6a3659', '#94546f'); const n = node(g, q * cw, TOP + .34, .5), m = new T.Mesh(c, G3.MAT.both); n.add(m); return n; });
  const glow = sprite(g, 0, my, .9, 9, '#ff9d5c', 0); glow.scale.set(9.5, 5.5, 1); glow.material.depthTest = false;
  const fx = CAST.fox(g, HW - 1.3, .92, BOT + .02, .74); fx.g.rotation.y = -.45;
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const R = { g, fox: fx, o: 0, set(o) { R.o = o; half.forEach(n => { n.scale.x = 1.03 + (.2 - 1.03) * o; }); } }; R.set(0);
  G3.tick((dt, t) => { half.forEach((n, i) => { n.rotation.z = Math.sin(t * .5 + i * 2) * .006; }); glow.material.opacity = (1 - R.o) * (.26 + .07 * Math.sin(t * 1.1)); if (state === 'shelf') g.position.set(Math.sin(t * .13) * .05, Math.sin(t * .17) * .04, -10); });
  R.move = (to, d) => { const a = R.o; return run(d, t => R.set(a + (to - a) * smooth(t))); }; G3.setOwner(null); return R; };
const noRoom = () => { if (!room) return; G3.cam.remove(room.g); room.g.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); room = null; G3.dropOwner(['room']); };
const label = () => { const w = isl[0]; $('names').innerHTML = ''; const b = document.createElement('b'); b.textContent = tr(WORLDS[w.id].name); b.style.opacity = 0; $('names').append(b); w.label = b; };
/** the island breathes in the air outside; its name is written under the window sill */
G3.shelfTick = () => { G3.tick((dt, t) => { const w = isl[0]; if (state !== 'shelf' || !w) return; w.W.position.set(SPOT.x, SPOT.y + Math.sin(t * .35) * .22, SPOT.z); w.W.rotation.y = Math.sin(t * .16) * .16; const u = G3.H / 6.5; w.label.style.left = G3.W / 2 + 'px'; w.label.style.top = Math.min(G3.H / 2 + 2.88 * u, G3.H - 18) + 'px'; w.label.style.opacity = open === 2 ? 1 : 0; }); };
const warm = w => { mgr = { id: w.id, a: G3.openAudio(WORLDS[w.id].audio), n: 0 }; const m = mgr; m.p = m.a.prefetch(() => { m.n++; }); };

let open = 0; // 0 the curtain is closed, 1 moving, 2 open
const shelf = async () => {
  G3.reset(); isl.forEach(drop); isl = []; noRoom(); if (foxC) G3.scene.remove(foxC); G3.origin = V(); list = pool(); at = at % list.length; G3.scene.add(G3.cam); S.night = S.nightTo = .12; S.nightRate = .02; busy = false; open = 0;
  put1(); room = buildRoom(); $('load').firstChild.style.width = '100%'; G3.shelfTick(); state = 'shelf'; S.nightTo = .3;
  G3.cut(...VIEW()); ['head', 'gear'].forEach(i => show(i, 1)); ['back', 'dev'].forEach(i => show(i, 0)); $('load').classList.remove('on'); G3.freeTouch = shelfTouch;
  if (MA.wake() === 'running') reveal(1.2); };
const put1 = () => { const w = make(list[at]); G3.setPal(w.id); S.sun = [-11, 5]; S.moon = [15, 15]; w.W.position.copy(SPOT); isl = [w]; label(); return w; };
/** the question is asked, the curtain opens slowly, and the answer stands outside */
const reveal = async (late = 0, ask = true) => { if (open) return; open = 1; const ep = G3.epoch, w = isl[0]; if (ask) setTimeout(() => MA.line(8), late * 1000); warm(w); room.fox.look = -.5; const gone = () => ep !== G3.epoch || state !== 'shelf' || !room; await G3.wait(late + (ask ? 1.6 : .2)); if (gone()) return; await room.move(1, ask ? 4.2 : 3); if (gone()) return; open = 2; MA.line(WORLDS[w.id].key); room.fox.look = .15; };
/** one touch, one meaning: a closed curtain = it opens; the window = go out through it; the curtain at the side = another world (only if the parent chose a few) */
const shelfTouch = p => { MA.wake(); if (state !== 'shelf' || busy) return; if (!open) return void reveal(); if (open < 2) return;
  const u = G3.H / 6.5, x = (p.x - G3.W / 2) / u, y = (G3.H / 2 - p.y) / u; if (Math.abs(x - (HW - 1.25)) < .6 && y < BOT + 1.35 && y > BOT - .3) { room.fox.wiggle(); MA.line('book-1', .7); return; }
  if (Math.abs(x) > HW - .75 && list.length > 1) return void change(at + 1); if (Math.abs(x) < HW + .3 && y < TOP + .3 && y > BOT - .3) enter(isl[0]); };
const change = async n => { busy = true; open = 1; const ep = G3.epoch; MA.line('book-2', .8); await room.move(0, 2.2); if (ep !== G3.epoch) return; const old = isl[0]; at = n % list.length; drop(old); G3.dropOwner([old.id]); put1(); await G3.wait(.5); open = 0; busy = false; await reveal(0, false); };

/* ---------- into a world ---------- */
const enter = async w => { if (busy) return; busy = true; const def = WORLDS[w.id]; state = 'in'; let a = null; if (mgr && mgr.id === w.id) { a = mgr.a; } else { a = G3.openAudio(def.audio); mgr = { a, n: 0 }; const m = mgr; a.prefetch(() => { m.n++; }); } const m = mgr; const ready = Promise.resolve(a.init()).catch(() => {}); // init inside the touch, so the sound may start
  MA.out(3); MA.line('book-last-2', .8); ['head', 'gear'].forEach(i => show(i, 0)); isl.forEach(x => { x.label.style.opacity = 0; }); G3.freeTouch = null; { const r = room, a = r.g.position.clone(); G3.run(3.3, t => { const e = G3.smooth(t); r.g.position.set(a.x * (1 - e), a.y * (1 - e) + .18 * e, -10 + 10.6 * e); }).then(() => { r.g.visible = false; }); } /* out through the window */ G3.setPal(w.id); S.sun = w.sun || [-17, 6]; S.moon = w.moon || [15, 15]; S.moonK = w.moonK || 1; S.nightTo = 0; S.nightRate = .05; let ok = false; ready.then(() => { ok = true; });
  const r0 = w.W.rotation.y, home = w.W.position.clone(); G3.moveOrigin(home); G3.run(3, t => { w.W.rotation.y = r0 * (1 - G3.smooth(t)); }); G3.setOwner(w.id); const hv = w.heroView(false); G3.glide(...hv, 6.5);
  $('load').firstChild.style.width = 0; const bar = G3.tick(() => { $('load').firstChild.style.width = Math.min(100, 100 * m.n / a.fileCount) + '%'; $('load').classList.toggle('on', !ok); });
  await G3.wait(3.4); noRoom(); G3.only(w.id); isl = [w]; await G3.wait(3.2); await G3.until(() => ok); bar(); $('load').classList.remove('on'); G3.audio = a; G3.pre = w.pre ? w.pre() : null; a.setPhase(0, 1); wake(); show('back', 1); if (DEV) show('dev', 1); G3.world = w; w.W.rotation.y = 0; G3.flow(w, G3.epoch); };
let wl = null; const wake = async () => { try { wl = await navigator.wakeLock.request('screen'); } catch (e) {} }; document.addEventListener('visibilitychange', () => { if (!document.hidden && state === 'in') wake(); });
const fade = (v, s) => { $('fade').style.transition = `opacity ${s}s ease-in-out`; $('fade').style.opacity = v; };
$('back').onclick = async () => { if (state !== 'in') return; state = 'out'; const a = G3.audio; if (a) a.fadeOutAll(1); fade(1, 1); show('back', 0); show('dev', 0); await new Promise(r => setTimeout(r, 1100)); if (a) { a.silent = true; clearInterval(a.timer); a.ctx && a.ctx.close().catch(() => {}); } G3.audio = null; MA.back(); await shelf(); fade(0, 1.5); };
$('skip').onclick = () => G3.skip();

/* ---------- the good-night sky ---------- */
const nightRoom = async (fast) => { state = 'night'; $('names').innerHTML = ''; LS.set(LOCK, morning()); show('back', 0); show('dev', 0); show('gear', 0); show('head', 0); if (!fast) { const a = G3.audio; if (a) a.toNightMusic(8); fade(1, 6); await G3.wait(6.2); }
  G3.reset(); isl.forEach(drop); isl = []; noRoom(); if (foxC) G3.scene.remove(foxC); G3.origin = V(); foxCloud(); foxC.userData.y = 0; foxC.position.set(-1.5, 0, 0); fox.asleep = 1; fox.awake = 0; S.night = S.nightTo = 1; S.moon = [15, 15]; G3.setPal('forest'); PROPS.cloud(foxC, -7, 3.2, -9, 1.3); PROPS.cloud(foxC, 9, -1.2, -7, 1.5); G3.cut([0, .9, 0], 12, 0, .05); $('load').classList.remove('on'); show('night', 1); fade(.28, fast ? .5 : 5);
  if (!fast) { await G3.wait(2.5); if (MA.wake()) await MA.line(7); await G3.wait(9); fade(.5, 7); } if (wl) wl.release().catch(() => {}); };
G3.onEnd = () => nightRoom(false);
{ /* parents: two fingers on the moon, three seconds */ const P = new Map(); let k = 0; const on = () => { const m = G3.project(G3.moon.getWorldPosition(V())); return [...P.values()].filter(p => Math.hypot(p[0] - m.x, p[1] - m.y) < G3.H * .3).length; };
  for (const e of ['pointerdown', 'pointermove']) addEventListener(e, v => { if (state === 'night' && (e === 'pointerdown' || P.has(v.pointerId))) P.set(v.pointerId, [v.clientX, v.clientY]); }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, v => P.delete(v.pointerId));
  setInterval(async () => { if (state !== 'night') return; if (!locked()) return unlock(); k = on() >= 2 ? k + .1 : 0; const h = $('hold'); if (k > 0) { const m = G3.project(G3.moon.getWorldPosition(V())); h.style.opacity = 1; h.style.transform = `translate(${m.x}px,${m.y}px)`; h.querySelector('.fg').style.strokeDashoffset = 100 * (1 - k / 3); } else h.style.opacity = ''; if (k >= 3) { k = 0; unlock(); } }, 100);
  const unlock = async () => { state = 'opening'; $('hold').style.opacity = ''; LS.del(LOCK); const a = G3.audio; if (a) { a.fadeOutAll(1); setTimeout(() => a.ctx && a.ctx.close().catch(() => {}), 1300); } G3.audio = null; fade(1, 1); show('night', 0); await new Promise(r => setTimeout(r, 1200)); MA.back(); await shelf(); fade(0, 1.5); }; G3.openNight = unlock; }

/* ---------- parents' corner ---------- */
{ const g = $('gear'), fg = g.querySelector('.fg'); let t0 = 0, iv = 0; const stop = e => { clearInterval(iv); iv = 0; fg.style.strokeDashoffset = 100; if (e && t0 && Date.now() - t0 < 900) { show('tip', 1); setTimeout(() => show('tip', 0), 2600); } t0 = 0; };
  g.onpointerdown = e => { e.preventDefault(); t0 = Date.now(); iv = setInterval(() => { const k = (Date.now() - t0) / 1600; fg.style.strokeDashoffset = 100 * (1 - Math.min(1, k)); if (k >= 1) { t0 = 0; stop(); $('vol').value = appVolume() * 100; show('panel', 1); } }, 40); }; g.onpointerup = g.onpointercancel = g.onpointerleave = stop; g.onkeydown = e => { if (e.key === 'Enter') show('panel', 1); };
  $('vol').oninput = e => { LS.set('appVolume', e.target.value / 100); MA.vol(); }; /* which worlds may appear in the window */
  const cur = () => picked(), paint = () => { const l = cur(); document.querySelectorAll('[data-w]').forEach(b => { const on = b.dataset.w ? l.includes(b.dataset.w) : !l.length; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); }); $('why').textContent = tr(!l.length ? 'בכל ערב מופיע בחלון עולם אחר.' : l.length === 1 ? 'רק העולם הזה יופיע בחלון.' : 'בחלון יופיעו רק העולמות שבחרתם. נגיעה בווילון מחליפה ביניהם.'); };
  document.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => { const n = b.dataset.w, l = cur(); LS.set(PICK, JSON.stringify(!n ? [] : l.includes(n) ? l.filter(x => x !== n) : ALL.filter(x => l.includes(x) || x === n))); paint(); }; }); paint();
  $('close').onclick = () => { show('panel', 0); const now = pool(); if (now.join() === list.join() || state !== 'shelf') return; const same = now.indexOf(isl[0].id); list = now; if (same >= 0) { at = same; return; } at = 0; if (!open && !busy) { drop(isl[0]); G3.dropOwner([isl[0].id]); put1(); } else { const go = () => { if (state !== 'shelf') return; if (busy || open === 1) return void setTimeout(go, 300); change(0); }; go(); } }; document.querySelectorAll('[data-l]').forEach(b => { b.classList.toggle('sel', b.dataset.l === window.LANG); b.onclick = () => window.setLang(b.dataset.l); }); }

/* the pointing hand, modelled like everyone else and photographed once */
const photoHand = () => { const { T, node, put, seal, sph, pill } = G3, s = new T.Scene(), g = node(s), a = ['#eeb184', '#ffd9b4']; put(g, sph(.5), [0, 0, 0], { c: a, s: [1, 1.05, .55] }); put(g, pill(.15, .72), [-.2, .78, .06], { c: a }); [[.07, .42, .15], [.29, .37, .14], [.47, .26, .125]].forEach(([x, y, r]) => put(g, sph(r * 1.25), [x, y, .16], { c: a, s: [.95, 1.25, 1] })); put(g, pill(.135, .3), [-.46, .12, .2], { c: a, r: [0, 0, .5] }); put(g, pill(.36, .3), [.04, -.62, -.02], { c: ['#7f9fd0', '#b4cbee'], s: [1.1, .8, .75] }); put(g, sph(.07), [-.2, 1.14, .16], { c: ['#ffe6d4', '#ffeadb'], s: [1, 1.2, .5] }); seal(g); g.rotation.z = .06; s.add(new T.HemisphereLight(0xffffff, 0xd9a98a, .85)); const l = new T.DirectionalLight(0xfff0dc, .7); l.position.set(-2, 3, 4); s.add(l); const c = new T.OrthographicCamera(-.85, .85, 1.4, -1.3, .1, 10); c.position.z = 5; const R = G3.R, pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(340, 540, false); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.render(s, c); $('hand').src = G3.canvas.toDataURL('image/png'); R.setPixelRatio(pr); G3.resize(); };

G3.app = { shelf, enter, nightRoom, noRoom, get isl() { return isl; }, get state() { return state; }, make, drop };
(async () => { try { $('load').classList.add('on'); G3.resize(); await G3.loadAudioSrc(); photoHand(); if (locked()) { await nightRoom(true); } else await shelf(); G3.start(); } catch (e) { console.error(e); $('head').classList.remove('off'); $('head').querySelector('p').textContent = 'המכשיר הזה לא הצליח לפתוח את העולמות.'; } })();
})();
