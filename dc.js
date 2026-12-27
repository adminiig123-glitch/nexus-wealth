/* Tiny runtime that renders Design Component (.dc.html) templates with React. */
(function () {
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
  function attrVal(raw, scope) {
    const m = raw.match(WHOLE);
    if (m) return lookup(m[1], scope);
    return raw.replace(/\{\{([^}]+)\}\}/g, (_, p) => { const v = lookup(p, scope); return v == null ? '' : String(v); });
  }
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

  function conv(node, scope, key, inSvg) {
    if (node.nodeType === 3) {
      const t = node.nodeValue;
      if (!t.trim()) return t.indexOf('\n') >= 0 ? null : t;
      if (t.indexOf('{{') < 0) return t;
      const nm = window.NXPRIV && NAMES[t.replace(/[{}\s]/g, '')]; if (nm) return veil(key, nm);
      const s = t.replace(/\{\{([^}]+)\}\}/g, (_, p) => { const v = lookup(p, scope); return v == null ? '' : window.NXPRIV && PRIVATE[p.trim()] && /\d/.test(v) ? '₹1' : String(v); });
      return window.NXPRIV ? hideIn(s, key, inSvg) : s;
    }
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    if (tag === 'sc-if') {
      return lookup(node.getAttribute('value').replace(/[{}]/g, ''), scope) ? h(React.Fragment, { key }, kids(node, scope, inSvg)) : null;
    }
    if (tag === 'sc-for') {
      const list = lookup(node.getAttribute('list').replace(/[{}]/g, ''), scope) || [];
      const as = node.getAttribute('as') || 'item';
      return h(React.Fragment, { key }, list.map((it, i) => h(React.Fragment, { key: it && it.key || i }, kids(node, scope.concat([{ [as]: it, $index: i }]), inSvg))));
    }
    if (tag === 'dc-import') {
      const props = { key };
      for (const a of node.attributes) { if (a.name === 'name' || a.name.indexOf('hint-') === 0) continue; props[camel(a.name)] = attrVal(a.value, scope); }
      const C = REG[node.getAttribute('name')];
      if (C && props.later) { delete props.later; delete props.key; return h(Later, { key, make: () => h(C, props) }); }
      return C ? h(C, props) : null;
    }
    const svg = inSvg || tag === 'svg';
    const name = svg ? node.tagName.replace(/^svg:/, '') : tag;
    const props = { key };
    for (const a of node.attributes) {
      let n = a.name; const raw = a.value;
      if (n.indexOf('hint-') === 0 || n === 'xmlns') continue;
      let v = attrVal(raw, scope);
      if (EVT[n]) { props[EVT[n]] = v; continue; }
      if (n === 'style') { props.style = styleObj(v); continue; }
      if (n === 'ref') { props.ref = v; continue; }
      if (ATTR[n]) n = ATTR[n];
      else if (svg && n.indexOf('-') > 0 && n.indexOf('aria-') !== 0 && n.indexOf('data-') !== 0) n = camel(n);
      if (window.NXPRIV && typeof v === 'string' && (n === 'aria-label' || n === 'title')) v = strip(v);
      if (BOOL[n]) v = v === '' || v === true || v === 'true' || (v && v !== 'false');
      props[n] = v;
    }
    if (window.NXPRIV && /\bnx(fig|val)\b/.test(props.className || '')) props.className += ' nxpb';
    if (name === 'input' || name === 'textarea' || name === 'select') {
      if ('value' in props && !props.onChange) { props.defaultValue = props.value; delete props.value; }
      if ('checked' in props && !props.onChange) { props.defaultChecked = props.checked; delete props.checked; }
      if ('value' in props && props.value == null) props.value = '';
      if (props['data-opts']) { const L = props['data-opts']; delete props['data-opts']; delete props.key; return h(name, Object.assign({ key }, props), L.map((o) => h('option', { key: o[0], value: o[0] }, o[1]))); }
      if ('data-ask' in props) { const lock = props['data-lock']; delete props['data-ask']; delete props['data-lock']; delete props.key; return h(AskInput, { key, tag: name, p: props, lock, children: name === 'select' ? kids(node, scope, svg) : null }); }
      // "50,000" would otherwise be read as 50
      if (NUM[props.inputMode] && props.onChange) { const fn = props.onChange; props.onChange = (e) => fn({ target: { value: e.target.value.replace(/,/g, '') } }); }
    }
    if (name === 'input' || name === 'img' || name === 'br' || name === 'hr' || name === 'meta' || name === 'link') return h(name, props);
    return h(name, props, ...kids(node, scope, svg));
  }
  // Draws a heavy part just after the page's first frame. Its height from last time is kept free, so nothing moves
  let tall = 0;
  class Later extends React.Component {
    constructor(p) { super(p); this.state = { on: false }; this.at = (e) => { if (e) this.box = e.parentNode; }; }
    componentDidMount() { this.r = requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { if (!this.gone) this.setState({ on: true }); }; c.port2.postMessage(0); }); }
    componentWillUnmount() { this.gone = true; cancelAnimationFrame(this.r); if (this.state.on && this.box) tall = this.box.offsetHeight; }
    render() { return this.state.on ? this.props.make() : h('div', { ref: this.at, style: { height: tall || 290 } }); }
  }
  function kids(node, scope, inSvg) {
    const out = []; let i = 0;
    node.childNodes.forEach((c) => { const r = conv(c, scope, i++, inSvg); if (r !== null && r !== undefined) out.push(r); });
    return out;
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
    class DCLogic extends React.Component { render() { return h(React.Fragment, null, kids(root, [this.renderVals()], false)); } }
    const C = new Function('DCLogic', 'React', js + '\n;return Component;')(DCLogic, React);
    REG[name] = C;
    return C;
  }
  window.DC = { define, REG };
})();
