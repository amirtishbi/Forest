'use strict';
/* להוריד הילוך — 3D engine: painting, sky, camera, touch, sound and the evening's flow.
   Uses ../js/particles.js (clamp, lerp, ease, rand) and ../js/audio.js, unchanged, so the sound law stays one law. */
const G3 = (() => {
const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), C = h => new T.Color(h).convertSRGBToLinear();
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const smooth = t => t * t * (3 - 2 * t);
let seed = 7;
const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
const reseed = s => { seed = s; };
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- renderer ---------- */
const canvas = document.getElementById('c');
const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
R.outputEncoding = T.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 2, .1, 420);
let W = 1, H = 1;
let sharp = 1;
const resize = () => {
  W = innerWidth || 1; H = innerHeight || 1;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (W * H))) * sharp); // one fixed ceiling on pixels: tablets never choke
  R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
};
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));

/* ---------- the painted look ---------- */
const tex = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return new T.CanvasTexture(c); };
const brush = tex(256, (g, n) => {
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 1000; i++) {
    const v = 224 + rnd(31) | 0; g.strokeStyle = `rgba(${v},${v},${v},.26)`; g.lineWidth = rnd(1.5, 7); g.lineCap = 'round';
    const x = rnd(n), y = rnd(n), a = rnd(-.6, .6), l = rnd(8, 34);
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
  }
});
brush.wrapS = brush.wrapT = T.RepeatWrapping; brush.encoding = T.sRGBEncoding;
const radial = stops => tex(128, (g, n) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([p, a]) => r.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, n, n); });
const TX = { moon: tex(256, g => { const q = g.createRadialGradient(128, 128, 0, 128, 128, 58); q.addColorStop(0, '#fff'); q.addColorStop(.86, '#fbf6ea'); q.addColorStop(1, '#e6dcc4'); g.fillStyle = q; g.beginPath(); g.arc(128, 128, 57, 0, 7); g.fill(); g.globalCompositeOperation = 'source-atop'; for (const [x, y, w, a] of [[108, 108, 17, .16], [146, 122, 12, .13], [122, 150, 20, .12], [152, 152, 8, .14], [98, 138, 8, .12], [134, 92, 8, .1]]) { const k = g.createRadialGradient(x, y, 0, x, y, w); k.addColorStop(0, `rgba(150,130,120,${a * 2})`); k.addColorStop(1, 'rgba(150,130,120,0)'); g.fillStyle = k; g.beginPath(); g.arc(x, y, w, 0, 7); g.fill(); } }),
  glow: radial([[0, 1], [.25, .55], [1, 0]]), disc: radial([[0, 1], [.42, 1], [.47, .35], [1, 0]]), soft: radial([[0, .9], [.5, .5], [1, 0]]),
  // the "touch me" ring: cream with a warm brown edge, so it reads on sand and snow too
  ring: tex(256, g => { const r = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke(); }; r(26, 'rgba(120,66,34,.28)'); r(20, 'rgba(120,66,34,.4)'); r(13, '#fff0d0'); }),
  halo: radial([[0, 0], [.36, 0], [.56, .85], [.72, .45], [1, 0]]),
};
const rim = { value: new T.Color(.5, .5, .5) }, clock = { value: 0 };
/** the night's real lights: whoever shines adds itself every frame; the nearest and strongest reach the materials */
const LN = 12, LM = { list: [], L: [...Array(LN)].map(() => new T.Vector4(0, 0, 0, 1)), C: [...Array(LN)].map(() => new T.Color(0, 0, 0)), n: { value: 0 }, add(p, r, col, i, flat = 0) { if (i > .01) LM.list.push({ p: p.clone(), r, c: col.isColor ? col : (LM.k[col] = LM.k[col] || C(col)), i, flat }); }, k: {},
  /* the lights as this camera sees them (the lake's mirror has a camera of its own) */
  aim(c) { const v = new T.Vector3(); LM.list.forEach(l => { l.s = l.i * l.r / (4 + l.p.distanceTo(cam.position)); }); LM.list.sort((a, b) => b.s - a.s); const n = Math.min(LN, LM.list.length); LM.n.value = n; for (let i = 0; i < n; i++) { const l = LM.list[i]; v.copy(l.p).applyMatrix4(c.matrixWorldInverse); LM.L[i].set(v.x, v.y, v.z, l.r); LM.C[i].copy(l.c).multiplyScalar(l.i); } } };
