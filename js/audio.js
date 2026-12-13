'use strict';
/* ============================================================
   AudioManager — 100% procedural Web Audio, with optional
   self-made local files that silently replace the synthesis:
     assets/audio/music-loop.mp3
     assets/audio/night-ambience.mp3
     assets/audio/narration-1.mp3 … narration-17.mp3  (.m4a also works)
   ============================================================ */

// G major / E minor pentatonic (G A B D E)
const NOTE = {
  C2: 65.41, D2: 73.42, E2: 82.41, G2: 98.0,
  B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, G3: 196.0, A3: 220.0, B3: 246.94,
  D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0, B4: 493.88,
  D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, B5: 987.77, D6: 1174.66, E6: 1318.51,
};
const CHORDS = [
  [NOTE.G2, NOTE.D3, NOTE.A3, NOTE.B3],   // G add9
  [NOTE.E2, NOTE.B2, NOTE.G3, NOTE.D4],   // Em7
  [NOTE.C2, NOTE.G3, NOTE.B3, NOTE.D4],   // Cmaj9 (no 3rd, airy)
  [NOTE.D2, NOTE.A3, NOTE.D4, NOTE.E4],   // Dsus2
];
const MELODY = [
  [NOTE.G4, NOTE.A4, NOTE.B4, NOTE.D5, NOTE.E5, NOTE.G5],
  [NOTE.E4, NOTE.G4, NOTE.A4, NOTE.B4, NOTE.D5, NOTE.E5],
  [NOTE.D4, NOTE.E4, NOTE.G4, NOTE.A4, NOTE.B4, NOTE.D5],
  [NOTE.D4, NOTE.E4, NOTE.G4, NOTE.A4, NOTE.B4],
];
const PENTA_HI = [NOTE.G5, NOTE.A5, NOTE.B5, NOTE.D6, NOTE.E6];

/* Optional recorded effects: assets/audio/sfx/<name>.mp3 replace the synthesis.
   Only names listed here are requested. */
/* a world (forest, sea …) can set window.WORLD before this file loads:
   { audio: 'sea/audio/', sfx: [...], sfxGain: {...}, streamGain, noDrip, noCrickets } */
const WORLD = window.WORLD || {};
const AUDIO_BASE = WORLD.audio || 'assets/audio/';
const NARR_BASE = AUDIO_BASE + (window.LANG === 'en' ? 'en/' : ''); // English narration lives in <audio>/en/ (js/lang.js)
/* step sets: a row of identical items (flowers, stones, penguins, stars…) each gets its own
   little set of notes that grows with every item — sfx/seq-<set>-1.mp3 … seq-<set>-N.mp3.
   WORLD.seq = { flowers: 4, stars: 5, … }; play('seq-flowers', i) picks step i (the last one repeats). */
const SEQ = WORLD.seq || {};
const SEQ_FILES = Object.entries(SEQ).flatMap(([k, n]) => Array.from({ length: n }, (_, j) => `seq-${k}-${j + 1}`));
const SFX_FILES = (WORLD.sfx || ['fold', 'chirp', 'nest', 'berry', 'leaf', 'hop', 'burrow', 'lantern',
  'calm', 'sparkle', 'star', 'glow', 'drop', 'hoot', 'stroke-melody', 'sigh', 'bubble',
  'pick', 'dream', 'whisper', 'chime-soft', 'chime-transition', 'breeze', 'stream']).concat(SEQ_FILES);
// gentle pentatonic pitch steps for effects that repeat in a row (1, 2, 3 …)
const STEP_RATE = [1, 1.122, 1.26, 1.335, 1.498];
// sounds replaced by a soft chime (pitch steps along the pentatonic scale)
const SFX_SWAP = {
  chirp: { to: 'chime-soft', gain: 0.55, rate: () => 1.26 },
  hoot: { to: 'chime-soft', gain: 0.6, rate: () => 0.84 },
  hop: { to: 'chime-soft', gain: 0.45, rate: i => STEP_RATE[i % 5] },
  burrow: { to: 'chime-soft', gain: 0.6, rate: () => 0.75 },
  sigh: null,
  leafchime: { to: 'chime-soft', gain: 0.3, rate: i => STEP_RATE[i % 5] },
};
// night ambience file level per phase (crickets belong to the night, not the sunset)
const AMB_FILE_LEVEL = [0.06, 0.15, 0.3, 0.25];
/* Mix order (loudest → softest): narration › the child's action sounds › music › ambience.
   Per-file gains bring every effect to the same perceived loudness (measured, peak-safe). */
/* Three separate layers, never mixed up:
     VOICE  — narration: loudest; while it speaks music + ambience dip, action sounds play at half
              level and surprises stay silent.
     MUSIC  — the steady "blanket": never reacts to the child.
     SOUND  — the child's action sounds (+ cues): one at a time, never repeated before it ends.
   Every effect file is pre-normalized to its target loudness (tools: normalize.py),
   so per-file gains are 1 unless a world has a documented reason. */
