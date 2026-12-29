/* Season and festival layer: sits between the background video and the page, and leaves the video itself alone.
   Everything moves with transform/opacity only, so the phone's graphics chip does the work. */
(function () {
  const DAY = 864e5, at = (y, m, d) => new Date(y, m - 1, d), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const near = (d, c, a, b) => { const n = Math.round((day(d) - day(c)) / DAY); return n >= a && n <= b; };
  // Mean new moon (half = 0) or full moon (half = .5) on or after a date; right to within a day
  const moon = (from, half) => { const S = 29.530588853 * DAY, E = Date.UTC(2000, 0, 6, 18, 14) + half * S; return new Date(E + Math.ceil((from - E) / S) * S); };
  const easter = (y) => { const a = y % 19, b = y / 100 | 0, c = y % 100, d = b >> 2, e = b % 4, g = (8 * b + 13) / 25 | 0, h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114; return at(y, n / 31 | 0, n % 31 + 1); };
  const hijri = (d) => { try { const p = {}; new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric' }).formatToParts(d).forEach((x) => { p[x.type] = +x.value; }); return p; } catch (e) { return {}; } };
  const eid = (d) => [0, 1].some((k) => { const h = hijri(new Date(+d + k * DAY)); return (h.month === 10 && h.day <= 3) || (h.month === 12 && h.day >= 10 && h.day <= 12); });
  const ONAM = { 2027: [9, 12], 2028: [9, 1] }; // Thiruvonam
  function pick(d) {
    const y = d.getFullYear(), m = d.getMonth() + 1, n = d.getDate(), md = m * 100 + n, on = ONAM[y];
    if (md === 1231 || md <= 102) return 'newyear';
    if (md >= 1215 && md <= 1230) return 'christmas';
    if (md === 126 || md === 815) return 'india';
    if (near(d, moon(at(y, 10, 16), 0), -2, 1)) return 'diwali';
    if (near(d, moon(at(y, 2, 27), 0.5), -1, 1)) return 'holi';
    if (eid(d)) return 'eid';
    if (on && near(d, at(y, on[0], on[1]), -9, 1)) return 'onam';
    if (md === 414 || md === 415) return 'vishu';
    if (near(d, easter(y), -2, 0)) return 'easter';
    return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'summer' : m <= 9 ? 'monsoon' : 'autumn';
  }

  const svg = (w, h, b) => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' + b + '</svg>') + '") center/contain no-repeat';
  const dot = (c) => 'radial-gradient(circle,' + c + ' 0,' + c + ' 22%,transparent 70%)';
  const flake = svg(24, 24, '<g stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none">' + [0, 60, 120].map((a) => '<path transform="rotate(' + a + ' 12 12)" d="M12 2v20M9 4.500l3 2.500 3-2.500M9 19.500l3-2.500 3 2.500"/>').join('') + '</g>');
  const petal = (c, e) => svg(20, 26, '<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="' + c + '"/><stop offset="1" stop-color="' + e + '"/></linearGradient></defs><path d="M10 1c8 7 9 16 0 24C1 17 2 8 10 1z" fill="url(#g)"/>');
  const leaf = (c, e) => svg(24, 24, '<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="' + c + '"/><stop offset="1" stop-color="' + e + '"/></linearGradient></defs><path d="M3 21C2 10 9 3 21 3c0 12-7 19-18 18z" fill="url(#g)"/><path d="M4 20L16 8" stroke="#0005" stroke-width="1.200"/>');
  const burst = (c, e) => svg(100, 100, Array.from({ length: 16 }, (_, i) => '<g transform="rotate(' + i * 22.5 + ' 50 50)"><path d="M50 ' + (i % 2 ? 24 : 32) + 'V' + (i % 2 ? 8 : 20) + '" stroke="' + (i % 2 ? c : e) + '" stroke-width="1.300" stroke-linecap="round"/><circle cx="50" cy="' + (i % 2 ? 5 : 17) + '" r="1.700" fill="#fff8dc"/></g>').join(''));
  const strip = (c) => 'linear-gradient(' + c + ',' + c + ')', moonSvg = svg(100, 100, '<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#FFF3B0"/><stop offset="1" stop-color="#C9971C"/></linearGradient></defs><path d="M66 8a44 44 0 1 0 22 66A38 38 0 0 1 66 8z" fill="url(#g)"/>');
  // k = kind of movement, n = how many, s = size range in px, t = seconds range, o = opacity range, r = height/width, bg = looks
  const T = {
    christmas: { glow: 'radial-gradient(120% 50% at 50% 0,rgba(214,232,255,.16),transparent 70%),radial-gradient(120% 30% at 50% 100%,rgba(232,242,255,.2),transparent 70%)', p: [{ k: 'fall', n: 20, s: [4, 9], t: [9, 17], o: [.55, .95], bg: [dot('#fff')] }, { k: 'fall', n: 7, s: [13, 22], t: [13, 20], o: [.5, .85], bg: [flake] }, { k: 'glim', n: 7, s: [34, 64], t: [3, 6], o: [.22, .4], bg: [dot('#F2CF5B'), dot('#E5484D'), dot('#34D27B')] }] },
    winter: { glow: 'radial-gradient(120% 45% at 50% 0,rgba(200,224,255,.1),transparent 70%)', p: [{ k: 'fall', n: 12, s: [3, 6], t: [14, 24], o: [.35, .7], bg: [dot('#EAF3FF')] }, { k: 'glim', n: 10, s: [4, 8], t: [2.5, 5], o: [.5, .9], bg: [dot('#fff')] }] },
    newyear: { glow: 'radial-gradient(120% 45% at 50% 0,rgba(242,207,91,.14),transparent 70%)', p: [{ k: 'burst', n: 6, s: [130, 240], t: [3.6, 6], o: [.75, 1], bg: [burst('#F2CF5B', '#FFF3B0'), burst('#4ADE80', '#BBF7D0'), burst('#93C5FD', '#fff')] }, { k: 'fall', n: 14, s: [5, 8], r: 1.9, t: [7, 13], o: [.6, .95], spin: 1, bg: [strip('#F2CF5B'), strip('#FFF3B0'), strip('#34D27B')] }] },
    diwali: { glow: 'radial-gradient(120% 40% at 50% 100%,rgba(255,150,40,.26),transparent 70%)', p: [{ k: 'rise', n: 18, s: [4, 8], t: [6, 12], o: [.6, 1], bg: [dot('#FFD36B'), dot('#FF9A3D')] }, { k: 'burst', n: 5, s: [130, 230], t: [3.8, 6.5], o: [.7, 1], bg: [burst('#F2CF5B', '#FFF3B0'), burst('#FF8A5B', '#FFD9A0'), burst('#C084FC', '#F5D0FE')] }] },
    holi: { glow: 'none', p: [{ k: 'puff', n: 9, s: [170, 300], t: [6, 11], o: [.3, .5], bg: ['#EC4899', '#FACC15', '#22C55E', '#38BDF8', '#A855F7', '#F97316'].map((c) => 'radial-gradient(circle,' + c + ' 0,transparent 68%)') }, { k: 'rise', n: 12, s: [4, 8], t: [7, 12], o: [.6, .9], bg: ['#F472B6', '#FDE047', '#4ADE80', '#7DD3FC'].map(dot) }] },
    eid: { glow: 'radial-gradient(90% 45% at 82% 6%,rgba(242,207,91,.18),transparent 70%)', moon: 1, p: [{ k: 'glim', n: 20, s: [4, 10], t: [2.4, 5], o: [.6, 1], bg: [dot('#FFF3B0'), dot('#fff')] }, { k: 'rise', n: 8, s: [3, 6], t: [10, 16], o: [.4, .7], bg: [dot('#F2CF5B')] }] },
    onam: { glow: 'radial-gradient(120% 35% at 50% 100%,rgba(255,170,30,.18),transparent 70%)', p: [{ k: 'fall', n: 20, s: [10, 18], r: 1.3, t: [10, 18], o: [.7, .95], spin: 1, bg: [petal('#FFD84D', '#F59E0B'), petal('#FF9F45', '#EA580C'), petal('#FFFFFF', '#E5E7EB'), petal('#F472B6', '#BE185D')] }] },
    vishu: { glow: 'radial-gradient(120% 40% at 50% 0,rgba(255,214,60,.18),transparent 70%)', p: [{ k: 'fall', n: 22, s: [9, 16], r: 1.2, t: [10, 18], o: [.7, .95], spin: 1, bg: [petal('#FFF08A', '#FACC15'), petal('#FFE14D', '#EAB308')] }] },
    easter: { glow: 'radial-gradient(120% 45% at 50% 0,rgba(255,250,225,.18),transparent 70%)', p: [{ k: 'fall', n: 16, s: [9, 15], r: 1.3, t: [12, 20], o: [.6, .9], spin: 1, bg: [petal('#fff', '#F3E8FF'), petal('#fff', '#FFE4E6')] }] },
    india: { glow: 'linear-gradient(rgba(255,153,51,.16),transparent 34%,transparent 66%,rgba(19,136,8,.2))', p: [{ k: 'fall', n: 24, s: [5, 8], r: 1.9, t: [8, 14], o: [.7, .95], spin: 1, bg: [strip('#FF9933'), strip('#FFFFFF'), strip('#22A33A')] }] },
    summer: { glow: 'radial-gradient(110% 45% at 85% 0,rgba(255,205,90,.16),transparent 70%)', p: [{ k: 'rise', n: 16, s: [4, 9], t: [12, 22], o: [.35, .75], bg: [dot('#FFE58A'), dot('#F2CF5B')] }] },
    monsoon: { glow: 'linear-gradient(rgba(120,170,200,.1),transparent 60%)', p: [{ k: 'rain', n: 26, s: [1.2, 1.8], r: 46, t: [.9, 1.7], o: [.25, .55], bg: ['linear-gradient(transparent,#CFE8F5)'] }] },
    autumn: { glow: 'radial-gradient(120% 40% at 50% 0,rgba(220,130,40,.12),transparent 70%)', p: [{ k: 'fall', n: 14, s: [13, 22], t: [12, 20], o: [.55, .85], spin: 1, bg: [leaf('#F2B84B', '#A8540F'), leaf('#E0762B', '#7C2D12'), leaf('#D9C04A', '#7A5C0E')] }] }
  };
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
  let host = null, shown = null, forced = null;
  function draw() {
    const name = forced || pick(new Date()); if (!host || (shown === name && host.firstChild)) return; shown = name; seed = 7;
    const th = T[name], g = document.createElement('div'); g.className = 'g'; g.style.background = th.glow; const all = [g];
    if (th.moon) { const c = document.createElement('div'); c.className = 'moon'; c.style.background = moonSvg; all.push(c); }
    th.p.forEach((q) => { for (let i = 0; i < q.n; i++) {
      const e = document.createElement('i'), b = document.createElement('b'), s = rnd(q.s[0], q.s[1]), t = rnd(q.t[0], q.t[1]), y = q.k === 'glim' || q.k === 'puff' ? rnd(4, 92) : q.k === 'burst' ? rnd(6, 46) : 0;
      e.className = q.k; e.style.cssText = 'left:' + ((i + rnd(.1, .9)) / q.n * 100).toFixed(1) + '%;top:' + y.toFixed(1) + '%;width:' + s.toFixed(1) + 'px;height:' + (s * (q.r || 1)).toFixed(1) + 'px;--o:' + rnd(q.o[0], q.o[1]).toFixed(2) + ';--x:' + rnd(-14, 14).toFixed(1) + 'vw;animation-duration:' + t.toFixed(2) + 's;animation-delay:-' + rnd(0, t).toFixed(2) + 's';
      if (q.k === 'puff' || q.k === 'burst') e.style.margin = (-s / 2).toFixed(0) + 'px';
      b.style.cssText = 'background:' + q.bg[i % q.bg.length] + ';animation-duration:' + rnd(2.6, 5.2).toFixed(2) + 's;animation-delay:-' + rnd(0, 5).toFixed(2) + 's'; if (q.spin) b.className = 'spin';
      // Falling and swaying on one element: half as many layers for the graphics chip. ...T movements hold several rounds, so the page is woken up less often
      const B = b.style, A = e.style, x = (v, n) => (parseFloat(v) * n).toFixed(2) + 's';
      if (q.k === 'fall' && window.CSS && CSS.supports('translate', '0 1px')) { A.animationName = 'sFallT,' + (q.spin ? 'sSpinT' : 'sSwayT'); A.animationDuration = x(A.animationDuration, 5) + ',' + x(B.animationDuration, 10); A.animationDelay += ',' + B.animationDelay; A.animationTimingFunction = 'linear,ease-in-out'; B.animation = 'none'; B.willChange = 'auto'; }
      else if (q.k === 'glim') { A.animationName = 'sGlimT'; A.animationDuration = x(A.animationDuration, 8); }
      e.append(b); all.push(e);
    } });
    host.replaceChildren(...all);
  }
  window.SEASON = { pick, themes: Object.keys(T), mount: (el) => { host = el; if (el) draw(); }, show: (n) => { forced = n; draw(); }, now: () => shown };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') draw(); }); setInterval(draw, 600000);

  // ---------- Is the Indian share market open right now? (NSE and BSE cash market, 9:15 to 15:30 India time) ----------
  // 2027: NSE circular 173/2026 of 22 Dec 2026. Add each new year when NSE publishes it; until then only the fixed national holidays are known.
  const HOL = { 2026: '1225', 2027: '0126 0310 0322 0326 0414 0415 0419 0517 0616 1029' }, FIXED = '0126 0501 0815 1002 1225';
  window.MARKET = { open: (now) => { const i = new Date((now || Date.now()) + 5.5 * 36e5), w = i.getUTCDay(), m = i.getUTCHours() * 60 + i.getUTCMinutes(), z = (n) => String(n).padStart(2, '0');
    return w > 0 && w < 6 && m >= 555 && m < 930 && !(HOL[i.getUTCFullYear()] || FIXED).split(' ').includes(z(i.getUTCMonth() + 1) + z(i.getUTCDate())); } };
  let was = window.MARKET.open(); setInterval(() => { const o = window.MARKET.open(); if (o !== was) { was = o; if (window.__app) window.__app.forceUpdate(); } }, 5000);
})();
