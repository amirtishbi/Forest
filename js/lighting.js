'use strict';
/* ============================================================
   Lighting — a WebGL light pass over the painted 2D scene.
   The game still draws everything on its 2D canvas; each frame
   this copies that picture to the GPU and lights it:
     • real light sources (sun, moon, lanterns, mushroom,
       fireflies, the glowing target, the child's finger) that
       light up the painting around them in their own colour
     • the scene darkens and cools as night falls, so the lights
       carry the picture
     • soft bloom around everything bright
     • sun rays at sunset (radial light scattering)
     • gentle colour grading per phase
   No WebGL / ?light=0 → nothing changes, the 2D canvas shows.
   ============================================================ */

const LIGHT_MAX = 16;

const FX_VS = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

// bright parts only (soft knee) — feeds bloom and rays
const FX_BRIGHT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D tex;
uniform float thr;
void main() {
  vec3 c = texture2D(tex, uv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(thr, thr + 0.25, l);
  gl_FragColor = vec4(c * k, 1.0);
}`;

// separable 9-tap gaussian
const FX_BLUR = `
precision mediump float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 dir;
void main() {
  vec3 c = texture2D(tex, uv).rgb * 0.2270270270;
  c += texture2D(tex, uv + dir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tex, uv - dir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tex, uv + dir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tex, uv - dir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

// light shafts: march from each pixel toward the sun, gathering the bright sky
const FX_RAYS = `
precision mediump float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 sun;
uniform float amt;
void main() {
  if (amt < 0.001) { gl_FragColor = vec4(0.0); return; }
  vec2 d = (uv - sun) / 48.0 * 0.92;
  vec2 q = uv;
  vec3 acc = vec3(0.0);
  float w = 1.0;
  for (int i = 0; i < 48; i++) {
    q -= d;
    acc += texture2D(tex, q).rgb * w;
    w *= 0.965;
  }
  gl_FragColor = vec4(acc / 48.0 * amt, 1.0);
}`;

const FX_COMPOSE = `
precision mediump float;
varying vec2 uv;
uniform sampler2D scene, bloom, rays;
uniform vec2 res;
uniform float night, sunset, dream, bloomAmt, scale, cool, sunK;
uniform int n;
uniform vec4 L[${LIGHT_MAX}];   // x, y (px, top-left), radius (px), intensity
uniform vec3 C[${LIGHT_MAX}];   // colour
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 c = texture2D(scene, uv).rgb;
  vec2 fp = vec2(uv.x * res.x, (1.0 - uv.y) * res.y);

  // light map from the sources
  vec3 lm = vec3(0.0);
  for (int i = 0; i < ${LIGHT_MAX}; i++) {
    if (i >= n) break;
    vec4 l = L[i];
    float d = length(fp - l.xy) / l.z;
    float f = clamp(1.0 - d, 0.0, 1.0);
    lm += C[i] * (f * f * (0.35 + 0.65 * f)) * l.w;
  }

  // ambient: warm gold at sunset → cool, darker night; lights carry the scene after dark
  float lum = luma(c);
  vec3 ambSun = vec3(1.0, 0.95, 0.88);
  vec3 ambNight = vec3(0.50, 0.58, 0.86);
  vec3 amb = mix(ambSun, vec3(0.86, 0.82, 0.98), 1.0 - sunset); // dusk: violet
  amb = mix(vec3(1.0), amb, sunK);
  amb = mix(amb, ambNight, night * cool);
  amb = mix(amb, ambNight * 0.86, dream);
  // the light sources light up the painting (multiply) and add a little haze (add)
  vec3 lit = c * (amb + lm * 1.15) + lm * 0.06 * (0.4 + night);

  // split toning: shadows lean blue-violet at night, warm/rose at sunset; highlights stay warm
  vec3 shadowTone = mix(vec3(0.42, 0.24, 0.30), vec3(0.08, 0.12, 0.30), clamp(night + (1.0 - sunset) * 0.5, 0.0, 1.0));
  float sh = 1.0 - smoothstep(0.0, 0.45, lum);
  lit = mix(lit, lit + shadowTone * 0.12, sh);
  float hi = smoothstep(0.55, 1.0, lum);
  lit += vec3(0.05, 0.03, 0.0) * hi * sunset;

  // gentle S-curve for depth
  lit = clamp(lit, 0.0, 1.5);
  vec3 sc = lit * lit * (3.0 - 2.0 * lit);
  lit = mix(lit, sc, 0.22);

  // saturation: richer at sunset, softer in deep night
  float sat = 1.0 + 0.14 * sunset * sunK - 0.12 * night * cool;
  lit = mix(vec3(luma(lit)), lit, sat);

  // bloom + rays
  lit += texture2D(bloom, uv).rgb * bloomAmt;
  lit += texture2D(rays, uv).rgb * vec3(1.0, 0.82, 0.60);

  // soft shoulder: bright areas roll off instead of clipping to white
  vec3 o = max(lit - 0.78, 0.0);
  lit = min(lit, 0.78) + o / (1.0 + o * 2.2);

  gl_FragColor = vec4(lit, 1.0);
}`;

class Lighting {
  static create(src) {
    if (new URLSearchParams(location.search).get('light') === '0') return null;
    try { return new Lighting(src); } catch (e) { console.warn('lighting off:', e); return null; }
  }

  constructor(src) {
    this.src = src;
    this.enabled = true;
    const cv = (this.cv = document.createElement('canvas'));
    cv.id = 'fx';
    cv.setAttribute('aria-hidden', 'true');
    const gl = (this.gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' }));
    if (!gl) throw new Error('no webgl');
    src.after(cv);

    const sh = (type, s) => {
      const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    };
    const vs = sh(gl.VERTEX_SHADER, FX_VS);
    const prog = fs => {
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < nu; i++) { const a = gl.getActiveUniform(p, i); const k = a.name.replace(/\[0\]$/, ''); u[k] = gl.getUniformLocation(p, a.name); }
      return { p, u };
    };
    this.P = { bright: prog(FX_BRIGHT), blur: prog(FX_BLUR), rays: prog(FX_RAYS), compose: prog(FX_COMPOSE) };

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.sceneTex = this._tex();
    this.Lbuf = new Float32Array(LIGHT_MAX * 4);
    this.Cbuf = new Float32Array(LIGHT_MAX * 3);
    this.w = 0; this.h = 0;
  }

  _tex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _fbo(w, h) {
    const gl = this.gl, t = this._tex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }

  _resize() {
    const W = this.src.width, H = this.src.height;
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H;
    this.cv.width = W; this.cv.height = H;
    this.cv.style.width = this.src.style.width;
    this.cv.style.height = this.src.style.height;
    const qw = Math.max(1, W >> 2), qh = Math.max(1, H >> 2);
    this.A = this._fbo(qw, qh); this.B = this._fbo(qw, qh); this.R = this._fbo(qw, qh);
  }

  _pass(pr, target, tex, set) {
    const gl = this.gl;
    gl.useProgram(pr.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
    gl.viewport(0, 0, target ? target.w : this.w, target ? target.h : this.h);
    if (tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(pr.u.tex, 0); }
    if (set) set(pr.u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** p: { night, sunset, dream, sun: {x,y,a}|null, lights: [{x,y,r,rgb,i}] } in canvas pixels */
  render(p) {
    if (!this.enabled) { this.cv.style.visibility = 'hidden'; return; }
    this.cv.style.visibility = '';
    const gl = this.gl;
    this._resize();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.src);

    // bloom: bright → blur ×2 (wider the second time)
    this._pass(this.P.bright, this.A, this.sceneTex, u => gl.uniform1f(u.thr, lerp(p.thr ? p.thr[0] : 0.88, p.thr ? p.thr[1] : 0.48, p.night)));
    const bl = (from, to, dx, dy) => this._pass(this.P.blur, to, from.t, u => gl.uniform2f(u.dir, dx / from.w, dy / from.h));
    bl(this.A, this.B, 1, 0); bl(this.B, this.A, 0, 1);
    // rays from the sun, on the once-blurred bright sky
    const sun = p.sun;
    this._pass(this.P.rays, this.R, this.A.t, u => {
      gl.uniform2f(u.sun, sun ? sun.x / this.w : 0.5, sun ? 1 - sun.y / this.h : 0.5);
      gl.uniform1f(u.amt, sun ? sun.a * (p.rays === undefined ? 0.5 : p.rays) : 0);
    });
    bl(this.A, this.B, 2.5, 0); bl(this.B, this.A, 0, 2.5);

    // compose
    const n = Math.min(LIGHT_MAX, p.lights.length);
    for (let i = 0; i < n; i++) {
      const l = p.lights[i];
      this.Lbuf.set([l.x, l.y, l.r, l.i], i * 4);
      this.Cbuf.set([l.rgb[0] / 255, l.rgb[1] / 255, l.rgb[2] / 255], i * 3);
    }
    const c = this.P.compose;
    gl.useProgram(c.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.A.t);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.R.t);
    gl.uniform1i(c.u.scene, 0); gl.uniform1i(c.u.bloom, 1); gl.uniform1i(c.u.rays, 2);
    gl.uniform2f(c.u.res, this.w, this.h);
    gl.uniform1f(c.u.night, p.night);
    gl.uniform1f(c.u.sunset, p.sunset);
    gl.uniform1f(c.u.dream, p.dream);
    gl.uniform1f(c.u.bloomAmt, lerp(p.bloom ? p.bloom[0] : 0.28, p.bloom ? p.bloom[1] : 0.95, p.night));
    gl.uniform1f(c.u.cool, p.cool === undefined ? 1 : p.cool);
    gl.uniform1f(c.u.sunK, p.sunK === undefined ? 1 : p.sunK);
    gl.uniform1i(c.u.n, n);
    gl.uniform4fv(c.u.L, this.Lbuf);
    gl.uniform3fv(c.u.C, this.Cbuf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** shared light list for any world. g = the game (dpr, s, ox, oy, phaseF, dreamAmt, haloA, curTask, touchGlow);
 *  o = { sun: {x,y,a}|null, moon: {x,y,a}|null, extra(add) } in world coordinates;
 *  optional per-world tuning: thr [day, night] bloom threshold, bloom [day, night] amount, rays,
 *  cool (how much night darkens/cools, 0–1), sunK (how much the sunset warms the scene, 0–1) */
Lighting.collect = function (g, o) {
  const k = g.dpr * g.s, ox = g.dpr * g.ox, oy = g.dpr * g.oy;
  const P = (x, y) => [ox + x * k, oy + y * k];
  const L = [];
  const add = (x, y, r, rgb, i) => { if (i > 0.01 && L.length < LIGHT_MAX) { const [px, py] = P(x, y); L.push({ x: px, y: py, r: r * k, rgb, i }); } };
  const f = g.phaseF, sun = o.sun, moon = o.moon;
  if (sun && sun.a > 0.01) add(sun.x, sun.y, 1100, [255, 170, 110], 0.22 * sun.a * (o.sunK === undefined ? 1 : o.sunK));
  if (moon && moon.a > 0.01) add(moon.x, moon.y, 1100, [150, 175, 255], 0.42 * moon.a);
  if (o.extra) o.extra(add, g.t);
  // soft moonlight on the main character as the closing shot comes in (9.12.2026 — it was too dark to see in the close-up)
  const C = g.camPlan;
  if (C && !C.out && C.t0 != null && C.focus) {
    const len = C.tEnd != null ? C.tEnd - C.t0 : C.dur, ck = Math.min(1, Math.max(0, (g.t - C.t0) / Math.max(0.1, len)));
    const fp = typeof C.focus === 'function' ? C.focus() : C.focus;
    add(fp.x, fp.y, 260, [214, 224, 255], 0.75 * ck * ck * (3 - 2 * ck));
  }
  const task = g.curTask && g.curTask();
  if (task && g.haloA > 0.02 && !(g.dreamTarget > 0)) { const soft = 1 - 0.6 * (typeof SPR !== 'undefined' && SPR.handVis ? SPR.handVis() : 0); for (const pt of task.focus()) if (!pt.weak) add(pt.x, pt.y, 170, [255, 226, 175], 0.24 * soft * g.haloA * (pt.a === undefined ? 1 : pt.a)); }
  if (g.touchGlow && g.touchGlow.a > 0.02) add(g.touchGlow.x, g.touchGlow.y, 260, [255, 236, 200], 0.6 * g.touchGlow.a);
  return {
    night: clamp((f - 1.1) / 1.2), sunset: 1 - clamp(f / 1.3), dream: g.dreamAmt || 0,
    sun: sun && sun.a > 0.01 ? { x: P(sun.x, sun.y)[0], y: P(sun.x, sun.y)[1], a: sun.a } : null,
    lights: L, thr: o.thr, bloom: o.bloom, rays: o.rays, cool: o.cool, sunK: o.sunK,
  };
};
