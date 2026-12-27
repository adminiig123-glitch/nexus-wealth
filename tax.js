/* Tax rules and calculator for the Tax page. Everything that can change by law sits in RULES; the twice-yearly check edits only that part. */
(function () {
  const INF = Infinity;
  const RULES = {
    checked: '2026-12-27',
    India: {
      cur: 'INR', year: 'Tax year 2026-27 (April 2026 to March 2027)', law: 'Income-tax Act 2025',
      neu: [[400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [INF, 30]],
      old: [[250000, 0], [500000, 5], [1000000, 20], [INF, 30]], old60: 300000, old80: 500000,
      std: { neu: 75000, old: 50000 }, rebate: { neu: [1200000, 60000], old: [500000, 12500] }, // residents only
      sur: { neu: [[5e6, 10], [1e7, 15], [2e7, 25]], old: [[5e6, 10], [1e7, 15], [2e7, 25], [5e7, 37]] }, surCap: 15, cess: 4,
      stcg: 20, ltcg: 12.5, ltcgFree: 125000, ltOther: 12.5, crypto: 30, nrDiv: 20, rentCut: 30,
      c80: 150000, nps: 50000, health: [75000, 100000], home: 200000, days: 182, visitDays: 120, high: 1500000,
      treaty: { UAE: [10, 12.5], Qatar: [10, 10], 'Saudi Arabia': [5, 10], Oman: [12.5, 10], Kuwait: [10, 10], Singapore: [15, 15], Malaysia: [5, 10], 'United Kingdom': [10, 15], 'United States': [25, 15] }, // [dividend, interest] for individuals
      tcs: { free: 1000000, other: 20, study: 2 }, lrs: 250000, nro: 1000000,
      dates: [['15 June', '15% of the year’s tax'], ['15 September', '45% in total'], ['15 December', '75% in total'], ['15 March', '100% in total'], ['31 July', 'Return due when there is no business income']],
      src: [['Income Tax Department: tax rates', 'incometaxindia.gov.in'], ['e-Filing portal: non-resident individuals', 'incometax.gov.in'], ['Income Tax Department: treaty rates', 'incometaxindia.gov.in'], ['Reserve Bank of India: remittances', 'rbi.org.in']]
    },
    UAE: { cur: 'AED', zero: 1, year: '2026', note: 'No personal income tax on salary, interest, dividends or gains. A business turnover above AED 1 million a year falls under 9% corporate tax.', src: [['PwC Tax Summaries, reviewed September 2026', 'taxsummaries.pwc.com']] },
    Qatar: { cur: 'QAR', zero: 1, year: '2026', note: 'No tax on salaries. Business income earned in Qatar is taxed separately.', src: [['PwC Tax Summaries', 'taxsummaries.pwc.com']] },
    'Saudi Arabia': { cur: 'SAR', zero: 1, year: '2026', note: 'No tax on salaries. Business income of foreigners is taxed separately.', src: [['PwC Tax Summaries, reviewed July 2026', 'taxsummaries.pwc.com']] },
    Kuwait: { cur: 'KWD', zero: 1, year: '2026', note: 'No personal income tax.', src: [['PwC Tax Summaries', 'taxsummaries.pwc.com']] },
    Bahrain: { cur: 'BHD', zero: 1, year: '2026', note: 'No personal income tax.', src: [['PwC Tax Summaries', 'taxsummaries.pwc.com']] },
    Oman: { cur: 'OMR', zero: 1, year: '2026', note: 'No personal income tax yet. From 1 January 2028, 5% on income above OMR 42,000 a year.', src: [['EY and KPMG on Royal Decree 56/2025', 'ey.com']] },
    Singapore: {
      cur: 'SGD', year: 'Income of 2026', slabs: [[20000, 0], [30000, 2], [40000, 3.5], [80000, 7], [120000, 11.5], [160000, 15], [200000, 18], [240000, 19], [280000, 19.5], [320000, 20], [500000, 22], [1000000, 23], [INF, 24]],
      nrPay: 15, nr: 24, rentCut: 15, note: 'Bank interest, dividends, investment gains and money earned abroad are normally not taxed for individuals.', src: [['Inland Revenue Authority of Singapore', 'iras.gov.sg']]
    },
    Malaysia: {
      cur: 'MYR', year: 'Year of assessment 2026', slabs: [[5000, 0], [20000, 1], [35000, 3], [50000, 6], [70000, 11], [100000, 19], [400000, 25], [600000, 26], [2000000, 28], [INF, 30]],
      relief: 9000, rebate: [35000, 400], nr: 30, divFree: 100000, div: 2, rpgt: [30, 10, 10000], note: 'Bank interest is exempt. Income received from abroad by residents is exempt until 2036 on conditions. Lower rates are proposed for 2027.', src: [['PwC Malaysian Tax Booklet 2026/2027', 'pwc.com/my']]
    },
    'United Kingdom': {
      cur: 'GBP', year: '2026 to 2027 (from 6 April)', pa: 12570, taper: 100000, bands: [[37700, 20], [125140, 40], [INF, 45]], div: [10.75, 35.75, 39.35], divFree: 500, sav: [1000, 500, 0],
      cgt: [18, 24], cgtFree: 3000, note: 'Rates for England, Wales and Northern Ireland; Scotland has its own. Non-residents normally pay nothing on UK interest, dividends and shares. From April 2027 rent and interest are taxed at 24%, 44% and 49%.', src: [['HM Revenue and Customs: rates and allowances', 'gov.uk']]
    },
    'United States': {
      cur: 'USD', year: 'Tax year 2026', slabs: [[12400, 10], [50400, 12], [105700, 22], [201775, 24], [256225, 32], [640600, 35], [INF, 37]], std: 16100, lt: [[49450, 0], [545500, 15], [INF, 20]], nrDiv: 30, treatyDiv: { India: 25 }, estate: 60000,
      note: 'Federal tax for a single person. State tax, social security and the 3.8% investment tax on high incomes are not included.', src: [['Internal Revenue Service', 'irs.gov']]
    }
  };
  const KINDS = ['Salary', 'Business', 'Rent', 'Interest', 'Pension or other', 'Not taxable'];
  const NATIONS = ['Indian', 'OCI or Indian origin', 'UAE', 'Qatari', 'Saudi', 'Omani', 'Kuwaiti', 'Bahraini', 'British', 'American', 'Singaporean', 'Malaysian', 'Other'];
  const STATUS = ['NRI', 'Living in India', 'RNOR'];
  const STATUS_TXT = { NRI: 'Non-resident (NRI)', 'Living in India': 'Living in India', RNOR: 'RNOR, back recently' };
  const CUR = { INR: 'India', USD: 'United States', GBP: 'United Kingdom', AED: 'UAE', QAR: 'Qatar', SAR: 'Saudi Arabia', OMR: 'Oman', KWD: 'Kuwait', BHD: 'Bahrain', SGD: 'Singapore', MYR: 'Malaysia', EUR: 'Eurozone', HKD: 'Hong Kong', JPY: 'Japan', CAD: 'Canada', AUD: 'Australia', CHF: 'Switzerland', SEK: 'Sweden', DKK: 'Denmark' };
  const COUNTRIES = Object.keys(RULES).filter((k) => k !== 'checked');

  const slab = (S, x) => { let t = 0, a = 0; for (const [b, r] of S) { if (x <= a) break; t += (Math.min(x, b) - a) * r / 100; a = b; } return t; };
  // Tax on y that sits on top of x in the same bands
  const onTop = (S, x, y) => slab(S, x + y) - slab(S, x);
  const pos = (v) => Math.max(0, v || 0);
  const blank = () => ({ salary: 0, business: 0, rent: 0, interest: 0, other: 0, free: 0, dividend: 0, gLong: 0, gShort: 0, pLong: 0, pShort: 0, crypto: 0 });

  // India. i: income in INR (blank() keys), o: { res, neu, age, d: deductions, trc, from }
  function india(i, o) {
    const R = RULES.India, k = o.neu ? 'neu' : 'old', d = o.d || {}, S = (o.neu ? R.neu : R.old).map((x) => x.slice());
    if (!o.neu && o.res && o.age >= 60) { const z = o.age >= 80 ? R.old80 : R.old60; S[0][0] = z; if (z >= S[1][0]) S.splice(1, 1); }
    const steps = [], add = (l, v, m) => { if (v) steps.push({ l, v, m }); };
    const std = Math.min(pos(i.salary), R.std[k]), rentNet = pos(i.rent) * (1 - R.rentCut / 100);
    add('Salary', i.salary); add('Standard deduction', -std, 1); add('Business', i.business); add('Pension and other', i.other);
    add('Rent', i.rent); add('30% allowance on rent', -(i.rent - rentNet), 1);
    const letInt = pos(d.homeLet), self = o.neu ? 0 : Math.min(pos(d.homeSelf), R.home);
    let house = rentNet - letInt - self; house = Math.max(house, o.neu ? 0 : -R.home); // a loss counts only in the old regime, up to the cap
    add('Home loan interest', house - rentNet, 1);
    const T = !o.res && o.trc && R.treaty[o.from] || null;
    const best = [false, true].filter((f) => !f || (T && i.interest > 0)).map((flatInt) => {
      const flat = [], sp = []; // flat: treaty income, no surcharge or cess. sp: special-rate income [label, amount, rate, capped]
      let normal = pos(i.salary) - std + pos(i.business) + pos(i.other) + house + pos(i.pShort);
      if (flatInt) flat.push(['Interest at the treaty rate', i.interest, T[1]]); else normal += pos(i.interest);
      if (o.res) normal += pos(i.dividend);
      else if (i.dividend > 0) { if (T && T[0] < R.nrDiv * (1 + R.cess / 100)) flat.push(['Dividends at the treaty rate', i.dividend, T[0]]); else sp.push(['Dividends', i.dividend, R.nrDiv, 0]); }
      normal = pos(normal);
      const ded = o.neu ? 0 : Math.min(normal, Math.min(pos(d.c80), R.c80) + Math.min(pos(d.nps), R.nps) + Math.min(pos(d.health), R.health[o.age >= 60 ? 1 : 0]));
      normal -= ded;
      let gL = pos(i.gLong), gS = pos(i.gShort), pL = pos(i.pLong); const gross = normal + gL + gS + pL + pos(i.crypto) + sp.reduce((a, x) => a + x[1], 0);
      let free = Math.min(gL, R.ltcgFree); gL -= free;
      if (o.res) { let left = pos(S[0][0] - normal); [['s'], ['l'], ['p']].forEach(([w]) => { const v = w === 's' ? gS : w === 'l' ? gL : pL, u = Math.min(v, left); left -= u; if (w === 's') gS -= u; else if (w === 'l') gL -= u; else pL -= u; }); } // unused tax-free slab, residents only
      if (gS) sp.push(['Short-term share gains', gS, R.stcg, 1]); if (gL) sp.push(['Long-term share gains', gL, R.ltcg, 1]); if (pL) sp.push(['Long-term property and gold gains', pL, R.ltOther, 1]); if (i.crypto > 0) sp.push(['Crypto gains', i.crypto, R.crypto, 0]);
      const calc = (n, cut) => { // cut: income taken off to find the tax at a surcharge threshold
        let x = n - Math.min(n, cut), left = pos(cut - n); const L = sp.map((q) => { const u = Math.min(q[1], left); left -= u; return [q[0], q[1] - u, q[2], q[3]]; });
        let a = slab(S, x); const tot = gross - cut; const rb = R.rebate[k];
        let reb = 0; if (o.res) { if (tot <= rb[0]) reb = Math.min(a, rb[1]); else if (o.neu && a > tot - rb[0]) reb = a - (tot - rb[0]); }
        a -= reb; const cap = L.filter((q) => q[3]).reduce((s, q) => s + q[1] * q[2] / 100, 0), un = L.filter((q) => !q[3]).reduce((s, q) => s + q[1] * q[2] / 100, 0);
        const capInc = L.filter((q) => q[3]).reduce((s, q) => s + q[1], 0) + (o.res ? pos(i.dividend) : 0);
        const rate = (t) => { let r = 0; R.sur[k].forEach((q) => { if (t > q[0]) r = q[1]; }); return r; };
        let r = rate(tot); if (r > R.surCap) r = Math.max(R.surCap, rate(tot - capInc));
        return { slab: a + reb, reb, cap, un, r, tot, tax: a + cap + un, sur: (a + un) * r / 100 + cap * Math.min(r, R.surCap) / 100, L };
      };
      const c = calc(normal, 0); let sur = c.sur;
      R.sur[k].forEach((q) => { if (c.tot > q[0]) { const b = calc(normal, c.tot - q[0]); sur = Math.min(sur, pos(b.tax + b.sur + (c.tot - q[0]) - c.tax)); } }); // marginal relief
      const cess = (c.tax + sur) * R.cess / 100, ft = flat.reduce((a, q) => a + q[1] * q[2] / 100, 0);
      return { c, sur, cess, ft, flat, ded, free, normal, gross, tax: c.tax + sur + cess + ft, flatInt };
    }).sort((a, b) => a.tax - b.tax)[0];
    if (!best.flatInt) add('Bank interest', i.interest); if (o.res) add('Dividends', i.dividend); add('Short-term gains on other assets', i.pShort);
    add('Deductions', -best.ded, 1); steps.push({ l: 'Income taxed at slab rates', v: best.normal, t: 1 });
    steps.push({ l: 'Tax from the slabs', v: best.c.slab, x: 1 }); if (best.c.reb) steps.push({ l: 'Rebate for residents', v: -best.c.reb, x: 1, m: 1 });
    if (best.free) steps.push({ l: 'Long-term share gains left tax-free', v: best.free });
    best.c.L.concat(best.flat).forEach((q) => { if (q[1]) steps.push({ l: q[0] + ' × ' + q[2] + '%', v: q[1] * q[2] / 100, x: 1 }); });
    if (best.sur) steps.push({ l: 'Surcharge', v: best.sur, x: 1 }); if (best.cess) steps.push({ l: 'Health and education cess 4%', v: best.cess, x: 1 });
    return { tax: Math.round(best.tax), income: best.gross + best.flat.reduce((a, q) => a + q[1], 0), steps, flatInt: best.flatInt };
  }

  // Other countries, in their own currency. res: true when it is the country the person lives in
  const abroad = {
    zero: () => 0,
    Singapore: (i, res) => { const R = RULES.Singapore, r = pos(i.rent) * (1 - R.rentCut / 100), n = pos(i.business) + pos(i.other) + r; return res ? slab(R.slabs, pos(i.salary) + n) : Math.max(pos(i.salary) * R.nrPay / 100, slab(R.slabs, pos(i.salary))) + n * R.nr / 100; },
    Malaysia: (i, res) => { const R = RULES.Malaysia, n = pos(i.salary) + pos(i.business) + pos(i.other) + pos(i.rent), x = pos(n - R.relief), g = pos(i.pLong) + pos(i.pShort), f = g ? Math.max(R.rpgt[2], g * 0.1) : 0, gt = g ? pos(g - f) / g : 0;
      return (res ? pos(slab(R.slabs, x) - (x <= R.rebate[0] ? R.rebate[1] : 0)) : n * R.nr / 100) + pos(i.dividend - R.divFree) * R.div / 100 + (pos(i.pShort) * R.rpgt[0] + pos(i.pLong) * R.rpgt[1]) / 100 * gt; },
    'United Kingdom': (i, res) => { const R = RULES['United Kingdom'], base = pos(i.salary) + pos(i.business) + pos(i.other) + pos(i.rent), int = res ? pos(i.interest) : 0, dv = res ? pos(i.dividend) : 0, tot = base + int + dv;
      let pa = res ? pos(R.pa - pos(tot - R.taper) / 2) : 0; const u1 = Math.min(pa, base), u2 = Math.min(pa - u1, int), u3 = Math.min(pa - u1 - u2, dv), b = base - u1, s = int - u2, d = dv - u3, tx = b + s + d;
      const B = R.bands.map((q) => q.slice()); const lv = tx <= B[0][0] ? 0 : tx <= B[1][0] ? 1 : 2, sf = Math.min(s, R.sav[lv]), df = Math.min(d, R.divFree), D = B.map((q, k) => [q[0], R.div[k]]);
      const inc = slab(B, b) + onTop(B, b + sf, s - sf) + onTop(D, b + s + df, d - df);
      const g = pos((res ? pos(i.gLong) + pos(i.gShort) + pos(i.crypto) : 0) + pos(i.pLong) + pos(i.pShort) - R.cgtFree), low = Math.min(g, pos(B[0][0] - tx));
      return inc + low * R.cgt[0] / 100 + (g - low) * R.cgt[1] / 100; },
    'United States': (i, res, from) => { const R = RULES['United States'];
      const ord = pos(i.salary) + pos(i.business) + pos(i.other) + pos(i.rent) + pos(i.pShort) + (res ? pos(i.interest) + pos(i.gShort) : 0), lt = pos(i.pLong) + (res ? pos(i.gLong) + pos(i.dividend) : 0) , cr = res ? pos(i.crypto) : 0;
      const sd = res ? R.std : 0, o1 = pos(ord + cr - sd), l1 = pos(lt - pos(sd - ord - cr));
      return slab(R.slabs, o1) + onTop(R.lt, o1, l1) + (res ? 0 : pos(i.dividend) * (R.treatyDiv[from] || R.nrDiv) / 100); }
  };

  // p: { nation, status, live, trc, age, regime }, inc: { country: blank() } in INR, d: deductions, rate: INR per unit of a currency
  function compute(p, inc, d, rate) {
    const inIndia = p.status !== 'NRI', live = p.status === 'Living in India' ? 'India' : p.live, out = {}, keys = Object.keys(inc);
    const conv = (i, c) => { const o = {}; for (const k in i) o[k] = i[k] / c; return o; }, sum = (L) => { const o = blank(); L.forEach((x) => { for (const k in o) o[k] += x[k] || 0; }); return o; };
    const taxable = (i) => Object.keys(i).reduce((a, k) => a + (k === 'free' ? 0 : pos(i[k])), 0);
    const run = (c, i, res) => { const R = RULES[c]; if (!R) return null; if (R.zero) return 0; const x = rate[R.cur] || 1; return abroad[c](conv(i, x), res, live) * x; };
    const ind = (i) => { const o = (neu) => india(i, { res: inIndia, neu, age: p.age, d, trc: p.trc, from: live }), a = o(true), b = o(false), neu = p.regime === 'New' ? true : p.regime === 'Old' ? false : a.tax <= b.tax; return { a, b, neu, r: neu ? a : b }; };
    const world = (c) => (c === live && (c === 'United Kingdom' || c === 'United States')) || (c === 'India' && p.status === 'Living in India') || (c === 'United States' && p.nation === 'American');
    let I = null;
    keys.filter((c) => !world(c)).forEach((c) => { const i = inc[c]; if (c === 'India') { I = ind(i); out[c] = { tax: I.r.tax, base: taxable(i) }; } else { const t = run(c, i, c === live); out[c] = { tax: t == null ? null : Math.round(t), base: taxable(i) }; } });
    keys.filter(world).sort((a, b) => (b === live) - (a === live)).forEach((c) => {
      const all = sum(keys.map((k) => inc[k])), fgn = keys.filter((k) => k !== c), fi = fgn.reduce((a, k) => a + taxable(inc[k]), 0), paid = fgn.reduce((a, k) => a + ((out[k] || {}).tax || 0), 0), tot = taxable(all);
      let t; if (c === 'India') { I = ind(all); t = I.r.tax; } else t = run(c, all, true);
      const credit = tot > 0 ? Math.min(paid, t * fi / tot) : 0;
      out[c] = { tax: Math.round(t - credit), base: tot, credit: Math.round(credit), world: 1 };
    });
    return { by: out, total: Object.values(out).reduce((a, x) => a + (x.tax || 0), 0), india: I, live, inIndia };
  }

  // Which status fits the days in India (sections 6(2) to 6(13)). y: { days, prev4, prev7, nr9 }, inr: Indian income, noTax: lives where income is not taxed
  function status(nation, y, inr, noTax) {
    const R = RULES.India, own = nation === 'Indian' || nation === 'OCI or Indian origin', hi = inr > R.high, D = +y.days || 0, P = +y.prev4 || 0;
    if (y.days === '' || y.days == null) return null;
    if (D >= R.days) return { s: 'full', why: D + ' days in India this tax year is ' + R.days + ' or more, which makes you a resident.' };
    if (own && hi && D >= R.visitDays && P >= 365) return { s: 'RNOR', why: 'With Indian income above ₹15,00,000, ' + R.visitDays + ' days or more this year and 365 days in the four years before make you a resident, but not an ordinary one.' };
    if (!own && D >= 60 && P >= 365) return { s: 'full', why: '60 days or more this year with 365 days in the four years before makes you a resident.' };
    if (nation === 'Indian' && hi && noTax) return { s: 'RNOR', why: 'An Indian citizen with Indian income above ₹15,00,000 who is not liable to tax in any country can be treated as a resident, but not an ordinary one. Foreign income then stays outside Indian tax.' };
    return { s: 'NRI', why: D + ' days in India this tax year keeps you below the limits.' };
  }
  const outflowTcs = (amt, use) => { const T = RULES.India.tcs, o = pos(amt - T.free); return use === 'Education loan' ? 0 : use === 'Tour package' ? pos(amt) * T.study / 100 : o * (use === 'Education or medical' ? T.study : T.other) / 100; };
  window.TAX = { RULES, KINDS, NATIONS, STATUS, STATUS_TXT, CUR, COUNTRIES, blank, slab, india, compute, status, outflowTcs };
})();
