// Tests for the December 2026 review: grading fixes, coaching, table lessons, sessions and real hands.
(function () {
  const { group, assert, eq, near, throws } = PATests, E = PA.engine, Z = PA.quiz, A = PA.coach, C = E.cards;
  const F = { type: 'fold' }, K = { type: 'check' }, L = { type: 'call' }, R = to => ({ type: 'raise', to });
  const POS = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'];
  // styles by seat name; button is seat 0, so seat i is POS[i]
  const mk = (hero, hole, board, actions, st = {}, stack = 200) => { const h = POS.indexOf(hero), free = E.deck([...C(hole), ...C(board)]), d = []; for (let i = 0; i < 6; i++) d.push(...(i === h ? C(hole) : [free.pop(), free.pop()])); return { stacks: Array(6).fill(stack), button: 0, deck: [...d, ...C(board)], styles: POS.map(p => st[p] || 'balanced'), hero: h, actions }; };
  const B5 = '8s3d9d5c2s', ok = (h, a) => { const an = A.analyze(h, a.to); return A.grade(an, a).ok; };

  group('Review: preflop grades respect the range on screen', () => {
    // BTN opens, a loose-passive small blind who 3-bets only KK+ makes it 10bb.
    let h = mk('BTN', 'QdQc', B5, [F, F, F, R(5), R(20), F], { SB: 'passive' }), a = A.analyze(h); near(a.eq, 0.183, 0.02); near(a.need, 15 / 42, 1e-9);
    eq([ok(h, R(46)), ok(h, F) !== false], [false, true], 'never 4-bet queens into kings or better'); assert(a.advice.join(' ').includes('adjusted'));
    h = mk('BTN', 'AsKd', B5, [F, F, F, R(5), R(20), F], { SB: 'passive' }); eq([ok(h, R(46)), ok(h, L), ok(h, F)], [false, false, true]);
    // The same hands against an aggressive 3-bettor are still 4-bets.
    h = mk('BTN', 'QdQc', B5, [F, F, F, R(5), R(20), F], { SB: 'aggressive' }); assert(ok(h, R(46)) !== false); eq(ok(h, F), false);
    // Tight player 4-bets KK+ only: folding QQ must be fine and jamming wrong.
    h = mk('BTN', 'QdQc', B5, [F, F, R(5), R(15), F, F, R(35)], { CO: 'tight' }); eq(ok(h, R(200)), false); assert(ok(h, F) !== false);
    h = mk('BTN', 'AhJh', B5, [R(5), F, F], { UTG: 'passive' }); assert(ok(h, F) !== false, 'AJs against TT+, AQs+, AKo'); h = mk('BTN', 'AhAd', B5, [R(5), F, F], { UTG: 'passive' }); eq([ok(h, F), ok(h, R(15))], [false, true]);
  });
  group('Review: trash calls are mistakes, and the right fold is a good decision', () => {
    let h = mk('CO', '7h2d', B5, [R(5), R(200)], { HJ: 'tight' }); eq([ok(h, L), ok(h, F)], [false, true], '72o against a 100bb jam');
    h = mk('CO', 'AhAd', B5, [R(5), R(200)], { HJ: 'tight' }); eq(ok(h, F), false);
    h = mk('BTN', '7h2d', B5, [L, R(8), F]); eq([ok(h, L), ok(h, F)], [false, true]); h = mk('HJ', '7h2d', B5, [R(200)], { UTG: 'aggressive' }); eq([ok(h, L), ok(h, F)], [false, true]);
    h = mk('BTN', '7h2d', B5, [L, F, F]); eq([ok(h, L), ok(h, F), ok(h, R(7))], [false, true, false]); h = mk('BTN', 'AhAd', B5, [L, F, F]); eq([ok(h, L), ok(h, R(7))], [false, true], 'aces do not limp behind');
    h = mk('SB', '7h2d', B5, [F, F, F, F]); eq([ok(h, L), ok(h, F)], [false, true]); h = mk('SB', '9h7h', B5, [F, F, F, F]); assert(ok(h, L) !== false);
    h = mk('BTN', '5h5d', B5, [R(5), L, F]); assert(ok(h, L) !== false, 'a cheap call with a small pair hunts for a set');
    // Whatever the hand, a jam that is far from the price is never "close".
    const r = E.rng(3); for (let i = 0; i < 40; i++) { const x = Z.deal(2, r); if (x.some(c => C(B5).includes(c))) continue; const y = mk('CO', E.strs(x), B5, [R(5), R(200)], { HJ: 'tight' }), an = A.analyze(y); if (an.eq < an.need - 0.05) eq([A.grade(an, L).ok, A.grade(an, F).ok], [false, true], E.strs(x)); if (an.eq > an.need + 0.05) assert(A.grade(an, L).ok !== false, E.strs(x)); }
  });
  group('Review: grades are consistent with EV [split]', () => {
    const [part, of] = PATests.part || [0, 1], r = E.rng(300 + part), G = ['river', 'cbet', 'value', 'bluff', 'multiway'], N = Math.ceil(300 / of); let all = 0, smallBet = 0;
    for (let i = 0; i < N; i++) {
      const q = Z.build(Z.make(G[i % 5], r)), an = q.analysis, rows = an.options; if (q.accept.length === q.choices.length) all++;
      for (const o of rows) for (const p of rows) if (o.type !== 'raise' && p.ok && !o.ok && p.type !== o.type) assert(p.ev > o.ev, `${o.label} (${o.ev}) rejected, ${p.label} (${p.ev}) accepted`);
      for (const o of rows) if (o.bad) assert(rows.some(p => p.type !== 'raise' && p.ev > o.ev), 'a bad bet loses to a passive play');
      if (an.tier >= 1 && an.tier <= 2 && an.street < 3 && !an.call) assert(rows.find(o => o.type === 'check').ok, 'medium pairs may check');
      if (an.street === 1 && !an.call && an.accept.includes('raise')) { const o = rows.find(p => p.type === 'raise' && p.to <= an.pot * 0.4); if (o && !o.bad) { assert(o.ok); smallBet++; } }
    }
    assert(all <= N * 0.03, `${all} of ${N} spots accept every answer`); if (of === 1) assert(smallBet);
    // Oversized bluff into a tiny pot: a mistake, not a matter of size.
    const h = mk('BB', '7h2d', 'KsQd9c5c3s', [F, F, F, F, L, K, K]), an = A.analyze(h, 196), v = A.grade(an, R(196)); eq(v.ok, false, v.title);
  });
  group('Review: unusual hands never stop the coach', () => {
    const r = E.rng(8); let n = 0;
    for (let t = 0; t < 500 && n < 60; t++) { // legal but silly play by everyone
      const g0 = { stacks: Array(6).fill(200), button: t % 6, deck: E.shuffle(E.deck(), r).slice(0, 17), styles: Array.from({ length: 6 }, () => Z.pick(PA.bots.TABLE, r)), hero: 0, actions: [] }, g = new PA.game.Hand(g0);
      while (!g.done && !(g.toAct === 0 && g.street && g.alive().length > 2)) { const l = g.legal(), u = r(), a = l.canRaise && u < 0.15 ? R(Math.min(l.maxTo, l.minTo + Math.floor(r() * 20))) : l.canCheck ? K : u < 0.4 && l.canFold ? F : L; g.act(a); g0.actions.push(a); }
      if (!g.done) { n++; const an = A.analyze(g0); assert(an.options.every(o => isFinite(o.ev))); }
    } assert(n >= 40);
  });
  group('Review: number answers keep their sign, checks stay fresh', () => {
    const q = Z.build({ g: 'evbluff', P: 10, B: 5, f: 35 }); near(q.answer, 0.25, 1e-9); eq([Z.grade(q, 0.25).ok, Z.grade(q, 0.5).ok, Z.grade(q, -0.25).ok], [true, true, false]);
    const i = Z.build({ g: 'implied', P: 12, B: 4, o: 9 }); assert(i.answer > 0 && !Z.grade(i, 0).ok); eq(Z.build({ g: 'minraise', B: 10, R: 25 }).answer, 40); eq(Z.build({ g: 'mainpot', a: 30, n: 2, f: 0 }).answer, 90); eq(Z.build({ g: 'mainpot', a: 10, n: 3, f: 2 }).answer, 42);
    eq(Z.build({ g: 'order', seats: ['UTG', 'BTN', 'BB'], st: 'flop', end: 'first' }).accept, ['BB']); eq(Z.build({ g: 'order', seats: ['UTG', 'BTN', 'BB'], st: 'preflop', end: 'last' }).accept, ['BB']); eq(Z.build({ g: 'order', seats: ['UTG', 'BTN', 'SB'], st: 'river', end: 'last' }).accept, ['BTN']);
    const r = E.rng(2); for (const id of ['betting', 'position', 'rules']) { const seen = new Set(); let last = []; for (let k = 0; k < 20; k++) { const c = PA.lessons.check(id, r, last); last = c.filter(s => s.g === 's').map(s => s.id); c.forEach(s => seen.add(JSON.stringify({ ...s, o: 0 }))); } assert(seen.size > 30, id + ' ' + seen.size); }
    const S = PA.store; S.reset(); S.importText(JSON.stringify({ v: 1, gen: 1e300 })); eq(S.state.gen, 0); S.reset();
  });

  const T = PA.train, H = PA.hands, Ls = PA.lessons, S = PA.store, G = PA.game;
  group('Lesson hands: legal, complete, and never at odds with the coach [split]', () => {
    const [part, of] = PATests.part || [0, 1], topics = new Set(H.list.map(d => d.lesson)); eq(Ls.list.every(l => topics.has(l.id) && Ls.KEY[l.id] && Z.TOPICS[l.id]), true, 'every lesson has a hand and a key idea');
    H.list.forEach((d, i) => {
      if (i % of !== part) return; const b = H.build(d), acts = d.steps.filter(s => !s.seat && s.num === undefined && !s.pick), g = G.replay(b.h); eq(acts.length, b.turns.length, d.id + ' turns'); if (d.steps.some(s => s.end)) assert(g.done, d.id + ' finishes');
      acts.forEach((s, k) => {
        if (s.auto) return; const at = b.turns[k], a = b.h.actions[at], an = A.analyze({ ...b.h, actions: b.h.actions.slice(0, at) }, a.to), v = A.grade(an, a);
        if (s.want) { assert(s.want.includes(a.type), d.id + ' plays its own answer'); if (!d.show) assert(v.ok !== false || s.want.includes(an.best), `${d.id}: coach says ${v.title}`); for (const t in s.why || {}) assert(!s.want.includes(t)); for (const t in s.leak || {}) assert(T.LEAKS[s.leak[t]]); }
        else { assert(v.ok !== false, `${d.id}: coach says ${v.title} about ${v.chosen}`); assert(v.title !== 'Right idea, costly size', d.id + ' size'); }
      });
      d.steps.filter(s => s.seat && s.end).forEach(s => eq(g.result.won.indexOf(Math.max(...g.result.won)), b.seat(s.seat), d.id + ' winner'));
    });
    // Numbers in the hands, worked out separately.
    const step = (id, k) => H.byId(id).steps.filter(s => s.num !== undefined)[k].num; near(step('odds1', 0), 100 * 10 / 39.5, 1e-9); near(step('implied1', 0), 10 * 37 / 9 - 29.5, 1e-9); near(step('spr1', 0), 42.5 / 16.5, 1e-9); eq(step('ranges1', 0), 3); eq(step('ranges1', 1), 6);
    { const b = H.build(H.byId('betting3')), r = G.replay(b.h).result; eq(r.pots[0].amount / 2, 90.5); eq(r.pots[1].amount / 2, 140); } { const b = H.build(H.byId('rules2')); eq(G.replay(b.h).result.pots[0].winners.length, 2); }
    { const b = H.build(H.byId('odds1')), i = b.turns[3], g = G.replay({ ...b.h }, i); near(E.equityExact(g.hole[0], g.hole[b.foes[0]], g.board).eq, 9 / 44, 1e-9); }
  });
  group('Coaching: every mistake gets a reason, and leaks are named', () => {
    const r = E.rng(41), seen = {}; for (const g of ['river', 'value', 'bluff', 'catch', 'limp', 'turn']) for (let i = 0; i < 6; i++) { const q = Z.build(Z.make(g, r)), an = q.analysis; for (const o of an.options) { const v = A.grade(an, o), w = T.why(an, v), leak = T.leakOf(an, v); assert(w.length && w.every(x => x.length > 15 && !/undefined|NaN|null/.test(x)), JSON.stringify(w)); eq(!!leak, v.ok === false, `${g} ${v.chosen} ${v.title}`); if (leak) { seen[leak] = 1; assert(T.LEAKS[leak]); } } }
    assert(Object.keys(seen).length >= 6, Object.keys(seen).join()); for (const id in T.LEAKS) assert(Z.G[T.LEAKS[id].drill].make && Ls.byId(T.LEAKS[id].lesson), id);
    for (const g of ['open', 'vsopen', 'vs3bet']) for (let i = 0; i < 40; i++) { const q = Z.build(Z.make(g, r)); for (const c of q.choices) if (!q.accept.includes(c.id)) { assert(T.leakQ(q, c.id, false)); eq(T.whyQ(q, c.id, { ok: false }).length, 1); } }
    const q = Z.build({ g: 'need', P: 10, B: 5 }); assert(T.whyQ(q, 33.3, { ok: false })[0].includes('left your own call out')); eq(T.whyQ(q, 25, { ok: true }), []);
    // Hints must not name the answer.
    for (let i = 0; i < 20; i++) { const an = Z.build(Z.make('river', r)).analysis; assert(!/you should|best is|fold here|better: /i.test(an.hint)); }
  });
  group('Coaching: repeated mistakes choose the next drill', () => {
    S.reset(); const st = S.state; eq(T.next(st).kind, 'lesson'); eq(T.next(st).go, 'learn/rules');
    for (let i = 0; i < 2; i++) S.record('value', 'table', false, { leak: 'missed' }); assert(T.next(st).kind !== 'leak'); S.record('value', 'drill', false, { leak: 'missed' }); eq([T.next(st).kind, T.next(st).go], ['leak', 'drills/value']);
    for (let i = 0; i < 60; i++) S.record('odds', 'drill', true); eq(T.habits(st.results), [], 'old mistakes fade'); S.miss({ g: 'need', P: 10, B: 5 }, 0); eq(T.next(st).kind, 'review'); S.state.srs = {};
    for (let i = 0; i < 10; i++) S.record('outs', 'drill', false); eq(T.next(st).go, 'drills/' + T.gens('outs')[0]); for (const l of Ls.list) st.lessons[l.id] = { passed: true, best: 1, tries: 1 }; for (let i = 0; i < 90; i++) S.record('outs', 'drill', true); eq(T.next(st).kind, 'play'); S.reset();
  });
  group('Progress: XP, levels, ratings and streaks', () => {
    const R = (topic, ok, n, more = {}) => Array.from({ length: n }, () => ({ topic, ok, ...more })); eq(T.level([]).n, 1); eq(T.level(R('odds', true, 10)).n, 2); eq(T.level(R('odds', true, 9)).n, 1); eq(T.level(R('odds', false, 500)).xp, 0); eq(T.level(R('open', true, 10, { e: 1 })).xp, 20); eq(T.level(R('odds', true, 5000)).n, 20);
    const rt = x => T.ratings(x)[0]; eq(rt(R('odds', true, 5)).settled, false); assert(rt(R('odds', true, 60)).rating > 90 && rt(R('odds', false, 60)).rating < 10); assert(rt([...R('odds', false, 40), ...R('odds', true, 40)]).rating > rt([...R('odds', true, 40), ...R('odds', false, 40)]).rating + 20, 'recent decisions count more'); eq(rt(R('odds', null, 50)).settled, false); eq(T.overall(R('odds', true, 3)), null);
    const days = ks => Object.fromEntries(ks.map(k => [k, 1])); eq(T.streak(days(['2026-02-27', '2026-02-28', '2026-03-01']), '2026-03-01'), { now: 3, best: 3, doneToday: true }); eq(T.streak(days(['2026-02-28']), '2026-03-01').now, 1); eq(T.streak(days(['2026-02-27']), '2026-03-01').now, 0); eq(T.streak(days(['2025-12-31', '2026-01-01']), '2026-01-02'), { now: 2, best: 2, doneToday: false }); eq(T.streak({}, '2026-01-01'), { now: 0, best: 0, doneToday: false }); for (let d = '2026-01-01', i = 0; i < 400; i++) { const p = T.back(d); eq(T.back(p, -1), d); d = T.back(d, -1); }
  });
  group('Daily session: buildable, on topic, survives saving', () => {
    S.reset(); const r = E.rng(5); for (let i = 0; i < 30; i++) { const p = T.plan(S.state, r); eq(p.length, T.SIZE); assert(p.some(x => x.hand)); for (const x of p) assert(x.hand ? H.byId(x.hand) : x.spec || (Z.G[x.g].make && ['rules', 'odds', 'outs'].includes(Z.G[x.g].topic)), JSON.stringify(x)); }
    S.miss({ g: 'need', P: 10, B: 5 }, 0); for (let i = 0; i < 3; i++) S.record('bluff', 'table', false, { leak: 'hopeless' }); const p = T.plan(S.state, r); eq(p[0].spec, { g: 'need', P: 10, B: 5 }); eq(p.filter(x => x.g === 'bluff').length >= 4, true);
    S.state.daily = { day: '2026-01-01', items: p, i: 3, right: 2, graded: 3, ms: 5, from: 0, done: false }; S.state.days['2026-01-01'] = 1; const t = S.exportText(); S.reset(); S.importText(t); eq([S.state.daily.items.length, S.state.daily.i, S.state.days], [T.SIZE, 3, { '2026-01-01': 1 }]); eq(S.state.results.at(-1).leak, 'hopeless');
    S.importText(JSON.stringify({ v: 1, daily: { day: '2026-01-01', items: [{ g: '__proto__' }, { hand: 'x' }, { g: 'need', why: '<img src=x>' }] }, days: { x: 1, '2026-01-02': 1 }, results: [{ t: 1, topic: 'odds', src: 'drill', ok: false, leak: 'constructor' }] })); eq([S.state.daily.items, S.state.days, S.state.results[0].leak], [[{ why: 'img src=x', g: 'need' }], { '2026-01-02': 1 }, undefined]);
    // Two devices: streak days join, and an entry that an older version stripped does not win.
    const A1 = { v: 1, days: { '2026-01-01': 1 }, results: [{ t: 5, topic: 'odds', src: 'drill', ok: false, leak: 'price' }] }, B1 = { v: 1, days: { '2026-01-02': 1 }, results: [{ t: 5, topic: 'odds', src: 'drill', ok: false }] }; for (const [a, b] of [[A1, B1], [B1, A1]]) { S.reset(); S.importText(JSON.stringify(a)); S.merge(JSON.stringify(b)); eq([Object.keys(S.state.days).length, S.state.results.length, S.state.results[0].leak], [2, 1, 'price']); } S.reset();
  });
  group('Real hands: any table size, unknown cards never matter', () => {
    const r = E.rng(77); let n = 0; for (let t = 0; t < 40; t++) {
      const N = 2 + t % 5, base = E.shuffle(E.deck(), r).slice(0, 2 * N + 5), hero = 0, mk2 = seed => { const known = [...base.slice(0, 2), ...base.slice(2 * N)], free = E.shuffle(E.deck(known), E.rng(seed)), d = [...base.slice(0, 2)]; for (let i = 1; i < N; i++) d.push(free.pop(), free.pop()); return [...d, ...base.slice(2 * N)]; };
      const h = { real: 1, stacks: Array.from({ length: N }, () => 40 + Math.floor(r() * 400)), button: t % N, deck: mk2(1), styles: Array(N).fill('balanced'), hero, actions: [] }, g = new G.Hand(h);
      while (!g.done) { const l = g.legal(), u = r(); if (g.toAct === hero && n < 45) { n++; const an = A.analyze(h), an2 = A.analyze({ ...h, deck: mk2(2) }); assert(an.options.every(o => o.ev === undefined || isFinite(o.ev))); eq(an.accept, an2.accept, 'fillers change nothing'); eq(an.eq, an2.eq); }
        const a = l.canRaise && u < 0.25 ? R(Math.min(l.maxTo, l.minTo + Math.floor(r() * 12))) : l.canCheck ? K : u < 0.5 ? F : L; g.act(a); h.actions.push(a); }
      h.stop = h.actions.length; S.reset(); S.state.hands.push({ ...G.pack(h), t: 5, bad: 2 }); const x = S.exportText(); S.importText(x); eq([S.state.hands.length, S.state.hands[0].real, S.state.hands[0].stop, S.state.hands[0].bad], [1, 1, h.stop, 2]);
    } assert(n > 30); S.reset();
  });
})();
