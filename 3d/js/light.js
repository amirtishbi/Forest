'use strict';
/* ============================================================
   Night light — the 3D sister of ../../js/lighting.js.
   What made the painted night magical was not the drawing but
   the light: a dark cool world that the lights carry.
     • real light pools: lanterns, fireflies, lighthouse, plankton,
       the glowing target and the child's finger light up whatever
       is around them in their own colour (LM in core.js → velvet)
     • a soft bloom around everything that shines
     • night grading: blue-violet shadows, warm highlights,
       bright parts roll off instead of burning to white
   By day (night < .2) nothing here runs: it costs nothing.
   ============================================================ */
(() => {
  const T = THREE, { R, scene, cam, S, ss } = G3, gl2 = R.capabilities.isWebGL2;
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const VS = 'varying vec2 uv_;void main(){uv_=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const mat = (fs, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 uv_;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  const bright = mat('uniform sampler2D t;uniform float thr;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px;vec3 q=texture2D(t,uv_+o).rgb;float l=max(q.r,max(q.g,q.b));c+=q*smoothstep(thr,thr+.3,l);}gl_FragColor=vec4(c*.25,1.);}', { t: { value: null }, thr: { value: .7 }, px: { value: new T.Vector2() } });
  const blur = mat('uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,uv_).rgb*.227027;c+=(texture2D(t,uv_+d*1.384615).rgb+texture2D(t,uv_-d*1.384615).rgb)*.3162162;c+=(texture2D(t,uv_+d*3.230769).rgb+texture2D(t,uv_-d*3.230769).rgb)*.0702703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new T.Vector2() } });
  const compose = mat(`uniform sampler2D t,b1,b2;uniform float n,am;
    float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
    void main(){
      vec3 c=texture2D(t,uv_).rgb, g=texture2D(b1,uv_).rgb, h=texture2D(b2,uv_).rgb; float l=luma(c);
      vec3 q=c*mix(vec3(1.),vec3(.80,.86,1.04),n);                                   /* cool */
      q+=vec3(.05,.07,.20)*.16*n*(1.-smoothstep(0.,.45,l));                          /* shadows lean blue-violet */
      q+=vec3(.05,.03,0.)*n*smoothstep(.55,1.,l)*step(c.b,c.r);                      /* what is warm stays warm */
      vec3 s=clamp(q,0.,1.);s=s*s*(3.-2.*s);q=mix(q,s,.30*n);                        /* depth */
      q+=(g*.62+h*.85)*am;                                                           /* the glow itself, near and wide */
      vec3 o=max(q-.80,0.);q=mix(q,min(q,vec3(.80))+o/(1.+o*2.4),n);                 /* bright rolls off softly */
      gl_FragColor=vec4(q,1.);}`, { t: { value: null }, b1: { value: null }, b2: { value: null }, n: { value: 0 }, am: { value: 0 } });
  const rt = (w, h) => { const o = new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false }); return o; };
  let W = 0, H = 0, main = null, A, B, D, E; const v = new T.Vector2();
  const build = () => { R.getDrawingBufferSize(v); if (v.x === W && v.y === H) return; W = v.x; H = v.y; [main, A, B, D, E].forEach(o => o && o.dispose()); const o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, stencilBuffer: false };
    main = gl2 ? new T.WebGLMultisampleRenderTarget(W, H, o) : new T.WebGLRenderTarget(W, H, o); if (gl2) main.samples = 4; main.texture.encoding = T.sRGBEncoding; const a = W >> 2, b = H >> 2, c = W >> 4, d = H >> 4; A = rt(a, b); B = rt(a, b); D = rt(c, d); E = rt(c, d); };
  const pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(qs, qc); };
  const bl = (a, b, x, y) => { blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set(x / a.width, y / a.height); pass(blur, b); };
  /* what a screen that cannot keep up gives away first is sharpness, never the light */
  let slow = 0, fast = 0; G3.watch = dt => { if (dt > .034) slow += dt; else slow = Math.max(0, slow - dt * .7); if (slow > 3 && G3.sharp > .56) { slow = 0; G3.sharp *= .82; } };
  G3.off = /[?&]light=0/.test(location.search);
  G3.post = () => {
    const n = ss(.3, 1, S.night), am = S.white ? ss(.5, 1, S.night) : ss(.4, 1, S.night); if (am < .001 || G3.off) { R.setRenderTarget(null); R.render(scene, cam); return; }
    build(); R.setRenderTarget(main); R.clear(); R.render(scene, cam); const sh = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false;
    bright.uniforms.t.value = main.texture; bright.uniforms.thr.value = S.white ? .80 : .62; bright.uniforms.px.value.set(1 / W, 1 / H); pass(bright, A);
    bl(A, B, 1, 0); bl(B, A, 0, 1); bl(A, E, 1.6, 0); bl(E, D, 0, 1); bl(D, E, 1.8, 0); bl(E, D, 0, 1.8); bl(D, E, 2.4, 0); bl(E, D, 0, 2.4);
    const u = compose.uniforms; u.t.value = main.texture; u.b1.value = A.texture; u.b2.value = D.texture; u.n.value = n; u.am.value = am * (S.white ? .8 : 1); pass(compose, null); R.shadowMap.needsUpdate = sh;
  };
})();
