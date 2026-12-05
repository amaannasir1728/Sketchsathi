// Test-only stand-in for PeerJS: routes messages between tabs with BroadcastChannel.
(() => {
  class Em { on(e, f) { (this._l ??= {})[e] = (this._l[e] || []).concat(f); return this; } emit(e, ...a) { (this._l?.[e] || []).forEach(f => f(...a)); } }
  class FakeConn extends Em {
    constructor(p, remote, cid) { super(); this._p = p; this.peer = remote; this.cid = cid; this.open = false; }
    _open() { if (this.open) return; this.open = true; clearTimeout(this._t); this.emit('open'); }
    send(d) { this._p.bc.postMessage({ type: 'data', to: this.peer, from: this._p.id, cid: this.cid, data: JSON.parse(JSON.stringify(d)) }); }
    close() { if (!this.open) return; this.open = false; this._p.bc.postMessage({ type: 'close', to: this.peer, cid: this.cid }); this.emit('close'); }
  }
  window.Peer = class extends Em {
    constructor(id) {
      super();
      this.id = typeof id === 'string' ? id : 'anon-' + Math.random().toString(36).slice(2, 8);
      this.conns = {};
      this.bc = new BroadcastChannel('fakepeer');
      this.bc.onmessage = e => this._msg(e.data);
      setTimeout(() => this.emit('open', this.id), 30);
    }
    _msg(m) {
      if (m.to !== this.id) return;
      if (m.type === 'connect') {
        const c = new FakeConn(this, m.from, m.cid); this.conns[m.cid] = c;
        this.emit('connection', c);
        this.bc.postMessage({ type: 'accept', to: m.from, from: this.id, cid: m.cid });
        c._open();
      } else if (m.type === 'accept') this.conns[m.cid]?._open();
      else if (m.type === 'data') this.conns[m.cid]?.emit('data', m.data);
      else if (m.type === 'close') { const c = this.conns[m.cid]; if (c && c.open) { c.open = false; c.emit('close'); } }
    }
    connect(id) {
      const cid = Math.random().toString(36).slice(2);
      const c = new FakeConn(this, id, cid); this.conns[cid] = c;
      this.bc.postMessage({ type: 'connect', to: id, from: this.id, cid });
      c._t = setTimeout(() => { if (!c.open) this.emit('error', { type: 'peer-unavailable' }); }, 1200);
      return c;
    }
    reconnect() {}
    destroy() { Object.values(this.conns).forEach(c => c.close()); try { this.bc.close(); } catch {} }
  };
})();
