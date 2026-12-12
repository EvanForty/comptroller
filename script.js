/* Comptroller — site script. No build step, no dependencies. */
/* ---- Tiny rendering runtime (no dependencies) ---- */
(function () {
  'use strict';
  var HOLE = /\{\{\s*([\w.$]+)\s*\}\}/g;
  function get(obj, path) {
    if (obj == null) return undefined;
    var parts = path.split('.'), v = obj;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function esc(v) {
    return v == null ? '' : String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  var comp, V = {}, textBinds = [], attrBinds = [], disBinds = [], lists = [], queued = false;

  window.DCLogic = function DCLogic(props) { this.props = props || {}; this.state = {}; };
  window.DCLogic.prototype.setState = function (u) {
    var p = typeof u === 'function' ? u(this.state) : u;
    if (!p) return;
    this.state = Object.assign({}, this.state, p);
    schedule();
  };
  window.DCLogic.prototype.forceUpdate = function () { schedule(); };

  function schedule() { if (queued) return; queued = true; Promise.resolve().then(function () { queued = false; render(); }); }

  function values() {
    var v = comp.renderVals();
    (v.rail || []).forEach(function (r) { r.chkHtml = r.on ? '<span style="width:4px;height:4px;background:#42F5C5"></span>' : ''; });
    v.walletMsgList = v.walletMsg ? [{}] : [];
    return v;
  }

  function fill(tpl, item, as, index) {
    return tpl.replace(HOLE, function (m, k) {
      if (k === '$index') return index;
      var v;
      if (as && k.indexOf(as + '.') === 0) v = get(item, k.slice(as.length + 1));
      else if (as && k === as) v = item;
      else v = get(V, k);
      return /Html$/.test(k) ? (v || '') : esc(v);
    });
  }

  function patch(oldEl, newEl) {
    if (oldEl.tagName !== newEl.tagName) { oldEl.replaceWith(newEl); return newEl; }
    var i, a;
    for (i = oldEl.attributes.length - 1; i >= 0; i--) { a = oldEl.attributes[i].name; if (!newEl.hasAttribute(a)) oldEl.removeAttribute(a); }
    for (i = 0; i < newEl.attributes.length; i++) { a = newEl.attributes[i]; if (oldEl.getAttribute(a.name) !== a.value) oldEl.setAttribute(a.name, a.value); }
    if (oldEl.innerHTML !== newEl.innerHTML) oldEl.innerHTML = newEl.innerHTML;
    return oldEl;
  }

  function render() {
    V = values();
    textBinds.forEach(function (b) { var s = b.tpl.replace(HOLE, function (m, k) { var v = get(V, k); return v == null ? '' : String(v); }); if (b.node.nodeValue !== s) b.node.nodeValue = s; });
    attrBinds.forEach(function (b) {
      var s = b.tpl.replace(HOLE, function (m, k) { var v = get(V, k); return v == null ? '' : String(v); });
      if (b.attr === 'value') { if (b.el.value !== s) b.el.value = s; }
      else if (b.el.getAttribute(b.attr) !== s) b.el.setAttribute(b.attr, s);
    });
    disBinds.forEach(function (b) { b.el.disabled = !!get(V, b.key); });
    lists.forEach(function (L) {
      var arr = get(V, L.name) || [];
      L.items = arr;
      var box = document.createElement('div');
      box.innerHTML = arr.map(function (it, i) { return fill(L.tpl, it, L.as, i); }).join('');
      var fresh = Array.prototype.slice.call(box.children);
      fresh.forEach(function (el, i) { el.setAttribute('data-gen', L.id); el.setAttribute('data-i', i); });
      var old = L.nodes;
      if (old.length === fresh.length) { L.nodes = old.map(function (o, i) { return patch(o, fresh[i]); }); }
      else {
        old.forEach(function (o) { o.remove(); });
        var after = L.anchor;
        fresh.forEach(function (el) { after.parentNode.insertBefore(el, after.nextSibling); after = el; });
        L.nodes = fresh;
      }
    });
  }

  function call(key, ev) {
    var fn;
    if (key.charAt(0) === '@') {
      var host = ev.target.closest('[data-gen]');
      if (!host) return;
      var L = lists.filter(function (l) { return l.id === host.getAttribute('data-gen'); })[0];
      var item = L && L.items[+host.getAttribute('data-i')];
      var path = key.slice(1); path = path.slice(path.indexOf('.') + 1);
      fn = get(item, path);
    } else fn = get(V, key);
    if (typeof fn === 'function') fn(ev);
  }

  function boot() {
    var root = document.querySelector('[data-cr]');
    document.querySelectorAll('template[data-list]').forEach(function (t, n) {
      var anchor = document.createComment('list ' + t.getAttribute('data-list'));
      t.replaceWith(anchor);
      lists.push({ id: 'L' + n, name: t.getAttribute('data-list'), as: t.getAttribute('data-as'), tpl: t.innerHTML.trim(), anchor: anchor, nodes: [], items: [] });
    });
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), node;
    while ((node = walker.nextNode())) if (node.nodeValue.indexOf('{{') > -1) textBinds.push({ node: node, tpl: node.nodeValue });
    root.querySelectorAll('*').forEach(function (el) {
      for (var i = 0; i < el.attributes.length; i++) { var a = el.attributes[i]; if (a.value.indexOf('{{') > -1) attrBinds.push({ el: el, attr: a.name, tpl: a.value }); }
      if (el.hasAttribute('data-dis')) disBinds.push({ el: el, key: el.getAttribute('data-dis') });
    });
    document.addEventListener('click', function (e) { var t = e.target.closest('[data-act]'); if (t) call(t.getAttribute('data-act'), e); });
    document.addEventListener('input', function (e) { var t = e.target.closest('[data-input]'); if (t) call(t.getAttribute('data-input'), e); });
    comp = new window.Component({});
    render();
    if (comp.componentDidMount) comp.componentDidMount();
  }
  window.__dcBoot = function () { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot(); };
})();

class Component extends DCLogic {
  constructor(...args) {
    super(...args);
    this.AG = [
      { id: 'AGT-07', name: 'Treasury Rebalancer', sig: true, base: 18, limit: 50000 },
      { id: 'AGT-21', name: 'Payments Router', sig: true, base: 46, limit: 5000 },
      { id: 'AGT-??', name: 'Unregistered Caller', sig: false, base: 80, limit: 0 }
    ];
    this.OP = [{ label: 'Pay invoice', amt: 1200 }, { label: 'Rebalance vault', amt: 18000 }, { label: 'Withdraw all', amt: 250000 }];
    this.ST = ['Verify identity', 'Evaluate risk', 'Check permissions', 'Execute'];
    this.EV = ['AGT-07 registered · identity anchored', 'Vault policy set · limit 50,000', 'Tx approved · 1,200 → vault 03', 'Risk score 81 → 62 · anomaly flagged', 'AGT-21 contained · permissions revoked', 'Operator attestation · stake bonded'];
    this.FW = [
      ['More agents integrate', 'As more AI agents integrate Comptroller, more machine-controlled capital sits under protocol oversight.'],
      ['Demand for security rises', 'More agents means more demand for registration, verification and treasury security services.'],
      ['Protocol revenue', 'Premium security services, treasury management and agent verification generate protocol revenue.'],
      ['Reinvestment', 'Revenue can be allocated toward security infrastructure, operator incentives and token buybacks, through a transparent governance-controlled mechanism.']
    ];
    let s = 7; this.rnd = [];
    for (let i = 0; i < 144; i++) { s = (s * 9301 + 49297) % 233280; this.rnd.push(s / 233280); }
    this.timers = []; this.fwManual = false; this.mx = -999; this.my = -999; this.heroS = 0;
    this.state = { agent: 0, op: 0, st: [0, 0, 0, 0], msg: ['', '', '', ''], verdict: '', running: false,
      log: ['> gate idle · pick an agent and an operation, then submit'],
      a: 1, e: 20, p: 30, h: 12, q: 0, qT: false, flagged: 0, contained: 0,
      clog: ['> swarm nominal · 36 agents under watch'], tamper: -1, fw: 0, done: 0,
      wallet: '', walletBusy: false, walletMsg: '' };
  }
  fmt(n) { return n.toLocaleString('en-US'); }
  h8(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  hash(str) { return this.h8(str) + this.h8(str + '#'); }
  pushLog(line) { this.setState((s) => ({ log: s.log.concat(line).slice(-6) })); }
  clog(line) { this.setState((s) => ({ clog: s.clog.concat(line).slice(-5) })); }
  run() {
    if (this.state.running) return;
    this.timers.forEach(clearTimeout); this.timers = [];
    const ag = this.AG[this.state.agent], op = this.OP[this.state.op];
    const risk = ag.base + (op.amt >= 100000 ? 40 : op.amt >= 10000 ? 15 : 3);
    const ck = [
      ag.sig ? [1, 'ML-DSA signature verified · identity anchored'] : [0, 'signature invalid · agent not in registry'],
      risk < 70 ? [1, 'risk ' + risk + '/100 · within tolerance'] : [0, 'risk ' + risk + '/100 · exceeds threshold of 70'],
      op.amt <= ag.limit ? [1, 'spend ' + this.fmt(op.amt) + ' ≤ limit ' + this.fmt(ag.limit)] : [0, 'spend ' + this.fmt(op.amt) + ' exceeds limit ' + this.fmt(ag.limit)]
    ];
    this.setState({ running: true, st: [0, 0, 0, 0], msg: ['', '', '', ''], verdict: '', log: ['> ' + ag.id + ' requests: ' + op.label.toLowerCase() + ' · ' + this.fmt(op.amt) + ' USDC'] });
    const T = (fn, ms) => this.timers.push(setTimeout(fn, ms));
    const setSt = (i, v, m) => this.setState((s) => { const st = s.st.slice(), msg = s.msg.slice(); st[i] = v; if (m != null) msg[i] = m; return { st, msg }; });
    let t = 250;
    for (let i = 0; i < 3; i++) {
      const ok = ck[i][0], m = ck[i][1];
      T(() => setSt(i, 1), t); t += 650;
      T(() => { setSt(i, ok ? 2 : 3, m); this.pushLog((ok ? '  ✓ ' : '  ✗ ') + m); }, t); t += 150;
      if (!ok) {
        T(() => {
          this.setState((s) => { const st = s.st.slice(), msg = s.msg.slice(); for (let j = i + 1; j < 3; j++) { st[j] = 4; msg[j] = 'skipped'; } st[3] = 3; msg[3] = 'blocked · no funds moved'; return { st, msg, verdict: 'REJECTED', running: false }; });
          this.pushLog('> REJECTED · execution blocked at: ' + this.ST[i].toLowerCase());
        }, t);
        return;
      }
    }
    T(() => setSt(3, 1), t); t += 650;
    T(() => { setSt(3, 2, 'executed via protocol-controlled account'); this.setState({ verdict: 'APPROVED', running: false }); this.pushLog('> APPROVED · executed through protocol-controlled account'); }, t);
  }
  flashWallet(msg) { clearTimeout(this.wt); this.setState({ walletMsg: msg }); this.wt = setTimeout(() => this.setState({ walletMsg: '' }), 4500); }
  async connectWallet() {
    if (this.state.walletBusy) return;
    if (this.state.wallet) {
      try { if (this.provider && this.provider.disconnect) await this.provider.disconnect(); } catch (e) {}
      this.provider = null; this.setState({ wallet: '' }); return;
    }
    const w = window;
    const p = (w.phantom && w.phantom.solana) || (w.solflare && w.solflare.connect ? w.solflare : null) || (w.backpack && w.backpack.connect ? w.backpack : null) || w.solana;
    if (!p || !p.connect) { this.flashWallet('No Solana wallet detected. Install Phantom, Solflare or Backpack, then try again.'); return; }
    this.setState({ walletBusy: true });
    try {
      const r = await p.connect();
      const pk = (r && r.publicKey) || p.publicKey;
      const addr = pk ? pk.toString() : '';
      if (!addr) throw new Error('no key');
      this.provider = p; this.setState({ wallet: addr, walletBusy: false });
    } catch (e) { this.setState({ walletBusy: false }); this.flashWallet('Wallet connection was cancelled.'); }
  }
  sync() { const A = this.A || []; this.setState({ flagged: A.filter((a) => a.f).length, contained: A.filter((a) => a.c).length }); }
  containAll() { const A = this.A || []; const f = A.filter((a) => a.f); f.forEach((a) => { a.f = false; a.c = true; }); this.clog(f.length ? '> ' + f.length + ' agent(s) contained · permissions revoked' : '> no flagged agents right now'); this.sync(); }
  releaseAll() { const A = this.A || []; const c = A.filter((a) => a.c); c.forEach((a) => { a.c = false; a.vx = (Math.random() - 0.5) * 0.8; a.vy = (Math.random() - 0.5) * 0.8; }); this.clog(c.length ? '> ' + c.length + ' agent(s) released after review' : '> nothing to release'); this.sync(); }
  renderVals() {
    const S = this.state;
    const pill = (on) => on ? { bc: '#42F5C5', bg: '#0F2E2E', fg: '#42F5C5' } : { bc: '#2A3F57', bg: '#0E1C2E', fg: '#C5CDD6' };
    const agents = this.AG.map((a, i) => Object.assign({ id: a.id, name: a.name, pick: () => { if (!this.state.running) this.setState({ agent: i }); } }, pill(S.agent === i)));
    const ops = this.OP.map((o, i) => Object.assign({ label: o.label, amt: this.fmt(o.amt), pick: () => { if (!this.state.running) this.setState({ op: i }); } }, pill(S.op === i)));
    const SC = [
      { bc: '#2A3F57', bg: '#0E1C2E', fg: '#8A9BB0', tag: 'WAITING' }, { bc: '#9DF0FA', bg: '#10293A', fg: '#9DF0FA', tag: 'CHECKING' },
      { bc: '#42F5C5', bg: '#0F2E2E', fg: '#42F5C5', tag: 'PASS' }, { bc: '#FFB547', bg: '#33260F', fg: '#FFB547', tag: 'FAIL' },
      { bc: '#2A3F57', bg: '#0E1C2E', fg: '#7D8DA1', tag: 'SKIPPED' }];
    const stages = this.ST.map((n, i) => Object.assign({ n: '0' + (i + 1), name: n, msg: S.msg[i] || '—' }, SC[S.st[i]]));
    const verdict = S.verdict || (S.running ? 'PROCESSING' : 'READY');
    const vc = S.verdict === 'APPROVED' ? '#42F5C5' : S.verdict === 'REJECTED' ? '#FFB547' : '#2A3F57';
    const score = Math.max(0, Math.min(100, Math.round(70 - S.a * 5 - S.e * 0.25 - S.p * 0.2 + S.h * 0.9)));
    const tier = score >= 75 ? ['TRUSTED', '#42F5C5', 'Full protocol permissions within vault limits.'] : score >= 50 ? ['MONITORED', '#9DF0FA', 'Normal operation with elevated oversight sampling.'] : score >= 25 ? ['RESTRICTED', '#FFB547', 'Large transfers require additional authorization.'] : ['CONTAINED', '#FF8A8A', 'Permissions revoked pending review.'];
    const lit = Math.round(score / 5); const meter = [];
    for (let i = 0; i < 20; i++) meter.push({ bg: i < lit ? tier[1] : '#16263A' });
    const setR = (k) => (e) => this.setState({ [k]: +e.target.value });
    const qn = S.q / 100; let broken = 0; const qc = [], qp = [];
    for (let i = 0; i < 144; i++) {
      const x = i % 12, y = (i / 12) | 0, r = this.rnd[i]; const br = qn > r * 0.92 + 0.04; if (br) broken++;
      qc.push({ o: br ? 0.07 : 1, y: br ? 10 : 0, bg: ((x * 7 + y * 3) % 5 === 0) ? '#4FA8C7' : '#1F5574' });
      qp.push({ bg: ((x + y) % 3 === 0 || (x - y + 12) % 4 === 0) ? '#42F5C5' : '#155B4E' });
    }
    const frac = broken / 144;
    const cS = frac < 0.05 ? ['SECURE TODAY', '#9DF0FA'] : frac < 0.6 ? ['DEGRADING', '#FFB547'] : ['FORGEABLE', '#FF8A8A'];
    const zero = '0'.repeat(16); const hashes = []; let p0 = zero;
    for (let i = 0; i < 6; i++) { const hh = this.hash(p0 + this.EV[i]); hashes.push(hh); p0 = hh; }
    const CS = [['VERIFIED', '#42F5C5', '#2A3F57', '#0E1C2E'], ['HASH MISMATCH', '#FFB547', '#FFB547', '#33260F'], ['UNVERIFIABLE', '#FF8A8A', '#5A3340', '#1F1420']];
    const blocks = this.EV.map((ev, i) => {
      const data = S.tamper === i ? 'Tx approved · 950,000 → unknown wallet' : ev;
      const pv = i ? hashes[i - 1] : zero;
      const C = CS[S.tamper < 0 || i < S.tamper ? 0 : i === S.tamper ? 1 : 2];
      return { n: '#' + String(i + 1).padStart(4, '0'), data, prev: pv.slice(0, 12), hash: hashes[i].slice(0, 12), calc: this.hash(pv + data).slice(0, 12),
        stat: C[0], sc: C[1], bc: C[2], bg: C[3], tamper: () => this.setState({ tamper: i }) };
    });
    const fwBtns = this.FW.map((f, i) => ({ n: '0' + (i + 1), t: f[0], pick: () => { this.fwManual = true; this.setState({ fw: i }); },
      bc: S.fw === i ? '#42F5C5' : '#2A3F57', fg: S.fw === i ? '#42F5C5' : '#C5CDD6', bg: S.fw === i ? '#0F2E2E' : '#0E1C2E' }));
    const nf = (i) => S.fw === i ? '#1F6E66' : '#0E1C2E';
    const RL = ['Problem', 'Features', 'Gate', 'Risk', 'Quantum', 'Contain', 'Audit', 'Token', 'Vision'];
    const rail = RL.map((l, i) => ({ l, on: i < S.done, bc: i < S.done ? '#42F5C5' : '#3A5070', fg: i < S.done ? '#42F5C5' : '#8A9BB0' }));
    const all = S.done >= 9;
    const wa = S.wallet;
    return {
      connectWallet: () => this.connectWallet(), walletMsg: S.walletMsg,
      walletLabel: wa ? wa.slice(0, 4) + '…' + wa.slice(-4) : S.walletBusy ? 'Connecting…' : 'Connect wallet',
      walletAria: wa ? 'Wallet connected: ' + wa + '. Click to disconnect.' : 'Connect a Solana wallet',
      walletBg: wa ? '#0F2E2E' : '#42F5C5', walletFg: wa ? '#42F5C5' : '#0B1726', walletDot: wa ? '#42F5C5' : '#0B1726',
      agents, ops, stages, verdict, vc, log: S.log, running: S.running, run: () => this.run(),
      a: S.a, e: S.e, p: S.p, h: S.h, setA: setR('a'), setE: setR('e'), setP: setR('p'), setH: setR('h'),
      score, tierName: tier[0], tierColor: tier[1], tierText: tier[2], meter,
      q: S.q, qc, qp, cStat: cS[0], cStatC: cS[1], brokenPct: Math.round(frac * 100),
      setQ: (e) => this.setState({ q: +e.target.value, qT: true }), autoQ: () => this.setState({ qT: false }), qMode: S.qT ? 'Back to scroll' : 'Scroll-linked',
      flagged: S.flagged, contained: S.contained, clog: S.clog, containAll: () => this.containAll(), releaseAll: () => this.releaseAll(),
      blocks, restore: () => this.setState({ tamper: -1 }),
      chainC: S.tamper < 0 ? '#42F5C5' : '#FFB547',
      chainMsg: S.tamper < 0 ? '■ Chain intact · 6 of 6 records verified' : '▲ Tampering detected at block #' + String(S.tamper + 1).padStart(4, '0') + ' · ' + (6 - S.tamper) + ' records untrusted',
      fwBtns, fwText: this.FW[S.fw][1], fwN: '0' + (S.fw + 1), n0: nf(0), n1: nf(1), n2: nf(2), n3: nf(3),
      rail, stamp: all ? 'Audit complete · 9 of 9 checks passed' : 'Audit in progress · ' + S.done + ' of 9 checks', stampC: all ? '#42F5C5' : '#9DF0FA'
    };
  }
  componentDidMount() {
    const root = document.querySelector('[data-cr]'); if (!root) return;
    root.classList.add('js');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reduce = reduce;
    const G = '█▓▒░<>/\\#01';
    const scramble = (el) => {
      const node = el.firstChild; if (!node || node.nodeType !== 3 || reduce) return;
      const fin = el.getAttribute('data-txt') || node.nodeValue; el.setAttribute('data-txt', fin);
      let f = 0; const N = 22;
      const tick = () => { f++; let o = ''; for (let i = 0; i < fin.length; i++) { const ch = fin[i]; o += (ch === ' ' || i < fin.length * f / N) ? ch : G[(Math.random() * G.length) | 0]; } node.nodeValue = f < N ? o : fin; if (f < N) requestAnimationFrame(tick); };
      tick();
    };
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); if (e.target.hasAttribute('data-scr')) scramble(e.target); this.io.unobserve(e.target); } }), { threshold: 0.12 });
      root.querySelectorAll('.rv,[data-scr]').forEach((el) => this.io.observe(el));
    } else root.querySelectorAll('.rv').forEach((el) => el.classList.add('in'));

    const ty = root.querySelector('[data-type]');
    if (ty && ty.firstChild && !reduce) {
      const PH = ['verify identity', 'evaluate risk', 'check permissions', 'approve execution', 'write audit record'];
      let pi = 0, ci = PH[0].length, del = true;
      const tt = () => {
        const w = PH[pi];
        if (del) { ci--; if (ci <= 0) { del = false; pi = (pi + 1) % PH.length; } }
        else { ci++; if (ci >= PH[pi].length) { del = true; ty.firstChild.nodeValue = PH[pi]; this.tt = setTimeout(tt, 1500); return; } }
        ty.firstChild.nodeValue = PH[pi].slice(0, Math.max(1, ci));
        this.tt = setTimeout(tt, del ? 30 : 60);
      };
      this.tt = setTimeout(tt, 2200);
    }

    const hc = root.querySelector('[data-hero]');
    if (hc) {
      const ctx = hc.getContext('2d'); const P = []; const put = (x, y, c) => P.push({ gx: x, gy: y, c });
      const L = (a, b, t) => Math.round(a + (b - a) * t);
      for (let y = 4; y <= 37; y++) for (let x = 1; x <= 28; x++) {
        const edge = x <= 2 || x >= 27 || y >= 36 || (y <= 5 && (x <= 6 || x >= 23)); if (!edge) continue;
        if ((x === 1 || x === 28) && (y <= 5 || y >= 36)) continue; if ((x === 2 || x === 27) && (y === 4 || y === 37)) continue;
        const t = (y - 4) / 33; put(x, y, 'rgb(' + L(160, 0, t) + ',' + L(248, 229, t) + ',' + L(255, 255, t) + ')');
      }
      const W = '#F4FBFF';
      for (let x = 12; x <= 17; x++) put(x, 0, W);
      [11, 12, 17, 18].forEach((x) => put(x, 1, W)); [10, 11, 18, 19].forEach((x) => put(x, 2, W));
      [8, 9, 10, 19, 20, 21].forEach((x) => put(x, 3, W));
      for (let y = 4; y <= 5; y++) [8, 9, 20, 21].forEach((x) => put(x, y, W));
      for (let y = 6; y <= 7; y++) for (let x = 8; x <= 21; x++) put(x, y, W);
      for (let k = 0; k < 3; k++) {
        const t = 12 + k * 8;
        for (let y = t; y <= t + 4; y++) for (let x = 5; x <= 9; x++) { if (!(y === t || y === t + 4 || x === 5 || x === 9)) continue; if ((x === 9 && y <= t + 1) || (x === 8 && y === t)) continue; put(x, y, W); }
        [[6, t + 2], [7, t + 3], [8, t + 2], [9, t + 1], [10, t]].forEach((q) => put(q[0], q[1], '#42F5C5'));
        for (let x = 12; x <= 24; x++) put(x, t + 1, '#C8F7FF');
        for (let x = 12; x <= 19; x++) put(x, t + 3, '#7FE6F5');
      }
      const fit = () => { const r = hc.getBoundingClientRect(); const d = Math.min(2, window.devicePixelRatio || 1); hc.width = Math.max(1, r.width * d); hc.height = Math.max(1, r.height * d); ctx.setTransform(d, 0, 0, d, 0, 0); this.hw = r.width; this.hh = r.height; const cs = Math.max(4, Math.floor(Math.min(r.width / 33, r.height / 42))); this.cs = cs; this.ox = (r.width - 29 * cs) / 2; this.oy = (r.height - 38 * cs) / 2; };
      fit(); this.fit1 = fit;
      P.forEach((p) => { p.x = Math.random() * this.hw; p.y = Math.random() * this.hh; p.vx = 0; p.vy = 0; p.d = p.gy * 16 + Math.random() * 260; p.sx = (Math.random() - 0.5) * 2; p.sy = -Math.random() * 1.6 - 0.2; });
      hc.addEventListener('pointermove', (e) => { const r = hc.getBoundingClientRect(); this.mx = e.clientX - r.left; this.my = e.clientY - r.top; });
      hc.addEventListener('pointerleave', () => { this.mx = -999; this.my = -999; });
      const t0 = performance.now();
      const loop = (now) => {
        this.raf1 = requestAnimationFrame(loop);
        const sc = this.heroS || 0; if (sc >= 1) return;
        const el = now - t0, cs = this.cs;
        ctx.clearRect(0, 0, this.hw, this.hh);
        for (const p of P) {
          const tx = this.ox + p.gx * cs + p.sx * sc * 280, ty = this.oy + p.gy * cs + p.sy * sc * 280;
          if (reduce) { p.x = tx; p.y = ty; }
          else if (el >= p.d) {
            p.vx += (tx - p.x) * 0.07; p.vy += (ty - p.y) * 0.07;
            const dx = p.x - this.mx, dy = p.y - this.my, dd = dx * dx + dy * dy;
            if (dd < 7000) { const di = Math.sqrt(dd) || 1, f = (7000 - dd) / 7000 * 7; p.vx += dx / di * f; p.vy += dy / di * f; }
            p.vx *= 0.8; p.vy *= 0.8; p.x += p.vx; p.y += p.vy;
          }
          ctx.globalAlpha = (!reduce && el < p.d) ? 0.12 : 1 - sc * 0.7;
          ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), cs - 2, cs - 2);
        }
        if (el > 1800) { const span = 38 * cs, yy = this.oy + ((el - 1800) / 9) % (span + 120) - 60; if (yy > this.oy && yy < this.oy + span) { ctx.globalAlpha = 0.35 * (1 - sc); ctx.fillStyle = '#42F5C5'; ctx.fillRect(this.ox - 16, Math.round(yy), 29 * cs + 32, 3); } }
        ctx.globalAlpha = 1;
      };
      this.raf1 = requestAnimationFrame(loop);
    }

    const sw = root.querySelector('[data-swarm]');
    if (sw) {
      const c2 = sw.getContext('2d'); const A = []; this.A = A;
      const fit2 = () => { const r = sw.getBoundingClientRect(); const d = Math.min(2, window.devicePixelRatio || 1); sw.width = Math.max(1, r.width * d); sw.height = Math.max(1, r.height * d); c2.setTransform(d, 0, 0, d, 0, 0); this.sw = r.width; this.sh = r.height; A.forEach((a) => { a.x = Math.min(a.x, this.sw - 14); a.y = Math.min(a.y, this.sh - 14); }); };
      fit2(); this.fit2 = fit2;
      for (let i = 0; i < 36; i++) A.push({ id: 'AGT-' + (10 + i), x: 20 + Math.random() * (this.sw - 40), y: 30 + Math.random() * (this.sh - 50), vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8, f: false, c: false });
      sw.addEventListener('click', (e) => {
        const r = sw.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let best = null, bd = 900;
        for (const a of A) { const d = (a.x - mx) * (a.x - mx) + (a.y - my) * (a.y - my); if (d < bd) { bd = d; best = a; } }
        if (!best) return;
        if (best.c) this.clog('> ' + best.id + ' already contained');
        else if (best.f) { best.f = false; best.c = true; this.clog('> ' + best.id + ' contained · permissions revoked · vault locked'); this.sync(); }
        else this.clog('> ' + best.id + ' inspected · behavior nominal');
      });
      let last = 0;
      const draw = (now) => {
        this.raf2 = requestAnimationFrame(draw);
        if (now - last > 2400) { last = now; const free = A.filter((a) => !a.f && !a.c); if (A.filter((a) => a.f).length < 4 && free.length) { const a = free[(Math.random() * free.length) | 0]; a.f = true; a.vx *= 2; a.vy *= 2; this.clog('> ' + a.id + ' flagged · anomalous transfer pattern'); this.sync(); } }
        const W2 = this.sw, H2 = this.sh;
        c2.fillStyle = '#08121F'; c2.fillRect(0, 0, W2, H2);
        c2.fillStyle = '#14263C'; for (let x = 12; x < W2; x += 24) for (let y = 12; y < H2; y += 24) c2.fillRect(x, y, 2, 2);
        c2.strokeStyle = 'rgba(66,245,197,0.13)'; c2.lineWidth = 1; c2.beginPath();
        for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; if (a.c || b.c) continue; const dx = a.x - b.x, dy = a.y - b.y; if (dx * dx + dy * dy < 6400) { c2.moveTo(a.x, a.y); c2.lineTo(b.x, b.y); } }
        c2.stroke();
        const blink = Math.floor(now / 260) % 2;
        for (const a of A) {
          if (!a.c && !reduce) { a.x += a.vx; a.y += a.vy; if (a.x < 12 || a.x > W2 - 12) a.vx *= -1; if (a.y < 24 || a.y > H2 - 12) a.vy *= -1; }
          const X = Math.round(a.x) - 7, Y = Math.round(a.y) - 7;
          c2.fillStyle = a.c ? '#4A5E78' : a.f ? (blink ? '#FFB547' : '#B87A20') : '#42F5C5';
          c2.fillRect(X, Y, 14, 14); c2.fillStyle = '#08121F'; c2.fillRect(X + 3, Y + 4, 3, 3); c2.fillRect(X + 8, Y + 4, 3, 3); c2.fillRect(X + 4, Y + 10, 6, 2);
          if (a.c) { c2.fillStyle = '#C5CDD6'; c2.fillRect(X - 6, Y - 6, 26, 2); c2.fillRect(X - 6, Y + 18, 26, 2); for (let k = 0; k < 5; k++) c2.fillRect(X - 6 + k * 6, Y - 6, 2, 26); }
          if (a.f) { c2.fillStyle = '#FFB547'; c2.fillRect(X + 6, Y - 12, 2, 4); c2.fillRect(X + 6, Y - 6, 2, 2); }
        }
      };
      this.raf2 = requestAnimationFrame(draw);
    }

    const ids = ['overview', 'features', 'gate', 'risk', 'quantum', 'contain', 'audit', 'token', 'vision'];
    const secs = ids.map((id) => root.querySelector('#' + id));
    const bar = root.querySelector('[data-bar]'), pct = root.querySelector('[data-pct]'), ring = root.querySelector('[data-ring]');
    const hero = root.querySelector('#top'), qs = root.querySelector('#quantum'), tk = root.querySelector('#token');
    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = window.innerHeight, rr = root.getBoundingClientRect(), den = rr.height - vh;
      const p = den > 50 ? Math.min(1, Math.max(0, -rr.top / den)) : 1;
      if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
      if (pct && pct.firstChild) pct.firstChild.nodeValue = String(Math.round(p * 100)).padStart(3, '0') + '%';
      let done = 0; secs.forEach((s) => { if (s && s.getBoundingClientRect().top < vh * 0.55) done++; });
      if (done !== this.state.done) this.setState({ done });
      if (hero) { const hr = hero.getBoundingClientRect(); this.heroS = Math.min(1, Math.max(0, -hr.top / (hr.height * 0.9))); }
      if (qs && !this.state.qT) { const qr = qs.getBoundingClientRect(); const qp = (vh - qr.top) / (qr.height + vh); const q = Math.round(Math.min(1, Math.max(0, (qp - 0.3) / 0.4)) * 100); if (q !== this.state.q) this.setState({ q }); }
      if (ring && !reduce) ring.style.transform = 'rotate(' + (-rr.top * 0.08).toFixed(1) + 'deg)';
      if (tk && !this.fwManual) { const tr = tk.getBoundingClientRect(); const fw = Math.min(3, Math.max(0, Math.floor(((vh * 0.6 - tr.top) / tr.height) * 4))); if (fw !== this.state.fw) this.setState({ fw }); }
    };
    this.onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    this.onResize = () => { if (this.fit1) this.fit1(); if (this.fit2) this.fit2(); this.onScroll(); };
    window.addEventListener('scroll', this.onScroll, { passive: true, capture: true });
    window.addEventListener('resize', this.onResize);
    update();
  }
  componentWillUnmount() {
    cancelAnimationFrame(this.raf1); cancelAnimationFrame(this.raf2); clearTimeout(this.tt); clearTimeout(this.wt);
    this.timers.forEach(clearTimeout); if (this.io) this.io.disconnect();
    window.removeEventListener('scroll', this.onScroll, { capture: true }); window.removeEventListener('resize', this.onResize);
  }
}
window.Component = Component;
window.__dcBoot();
