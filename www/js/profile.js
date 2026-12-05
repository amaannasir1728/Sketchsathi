// "Me" tab: streaks, badges, drawing time, bookmarks, completed list, gallery, backup.
import { store, BADGES, currentStreak, idb, today } from './store.js';
import { TUTORIALS, tutorialById } from './tutorials-data.js';
import { $, $$, h, esc, setHeader, toast, modal, fmtTime, confirmBox, saveBlob } from './ui.js';
import { LESSONS } from './masterclass.js';

export function profileView(root, sub) {
  setHeader('My Progress');
  const s = store.get();
  const done = Object.keys(s.completed);
  const days = 35, cells = [];
  const d = new Date(); d.setDate(d.getDate() - days + 1);
  for (let i = 0; i < days; i++) {
    const k = today(d), sec = s.daySeconds[k] || 0, act = s.activeDays.includes(k);
    cells.push(`<i class="${sec > 1200 ? 'l3' : sec > 300 ? 'l2' : act || sec > 0 ? 'l1' : ''}" title="${k}: ${fmtTime(sec)}"></i>`);
    d.setDate(d.getDate() + 1);
  }
  const tab = sub || sessionStorage.getItem('ss_metab') || 'badges';
  root.appendChild(h(`<div>
    <div class="hero">
      <div class="row between"><h2>${esc(s.name || 'Artist')}</h2><button class="btn small secondary" id="pName">✎ Name</button></div>
      <div class="stats">
        <div class="stat"><b>🔥 ${currentStreak()}</b><span>current streak</span></div>
        <div class="stat"><b>${s.bestStreak}</b><span>best streak</span></div>
        <div class="stat"><b>${fmtTime(s.drawSeconds)}</b><span>total time</span></div>
        <div class="stat"><b>${done.length}</b><span>completed</span></div>
        <div class="stat"><b>${s.bookmarks.length}</b><span>bookmarks</span></div>
        <div class="stat"><b>${Object.keys(s.badges).length}/${BADGES.length}</b><span>badges</span></div>
      </div>
    </div>
    <div class="card"><div class="row between"><b>Last 5 weeks</b><span class="muted small">Today: ${fmtTime(s.daySeconds[today()] || 0)}</span></div>
      <div class="heat" style="margin-top:10px">${cells.join('')}</div>
      <p class="muted small" style="margin:8px 0 0">Draw at least 1 minute or finish a tutorial to keep your streak alive.</p></div>
    <div class="chips" id="meTabs">${[['badges', 'Badges'], ['bookmarks', 'Bookmarks'], ['completed', 'Completed'], ['gallery', 'Gallery'], ['settings', 'Settings']].map(([k, l]) => `<button class="chip ${k === tab ? 'active' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
    <div id="meBody" style="margin-top:12px"></div>
  </div>`));
  $('#pName', root).onclick = () => {
    const { card, close } = modal(`<h3 style="margin-top:0">Your name</h3><input type="text" id="nm" maxlength="16" value="${esc(s.name)}"><button class="btn block" style="margin-top:12px" id="nmS">Save</button>`);
    $('#nmS', card).onclick = () => { store.set({ name: $('#nm', card).value.trim().slice(0, 16) }); close(); location.reload(); };
  };
  $('#meTabs', root).onclick = e => { const t = e.target.dataset.t; if (!t) return; sessionStorage.setItem('ss_metab', t); $$('#meTabs .chip', root).forEach(b => b.classList.toggle('active', b.dataset.t === t)); show(t); };
  const urls = [];
  async function show(t) {
    const B = $('#meBody', root);
    urls.splice(0).forEach(u => URL.revokeObjectURL(u));
    if (t === 'badges') {
      B.innerHTML = `<div class="badges">${BADGES.map(b => `<div class="badge ${s.badges[b.id] ? '' : 'locked'}"><span class="e">${b.e}</span><b>${esc(b.name)}</b><div class="muted">${esc(b.desc)}</div></div>`).join('')}</div>`;
    } else if (t === 'bookmarks' || t === 'completed') {
      const ids = t === 'bookmarks' ? s.bookmarks : done.sort((a, b) => s.completed[b] - s.completed[a]);
      const items = ids.map(id => {
        if (id.startsWith('guide:')) return { href: '#/guide/' + id.slice(6), title: 'Photo guide', sub: 'My guide', icon: '🖼', when: s.completed[id] };
        const tt = tutorialById(id); if (!tt) return null;
        return { href: '#/t/' + id, title: tt.title, sub: `${tt.cat} · ${tt.level}`, icon: '✏️', when: s.completed[id] };
      }).filter(Boolean);
      const mc = t === 'completed' ? LESSONS.filter(l => s.masterDone[l.id]).map(l => ({ href: '#/master/' + l.id, title: l.title, sub: 'Masterclass', icon: l.icon, when: s.masterDone[l.id] })) : [];
      const all = [...items, ...mc];
      B.innerHTML = all.length ? all.map(i => `<a class="list-item" href="${i.href}"><div class="li-icon">${i.icon}</div><div class="li-body"><b>${esc(i.title)}</b>
        <span class="muted small">${esc(i.sub)}${i.when ? ' · ' + new Date(i.when).toLocaleDateString() : ''}</span></div>›</a>`).join('')
        : `<div class="empty">${t === 'bookmarks' ? 'Tap ☆ on any tutorial to bookmark it.' : `Nothing completed yet. ${TUTORIALS.length} tutorials are waiting!`}</div>`;
    } else if (t === 'gallery') {
      const items = (await idb.all('gallery')).filter(g => g.type === 'photo' || g.type === 'video');
      if (!items.length) { B.innerHTML = '<div class="empty">No captures yet. Use the 📸 button in AR Trace to save progress photos and time-lapse videos.</div>'; return; }
      B.innerHTML = `<div class="gallery">${items.map(g => { const u = URL.createObjectURL(g.blob); urls.push(u);
        return `<div class="gi" data-id="${g.id}">${g.type === 'video' ? `<video src="${u}" muted playsinline preload="metadata"></video><span class="vt">▶ ${g.dur || ''}s</span>` : `<img src="${u}" alt="">`}</div>`; }).join('')}</div>`;
      B.onclick = async e => {
        const gi = e.target.closest('.gi'); if (!gi) return;
        const g = items.find(x => x.id === gi.dataset.id); const u = URL.createObjectURL(g.blob);
        const ext = g.type === 'video' ? (g.blob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg';
        const { card, close } = modal(`${g.type === 'video' ? `<video src="${u}" controls playsinline style="width:100%;border-radius:12px"></video>` : `<img src="${u}" style="width:100%;border-radius:12px">`}
          <p class="muted small">${new Date(g.created).toLocaleString()}</p>
          <div class="row"><button class="btn secondary grow" id="gDel">🗑 Delete</button><button class="btn grow" id="gSave">⬇ Save / Share</button></div>`,
          { onClose: () => URL.revokeObjectURL(u) });
        $('#gSave', card).onclick = () => saveBlob(g.blob, `sketchsathi-${g.id}.${ext}`);
        $('#gDel', card).onclick = async () => { close(); if (await confirmBox('Delete this capture?', 'Delete')) { await idb.del('gallery', g.id); show('gallery'); } };
      };
    } else if (t === 'settings') {
      B.innerHTML = `<div class="card"><b>Backup</b><p class="muted small">Export your progress (streaks, badges, bookmarks) as a file, or restore it on a new phone. Photos stay on the device.</p>
        <div class="row"><button class="btn secondary grow" id="sExp">⬇ Export</button><button class="btn secondary grow" id="sImp">⬆ Import</button></div></div>
        <div class="card"><b>About</b><p class="muted small">SketchSathi is a free, open-source drawing app made for personal use. No ads, no tracking, no paid features. All data stays on your device.</p></div>
        <button class="btn ghost block" id="sReset" style="color:#fca5a5">Reset all progress</button>`;
      $('#sExp', B).onclick = () => saveBlob(new Blob([store.exportJSON()], { type: 'application/json' }), `sketchsathi-backup-${today()}.json`);
      $('#sImp', B).onclick = () => {
        const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json';
        i.onchange = async () => { try { store.importJSON(await i.files[0].text()); toast('Progress restored'); setTimeout(() => location.reload(), 600); } catch { toast('That file is not a valid backup'); } };
        i.click();
      };
      $('#sReset', B).onclick = async () => { if (await confirmBox('This deletes streaks, badges, bookmarks and completed tutorials. Continue?', 'Reset')) { store.reset(); location.reload(); } };
    }
  }
  show(tab);
  return () => urls.forEach(u => URL.revokeObjectURL(u));
}
