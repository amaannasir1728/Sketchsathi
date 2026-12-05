// Draw & Guess multiplayer – serverless (WebRTC peer-to-peer via PeerJS free signalling).
// The room creator's phone is the "host" and runs the game rules; everyone else connects to it.
import { store, bump } from './store.js';
import { pickWords } from './words.js';
import { $, $$, h, esc, setHeader, toast } from './ui.js';

const PREFIX = 'sksathi-v1-';
const PUB_SLOTS = 6;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const cleanName = s => String(s || '').replace(/[<>]/g, '').trim().slice(0, 16);
function lev(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 1) return 2;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

function loadPeerLib() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    s.onload = res; s.onerror = () => rej(new Error('Could not load the multiplayer library'));
    document.head.appendChild(s);
  });
}
function newPeer(id) {
  return new Promise((res, rej) => {
    const p = id ? new window.Peer(id, { debug: 0 }) : new window.Peer({ debug: 0 });
    const to = setTimeout(() => { try { p.destroy(); } catch {} rej(new Error('Could not reach the free matchmaking server. Check your internet.')); }, 12000);
    p.on('open', () => { clearTimeout(to); res(p); });
    p.on('error', e => { clearTimeout(to); rej(e); });
  });
}
// Buffer incoming data until a handler is attached.
function wire(conn) {
  conn._buf = []; conn._h = null;
  conn.on('data', m => (conn._h ? conn._h(m) : conn._buf.push(m)));
  conn.setHandler = fn => { conn._h = fn; const b = conn._buf; conn._buf = []; b.forEach(fn); };
  return conn;
}