const SFX_GAIN = WORLD.sfxGain || {};
// pitch fit of the shared sounds to each world's music key (stroke-melody is in D, calm in D minor / F)
const TUNE = WORLD.tune || {};
// "surprise" sounds (free taps on hidden details) only sound when no task and no voice are running

class AudioManager {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.phase = 0;
    this.phaseF = 0;
    this.files = {
      music: AUDIO_BASE + 'music-loop.mp3',
      // night-ambience.mp3 (crickets) removed: animal calls broke the calm flow — only breeze + stream remain
    };
    this.buffers = {};
    this.sfxBuf = {};
    this.narr = {};        // n → AudioBuffer of the self-recorded voice line
    this.NARR_COUNT = WORLD.narrCount || 17;
    this.useMusicFile = false;
    this.keyMul = 1; // 0.75 shifts every bell/flute from G to D major (matches music-loop.mp3)
    this.barIdx = 0;
    this.melIdx = 2;
    this.nextBar = 0;
    this.nextDrip = 0;
    this.nextCricket = 0;
    this.windV = 1;
    this.silent = false;
    this.timer = null;
    this.taskOn = false;   // set by the world while a task is being offered / played
    this.voiceEnd = 0;     // ctx time when the current narration line ends
    this.cur = null;       // the one action sound playing now { src, g, name, end }
    this.lastPlay = {};    // name|i → ctx time it last started (no repeat before it ends)
    this.lastActionAt = -9;
    this.stats = { maxAction: 0, overlaps: 0, duringVoice: 0, plays: 0, skipped: 0 }; // dev audit
  }

  voiceOn() { return !!this.ctx && this.ctx.currentTime < this.voiceEnd; }

  /* ---------- setup (must be called from a user gesture) ---------- */
  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC({ latencyHint: 'playback' }));

    this.master = c.createGain();
    this.master.gain.value = 0.0001;
    // a gentle peak limiter only — it no longer "breathes" on the music when sounds pile up
    const comp = (this.comp = c.createDynamicsCompressor());
    comp.threshold.value = -4; comp.knee.value = 2; comp.ratio.value = 20;
    comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp);
    // parents' corner volume (localStorage 'appVolume', 0–1) — after everything, voice included
    this.out = c.createGain();
    this.out.gain.value = window.appVolume ? window.appVolume() : 1;
    comp.connect(this.out);
    this.out.connect(c.destination);

    // the phase-driven low-pass (music + ambience + reverb)
    this.lowpass = c.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 18000;
    this.lowpass.Q.value = 0.4;
    this.lowpass.connect(this.master);

    this._makeNoise();
    this.reverb = c.createConvolver();
    this.reverb.buffer = this._impulse(3.8, 2.6);
    const revOut = c.createGain();
    revOut.gain.value = 0.55;
    this.reverb.connect(revOut);
    revOut.connect(this.lowpass);

    this.duck = c.createGain();
    this.duck.connect(this.lowpass);
    this.music = c.createGain();
    this.music.gain.value = this._musicLevel(0);
    this.music.connect(this.duck);
    this.procMusic = c.createGain();
    this.procMusic.connect(this.music);
    this.fileMusic = c.createGain();
    this.fileMusic.gain.value = 0.0001;
    this.fileMusic.connect(this.music);
    const mSend = c.createGain();
    mSend.gain.value = 0.5;
    this.procMusic.connect(mSend);
    mSend.connect(this.reverb);

    this.amb = c.createGain();
    this.amb.gain.value = 0.9;
    this.amb.connect(this.lowpass);
    this.procAmb = c.createGain();
    this.procAmb.connect(this.amb);
    this.fileAmb = c.createGain();
    this.fileAmb.gain.value = 0.0001;
    this.fileAmb.connect(this.amb);

    // sound effects: own gentler filter so they stay clear but soften too
    this.sfxFilter = c.createBiquadFilter();
    this.sfxFilter.type = 'lowpass';
    this.sfxFilter.frequency.value = 14000;
    this.sfxFilter.connect(this.master);
    this.sfx = c.createGain();
    this.sfx.gain.value = 0.85;
    this.sfx.connect(this.sfxFilter);
    const sSend = c.createGain();
    sSend.gain.value = 0.45;
    this.sfx.connect(sSend);
    sSend.connect(this.reverb);

    // voice bypasses the master fade, so the last line is still heard in the dream
    this.voice = c.createGain();
    this.voice.gain.value = 0.95;
    this.voice.connect(comp);

    if (c.state === 'suspended') c.resume().catch(() => {});
    // iOS unlock: a silent blip
    const o = c.createOscillator(), g = c.createGain();
    g.gain.value = 0.0001; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.05);

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else if (!this.silent) this.ctx.resume().catch(() => {});
    });

    // every sound is decoded BEFORE anything plays, so nothing switches or pops in mid-game
    return (this._initDone = this._loadFiles().then(() => {
      const now = c.currentTime;
      this.master.gain.setValueAtTime(0.0001, now);
      this.master.gain.exponentialRampToValueAtTime(0.85, now + 4);
      this._startAmbience();
      this.nextBar = now + 0.3;
      this.nextDrip = now + 5;
      this.nextCricket = now + 2;
      this.ready = true;
      this._startFiles();
      this.timer = setInterval(() => this._tick(), 250);
    }));
  }

  /** download every audio file up front (no AudioContext needed yet) — drives the start-screen progress bar */
  prefetch(onFile) {
    const urls = [...Object.values(this.files),
      ...Array.from({ length: this.NARR_COUNT }, (_, i) => `${NARR_BASE}narration-${i + 1}.mp3`),
      ...SFX_FILES.map(n => `${AUDIO_BASE}sfx/${n}.mp3`)];
    this.pre = {};
    // decode already while the loading screen is up (an offline context needs no tap), so "התחל" starts at once
    // instead of decoding ~80 sounds after the tap (13.12.2026). Without OfflineAudioContext: decoded after the tap.
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let dec = null;
    try { if (OAC) dec = new OAC(2, 1, 48000); } catch (e) { dec = null; }
    const decode = ab => (!dec || !ab) ? ab : new Promise(res => {
      const copy = ab.slice(0); // decodeAudioData detaches its input; keep the bytes to retry after the tap
      try {
        const p = dec.decodeAudioData(ab, b => res(b), () => res(copy));
        if (p && p.catch) p.catch(() => res(copy));
      } catch (e) { res(copy); }
    });
    return Promise.all(urls.map(u => (this.pre[u] = fetch(u)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(decode)
      .catch(() => null)
      .finally(() => onFile && onFile()))));
  }
  get fileCount() { return Object.keys(this.files).length + this.NARR_COUNT + SFX_FILES.length; }

  async _ab(url) {
    if (this.pre && url in this.pre) { const p = this.pre[url]; delete this.pre[url]; return p; }
    const r = await fetch(url);
    return r.ok ? r.arrayBuffer() : null;
  }
  _decode(ab) {
    if (typeof AudioBuffer !== 'undefined' && ab instanceof AudioBuffer) return Promise.resolve(ab); // decoded during loading
    return new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej));
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

  /* ---------- optional local files ---------- */
  async _loadFiles() {
    const load = async key => {
      try {
        const ab = await this._ab(this.files[key]);
        if (ab) this.buffers[key] = await this._decode(ab);
      } catch (e) { /* not present → keep procedural */ }
    };
    const loadNarr = async n => {
      for (const ext of ['mp3', 'm4a']) {
        try {
          const ab = await this._ab(`${NARR_BASE}narration-${n}.${ext}`);
          if (!ab) continue;
          this.narr[n] = await this._decode(ab);
          return;
        } catch (e) { /* try next format */ }
      }
    };
    const loadSfx = async name => {
      try {
        const ab = await this._ab(`${AUDIO_BASE}sfx/${name}.mp3`);
        if (ab) this.sfxBuf[name] = await this._decode(ab);
      } catch (e) { /* keep the synthesized version */ }
    };
    const nums = Array.from({ length: this.NARR_COUNT }, (_, i) => i + 1);
    await Promise.all([...Object.keys(this.files).map(load), ...nums.map(loadNarr), ...SFX_FILES.map(loadSfx)]);
  }

  /** hook the decoded music / beds into the graph (called once, right as the game starts) */
  _startFiles() {
    const now = this.ctx.currentTime;
    if (this.buffers.music) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.buffers.music; s.loop = true; s.connect(this.fileMusic); s.start();
      this._ramp(this.fileMusic.gain, 1, now, 4);
      this._ramp(this.procMusic.gain, 0.0001, now, 4); // recorded music only
      this.useMusicFile = true;
      this.keyMul = 0.75;
    }
    if (this.buffers.ambience) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.buffers.ambience; s.loop = true; s.connect(this.fileAmb); s.start();
      // layer it over the procedural breeze (which still follows the wind), rising toward night
      this._ramp(this.fileAmb.gain, AMB_FILE_LEVEL[this.phase] || 0.25, now, 4);
      this._ramp(this.procAmb.gain, 0.55, now, 4);
      this.hasAmbFile = true;
    }
    // recorded breeze (follows the wind) + stream replace the synthesized noise beds
    if (this.sfxBuf.breeze && this.sfxBuf.stream) {
      const loop = (buf, gain) => {
        const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
        const g = this.ctx.createGain(); g.gain.value = 0.0001;
        s.connect(g); g.connect(this.amb); s.start();
        this._ramp(g.gain, gain, now, 4);
        return g;
      };
      this.breezeFile = WORLD.breezeGain === 0 ? null : loop(this.sfxBuf.breeze, 0.05 + 0.2 * this.windV); // 0 = no wind
      this.streamFile = WORLD.streamGain === 0 ? null : loop(this.sfxBuf.stream, WORLD.streamGain || 0.045); // barely there: a hint of water, never over anything
      this._ramp(this.procAmb.gain, 0.0001, now, 4);
      setTimeout(() => { try { this.procAmb.disconnect(); } catch (e) {} }, 4500); // fully off, not just silent
      this.recordedBeds = true;
    }
  }

  /* ---------- noise & reverb ---------- */
  _makeNoise() {
    const c = this.ctx, sr = c.sampleRate;
    const mk = (sec, fn) => {
      const b = c.createBuffer(1, sr * sec, sr), d = b.getChannelData(0);
      fn(d);
      return b;
    };
    this.white = mk(2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    this.pink = mk(4, d => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    });
    this.brown = mk(4, d => {
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.5;
      }
    });
  }

  _impulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  _ramp(param, v, now, dur, linear = false) {
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(0.0001, param.value), now);
    if (linear) param.linearRampToValueAtTime(v, now + dur);
    else param.exponentialRampToValueAtTime(Math.max(0.0001, v), now + dur);
  }

  /* ---------- ambience: breeze (brown noise) + stream (pink noise) ---------- */
  _startAmbience() {
    const c = this.ctx;
    const b = c.createBufferSource(); b.buffer = this.brown; b.loop = true;
    const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 420; bf.Q.value = 0.5;
    this.breeze = c.createGain(); this.breeze.gain.value = 0.16;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    this.breezeLfo = c.createGain(); this.breezeLfo.gain.value = 0.07;
    lfo.connect(this.breezeLfo); this.breezeLfo.connect(this.breeze.gain);
    const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.043;
    const lg2 = c.createGain(); lg2.gain.value = 160;
    lfo2.connect(lg2); lg2.connect(bf.frequency);
    b.connect(bf); bf.connect(this.breeze); this.breeze.connect(this.procAmb);

    const w = c.createBufferSource(); w.buffer = this.pink; w.loop = true;
    const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1500; wf.Q.value = 0.7;
    const wg = c.createGain(); wg.gain.value = 0.05;
    const wl = c.createOscillator(); wl.frequency.value = 0.31;
    const wlg = c.createGain(); wlg.gain.value = 0.015;
    wl.connect(wlg); wlg.connect(wg.gain);
    w.connect(wf); wf.connect(wg); wg.connect(this.procAmb);

    [b, lfo, lfo2, w, wl].forEach(n => n.start());
  }

  /** v: 0 (still) … 1 (breezy) */
  setWind(v) {
    if (!this.ready || Math.abs(v - this.windV) < 0.02) return;
    this.windV = v;
    const now = this.ctx.currentTime;
    this.breeze.gain.setTargetAtTime(0.045 + 0.14 * v, now, 1.2);
    if (this.breezeFile) this.breezeFile.gain.setTargetAtTime(0.05 + 0.2 * v, now, 1.2);
    this.breezeLfo.gain.setTargetAtTime(0.02 + 0.06 * v, now, 1.2);
  }

  /* ---------- procedural music scheduler ---------- */
  _musicLevel(p) { return 0.55 * (1 - 0.15 * p); }
  _barLen() { return [8, 9.5, 11, 13][Math.min(3, Math.round(this.phaseF))]; }

  _tick() {
    if (!this.ready || this.silent) return;
    const now = this.ctx.currentTime;
    if (!this.useMusicFile) { // synthesized music only as a fallback when music-loop.mp3 is missing
      while (this.nextBar < now + 1.0) {
        const len = this._barLen();
        this._scheduleBar(this.nextBar, len);
        this.nextBar += len;
      }
    }
    if (!WORLD.noDrip && now > this.nextDrip) { // a soft drip from the stream now and then
      if (this.sfxBuf.drop) this.play('drop', 0, 0.12, 'surprise'); else this._drop(now + 0.05, 0.012);
      this.nextDrip = now + rand(5, 11);
    }
    const crick = clamp((this.phaseF - 1.6) / 0.8) * (1 - clamp((this.phaseF - 2.7) / 0.4));
    if (crick > 0 && !WORLD.noCrickets && !this.hasAmbFile && now > this.nextCricket) { // the night recording has real crickets
      this._cricket(now + 0.05, 0.006 * crick);
      this.nextCricket = now + rand(1.5, 4.5);
    }
  }

  _scheduleBar(t, len) {
    const p = Math.min(3, Math.round(this.phaseF));
    const chord = CHORDS[this.barIdx++ % CHORDS.length];
    const pg = [0.05, 0.048, 0.044, 0.038][p];
    if (!this.useMusicFile) chord.forEach(f => this._pad(f, t, len, pg));
    const per = this.useMusicFile ? [2, 2, 1, 1][p] : [4, 3, 2, 1][p];
    const prob = this.useMusicFile ? [0.5, 0.45, 0.4, 0.25][p] : [0.8, 0.7, 0.55, 0.3][p];
    const scale = MELODY[p];
    for (let k = 0; k < per; k++) {
      if (Math.random() > prob) continue;
      this.melIdx = clamp(this.melIdx + [-1, 0, 1, 1, -1][(Math.random() * 5) | 0], 0, scale.length - 1);
      const f = scale[this.melIdx];
      const nt = t + (k + rand(0.1, 0.5)) * (len / per);
      if (p >= 2 || Math.random() < 0.35) this._bell(f, nt, [0.05, 0.045, 0.04, 0.03][p], 4.5, this.procMusic);
      else this._flute(f, nt, len / per * 0.9, 0.05, this.procMusic);
    }
  }

  _pad(f, t, len, g) {
    const c = this.ctx;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(g, t + 2.8);
    env.gain.setValueAtTime(g, t + len);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len + 4.5);
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = Math.min(2200, f * 6); filt.Q.value = 0.3;
    [-6, 6].forEach((det, i) => {
      const o = c.createOscillator();
      o.type = i ? 'sine' : 'triangle';
      o.frequency.value = f; o.detune.value = det;
      o.connect(filt); o.start(t); o.stop(t + len + 4.7);
    });
    filt.connect(env); env.connect(this.procMusic);
  }

  _flute(f, t, dur, g, dest) {
    const c = this.ctx;
    f *= this.keyMul;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(g, t + 0.35);
    env.gain.exponentialRampToValueAtTime(g * 0.7, t + Math.max(0.5, dur * 0.7));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.9);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
    const g2 = c.createGain(); g2.gain.value = 0.07;
    const vib = c.createOscillator(); vib.frequency.value = 4.8;
    const vg = c.createGain();
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + 0.7);
    vib.connect(vg); vg.connect(o.frequency);
    o.connect(env); o2.connect(g2); g2.connect(env);
    // breath
    const n = c.createBufferSource(); n.buffer = this.white;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 2;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(g * 0.12, t + 0.12);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    n.connect(nf); nf.connect(ng); ng.connect(dest);
    env.connect(dest);
    const end = t + dur + 1;
    [o, o2, vib].forEach(x => { x.start(t); x.stop(end); });
    n.start(t); n.stop(t + 0.7);
  }

  _bell(f, t, g, dur = 3, dest = this.sfx) {
    const c = this.ctx;
    f *= this.keyMul;
    [[1, 1], [2.0, 0.3], [2.76, 0.22], [5.4, 0.07]].forEach(([r, a]) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * r;
      const e = c.createGain();
      const d = dur / Math.pow(r, 0.6);
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(g * a, t + 0.012);
      e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e); e.connect(dest); o.start(t); o.stop(t + d + 0.05);
    });
  }

  _sweep(f0, f1, t, dur, g, dest = this.sfx) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const e = c.createGain();
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.015);
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    o.connect(e); e.connect(dest); o.start(t); o.stop(t + dur + 0.1);
  }

  _swish(t, dur, g, f0, f1, buf = this.white) {
    const c = this.ctx;
    const n = c.createBufferSource(); n.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const e = c.createGain();
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + dur * 0.35);
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(e); e.connect(this.sfx);
    n.start(t); n.stop(t + dur + 0.05);
  }

  _drop(t, g) {
    this._sweep(1500, 520, t, 0.12, g);
    this._bell(NOTE.D6, t + 0.04, g * 0.4, 0.9);
  }

  _cricket(t, g) {
    const c = this.ctx;
    const o = c.createOscillator(); o.frequency.value = 4300;
    const e = c.createGain(); e.gain.value = 0;
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.07;
      e.gain.setValueAtTime(0, s);
      e.gain.linearRampToValueAtTime(g, s + 0.015);
      e.gain.linearRampToValueAtTime(0, s + 0.045);
    }
    o.connect(e); e.connect(this.sfx); o.start(t); o.stop(t + 0.3);
  }

  _breathSwell(t, g = 0.03) {
    const c = this.ctx;
    const n = c.createBufferSource(); n.buffer = this.pink; n.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800;
    const e = c.createGain();
    e.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 2; i++) {
      e.gain.exponentialRampToValueAtTime(g, t + i * 8 + 4);
      e.gain.exponentialRampToValueAtTime(0.0001, t + i * 8 + 8);
    }
    n.connect(f); f.connect(e); e.connect(this.amb);
    n.start(t); n.stop(t + 16.2);
  }

  /* ---------- phases ---------- */
  setPhaseF(f) { this.phaseF = f; }

  setPhase(p, dur = 12) {
    this.phase = p;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._ramp(this.lowpass.frequency, [18000, 5200, 1900, 650][p], now, dur);
    this._ramp(this.music.gain, this._musicLevel(p), now, dur);
    this._ramp(this.sfxFilter.frequency, [14000, 9000, 5200, 3200][p], now, dur);
    this._ramp(this.sfx.gain, [0.85, 0.75, 0.65, 0.45][p], now, dur);
    if (this.hasAmbFile) this._ramp(this.fileAmb.gain, AMB_FILE_LEVEL[p], now, dur);
  }

  /**
   * Narration point n (1…17).
   * mode 'big'   = phase transition: chime arpeggio + breathing swell
   *      'soft'  = rest moment: one soft chime
   *      'prompt'= invitation before a task: voice only (silent without a file)
   * Plays assets/audio/narration-n.(mp3|m4a) if present, ducking the music under it.
   * Returns seconds until the voice has finished (0 when there is no voice file).
   */
  narrate(n, mode = 'soft') {
    if (!this.ready || this.silent) return 0;
    const c = this.ctx, now = c.currentTime;
    const big = mode === 'big';
    const buf = this.narr[n];
    if (mode === 'prompt' && !buf) return 0;
    // the only "listen" bell is the phase-change chime; everywhere else the voice itself is the cue
    if (big) {
      if (this.sfxBuf['chime-transition']) this.play('chime-transition', 0, 1, 'cue');
      else {
        [NOTE.G5, NOTE.D5, NOTE.B4, NOTE.G4].forEach((f, i) => this._bell(f, now + 0.4 + i * 0.6, 0.08, 4.5));
        this._breathSwell(now + 1);
      }
    }
    if (!buf) return 0;
    // a success sound that just started gets a moment before the voice comes in
    const justActed = now - this.lastActionAt < 1.5;
    let delay = big ? 2.2 : mode === 'prompt' ? 0.3 : justActed ? 1.2 : 0.4;
    // never two voices at once: a line that comes while another still speaks waits for it, with a breath between
    if (this.voiceEnd > now + delay - 0.7) delay = this.voiceEnd - now + 0.7;
    const s = c.createBufferSource();
    s.buffer = buf; s.connect(this.voice); s.start(now + delay);
    this.voiceEnd = now + delay + buf.duration;
    const hold = Math.max(big ? 16 : 0, delay + buf.duration + 1.2);
    // voice priority: music dips, ambience dips, a sound still ringing steps back
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setValueAtTime(Math.max(0.0001, this.duck.gain.value), now);
    this.duck.gain.setTargetAtTime(0.5, now + delay - 0.3, 0.4);
    this.duck.gain.setTargetAtTime(1, now + hold, 1.5);
    this.amb.gain.cancelScheduledValues(now);
    this.amb.gain.setTargetAtTime(0.45, now + delay - 0.3, 0.4);
    this.amb.gain.setTargetAtTime(0.9, now + hold, 1.5);
    if (this.cur && this.cur.end > now + delay && this.cur.name !== 'chime-transition') {
      this.cur.g.gain.setTargetAtTime(this.cur.level * 0.4, now + delay - 0.2, 0.3);
    }
    return delay + buf.duration;
  }

  fadeToSilence(sec = 80) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.exponentialRampToValueAtTime(0.0001, now + sec);
    g.setValueAtTime(0, now + sec + 0.05);
    clearTimeout(this._silenceTimer);
    this._silenceTimer = setTimeout(() => {
      this.silent = true;
      if (this.ctx) this.ctx.suspend().catch(() => {});
    }, (sec + 1) * 1000);
  }

  /** the good-night room: ambience and effects fade away, the music keeps playing softly */
  toNightMusic(sec = 8) {
    if (!this.ready) return;
    clearTimeout(this._silenceTimer);
    this.silent = false;
    this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    this._ramp(this.master.gain, 0.85, now, 2);
    this._ramp(this.amb.gain, 0.0001, now, sec);
    this._ramp(this.sfx.gain, 0.0001, now, sec);
    this._ramp(this.music.gain, this._musicLevel(3), now, sec);
    this._ramp(this.lowpass.frequency, 1100, now, sec);
  }
  /** leaving the good-night room for the shelf */
  fadeOutAll(sec = 1) {
    if (!this.ready) return;
    const now = this.ctx.currentTime, g = this.master.gain;
    g.cancelScheduledValues(now); g.setValueAtTime(Math.max(0.0001, g.value), now); g.linearRampToValueAtTime(0.0001, now + sec);
  }

  /** used by dev phase-skip when going back from the dream */
  restore() {
    if (!this.ready) return;
    clearTimeout(this._silenceTimer);
    this.silent = false;
    this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    this._ramp(this.master.gain, 0.85, now, 2);
    this._ramp(this.amb.gain, 0.9, now, 2);
    if (this.nextBar < now) this.nextBar = now + 0.2;
  }

  /* ---------- sound effects ---------- */

  /**
   * kind: 'action' (default) — the child's own touch: one at a time, half level under the voice
   *       'cue'      — system cue (phase chime): plays as is
   *       'surprise' — a hidden detail the child found: silent during a task or the voice
   */
  play(name, i = 0, gain = 1, kind = 'action') {
    if (!this.ready || this.silent) return;
    const st = this.stats;
    if (kind === 'surprise' && (this.taskOn || this.voiceOn())) { st.skipped++; return; }
    if (name.startsWith('seq-')) { // a growing set: step i of the row (already in tune — no pitch steps)
      const n = SEQ[name.slice(4)] || 1;
      name = `${name}-${Math.min(Math.max(0, i), n - 1) + 1}`; i = 0;
    }
    // animal calls (chirp, hoot, hop, sigh…) broke the calm flow → soft chimes instead
    let rate = 0;
    if (name in SFX_SWAP) {
      const sw = SFX_SWAP[name];
      if (!sw) return;
      rate = sw.rate(i); gain *= sw.gain; name = sw.to;
    }
    const t = this.ctx.currentTime + 0.01;
    const buf = this.sfxBuf[name];
    if (buf) {
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      if (name === 'star' || name === 'lantern' || name === 'fold' || name === 'dream') s.playbackRate.value = STEP_RATE[i % 5];
      else if (name === 'berry' || name === 'hop') s.playbackRate.value = rand(0.94, 1.06);
      if (rate) s.playbackRate.value = rate;
      if (TUNE[name]) s.playbackRate.value *= TUNE[name];
      const len = buf.duration / s.playbackRate.value;
      // never the same sound again before it has finished
      const key = name + '|' + (i % 5);
      if (kind !== 'cue' && t - (this.lastPlay[key] ?? -99) < len * 0.9) { st.skipped++; return; }
      this.lastPlay[key] = t;
      if (kind !== 'cue' && this.voiceOn()) { gain *= 0.5; st.duringVoice++; }
      // one action sound at a time: the one still ringing fades out softly
      const prev = this.cur;
      if (kind !== 'cue' && prev && prev.end > t && prev.name !== 'chime-transition') {
        st.overlaps++;
        prev.g.gain.cancelScheduledValues(t);
        prev.g.gain.setValueAtTime(Math.max(0.0001, prev.g.gain.value), t);
        prev.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        try { prev.src.stop(t + 0.35); } catch (e) {}
      }
      st.plays++;
      const g = this.ctx.createGain();
      g.gain.value = (SFX_GAIN[name] || 1) * gain;
      if (kind !== 'cue') {
        this.cur = { src: s, g, name, end: t + len, level: g.gain.value };
        this.lastActionAt = t;
      }
      if (name === 'chime-transition') {
        // the phase-change chime felt harsh: quieter, darker (lowpass) and swelling in softly
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.5;
        const lvl = g.gain.value * 0.4;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(lvl, t + 1.2);
        s.playbackRate.value = 0.94;
        s.connect(lp); lp.connect(g); g.connect(this.sfx);
      } else s.connect(g), g.connect(this.sfx);
      s.start(t);
      if (gain >= 0.5) { // the ambience steps back a little so the child's action is clearly heard
        this.amb.gain.cancelScheduledValues(t);
        this.amb.gain.setTargetAtTime(0.5, t, 0.08);
        this.amb.gain.setTargetAtTime(0.9, t + Math.min(2, buf.duration), 0.6);
      }
      return;
    }
    switch (name) {
      case 'fold': {
        const f = [NOTE.B4, NOTE.A4, NOTE.G4, NOTE.E4][i % 4];
        this._bell(f, t, 0.07, 2.6);
        this._bell(f * 0.75, t + 0.28, 0.045, 3);
        this._swish(t, 0.6, 0.012, 3000, 900);
        break;
      }
      case 'chirp':
        this._sweep(2300, 3200, t, 0.07, 0.02);
        this._sweep(2500, 3400, t + 0.13, 0.07, 0.016);
        break;
      case 'nest':
        [NOTE.G5, NOTE.D5, NOTE.G4].forEach((f, k) => this._bell(f, t + k * 0.35, 0.06, 4));
        break;
      case 'pick':
        this._bell(NOTE.E5, t, 0.035, 1.2);
        break;
      case 'berry': {
        const f = [NOTE.D5, NOTE.E5, NOTE.G5][i % 3];
        this._sweep(f, f * 0.98, t, 0.5, 0.06);
        this._bell(f, t, 0.04, 1.8);
        break;
      }
      case 'leaf':
        this._swish(t, 1.1, 0.04, 2200, 500);
        this._bell(NOTE.E4, t + 0.5, 0.06, 4);
        this._bell(NOTE.B4, t + 0.9, 0.04, 4);
        break;
      case 'hop':
        this._sweep(200, 120, t, 0.18, 0.06);
        this._swish(t, 0.2, 0.01, 900, 400);
        break;
      case 'burrow':
        [NOTE.D5, NOTE.B4, NOTE.G4].forEach((f, k) => this._bell(f, t + k * 0.4, 0.06, 4));
        break;
      case 'lantern': {
        const f = [NOTE.G4, NOTE.B4, NOTE.D5][i % 3];
        this._bell(f, t, 0.07, 5);
        this._flute(f / 2, t + 0.1, 1.4, 0.025, this.sfx);
        break;
      }
      case 'calm':
        this._flute(NOTE.G4, t, 2.5, 0.04, this.sfx);
        this._bell(NOTE.D5, t + 0.8, 0.04, 4);
        break;
      case 'sparkle':
        for (let k = 0; k < 7; k++) this._bell(PENTA_HI[(Math.random() * 5) | 0], t + k * 0.13, 0.022, 1.6);
        break;
      case 'star': {
        const f = [NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.B5][i % 5];
        this._bell(f, t, 0.06, 5);
        break;
      }
      case 'glow': { // mushroom
        const c = this.ctx;
        const o = c.createOscillator(); o.frequency.value = NOTE.E4;
        const v = c.createOscillator(); v.frequency.value = 3;
        const vg = c.createGain(); vg.gain.value = 6;
        v.connect(vg); vg.connect(o.frequency);
        const e = c.createGain();
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.045, t + 0.5);
        e.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        o.connect(e); e.connect(this.sfx);
        o.start(t); v.start(t); o.stop(t + 2.5); v.stop(t + 2.5);
        this._bell(NOTE.B5, t + 0.2, 0.02, 2.5);
        break;
      }
      case 'drop':
        this._drop(t, 0.06);
        break;
      case 'hoot':
        this._sweep(380, 335, t, 0.45, 0.045);
        this._sweep(370, 325, t + 0.65, 0.55, 0.04);
        break;
      case 'dream': { // dream bubble — one soft harmonic tone
        const f = [NOTE.G4, NOTE.B4, NOTE.D5, NOTE.E5, NOTE.A4][i % 5];
        if (i % 2) this._flute(f, t, 1.6, 0.035, this.sfx);
        else this._bell(f, t, 0.05, 4.5);
        break;
      }
      case 'whisper':
        this._bell(PENTA_HI[(Math.random() * 5) | 0], t, 0.012, 3);
        break;
      case 'bubble':
        this._bell(PENTA_HI[(Math.random() * 5) | 0], t, 0.02, 2.5);
        break;
      case 'sigh':
        break; // no synthesized version: silent unless the file exists
      case 'stroke':
      case 'soft':
        this._bell(MELODY[0][(Math.random() * 6) | 0] * 2, t, 0.012, 1.2);
        break;
    }
  }

  /** the finger let go early: the sound that belonged to that press lets go too */
  fadeCurrent(sec = 0.6) {
    const c = this.cur;
    if (!c || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (c.end <= now) return;
    c.g.gain.cancelScheduledValues(now);
    c.g.gain.setValueAtTime(Math.max(0.0001, c.g.gain.value), now);
    c.g.gain.exponentialRampToValueAtTime(0.0001, now + sec);
    try { c.src.stop(now + sec + 0.05); } catch (e) {}
    c.end = now;
    this.lastPlay[c.name + '|0'] = -99; // pressing again may start it fresh
  }

  /* ---------- the stroking melody ----------
     While the finger strokes, a soft lullaby (sfx/stroke-melody.mp3, a seamless loop) rises;
     when the finger rests it fades, and it picks up where it left off on the next stroke —
     the touch "plays" the melody. strokeEnd() lets it go for good when the task is done. */
  strokeTouch(amount = 1) {
    if (!this.ready || this.silent) return;
    const buf = this.sfxBuf['stroke-melody'];
    if (!buf) return;
    const c = this.ctx, now = c.currentTime;
    if (!this.melody) {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      s.playbackRate.value = TUNE['stroke-melody'] || 1;
      const g = c.createGain(); g.gain.value = 0.0001;
      s.connect(g); g.connect(this.sfx); s.start(now);
      this.melody = { s, g };
      // the melody is THE sound of the stroke: anything still ringing steps aside
      if (this.cur && this.cur.end > now) {
        this.cur.g.gain.setTargetAtTime(0.0001, now, 0.15);
        this.cur.end = now;
      }
    }
    const lvl = (SFX_GAIN['stroke-melody'] || 1) * clamp(amount, 0.4, 1) * (this.voiceOn() ? 0.5 : 1);
    const g = this.melody.g.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.setTargetAtTime(lvl, now, 0.12);        // rises with the touch
    g.setTargetAtTime(0.0001, now + 0.45, 0.4); // and settles if the finger rests
    this.lastActionAt = now;
  }

  strokeEnd(sec = 1.4) {
    if (!this.melody || !this.ctx) return;
    const now = this.ctx.currentTime, { s, g } = this.melody;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + sec);
    try { s.stop(now + sec + 0.1); } catch (e) {}
    this.melody = null;
  }
}
