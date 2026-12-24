(function () {
  const { group, assert, eq, near, throws } = PATests, E = PA.engine, C = E.cards, { Hand, settle } = PA.game;
  // Deck: hole cards for seats 0..n-1, then the board, then the rest.
  const deck = (holes, board) => { const d = [...holes.flatMap(h => C(h)), ...C(board)]; return [...d, ...E.deck(d)]; };
  const plain = n => E.shuffle(E.deck(), E.rng(n));
  const R = to => ({ type: 'raise', to }), F = { type: 'fold' }, K = { type: 'check' }, L = { type: 'call' };
  const run = (h, ...a) => { a.forEach(x => h.act(x)); return h; };

  group('Blinds and betting order', () => {
    const h = new Hand({ stacks: Array(6).fill(200), button: 0, deck: plain(1) }); eq(h.bet, [0, 1, 2, 0, 0, 0]); eq([0, 1, 2, 3, 4, 5].map(i => h.pos(i)), ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']); eq(h.toAct, 3);
    run(h, L, L, L, L, L); eq(h.toAct, 2, 'big blind option'); assert(h.legal().canCheck && h.legal().canRaise); run(h, K); eq([h.street, h.board.length, h.toAct, h.pot], [1, 3, 1, 12], 'small blind first after the flop');
    run(h, K, K, K, K, K); eq([h.street, h.toAct], [1, 0], 'button last'); run(h, K); eq([h.street, h.board.length], [2, 4]);
    const u = new Hand({ stacks: [200, 200], button: 0, deck: plain(2) }); eq([u.bet, u.toAct], [[1, 2], 0], 'heads-up: button is small blind and acts first preflop'); run(u, L, K); eq(u.toAct, 1, 'and last after the flop');
  });
  group('Minimum raises', () => {
    const h = new Hand({ stacks: Array(6).fill(200), button: 0, deck: plain(3) }); eq(h.legal().minTo, 4); throws(() => h.act(R(3))); throws(() => h.act(R(201))); throws(() => h.act(R(4.5))); throws(() => h.act(K)); run(h, R(6)); eq(h.legal().minTo, 10); run(h, R(20)); eq(h.legal().minTo, 34);
    run(h, F, F, F, F, L); eq([h.legal().minTo, h.pot], [2, 43]); run(h, R(10)); eq(h.legal().minTo, 20); throws(() => h.act({ type: 'bet' }));
  });
  group('A short all-in does not reopen the betting; two that add up to a full raise do', () => {
    // seats: 0 BTN, 1 SB, 2 BB, 3 UTG. Flop bets by SB.
    let h = new Hand({ stacks: [200, 200, 16, 200], button: 0, deck: plain(4) }); run(h, L, L, L, K); run(h, R(10)); eq(h.toAct, 2); run(h, R(14)); eq(h.legal(3).minTo, 24, 'next full raise is measured from 14'); run(h, L, L); eq(h.toAct, 1); assert(!h.legal().canRaise, 'bettor may only call or fold'); throws(() => h.act(R(40))); run(h, L); eq(h.street, 2);
    h = new Hand({ stacks: [200, 200, 16, 23], button: 0, deck: plain(4) }); run(h, L, L, L, K, R(10), R(14), R(21), L); eq(h.toAct, 1); assert(h.legal().canRaise, '10 to 21 is more than a full raise');
    h = new Hand({ stacks: [200, 200, 16, 23], button: 0, deck: plain(4) }); run(h, L, L, L, K, R(10), R(14), R(21), F); assert(!h.legal().canRaise && h.legal().call === 11, 'everyone else is all in, so there is nobody to raise');
    h = new Hand({ stacks: [200, 200, 16, 200], button: 0, deck: plain(4) }); run(h, L, L, L, K, R(10), R(14)); assert(h.legal().canRaise, 'a player who has not acted may raise');
  });
  group('Side pots by hand', () => {
    // A 40, B 100, C 160: main 120, side 120, 60 back to C
    let r = settle([40, 100, 160], [false, false, false], [9, 5, 1]); eq(r.won, [120, 120, 60]); eq(r.pots.map(p => p.amount), [120, 120]); eq(r.refund, { seat: 2, amount: 60 });
    eq(settle([40, 100, 160], [false, false, false], [1, 5, 9]).won, [0, 0, 300]); eq(settle([10, 20, 30, 40], [false, false, false, false], [4, 3, 2, 1]).won, [40, 30, 20, 10]);
    eq(settle([50, 50, 50], [true, false, false], [0, 7, 7], 0).won, [0, 75, 75]); eq(settle([5, 5, 5], [true, false, false], [0, 7, 7], 2).won, [0, 7, 8], 'odd chip goes to the first winner from the button');
    eq(settle([20, 60, 60, 30], [false, false, false, true], [9, 9, 3, 0]).won, [40, 130, 0, 0], 'split main pot, single winner of the side pot'); eq(settle([1, 2, 6], [true, true, false], [0, 0, 0]).won, [0, 0, 9]);
    const h = new Hand({ stacks: [40, 100, 160], button: 0, deck: deck(['AsAh', 'KsKh', 'QsQh'], '2c7d9h3s5d') }); run(h, R(40), R(100), L); assert(h.done); eq(h.stacks, [120, 120, 60]); eq(h.board.length, 5, 'board runs out');
    const s = new Hand({ stacks: [200, 200], button: 0, deck: deck(['2h3h', '9s9d'], 'TsJhQdKcAs') }); run(s, R(200), L); eq(s.stacks, [200, 200], 'board plays, split');
    const b = new Hand({ stacks: [200, 200, 1], button: 0, deck: deck(['7c2d', '8c3d', 'AsAh'], 'KsQh9d5c4s') }); run(b, F); assert(b.done, 'small blind already covers a 1-chip big blind'); eq(b.stacks, [200, 199, 2]);
    const q = new Hand({ stacks: [200, 200, 1], button: 0, deck: plain(6) }); eq(q.legal().call, 2, 'a short big blind does not lower the price to call');
  });
  group('Bots only see their own cards', () => {
    const r = E.rng(21);
    for (let t = 0; t < 400; t++) {
      const cfg = { stacks: Array(6).fill(200), button: t % 6, deck: E.shuffle(E.deck(), r) }, styles = Array.from({ length: 6 }, (_, i) => PA.bots.TABLE[(i + t) % 5]);
      PA.bots.play(cfg, styles, r, (h, i, mem) => {
        const seed = Math.floor(r() * 1e9), a = PA.bots.decide(styles[i], h, i, mem, E.rng(seed)); const hole = h.hole, run = h.runout, dk = h.deck;
        h.hole = hole.map((x, j) => j === i ? x : null); h.runout = null; h.deck = null; eq(PA.bots.decide(styles[i], h, i, mem, E.rng(seed)), a); h.hole = hole; h.runout = run; h.deck = dk; return false;
      });
    }
  });
  group('Bot recipes are valid probabilities, and styles really differ', () => {
    const r = E.rng(5), st = {};
    for (let t = 0; t < 9000; t++) {
      const styles = Array.from({ length: 6 }, (_, i) => PA.bots.TABLE[(i + t) % 5]), vp = new Set();
      PA.bots.play({ stacks: Array(6).fill(200), button: t % 6, deck: E.shuffle(E.deck(), r) }, styles, r, (h, i, mem) => {
        const p = PA.bots.policy(styles[i], PA.bots.context(h, i, mem))(Math.floor(r() * 1326)); near(p[0] + p[1] + p[2], 1, 1e-9); assert(p.every(x => x >= -1e-12), p.join());
        const s = st[styles[i]] = st[styles[i]] || { n: 0, vpip: 0, bets: 0, calls: 0 }, a = PA.bots.decide(styles[i], h, i, mem, E.rng(t * 31 + h.actions.length));
        if (h.street === 0 && !vp.has(i + 'n')) { vp.add(i + 'n'); s.n++; if (a.type === 'call' || a.type === 'raise') s.vpip++; } if (h.street) { if (a.type === 'raise') s.bets++; if (a.type === 'call') s.calls++; } return false;
      });
    }
    const v = k => st[k].vpip / st[k].n, ag = k => st[k].bets / st[k].calls; assert(v('tight') < v('solid') && v('solid') < v('aggressive') && v('tight') < 0.2 && v('passive') > 0.3, JSON.stringify(st)); assert(ag('passive') < 0.8 && ag('aggressive') > 2 * ag('passive') && ag('aggressive') > ag('balanced'), JSON.stringify(st));
  });
  group('Simulate 100,000 bot hands: chips conserved, no illegal actions, nothing stuck', () => {
    const [p, of] = PATests.part || [0, 1], hands = Math.ceil(100000 / of), r = E.rng(1000 + p), seen = { side: 0, split: 0, show: 0, short: 0 };
    for (let t = 0; t < hands; t++) {
      const n = t % 10 < 7 ? 6 : 2 + Math.floor(r() * 4), stacks = Array.from({ length: n }, () => r() < 0.5 ? 200 : 1 + Math.floor(r() * 300)), sum = stacks.reduce((a, b) => a + b), styles = stacks.map(() => PA.bots.TABLE[Math.floor(r() * 5)]);
      const { h } = PA.bots.play({ stacks, button: Math.floor(r() * n), deck: E.shuffle(E.deck(), r) }, styles, r, h => { if (h.stacks.some(x => x < 0) || h.pot + h.stacks.reduce((a, b) => a + b) !== sum) throw new Error('chips leaked mid-hand'); return false; });
      assert(h.done); eq(h.stacks.reduce((a, b) => a + b), sum, 'chips'); assert(h.stacks.every(x => x >= 0)); assert(h.result.won.every(Number.isInteger));
      if (h.result.pots.length > 1) seen.side++; if (h.result.pots.some(x => x.winners.length > 1)) seen.split++; if (h.result.showdown) seen.show++;
    }
    assert(seen.side > hands / 500 && seen.split > hands / 1000 && seen.show > hands / 10, 'coverage ' + JSON.stringify(seen)); return { hands };
  });
  group('Random legal actions (100,000 hands): side pots agree with a chip-by-chip payout', () => {
    // Independent payout: hand out each chip layer one chip at a time.
    const slow = (tot, fold, score) => { const n = tot.length, w = Array(n).fill(0); for (let c = 1; c <= Math.max(...tot); c++) { const inn = tot.map((x, i) => i).filter(i => tot[i] >= c), el = inn.filter(i => !fold[i]); const pool = el.length ? el : tot.map((x, i) => i).filter(i => !fold[i]); const b = Math.max(...pool.map(i => score[i])), win = pool.filter(i => score[i] === b); win.forEach(i => w[i] += inn.length / win.length); } return w; };
    const [p, of] = PATests.part || [0, 1], hands = Math.ceil(100000 / of), r = E.rng(5000 + p);
    for (let t = 0; t < hands; t++) {
      const n = 2 + Math.floor(r() * 5), stacks = Array.from({ length: n }, () => 1 + Math.floor(r() * (r() < 0.5 ? 12 : 120))), h = new Hand({ stacks, button: Math.floor(r() * n), deck: E.shuffle(E.deck(), r) }); let k = 0;
      while (!h.done) { assert(++k < 400, 'stuck'); const g = h.legal(), u = r(); assert(h.stacks[h.toAct] > 0 && !h.folded[h.toAct]); if (g.canRaise && u < 0.35) h.act(R(u < 0.1 ? g.maxTo : g.minTo + Math.floor(r() * (Math.min(g.maxTo, g.minTo + 20) - g.minTo + 1)))); else if (g.canCheck) h.act(K); else h.act(u < 0.55 ? F : L); }
      const w = slow(h.total, h.folded, h.result.score); h.result.won.forEach((x, i) => assert(Math.abs(x - w[i]) < n, `${h.total} ${h.folded} ${h.result.score}: ${h.result.won} vs ${w}`)); eq(h.stacks.reduce((a, b) => a + b), stacks.reduce((a, b) => a + b));
    }
    return { hands };
  });
})();
