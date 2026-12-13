/* לילה טוב ליער — quietly download tonight's worlds while the child is still on the shelf (13.12.2026).
   The service worker keeps pictures & sounds on the device (sw.js MEDIA cache), so the world the child picks opens
   from the device instead of downloading ~10 MB after the tap. Only the books standing on tonight's shelf, one file
   at a time-ish (2 in parallel), after the shelf's own opening has settled. File lists: assets/loader/files.json
   (tools/world_files.py). Skipped with Data Saver on, or when the worlds are asleep for tonight. */
(function () {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const conn = navigator.connection;
  if (conn && conn.saveData) return;
  const EN = window.LANG === 'en';

  function run() {
    if (document.body.classList.contains('tonight')) return; // a world was already played tonight
    const worlds = [...document.querySelectorAll('#shelf .book[data-world]')].map(b => b.dataset.world);
    if (!worlds.length) return;
    fetch('assets/loader/files.json').then(r => (r.ok ? r.json() : {})).then(all => {
      const queue = [];
      worlds.forEach(w => (all[w] || []).forEach(f => {
        // English narration sits in en/ next to the Hebrew one (shelf lines in menu/ are already on the device)
        queue.push(EN && /\/narration-\d+\.mp3$/.test(f) && !f.startsWith('menu/') ? f.replace(/\/narration-/, '/en/narration-') : f);
      }));
      let i = 0;
      const next = () => {
        if (i >= queue.length || document.hidden) return;
        const u = queue[i++];
        fetch(u).then(r => r.arrayBuffer()).catch(() => {}).then(next); // the SW stores it; we drop the bytes
      };
      next(); next();
    }).catch(() => {});
  }

  // wait for the shelf's opening (sun, moon, fox) to settle so nothing there stutters or waits on the network
  const go = () => navigator.serviceWorker.ready.then(() => setTimeout(() => {
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 3000 }); else run();
  }, 6000));
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
})();