// ---------------------------------------------------------------- Host (authoritative game)
class HostGame {
  constructor(peer, opts, onLocal) {
    this.peer = peer; this.opts = opts; this.onLocal = onLocal;
    this.players = new Map([['host', { id: 'host', name: opts.name, score: 0, conn: null }]]);
    this.st = { phase: 'lobby', round: 0, drawerId: null, word: '', choices: [], endsAt: 0, guessed: {}, hints: [], queue: [], gameId: 0 };
    this.strokes = [];
    peer.on('connection', c => this.onConn(wire(c)));
    peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
    peer.on('error', e => console.warn('host peer error', e.type));
    this.timer = setInterval(() => this.tick(), 400);
  }
  onConn(conn) {
    conn.setHandler(m => this.handle(conn.peer, m, conn));
    conn.on('close', () => this.leave(conn.peer));
    conn.on('error', () => this.leave(conn.peer));
  }
  send(m) { this.handle('host', m, null); }
  deliver(id, m) {
    if (id === 'host') return this.onLocal(m);
    const p = this.players.get(id);
    if (p && p.conn && p.conn.open) try { p.conn.send(m); } catch {}
  }
  broadcast(m, except) { for (const id of this.players.keys()) if (id !== except) this.deliver(id, m); }
  sys(text) { this.broadcast({ t: 'chat', kind: 'sys', text }); }
  mask() {
    return [...this.st.word].map((ch, i) => (ch === ' ' ? ' ' : this.st.hints.includes(i) ? ch : '_')).join('');
  }
  stateFor(id) {
    const st = this.st;
    const reveal = st.phase === 'reveal' || st.phase === 'over' || id === st.drawerId || st.guessed[id] != null;
    return {
      t: 'state', me: id, phase: st.phase, round: st.round, rounds: this.opts.rounds, drawTime: this.opts.drawTime,
      drawerId: st.drawerId, left: Math.max(0, st.endsAt - Date.now()), gameId: st.gameId,
      word: st.phase === 'choosing' || st.phase === 'lobby' ? '' : reveal ? st.word : this.mask(),
      choices: id === st.drawerId && st.phase === 'choosing' ? st.choices : [],
      guessed: Object.keys(st.guessed), code: this.opts.code, isPublic: this.opts.isPublic, difficulty: this.opts.difficulty,
      players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, score: p.score })),
    };
  }
  pushState() { for (const id of this.players.keys()) this.deliver(id, this.stateFor(id)); }
  handle(from, m, conn) {
    if (m.t === 'hello') {
      if (this.players.size >= this.opts.max || this.st.phase === 'over') { try { conn.send({ t: 'full' }); } catch {} setTimeout(() => conn.close(), 400); return; }
      const name = cleanName(m.name) || 'Player';
      this.players.set(from, { id: from, name, score: 0, conn });
      conn.send({ t: 'welcome', id: from });
      conn.send({ t: 'strokes', list: this.strokes });
      this.sys(`${name} joined`);
      this.pushState();
      return;
    }
    const p = this.players.get(from); if (!p) return;
    const st = this.st;
    switch (m.t) {
      case 'guess': this.onGuess(p, String(m.text || '').slice(0, 60)); break;
      case 'choose': if (from === st.drawerId && st.phase === 'choosing' && st.choices.includes(m.word)) this.beginDrawing(m.word); break;
      case 'sb': case 'sp': case 'clear': case 'undo': if (from === st.drawerId && st.phase === 'drawing') this.onDraw(m, from); break;
      case 'start': if (from === 'host') this.startGame(); break;
      case 'lobby': if (from === 'host') this.toLobby(); break;
    }
  }
  startGame() {
    if (this.players.size < 2) { this.onLocal({ t: 'chat', kind: 'sys', text: 'Need at least 2 players to start.' }); return; }
    this.players.forEach(p => { p.score = 0; });
    Object.assign(this.st, { round: 1, queue: [...this.players.keys()].sort(() => Math.random() - 0.5), gameId: Date.now() });
    this.sys('Game started! 🎨');
    this.nextTurn();
  }
  nextTurn() {
    const st = this.st;
    this.strokes = []; this.broadcast({ t: 'clear' });
    if (this.players.size < 2) return this.endGame();
    st.queue = st.queue.filter(id => this.players.has(id));
    if (!st.queue.length) {
      st.round++;
      if (st.round > this.opts.rounds) return this.endGame();
      st.queue = [...this.players.keys()].sort(() => Math.random() - 0.5);
    }
    st.drawerId = st.queue.shift();
    Object.assign(st, { word: '', hints: [], guessed: {}, phase: 'choosing', endsAt: Date.now() + 15000,
      choices: pickWords(this.opts.difficulty, 3, this.opts.custom, this.opts.onlyCustom) });
    this.sys(`${this.players.get(st.drawerId).name} is choosing a word…`);
    this.pushState();
  }
  beginDrawing(word) {
    Object.assign(this.st, { word, phase: 'drawing', endsAt: Date.now() + this.opts.drawTime * 1000, hints: [] });
    this.pushState();
  }
  endTurn() {
    const st = this.st;
    if (st.phase !== 'drawing' && st.phase !== 'choosing') return;
    st.phase = 'reveal'; st.endsAt = Date.now() + 5000;
    this.sys(`The word was “${st.word || '—'}”`);
    this.pushState();
  }
  endGame() { this.st.phase = 'over'; this.st.drawerId = null; this.pushState(); }
  toLobby() {
    this.players.forEach(p => { p.score = 0; });
    Object.assign(this.st, { phase: 'lobby', round: 0, drawerId: null, word: '', guessed: {} });
    this.strokes = []; this.broadcast({ t: 'clear' }); this.pushState();
  }
  tick() {
    const st = this.st, now = Date.now();
    if (st.phase === 'choosing' && now > st.endsAt) this.beginDrawing(st.choices[0]);
    else if (st.phase === 'drawing') {
      const f = 1 - (st.endsAt - now) / (this.opts.drawTime * 1000);
      const letters = [...st.word].map((c, i) => (c === ' ' ? -1 : i)).filter(i => i >= 0);
      const want = letters.length < 4 ? 0 : f > 0.75 && letters.length >= 6 ? 2 : f > 0.5 ? 1 : 0;
      if (st.hints.length < want) {
        const pool = letters.filter(i => !st.hints.includes(i));
        st.hints.push(pool[Math.floor(Math.random() * pool.length)]);
        this.pushState();
      }
      if (now >= st.endsAt) this.endTurn();
    } else if (st.phase === 'reveal' && now > st.endsAt) this.nextTurn();
  }
  onGuess(p, text) {
    if (!text.trim()) return;
    const st = this.st, isDrawer = p.id === st.drawerId, has = st.guessed[p.id] != null;
    if (st.phase === 'drawing' && !isDrawer && !has) {
      const g = norm(text), w = norm(st.word);
      if (g && g === w) {
        const left = Math.max(0, st.endsAt - Date.now());
        const pts = Math.max(10, Math.round((100 * left) / (this.opts.drawTime * 1000))) + (Object.keys(st.guessed).length === 0 ? 20 : 0);
        st.guessed[p.id] = pts; p.score += pts;
        const d = this.players.get(st.drawerId); if (d) d.score += 25;
        this.broadcast({ t: 'chat', kind: 'ok', text: `${p.name} guessed the word! +${pts}` });
        this.pushState();
        const others = [...this.players.keys()].filter(id => id !== st.drawerId);
        if (others.every(id => st.guessed[id] != null)) this.endTurn();
        return;
      }
      if (w.length >= 4 && lev(g, w) === 1) this.deliver(p.id, { t: 'chat', kind: 'close', text: `“${text}” is very close!` });
      this.broadcast({ t: 'chat', from: p.name, text });
      return;
    }
    if (st.phase === 'drawing' && (isDrawer || has)) {
      if (norm(text).includes(norm(st.word))) return this.deliver(p.id, { t: 'chat', kind: 'sys', text: 'Shh! Don’t reveal the word 🤫' });
      [st.drawerId, ...Object.keys(st.guessed)].forEach(id => this.deliver(id, { t: 'chat', from: p.name, text, kind: 'secret' }));
      return;
    }
    this.broadcast({ t: 'chat', from: p.name, text });
  }
  onDraw(m, from) {
    if (m.t === 'sb') this.strokes.push({ id: m.id, c: m.c, w: m.w, pts: [m.x, m.y] });
    else if (m.t === 'sp') { const s = this.strokes.find(x => x.id === m.id); if (s) s.pts.push(...m.pts); }
    else if (m.t === 'clear') this.strokes = [];
    else if (m.t === 'undo') this.strokes.pop();
    this.broadcast(m, from);
  }
  leave(id) {
    const p = this.players.get(id); if (!p) return;
    this.players.delete(id);
    this.sys(`${p.name} left`);
    const st = this.st;
    if (st.phase !== 'lobby' && st.phase !== 'over' && this.players.size < 2) return this.endGame();
    if ((st.phase === 'drawing' || st.phase === 'choosing') && id === st.drawerId) { st.word = st.word || '(skipped)'; this.endTurn(); }
    else if (st.phase === 'drawing') {
      const others = [...this.players.keys()].filter(x => x !== st.drawerId);
      if (others.length && others.every(x => st.guessed[x] != null)) this.endTurn();
    }
    this.pushState();
  }
  destroy() {
    clearInterval(this.timer);
    this.broadcast({ t: 'bye' }, 'host');
    setTimeout(() => { try { this.peer.destroy(); } catch {} }, 300);
  }
}

