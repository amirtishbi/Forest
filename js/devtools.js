'use strict';
/* ============================================================
   מצב מפתח (developer mode) — only for Amir.
   Turn on:  any page with ?dev=shoreket   (saved on this device, localStorage 'forestDev')
   Turn off: ?dev=off
   In a world: 🛠 panel (jump to any stage / task, skip, replay the line) + ⚑ quick-mark button.
   Every mark is saved on the device; dev.html shows them all and copies a text report for Claude.
   With the mode off this file does nothing and the old corner dot stays hidden (style.css).
   ============================================================ */
(function () {
  const KEY = 'forestDev', CODE = 'shoreket', MARKS = 'forestDevMarks';
  const q = new URLSearchParams(location.search);
  try {
    if (q.get('dev') === CODE) localStorage.setItem(KEY, '1');
    if (q.get('dev') === 'off') localStorage.removeItem(KEY);
  } catch (e) { /* private mode */ }
  let on = false;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) {}

  const WORLDS = {
    forest: { name: 'יער', icon: '🌲', audio: 'assets/audio/', page: 'forest.html' },
    sea: { name: 'ים', icon: '🌊', audio: 'sea/audio/', page: 'sea.html' },
    snow: { name: 'שלג', icon: '❄️', audio: 'snow/audio/', page: 'snow.html' },
    mountain: { name: 'הר', icon: '⛰️', audio: 'mountain/audio/', page: 'mountain.html' },
    lake: { name: 'אגם', icon: '🦌', audio: 'lake/audio/', page: 'lake.html' },
    menu: { name: 'מדף', icon: '📚', audio: 'menu/audio/', page: 'index.html' },
  };
  const STATE = { intro: 'פתיחה', prompt: 'הזמנה', active: 'מחכה לילד', pause: 'מנוחה', waitPhase: 'בין שלבים', transition: 'מעבר', dream: 'חלום' };
  const TAGS = ['סאונד', 'טקסט', 'הגייה', 'תזמון', 'ווליום', 'ויזואל', 'מגע', 'אנגלית', 'באג'];
  const file = (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  const here = WORLDS[file] ? file : file === 'dev' ? 'dev' : file === 'index' || file === '' ? 'menu' : file;

  /* ---------- marks (shared by every page) ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(MARKS) || '[]'); } catch (e) { return []; } };
  const save = list => { try { localStorage.setItem(MARKS, JSON.stringify(list)); } catch (e) {} };
  const addMark = m => { const l = load(); m.id = Date.now() + '-' + Math.random().toString(36).slice(2, 6); m.at = Date.now(); l.push(m); save(l); return l.length; };
  const delMark = id => save(load().filter(m => m.id !== id));

  /* ---------- line texts (Hebrew from record.html + README, English from lines.tsv) ---------- */
  const cache = {};
  async function txt(url) { try { const r = await fetch(url, { cache: 'no-store' }); return r.ok ? await r.text() : ''; } catch (e) { return ''; } }
  const ENTRY = /\{\s*n:\s*(\d+),\s*when:\s*'([^']*)',\s*kind:\s*'([^']*)',\s*text:\s*'([^']*)'/g;
  let recP = null, readP = null;
  function lines(w) {
    if (cache[w]) return cache[w];
    recP = recP || txt('record.html');
    readP = readP || txt('README.md');
    cache[w] = Promise.all([recP, readP, txt(WORLDS[w].audio + 'en/lines.tsv')]).then(([rec, readme, tsv]) => {
      const out = new Map();
      const get = n => { if (!out.has(n)) out.set(n, { n }); return out.get(n); };
      let block = '';
      if (w === 'forest') {
        const a = rec.indexOf('const FOREST_LINES'); block = a < 0 ? '' : rec.slice(a, rec.indexOf('];', a));
        // lines 1–7 are no longer on the recording page; their text is in the README table
        readme.split('\n').forEach(r => { const m = r.match(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/); if (m) Object.assign(get(+m[1]), { when: m[2], he: m[3] }); });
      } else {
        const a = rec.search(new RegExp(`\\n\\s+${w}: \\{ title:`));
        if (a >= 0) { const rest = rec.slice(a + 5); const b = rest.search(/\n\s+[a-z]+: \{ title:|\n\};/); block = b < 0 ? rest : rest.slice(0, b); }
      }
      for (const m of block.matchAll(ENTRY)) Object.assign(get(+m[1]), { when: m[2], kind: m[3], he: m[4] });
      tsv.split('\n').forEach(r => { const m = r.match(/^(\d+)\t(.+)$/); if (m) get(+m[1]).en = m[2].trim(); });
      return new Map([...out.entries()].sort((x, y) => x[0] - y[0]));
    });
    return cache[w];
  }

  /* ---------- sounds of a world: read its window.WORLD (no list to keep in sync) ---------- */
  const sfxCache = {};
  let defaultSfx = null;
  function sounds(w) {
    if (sfxCache[w]) return sfxCache[w];
    sfxCache[w] = (async () => {
      if (w === 'menu') {
        const names = ['music', 'lamp', 'book-1', 'book-last-1', 'book-2', 'book-last-2', 'book-3', 'book-last-3', 'book-4', 'book-last-4', 'book-5', 'book-last-5'];
        return names.map(n => ({ name: n, url: `menu/audio/${n}.mp3` }));
      }
      const html = await txt(WORLDS[w].page);
      const m = html.match(/<script>\s*(?:\/\/[^\n]*\n\s*)*window\.WORLD\s*=([\s\S]*?)<\/script>/);
      let world = {};
      if (m) { try { const fake = {}; new Function('window', 'window.WORLD =' + m[1])(fake); world = fake.WORLD || {}; } catch (e) { /* keep defaults */ } }
      if (!world.sfx) {
        if (!defaultSfx) { const a = await txt('js/audio.js'); const d = a.match(/WORLD\.sfx \|\| \[([\s\S]*?)\]\)/); defaultSfx = d ? [...d[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : []; }
        world.sfx = defaultSfx;
      }
      const base = world.audio || WORLDS[w].audio;
      const seq = Object.entries(world.seq || {}).flatMap(([k, n]) => Array.from({ length: n }, (_, j) => `seq-${k}-${j + 1}`));
      return [{ name: 'music-loop', url: base + 'music-loop.mp3' }].concat([...world.sfx, ...seq].map(n => ({ name: n, url: `${base}sfx/${n}.mp3` })));
    })();
    return sfxCache[w];
  }

  /* ---------- report text ---------- */
  const fmtDate = d => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  function targetLabel(t, lang) {
    if (!t || t.type === 'general') return 'כללי';
    if (t.type === 'line') return `משפט ${t.n}${lang === 'en' ? ' (אנגלית)' : ''}${t.text ? ` — "${t.text}"` : ''}`;
    if (t.type === 'sfx') return `צליל ${t.name}${t.text ? ` (${t.text})` : ''}`;
    return t.name || '';
  }
  function report(filter) {
    const list = filter ? load().filter(filter) : load();
    if (!list.length) return 'אין סימונים.';
    const out = [`${filter ? 'דוח סאונד' : 'דוח מצב מפתח'} — לילה טוב (${fmtDate(new Date())})`, `סה"כ ${list.length} סימונים`, ''];
    const order = Object.keys(WORLDS);
    const by = {};
    list.forEach(m => (by[m.world] = by[m.world] || []).push(m));
    Object.keys(by).sort((a, b) => order.indexOf(a) - order.indexOf(b)).forEach(w => {
      const W = WORLDS[w] || { name: w, icon: '•' };
      out.push(`${W.icon} ${W.name}`);
      by[w].forEach((m, i) => {
        out.push(`${i + 1}. ${m.tags && m.tags.length ? '[' + m.tags.join(', ') + '] ' : ''}${targetLabel(m.target, m.lang)}`);
        const where = [m.lang === 'en' ? 'אנגלית' : null, m.phaseName, m.task ? `משימה ${m.task}` : null, m.clock, m.from === 'dev' ? 'מלוח המפתח' : m.from === 'sound' ? 'ממצב סאונד' : null].filter(Boolean).join(' · ');
        if (where) out.push(`   איפה: ${where}`);
        if (m.recent && m.recent.length) out.push(`   צלילים אחרונים: ${m.recent.join(', ')}`);
        if (m.note) out.push(`   הערה: ${m.note}`);
      });
      out.push('');
    });
    return out.join('\n').trim();
  }

  /* ---------- UI bits (styles injected so pages stay untouched) ---------- */
  const css = `
  .dv-btn{font:600 14px system-ui,-apple-system,Arial,sans-serif;color:#fff;background:rgba(255,255,255,.14);border:0;border-radius:10px;padding:8px 11px;cursor:pointer;-webkit-tap-highlight-color:transparent}
  .dv-btn:active{transform:scale(.96)} .dv-btn.cur{background:#f2c46d;color:#2a2208} .dv-btn.done{opacity:.55}
  #dvFab,#dvFlag{position:fixed;z-index:60;width:46px;height:46px;border-radius:50%;border:0;font-size:22px;line-height:46px;padding:0;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)}
  #dvFab{left:10px;top:10px;background:rgba(20,22,52,.85);color:#fff}
  #dvFlag{left:10px;bottom:10px;background:#e86a6a;color:#fff}
  #dvNav{position:fixed;z-index:60;left:64px;bottom:12px;display:flex;gap:6px;direction:rtl}
  #dvNav .dv-btn{background:rgba(20,22,52,.85);padding:10px 14px;box-shadow:0 4px 14px rgba(0,0,0,.35)}
  #dvPanel{position:fixed;z-index:60;left:64px;top:10px;max-width:min(560px,calc(100vw - 80px));max-height:calc(100vh - 20px);overflow:auto;background:rgba(14,15,38,.93);color:#e7e3ff;border-radius:14px;padding:10px;font:13px system-ui,-apple-system,Arial,sans-serif;direction:rtl;box-shadow:0 8px 30px rgba(0,0,0,.45)}
  #dvPanel[hidden]{display:none} #dvPanel .row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}
  #dvPanel .lbl{color:#b9b3d6;min-width:52px} #dvPanel .st{color:#b9b3d6;font-variant-numeric:tabular-nums}
  #dvSheet{position:fixed;inset:0;z-index:80;background:rgba(5,6,20,.6);display:flex;align-items:center;justify-content:center;direction:rtl}
  #dvSheet .box{background:#1f1d40;color:#f3eedf;border-radius:16px;padding:12px 14px;width:min(560px,94vw);max-height:94vh;overflow:auto;font:15px system-ui,-apple-system,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)}
  #dvSheet h3{margin:0 0 4px;color:#f2c46d;font-size:17px} #dvSheet .where{color:#b9b3d6;font-size:12.5px;margin-bottom:8px}
  #dvSheet .sec{color:#b9b3d6;font-size:12.5px;margin:8px 0 4px}
  #dvSheet .chips{display:flex;flex-wrap:wrap;gap:6px}
  #dvSheet .chip{font:inherit;font-size:14px;border:2px solid #3b3870;background:#262449;color:#f3eedf;border-radius:99px;padding:6px 12px;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #dvSheet .chip.on{border-color:#f2c46d;background:#4a3f1c}
  #dvSheet textarea{width:100%;box-sizing:border-box;min-height:54px;margin-top:4px;border-radius:10px;border:1px solid #3b3870;background:#141331;color:#fff;font:inherit;padding:8px;resize:vertical}
  #dvSheet .acts{display:flex;gap:8px;margin-top:10px} #dvSheet .acts button{flex:1;font:600 15px inherit;border:0;border-radius:12px;padding:12px;cursor:pointer}
  #dvSheet .ok{background:#f2c46d;color:#2a2208} #dvSheet .no{background:#3b3870;color:#fff}
  #dvToast{position:fixed;z-index:90;top:12px;left:50%;transform:translateX(-50%);background:#000c;color:#fff;padding:9px 16px;border-radius:12px;font:14px system-ui,Arial,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s;direction:rtl}
  #dvToast.show{opacity:1}`;
  function injectCss() { if (document.getElementById('dvCss')) return; const s = document.createElement('style'); s.id = 'dvCss'; s.textContent = css; document.head.appendChild(s); }
  const el = (tag, attrs = {}, kids = []) => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'on') Object.entries(v).forEach(([ev, fn]) => e.addEventListener(ev, fn)); else e.setAttribute(k, v); }); kids.forEach(k => k && e.appendChild(k)); return e; };
  let toastT = 0;
  function toast(msg) {
    injectCss();
    let t = document.getElementById('dvToast');
    if (!t) { t = el('div', { id: 'dvToast' }); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
  }

  /** the mark sheet: ctx = where it happened, targets = [{type, n|name, text, label}], first one pre-selected */
  function openSheet(ctx, targets, opts = {}) {
    injectCss();
    if (document.getElementById('dvSheet')) return;
    let pick = opts.pick ?? 0, picked = false;
    const tags = new Set();
    const wrap = el('div', { id: 'dvSheet' });
    const box = el('div', { class: 'box' });
    const stop = e => e.stopPropagation();
    ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'mousedown', 'click'].forEach(ev => wrap.addEventListener(ev, stop));
    box.appendChild(el('h3', { text: '⚑ מה לסמן?' }));
    const where = [WORLDS[ctx.world] ? WORLDS[ctx.world].icon + ' ' + WORLDS[ctx.world].name : ctx.world, ctx.lang === 'en' ? 'אנגלית' : null, ctx.phaseName, ctx.task ? `משימה ${ctx.task}` : null, ctx.clock].filter(Boolean).join(' · ');
    box.appendChild(el('div', { class: 'where', text: where }));
    box.appendChild(el('div', { class: 'sec', text: 'על מה?' }));
    const tChips = el('div', { class: 'chips' });
    targets.forEach((t, i) => {
      const c = el('button', { class: 'chip' + (i === pick ? ' on' : ''), type: 'button', text: t.label || targetLabel(t, ctx.lang), title: t.text || '' });
      c.addEventListener('click', () => { pick = i; picked = true; [...tChips.children].forEach((x, j) => x.classList.toggle('on', j === i)); });
      tChips.appendChild(c);
    });
    box.appendChild(tChips);
    box.appendChild(el('div', { class: 'sec', text: 'מה הבעיה? (אפשר כמה)' }));
    const gChips = el('div', { class: 'chips' });
    TAGS.forEach(g => {
      const c = el('button', { class: 'chip', type: 'button', text: g });
      c.addEventListener('click', () => {
        tags.has(g) ? tags.delete(g) : tags.add(g); c.classList.toggle('on', tags.has(g));
        // only "what you see" tags and no target chosen by hand → it's about the screen, not the last sound
        const gi = targets.findIndex(x => x.type === 'general');
        if (!picked && gi >= 0 && tags.size && [...tags].every(x => x === 'ויזואל' || x === 'מגע' || x === 'באג')) { pick = gi; [...tChips.children].forEach((x, j) => x.classList.toggle('on', j === gi)); }
      });
      gChips.appendChild(c);
    });
    box.appendChild(gChips);
    const note = el('textarea', { placeholder: 'מה לא טוב? למשל: נחתך בסוף, חזק מדי… (לא חובה)' });
    box.appendChild(note);
    const close = () => { wrap.remove(); opts.onClose && opts.onClose(); };
    const okB = el('button', { class: 'ok', type: 'button', text: 'שמירה ✓' });
    okB.addEventListener('click', () => {
      const t = targets[pick] || { type: 'general' };
      const n = addMark({ ...ctx, target: { type: t.type, n: t.n, name: t.name, text: t.text }, tags: [...tags], note: note.value.trim() });
      close(); toast(`נשמר ✓ · ${n} סימונים`); opts.onSaved && opts.onSaved(n);
    });
    const noB = el('button', { class: 'no', type: 'button', text: 'ביטול' });
    noB.addEventListener('click', close);
    box.appendChild(el('div', { class: 'acts' }, [okB, noB]));
    wrap.appendChild(box);
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    document.body.appendChild(wrap);
  }

  /* inside the installed app there is no address bar: 7 quick taps in the shelf's top-right corner toggle the mode */
  if (here === 'menu') {
    let taps = [];
    window.addEventListener('pointerdown', e => {
      if (e.clientX < innerWidth - 70 || e.clientY > 70) { taps = []; return; }
      const t = performance.now(); taps = taps.filter(x => t - x < 4000); taps.push(t);
      if (taps.length >= 7) {
        taps = [];
        try { on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, '1'); } catch (e2) {}
        alertLite(on ? 'מצב מפתח כבוי' : '🛠 מצב מפתח פעיל');
        setTimeout(() => location.reload(), 900);
      }
    }, true);
  }
  function alertLite(msg) { injectCss(); toast(msg); }

  window.DEV = { on, WORLDS, TAGS, lines, sounds, marks: load, addMark, delMark, clear: () => save([]), report, openSheet, toast, targetLabel, injectCss, CODE };
  if (!on || here === 'dev') return;
  document.body.classList.add('devmode');
  injectCss();

  /* ---------- the shelf (index.html): a link to the dev board + unlock ---------- */
  if (here === 'menu') {
    const fab = el('button', { id: 'dvFab', type: 'button', text: '🛠', 'aria-label': 'מצב מפתח' });
    fab.addEventListener('click', e => { e.stopPropagation(); location.href = 'dev.html'; });
    document.body.appendChild(fab);
    if (window.NightLock && NightLock.isLocked()) {
      const u = el('button', { class: 'dv-btn', type: 'button', text: '🔓 פתח נעילת לילה', style: 'position:fixed;z-index:95;left:64px;top:14px;background:#e86a6a' });
      u.addEventListener('click', e => { e.stopPropagation(); location.href = './?unlock'; });
      document.body.appendChild(u);
    }
    return;
  }
  if (!WORLDS[here]) return;

  /* ---------- in a world ---------- */
  const LANG = window.LANG === 'en' ? 'en' : 'he';
  const AM = typeof AudioManager !== 'undefined' ? AudioManager.prototype : null;
  const log = { voice: null, sfx: [] };     // what was heard last
  let voiceSrc = null;
  if (AM) {
    const nar = AM.narrate, play = AM.play;
    AM.narrate = function (n, mode) {
      const c = this.ctx;
      if (!c) return nar.call(this, n, mode);
      const make = c.createBufferSource;
      let src = null;
      c.createBufferSource = function () { src = make.call(c); return src; }; // the voice is the last source made
      let v;
      try { v = nar.call(this, n, mode); } finally { delete c.createBufferSource; }
      if (v && src) { voiceSrc = src; log.voice = { n, at: performance.now() }; }
      return v;
    };
    AM.play = function (name, i = 0, gain, kind) {
      if (this.ready && !this.silent) {
        let nm = name;
        if (name.startsWith('seq-')) nm = `${name}-${(i || 0) + 1}`;
        log.sfx.unshift({ name: nm, at: performance.now() }); log.sfx.length = Math.min(log.sfx.length, 8);
      }
      return play.call(this, name, i, gain, kind);
    };
  }
  const stopVoice = () => {
    const g = window.__game;
    try { if (voiceSrc) voiceSrc.stop(); } catch (e) {}
    voiceSrc = null;
    if (g && g.audio) g.audio.voiceEnd = 0;
    if (g) g.narrUntil = 0;
  };

  let texts = new Map();
  lines(here).then(m => { texts = m; });
  const lineText = n => { const L = texts.get(n); return L ? (LANG === 'en' ? L.en : L.he) || L.he || L.en || '' : ''; };
  const phaseNames = [...document.querySelectorAll('#devPanel [data-phase]')].map(b => b.textContent.trim());
  const phaseName = p => phaseNames[p] || ['שקיעה', 'דמדומים', 'לילה', 'חלום'][p] || `שלב ${p + 1}`;
  const clock = g => { const s = Math.floor(g.totalT || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function ensureStarted() {
    const g = window.__game;
    if (g && g.running) return true;
    const b = document.getElementById('startBtn');
    if (b && !b.disabled) b.click(); else toast('רגע… העולם עוד נטען');
    return false;
  }
  function jumpPhase(p) {
    const g = window.__game; if (!g) return;
    stopVoice(); g.jumpTo(p); toast(`⏩ ${phaseName(p)}`);
  }
  function jumpTask(p, i) {
    const g = window.__game; if (!g || p > 2) return;
    stopVoice();
    g.jumpTo(p);
    if (i > 0 || p > 0) {
      for (let j = 0; j < i; j++) g.tasks[p][j].force();
      g.taskIdx = i; g.openSaid = true; g.narrUntil = 0;
      g.setState('prompt');
    }
    toast(`⏩ ${phaseName(p)} · משימה ${i + 1}`);
  }
  /* back / forward one step: every task of every stage, then the dream */
  function steps() { const g = window.__game, out = []; for (let p = 0; p < 3; p++) (g.tasks[p] || []).forEach((_, i) => out.push([p, i])); out.push([3, 0]); return out; }
  function step(d) {
    const g = window.__game; if (!g) return;
    const st = steps();
    let k = g.phase >= 3 ? st.length - 1 : st.findIndex(([p, i]) => p === g.phase && i === Math.min(g.taskIdx, g.tasks[p].length - 1));
    if (k < 0) k = 0;
    const n = Math.max(0, Math.min(st.length - 1, k + d));
    if (n === k) { toast(d > 0 ? 'זה הסוף' : 'זו ההתחלה'); return; }
    const [p, i] = st[n];
    if (p >= 3) jumpPhase(3); else jumpTask(p, i);
  }
  function skip() { const g = window.__game; if (!g) return; stopVoice(); g.skip(); }
  function replay() {
    const g = window.__game;
    if (!g || !log.voice) { toast('עוד לא נשמע משפט'); return; }
    stopVoice(); g.narrate(log.voice.n, 'soft'); toast(`🔁 משפט ${log.voice.n}`);
  }

  /* quick mark: everything about "right now" is filled in by itself */
  function mark() {
    const g = window.__game || {};
    const now = performance.now();
    const t = g.running && g.phase < 3 ? g.curTask && g.curTask() : null;
    const ctx = {
      world: here, lang: LANG, phase: g.phase, phaseName: g.running ? phaseName(g.phase) : 'מסך פתיחה',
      task: t ? `${g.taskIdx + 1}/${g.tasks[g.phase].length}` : '', state: STATE[g.state] || g.state || '', clock: g.running ? clock(g) : '',
      recent: log.sfx.filter(s => now - s.at < 30000).slice(0, 4).map(s => s.name), from: 'game',
    };
    const targets = [];
    const lineT = n => ({ type: 'line', n, text: lineText(n), label: `משפט ${n}${lineText(n) ? ' · ' + lineText(n).slice(0, 26) + '…' : ''}` });
    if (log.voice) targets.push(lineT(log.voice.n));
    if (t && t.before && (!log.voice || t.before !== log.voice.n)) targets.push(lineT(t.before));
    const seen = new Set();
    log.sfx.forEach(s => { if (!seen.has(s.name) && seen.size < 3) { seen.add(s.name); targets.push({ type: 'sfx', name: s.name, label: `🔊 ${s.name}` }); } });
    targets.push({ type: 'general', label: 'כללי / מה שרואים' });
    // most recent thing heard is the default: a line from the last 25 s, else a sound from the last 8 s
    let pickI = targets.length - 1;
    const sfxAge = log.sfx[0] ? now - log.sfx[0].at : 1e9, voiceAge = log.voice ? now - log.voice.at : 1e9;
    if (sfxAge < 8000 && sfxAge < voiceAge) pickI = targets.findIndex(x => x.type === 'sfx');
    else if (voiceAge < 25000) pickI = 0;
    const ac = g.audio && g.audio.ctx;
    if (ac && ac.state === 'running') ac.suspend().catch(() => {}); // the world holds still while you write
    openSheet(ctx, targets, { pick: pickI, onClose: () => { if (ac) ac.resume().catch(() => {}); renderPanel(true); } });
  }

  /* ---------- panel ---------- */
  const fab = el('button', { id: 'dvFab', type: 'button', text: '🛠', 'aria-label': 'מצב מפתח' });
  const flag = el('button', { id: 'dvFlag', type: 'button', text: '⚑', 'aria-label': 'סמן בעיה' });
  const panel = el('div', { id: 'dvPanel', hidden: '' });
  const nav = el('div', { id: 'dvNav' });
  const navB = (text, d) => { const b = el('button', { class: 'dv-btn', type: 'button', text }); b.addEventListener('click', e => { e.stopPropagation(); if (ensureStarted()) step(d); setTimeout(() => renderPanel(true), 60); }); return b; };
  nav.append(navB('→ אחורה', -1), navB('קדימה ←', 1));
  [fab, flag, panel, nav].forEach(n => ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove'].forEach(ev => n.addEventListener(ev, e => e.stopPropagation())));
  fab.addEventListener('click', e => { e.stopPropagation(); panel.hidden = !panel.hidden; renderPanel(true); });
  flag.addEventListener('click', e => { e.stopPropagation(); mark(); });
  document.body.append(fab, flag, panel, nav);

  let sig = '';
  function renderPanel(force) {
    if (panel.hidden) return;
    const g = window.__game || {};
    const p = g.running ? g.phase : -1;
    const s = `${p}|${g.taskIdx}|${g.running}|${load().length}|${texts.size}`;
    const stEl = panel.querySelector('.st');
    const status = g.running ? `${clock(g)} · ${phaseName(g.phase)} · ${STATE[g.state] || g.state}${log.voice ? ` · משפט ${log.voice.n}` : ''}` : 'עוד לא התחיל — לחיצה על כפתור מתחילה';
    if (!force && s === sig) { if (stEl) stEl.textContent = status; return; }
    sig = s;
    panel.textContent = '';
    const B = (text, fn, cls = '') => { const b = el('button', { class: 'dv-btn ' + cls, type: 'button', text }); b.addEventListener('click', e => { e.stopPropagation(); if (ensureStarted()) fn(); setTimeout(() => renderPanel(true), 60); }); return b; };
    panel.appendChild(el('div', { class: 'row' }, [el('span', { class: 'lbl', text: 'שלב' }), ...[0, 1, 2, 3].map(k => B(phaseName(k), () => jumpPhase(k), k === p ? 'cur' : ''))]));
    const tp = Math.max(0, Math.min(2, p));
    if (g.tasks && g.tasks[tp]) {
      panel.appendChild(el('div', { class: 'row' }, [el('span', { class: 'lbl', text: `משימות ${phaseName(tp)}` }),
        ...g.tasks[tp].map((t, i) => B(`${i + 1}${t.before ? ' · מ' + t.before : ''}`, () => jumpTask(tp, i), p === tp && i === g.taskIdx ? 'cur' : p === tp && i < g.taskIdx ? 'done' : ''))]));
    }
    const rep = el('a', { class: 'dv-btn', href: 'dev.html#report', target: '_blank', text: `📋 דוח (${load().length})` });
    rep.addEventListener('click', e => e.stopPropagation());
    panel.appendChild(el('div', { class: 'row' }, [B('→ אחורה', () => step(-1)), B('קדימה ←', () => step(1)), B('דלג במשימה', skip), B('🔁 משפט שוב', replay), B('⚑ סמן', mark), rep]));
    panel.appendChild(el('div', { class: 'row' }, [el('span', { class: 'st', text: status })]));
  }
  setInterval(() => renderPanel(false), 500);

  /* practice the drawn ways (paths.html): ?practice=1 — an animal that arrives rests a moment and walks back home,
     so the task never ends and you can draw the way again and again */
  const practice = !!q.get('practice') && typeof Draggable !== 'undefined';
  /* practice: no narration at all — straight to the task, glowing and waiting for the finger */
  function practiceJump(g, p, i) {
    g.narrate = function () { this.narrUntil = 0; };
    stopVoice();
    g.jumpTo(p);
    for (let j = 0; j < i; j++) g.tasks[p][j].force();
    g.taskIdx = i; g.openSaid = true; g.narrUntil = 0;
    const t = g.curTask(); if (t) t._said = true;
    g.setState('active');
  }
  if (practice) {
    Draggable.practice = true;
    const tag = el('div', { text: '🐾 תרגול שביל — החיה חוזרת הביתה אחרי כל הגעה', style: 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:60;background:rgba(20,24,48,.72);color:#ffe9c4;padding:6px 14px;border-radius:14px;font:15px system-ui;pointer-events:none;direction:rtl' });
    const back = el('a', { href: 'paths.html', text: '‹ כל החיות', style: 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:60;background:rgba(20,24,48,.72);color:#ffe9c4;padding:8px 16px;border-radius:14px;font:15px system-ui;text-decoration:none;direction:rtl' });
    ['pointerdown', 'pointerup', 'touchstart'].forEach(ev => back.addEventListener(ev, e => e.stopPropagation()));
    document.body.append(tag, back);
  }

  /* opened from the dev board with a stage: ?devJump=<phase>&devTask=<task> — jumps right after "התחל" */
  const jp = q.get('devJump');
  if (jp !== null) {
    const jt = +(q.get('devTask') || 0);
    const iv = setInterval(() => {
      const g = window.__game;
      if (g && g.running) { clearInterval(iv); setTimeout(() => (practice ? practiceJump(g, +jp, jt) : jt > 0 || +jp < 3 && q.get('devTask') !== null ? jumpTask(+jp, jt) : jumpPhase(+jp)), practice ? 0 : 400); }
    }, 200);
    toast(`לחצו "התחל" — ונקפוץ ל${phaseName(+jp)}`);
  }
})();
