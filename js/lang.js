/* Language: Hebrew / English.
   Default comes from the device (Hebrew if the device lists Hebrew or sits in Israel's time zone, otherwise English).
   A parent can switch in the parents' corner; the choice is saved (localStorage 'lang').
   Narration: <world audio>/en/narration-N.mp3 for English (js/audio.js), menu/audio/en/ for the spoken book names.
   On-screen text: every Hebrew string below is swapped for its English line when LANG is 'en'.
   Load this in <head>, right after style.css, so the page direction is set before it paints. */
(function () {
  const ok = l => l === 'he' || l === 'en';
  const auto = () => {
    const ls = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']).map(s => String(s || '').toLowerCase());
    if (ls.some(s => s.startsWith('he') || s.startsWith('iw'))) return 'he';
    try { if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Jerusalem') return 'he'; } catch (e) {}
    return 'en';
  };
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) {}
  const q = new URLSearchParams(location.search).get('lang'); // for checking only, not saved
  const lang = ok(q) ? q : ok(saved) ? saved : auto();
  window.LANG = lang;
  window.EN = lang === 'en';
  const html = document.documentElement;
  html.lang = lang; html.dir = lang === 'en' ? 'ltr' : 'rtl';
  window.setLang = l => { if (!ok(l)) return; try { localStorage.setItem('lang', l); } catch (e) {} location.reload(); };

  const T = {
    // shared
    'סובבו את המכשיר לרוחב': 'Please turn the device sideways',
    'העולמות נפתחים רק לרוחב 🌙': 'The worlds open only sideways 🌙',
    'היער נרדם רק לרוחב 🌙': 'The forest falls asleep only sideways 🌙',
    'הים נרדם רק לרוחב 🌙': 'The sea falls asleep only sideways 🌙',
    'השלג נרדם רק לרוחב 🌙': 'The snow falls asleep only sideways 🌙',
    'ההר נרדם רק לרוחב 🌙': 'The mountain falls asleep only sideways 🌙',
    'האגם נרדם רק לרוחב 🌙': 'The lake falls asleep only sideways 🌙',
    '› עולמות': '‹ Worlds',
    'חזרה לבחירת עולם': 'Back to the worlds',
    'התחל': 'Start',
    'לילה טוב ליער': 'Good Night, Forest',
    'לילה טוב לים': 'Good Night, Sea',
    'לילה טוב לשלג': 'Good Night, Snow',
    'לילה טוב להר': 'Good Night, Mountain',
    'לילה טוב לאגם': 'Good Night, Lake',
    'היער מתכונן…': 'The forest is getting ready…',
    'הים מתכונן…': 'The sea is getting ready…',
    'השלג מתכונן…': 'The snow is getting ready…',
    'ההר מתכונן…': 'The mountain is getting ready…',
    'האגם מתכונן…': 'The lake is getting ready…',
    // the shelf
    'לילה טוב': 'Good night',
    'לאן הולכים הערב?': 'Where shall we go tonight?',
    'להורים': 'Parents',
    'היער': 'Forest', 'הים': 'Sea', 'השלג': 'Snow', 'ההר': 'Mountain', 'האגם': 'Lake',
    'נגיעה נוספת, ונכנסים': 'Touch again to go in',
    'פינת הורים': "Parents' corner",
    'הגדרות שקטות והסבר קצר לפני השינה': 'Quiet settings and a short note before bedtime',
    'שפה': 'Language',
    'הקריינות והטקסטים': 'Narration and text',
    'עוצמת שמע': 'Volume',
    'קריינות, צלילים ומוזיקת לילה': 'Narration, sounds and night music',
    'על "להוריד הילוך"': 'About "Slowing Down"',
    'היום היה ארוך, והראש עוד ממשיך לרוץ. במקום לכבות את המסך בבת אחת, "להוריד הילוך" לוקח את הילד מהיום אל הלילה בכמה דקות של שקט: הכול מאט לאט, והילד מאט יחד איתו.':
      'The day was long, and the mind is still racing. Instead of switching the screen off all at once, "Slowing Down" takes your child from day into night in a few quiet minutes: everything slows down, and your child slows down with it.',
    'בלי ניקוד, בלי לחץ ובלי פרסומות. תנו לו להיות המסך האחרון של הערב.': 'No scores, no pressure and no ads. Let it be the last screen of the evening.',
    'חדר "לילה טוב"': 'The "Good night" room',
    'בסוף כל עולם המסך נועל את עצמו בחדר לילה חשוך עד 6:00 בבוקר. כדי לחזור למדף: שתי אצבעות על הירח שבחלון, 3 שניות.':
      'At the end of each world, the screen locks itself in a dark night room until 6:00 in the morning. To get back to the shelf: two fingers on the moon in the window, for 3 seconds.',
    'ככה עולם אחד מספיק לערב.': 'That way, one world is enough for one evening.',
    'חזרה למדף': 'Back to the shelf',
    'להורים: החזיקו לחוץ': 'Parents: press and hold',
    'החזיקו לחוץ להורים': 'Press and hold for parents',
    'איך משתמשים': 'How to use it',
    'עולם אחד בערב, באור עמום, כמסך האחרון של היום.': 'One world an evening, in dim light, as the last screen of the day.',
    'בסוף העולם המסך ננעל בחדר לילה חשוך עד 6:00 בבוקר.': 'When the world ends, the screen locks in a dark night room until 6:00 in the morning.',
    'כדי לצאת מהחדר: שתי אצבעות על הירח, 3 שניות.': 'To leave the room: two fingers on the moon, for 3 seconds.',
    'סגירה': 'Close',
    'המדף מתכונן…': 'The shelf is getting ready…',
    // the good-night room (js/nightlock.js)
    'להורים: שתי אצבעות על הירח': 'Parents: two fingers on the moon',
  };
  // the parents' note on each world's start screen (mixed markup, swapped whole)
  const PARENTS = {
    'היער': 'the forest', 'הגלים': 'the waves', 'השלג שיורד לאט': 'the slowly falling snow', 'ההר': 'the mountain', 'האגם': 'the lake',
  };
  const parentsNote = (el) => {
    const m = el.textContent.match(/יחד עם ([^.:]+?)\.\s*כדאי/);
    const with_ = m && PARENTS[m[1].trim()] ? PARENTS[m[1].trim()] : 'it';
    el.innerHTML = `<span class="parents-tag">Parents</span>A few quiet minutes before bed, even after something fast on a screen: the pace, the light and the sound slow down, and the mind slows down together with ${with_}.<br><span class="parents-tip">Best in dim light, as the last screen of the day 🌙</span>`;
  };

  window.tr = s => (lang === 'en' && T[s]) || s;
  window.applyLang = (root) => {
    if (lang !== 'en') return;
    root = root || document;
    if (root === document) {
      const t = T[document.title.trim()]; if (t) document.title = t;
      root.querySelectorAll('p.parents').forEach(parentsNote);
    }
    const walker = document.createTreeWalker(root.body || root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) { const k = n.nodeValue.trim(); if (k && T[k]) n.nodeValue = n.nodeValue.replace(k, T[k]); }
    (root.querySelectorAll ? root : document).querySelectorAll('[aria-label],[content]').forEach(e => {
      for (const a of ['aria-label', 'content']) { const v = e.getAttribute(a); if (v && T[v.trim()]) e.setAttribute(a, T[v.trim()]); }
    });
  };
  if (lang === 'en') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => applyLang());
    else applyLang();
  }
})();
