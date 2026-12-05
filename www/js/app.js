// App shell: hash router, tab bar, badge notifications, offline support.
import { onBadge, checkBadges } from './store.js';
import { $, $$, toast, modal, esc } from './ui.js';
import { learnView, tutorialView } from './tutorials.js';
import { masterListView, masterView } from './masterclass.js';
import { photoView, guideView } from './photoguide.js';
import { gridToolView } from './grid.js';
import { arView } from './ar.js';
import { gameView } from './game.js';
import { profileView } from './profile.js';

const routes = [
  [/^\/?(learn)?$/, 'learn', () => learnView],
  [/^\/t\/([\w-]+)$/, 'learn', () => tutorialView],
  [/^\/master$/, 'learn', () => masterListView],
  [/^\/master\/([\w-]+)$/, 'learn', () => masterView],
  [/^\/photo$/, 'photo', () => photoView],
  [/^\/guide\/([\w-]+)$/, 'photo', () => guideView],
  [/^\/grid$/, 'photo', () => gridToolView],
  [/^\/ar$/, 'ar', () => arView],
  [/^\/play$/, 'play', () => gameView],
  [/^\/me(?:\/(\w+))?$/, 'me', () => profileView],
];

let cleanup = null, token = 0;
async function render() {
  const path = location.hash.replace(/^#/, '') || '/learn';
  const my = ++token;
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { console.warn(e); } }
  cleanup = null;
  $('#modal').classList.add('hidden');
  const view = $('#view');
  view.innerHTML = ''; view.className = ''; view.scrollTop = 0;
  let match = null, tab = 'learn', fn = null;
  for (const [re, t, f] of routes) { const m = path.match(re); if (m) { match = m; tab = t; fn = f(); break; } }
  $$('#tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  if (!fn) { location.hash = '#/learn'; return; }
  try {
    const r = await fn(view, match[1]);
    if (my !== token) { if (typeof r === 'function') r(); return; } // user already navigated away
    cleanup = r;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty">Something went wrong.<br><small>${esc(e.message || e)}</small></div>`;
  }
}
window.addEventListener('hashchange', render);

// Badge pop-ups wait until any open sheet is closed.
const badgeQueue = [];
function showBadges() {
  if (!badgeQueue.length) return;
  if (!$('#modal').classList.contains('hidden') || document.body.classList.contains('immersive')) { setTimeout(showBadges, 700); return; }
  const b = badgeQueue.shift();
  modal(`<div class="center"><div style="font-size:60px">${b.e}</div><h3>Badge unlocked!</h3><b>${esc(b.name)}</b>
    <p class="muted">${esc(b.desc)}</p><button class="btn block" data-close>Awesome</button></div>`, { onClose: () => setTimeout(showBadges, 300) });
}
onBadge(b => { badgeQueue.push(b); setTimeout(showBadges, 900); });

// Android hardware back button (inside the app).
const cap = window.Capacitor;
if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
  const App = cap.Plugins && cap.Plugins.App;
  if (App && App.addListener) {
    App.addListener('backButton', () => {
      if (!$('#modal').classList.contains('hidden')) { $('#modal').classList.add('hidden'); return; }
      const h = location.hash;
      if (!h || h === '#/learn' || h === '#/') App.exitApp(); else history.back();
    });
  }
} else if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

render();
checkBadges();
window.addEventListener('unhandledrejection', e => console.warn('Unhandled', e.reason));
export { toast };
