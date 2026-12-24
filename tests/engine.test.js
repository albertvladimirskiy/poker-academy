(function () {
  const { group, assert, eq, near, throws } = PATests, E = PA.engine, C = E.cards;
  const ev = s => E.evaluate(C(s)), cat = s => E.category(ev(s));

  // Naive evaluator, written separately: count ranks, sort, compare lists.
  function naive5(cs) {
    const r = cs.map(c => (c >> 2) + 2).sort((a, b) => b - a), fl = cs.every(c => (c & 3) === (cs[0] & 3));
    const n = {}; r.forEach(x => n[x] = (n[x] || 0) + 1);
    const g = Object.keys(n).map(Number).sort((a, b) => n[b] - n[a] || b - a), sh = g.map(x => n[x]).join('');
    let st = sh === '11111' && r[0] - r[4] === 4 ? r[0] : 0;
    if (r.join() === '14,5,4,3,2') st = 5;
    const c = st && fl ? 8 : sh === '41' ? 7 : sh === '32' ? 6 : fl ? 5 : st ? 4 : sh === '311' ? 3 : sh === '221' ? 2 : sh === '2111' ? 1 : 0;
    return [c, ...(st ? [st] : g)];
  }
  const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  function naive7(cs) { let best = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const v = naive5(cs.filter((_, k) => k !== i && k !== j)); if (!best || cmp(v, best) > 0) best = v; } return best; }

  group('5-card category counts over all 2,598,960 hands', () => {
    const n = Array(9).fill(0);
    for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) {
      const m = [0, 0, 0, 0]; m[a & 3] |= 1 << (a >> 2); m[b & 3] |= 1 << (b >> 2); m[c & 3] |= 1 << (c >> 2); m[d & 3] |= 1 << (d >> 2); m[e & 3] |= 1 << (e >> 2);
      n[E.evalMasks(m[0], m[1], m[2], m[3]) >> 26]++;
    }
    eq(n, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  });
  group('7-card evaluator matches a separate naive evaluator (order of 12,000 random pairs)', () => {
    const [part, of] = PATests.part || [0, 1], r = E.rng(11 + part);
    for (let i = 0; i < 12000 / of; i++) {
      const d = E.shuffle(E.deck(), r), x = d.slice(0, 7), y = [...d.slice(0, 5), d[7], d[8]];
      const a = Math.sign(E.evaluate(x) - E.evaluate(y)), nx = naive7(x), b = Math.sign(cmp(nx, naive7(y)));
      assert(a === b && E.category(E.evaluate(x)) === nx[0], `${E.strs(x)} vs ${E.strs(y)}`);
    }
  });
  group('Exact preflop equities (published values)', () => {
    for (const [a, b, want] of [['AsAh', 'KdKc', 81.26], ['AsKs', 'QdQh', 46.21], ['AsKd', '2h2c', 46.96], ['AsKd', 'AhQc', 74.02]]) {
      const r = E.equityExact(C(a), C(b)); eq(r.total, 1712304, 'boards'); near(r.eq * 100, want, 0.01, `${a} vs ${b}`);
    }
  });
  group('Evaluator edge cases', () => {
    eq(cat('As2h3d4c5s'), 4, 'wheel'); assert(ev('As2h3d4c5s') < ev('2h3d4c5s6s'), 'wheel is the lowest straight');
    eq(cat('QsKhAd2c3s'), 0, 'no wrap QKA23'); eq(cat('KhAd2c3s4s'), 0, 'no wrap KA234'); eq(cat('JsQsKsAs2s'), 5, 'suited wrap is only a flush');
    eq(cat('As2s3s4s5s'), 8, 'steel wheel'); eq(cat('TsJsQsKsAs'), 8); eq(E.describe(ev('TsJsQsKsAs')), 'royal flush');
    const b = C('TsJhQdKcAs'); eq(E.evaluate(C('2h3h'), b), E.evaluate(C('9s9d'), b), 'board plays');
    const k = C('Kh8d5s3c2h'); assert(E.evaluate(C('KsQd'), k) > E.evaluate(C('KdJc'), k), 'kicker');
    eq(E.evaluate(C('AsKd'), C('AhKhQsJd9c')), E.evaluate(C('AdKc'), C('AhKhQsJd9c')), 'same hand ties');
    eq(E.evaluate(C('As3d'), C('AhKhQsJd9c')), E.evaluate(C('Ad2c'), C('AhKhQsJd9c')), 'low kicker does not play');
    eq(E.describe(ev('KsKhKd7s7h7d2c')), 'full house, kings full of sevens', 'two trips');
    assert(ev('AsAhKdKc2s2h3d') > ev('AsAhKdKc2s2hTd') === false, 'three pairs keep the best kicker');
    eq(ev('AsAhKdKcQsQh3d') , ev('AsAhKdKcQs3h4d'), 'third pair only counts as a kicker');
    const cf = C('KsKd9h9c2d'); assert(E.evaluate(C('3s3h'), cf) < E.evaluate(C('As4h'), cf), 'counterfeited two pair loses to ace kicker');
    eq(cat('AsAhAdAcKsKhKd'), 7); eq(cat('2s4s6s8sTs3h5h'), 5, 'flush beats straight');
    throws(() => C('AsAs'), 'duplicate card'); throws(() => C('1s'), 'bad card');
  });
  group('Outs count each card once', () => {
    const n = (h, b) => E.drawOuts(C(h), C(b)).all.length;
    eq(n('9h8h', '7h6hKs'), 15, 'flush draw plus open-ender'); eq(n('AhKh', '9h4h2s'), 9, 'flush draw'); eq(n('9h8d', '7s6cKs'), 8, 'open-ender');
    eq(n('9h8d', '6s5cKs'), 4, 'gutshot'); eq(n('AhKh', 'QhJh2s'), 12, 'flush draw plus gutshot'); eq(n('9h7d', 'Js8c5s'), 8, 'double gutshot (6s and tens)');
    eq(n('7s7h', '7dKc2h'), 7, 'set to boat or quads on the turn'); eq(n('AhKd', 'Qs7c2d'), 0, 'no draw');
    eq(n('2c3d', '9h8h7h6s'), 0, 'draws that sit on the board alone are not yours');
    eq(E.outsVs(C('AhKh'), C('QsQd'), C('Qh7h2c')).win.length, 8, 'flush draw against a set: nine hearts less the 2h, which pairs the board');
    eq(E.outsVs(C('AsKd'), C('QhQc'), C('9h7c2d')).win.length, 6, 'two overcards');
  });
  group('Pot odds and EV by hand', () => {
    const o = E.odds; near(o.need(150, 50), 0.25, 1e-12); near(o.need(200, 100), 1 / 3, 1e-12); near(o.evCall(150, 50, 0.3), 10, 1e-9);
    near(o.bluffNeed(100, 50), 1 / 3, 1e-12); near(o.mdf(100, 50), 2 / 3, 1e-12); near(o.evBet(100, 100, 0.5, 0), 0, 1e-9); near(o.evBet(100, 50, 0, 0.75), 100, 1e-9);
    near(o.hitByRiver(9) * 100, 34.97, 0.005); near(o.hitByRiver(8) * 100, 31.45, 0.005); near(o.hitByRiver(15) * 100, 54.12, 0.005); near(o.hitNext(9, 47) * 100, 19.15, 0.005);
    near(o.impliedExtra(100, 50, 0.2), 100, 1e-9, '4 x 50 = 200, less the 100 already there');
  });
  group('Range parser', () => {
    const n = t => E.parseRange(t).length;
    eq(n('AA'), 6); eq(n('AKs'), 4); eq(n('AKo'), 12); eq(n('AK'), 16); eq(n('22+'), 78); eq(n('QQ+, AK'), 34); eq(n('ATs+'), 16); eq(n('99-66'), 24); eq(n('A5s-A2s'), 16);
    eq(n('87s-54s'), 16); eq(n('AhKh'), 1); eq(n('random'), 1326); eq(n('AA, AA'), 6, 'no double count'); eq(n('KAs'), 4, 'order does not matter');
    eq([...E.classesIn('76s+')], ['76s']); eq(E.CLASSES.length, 169); eq(new Set(E.CLASSES).size, 169); eq(n(''), 0);
    eq(E.live(E.parseRange('AA'), C('As')).length, 3, 'blocker'); eq(E.live(E.parseRange('AK'), C('As')).length, 12);
    for (const bad of ['AAs', 'AX', 'A', '77-A5s', 'AKs-QJo', 'A5s-K3s', 'hello', '1010+']) throws(() => E.parseRange(bad), bad);
  });
  group('Range equity: exact agrees with brute force, simulation within its margin', () => {
    const h = C('AhKh'), b = C('Qh7h2c'), R = E.live(E.parseRange('QQ, AQo, JTs'), [...h, ...b]);
    const slow = R.reduce((s, k) => s + E.equityExact(h, [E.C1[k], E.C2[k]], b).eq, 0) / R.length, fast = E.equityVsRange(h, R, b);
    near(fast.eq, slow, 1e-12); assert(fast.exact);
    const mc = E.equityMC(h, [E.weights(R)], b, 40000, E.rng(5)); near(mc.eq, slow, mc.err * 2);
    near(E.equityMC(C('AsAh'), [E.weights(E.parseRange('random'))], [], 60000, E.rng(3)).eq, 0.852, 0.006, 'AA against a random hand is about 85.2%');
    near(E.equityMC(C('AsAh'), [1, 2, 3, 4, 5].map(() => E.weights(E.parseRange('random'))), [], 60000, E.rng(3)).eq, 0.492, 0.008, 'AA against five random hands is about 49%');
  });
  group('Hand reading tiers', () => {
    const t = (h, b) => { const [x, y] = C(h), r = E.classify(x, y, C(b)); return [r.tier, r.draw]; };
    eq(t('AhKd', 'Ks7c2d'), [4, 0]); eq(t('Kh5d', 'Ks7c2d'), [3, 0]); eq(t('7h5d', 'Ks7c2d'), [2, 0]); eq(t('AhAd', 'Ks7c2d'), [4, 0]); eq(t('TsTd', 'Ks7c2d'), [2, 0]);
    eq(t('7h7d', 'Ks7c2d'), [6, 0]); eq(t('Kh7d', 'Ks7c2d'), [5, 0]); eq(t('9h8h', '7h6hKs'), [0, 3]); eq(t('AhQd', 'Ks7c7d'), [0, 0]); eq(t('AhKd', 'Ks7c7d'), [4, 0]);
    eq(t('2c3d', 'TsJhQdKcAs'), [2, 0]); eq(t('Ah2h', '9h8h7h6hKs'), [7, 0]); eq(t('Ad2h', '9h8h7h6hKs'), [5, 0]);
  });
  group('7-card category counts over all 133,784,560 hands', () => {
    // Published frequencies. Suit masks are built up the loop to keep this quick.
    const n = new Float64Array(9), B = Array.from({ length: 52 }, (_, c) => [0, 1, 2, 3].map(s => (c & 3) === s ? 1 << (c >> 2) : 0));
    const part = PATests.part || [0, 1]; let i = 0; // [index, of]: run.js splits this over threads
    (function rec(start, left, a, b, c, d, top) {
      for (let x = start; x <= 52 - left; x++) {
        if (top && i++ % part[1] !== part[0]) continue;
        const m = B[x], p = a | m[0], q = b | m[1], r = c | m[2], s = d | m[3];
        if (left === 1) n[E.evalMasks(p, q, r, s) >> 26]++; else rec(x + 1, left - 1, p, q, r, s, false);
      }
    })(0, 7, 0, 0, 0, 0, true);
    if (part[1] > 1) return { counts: [...n] };
    eq([...n], [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584]);
  });
})();
