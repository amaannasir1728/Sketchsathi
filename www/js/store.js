// Persistent state: small JSON in localStorage, blobs (photos, captures) in IndexedDB.
const KEY = 'sketchsathi_state_v1';

const DEFAULT = {
  name: '',
  bookmarks: [],            // tutorial ids
  completed: {},            // id -> timestamp
  masterDone: {},           // lesson id -> timestamp
  drawSeconds: 0,           // total drawing time
  daySeconds: {},           // 'YYYY-MM-DD' -> seconds drawn that day
  activeDays: [],           // days with activity (streak)
  bestStreak: 0,
  badges: {},               // badge id -> timestamp
  counters: { arCaptures: 0, photoGuides: 0, gamesPlayed: 0, gameWins: 0 },
  settings: { gridN: 6, gridColor: '#ef4444' },
};

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return structuredClone(DEFAULT);
    return { ...structuredClone(DEFAULT), ...raw,
      counters: { ...DEFAULT.counters, ...(raw.counters || {}) },
      settings: { ...DEFAULT.settings, ...(raw.settings || {}) } };
  } catch { return structuredClone(DEFAULT); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
  listeners.forEach(fn => { try { fn(state); } catch {} });
}

export const store = {
  get: () => state,
  set(patch) { Object.assign(state, patch); save(); },
  update(fn) { fn(state); save(); },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  exportJSON: () => JSON.stringify(state, null, 2),
  importJSON(text) { const o = JSON.parse(text); state = { ...structuredClone(DEFAULT), ...o }; save(); },
  reset() { state = structuredClone(DEFAULT); save(); },
};

export const today = (d = new Date()) => {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

// ---- Streaks --------------------------------------------------------------
export function markActiveToday() {
  const t = today();
  if (!state.activeDays.includes(t)) {
    state.activeDays.push(t);
    state.activeDays = state.activeDays.slice(-400);
    const s = currentStreak();
    if (s > state.bestStreak) state.bestStreak = s;
    save();
    checkBadges();
  }
}
export function currentStreak() {
  const set = new Set(state.activeDays);
  const d = new Date();
  if (!set.has(today(d))) d.setDate(d.getDate() - 1); // today not drawn yet: streak still alive from yesterday
  let n = 0;
  while (set.has(today(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---- Drawing time tracker --------------------------------------------------
let timer = null, lastTick = 0, tickReason = '';
export function startDrawingTimer(reason) {
  tickReason = reason;
  if (timer) return;
  lastTick = Date.now();
  timer = setInterval(() => {
    if (document.hidden) { lastTick = Date.now(); return; }
    const now = Date.now();
    const sec = Math.min(5, Math.round((now - lastTick) / 1000));
    lastTick = now;
    if (sec <= 0) return;
    const t = today();
    state.drawSeconds += sec;
    state.daySeconds[t] = (state.daySeconds[t] || 0) + sec;
    // keep only ~400 days of history
    const keys = Object.keys(state.daySeconds);
    if (keys.length > 400) keys.sort().slice(0, keys.length - 400).forEach(k => delete state.daySeconds[k]);
    if (state.daySeconds[t] >= 60) markActiveToday();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }, 1000);
}
export function stopDrawingTimer() { clearInterval(timer); timer = null; if (tickReason) { save(); checkBadges(); } tickReason = ''; }

// ---- Tutorials ---------------------------------------------------------------
export function toggleBookmark(id) {
  const i = state.bookmarks.indexOf(id);
  if (i >= 0) state.bookmarks.splice(i, 1); else state.bookmarks.unshift(id);
  save();
  return i < 0;
}
export const isBookmarked = id => state.bookmarks.includes(id);
export function markCompleted(id) {
  state.completed[id] = Date.now();
  save();
  markActiveToday();
  checkBadges();
}
export function markMaster(id) { state.masterDone[id] = Date.now(); save(); markActiveToday(); checkBadges(); }
export function bump(counter, by = 1) { state.counters[counter] = (state.counters[counter] || 0) + by; save(); checkBadges(); }

// ---- Badges ------------------------------------------------------------------
export const BADGES = [
  { id: 'first', e: '🖍️', name: 'First Sketch', desc: 'Complete 1 tutorial', test: s => Object.keys(s.completed).length >= 1 },
  { id: 'five', e: '🎨', name: 'Getting Good', desc: 'Complete 5 tutorials', test: s => Object.keys(s.completed).length >= 5 },
  { id: 'fifteen', e: '🏅', name: 'Art Explorer', desc: 'Complete 15 tutorials', test: s => Object.keys(s.completed).length >= 15 },
  { id: 'fifty', e: '👑', name: 'Sketch Royalty', desc: 'Complete 50 tutorials', test: s => Object.keys(s.completed).length >= 50 },
  { id: 's3', e: '🔥', name: '3-Day Streak', desc: 'Draw 3 days in a row', test: s => s.bestStreak >= 3 },
  { id: 's7', e: '⚡', name: 'Week Warrior', desc: '7-day streak', test: s => s.bestStreak >= 7 },
  { id: 's30', e: '🌟', name: 'Unstoppable', desc: '30-day streak', test: s => s.bestStreak >= 30 },
  { id: 'h1', e: '⏱️', name: '1 Hour Artist', desc: 'Draw for 1 hour total', test: s => s.drawSeconds >= 3600 },
  { id: 'h10', e: '⌛', name: '10 Hour Artist', desc: 'Draw for 10 hours total', test: s => s.drawSeconds >= 36000 },
  { id: 'ar', e: '📸', name: 'AR Tracer', desc: 'Capture progress in AR', test: s => s.counters.arCaptures >= 1 },
  { id: 'photo', e: '🖼️', name: 'Photo Magician', desc: 'Make a photo drawing guide', test: s => s.counters.photoGuides >= 1 },
  { id: 'game', e: '🎮', name: 'Party Artist', desc: 'Play Draw & Guess', test: s => s.counters.gamesPlayed >= 1 },
  { id: 'win', e: '🏆', name: 'Champion', desc: 'Win a Draw & Guess game', test: s => s.counters.gameWins >= 1 },
  { id: 'master', e: '🎓', name: 'Master Student', desc: 'Finish all masterclasses', test: s => Object.keys(s.masterDone).length >= 6 },
  { id: 'bm', e: '🔖', name: 'Collector', desc: 'Bookmark 5 tutorials', test: s => s.bookmarks.length >= 5 },
];
let badgeCb = null;
export const onBadge = fn => { badgeCb = fn; };
export function checkBadges() {
  let changed = false;
  for (const b of BADGES) {
    if (!state.badges[b.id] && b.test(state)) {
      state.badges[b.id] = Date.now(); changed = true;
      badgeCb && badgeCb(b);
    }
  }
  if (changed) save();
}

// ---- IndexedDB (blobs) ---------------------------------------------------------
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open('sketchsathi', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('guides')) d.createObjectStore('guides', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('gallery')) d.createObjectStore('gallery', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(storeName, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(storeName, mode);
    const s = t.objectStore(storeName);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}
export const idb = {
  put: (s, obj) => tx(s, 'readwrite', st => st.put(obj)),
  get: (s, id) => tx(s, 'readonly', st => st.get(id)),
  del: (s, id) => tx(s, 'readwrite', st => st.delete(id)),
  all: async s => { const r = await tx(s, 'readonly', st => st.getAll()); return (r || []).sort((a, b) => b.created - a.created); },
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