class GuestGame {
  constructor(peer, conn, onLocal) {
    this.peer = peer; this.conn = conn;
    conn.on('close', () => onLocal({ t: 'bye' }));
    conn.setHandler(onLocal);
  }
  send(m) { if (this.conn.open) try { this.conn.send(m); } catch {} }
  destroy() { try { this.conn.close(); } catch {} setTimeout(() => { try { this.peer.destroy(); } catch {} }, 200); }
}

async function createPrivate(opts, onLocal) {
  await loadPeerLib();
  for (let i = 0; i < 6; i++) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    try { const peer = await newPeer(PREFIX + 'r-' + code); return new HostGame(peer, { ...opts, code, isPublic: false }, onLocal); }
    catch (e) { if (e.type !== 'unavailable-id') throw e; }
  }
  throw new Error('Could not create a room, try again.');
}
async function joinPrivate(code, name, onLocal) {
  await loadPeerLib();
  const peer = await newPeer();
  return new Promise((res, rej) => {
    const fail = msg => { clearTimeout(to); try { peer.destroy(); } catch {} rej(new Error(msg)); };
    const to = setTimeout(() => fail('Room not found or not reachable.'), 10000);
    peer.on('error', e => { if (e.type === 'peer-unavailable') fail(`Room ${code} not found.`); });
    const conn = wire(peer.connect(PREFIX + 'r-' + code, { reliable: true }));
    conn.on('open', () => conn.send({ t: 'hello', name }));
    const first = m => {
      if (m.t === 'welcome') { clearTimeout(to); conn._h = null; res(new GuestGame(peer, conn, onLocal)); }
      else if (m.t === 'full') fail('That room is full or the game has finished.');
    };
    conn.setHandler(first);
  });
}
async function quickPlay(opts, onLocal, onStatus) {
  await loadPeerLib();
  onStatus('Looking for a public room…');
  const peer = await newPeer();
  peer.on('error', () => {}); // empty slots raise peer-unavailable: ignore
  let found = null;
  const conns = [];
  for (let i = 1; i <= PUB_SLOTS; i++) {
    const c = wire(peer.connect(PREFIX + 'pub-' + i, { reliable: true }));
    conns.push(c);
    c.on('open', () => c.send({ t: 'hello', name: opts.name }));
    c.setHandler(m => { if (!found && m.t === 'welcome') { found = c; c._h = null; } });
  }
  for (let t = 0; t < 25 && !found; t++) await sleep(200);
  if (found) { conns.filter(c => c !== found).forEach(c => { try { c.close(); } catch {} }); return new GuestGame(peer, found, onLocal); }
  conns.forEach(c => { try { c.close(); } catch {} });
  try { peer.destroy(); } catch {}
  onStatus('No open room found – creating a public room…');
  for (let i = 1; i <= PUB_SLOTS; i++) {
    try { const hp = await newPeer(PREFIX + 'pub-' + i); return new HostGame(hp, { ...opts, code: 'PUBLIC ' + i, isPublic: true }, onLocal); }
    catch (e) { if (e.type !== 'unavailable-id') throw e; }
  }
  throw new Error('All public rooms are busy right now. Create a private room instead.');
}

