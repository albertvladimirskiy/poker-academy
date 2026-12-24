(function () {
  const { group, assert, eq, near, throws } = PATests, E = PA.engine, Z = PA.quiz, Ch = PA.charts, C = E.cards;
  const setOf = c => new Set([...E.classesIn(c.raise || ''), ...E.classesIn(c.call || ''), ...Object.values(c.mix || {}).flatMap(t => [...E.classesIn(t)])]);

  group('Charts: every hand has exactly one action or an explicit mixed label', () => {
    for (const kind in Ch.sets) for (const key in Ch.sets[kind]) {
      const c = Ch.sets[kind][key], seen = {};
      for (const [t, l] of [[c.raise, 'raise'], [c.call, 'call'], ...Object.entries(c.mix || {}).map(([l, t]) => [t, l])]) for (const h of E.classesIn(t || '')) { assert(!seen[h], `${kind} ${key}: ${h} is both ${seen[h]} and ${l}`); seen[h] = l; }
      for (const m of Object.keys(c.mix || {})) assert(['raise/fold', 'raise/call', 'call/fold', 'raise/call/fold'].includes(m), 'mix label ' + m);
      for (const h of E.CLASSES) { const a = Ch.actions(kind, key, h); assert(a.length >= 1 && a.length <= 3); eq(a.join('/'), seen[h] || 'fold', key + ' ' + h); }
    }
  });
  group('Charts: later seats never open tighter, UTG to BTN', () => {
    const o = ['UTG', 'HJ', 'CO', 'BTN'];
    for (let i = 0; i < 3; i++) for (const f of [c => E.classesIn(c.raise), setOf]) { const wide = f(Ch.open[o[i + 1]]); for (const h of f(Ch.open[o[i]])) assert(wide.has(h), `${h} opens ${o[i]} but not ${o[i + 1]}`); }
  });
  group('Charts: 3-bet replies only list hands that open there, and all matchups exist', () => {
    for (const k in Ch.vs3bet) { const op = setOf(Ch.open[k.split('_')[0]]); for (const h of setOf(Ch.vs3bet[k])) assert(op.has(h), `${k}: ${h}`); }
    const P = Z.POS; let n = 0; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 6; j++) { assert(Ch.vsOpen[`${P[j]}_vs_${P[i]}`], P[j] + ' vs ' + P[i]); n++; } eq(Object.keys(Ch.vsOpen).length, n);
    for (const k in Ch.sets.vsOpen) eq(Ch.actions('vsOpen', k, 'AA'), ['raise'], k); for (const k in Ch.open) eq(Ch.actions('open', k, '72o'), ['fold']);
  });
  group('Quiz answers match hand-worked values', () => {
    eq([Z.bb(-1e-15), Z.bb(-0.04), Z.bb(-2.5), Z.bb(3)], ['0bb', '0bb', '−2.5bb', '3bb']);
    const a = s => { const q = Z.build(s); return q.type === 'number' ? q.answer : q.accept; };
    near(a({ g: 'need', P: 10, B: 5 }), 25, 1e-9); near(a({ g: 'evcall', P: 20, B: 10, eq: 40 }), 6, 1e-9, '0.4 x 30 - 0.6 x 10'); near(a({ g: 'bluffneed', P: 20, B: 10 }), 100 / 3, 1e-9);
    near(a({ g: 'evbluff', P: 20, B: 10, f: 50 }), 5, 1e-9); eq(a({ g: 'outs', h: '9h8h', b: '7h6hKs' }), 15); eq(a({ g: 'outsvs', h: 'AsKd', v: 'QhQc', b: '9h7c2d' }), 6);
    near(a({ g: 'implied', P: 20, B: 10, o: 4 }), 75, 1e-9, '10 x 42 / 4 - 30'); eq(a({ g: 'implied', P: 40, B: 4, o: 9 }), 0); eq(a({ g: 'combos', t: 'AK', h: 'AsQd', b: 'Kh7c2d' }), 9); eq(a({ g: 'combos', t: 'QQ+, AK', h: 'As2d', b: '9h7c3d' }), 27, 'QQ 6, KK 6, AA 3, AK 12');
    near(a({ g: 'bayes', v: 20, a: 20, pv: 90, pa: 10 }), 10, 1e-9); eq(a({ g: 'thin', P: 10, B: 5, w: 10, l: 6 }), ['bet']); eq(a({ g: 'thin', P: 10, B: 5, w: 6, l: 10 }), ['check']);
    near(a({ g: 'allfold', f: 60, n: 2, P: 10, B: 5 }), 36, 1e-9); near(a({ g: 'swing', h: 10000, w: 4, sd: 90 }), 900, 1e-9); eq(a({ g: 'winner', a: 'AsKs', b: 'QdQh', board: 'Qs7s2s3d3c' }), ['B']);
    eq(a({ g: 'allin', h: 'AhTh', v: 'KsKd', b: 'Kh8h3c5d', P: 20, B: 10 }), ['fold'], 'seven clean hearts of 44 = 15.9%, needs 25%'); near(E.equityExact(C('AhTh'), C('KsKd'), C('Kh8h3c5d')).eq, 7 / 44, 1e-12);
  });
  group('Every generator: 150 random questions build, survive JSON, and grade their own answer as right', () => {
    const r = E.rng(77);
    for (const g in Z.G) { if (!Z.G[g].make || Z.G[g].slow) continue; for (let i = 0; i < 150; i++) {
      const s = Z.make(g, r), q = Z.build(JSON.parse(JSON.stringify(s))), text = JSON.stringify([q.prompt, q.facts, q.advice]);
      assert(!/NaN|undefined|Infinity|null/.test(text), g + ': ' + text); assert(q.facts.length + q.advice.length && Z.TOPICS[q.topic] && q.hint, g);
      if (q.type === 'number') { assert(Z.grade(q, q.answer).ok && !Z.grade(q, q.answer + q.tol + 1).ok && !Z.grade(q, NaN).ok, g); assert(Z.grade(q, +q.answer.toFixed(1)).ok, g + ' rounded answer'); }
      else { assert(q.accept.length && q.accept.every(a => q.choices.some(c => c.id === a)), g); for (const c of q.choices) eq(Z.grade(q, c.id).ok, !q.accept.includes(c.id) ? false : q.status === 'clear' ? true : null, g); if (q.status === 'clear') eq(q.accept.length, 1, g); }
    } }
  });
  // Hand-built spots with answers worked out on paper.
  const mk = (heroHole, board, actions, styles, o = {}) => { const d = [], hero = o.hero ?? 0, n = styles.length, free = E.deck([...C(heroHole), ...C(board), ...C(o.vill || '')]); for (let i = 0; i < n; i++) d.push(...(i === hero ? C(heroHole) : o.vill && i === o.vseat ? C(o.vill) : [free.pop(), free.pop()])); return { stacks: o.stacks || Array(n).fill(200), button: o.button ?? 0, deck: [...d, ...C(board)], styles, hero, actions }; };
  const F = { type: 'fold' }, K = { type: 'check' }, L = { type: 'call' }, R = to => ({ type: 'raise', to });
  group('Coach: calls that end the betting are graded by pot odds', () => {
    const A = PA.coach, st = ['balanced', 'tight', 'tight', 'tight', 'tight', 'tight'];
    for (const [hole, right] of [['5s4d', 'fold'], ['AhAd', 'call']]) { // seat 0 opens the button, the big blind (tight) shoves over it
      const an = A.analyze(mk(hole, 'KsQh9d5c4s', [F, F, F, R(5), F, R(200)], st));
      assert(an.closing && an.kind === 'model'); near(an.need, 195 / 401, 1e-12, 'call 97.5bb to win 103bb'); const call = an.options.find(o => o.type === 'call'); near(call.ev, an.eq * 401 - 195, 401 * 0.012); eq(an.best, right); eq(an.accept, [right]); assert(A.grade(an, { type: right }).ok !== false && A.grade(an, { type: right === 'call' ? 'fold' : 'call' }).ok === false);
    }
    // River, last to act, nuts against a bet: folding must be wrong; the nut hand has equity 1.
    const h = mk('AsKs', 'QsJsTs2d3c', [F, F, F, R(5), F, L, K, K, K, K, R(8)], st); const an = A.analyze(h); near(an.eq, 1, 1e-12); assert(!an.accept.includes('fold')); near(an.options.find(o => o.type === 'call').ev, 19, 1e-9, 'pot of 11 plus the 8 bet'); eq(an.best, 'raise');
  });
  group('Coach: text and grade always agree, exact and simulated models agree [split]', () => {
    const A = PA.coach, [part, of] = PATests.part || [0, 1], r = E.rng(90 + part), N = Math.ceil(120 / of), G = ['river', 'cbet', 'value', 'bluff', 'multiway'];
    for (let i = 0; i < N; i++) {
      const g = G[i % 5], s = Z.make(g, r), q = Z.build(JSON.parse(JSON.stringify(s))), an = q.analysis, text = [...q.facts, ...q.advice, ...q.assume, q.hint].join(' ');
      assert(!/NaN|undefined|Infinity|null|GTO|solver-approved/.test(text), text); eq(JSON.stringify(Z.build(s)), JSON.stringify(q), 'same spot, same answer');
      const word = { raise: an.call ? 'Raising' : 'Betting', call: 'Calling', fold: 'Folding', check: 'Checking' }[an.best]; assert(text.includes(word + ' comes out best'), text); eq(an.status === 'clear', an.accept.length === 1); eq(an.status === 'clear', text.includes('stays best'), text);
      const top = Math.max(...an.options.map(o => o.ev)); for (const o of an.options) { const v = A.grade(an, o); if (o.ev === top) assert(v.ok !== false, 'the best option can never be a mistake'); eq(v.ok === false, !an.accept.includes(o.type) || !!o.bad); near(v.cost, top - o.ev, 1e-9); assert(o.lo <= o.ev + 1e-9 && o.hi >= o.ev - 1e-9); }
      if (an.call) { near(an.need, an.call / (an.call + parseFloat(/to win ([\d.]+)bb/.exec(text)[1]) * 2), 1e-3); assert(text.includes(Z.pct(an.need))); }
      if (an.exact && i % 2 === 0) { const tr = A.track(s.h), o = A.options(tr.g), x = A.model(s.h, tr, o), y = A.model(s.h, tr, o, 20000, true); near(y.eq, x.eq, y.err * 2 + 0.004, 'equity'); o.forEach((_, k) => near(y.ev[k][0], x.ev[k][0], y.errs[k] * 2 + 0.03 * an.pot, g + ' EV of ' + o[k].label)); }
    }
  });
  group('Coach: range tracking keeps the real hand and follows Bayes', () => {
    const A = PA.coach, r = E.rng(31); let n = 0;
    for (let i = 0; i < 60; i++) { const s = Z.make(['river', 'multiway', 'cbet'][i % 3], r).h, { g, W } = A.track(s); for (const j of g.alive()) if (j !== s.hero) { assert(W[j][E.comboIndex(...g.hole[j])] > 0, 'the true hand was ruled out'); for (const c of [...g.hole[s.hero], ...g.board]) assert(E.live([...W[j].keys()].filter(k => W[j][k] > 0), [c]).length === [...W[j]].filter(x => x > 0).length, 'dead card in range'); n++; } } assert(n >= 60);
    const t = A.track(mk('2s2d', 'KsQh9d5c4s', [R(5)], ['tight', 'tight', 'tight', 'tight', 'balanced', 'tight'], { hero: 4 })), on = [...t.W[3].keys()].filter(k => t.W[3][k] > 0); eq(new Set(on.map(k => E.COMBO_CLASS[k])), E.classesIn(PA.bots.STYLES.tight.open.UTG)); eq([...new Set(on.map(k => E.COMBO_CLASS[k]))].sort(), [...E.classesIn(PA.bots.STYLES.tight.open.UTG)].sort());
  });
  group('Coach: preflop decisions follow the charts', () => {
    const A = PA.coach, st = ['tight', 'tight', 'tight', 'balanced', 'tight', 'tight'], an = (h, acts, o) => A.analyze(mk(h, 'KsQh9d5c4s', acts, st, o));
    let a = an('7h2d', [], { hero: 3 }); eq([a.kind, a.topic, a.status, a.best], ['chart', 'open', 'clear', 'fold']); eq(A.grade(a, R(5)).ok, false); eq(A.grade(a, F).ok, true); assert(a.facts.join(' ').includes('62.5%'), 'risk 2.5bb to win 1.5bb'); eq(a.ranges.length, 0, 'nobody has acted yet');
    a = an('9h8h', [], { hero: 3 }); eq([a.status, A.grade(a, F).ok, A.grade(a, R(5)).ok, A.grade(a, L).ok], ['mixed', null, null, false]);
    a = an('AhAd', [R(5), F, F], { hero: 0 }); eq([a.topic, a.best, A.grade(a, R(15)).ok, A.grade(a, F).ok], ['vsraise', 'raise', true, false]); eq(a.ranges.map(x => x.pos), ['UTG'], 'only the raiser has shown interest');
    a = an('AhAd', [R(5), R(15), F, F, F, F], { hero: 3 }); eq([a.topic, a.chart.key, a.best], ['vs3bet', 'UTG_oop', 'raise']);
    a = an('KhTd', [L], { hero: 4 }); assert(a.chart && !a.chart.exact && a.accept.includes('raise')); // a limper: outside the charts
    a = an('AhAd', [F, F, F, F], { hero: 1 }); eq([a.best, A.grade(a, L).ok, A.grade(a, F).ok], ['raise', null, false], 'small blind limp is not marked wrong');
  });
  group('Review fixes: preflop grading outside the exact charts', () => {
    const A = PA.coach, st = ['balanced', 'tight', 'tight', 'passive', 'tight', 'tight'], an = (h, acts, x, o) => A.analyze(mk(h, '8sJd9d5c4s', acts, st, o), x), g = (a, y) => A.grade(a, y).ok;
    let a = an('Qh2h', [L, F, F]); assert(g(a, F) !== false, 'chart says raise or fold with Q2s'); a = an('Ah5h', [F, R(5), L]); assert(g(a, F) !== false); a = an('Kh9h', [F, F, R(10)]); assert(g(a, F) !== false); a = an('Ah3d', [L, L, L]); assert(g(a, F) !== false); a = an('AhAd', [L, F, F]); eq(g(a, F), false, 'folding aces is still wrong');
    a = an('7h2d', [R(5), R(15), F, F, F], 200, { hero: 2 }); eq(g(a, R(200)), false); a = an('7h2d', [L, F, F, F, F], 200, { hero: 2 }); eq([g(a, R(200)), g(a, K)], [false, true]);
    a = an('Kh2h', [F, F, F], 14); eq([g(a, R(14)), A.grade(a, R(14)).title], [null, 'Right idea, costly size']); a = an('Kh2h', [F, F, F], 200); eq([g(a, R(200)), A.grade(a, R(200)).title], [false, 'Right idea, far too big']); a = an('Kh2h', [F, F, F], 5); eq(g(a, R(5)), true);
    a = A.analyze(mk('KhJh', '8sJd9d5c4s', [R(5), L, R(20), F, F, F], ['tight', 'tight', 'tight', 'balanced', 'tight', 'tight'], { hero: 3 })); eq(a.chart.exact, false, 'a caller in between is outside the chart'); assert(a.eq < a.need && g(a, L) === false && g(a, F) !== false, 'KJs is far behind a tight 3-bet');
  });
  group('Review fixes: wild jams, bluffs, hints, hand labels, prompts', () => {
    const A = PA.coach, st = ['balanced', 'balanced', 'passive', 'tight', 'tight', 'tight'], flop = [F, F, F, L, L, K, K, K];
    let h = mk('Ac5h', 'Td5d7s2c9h', flop, st), a = A.analyze(h, 198), jam = a.options.find(o => o.to === 198), top = Math.max(...a.options.map(o => o.ev)); assert(top - jam.ev > a.pot / 2, 'the jam really is bad'); assert(!jam.ok && A.grade(a, R(198)).title !== 'Reasonable: this one is close', 'and is not called close'); eq(A.analyze(h).accept.slice().sort(), a.accept.slice().sort(), 'trying a jam does not loosen the grading');
    // The two EV methods agree in every scenario, not only the first.
    h = mk('Ac5h', 'Td5d7s2c9h', [F, F, F, L, F, K, K], st); const tr = A.track(h), o = A.options(tr.g, 198), x = A.model(h, tr, o), y = A.model(h, tr, o, 40000, true); o.forEach((_, i) => A.SCEN.forEach((s, k) => near(y.ev[i][k], x.ev[i][k], y.errs[i] * 1.8 + 0.1, o[i].label + ', ' + s.name)));
    const t = (c, b) => E.classify(...C(c), C(b)).tier; eq([t('7h4h', 'KsKd7c4s'), t('9h8h', 'AcAd9s8d'), t('9h8h', '7c7d9s8d')], [2, 2, 5], 'counterfeited two pair');
    const hint = (c, b) => { const r = A.analyze(mk(c, b, [F, F, F, L, F, K, K, K, K, K, K, K].slice(0, 11), st)); return r.hint; };
    assert(hint('JhJs', '2dTsQsKs7s').startsWith('You have a flush, king high'), hint('JhJs', '2dTsQsKs7s')); assert(hint('2h3h', 'Ts9s8d7c6h').startsWith('You have a straight, ten high, all of it on the board')); assert(hint('AhKd', 'QcJsTd9h8c').startsWith('You have a straight, ace high.')); assert(hint('AhKh', '8c8d8s8h9c').startsWith('You have four eights.'));
    const r = E.rng(4); let first = 0; for (let i = 0; i < 40; i++) { const q = Z.build(Z.make('multiway', r)), g = PA.game.replay(q.spot), any = g.alive().some(j => j !== q.spot.hero && g.acted[j] !== null); if (!q.analysis.call) { assert(q.prompt.includes(any ? 'checked to you' : 'first to act'), q.prompt); first += !any; } } assert(first);
    for (let i = 0; i < 60; i++) { const q = Z.build(Z.make(['value', 'cbet', 'bluff', 'river'][i % 4], r)); for (const c of q.choices) eq(Z.grade(q, c.id).ok, A.grade(q.analysis, q.analysis.options.find(o => o.id === c.id)).ok, 'drill and table agree'); }
    eq(E.describeA(E.evaluate(C('JhJs'), C('Jd7c2s'))), 'three jacks'); eq(E.describeA(E.evaluate(C('AhKs'), C('Jd7c2s'))), 'an ace high'); throws(() => PA.game.replay({ ...h, hero: 0.5, styles: [...st] })); throws(() => PA.game.replay({ ...h, hero: '0' }));
  });
  group('Leak report points at the weakest topic', () => {
    const t = (topic, ok, n, err) => Array.from({ length: n }, () => ({ topic, ok, err })), A = PA.coach;
    let r = A.report({ lessons: {}, results: [] }); eq(r.recommend.id, 'rules'); r = A.report({ lessons: {}, results: [...t('outs', true, 9), ...t('outs', false, 1), ...t('odds', true, 2), ...t('odds', false, 4, 'call>fold'), ...t('bluff', false, 2)] });
    eq(r.recommend.id, 'odds'); near(r.topics[0].rate, 1 / 3, 1e-12); eq(r.patterns, [{ text: 'You call when folding is better.', n: 4 }]);
  });
  group('Bad question data is rejected', () => {
    for (const s of [null, {}, { g: 'constructor' }, { g: 'need', P: -1, B: 2 }, { g: 'need', P: '<b>', B: 2 }, { g: 'outs', h: 'AsAs', b: '2c3c4c' }, { g: 'outs', h: 'AsKs', b: 'As3c4c' }, { g: 'open', p: 'XX', h: 'AsKs' }, { g: 'vsopen', key: 'toString', h: 'AsKs' }, { g: 's', id: 'zz', o: 1 }]) throws(() => Z.build(s), JSON.stringify(s));
  });
  group('Lessons: complete, buildable, 80% unlocks the next [split]', () => {
    const [part, of] = PATests.part || [0, 1], L = PA.lessons, r = E.rng(8 + part); assert(L.list.length >= 11);
    for (const l of L.list) {
      assert(l.body.length > 200 && Z.TOPICS[l.id], l.id); const ex = l.example(); assert(ex.length > 60 && !/NaN|undefined|Infinity/.test(ex + l.body), l.id + ex); Z.build(L.practice(l.id, r));
      for (const t of [...(ex + l.body).matchAll(/data-cards="([^"]*)"/g)]) C(t[1]);
      for (let i = 0; i < Math.ceil(12 / of); i++) { const k = L.check(l.id, r); eq(k.length, 5); eq(new Set(k.map(x => JSON.stringify(x))).size, 5, l.id + ' repeats'); for (const s of k) eq(Z.build(s).status, 'clear', l.id); }
    }
    for (const id in L.questions) { const q = L.questions[id]; assert(new Set(q.a).size === q.a.length && q.a.length > 1 && q.why, id); }
    const st = { lessons: {} }; assert(L.unlocked('rules', st) && !L.unlocked('betting', st)); st.lessons.rules = { passed: true }; assert(L.unlocked('betting', st) && !L.unlocked('position', st)); eq(L.next(st).id, 'betting'); assert(4 / 5 >= L.PASS && 3 / 5 < L.PASS);
  });
  group('Spaced repetition: misses return, successes move further out, then retire', () => {
    const S = PA.store; S.reset(); const s = { g: 'need', P: 10, B: 5 }, t = 1e12, m = 6e4, d = 864e5;
    S.miss(s, t); eq(S.due(t).length, 0); eq(S.due(t + 10 * m).length, 1); let now = t + 10 * m;
    for (const wait of [d, 3 * d, 7 * d, 16 * d]) { S.reviewed(s, true, now); eq(S.due(now + wait - 1).length, 0); now += wait; eq(S.due(now).length, 1); }
    S.reviewed(s, false, now); eq(S.due(now + 10 * m).length, 1, 'a miss starts over'); for (let i = 0; i < 5; i++) S.reviewed(s, true, now); eq(Object.keys(S.state.srs).length, 0, 'retired'); S.reset();
  });
  group('Sync: two devices merge without losing anything', async () => {
    const real = globalThis.fetch, spec = { g: 'need', P: 10, B: 5 }, k = JSON.stringify(spec), d = 864e5, tok = 'ghp_' + 'x'.repeat(36), FILE = 'poker-academy-progress.json';
    const device = () => { const P = { def(n, f) { P[n] = f(P); } }; for (const [n, src] of PA.src) P.def(n, (0, eval)('(' + src + ')')); return { S: P.store, Y: P.sync, get st() { return P.store.state; } }; }; // a whole separate copy of the app
    const gists = [], sent = []; let down = false, bad = false;
    globalThis.fetch = async (url, o = {}) => { // a small stand-in for GitHub
      if (down) throw new TypeError('offline'); sent.push([o.method, url, o.body || '']); const re = (s, b) => ({ ok: s < 300, status: s, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(b)), text: async () => b });
      if (bad || o.headers.Authorization !== 'Bearer ' + tok) return re(401, {}); const id = (/gists\/(\w+)$/.exec(url) || [])[1], g = gists.find(x => x.id === id);
      if (o.method === 'POST') { const b = JSON.parse(o.body); assert(b.public === false, 'the gist must be secret'); gists.push({ id: 'g' + gists.length, created_at: '2026-01-0' + (gists.length + 1), files: b.files }); return re(201, gists.at(-1)); }
      if (!id) return re(200, gists); if (!g) return re(404, {}); if (o.method === 'PATCH') g.files = JSON.parse(o.body).files; return re(200, g);
    };
    const pc = device(), ph = device();
    try {
      assert(!(await pc.Y.connect('hello')) && !pc.Y.on, 'nonsense key'); bad = true; assert(!(await pc.Y.connect(tok)) && !pc.Y.on && /did not accept/.test(pc.Y.status.note)); bad = false;
      pc.S.record('outs', 'drill', true); pc.st.lessons.rules = { passed: true, best: 0.8, tries: 1 }; pc.st.settings.theme = 'dark'; assert(await pc.Y.connect(tok), pc.Y.status.note); eq(gists.length, 1);
      // A phone with its own earlier practice joins the same gist.
      ph.st.results.push({ t: 5, topic: 'ev', src: 'table', ok: false, err: 'call>fold' }); ph.st.lessons.betting = { passed: true, best: 1, tries: 2 }; ph.S.miss(spec, 1e12); assert(await ph.Y.connect(tok)); eq(gists.length, 1, 'finds the gist instead of making another');
      eq(ph.st.results.map(r => r.topic), ['ev', 'outs']); assert(ph.st.lessons.rules.passed && ph.st.lessons.betting.passed); eq(ph.st.settings.theme, 'auto', 'settings stay on each device');
      // Both devices change before either syncs again.
      pc.S.record('bluff', 'drill', true); await ph.Y.run(); await pc.Y.run(); eq([pc.st.results.length, pc.st.srs[k].box, pc.st.settings.theme], [3, 0, 'dark']);
      ph.S.reviewed(spec, true, 1e12 + d); ph.S.record('value', 'drill', false); pc.S.record('cbet', 'drill', true); await Promise.all([ph.Y.run(), pc.Y.run()]); await ph.Y.run(); await pc.Y.run(); await ph.Y.run(); // even writing at the same moment
      for (const x of [pc, ph]) eq([x.st.results.length, x.st.srs[k].box], [5, 1], 'both devices have everything'); eq(pc.S.syncText(), ph.S.syncText());
      const same = sent.length; await pc.Y.run(); await ph.Y.run(); assert(!sent.slice(same).some(x => x[0] === 'PATCH'), 'nothing new, nothing written');
      // A finished review stays finished.
      for (let i = 2; i < 6; i++) pc.S.reviewed(spec, true, 1e12 + i * d); eq(pc.st.srs, {}); await pc.Y.run(); await ph.Y.run(); eq(ph.st.srs, {}, 'not brought back'); ph.S.miss(spec, 1e12 + 9 * d); await ph.Y.run(); await pc.Y.run(); eq(Object.keys(pc.st.srs).length, 1, 'a new miss counts again');
      // Offline: nothing is lost, and it catches up.
      down = true; ph.S.record('odds', 'drill', true); assert(!(await ph.Y.run()) && ph.Y.on && ph.Y.status.state === 'offline'); down = false; await ph.Y.run(); await pc.Y.run(); eq(pc.st.results.length, 6);
      // Erase on one device reaches the other, and later practice still syncs.
      ph.S.reset(true); await ph.Y.run(); await pc.Y.run(); eq([pc.st.results.length, pc.st.lessons, pc.st.settings.theme], [0, {}, 'dark']); pc.S.record('outs', 'drill', true); await pc.Y.run(); await ph.Y.run(); eq(ph.st.results.length, 1);
      // A brand new device joining after an erase keeps its own practice.
      const pad = device(); pad.S.record('ev', 'drill', true); assert(await pad.Y.connect(tok)); eq(pad.st.results.length, 2); pad.Y.disconnect();
      // A damaged shared file is never overwritten; a deleted one is recreated.
      gists[0].files[FILE].content = 'oops'; pc.S.record('outs', 'drill', true); assert(!(await pc.Y.run()) && pc.Y.status.state === 'error'); eq(gists[0].files[FILE].content, 'oops'); gists.length = 0; await pc.Y.run(); eq(gists.length, 1); assert(gists[0].files[FILE].content.includes('"outs"'));
      assert(!sent.some(x => x[1].includes(tok) || x[2].includes(tok)) && !pc.S.exportText().includes(tok), 'the key never leaves in an address, gist or file');
    } finally { globalThis.fetch = real; pc.Y.disconnect(); ph.Y.disconnect(); }
  });
  group('Merging gives the same result in either order', () => {
    const S = PA.store, r = E.rng(12), side = () => { S.reset(); for (let i = 0; i < 30; i++) { const s = { g: 'need', P: 10 + Math.floor(r() * 8), B: 5 }, t = 1e12 + Math.floor(r() * 50) * 864e5; r() < 0.5 ? S.miss(s, t) : S.reviewed(s, true, t); S.state.results.push({ t, topic: 'outs', src: 'drill', ok: r() < 0.5 }); if (r() < 0.3) S.state.lessons[['rules', 'odds'][i % 2]] = { passed: r() < 0.5, best: r(), tries: i }; } return S.exportText(); };
    for (let i = 0; i < 40; i++) { const a = side(), b = side(); S.importText(a); S.merge(b); const ab = S.syncText(); S.merge(b); eq(S.syncText(), ab, 'merging twice changes nothing'); S.importText(b); S.merge(a); eq(S.syncText(), ab, 'order'); } S.reset();
  });
  group('Progress file: round trip, and hostile files are cleaned', () => {
    const S = PA.store; S.reset(); S.record('outs', 'drill', false); S.state.lessons.rules = { passed: true, best: 1, tries: 1 }; S.miss({ g: 'need', P: 10, B: 5 }); const t = S.exportText(); S.reset(); eq(S.state.results.length, 0); S.importText(t); eq(S.exportText(), t); 
    for (const bad of ['', '[]', '{"v":2}', 'null']) { throws(() => S.importText(bad), bad); eq(S.exportText(), t, 'failed import changes nothing'); }
    S.importText(JSON.stringify({ v: 1, lessons: { x: 1, rules: { passed: 'yes', best: 99 } }, results: [{ topic: '<img>' }, { topic: 'outs', ok: 'x', src: '<b>', err: '<i>' }], srs: { a: { spec: { g: 'evil' } }, b: 5 }, hands: [{}, 3], settings: { theme: '"><script>' } }));
    eq(S.state.lessons.rules, { passed: false, best: 1, tries: 0 }); eq(S.state.results, [{ t: 0, topic: 'outs', src: 'drill', ok: null }]); eq(S.state.srs, {}); eq(S.state.hands, []); eq(S.state.settings.theme, 'auto'); S.reset();
  });
})();