const velvet = (m, extra) => { m.customProgramCacheKey = () => 'velvet' + (extra ? extra.toString() : ''); m.onBeforeCompile = s => { s.uniforms.uRim = rim; s.uniforms.uL = { value: LM.L }; s.uniforms.uLc = { value: LM.C }; s.uniforms.uLn = LM.n;
  s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uRim; uniform vec4 uL[' + LN + ']; uniform vec3 uLc[' + LN + ']; uniform int uLn;\nvoid main() {')
    .replace('gl_FragColor = vec4( outgoingLight', 'float rimK = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.4); outgoingLight += (diffuseColor.rgb * .8 + .04) * rimK * uRim;\nvec3 pool = vec3(0.); for (int i = 0; i < ' + LN + '; i++) { if (i >= uLn) break; vec3 lv = uL[i].xyz + vViewPosition; float ld = length(lv), lf = clamp(1. - ld / uL[i].w, 0., 1.); pool += uLc[i] * lf * lf * (.35 + .65 * lf) * (.34 + .66 * max(dot(normal, lv / max(ld, .001)), 0.)); } pool /= 1. + 1.05 * max(max(pool.r, pool.g), pool.b); outgoingLight += (diffuseColor.rgb + .015) * pool;\ngl_FragColor = vec4( outgoingLight');
  if (extra) extra(s); }; return m; };
const std = o => new T.MeshStandardMaterial(Object.assign({ vertexColors: true, map: brush, roughness: 1, metalness: 0 }, o));
const MAT = {
  base: velvet(std()), both: velvet(std({ side: T.DoubleSide })), sail: (() => { const m = velvet(std({ side: T.DoubleSide })); m.emissive = C('#8a7460'); m.emissiveIntensity = .55; return m; })(), gloss: std({ map: null, roughness: .22 }),
  // seasons: a second colour set (autumn) and snow that settles on everything that faces up
  season: (() => { const u = { uAut: { value: 0 }, uSnow: { value: 0 }, uCap: { value: 0 } }; const m = velvet(std(), s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 aC2; uniform float uAut; varying vec3 vN2; varying vec3 vP2;\nvoid main() {').replace('#include <color_vertex>', 'vColor.xyz = mix(color.xyz, aC2, uAut); vN2 = normal; vP2 = position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vN2; varying vec3 vP2; uniform float uSnow, uCap;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
      float nz = (sin(vP2.x*1.3+vP2.y+1.7*sin(vP2.z*.9))*.5+sin(vP2.z*2.9-vP2.x*2.2)*.3+sin(vP2.x*5.1+vP2.z*4.3)*.2)*.5+.5;
      float sn = smoothstep(.12, .5, normalize(vN2).y - nz*.22) * smoothstep(nz*.75, nz*.75+.25, uSnow);
      sn = max(sn, uCap * smoothstep(3.9, 4.3, vP2.y + nz*.9 - .45) * (1. - smoothstep(1.5, 2.3, length(vP2.xz - vec2(-.2,-4.7)))));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,1.), sn);`); }); m.userData.u = u; return m; })(),
};
/** an animal's own skin: at night a soft warm light rests on it, strongest on the face (lit: how much, 1 = usual) */
const skin = (gain, side) => { const u = { uLit: { value: 0 } }, m = velvet(std(side ? { side: T.DoubleSide } : {}), s => { s.uniforms.uLit = u.uLit; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit;').replace('float rimK', 'vec3 fL = normalize(vec3(-.3, .45, .85)); float fK = max(dot(normal, fL), 0.); outgoingLight += diffuseColor.rgb * vec3(1., .82, .62) * uLit * (.12 + .88 * fK * fK);\nfloat rimK'); }); m.userData.lit = v => { u.uLit.value = v * gain; }; return m; };
const glowing = (col, side) => { const m = velvet(std(side ? { side: T.DoubleSide } : {})); m.emissive = C(col); m.emissiveIntensity = 0; return m; };

/* ---------- modelling: parts are painted, placed and merged into one mesh per moving joint ---------- */
const lumpy = (g, amt, f = 1.7, s = 0) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + amt * (Math.sin(x * f + s) * Math.cos(z * f * 1.1 + s * 2) + Math.sin(y * f * 1.3 + s * 3) * .7); p.setXYZ(i, x * n, y * n, z * n); } g.computeVertexNormals(); return g; };
const colour = (g, a, b, name = 'color') => { g.computeBoundingBox(); const p = g.attributes.position, k = new Float32Array(p.count * 3), A = C(a), B = C(b || a), c = new T.Color(), lo = g.boundingBox.min.y, hi = g.boundingBox.max.y + 1e-4;
  for (let i = 0; i < p.count; i++) c.copy(A).lerp(B, ss(lo, hi, p.getY(i))).toArray(k, i * 3); g.setAttribute(name, new T.BufferAttribute(k, 3)); return g; };
const node = (par, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.userData.parts = []; if (par) par.add(g); return g; };
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler();
/** put(joint, geometry, [x,y,z], { c:[bottom, top], c2:[…autumn], r:[…], s, m:'base' }) */
const put = (n, g, p = [0, 0, 0], o = {}) => {
  const s = o.s === undefined ? 1 : o.s, sc = Array.isArray(s) ? V(...s) : V(s, s, s);
  _m.compose(V(...p), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), sc); g.applyMatrix4(_m);
  if (o.c) colour(g, o.c[0], o.c[1]); if (o.c2) colour(g, o.c2[0], o.c2[1], 'aC2');
  n.userData.parts.push([g, o.m || 'base', o.shadow !== false]); return g;
};
const merge = list => {
  const L = list.map(g => g.index ? g.toNonIndexed() : g), n = L.reduce((a, g) => a + g.attributes.position.count, 0), out = new T.BufferGeometry();
  for (const [k, sz] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aC2', 3]]) {
    if (k === 'aC2' && !L.some(g => g.attributes.aC2)) continue;
    const a = new Float32Array(n * sz); let o = 0;
    for (const g of L) { const s = g.attributes[k] || (k === 'aC2' ? g.attributes.color : null); if (s) a.set(s.array, o); o += g.attributes.position.count * sz; }
    out.setAttribute(k, new T.BufferAttribute(a, sz));
  }
  list.forEach(g => g.dispose()); return out;
};
const seal = (n, mats = {}) => {
  const by = new Map();
  for (const [g, m, sh] of n.userData.parts || []) { const k = m + (sh ? 1 : 0); if (!by.has(k)) by.set(k, [m, sh, []]); by.get(k)[2].push(g); }
  n.userData.parts = [];
  for (const c of [...n.children]) if (c.isGroup) seal(c, mats);
  for (const [m, sh, L] of by.values()) { const me = new T.Mesh(merge(L), mats[m] || MAT[m]); me.castShadow = sh; me.receiveShadow = m !== 'gloss'; n.add(me); }
  return n;
};
const sph = (r = 1, w = 18, h = 12) => new T.SphereGeometry(r, w, h);
const blob = (r = 1, amt = .06, s = 0) => lumpy(new T.SphereGeometry(r, 22, 16), amt, 1.7 / r, s);
const cyl = (a, b, h, n = 14, open) => new T.CylinderGeometry(a, b, h, n, 1, !!open);
const cone = (r, h, n = 14) => new T.ConeGeometry(r, h, n, 1);
const tor = (r, t, a = 7, b = 26, arc = Math.PI * 2) => new T.TorusGeometry(r, t, a, b, arc);
const lathe = (pts, n = 30) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
const pill = (r, h, n = 14) => { const p = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; p.push([Math.max(.001, Math.cos(a) * r), -h / 2 + Math.sin(a) * r]); } for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push([Math.max(.001, Math.cos(a) * r), h / 2 + Math.sin(a) * r]); } return lathe(p, n); };
const sprite = (par, x, y, z, size, col, op = 0, t = 'glow', add = true) => { const s = new T.Sprite(new T.SpriteMaterial({ map: TX[t], color: C(col), transparent: true, opacity: op, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending })); s.position.set(x, y, z); s.scale.setScalar(size); if (par) par.add(s); return s; };

/* ---------- time: everything runs on one clock that steps, so it can be tested frame by frame ---------- */
let time = 0, anims = [], ticks = [], untils = [], epoch = 0;
const run = (d, f) => new Promise(ok => anims.push({ t: 0, d: Math.max(d, .001), f, ok }));
const wait = s => run(s, () => {});
const until = f => new Promise(ok => untils.push({ f, ok }));
let owner = null; // whose clockwork this is: only the world on screen keeps running
const tick = f => { const e = { f, own: owner }; ticks.push(e); return () => { const i = ticks.indexOf(e); if (i >= 0) ticks.splice(i, 1); }; };

/* ---------- sky ---------- */
const skyU = { top: { value: new T.Color() }, mid: { value: new T.Color() }, bot: { value: new T.Color() } };
const dome = new T.Mesh(new T.SphereGeometry(200, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 p;uniform vec3 top,mid,bot;void main(){vec3 c=mix(mid,top,smoothstep(.0,.55,p.y));c=mix(bot,c,smoothstep(-.45,.06,p.y));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/170.;gl_FragColor=linearToOutputTexel(vec4(c,1.));}' }));
dome.frustumCulled = false; scene.add(dome);
const starPts = (() => { const p = new Float32Array(1260); for (let i = 0; i < 420; i++) { const a = rnd(6.28), y = rnd(-.1, .95), q = Math.sqrt(1 - y * y); p.set([Math.cos(a) * q * 180, y * 180, Math.sin(a) * q * 180], i * 3); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const o = new T.Points(g, new T.PointsMaterial({ size: 1.9, map: TX.glow, color: 0xfff3d6, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); o.frustumCulled = false; scene.add(o); return o; })();
const sky = new T.Group(); scene.add(sky);
const sun = sprite(sky, -17, 5, -48, 16, '#ffb067', 1, 'disc'), sunHalo = sprite(sky, -17, 5, -49, 60, '#ff8a4c', .4);
const moon = sprite(sky, 15, -20, -48, 12, '#f3dfae', 1, 'moon', false), moonHalo = sprite(sky, 15, -20, -49, 40, '#9fb6ff', .3);
const hemi = new T.HemisphereLight(), key = new T.DirectionalLight(); scene.add(hemi, key, key.target);
key.castShadow = true; key.shadow.mapSize.set(1536, 1536); Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 }); key.shadow.bias = -.0006; key.shadow.normalBias = .08;
const PAL = {
  forest: [['#6f6fb5', '#ffb68c', '#e98f8c'], ['#3d3c80', '#a878ab', '#6b558f'], ['#080c2a', '#1c2a66', '#121a44']],
  sea: [['#6b86c4', '#ffc49a', '#f0a08e'], ['#43408a', '#b583b0', '#6d5a96'], ['#070d2e', '#1a3069', '#10204c']],
  snow: [['#8a8fd0', '#ffc3cf', '#d9a5c9'], ['#4a4a96', '#b592c9', '#7a6aa8'], ['#0a0f33', '#253677', '#172350']],
  mountain: [['#6fa0c9', '#ffd3a0', '#eab08c'], ['#5a4c86', '#d8907c', '#8a5f80'], ['#0a0f30', '#24346c', '#161f48']],
  lake: [['#7a9cc6', '#ffcfa8', '#dca79a'], ['#44447f', '#a98ab4', '#5f5a90'], ['#080f30', '#1b3263', '#102146']],
};
const LIGHT = [{ hs: '#ffe6d8', hg: '#ab8378', hi: .74, kc: '#ffc690', ki: 1.1, r: .55 }, { hs: '#d2c4f4', hg: '#75648e', hi: .76, kc: '#e6b3cb', ki: .7, r: .5 }, { hs: '#8fa8f4', hg: '#3d4a92', hi: .3, kc: '#a9c0ff', ki: .25, r: .4 }].map(k => { for (const n in k) if (typeof k[n] === 'string') k[n] = C(k[n]); return k; });
const S = { sun: [-17, 6], moon: [15, 15], moonK: 1, night: 0, nightTo: 0, nightRate: .05, pal: Object.values(PAL.forest).map(a => a.map(C)), palTo: null };
const vig = document.getElementById('vig');
const setPal = n => { S.dark = { snow: .74, mountain: .72 }[n] || 1; S.white = n === 'snow' || n === 'mountain'; /* white snow needs a deeper night */ S.palTo = PAL[n].map(a => a.map(C)); };
const lightSky = dt => {
  if (S.palTo) S.pal.forEach((a, i) => a.forEach((c, j) => c.lerp(S.palTo[i][j], clamp(dt * .9))));
  S.night += clamp(S.nightTo - S.night, -dt * S.nightRate, dt * S.nightRate);
  const n = S.night, x = n * 2, i = x < 1 ? 0 : 1, f = smooth(clamp(x - i)), a = LIGHT[i], b = LIGHT[i + 1];
  ['top', 'mid', 'bot'].forEach((k, j) => skyU[k].value.copy(S.pal[i][j]).lerp(S.pal[i + 1][j], f));
  hemi.color.copy(a.hs).lerp(b.hs, f); hemi.groundColor.copy(a.hg).lerp(b.hg, f); const dk = lerp(1, S.dark || 1, ss(.45, 1, n)); hemi.intensity = lerp(a.hi, b.hi, f) * dk;
  key.color.copy(a.kc).lerp(b.kc, f); key.intensity = lerp(a.ki, b.ki, f) * dk; rim.value.copy(skyU.mid.value).multiplyScalar(lerp(a.r, b.r, f)).addScalar(.12);
  starPts.material.opacity = ss(.5, 1, n); const vo = (ss(.4, 1, n) * .8).toFixed(2); if (vig && vig.dataset.o !== vo) { vig.dataset.o = vo; vig.style.opacity = vo; }
  sun.position.x = sunHalo.position.x = S.sun[0]; moon.position.x = moonHalo.position.x = S.moon[0]; moon.scale.setScalar(12 * S.moonK);  moonHalo.material.opacity = .2; sun.position.y = sunHalo.position.y = lerp(S.sun[1], -26, ss(0, .55, n)); sunHalo.material.opacity = .4 * (1 - ss(.2, .6, n));
  moon.position.y = moonHalo.position.y = lerp(-24, S.moon[1], ss(.45, .95, n)); moon.visible = moonHalo.visible = n > .4; sun.visible = sunHalo.visible = n < .6;
  const m = ss(.4, .7, n); key.position.copy(sky.position).add(V(lerp(-13, 10, m), lerp(14, 19, m), lerp(10, 9, m))); key.target.position.copy(sky.position);
};

/* ---------- camera: slow, soft, always arriving ---------- */
const CAM = { at: V(), w: 40, yaw: 0, pitch: .25, fov: 36 }, vel = { x: 0, y: 0, z: 0, w: 0, yaw: 0, pitch: 0, fov: 0 }, to = { x: 0, y: 0, z: 0, w: 40, yaw: 0, pitch: .25, fov: 36 };
let far = 0, camT = 1.7, camTween = null, camPath = null, origin = V();
const TAN = Math.tan(18 * Math.PI / 180), perW = () => Math.max(1 / (2 * TAN * Math.max(W / H, .6)), .27 / TAN), lens = w => (typeof w === 'object' && w.fov) || 36;
/** a shot's size is a width in world units, or { d } = an exact distance (when the height of things in the frame matters most: moon above, moon below) */
const size = w => typeof w === 'object' ? w.d / perW() : w;
const damp = (c, t, k, dt) => { const o = 2 / camT, x = o * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), d = c - t, m = (vel[k] + o * d) * dt; vel[k] = (vel[k] - o * m) * e; return t + (d + m) * e; };
/** view([x,y,z], width in world units, yaw, pitch) in the island's own coordinates */
const view = (at, w0, yaw = 0, pitch = .28, t = 1.6) => { const w = size(w0); camTween = camPath = null; camT = t * (1 + .5 * ss(.3, 1, S.night)); /* slower as the night comes */ Object.assign(to, { x: at[0], y: at[1], z: at[2], w, yaw, pitch, fov: lens(w0) }); };
const glide = (at, w0, yaw, pitch, sec) => { const w = size(w0); camPath = null; const a = { x: CAM.at.x, y: CAM.at.y, z: CAM.at.z, w: CAM.w, yaw: CAM.yaw, pitch: CAM.pitch, fov: CAM.fov }; Object.assign(to, { x: at[0], y: at[1], z: at[2], w, yaw, pitch, fov: lens(w0) }); for (const k in vel) vel[k] = 0; camTween = { a, t: 0, d: sec }; return camTween; };
const cut = (at, w0, yaw = 0, pitch = .28) => { const w = size(w0); view(at, w, yaw, pitch); CAM.at.set(...at); Object.assign(CAM, { w, yaw, pitch, fov: lens(w0) }); for (const k in vel) vel[k] = 0; };
/** one travelling shot through several views: [[seconds, view], …] — never stops on the way, lands softly */
const travel = keys => { for (const k in vel) vel[k] = 0; camTween = null; camPath = { t: 0, K: [[0, [CAM.at.x, CAM.at.y, CAM.at.z, Math.log(CAM.w), CAM.yaw, CAM.pitch, CAM.fov]], ...keys.map(([t, v]) => [t, [...v[0], Math.log(size(v[1])), v[2] || 0, v[3] === undefined ? .28 : v[3], lens(v[1])]])] }; };
const pathAt = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], h = t1 - t0, u = clamp((t - t0) / h), u2 = u * u, u3 = u2 * u, sl = (j, c) => { if (j === 0 || j === K.length - 1) return 0; const p = (K[j][1][c] - K[j - 1][1][c]) / (K[j][0] - K[j - 1][0]), n = (K[j + 1][1][c] - K[j][1][c]) / (K[j + 1][0] - K[j][0]); return p * n <= 0 ? 0 : 2 * p * n / (p + n); }; return a.map((_, c) => (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * sl(i, c) + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * sl(i + 1, c)); };
const moveCam = dt => {
  if (camPath) { const q = camPath; q.t += dt; const v = pathAt(q.K, q.t); CAM.at.set(v[0], v[1], v[2]); CAM.w = Math.exp(v[3]); CAM.yaw = v[4]; CAM.pitch = v[5]; CAM.fov = v[6]; Object.assign(to, { x: v[0], y: v[1], z: v[2], w: CAM.w, yaw: v[4], pitch: v[5], fov: v[6] }); if (q.t >= q.K[q.K.length - 1][0]) camPath = null; }
  else if (camTween) { const q = camTween; q.t += dt; const k = clamp(q.t / q.d), e = k * k * k * (k * (k * 6 - 15) + 10); CAM.at.set(lerp(q.a.x, to.x, e), lerp(q.a.y, to.y, e), lerp(q.a.z, to.z, e)); CAM.w = Math.exp(lerp(Math.log(q.a.w), Math.log(to.w), e)); CAM.yaw = lerp(q.a.yaw, to.yaw, e); CAM.pitch = lerp(q.a.pitch, to.pitch, e); CAM.fov = lerp(q.a.fov, to.fov, e); if (k >= 1) camTween = null; }
  else if (dt > 0) { CAM.at.set(damp(CAM.at.x, to.x, 'x', dt), damp(CAM.at.y, to.y, 'y', dt), damp(CAM.at.z, to.z, 'z', dt)); CAM.w = damp(CAM.w, to.w, 'w', dt); CAM.yaw = damp(CAM.yaw, to.yaw, 'yaw', dt); CAM.pitch = damp(CAM.pitch, to.pitch, 'pitch', dt); CAM.fov = damp(CAM.fov, to.fov, 'fov', dt); }
  /* a long move steps back and rises a little, so it never brushes past somebody's face */
  const gap = camTween || camPath ? 0 : clamp((Math.hypot(CAM.at.x - to.x, CAM.at.z - to.z) / Math.max(4, to.w) - .3) * .8, 0, .4); far += (gap - far) * clamp(dt * 2.2);
  if (Math.abs(cam.fov - CAM.fov) > .001) { cam.fov = CAM.fov; cam.updateProjectionMatrix(); } const d = CAM.w * perW() * (1 + far);
  const y = CAM.yaw + (calmMotion ? 0 : Math.sin(time * .13) * .03), p = CAM.pitch + (calmMotion ? 0 : Math.sin(time * .097) * .012) + far * .22, L = CAM.at.clone().add(origin);
  cam.position.set(L.x + Math.sin(y) * Math.cos(p) * d, L.y + Math.sin(p) * d, L.z + Math.cos(y) * Math.cos(p) * d); cam.lookAt(L); cam.updateMatrixWorld();
  dome.position.copy(cam.position); starPts.position.copy(cam.position); sky.position.lerp(origin, clamp(dt * 1.2));
};

/* ---------- marks, hand, light ribbon ---------- */
const MARKS = [0, 1].map(() => { const o = { ring: sprite(scene, 0, 0, 0, 1, '#ffffff', 0, 'ring', false), rip: sprite(scene, 0, 0, 0, 1, '#ffffff', 0, 'ring', false), halo: sprite(scene, 0, 0, 0, 1, '#ffc478', 0, 'halo', false) }; for (const k in o) { o[k].material.depthTest = false; o[k].renderOrder = 20; } return o; });
const holdUI = document.getElementById('hold'), holdFg = holdUI.querySelector('.fg'), hand = document.getElementById('hand');
const project = p => { const v = p.clone().project(cam); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, z: v.z }; };
const unit = p => p.distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360) * 2; // world size of the full screen height at p
const wp = f => f.o ? f.o.localToWorld((f.off || V()).clone()) : f.p.clone().add(origin);
let focus = [], focusAt = 0, task = null, grab = null, idle = 0, holdK = -1, holdP = null;
/** focus items: { o, off } or { p } (island coordinates), r = size of the ring relative to the screen height, weak */
const setFocus = (list, hint) => { focus = list; focusAt = time; idle = 0; focus.hint = hint; };
const drawMarks = dt => {
  MARKS.forEach((m, i) => { const f = focus[i];
    if (!f || f.ghost) { for (const k in m) m[k].material.opacity *= Math.exp(-dt * 5); return; }
    const p = wp(f), u = unit(p) * (f.r || .2), a = clamp((time - focusAt) / 1.2) * (f.weak ? .5 : 1), b = .5 + .5 * Math.sin(time * 1.57), q = (time / 3.2) % 1, rk = Math.sin(Math.PI * q) * (1 - q * .4);
    for (const k in m) m[k].position.copy(p);
    m.ring.scale.setScalar(u * (1.02 + .05 * b)); m.ring.material.opacity = a * (.78 + .2 * b);
    m.rip.scale.setScalar(u * (1.05 + q * .65)); m.rip.material.opacity = a * .55 * rk;
    m.halo.scale.setScalar(u * (1.9 + .12 * b)); m.halo.material.opacity = a * (.3 + .16 * b); });
};
const drawHand = dt => {
  const h = focus.hint; idle += dt; const on = !!h && !grab && time - focusAt > 1.5 && idle > 3; hand.classList.toggle('on', on); if (!h || !on) return;
  const c = (time - focusAt) % (h.t || 3.4) / (h.t || 3.4); let p, press = 0;
  if (h.path) { const k = smooth(clamp((c - .12) / .68)), P = h.path(), i = Math.min(P.length - 1.001, k * (P.length - 1)), j = i | 0; p = project(P[j].clone().lerp(P[j + 1], i - j)); press = c > .06 && c < .84 ? 1 : 0; hand.style.opacity = Math.min(1, Math.sin(Math.PI * c) * 3); }
  else if (h.stroke) { const k = .5 - .5 * Math.cos(c * TAU); p = { x: W * lerp(.33, .67, k), y: H * (h.stroke === true ? .45 : h.stroke) - Math.sin(k * Math.PI) * H * .05 }; press = 1; hand.style.opacity = 1; }
  else { p = project(wp(focus[0])); if (h.hold) { press = 1; } else press = c > .4 && c < .62 ? 1 : 0; hand.style.opacity = 1; }
  hand.style.transform = `translate(${p.x}px,${p.y}px) scale(${press ? .92 : 1})`;
};
const drawHold = () => { const on = holdK >= 0; holdUI.classList.toggle('on', on); if (!on) return; const p = holdP ? project(wp(holdP)) : { x: W / 2, y: H * .5 }; const r = H * .17; holdUI.style.transform = `translate(${clamp(p.x, r, W - r)}px,${clamp(p.y, r, H - r)}px)`; holdFg.style.strokeDashoffset = 100 * (1 - holdK); };
const ribbon = (() => { const n = 90, dots = [...Array(n)].map(() => { const s = sprite(scene, 0, 0, 0, .9, '#ffd58a', 0); s.material.depthTest = false; s.renderOrder = 15; s.visible = false; return s; }); let used = 0;
  return { clear() { used = 0; dots.forEach(d => { d.visible = false; }); }, add(p) { const d = dots[used++ % n]; d.position.copy(p); d.visible = true; d.userData.a = 1; d.material.opacity = .55; d.scale.setScalar(unit(p) * .085); }, tick(dt, from) { dots.forEach(d => { if (!d.visible) return; if (from && d.position.distanceTo(from) < .9) d.userData.a = Math.min(d.userData.a, .99); if (d.userData.a < 1) { d.userData.a -= dt * 1.1; d.material.opacity = .55 * Math.max(0, d.userData.a); if (d.userData.a <= 0) d.visible = false; } }); }, fade() { dots.forEach(d => { d.userData.a = Math.min(d.userData.a || 0, .99); }); }, from: null };
})();
/* sparkles: one pool of soft lights that drift up */
const SPK = (() => { const n = 160, p = new Float32Array(n * 3).fill(-999), c = new Float32Array(n * 3), L = [...Array(n)].map(() => ({ t: 9, d: 1 })), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); const o = new T.Points(g, new T.PointsMaterial({ size: .34, map: TX.glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); o.frustumCulled = false; scene.add(o); let k = 0;
  return { at(pos, m = 10, col = '#ffe2a8', r = .5, up = .5) { const cc = C(col); for (let i = 0; i < m; i++) { const j = k++ % n; Object.assign(L[j], { t: 0, d: 1.4 + Math.random() * 1.4, x: pos.x + rand(-r, r), y: pos.y + rand(-r, r) * .6, z: pos.z + rand(-r, r), v: up * rand(.5, 1.3), s: rand(0, 6), c: cc }); } },
    tick(dt) { L.forEach((q, i) => { if (q.t > q.d) return; q.t += dt; const a = Math.max(0, Math.sin(Math.PI * Math.min(1, q.t / q.d))); p[i * 3] = q.x + Math.sin(q.t * 1.5 + q.s) * .12; p[i * 3 + 1] = q.y + q.v * q.t; p[i * 3 + 2] = q.z; c[i * 3] = q.c.r * a; c[i * 3 + 1] = q.c.g * a; c[i * 3 + 2] = q.c.b * a; }); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } };
})();

/* ---------- touch ---------- */
let fingers = 0, pid = null, freeTouch = null, last2 = null;
const pt = e => ({ x: e.clientX, y: e.clientY, time: performance.now() });
const near = (f, p, k = 1) => { const q = project(wp(f)); return Math.hypot(q.x - p.x, q.y - p.y) < Math.max(170 / 900, (f.r || .2) * .95) * H * k; };
const ray = new T.Raycaster(), plane = new T.Plane();
const cast3 = p => { ray.setFromCamera({ x: p.x / W * 2 - 1, y: 1 - p.y / H * 2 }, cam); return ray; };
/** the finger on a horizontal plane at height y (world) */
const onGround = (p, y) => { const r = cast3(p).ray, o = V(); plane.set(V(0, 1, 0), -(y + origin.y)); if (!r.intersectPlane(plane, o)) return null; return o.sub(origin); };
const facing = (p, q) => { const r = cast3(p).ray, o = V(), n = cam.getWorldDirection(V()).negate(); plane.setFromNormalAndCoplanarPoint(n, q); return r.intersectPlane(plane, o) ? o : q; };
canvas.addEventListener('pointerdown', e => { fingers++; if (audio) audio.resume(); if (pid !== null) return; pid = e.pointerId; try { canvas.setPointerCapture(pid); } catch (_) {} const p = pt(e); last2 = p; e.preventDefault(); press(p); });
const press = p => { if (task && task.down && task.down(p)) { grab = task; idle = 0; return; } if (freeTouch) freeTouch(p); };
canvas.addEventListener('pointermove', e => { if (e.pointerId === pid) last2 = pt(e); if (e.pointerId === pid && grab && grab.move) { idle = 0; grab.move(pt(e)); } });
const lift = e => { fingers = Math.max(0, fingers - 1); if (e.pointerId !== pid) return; pid = null; if (grab && grab.up) grab.up(pt(e)); grab = null; };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- sound: the same AudioManager as the painted worlds, opened per world ---------- */
let audio = null, audioSrc = null;
window.appVolume = () => { try { const v = parseFloat(localStorage.getItem('appVolume')); return isFinite(v) ? clamp(v) : 1; } catch (e) { return 1; } };
const loadAudioSrc = () => fetch('../js/audio.js').then(r => r.text()).then(t => { audioSrc = t; });
const openAudio = cfg => { const src = audioSrc;
  const shim = { WORLD: cfg, LANG: window.LANG, appVolume: window.appVolume, AudioContext: window.AudioContext, webkitAudioContext: window.webkitAudioContext, OfflineAudioContext: window.OfflineAudioContext, webkitOfflineAudioContext: window.webkitOfflineAudioContext };
  return new (new Function('window', src + '\nreturn AudioManager;')(shim))(); };
const play = (n, i = 0, g = 1, k) => audio && audio.play(n, i, g, k);

/* ---------- the evening ---------- */
let narrUntil = 0, voiceEnd = 0, LEN = null; // LEN: test clock (line lengths without sound)
/* the director: what a line speaks about is what the child sees while it is spoken.
   world.shots[n] = one view, or [[seconds into the line, view], …]
   world.cues[n] = [[seconds into the line, fn], …]: what happens exactly when the words say it. */
let shotN = 0, shotAt = -1; const direct = (n, delay) => { const ep = epoch; ((cur && cur.cues && cur.cues[n]) || []).forEach(([t, f]) => wait(Math.max(.01, delay + t)).then(() => { if (ep === epoch) f(); })); const s = cur && cur.shots && cur.shots[n]; if (!s) return; const my = shotN, st = time + delay, L = typeof s[0][0] === 'number' && Array.isArray(s[0][1]) ? s : [[0, s]]; L.forEach(([t, v]) => wait(Math.max(.01, delay + t - .5)).then(() => { if (my === shotN && st >= shotAt) { shotAt = st; view(...v); } })); };
const say = (n, mode = 'soft') => {
  let v = audio && audio.ready && !audio.silent ? audio.narrate(n, mode) : 0;
  if (!v && LEN) v = Math.max(0, voiceEnd - time + .7) + (mode === 'big' ? 2.2 : .4) + (LEN[n] || 0);
  const dur = (audio && audio.narr && audio.narr[n] && audio.narr[n].duration) || (LEN && LEN[n]) || 0; direct(n, Math.max(0, v - dur));
  voiceEnd = Math.max(voiceEnd, time + v); log.push([+time.toFixed(1), n, mode]);
  narrUntil = Math.max(narrUntil, time + (!v ? 0 : mode === 'prompt' ? Math.max(v * .55, v - 1.5) : v + 1.2)); return v;
};
const log = [];
const setTask = t => { task = t; if (audio) audio.taskOn = !!t; if (!t) { focus = []; grab = null; holdK = -1; } };
const GAP = 2.5;
/** a held moment: nothing new is said, nothing asks to be touched, the music leans back and the camera breathes in.
    Whatever just happened gets its time; a touch only wakes a little light. */
const rest = async (sec, v) => { setFocus([], null); if (audio && audio.duck) { const g = audio.duck.gain, now = audio.ctx.currentTime; if (sec >= 5) { g.cancelScheduledValues(now); g.setTargetAtTime(.45, now, 1.2); g.setTargetAtTime(1, now + sec - 1, 1.6); } }
  if (v) glide(v[0], v[1], v[2] || 0, v[3] === undefined ? .28 : v[3], sec + 1.5); else if (sec >= 4 && !camTween && !camPath) glide([to.x, to.y, to.z], to.w * .93, to.yaw + .035, to.pitch, sec + 2); await wait(sec); };
const hit1 = (f, act, hint = {}) => new Promise(ok => { setFocus([].concat(f), hint); setTask({ down(p) { if (!focus.some(x => near(x, p))) return false; act && act(p); setTask(null); ok(); return true; }, force() { act && act(); setTask(null); ok(); } }); });
/** the dream: one slow drifting shot, wide enough to hold everyone the line names. list = [[second in the line, view], …].
    It never hurries from one to the next: whoever is named is lit a little more (world.names), and the camera just floats. */
const passBy = list => list.map(([s, v]) => [s + 2.2, v]);
/** a row of the same thing: one glows, is touched, answers; then the next */
const row = async (items, o) => { for (let i = 0; i < items.length; i++) { await until(() => time >= narrUntil); /* never ask for a touch while the words are still explaining */ const f = typeof items[i] === 'function' ? items[i]() : items[i]; if (o.look) o.look(i); await hit1(f); play(o.sfx, i, o.gain || 1); const w = wp([].concat(f)[0]); if (o.spark !== false) SPK.at(w, 8, o.col || '#ffe2a8', .4); const done = o.act(i); if (o.mid && i === o.mid[0]) wait(o.mid[2] || 1.5).then(() => say(o.mid[1], 'prompt')); if (o.wait || (o.last && i === items.length - 1)) await done; if (i < items.length - 1) await wait(GAP * (1 + .3 * ss(.6, 1, S.night))); } };
/** show the way: the child draws a path of light, any try is enough, the animal walks it by itself */
const guide = (ch, target, o = {}) => new Promise(ok => {
  const home = ch.g, off = V(0, o.up === undefined ? .5 : o.up, 0), y = o.y === undefined ? home.position.y : o.y, goal = { p: target.clone(), r: o.r || .24, weak: true }; let pts = null, last = null;
  setFocus([{ o: home, off, r: o.r0 || .22 }, goal], { t: 4.2, path: () => { const a = home.position.clone().add(off).add(origin), b = target.clone().add(origin), m = a.clone().lerp(b, .5); m.y += .4; return [a, m, b]; } });
  const send = () => { setTask(null); let P = [home.position.clone()]; if (pts && pts.length > 3) { const L = pts[pts.length - 1]; if (L.distanceTo(home.position) > home.position.distanceTo(target) * .45) P = P.concat(pts.filter((_, i) => i % 5 === 4)); } P.push(target.clone()); ribbon.from = ch.g; ok(Promise.resolve(o.go(P)).then(() => { ribbon.fade(); ribbon.from = null; })); };
  setTask({ down(p) { if (!near(focus[0], p, 1.1)) { if (near(goal, p)) { play('drag'); send(); return true; } return false; } pts = []; ribbon.clear(); play(o.pick || 'drag'); return true; },
    move(p) { let q = o.air ? facing(p, wp(focus[0])).sub(origin) : onGround(p, y); if (!q || !pts) return; if (o.zone) q = o.zone(q); if (!last || q.distanceTo(last) > .22) { last = q.clone(); pts.push(q); ribbon.add(q.clone().add(origin).add(V(0, .12, 0))); } if (q.distanceTo(target) < 1) send(); },
    up() { if (task) send(); }, force: send });
});
/** carry a thing: it follows the finger; whatever the try, it then floats to its place by itself */
const carry = (obj, target, o = {}) => new Promise(ok => {
  const f = { o: obj, off: o.off, r: o.r || .2 }, goal = { p: target.clone(), r: o.r2 || .24, weak: true };
  setFocus([f, goal], { t: 4, path: () => { const a = wp(f), b = wp(goal), m = a.clone().lerp(b, .5); m.y += .6; return [a, m, b]; } });
  obj.userData.loose = 1; let lift1 = 0; const land = async () => { setTask(null); const a = obj.position.clone(), d = clamp(a.distanceTo(target) * .32, .8, 2.2), r0 = obj.rotation.clone(); await run(d, t => { const e = smooth(t); obj.position.lerpVectors(a, target, e); obj.position.y += Math.sin(e * Math.PI) * (o.arc === undefined ? .7 : o.arc) * Math.min(1, a.distanceTo(target)); if (cur) { const p = obj.position, up = NAV.roof(cur, p.x, p.z, .3, obj, target) + .3; lift1 += (Math.max(0, up - p.y) * ss(.35, 1.2, Math.hypot(p.x - target.x, p.z - target.z)) - lift1) * .16; p.y += lift1; } if (o.turn) o.turn(e, r0); }); ok(); };
  setTask({ down(p) { if (!near(f, p, 1.1)) return false; play(o.pick || 'drag'); return true; }, move(p) { const q = facing(p, wp(f)).sub(origin), h = o.floor ? o.floor(q.x, q.z) : -9; q.y = Math.max(q.y, h + .3); if (cur) { const near1 = Math.hypot(q.x - target.x, q.z - target.z), up = NAV.roof(cur, q.x, q.z, .3, obj, target) + .35; if (up > q.y) q.y = lerp(q.y, up, ss(.5, 1.3, near1)); } obj.position.lerp(q, .45); if (obj.position.distanceTo(target) < 1) { land(); } }, up() { if (task) land(); }, force: land });
});
/** stroke for 5 seconds of a moving finger; from 75% a lifted finger is enough */
const stroke = (o = {}) => new Promise(ok => { let acc = 0, last = null, d0 = 0; setFocus([], { t: 5, stroke: o.y || true });
  const fin = () => { setTask(null); if (audio) audio.strokeEnd(); play(o.end || 'calm'); ok(); };
  setTask({ down(p) { last = p; return true; }, move(p) { const d = Math.hypot(p.x - last.x, p.y - last.y); if (d < .5) return; acc += Math.min(.08, Math.max(0, (p.time - last.time) / 1000)); if (audio) audio.strokeTouch(1); d0 += d; const w = facing(p, CAM.at.clone().add(origin)); if (d0 > H * .11) { d0 = 0; SPK.at(w, 2, o.col || '#dfe8ff', .25, .3); } o.move && o.move(p, (p.x - last.x) / H, acc / 5, w); last = p; if (acc >= 5) fin(); }, up() { if (acc / 5 >= .75) fin(); }, force() { o.move && o.move({ x: W / 2, y: H / 2 }, .1, 1, CAM.at.clone().add(origin)); fin(); } }); });
/** press and hold: the ring waits from the start, never empties */
const hold = (f, sec, fn, o = {}) => new Promise(ok => { let k = 0, on = false; setFocus([f], { hold: 1 }); focus = Object.assign([], { hint: focus.hint }); focus[0] = Object.assign({ ghost: 1 }, f, { weak: true }); holdP = f; holdK = 0;
  const stop = tick(dt => { if (on) { k = Math.min(1, k + dt / sec); holdK = k; fn(smooth(k)); if (k >= 1) fin(); } });
  const fin = () => { stop(); setTask(null); play(o.end || 'beacon-on'); ok(); };
  setTask({ down(p) { if (!near(f, p, 1.6)) return false; on = true; play(o.fill || 'beacon-fill'); return true; }, up() { if (on && k < 1) { on = false; if (audio) audio.fadeCurrent(); idle = 3; } }, force() { k = 1; fn(1); fin(); } }); });
/** hands down: it fills only while nobody touches */
const handsOff = (sec, fn) => new Promise(ok => { let k = 0, rest = 0; setFocus([], null); holdP = null; holdK = 0; const stop = tick(dt => { rest = fingers ? 1 : rest - dt; if (rest < 0) k = Math.min(1, k + dt / sec); holdK = k; fn(k); if (k >= 1) fin(); }); const fin = () => { stop(); setTask(null); ok(); }; setTask({ down() { return false; }, force: () => { k = 1; fn(1); fin(); } }); });
const custom = (f, t) => { setFocus(f, {}); setTask({ down: p => { const r = t.down(p), o = t.refocus && t.refocus(); if (o && task) setFocus([{ o: o.g, r: .24 }], {}); return r; }, move: t.move, up: t.up, force: t.force }); };
const done = () => setTask(null);
/* breathing: 4s in, 6s out; everyone who is awake follows one lead */
const B = { on: 0, lead: 0 }; let breathT = 0;
const breathing = async (at = .1) => { /* at = the second in the line where the voice says 'breathe in' */ setFocus([], null); const t0 = time, ep = epoch; wait(.4 + at).then(() => { if (ep === epoch) { breathT = 0; B.join = true; } }); setTask({ down() { return false; }, force() { this.skip = 1; } }); const me = task; await until(() => me.skip || time - t0 >= Math.max(10.4 + at, voiceEnd - t0 + 1)); await until(() => me.skip || breathT % 10 > 9.8); setTask(null); B.join = false; };
const stepBreath = dt => { breathT += dt; const c = breathT % 10, b = c < 4 ? smooth(c / 4) : 1 - smooth((c - 4) / 6); B.on += ((B.join ? 1 : 0) - B.on) * clamp(dt * 1.6); B.lead = b * 2 - 1; };

let cur = null;
const flow = async (w, my) => {
  freeTouch = p => { SPK.at(facing(p, CAM.at.clone().add(origin)), 3, '#fff0d0', .15); if (w.touch) w.touch(p); };
  cur = w; const ok = () => my === epoch, D = w.def, gate = () => until(() => time >= narrUntil);
  await wait(1.2); const v = say(1); glide(w.wide.at, w.wide.w, w.wide.yaw || 0, w.wide.pitch || .3, clamp(v, 5, 7)); await wait(Math.max(5, v)); await gate();
  for (let p = 0; p < 3 && ok(); p++) {
    await wait(p ? .8 : 1);
    for (const t of w.phases[p]) {
      if (t.look && !(w.shots && w.shots[t.before])) view(...t.look);
      if (t.before) { if (t.onPrompt) t.onPrompt(); say(t.before, 'prompt'); if (!t.withLine) await gate(); }
      await t.run(); if (!ok()) return;
      const t0 = time; for (const n of [].concat(t.after || [])) say(n);
      await until(() => time - t0 >= 3.2 && time >= narrUntil);
      await rest(t.rest || [1, 1.6, 2.4][p], t.restView); if (!ok()) return;
    }
    const vv = say(D.trans[p], 'big');
    if (p < 2) { const d = clamp(vv - .3, 8, 12); S.nightTo = [.5, 1][p]; S.nightRate = .5 / d; if (audio) { audio.setPhase(p + 1, d); audio.setPhaseF(p + 1); } if (!(w.shots && w.shots[D.trans[p]])) view(w.wide.at, w.wide.w, w.wide.yaw || 0, w.wide.pitch || .3, 3); if (w.onPhase) w.onPhase(p + 1, d); await wait(d); await gate(); await rest([3, 5][p]); if (!ok()) return; }
  }
  /* the dream: everyone asleep, and the camera goes back to the shot we opened with */
  if (audio) { audio.setPhase(3, 22); audio.setPhaseF(3); }
  if (w.onPhase) w.onPhase(3, 6); w.dream(); bubbles(w); freeTouch = p => { const b = w.bubbles.find(q => !q.done && near({ o: q.g, r: .16 }, p)); if (b) { b.done = true; play('dream', b.i); SPK.at(wp({ o: b.g }), 8, '#dfe6ff', .3); return; } SPK.at(facing(p, CAM.at.clone().add(origin)), 4, '#dfe6ff', .2); };
  const t0 = time, lines = D.dream.slice(), endAt = lines[lines.length - 1][0] + 9;
  shotN++; const hv = w.heroView(true), E = endAt + 5, ps = w.sleepers || []; // pass by everyone the line names, then home to the one we opened with
  const last = ps[ps.length - 1][0]; travel([...ps, ...(E - last > 15 ? [[last + (E - last) * .55, [hv[0], hv[1] * 1.45, hv[2], hv[3]]]] : []), [E, hv]]);
  const all = w.W.userData.cast || []; (w.names || []).forEach(([s, who]) => wait(s + 1.9).then(() => { if (ok()) all.forEach(c => { c.lit = who.length ? (who.includes(c) ? 1.7 : .5) : c === w.hero ? 1.35 : .8; }); }));
  wait(Math.max(16, E * .66)).then(() => ok() && w.yawns().forEach((c, i) => wait(i * 2.2).then(() => c.yawn())));
  for (const [at, n] of lines) { await until(() => time - t0 >= at); say(n, 'soft'); }
  await until(() => time >= narrUntil + 1.8 && time - t0 >= endAt + 7); if (ok()) onEnd(w);
};
let onEnd = () => {};
const bubbles = w => { w.bubbles = (w.dreams || []).map(([c, kind, up], i) => { const g = node(w.W); const icon = node(g); ({ moon: () => put(icon, sph(.16), [0, 0, 0], { c: ['#ffe2a0', '#fff6da'] }), cloud: () => [-.1, .02, .13].forEach((x, k) => put(icon, sph([.09, .12, .08][k]), [x, 0, 0], { c: ['#e6e6ff', '#ffffff'] })), flower: () => { for (let k = 0; k < 5; k++) put(icon, sph(.07), [Math.cos(k * 1.256) * .1, Math.sin(k * 1.256) * .1, 0], { c: ['#ff9fb4', '#ffc7d0'] }); put(icon, sph(.06), [0, 0, .04], { c: ['#ffd36b', '#ffe9a8'] }); }, fish: () => { put(icon, sph(.12), [0, 0, 0], { c: ['#f59a45', '#ffc97a'], s: [1.3, .8, .6] }); put(icon, cone(.09, .13), [-.2, 0, 0], { c: ['#f59a45', '#ffc97a'], r: [0, 0, -1.57] }); }, star: () => { for (let k = 0; k < 5; k++) put(icon, cone(.05, .15, 5), [Math.sin(k * 1.256) * .09, Math.cos(k * 1.256) * .09, 0], { c: ['#ffd98a', '#fff0c4'], r: [0, 0, -k * 1.256] }); put(icon, sph(.08), [0, 0, 0], { c: ['#ffd98a', '#fff0c4'] }); }, leaf: () => put(icon, sph(.13), [0, 0, 0], { c: ['#e29a45', '#f3c26a'], s: [.7, 1.2, .25], r: [0, 0, .5] }) })[kind](); seal(icon);
  const b = new T.Mesh(sph(.32, 24, 18), new T.MeshStandardMaterial({ color: C('#cfdcff'), emissive: C('#8fa6e8'), emissiveIntensity: .35, transparent: true, opacity: 0, roughness: .2, depthWrite: false })); g.add(b); const q = { g, i, done: false }, t0 = time + 5 + i * 1.6;
  tick(() => { const a = ss(0, 2, time - t0) * (q.done ? .75 : 1); if (!q.rang && a > .25) { q.rang = 1; play('bubble', 0, 1, 'surprise'); } b.material.opacity = .26 * a; const p = c.g ? c.g.position : c.position; g.position.set(p.x + .3, p.y + (up || 1.5) + Math.sin(time * .6 + i) * .08, p.z); g.scale.setScalar(Math.max(.001, a)); icon.rotation.y = Math.sin(time * .5 + i) * .5; }); return q; }); };

/* ---------- loop ---------- */
let live = true, last = 0, shadowN = 0;
let pre = null, hl = 0, fl = 0; const hp = V();
/* at night the glowing target and the child's own finger give light too */
const handLight = dt => { const n = ss(.35, .9, S.night), f = focus[0]; hl += ((fingers && last2 ? 1 : 0) - hl) * clamp(dt * 5); fl += ((task && f && !f.ghost ? 1 : 0) - fl) * clamp(dt * 1.6); if (n < .01) return;
  if (hl > .02 && last2) { hp.copy(facing(last2, CAM.at.clone().add(origin))); hp.lerp(cam.position, .12); LM.add(hp, CAM.w * .32, '#ffeccb', .85 * hl * n); }
  if (fl > .02 && f && !f.ghost) { const p = wp(f); p.lerp(cam.position, .04); LM.add(p, Math.max(2, unit(p) * (f.r || .2) * 1.7), '#ffdca8', .6 * fl * n * (.85 + .15 * Math.sin(time * 1.57))); } };
const step = (dt, draw = true) => {
  time += dt; clock.value = time;
  if (dt > 0) { const A = anims; anims = []; for (const a of A) { a.t += dt; const k = clamp(a.t / a.d); a.f(k); if (k >= 1) a.ok(); else anims.push(a); }
    const U = untils; untils = []; for (const u of U) { if (u.f()) u.ok(); else untils.push(u); }
    LM.list.length = 0; stepBreath(dt); for (const e of [...ticks]) e.f(dt, time); }
  moveCam(dt); lightSky(dt); drawMarks(dt); drawHand(dt); drawHold(); ribbon.tick(dt, ribbon.from ? ribbon.from.getWorldPosition(V()) : null); SPK.tick(dt);
  if (draw) { if (shadowN++ % 2 === 0) R.shadowMap.needsUpdate = true; handLight(dt); if (pre) { pre(shadowN); } LM.aim(cam); if (G.post) G.post(); else R.render(scene, cam); } // shadows move slowly: every other frame is enough
};
const loop = t => { if (!live) return; requestAnimationFrame(loop); if (H > W && !G.allowTall) { last = t; return; } const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; step(dt); if (G.watch && S.night > .3) { G.watch(dt); if (G.sharp !== sharp) { sharp = G.sharp; resize(); } } };
const skip = () => { if (task && task.force) task.force(); else { anims.forEach(a => { a.t = Math.max(a.t, a.d - .02); }); narrUntil = Math.min(narrUntil, time); } };

const G = { LM, rest: s => rest(s), sharp: 1, skin, calm: () => 1 - .48 * ss(.3, .9, S.night), T, V, C, ss, smooth, rnd, reseed, MAT, TX, glowing, velvet, std, node, put, seal, merge, colour, lumpy, sph, blob, cyl, cone, tor, lathe, pill, sprite, brush, clock, scene, cam, canvas, sky, S, setPal, sun, moon, moonHalo,
  run, wait, until, tick, view, glide, cut, travel, MARKS, set pre(f) { pre = f; }, set cur(w) { cur = w; }, get cur() { return cur; }, CAM, project, wp, near, facing, onGround, SPK, B, play, say, passBy, breath: at => { breathT = 0; B.join = at; }, hit1, row, guide, carry, stroke, hold, handsOff, breathing, custom, done, openAudio, loadAudioSrc, setOwner(o) { owner = o; }, dropOwner(l) { ticks = ticks.filter(e => !l.includes(e.own)); }, only(o) { ticks = ticks.filter(e => e.own === o || e.own === null); owner = o; }, moveOrigin(v) { CAM.at.add(origin).sub(v); origin = v.clone(); }, dome, starPts, camBusy: () => !!camTween, flow, step, skip, resize, log, R,
  get time() { return time; }, get audio() { return audio; }, set audio(a) { audio = a; }, get origin() { return origin; }, set origin(v) { origin = v; }, get task() { return task; }, get focus() { return focus; }, get W() { return W; }, get H() { return H; }, set LEN(l) { LEN = l; }, set onEnd(f) { onEnd = f; }, set freeTouch(f) { freeTouch = f; }, get freeTouch() { return freeTouch; }, press,
  get epoch() { return epoch; }, reset() { owner = null; pre = null; shotN++; shotAt = -1; epoch++; anims = []; ticks = []; untils = []; setTask(null); freeTouch = null; narrUntil = voiceEnd = 0; B.join = false; ribbon.clear(); return epoch; }, start() { resize(); requestAnimationFrame(loop); }, stop() { live = false; } };
return G;
})();