// ---------------------------------------------------------------- UI
const COLORS = ['#111827', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ec4899', '#92400e', '#9ca3af', '#ffffff'];

export function gameView(root) {
  setHeader('Draw & Guess');
  let net = null, S = null, endsAt = 0, uiTimer = null, countedGame = 0, dead = false;
  const strokes = [];
  let color = COLORS[0], size = 6, myStroke = null, pending = [], flushT = null;

  function menu() {
    const s = store.get();
    root.innerHTML = '';
    root.appendChild(h(`<div>
      <div class="hero"><h2>Draw & Guess 🎮</h2>
        <p class="muted small" style="margin:4px 0 0">One player draws, everyone else guesses. Play with friends anywhere – no account, no server, no ads.</p></div>
      <label class="field"><span>Your name</span><input type="text" id="gName" maxlength="16" value="${esc(s.name)}" placeholder="Enter a nickname"></label>
      <button class="btn block" id="gQuick">⚡ Quickplay (public room)</button>
      <div class="card" style="margin-top:12px">
        <b>Private room</b>
        <div class="row" style="margin-top:10px"><input type="text" id="gCode" maxlength="4" placeholder="CODE" style="text-transform:uppercase;letter-spacing:4px;font-weight:700"><button class="btn" id="gJoin">Join</button></div>
        <button class="btn secondary block" style="margin-top:10px" id="gCreate">＋ Create private room</button>
      </div>
      <details class="card"><summary><b>Room settings</b> <span class="muted small">(for rooms you create)</span></summary>
        <label class="field"><span>Rounds: <b id="gRv">${s.settings.gRounds || 3}</b></span><input type="range" id="gRounds" min="1" max="10" value="${s.settings.gRounds || 3}"></label>
        <label class="field"><span>Draw time</span><select id="gTime">${[45, 60, 80, 100, 120].map(t => `<option ${t === (s.settings.gTime || 80) ? 'selected' : ''} value="${t}">${t} seconds</option>`).join('')}</select></label>
        <label class="field"><span>Difficulty</span><select id="gDiff">${['easy', 'medium', 'hard', 'mixed'].map(d => `<option ${d === (s.settings.gDiff || 'mixed') ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
        <label class="field"><span>Max players</span><select id="gMax">${[2, 3, 4, 5, 6, 8, 10].map(n => `<option ${n === (s.settings.gMax || 8) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>Custom secret words (comma separated)</span><textarea id="gCustom" rows="2" placeholder="chai, auto, cricket…">${esc(s.settings.gCustom || '')}</textarea></label>
        <label class="row small"><input type="checkbox" id="gOnly" ${s.settings.gOnly ? 'checked' : ''}> Use only my custom words</label>
      </details>
      <p class="muted small">Tip: everyone needs internet. Rooms are peer-to-peer; a few strict mobile networks may block direct connections – switch to Wi-Fi if joining fails.</p>
    </div>`));
    $('#gRounds', root).oninput = e => { $('#gRv', root).textContent = e.target.value; };
    const opts = () => {
      const name = cleanName($('#gName', root).value);
      if (!name) { toast('Enter your name first'); $('#gName', root).focus(); return null; }
      const o = { name, rounds: +$('#gRounds', root).value, drawTime: +$('#gTime', root).value, difficulty: $('#gDiff', root).value, max: +$('#gMax', root).value,
        custom: $('#gCustom', root).value.split(',').map(w => w.trim()).filter(w => w.length > 1 && w.length < 30), onlyCustom: $('#gOnly', root).checked };
      if (o.onlyCustom && o.custom.length < 3) { toast('Add at least 3 custom words'); return null; }
      store.update(st => { st.name = name; Object.assign(st.settings, { gRounds: o.rounds, gTime: o.drawTime, gDiff: o.difficulty, gMax: o.max, gCustom: $('#gCustom', root).value, gOnly: o.onlyCustom }); });
      return o;
    };
    const go = async (fn, label) => {
      const o = opts(); if (!o) return;
      connecting(label);
      try {
        const n = await fn(o);
        if (dead) { n.destroy(); return; }
        net = n; room();
        if (net.pushState) net.pushState();
      }
      catch (e) { if (dead) return; console.warn(e); toast(e.message || 'Connection failed', 3500); menu(); }
    };
    $('#gQuick', root).onclick = () => go(o => quickPlay({ ...o, rounds: 3, drawTime: 80, difficulty: 'mixed', max: 8, custom: [], onlyCustom: false }, onMsg, t => { const el = $('#gStatus', root); if (el) el.textContent = t; }), 'Connecting…');
    $('#gCreate', root).onclick = () => go(o => createPrivate(o, onMsg), 'Creating room…');
    $('#gJoin', root).onclick = () => {
      const code = $('#gCode', root).value.trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) return toast('Enter the 4-letter room code');
      go(o => joinPrivate(code, o.name, onMsg), 'Joining ' + code + '…');
    };
  }
  function connecting(label) {
    root.innerHTML = `<div class="center" style="padding-top:60px"><div class="spinner"></div><p id="gStatus">${esc(label)}</p></div>`;
  }

  // ---------- room ----------
  function room() {
    root.innerHTML = '';
    root.appendChild(h(`<div>
      <div class="row between"><div><b id="rInfo">Lobby</b><div class="muted small" id="rSub"></div></div><span class="pill accent timer" id="rTimer"></span></div>
      <div class="word-display" id="rWord" style="margin:8px 0"></div>
      <div class="players" id="rPlayers"></div>
      <div class="game-canvas-wrap" id="rWrap" style="margin-top:8px"><canvas id="rCanvas" width="800" height="600"></canvas>
        <div id="rOverlay" class="overlay-msg" style="color:#0f172a;background:rgba(255,255,255,.95)"></div></div>
      <div id="rTools" class="hidden" style="margin-top:8px">
        <div class="palette" id="rPal">${COLORS.map((c, i) => `<button data-c="${c}" style="background:${c}" class="${i ? '' : 'sel'}" aria-label="colour"></button>`).join('')}</div>
        <div class="row" style="margin-top:8px">
          ${[3, 6, 12, 22].map(s => `<button class="icon-btn ${s === 6 ? 'on' : ''}" data-s="${s}"><span style="display:inline-block;width:${s / 1.5 + 2}px;height:${s / 1.5 + 2}px;border-radius:50%;background:currentColor"></span></button>`).join('')}
          <span class="grow"></span>
          <button class="icon-btn" id="rUndo">↶</button><button class="icon-btn" id="rClear">🗑</button>
        </div>
      </div>
      <div class="chatbox" id="rChat" style="margin-top:8px"></div>
      <form id="rForm" class="row" style="margin-top:8px"><input type="text" id="rInput" maxlength="60" autocomplete="off" placeholder="Type your guess…"><button class="btn">Send</button></form>
      <button class="btn ghost block" id="rLeave" style="margin-top:12px">Leave room</button>
    </div>`));
    const cv = $('#rCanvas', root);
    bindCanvas(cv);
    $('#rPal', root).onclick = e => { const c = e.target.dataset.c; if (!c) return; color = c; $$('#rPal button', root).forEach(b => b.classList.toggle('sel', b.dataset.c === c)); };
    $$('[data-s]', root).forEach(b => b.onclick = () => { size = +b.dataset.s; $$('[data-s]', root).forEach(x => x.classList.toggle('on', x === b)); });
    $('#rUndo', root).onclick = () => { if (!amDrawing()) return; strokes.pop(); redraw(); net.send({ t: 'undo' }); };
    $('#rClear', root).onclick = () => { if (!amDrawing()) return; strokes.length = 0; redraw(); net.send({ t: 'clear' }); };
    $('#rForm', root).onsubmit = e => { e.preventDefault(); const i = $('#rInput', root); if (i.value.trim()) net.send({ t: 'guess', text: i.value.trim() }); i.value = ''; };
    $('#rLeave', root).onclick = leave;
    clearInterval(uiTimer);
    uiTimer = setInterval(() => {
      const el = $('#rTimer', root); if (!el || !S) return;
      const s = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      const on = S.phase === 'drawing' || S.phase === 'choosing'; el.textContent = on ? `⏱ ${s}s` : ''; el.classList.toggle('hidden', !on);
    }, 250);
    if (S) renderState();
  }
  function leave() { if (net) net.destroy(); net = null; S = null; strokes.length = 0; clearInterval(uiTimer); menu(); }
  const amDrawing = () => S && S.phase === 'drawing' && S.drawerId === S.me;

  function chat(m) {
    const box = $('#rChat', root); if (!box) return;
    const line = document.createElement('div');
    line.className = m.kind || '';
    line.innerHTML = m.from ? `<b>${esc(m.from)}:</b> ${esc(m.text)}${m.kind === 'secret' ? ' <span class="muted small">(hidden)</span>' : ''}` : esc(m.text);
    box.appendChild(line);
    while (box.children.length > 120) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }

  function onMsg(m) {
    switch (m.t) {
      case 'state': S = m; endsAt = Date.now() + m.left; renderState(); break;
      case 'chat': chat(m); break;
      case 'strokes': strokes.length = 0; strokes.push(...m.list.map(s => ({ ...s, pts: [...s.pts] }))); redraw(); break;
      case 'sb': strokes.push({ id: m.id, c: m.c, w: m.w, pts: [m.x, m.y] }); drawSeg(strokes[strokes.length - 1], 0); break;
      case 'sp': { const s = strokes.find(x => x.id === m.id); if (s) { const from = s.pts.length / 2 - 1; s.pts.push(...m.pts); drawSeg(s, from); } break; }
      case 'clear': strokes.length = 0; redraw(); break;
      case 'undo': strokes.pop(); redraw(); break;
      case 'bye': if (net) { toast('The host closed the room', 3000); leave(); } break;
    }
  }

  function renderState() {
    if (!$('#rInfo', root)) return;
    const drawer = S.players.find(p => p.id === S.drawerId);
    $('#rInfo', root).textContent = S.phase === 'lobby' ? (S.isPublic ? 'Public room' : 'Private room') : S.phase === 'over' ? 'Game over' : `Round ${S.round} of ${S.rounds}`;
    $('#rSub', root).textContent = `${S.players.length} player${S.players.length > 1 ? 's' : ''} · ${S.difficulty} · ${S.drawTime}s`;
    $('#rPlayers', root).innerHTML = [...S.players].sort((a, b) => b.score - a.score).map(p =>
      `<div class="player ${p.id === S.drawerId ? 'drawer' : ''} ${S.guessed.includes(p.id) ? 'guessed' : ''}">${p.id === S.drawerId ? '✏️ ' : ''}${esc(p.name)}${p.id === S.me ? ' (you)' : ''} · <b>${p.score}</b></div>`).join('');
    const word = $('#rWord', root);
    word.textContent = S.phase === 'drawing' || S.phase === 'reveal' ? S.word.replace(/ /g, '  ') : '';
    if (S.phase === 'drawing' && S.drawerId !== S.me && !S.guessed.includes(S.me)) word.title = `${S.word.replace(/ /g, '').length} letters`;
    $('#rTools', root).classList.toggle('hidden', !amDrawing());
    const inp = $('#rInput', root);
    inp.placeholder = amDrawing() ? 'Chat (you are drawing)' : S.guessed.includes(S.me) ? 'Chat with players who guessed' : 'Type your guess…';
    const ov = $('#rOverlay', root);
    ov.classList.remove('hidden');
    const isHost = S.me === 'host';
    if (S.phase === 'lobby') {
      ov.innerHTML = `${S.isPublic ? '<b>Public room</b><span class="small">Waiting for players to join via Quickplay…</span>' : `<span class="small">Share this code with friends</span><div class="code">${esc(S.code)}</div><button class="btn small secondary" id="ovShare">Share invite</button>`}
        <span class="small">${S.players.map(p => esc(p.name)).join(', ')}</span>
        ${isHost ? `<button class="btn" id="ovStart" ${S.players.length < 2 ? 'disabled' : ''}>Start game</button>${S.players.length < 2 ? '<span class="small muted">Need at least 2 players</span>' : ''}` : '<span class="small">Waiting for the host to start…</span>'}`;
      $('#ovStart', ov) && ($('#ovStart', ov).onclick = () => net.send({ t: 'start' }));
      $('#ovShare', ov) && ($('#ovShare', ov).onclick = async () => {
        const text = `Join my SketchSathi Draw & Guess room! Code: ${S.code}`;
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Invite copied'); } } catch {}
      });
    } else if (S.phase === 'choosing') {
      if (S.drawerId === S.me) {
        ov.innerHTML = `<b>Choose a word to draw</b><div class="row wrap" style="justify-content:center">${S.choices.map(w => `<button class="btn" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
        $$('[data-w]', ov).forEach(b => b.onclick = () => net.send({ t: 'choose', word: b.dataset.w }));
      } else ov.innerHTML = `<div style="font-size:36px">🤔</div><b>${esc(drawer?.name || '')} is choosing a word…</b>`;
    } else if (S.phase === 'drawing') {
      ov.classList.add('hidden');
      if (S.drawerId === S.me && !strokes.length) toast(`Draw: ${S.word}`);
    } else if (S.phase === 'reveal') {
      ov.innerHTML = `<span class="small">The word was</span><div class="code" style="letter-spacing:2px">${esc(S.word)}</div>
        <span class="small">${S.guessed.length} player(s) guessed it</span>`;
    } else if (S.phase === 'over') {
      const ranked = [...S.players].sort((a, b) => b.score - a.score);
      ov.innerHTML = `<div style="font-size:40px">🏆</div><b>${esc(ranked[0]?.name || '')} wins!</b>
        <div style="text-align:left;min-width:180px">${ranked.map((p, i) => `<div>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${esc(p.name)} — <b>${p.score}</b></div>`).join('')}</div>
        ${isHost ? '<button class="btn" id="ovAgain">Play again</button>' : '<span class="small">Waiting for host…</span>'}`;
      $('#ovAgain', ov) && ($('#ovAgain', ov).onclick = () => net.send({ t: 'lobby' }));
      if (countedGame !== S.gameId && S.gameId && S.round > 0) {
        countedGame = S.gameId;
        bump('gamesPlayed');
        if (ranked[0] && ranked[0].id === S.me && ranked[0].score > 0) bump('gameWins');
      }
    }
  }

  // ---------- canvas ----------
  function ctx() { return $('#rCanvas', root)?.getContext('2d'); }
  function drawSeg(s, fromIdx) {
    const x = ctx(); if (!x) return;
    const W = 800, H = 600, p = s.pts;
    x.strokeStyle = s.c; x.fillStyle = s.c; x.lineWidth = s.w; x.lineCap = 'round'; x.lineJoin = 'round';
    if (p.length === 2) { x.beginPath(); x.arc(p[0] * W, p[1] * H, s.w / 2, 0, 7); x.fill(); return; }
    x.beginPath();
    const st = Math.max(0, fromIdx);
    x.moveTo(p[st * 2] * W, p[st * 2 + 1] * H);
    for (let i = st + 1; i < p.length / 2; i++) x.lineTo(p[i * 2] * W, p[i * 2 + 1] * H);
    x.stroke();
  }
  function redraw() {
    const x = ctx(); if (!x) return;
    x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 600);
    strokes.forEach(s => drawSeg(s, 0));
  }
  function bindCanvas(cv) {
    redraw();
    const pos = e => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; };
    const flush = () => {
      if (myStroke && pending.length) { net.send({ t: 'sp', id: myStroke.id, pts: pending }); pending = []; }
      flushT = null;
    };
    cv.addEventListener('pointerdown', e => {
      if (!amDrawing()) return;
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      const w = color === '#ffffff' ? Math.max(size * 2, 18) : size;
      myStroke = { id: Math.random().toString(36).slice(2, 9), c: color, w, pts: [x, y] };
      strokes.push(myStroke); drawSeg(myStroke, 0);
      net.send({ t: 'sb', id: myStroke.id, c: color, w, x, y });
    });
    cv.addEventListener('pointermove', e => {
      if (!myStroke) return;
      const [x, y] = pos(e);
      const n = myStroke.pts.length;
      if (Math.abs(myStroke.pts[n - 2] - x) + Math.abs(myStroke.pts[n - 1] - y) < 0.002) return;
      myStroke.pts.push(x, y); pending.push(x, y);
      drawSeg(myStroke, myStroke.pts.length / 2 - 2);
      if (!flushT) flushT = setTimeout(flush, 40);
    });
    const up = () => { if (myStroke) { flush(); myStroke = null; } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  menu();
  return () => { dead = true; if (net) net.destroy(); net = null; clearInterval(uiTimer); };
}
