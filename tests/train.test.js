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
})();
