/* לילה טוב ליער — the shelf's soft music carries on through a world's loading/start screen,
   and fades away the moment the world starts (its own music fades in at the same time).
   The shelf saves where the music was (sessionStorage 'menuMusicPos'), so it continues from the same spot.
   Phones may only allow sound after a touch: if the browser blocks it, it starts on the first touch
   (but not on the "התחל" button itself — that touch starts the world). */
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  const startBtn = document.getElementById('startBtn');
  const startScreen = document.getElementById('start');
  if (!AC || !startBtn) return;

  const LOOP_SECS = 28.0, MUSIC_VOL = 0.45, FADE_IN = 1.2, FADE_OUT = 2.5;
  let ctx = null, gain = null, buf = null, src = null, on = false, starting = false, stopped = false;

  // where the shelf left off (position in the loop + when it left), so the tune just keeps going
  let resumeAt = 0;
  try {
    const saved = JSON.parse(sessionStorage.getItem('menuMusicPos') || 'null');
    if (saved && Date.now() - saved.at < 60000) resumeAt = saved.pos + (Date.now() - saved.at) / 1000;
  } catch (e) {}

  const ready = (async () => {
    try {
      ctx = new AC();
      gain = ctx.createGain(); gain.gain.value = 0;
      // parents' corner volume (localStorage 'appVolume', 0–1)
      const vol = ctx.createGain(); vol.gain.value = window.appVolume ? window.appVolume() : 1;
      gain.connect(vol); vol.connect(ctx.destination);
      const data = await (await fetch('menu/audio/music.mp3')).arrayBuffer();
      buf = await new Promise((res, rej) => { const p = ctx.decodeAudioData(data, res, rej); if (p && p.then) p.then(res, rej); });
    } catch (e) { buf = null; }
  })();

  const start = async () => {
    if (on || starting || stopped) return;
    starting = true;
    await ready;
    if (!buf || stopped) { starting = false; return; }
    try { await ctx.resume(); } catch (e) {}
    if (ctx.state !== 'running' || stopped) { starting = false; return; } // still blocked: wait for a touch
    on = true; starting = false;
    // skip the encoder's silent padding so the loop has no gap (same as the shelf)
    const ch = buf.getChannelData(0); let i = 0; const max = Math.min(ch.length, buf.sampleRate * 0.1);
    while (i < max && Math.abs(ch[i]) < 1e-4) i++;
    const s0 = i / buf.sampleRate, s1 = Math.min(buf.duration, s0 + LOOP_SECS), len = s1 - s0;
    src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.loopStart = s0; src.loopEnd = s1;
    src.connect(gain); src.start(0, s0 + (((resumeAt % len) + len) % len));
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(MUSIC_VOL, t + FADE_IN);
    UNLOCK.forEach(ev => removeEventListener(ev, unlock, true));
  };

  const stop = (secs = FADE_OUT) => {
    if (stopped) return;
    stopped = true;
    UNLOCK.forEach(ev => removeEventListener(ev, unlock, true));
    if (!ctx || !gain) return;
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + secs);
    setTimeout(() => { try { if (src) src.stop(); ctx.close(); } catch (e) {} }, secs * 1000 + 200);
  };

  // phones: unlock inside the touch itself — any touch on the start screen except "התחל"
  const UNLOCK = ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'];
  const unlock = e => {
    if (stopped) return;
    if (e && e.target && e.target.closest && e.target.closest('#startBtn, .back')) return;
    if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (er) {} }
    start();
  };
  UNLOCK.forEach(ev => addEventListener(ev, unlock, { capture: true, passive: true }));

  // the world starts → the shelf music fades out while the world's own music fades in
  startBtn.addEventListener('click', () => stop(), { capture: true, once: true });
  // back to the shelf: a quick fade (the shelf brings its music back in)
  const back = startScreen && startScreen.querySelector('.back');
  if (back) back.addEventListener('click', () => stop(0.4));

  document.addEventListener('visibilitychange', () => {
    if (!ctx || stopped) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else if (on) ctx.resume().catch(() => {});
  });

  start(); // right away where the browser allows it (usually, after tapping a book on the shelf)
  window.MenuMusic = { stop };
})();
