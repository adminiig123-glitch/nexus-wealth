/* Tiny runtime that renders Design Component (.dc.html) templates with React. */
(function () {
  // Number and date texts are the same as always; the formatter behind them is kept instead of being built for every value
  const NFMT = {}, DFMT = {}, dl = Date.prototype.toLocaleDateString;
  Number.prototype.toLocaleString = function (l, o) { const k = l + (o ? JSON.stringify(o) : ''); return (NFMT[k] || (NFMT[k] = new Intl.NumberFormat(l, o))).format(this.valueOf()); };
  Date.prototype.toLocaleDateString = function (l, o) { if (!o || !(o.day || o.month || o.year || o.weekday) || isNaN(this)) return dl.call(this, l, o); const k = l + JSON.stringify(o); return (DFMT[k] || (DFMT[k] = new Intl.DateTimeFormat(l, o))).format(this); };
  const h = React.createElement;
  const REG = {};
  const EVT = { onclick: 'onClick', onchange: 'onChange', oninput: 'onInput', onsubmit: 'onSubmit', onkeydown: 'onKeyDown', onblur: 'onBlur', onfocus: 'onFocus', onpointerdown: 'onPointerDown' };
  const ATTR = { class: 'className', for: 'htmlFor', autoplay: 'autoPlay', playsinline: 'playsInline', inputmode: 'inputMode', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', colspan: 'colSpan', rowspan: 'rowSpan', crossorigin: 'crossOrigin' };
  const BOOL = { autoPlay: 1, playsInline: 1, muted: 1, loop: 1, disabled: 1, checked: 1, readOnly: 1, selected: 1 };
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true; if (path === 'false') return false; if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$/.test(path)) return path.slice(1, -1);
    const parts = path.split('.');
    let v;
    for (let i = scope.length - 1; i >= 0; i--) if (scope[i] && parts[0] in scope[i]) { v = scope[i][parts[0]]; break; }
    for (let k = 1; k < parts.length && v != null; k++) v = v[parts[k]];
    return v;
  }
  const WHOLE = /^\s*\{\{([^}]+)\}\}\s*$/;
  function styleObj(str) {
    const o = {};
    String(str).split(';').forEach((d) => {
      const i = d.indexOf(':'); if (i < 0) return;
      let k = d.slice(0, i).trim(); const v = d.slice(i + 1).trim(); if (!k) return;
      if (k.indexOf('--') !== 0) k = k.indexOf('-webkit-') === 0 ? 'Webkit' + camel(k.slice(8)).replace(/^./, (c) => c.toUpperCase()) : camel(k);
      o[k] = v;
    });
    return o;
  }

  const NUM = { decimal: 1, numeric: 1 };
  // <input data-ask>: what is typed stays a draft; leaving the field (or Enter) asks, and only Confirm hands it on
  class AskInput extends React.Component {
    constructor(p) { super(p); this.state = { d: null }; }
    componentWillUnmount() { this.gone = true; this.commit(); }
    clear() { this.asking = false; if (!this.gone) this.setState({ d: null }); }
    commit(now) {
      const d = now != null ? now : this.state.d; if (d == null || this.asking) return;
      const p = this.props.p, num = NUM[p.inputMode], old = String(p.value == null ? '' : p.value), c = num ? String(d).replace(/[,\s₹]/g, '') || '0' : String(d).trim();
      if (c === (num ? old.replace(/,/g, '') : old)) { this.clear(); return; }
      const show = (v) => num && v !== '' && isFinite(+v) ? (+v).toLocaleString('en-IN', { maximumFractionDigits: 8 }) : v || 'Empty', bad = num && !isFinite(+c);
      this.asking = true;
      window.ASK({ title: bad ? 'That is not a number' : 'Update this value?', bad, rows: [[p['aria-label'] || 'Value', bad ? d : show(c), bad ? null : show(num ? old.replace(/,/g, '') : old)]],
        no: () => this.clear(), yes: () => { this.props.p.onChange({ target: { value: c } }); this.clear(); } });
    }
    render() {
      const { tag, p, lock, children } = this.props, q = Object.assign({}, p), sel = tag === 'select';
      if (this.state.d != null) { q.value = this.state.d; q.className = ((p.className || '') + ' nxdraft').trim(); }
      q.onChange = (e) => { const v = e.target.value; this.setState({ d: v }); if (sel) this.commit(v); };
      if (!sel) { q.onBlur = () => this.commit(); q.onKeyDown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }; }
      if (lock) { q.readOnly = true; q.onClick = () => p.onChange({ target: { value: p.value } }); }
      return h(tag, q, ...(children || []));
    }
  }

  // Privacy mode (window.NXPRIV): amounts never reach the page. A stand-in of fixed length is drawn blurred, so neither digits nor size can be read.
  const CUR = '(?:₹|\\$|€|£|\\b(?:AED|QAR|SAR|SGD|MYR|HKD|JPY|CAD|AUD|CHF|SEK|DKK|USD|EUR|GBP|INR|OMR|KWD|BHD)\\b)';
  const SECRET = new RegExp('[-−+]?\\s?' + CUR + '\\s?[-−]?\\d[\\d,.]*(?:\\s?(?:L|Cr|K|M|B|T)\\b)?|[-−+]?\\d[\\d,.]*\\s?(?=(?:' + CUR + '|kg|g|grams?|sovereigns?|units?|shares?|cents?|ac|acres?|sq ?ft)(?![a-z])|\\s×)|(?:•{2,}|x{2,}|\\*{2,})\\s?\\d{2,6}', 'gi');
  const PRIVATE = { 'g.t': 1, 'd.qtyTxt': 1, 'earned': 1, 'lv.outstanding': 1 };
  const NAMES = { 'g.name': 'Gold item' }; // names hidden with the amounts
  const strip = (v) => String(v).replace(SECRET, ' hidden ').replace(/\s+/g, ' ').trim();
  const veil = (k, t) => h('span', { key: k, className: 'nxp', role: 'img', 'aria-label': 'hidden' }, t || '₹8,88,888');
  function hideIn(text, key, inSvg) {
    SECRET.lastIndex = 0; if (!SECRET.test(text)) return text;
    if (inSvg) return text.replace(SECRET, '•••');
    const out = []; let at = 0;
    text.replace(SECRET, (m, i) => { if (i > at) out.push(text.slice(at, i)); if (/^\s/.test(m)) out.push(' '); out.push(veil(out.length)); if (/\s$/.test(m)) out.push(' '); at = i + m.length; return m; });
    if (at < text.length) out.push(text.slice(at));
    return h(React.Fragment, { key }, ...out);
  }

  // Templates are read once and turned into functions, so a page change only fills in values. A part without any
  // value in it is made once and handed to React again, which then skips it.
  const LAZY = [], STY = new Map();
  const styleOf = (s) => { let o = STY.get(s); if (!o) { if (STY.size > 4000) STY.clear(); STY.set(s, o = styleObj(s)); } return o; };
  function getter(path) {
    path = path.trim();
    if (/^(true|false|null)$|^-?\d+(\.\d+)?$|^'.*'$/.test(path)) { const v = lookup(path, []); return () => v; }
    const parts = path.split('.'), a = parts[0], n = parts.length;
    return (scope) => { let v; for (let i = scope.length - 1; i >= 0; i--) if (scope[i] && a in scope[i]) { v = scope[i][a]; break; }
      for (let k = 1; k < n && v != null; k++) v = v[parts[k]]; return v; };
  }
  const bare = (s) => getter(s.replace(/[{}]/g, ''));
  // "text {{a}} text": the fixed pieces and the getters in turn
  function mixed(raw) { const out = []; let at = 0; raw.replace(/\{\{([^}]+)\}\}/g, (m, p, i) => { if (i > at) out.push(raw.slice(at, i)); out.push({ p: p.trim(), g: getter(p) }); at = i + m.length; return m; }); if (at < raw.length) out.push(raw.slice(at)); return out; }
  function attrFn(raw) {
    const m = raw.match(WHOLE); if (m) return getter(m[1]);
    const L = mixed(raw); if (!L.some((x) => x.g)) return null;
    return (scope) => { let s = ''; for (const x of L) { if (x.g) { const v = x.g(scope); if (v != null) s += v; } else s += x; } return s; };
  }
  const fix = (v) => { const f = () => v; f.fixed = true; return f; };
  function make(node, key, inSvg) {
    if (node.nodeType === 3) {
      const t = node.nodeValue;
      if (!t.trim()) return t.indexOf('\n') >= 0 ? null : fix(t);
      if (t.indexOf('{{') < 0) return fix(t);
      const nm = NAMES[t.replace(/[{}\s]/g, '')], L = mixed(t);
      return (scope) => {
        const pv = window.NXPRIV; if (pv && nm) return veil(key, nm);
        let s = ''; for (const x of L) { if (x.g) { const v = x.g(scope); if (v != null) s += pv && PRIVATE[x.p] && /\d/.test(v) ? '₹1' : String(v); } else s += x; }
        return pv ? hideIn(s, key, inSvg) : s; };
    }
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    if (tag === 'sc-if') { const g = bare(node.getAttribute('value')), K = later(node, inSvg); return (scope) => g(scope) ? h(React.Fragment, { key }, K()(scope)) : null; }
    if (tag === 'sc-for') {
      const g = bare(node.getAttribute('list')), as = node.getAttribute('as') || 'item', K = later(node, inSvg);
      return (scope) => h(React.Fragment, { key }, (g(scope) || []).map((it, i) => h(React.Fragment, { key: it && it.key || i }, K()(scope.concat([{ [as]: it, $index: i }])))));
    }
    if (tag === 'dc-import') {
      const A = []; for (const a of node.attributes) { if (a.name === 'name' || a.name.indexOf('hint-') === 0) continue; A.push([camel(a.name), attrFn(a.value), a.value]); }
      const nm = node.getAttribute('name');
      return (scope) => { const props = { key }; for (const a of A) props[a[0]] = a[1] ? a[1](scope) : a[2];
        const C = REG[nm]; if (C && props.later) { delete props.later; delete props.key; return h(Later, { key, make: () => h(C, props) }); }
        return C ? h(C, props) : null; };
    }
    const svg = inSvg || tag === 'svg', name = svg ? node.tagName.replace(/^svg:/, '') : tag, A = [];
    let still = true; // nothing in here can change
    for (const a of node.attributes) {
      let n = a.name; const raw = a.value; if (n.indexOf('hint-') === 0 || n === 'xmlns') continue;
      const g = attrFn(raw), x = { g, v: raw, n };
      if (g) still = false;
      if (EVT[n]) x.n = EVT[n];
      else if (n === 'style') { x.style = 1; if (!g) x.v = styleObj(raw); }
      else if (n !== 'ref') {
        if (ATTR[n]) n = ATTR[n]; else if (svg && n.indexOf('-') > 0 && n.indexOf('aria-') !== 0 && n.indexOf('data-') !== 0) n = camel(n);
        x.n = n; x.pv = n === 'aria-label' || n === 'title'; x.bool = BOOL[n]; if (x.pv || (n === 'className' && /\bnx(fig|val)\b/.test(raw))) still = false;
      }
      A.push(x);
    }
    const field = name === 'input' || name === 'textarea' || name === 'select', empty = name === 'input' || name === 'img' || name === 'br' || name === 'hr' || name === 'meta' || name === 'link';
    if (field) still = false;
    const K = empty ? null : later(node, svg);
    const props = (scope) => { const props = { key }, pv = window.NXPRIV;
      for (const x of A) { let v = x.g ? x.g(scope) : x.v;
        if (x.style) { props.style = x.g ? styleOf(String(v)) : v; continue; }
        if (x.pv && pv && typeof v === 'string') v = strip(v);
        if (x.bool) v = v === '' || v === true || v === 'true' || (v && v !== 'false');
        props[x.n] = v; }
      if (pv && /\bnx(fig|val)\b/.test(props.className || '')) props.className += ' nxpb';
      return props; };
    if (field) return (scope) => {
      const p = props(scope);
      if ('value' in p && !p.onChange) { p.defaultValue = p.value; delete p.value; }
      if ('checked' in p && !p.onChange) { p.defaultChecked = p.checked; delete p.checked; }
      if ('value' in p && p.value == null) p.value = '';
      if (p['data-opts']) { const L = p['data-opts']; delete p['data-opts']; return h(name, p, L.map((o) => h('option', { key: o[0], value: o[0] }, o[1]))); }
      if ('data-ask' in p) { const lock = p['data-lock']; delete p['data-ask']; delete p['data-lock']; delete p.key; return h(AskInput, { key, tag: name, p, lock, children: name === 'select' ? K()(scope) : null }); }
      // "50,000" would otherwise be read as 50
      if (NUM[p.inputMode] && p.onChange) { const fn = p.onChange; p.onChange = (e) => fn({ target: { value: e.target.value.replace(/,/g, '') } }); }
      return empty ? h(name, p) : h(name, p, ...K()(scope)); };
    let kept = null;
    const f = (scope) => { if (kept) return kept; const e = empty ? h(name, props(scope)) : h(name, props(scope), ...K()(scope)); if (still && (empty || K().fixed)) { kept = e; f.fixed = true; } return e; };
    return f;
  }
  // The children of a node, read the first time they are needed or when the phone has a quiet moment
  function later(node, inSvg) { let f = null; const get = () => { if (!f) { f = kids(node, inSvg); node = null; } return f; }; LAZY.push(get); return get; }
  function kids(node, inSvg) {
    const F = []; let i = 0;
    node.childNodes.forEach((c) => { const f = make(c, i++, inSvg); if (f) F.push(f); });
    const n = F.length, all = (scope) => { const out = []; for (let k = 0; k < n; k++) { const r = F[k](scope); if (r !== null && r !== undefined) out.push(r); } return out; };
    Object.defineProperty(all, 'fixed', { get: () => F.every((f) => f.fixed) });
    return all;
  }
  const quiet = window.requestIdleCallback || ((fn) => setTimeout(() => fn({ timeRemaining: () => 4 }), 60));
  const ahead = (t) => { while (LAZY.length && t.timeRemaining() > 2) LAZY.shift()(); if (LAZY.length) quiet(ahead); };

  // Draws a heavy part just after the page's first frame. Its height from last time is kept free, so nothing moves
  let tall = 0;
  class Later extends React.Component {
    constructor(p) { super(p); this.state = { on: false }; this.at = (e) => { if (e) this.box = e.parentNode; }; }
    componentDidMount() { this.r = requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { if (!this.gone) this.setState({ on: true }); }; c.port2.postMessage(0); }); }
    componentWillUnmount() { this.gone = true; cancelAnimationFrame(this.r); if (this.state.on && this.box) tall = this.box.offsetHeight; }
    render() { return this.state.on ? this.props.make() : h('div', { ref: this.at, style: { height: tall || 290 } }); }
  }
  const injected = {};
  function define(name, src) {
    const inner = src.slice(src.indexOf('<x-dc>') + 6, src.lastIndexOf('</x-dc>'));
    const hm = inner.match(/<helmet>([\s\S]*?)<\/helmet>/);
    const tplSrc = inner.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
    if (hm && !injected[name]) { injected[name] = 1; const d = document.createElement('div'); d.innerHTML = hm[1]; [...d.children].forEach((el) => { if (el.tagName === 'LINK' && document.querySelector('link[href="' + el.getAttribute('href') + '"]')) return; document.head.appendChild(el); }); }
    const doc = new DOMParser().parseFromString('<!doctype html><html><body>' + tplSrc + '</body></html>', 'text/html');
    const root = doc.body;
    const js = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];
    const page = kids(root, false); setTimeout(() => quiet(ahead), 3000);
    class DCLogic extends React.Component { render() { return h(React.Fragment, null, page([this.renderVals()])); } }
    const C = new Function('DCLogic', 'React', js + '\n;return Component;')(DCLogic, React);
    REG[name] = C;
    return C;
  }
  window.DC = { define, REG };
})();
