(function () {
  const $ = (id) => document.getElementById(id);
  // Sheet answers that arrive during the Access Granted animation are drawn when it ends, so it never stutters
  const rerender = () => { const a = window.__app; if (a && !(a.state && a.state.unl)) a.forceUpdate(); };
  // Android app: the phone's navigation bar stays hidden on the fingerprint screen
  window.BARS = (on) => { try { if (window.NexusNative && NexusNative.bars) NexusNative.bars(!!on); } catch (e) {} };

  // ---------- Backup of everything typed in the app ----------
  // nw_state (this phone's browser storage) is the working copy. Every change is also written to a second store on the
  // phone (IndexedDB, plus a private file in the Android app) with one kept copy per day, and to the linked Google Sheet.
  // At start the newest readable copy wins, so an update or a damaged save can never put the starting values back.
  const VAULT = window.VAULT = (function () {
    const KEEP = 30, V = { sheet: 'wait', sheetAt: Number(localStorage.getItem('nw_bk_sent')) || 0, phoneAt: Number(localStorage.getItem('nw_state_at')) || 0 };
    const N = window.NexusNative, native = (k, ...x) => { try { return N && N[k] ? N[k](...x) : null; } catch (e) { return null; } };
    const parse = (s) => { try { const o = typeof s === 'string' ? JSON.parse(s) : s; return o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length ? o : null; } catch (e) { return null; } };
    const day = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const store = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
    let dbp = null;
    const db = () => dbp = dbp || new Promise((ok, no) => { const q = indexedDB.open('nw-vault', 1); q.onupgradeneeded = () => q.result.createObjectStore('c', { keyPath: 'k' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const tx = async (mode, fn) => { const t = (await db()).transaction('c', mode), q = fn(t.objectStore('c')); return new Promise((ok, no) => { t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
    const all = async () => { try { return ((await tx('readonly', (s) => s.getAll())) || []).filter((x) => parse(x.d)); } catch (e) { return []; } };
    const put = async (k, at, d) => { try { await tx('readwrite', (s) => s.put({ k, at, d })); } catch (e) {} };
    let last = null, tPhone = null, tSheet = null, busy = false, again = false;
    const dev = localStorage.getItem('nw_dev') || Math.random().toString(36).slice(2, 8); store('nw_dev', dev);
    const call = async (q, body) => { const c = SHEET.cfg; const x = new AbortController(), to = setTimeout(() => x.abort(), 25000);
      try { const res = await (body ? fetch(c.url, { method: 'POST', signal: x.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ token: c.token }, body)) }) : fetch(c.url + '?' + q + '&token=' + encodeURIComponent(c.token), { signal: x.signal })); return await res.json(); } finally { clearTimeout(to); } };
    // The sheet copy carries only the last 4 digits of account numbers, which is all the app ever shows
    const forSheet = (s) => { const o = parse(s); if (!o) return null; const cut = (b) => b && b.acc ? Object.assign({}, b, { acc: String(b.acc).slice(-4) }) : b; if (Array.isArray(o.banks)) o.banks = o.banks.map(cut); if (o.bkf) o.bkf = cut(o.bkf); return JSON.stringify(o); };

    const phone = async () => { clearTimeout(tPhone); tPhone = null; if (!last) return; const at = V.phoneAt, d = last;
      native('backup', JSON.stringify({ at, d })); await put('latest', at, d); await put('d-' + day(at), at, d);
      const old = (await all()).filter((x) => x.k.indexOf('d-') === 0).sort((x, y) => y.at - x.at).slice(KEEP); for (const x of old) { try { await tx('readwrite', (s) => s.delete(x.k)); } catch (e) {} } paint(); };
    const later = (ms) => { clearTimeout(tSheet); tSheet = setTimeout(push, ms); };
    async function push() { clearTimeout(tSheet); tSheet = null; if (window.PREVIEW || !SHEET.cfg || (!last && !localStorage.getItem('nw_fresh'))) return; if (busy) { again = true; return; } busy = true;
      try {
        if (localStorage.getItem('nw_fresh')) { const ok = await look(); if (!ok || !last) return; } // never write over the sheet's copy before it has been read
        if (localStorage.getItem('nw_bk_last') === hash(last)) { V.sheet = 'ok'; return; }
        const d = last, at = V.phoneAt, j = await call('', { action: 'backup', at, dev, data: forSheet(d) });
        if (j.ok && j.backup) { V.sheet = 'ok'; V.sheetAt = Date.now(); store('nw_bk_sent', V.sheetAt); store('nw_bk_last', hash(d)); if (last !== d) again = true; }
        else V.sheet = j.error === 'unauthorized' ? 'fail' : 'old';
      } catch (e) { V.sheet = 'fail'; }
      finally { busy = false; paint(); if (again) { again = false; later(3000); } else if (V.sheet === 'fail') later(120000); } }
    const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + '.' + h; };
    // A phone that starts empty: bring back the sheet's copy. If something was already typed here, ask instead of replacing it.
    async function look() {
      const j = await call('backup=1'); if (!j.ok || !('backup' in j)) { V.sheet = j.ok ? 'old' : 'fail'; return false; }
      const d = j.backup && parse(j.backup.data);
      if (!d) { localStorage.removeItem('nw_fresh'); return true; }
      if (!last) { adopt(JSON.stringify(d), j.backup.at); localStorage.removeItem('nw_fresh'); if (V.up) location.reload(); return true; }
      if (V.ask) return false; V.ask = { at: j.backup.at, d: JSON.stringify(d) }; open(); return false; }
    const adopt = (d, at) => { store('nw_state', d); store('nw_state_at', at); V.phoneAt = Number(at) || Date.now(); last = d; };
    V.boot = async function () {
      const raw = localStorage.getItem('nw_state'), here = parse(raw) && raw, c = await all(), nat = parse(native('restore'));
      const pick = c.map((x) => ({ at: x.at, d: x.d })); if (nat && parse(nat.d)) pick.push({ at: Number(nat.at) || 0, d: nat.d });
      pick.sort((x, y) => y.at - x.at);
      if (raw && !here) await put('damaged', Date.now(), raw);
      if (pick[0] && (!here || pick[0].at > V.phoneAt)) adopt(pick[0].d, pick[0].at);
      else if (here) { last = here; if (!V.phoneAt) { V.phoneAt = Date.now(); store('nw_state_at', V.phoneAt); } }
      else store('nw_fresh', '1');
      if (localStorage.getItem('nw_fresh') && !last && SHEET.cfg && !window.PREVIEW) { try { await Promise.race([look(), new Promise((ok) => setTimeout(ok, 9000))]); } catch (e) {} }
      V.up = true; if (last) await phone(); later(6000);
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    };
    V.save = function (o) { const d = JSON.stringify(o); if (d === last || d === '{}') return; last = d; V.phoneAt = Date.now(); V.full = !store('nw_state', d); store('nw_state_at', V.phoneAt); clearTimeout(tPhone); tPhone = setTimeout(phone, 400); later(5000); };
    const flush = () => { if (tPhone) phone(); if (tSheet) push(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); window.addEventListener('pagehide', flush);

    // ---------- Backup page ----------
    const when = (t) => new Date(Number(t)).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
    const btn = (txt, fn, cls) => { const b = el('button', cls || '', txt); b.type = 'button'; b.onclick = fn; return b; };
    const sheetLine = () => window.PREVIEW ? 'Off in this preview' : !SHEET.cfg ? 'No Google Sheet is linked' : V.sheet === 'old' ? 'Waiting: the script in your Google Sheet needs its backup update' : V.sheet === 'fail' ? 'Could not reach the sheet, trying again shortly' + (V.sheetAt ? '. Last saved ' + when(V.sheetAt) : '') : V.sheetAt ? 'Saved ' + when(V.sheetAt) : 'Saving shortly';
    let box = null;
    async function use(d, at) { if (last) await put('before-restore', V.phoneAt, last); const now = Date.now(); adopt(d, now); native('backup', JSON.stringify({ at: now, d })); await put('latest', now, d); localStorage.removeItem('nw_fresh'); localStorage.removeItem('nw_bk_last'); V.save = () => {}; location.reload(); }
    const confirmUse = (row, x) => { row.replaceChildren(el('span', '', 'Replace the values on this phone with this copy?'), btn('Replace', () => use(x.d, x.at)), btn('Cancel', paint, 'ghost')); };
    const line = (x, label) => { const w = el('div', 'nxvrow'); w.append(el('span', '', label), btn('Restore', () => confirmUse(w, x), 'ghost')); return w; };
    async function paint() { if (!box) return; const list = (await all()).filter((x) => x.k !== 'damaged' && x.k !== 'latest').sort((x, y) => y.at - x.at); if (!box) return;
      const c = el('div', 'nxvin'), h = el('h2', '', 'Backup'); c.append(h, el('p', '', 'Everything you type is saved by itself. App updates never change it.'));
      if (V.ask) { const a = el('div', 'nxvcard ask'); a.append(el('b', '', 'Your Google Sheet has saved values'), el('span', '', 'From ' + when(V.ask.at) + '. Use them on this phone?'), btn('Use the sheet copy', () => use(V.ask.d, V.ask.at)), btn('Keep what is on this phone', () => { V.ask = null; localStorage.removeItem('nw_fresh'); later(500); paint(); }, 'ghost')); c.append(a); }
      const p = el('div', 'nxvcard'); p.append(el('b', '', 'On this phone'), el('span', '', V.phoneAt ? 'Saved ' + when(V.phoneAt) : 'Nothing typed yet')); c.append(p);
      const g = el('div', 'nxvcard'); g.append(el('b', '', 'Google Sheet'), el('span', '', sheetLine())); if (SHEET.cfg && !window.PREVIEW) g.append(btn('Back up now', async () => { localStorage.removeItem('nw_bk_last'); await push(); paint(); }, 'ghost')); c.append(g);
      if (list.length) { c.append(el('h3', '', 'Earlier copies on this phone')); list.forEach((x) => c.append(line(x, when(x.at) + (x.k === 'before-restore' ? ' (before last restore)' : '')))); }
      c.append(btn('Close', close)); const top = box.scrollTop; box.replaceChildren(c); box.scrollTop = top; }
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    function open() { if (box) return paint(); box = el('div'); box.id = 'nxVault'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Backup'); box.tabIndex = -1; document.body.append(box); window.addEventListener('keydown', esc, true); $('root').inert = true; paint(); box.focus(); rerender(); }
    function close() { if (!box) return false; box.remove(); box = null; window.removeEventListener('keydown', esc, true); $('root').inert = false; rerender(); return true; }
    V.open = open; V.close = close; V.isOpen = () => !!box; return V;
  })();

  // ---------- Confirmation before a typed value is saved ----------
  // ASK({ title, rows: [[name, new, old]], bad, yes, no }): nothing is changed until Confirm is pressed
  window.ASK = (function () {
    let box = null, cur = null, from = null;
    const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
    const done = (ok) => { if (!box) return; const c = cur; box.remove(); box = cur = null; window.removeEventListener('keydown', key, true); if (!VAULT.isOpen()) $('root').inert = false;
      if (from && document.contains(from) && from.tagName !== 'INPUT') from.focus({ preventScroll: true }); (ok ? c.yes : c.no || (() => {}))(); rerender(); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } else if (e.key === 'Enter' && e.repeat) e.preventDefault(); };
    const ask = function (o) {
      if (box) done(false); cur = o; from = document.activeElement;
      box = el('div'); box.id = 'nxAsk'; box.tabIndex = -1; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'nxAskT');
      const c = el('div', 'nxaskin'), h = el('h2', '', o.title); h.id = 'nxAskT'; c.append(h);
      const list = el('dl'); (o.rows || []).forEach((r) => { const w = el('div'), v = el('dd'); if (r[2] != null) { v.append(el('s', '', r[2]), el('span', 'nxarr', ' to ')); } v.append(el('b', '', r[1])); w.append(el('dt', '', r[0]), v); list.append(w); }); c.append(list); if (o.note) { const n = el('p', '', o.note); n.style.cssText = 'margin:0 0 18px;font-size:13px;line-height:1.5;color:#b8b8b8'; c.append(n); }
      const b = el('div', 'nxaskb'), no = el('button', 'ghost', o.bad ? 'OK' : o.noT || 'Cancel'), yes = el('button', '', o.yesT || 'Confirm'); no.type = yes.type = 'button'; no.onclick = () => done(false); yes.onclick = () => done(true);
      b.append(no); if (!o.bad) b.append(yes); c.append(b); box.append(c); document.body.append(box); window.addEventListener('keydown', key, true); $('root').inert = true; (o.bad ? no : yes).focus({ preventScroll: true }); setTimeout(rerender);
    };
    ask.isOpen = () => !!box; ask.close = () => done(false); return ask;
  })();

  // ---------- Google Sheet store ----------
  const SHEET = window.SHEET = { rows: [], draft: {}, status: 'Not connected', cfg: JSON.parse(localStorage.getItem('nw_cfg') || 'null'), timers: {} };
  try { const c = JSON.parse(localStorage.getItem('nw_rows') || 'null'); if (c) SHEET.rows = c; } catch (e) {}
  const stamp = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  // Changes meant for the sheet wait here (kept on the phone) until the sheet has confirmed them
  SHEET.queue = []; try { const q = JSON.parse(localStorage.getItem('nw_queue') || '[]'); if (Array.isArray(q)) SHEET.queue = q; } catch (e) {}
  const keepQ = () => { try { localStorage.setItem('nw_queue', JSON.stringify(SHEET.queue)); } catch (e) {} };
  const nameKey = (c) => String(c || '').trim().toLowerCase();
  const waitText = () => 'Waiting to send ' + SHEET.queue.length;
  // Rows as the sheet has them, with the changes that are still waiting put on top
  function withQueue(rows) {
    let out = rows.map((x) => Object.assign({}, x));
    SHEET.queue.forEach((b) => { const x = out.find((o) => nameKey(o.company) === nameKey(b.company));
      if (b.action === 'remove') out = out.filter((o) => o !== x);
      else if (b.action === 'setQty') { if (x) x.qty = b.qty; }
      else if (b.action === 'setLtp') { if (x) x.ltp = b.ltp; }
      else if (b.action === 'add') { if (x) x.qty = b.qty; else out.push({ company: b.company, ticker: b.ticker || '', qty: b.qty, ltp: b.ltp || 0 }); } });
    return out;
  }
  function setRows(rows) { SHEET.rows = withQueue(rows); localStorage.setItem('nw_rows', JSON.stringify(SHEET.rows)); SHEET.status = SHEET.queue.length ? waitText() : 'Synced with Google Sheet · ' + stamp(); rerender(); }
  if (SHEET.queue.length) SHEET.rows = withQueue(SHEET.rows); // changes typed just before the app was closed
  try { const h = JSON.parse(localStorage.getItem('nw_hist') || 'null'); if (h) { SHEET.nwh = h.nwh; SHEET.nwd = h.nwd; } } catch (e) {}
  function setHist(j) { SHEET.nwh = j.nwh || []; SHEET.nwd = j.nwd || []; localStorage.setItem('nw_hist', JSON.stringify({ nwh: SHEET.nwh, nwd: SHEET.nwd })); }
  // Store net worth in the sheet: today's row in "NWH Daily", this month in "NWH" (script never overwrites typed months).
  async function logNw() {
    const v = Math.round(window.__nwNow || 0); if (!SHEET.cfg || !SHEET.loaded || !(v > 0)) return;
    const today = new Date().toISOString().slice(0, 10), last = JSON.parse(localStorage.getItem('nw_log') || '{}');
    if (last.d === today && Math.abs(last.v - v) < 1) return;
    if (last.d === today && Date.now() - (last.t || 0) < 600000) return;
    try { const r = await fetch(SHEET.cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: SHEET.cfg.token, action: 'nwlog', value: v }) });
      const j = await r.json(); if (j.ok) { setHist(j); localStorage.setItem('nw_log', JSON.stringify({ d: today, v, t: Date.now() })); rerender(); } } catch (e) {}
  }
  SHEET.gold22 = Number(localStorage.getItem('nw_gold22')) || null;
  setInterval(() => SHEET.load(), 3600000); // hourly gold/FX/stock refresh even when idle
  SHEET.nwh = SHEET.nwh || []; SHEET.nwd = SHEET.nwd || [];
  SHEET.load = async function () {
    if (!SHEET.cfg) return;
    if (SHEET.queue.length) await SHEET.flush();
    const seen = sent;
    try { SHEET.status = 'Syncing…'; rerender();
      const r = await fetch(SHEET.cfg.url + '?token=' + encodeURIComponent(SHEET.cfg.token)); const j = await r.json();
      if (!j.ok) throw new Error(j.error || 'error'); if (j.gold22) { SHEET.gold22 = j.gold22; localStorage.setItem('nw_gold22', j.gold22); } if (j.nwh) setHist(j); SHEET.loaded = true; setTimeout(logNw, 4000); if (j.fx && Object.keys(j.fx).length) { window.FX = j.fx; localStorage.setItem('nw_fx', JSON.stringify(j.fx)); } if (seen === sent) setRows(j.rows); else setRows(SHEET.rows); // a change was saved meanwhile: this answer is older
    } catch (e) { SHEET.status = SHEET.queue.length ? waitText() : 'Offline · showing last sync'; rerender(); }
  };
  SHEET.post = async function (b) {
    if (!SHEET.cfg) { SHEET.status = 'Connect the sheet first (Settings)'; rerender(); return; }
    enqueue(b); setRows(SHEET.rows); await SHEET.flush();
  };
  let sent = 0, flushing = null;
  function enqueue(b) { // a newer change of the same kind for the same share replaces the older one
    const same = (x) => nameKey(x.company) === nameKey(b.company);
    SHEET.queue = SHEET.queue.filter((x) => !(same(x) && x !== SHEET.sending && (b.action === 'remove' || x.action === b.action)));
    SHEET.queue.push(b); keepQ();
  }
  // Sends the waiting changes one by one, in order. Sending one twice is harmless: every action sets a value.
  SHEET.flush = function () { return flushing || (flushing = (async () => {
    let added = false, note = '';
    try {
      while (SHEET.cfg && SHEET.queue.length) {
        const b = SHEET.sending = SHEET.queue[0]; SHEET.status = 'Saving to sheet…'; rerender();
        const x = new AbortController(), to = setTimeout(() => x.abort(), 30000); let j;
        try { const r = await fetch(SHEET.cfg.url, { method: 'POST', signal: x.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ token: SHEET.cfg.token }, b)) }); j = await r.json(); } finally { clearTimeout(to); }
        const no = !j.ok && /not found|price is live|unknown action/i.test(j.error || '');
        if (!j.ok && !no) throw new Error(j.error || 'error');
        sent++; SHEET.queue = SHEET.queue.filter((q) => q !== b); keepQ();
        if (no) note = 'Could not save ' + b.company + ': ' + (/not found/i.test(j.error) ? 'it is no longer in the sheet' : j.error);
        else { if (b.action === 'add' && b.ticker && b.ticker !== 'UNLISTED') added = true; setRows(j.rows); }
      }
      if (added) setTimeout(SHEET.load, 6000); // pick up GOOGLEFINANCE price
      if (note) { SHEET.status = note; rerender(); }
    } catch (e) { SHEET.status = waitText(); rerender(); }
    finally { SHEET.sending = null; flushing = null; }
  })()); };
  window.addEventListener('online', () => { if (SHEET.queue.length) SHEET.load(); });
  SHEET.setQty = function (company, n, raw) {
    SHEET.draft[company] = raw; const row = SHEET.rows.find((r) => r.company === company); if (row) row.qty = n; rerender();
    clearTimeout(SHEET.timers[company]);
    if (SHEET.cfg && !window.PREVIEW) enqueue({ action: 'setQty', company, qty: n });
    SHEET.timers[company] = setTimeout(() => { delete SHEET.draft[company]; if (SHEET.cfg && !window.PREVIEW) SHEET.flush(); else SHEET.post({ action: 'setQty', company, qty: n }); }, 900);
  };
  // ---------- Dividends (listed shares, last 12 months per share) via the sheet script, refreshed every 6 h ----------
  try { const d = JSON.parse(localStorage.getItem('nw_divs') || 'null'); if (d) { SHEET.divs = d.divs; SHEET.divT = d.t; } } catch (e) {}
  const dStamp = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  if (SHEET.divT) SHEET.divStatus = 'Listed share dividends fetched automatically · ' + dStamp(SHEET.divT);
  SHEET.loadDivs = async function (force) {
    if (!SHEET.cfg || SHEET.divBusy) return; if (!force && SHEET.divT && Date.now() - SHEET.divT < 6 * 3600000) return;
    SHEET.divBusy = true;
    try { const r = await fetch(SHEET.cfg.url + '?divs=1&token=' + encodeURIComponent(SHEET.cfg.token)); const j = await r.json();
      if (!j.ok || !j.divs) throw new Error(j.error || 'error');
      SHEET.divs = j.divs; SHEET.divT = Date.now(); localStorage.setItem('nw_divs', JSON.stringify({ divs: j.divs, t: SHEET.divT }));
      SHEET.divStatus = 'Listed share dividends fetched automatically · ' + dStamp(SHEET.divT);
    } catch (e) { SHEET.divStatus = 'Could not fetch dividends right now · showing last data'; }
    SHEET.divBusy = false; rerender();
  };
  setTimeout(() => SHEET.loadDivs(), 8000); setInterval(() => SHEET.loadDivs(), 3600000);
  // ---------- Analytics (Yahoo Finance price, 52W, fundamentals, sector) via the sheet script, refreshed every 12 h ----------
  try { const d = JSON.parse(localStorage.getItem('nw_stats') || 'null'); if (d) { SHEET.stats = d; } } catch (e) {}
  const sStat = () => SHEET.statStatus = SHEET.stats ? 'Yahoo Finance data · updated ' + dStamp(SHEET.stats.t) + (SHEET.stats.fundamentals ? '' : ' · fundamentals unavailable right now') : 'Fetching Yahoo Finance data…';
  sStat();
  SHEET.loadStats = async function (force) {
    if (!SHEET.cfg || SHEET.stBusy) return; if (!force && SHEET.stats && Date.now() - SHEET.stats.t < 12 * 3600000) return;
    SHEET.stBusy = true;
    try { const r = await fetch(SHEET.cfg.url + '?stats=' + (force ? 'force' : '1') + '&token=' + encodeURIComponent(SHEET.cfg.token)); const j = await r.json();
      if (!j.ok || !j.s) throw new Error(j.error || 'error');
      SHEET.stats = { t: j.t || Date.now(), fundamentals: !!j.fundamentals, s: j.s }; localStorage.setItem('nw_stats', JSON.stringify(SHEET.stats)); sStat();
    } catch (e) { SHEET.statStatus = 'Could not fetch Yahoo Finance data right now' + (SHEET.stats ? ' · showing last data' : ''); }
    SHEET.stBusy = false; rerender();
  };
  setTimeout(() => SHEET.loadStats(), 10000); setInterval(() => SHEET.loadStats(), 3600000);
  SHEET.draftL = {};
  SHEET.setLtp = function (company, n, raw) {   // unlisted shares: manual price
    SHEET.draftL[company] = raw; const row = SHEET.rows.find((r) => r.company === company); if (row) row.ltp = n; rerender();
    clearTimeout(SHEET.timers['L' + company]);
    if (SHEET.cfg && !window.PREVIEW) enqueue({ action: 'setLtp', company, ltp: n });
    SHEET.timers['L' + company] = setTimeout(() => { delete SHEET.draftL[company]; if (SHEET.cfg && !window.PREVIEW) SHEET.flush(); else SHEET.post({ action: 'setLtp', company, ltp: n }); }, 900);
  };
  setInterval(() => { if (document.visibilityState === 'visible' && !Object.keys(SHEET.draft).length && !Object.keys(SHEET.draftL).length && Date.now() - REST.load > (REST.on ? 119000 : 29000)) { REST.load = Date.now(); SHEET.load(); } }, 30000); // every 2 minutes while nobody touches the screen
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') SHEET.load(); });

  // ---------- FX (INR per unit) from the Google Sheet ----------
  try { window.FX = JSON.parse(localStorage.getItem('nw_fx') || 'null') || undefined; } catch (e) {}
  // Rates come from the sheet (Main Sheet, columns H = currency, I = INR per unit) via SHEET.load

  // ---------- EMI reminders: schedule copy for the service worker (best effort background notifications) ----------
  let emiT = null;
  if (window.NexusNative) caches.delete('nw-emi').catch(() => {}); // only the website can show these reminders
  else window.saveEmi = function (liabs) {
    clearTimeout(emiT); emiT = setTimeout(async () => {
      try {
        const items = (liabs || []).filter((l) => l.kind === 'monthly').map((l) => ({ id: l.id, name: l.name, emi: l.emi, mode: l.mode, start: l.start, tenure: l.tenure, payDay: l.payDay, created: l.created, done: (l.history || []).map((h) => h.key) }));
        const c = await caches.open('nw-emi'); await c.put('/__emi.json', new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } }));
        if (items.length && window.Notification && Notification.permission === 'granted' && navigator.serviceWorker) {
          const reg = await navigator.serviceWorker.ready;
          if (reg.periodicSync) { try { await reg.periodicSync.register('emi-check', { minInterval: 12 * 3600 * 1000 }); } catch (e) {} }
          if (reg.active) reg.active.postMessage('emi-check');
        }
      } catch (e) {}
    }, 1500);
  };

  // ---------- Fingerprint / phone-lock unlock (WebAuthn, on-device) ----------
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  window.unlock = async function () {
    if (window.NexusNative) return await new Promise((r) => { window.__bioCb = (ok) => r(!!ok); NexusNative.auth(); });
    try {
      if (!window.PublicKeyCredential || !(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return true;
      const challenge = crypto.getRandomValues(new Uint8Array(32)), id = localStorage.getItem('nw_cred');
      if (!id) {
        const cred = await navigator.credentials.create({ publicKey: { challenge, rp: { name: 'Nexus Wealth' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'giswin', displayName: 'Giswin' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } });
        localStorage.setItem('nw_cred', b64(cred.rawId)); return true;
      }
      await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 } });
      return true;
    } catch (e) { return false; }
  };

  // ---------- Start ----------
  // Show the first screen in one go, once its fonts, logo and the first video frame are ready (at most 1.8 s)
  async function reveal() {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), font = (f) => document.fonts.load(f, 'NEXUS').catch(() => {});
    const first = async () => { let v; while (!(v = (document.querySelector('#root canvas') || {}).nxVideo)) await wait(20);
      const logo = document.querySelector('#root img'); await Promise.all([font("700 31px Cinzel"), font('500 14px Inter'), document.fonts.load('700 38px Figures', '₹1').catch(() => {}), font("700 16px 'Space Grotesk'"), logo && logo.decode ? logo.decode().catch(() => {}) : null,
        v.readyState >= 2 ? null : new Promise((ok) => { v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', ok, { once: true }); })]); await wait(40); };
    await Promise.race([first(), wait(1800)]); $('root').classList.add('on');
  }
  async function start() {
    $('setup').style.display = 'none'; window.BARS(false);
    await VAULT.boot();
    const [main, pie] = await Promise.all([fetch('Main.dc.html').then((r) => r.text()), fetch('Pie.dc.html').then((r) => r.text())]);
    DC.define('Pie', pie); const Main = DC.define('Main', main);
    ReactDOM.createRoot($('root')).render(React.createElement(Main));
    reveal();
    SHEET.load();
  }
  $('save').onclick = async () => {
    const url = $('u').value.trim(), token = $('t').value.trim(); $('err').textContent = 'Checking…';
    try { const j = await (await fetch(url + '?token=' + encodeURIComponent(token))).json(); if (!j.ok) throw new Error(j.error);
      SHEET.cfg = { url, token }; localStorage.setItem('nw_cfg', JSON.stringify(SHEET.cfg)); setRows(j.rows); location.reload();
    } catch (e) { $('err').textContent = 'Could not connect: check the link and token.'; }
  };
  $('skip').onclick = () => { localStorage.setItem('nw_skip', '1'); start(); };
  if (SHEET.cfg || localStorage.getItem('nw_skip')) start(); else { $('setup').style.display = 'block'; window.BARS(true); }
  // Battery: 25 seconds without a touch and the moving background, glows and pies stand still; the next touch starts them again.
  // With the battery at 20% or less and not charging this happens after 6 seconds
  const REST = window.REST = { on: false, last: Date.now(), low: false, wake: () => { REST.last = Date.now(); if (REST.on) put(false); } };
  const put = (on) => { REST.on = on; document.documentElement.classList.toggle('nxrest', on); const a = window.__app; if (a && a.nxShell) a.nxShell(a.state); if (!on && Date.now() - REST.load > 30000) { REST.load = Date.now(); SHEET.load(); } };
  REST.load = Date.now();
  ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'focus'].forEach((k) => addEventListener(k, REST.wake, { capture: true, passive: true }));
  document.addEventListener('scroll', REST.wake, { capture: true, passive: true }); document.addEventListener('visibilitychange', REST.wake);
  setInterval(() => { if (!REST.on && document.visibilityState === 'visible' && Date.now() - REST.last > (REST.low ? 6000 : 25000)) put(true); }, 3000);
  try { if (navigator.getBattery) navigator.getBattery().then((b) => { const f = () => { REST.low = b.level <= .2 && !b.charging; }; f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); }).catch(() => {}); } catch (e) {}

  // Sliders: a touch or a scroll never moves them. Only dragging the round handle sideways does
  let sl = null; const slEnd = () => { if (sl) sl.l.classList.remove('mv'); sl = null; };
  addEventListener('pointerdown', (e) => { slEnd(); const l = e.isPrimary && !e.button && e.target.closest && e.target.closest('.sl'), i = l && l.querySelector('input[type=range]'); if (!i) return;
    const b = i.getBoundingClientRect(), lo = +i.min, hi = +i.max, w = b.width - 24, x = b.left + 12 + w * (i.value - lo) / (hi - lo || 1);
    if (Math.abs(e.clientX - x) < 28 && Math.abs(e.clientY - b.top - b.height / 2) < 28) sl = { l, i, id: e.pointerId, x: e.clientX, y: e.clientY, v: +i.value, lo, hi, w, on: false }; }, true);
  addEventListener('pointermove', (e) => { if (!sl || e.pointerId !== sl.id) return; const dx = e.clientX - sl.x, dy = Math.abs(e.clientY - sl.y);
    if (!sl.on) { if (dy > 8 && dy >= Math.abs(dx)) return slEnd(); if (Math.abs(dx) < 10) return; sl.on = true; sl.x = e.clientX; sl.l.classList.add('mv'); return; }
    if (!sl.i.isConnected) return slEnd(); const st = +sl.i.step || 1, v = Math.min(sl.hi, Math.max(sl.lo, sl.lo + Math.round((sl.v + dx / sl.w * (sl.hi - sl.lo) - sl.lo) / st) * st)); if (Math.abs(v - sl.i.value) < st / 2) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(sl.i, String(+v.toFixed(6))); sl.i.dispatchEvent(new Event('input', { bubbles: true })); }, true);
  addEventListener('pointerup', slEnd, true); addEventListener('pointercancel', slEnd, true);
  if (!window.NexusNative && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
