// Poker Academy engine: cards, evaluator, odds, equity, ranges.
// PA.def keeps each module's source so app.js can rebuild it inside a Blob worker
// (fetch and importScripts do not work from file://).
var PA = globalThis.PA || (globalThis.PA = {
  src: [],
  def(name, factory) { PA.src.push([name, factory.toString()]); PA[name] = factory(PA); }
});

PA.def('engine', function () {
  // ---------- cards: 0..51, rank = c>>2 (0 = deuce, 12 = ace), suit = c&3 ----------
  const RANKS = '23456789TJQKA', SUITS = 'shdc', SYM = ['♠', '♥', '♦', '♣'];
  const RANK_NAME = ['deuce', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const plural = r => r === 4 ? 'sixes' : RANK_NAME[r] + 's';
  const rank = c => c >> 2, suit = c => c & 3;
  const str = c => RANKS[c >> 2] + SUITS[c & 3];
  function card(s) {
    const r = RANKS.indexOf(s[0]), u = SUITS.indexOf(s[1]);
    if (s.length !== 2 || r < 0 || u < 0) throw new Error('Bad card: ' + s);
    return r * 4 + u;
  }
  // "AsKh" or "As Kh" -> [cards]
  function cards(s) {
    const t = s.replace(/\s+/g, '');
    if (t.length % 2) throw new Error('Bad cards: ' + s);
    const out = [];
    for (let i = 0; i < t.length; i += 2) out.push(card(t.slice(i, i + 2)));
    if (new Set(out).size !== out.length) throw new Error('Duplicate card: ' + s);
    return out;
  }
  const strs = a => a.map(str).join('');

  // ---------- random ----------
  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const deck = (dead = []) => { const d = []; for (let c = 0; c < 52; c++) if (!dead.includes(c)) d.push(c); return d; };

  // ---------- evaluator (5 to 7 cards) ----------
  // Each suit is a 13-bit rank mask. Score = category<<26 | primary<<13 | kickers; bigger is better.
  const CAT = ['high card', 'pair', 'two pair', 'three of a kind', 'straight', 'flush', 'full house', 'four of a kind', 'straight flush'];
  const POP = new Uint8Array(8192), HI = new Uint16Array(8192), STR = new Uint8Array(8192);
  const TOP2 = new Uint16Array(8192), TOP3 = new Uint16Array(8192), TOP5 = new Uint16Array(8192);
  for (let m = 1; m < 8192; m++) {
    POP[m] = POP[m >> 1] + (m & 1);
    HI[m] = 1 << (31 - Math.clz32(m));
    let rest = m, acc = 0;
    for (let k = 1; k <= 5 && rest; k++) {
      const h = 1 << (31 - Math.clz32(rest)); acc |= h; rest ^= h;
      if (k <= 2) TOP2[m] = acc;
      if (k <= 3) TOP3[m] = acc;
      TOP5[m] = acc;
    }
    for (let h = 12; h >= 4 && !STR[m]; h--) if (((m >> (h - 4)) & 31) === 31) STR[m] = h;
    if (!STR[m] && (m & 0x100F) === 0x100F) STR[m] = 3; // wheel: five high
  }
  function evalMasks(a, b, c, d) {
    const f = POP[a] >= 5 ? a : POP[b] >= 5 ? b : POP[c] >= 5 ? c : POP[d] >= 5 ? d : 0;
    // With at most 7 cards a flush rules out quads and full houses.
    if (f) return STR[f] ? (8 << 26) | STR[f] : (5 << 26) | TOP5[f];
    const all = a | b | c | d;
    const multi = (a & b) | (c & d) | ((a | b) & (c | d));
    if (!multi) return STR[all] ? (4 << 26) | STR[all] : TOP5[all];
    const quads = a & b & c & d;
    if (quads) return (7 << 26) | (quads << 13) | HI[all ^ quads];
    const trips = ((a & b) | (c & d)) & ((a & c) | (b & d));
    if (trips) {
      const t = HI[trips], rest = multi ^ t;
      if (rest) return (6 << 26) | (t << 13) | HI[rest];
      if (STR[all]) return (4 << 26) | STR[all];
      return (3 << 26) | (t << 13) | TOP2[all ^ t];
    }
    if (STR[all]) return (4 << 26) | STR[all];
    const p = HI[multi], q = HI[multi ^ p];
    if (q) return (2 << 26) | ((p | q) << 13) | HI[all ^ p ^ q];
    return (1 << 26) | (p << 13) | TOP3[all ^ p];
  }
  const M = new Int32Array(4);
  function evaluate(a, b) { // evaluate(cards) or evaluate(hole, board)
    M[0] = M[1] = M[2] = M[3] = 0;
    for (const c of a) M[c & 3] |= 1 << (c >> 2);
    if (b) for (const c of b) M[c & 3] |= 1 << (c >> 2);
    return evalMasks(M[0], M[1], M[2], M[3]);
  }
  const category = score => score >> 26;
  function describe(score) {
    const cat = score >> 26, prim = (score >> 13) & 8191, low = score & 8191;
    const top = m => 31 - Math.clz32(m);
    switch (cat) {
      case 8: return low === 12 ? 'royal flush' : `straight flush, ${RANK_NAME[low]} high`;
      case 7: return `four ${plural(top(prim))}`;
      case 6: return `full house, ${plural(top(prim))} full of ${plural(top(low))}`;
      case 5: return `flush, ${RANK_NAME[top(low)]} high`;
      case 4: return `straight, ${RANK_NAME[low]} high`;
      case 3: return `three ${plural(top(prim))}`;
      case 2: return `two pair, ${plural(top(prim))} and ${plural(top(prim ^ HI[prim]))}`;
      case 1: return `pair of ${plural(top(prim))}`;
      default: return `${RANK_NAME[top(low)]} high`;
    }
  }

  const describeA = s => describe(s).replace(/^(?=pair|straight|flush|full|royal)/, 'a ').replace(/^(?=(ace|eight) high)/, 'an ').replace(/^(?=\w+ high)(?!an )/, 'a '); // for use after "has"

  // ---------- odds and EV. `pot` always means everything in the middle before you act ----------
  const odds = {
    need: (pot, call) => call / (pot + call),                         // equity needed to call
    evCall: (pot, call, eq) => eq * (pot + call) - call,
    bluffNeed: (pot, bet) => bet / (pot + bet),                       // folds a zero-equity bluff needs
    mdf: (pot, bet) => pot / (pot + bet),                             // pot = pot before the bet
    evBet: (pot, bet, fold, eqCalled) => fold * pot + (1 - fold) * (eqCalled * (pot + 2 * bet) - bet),
    impliedExtra: (pot, call, eq) => Math.max(0, call * (1 - eq) / eq - pot), // extra win needed when you hit
    hitNext: (outs, unseen) => outs / unseen,
    hitByRiver: outs => 1 - ((47 - outs) / 47) * ((46 - outs) / 46)
  };

  // ---------- outs ----------
  // Cards that complete a straight or better using at least one hole card. Every card is counted once.
  function drawOuts(hole, board) {
    const cur = category(evaluate(hole, board)), out = { flush: [], straight: [], boat: [], all: [] };
    for (const c of deck([...hole, ...board])) {
      const b2 = [...board, c], s = evaluate(hole, b2), cat = category(s);
      if (cat < 4 || cat <= cur || s <= evaluate(b2)) continue;
      out.all.push(c);
      const flush = cat === 5 || cat === 8;
      if (flush) out.flush.push(c);
      if (cat === 6 || cat === 7) out.boat.push(c);
      // A card can complete both draws; list it under both but once in `all`.
      if (cat === 4 || cat === 8 || (flush && STR[rankMask([...hole, ...b2])] && STR[rankMask([...hole, ...b2])] !== STR[rankMask(b2)])) out.straight.push(c);
    }
    return out;
  }
  const rankMask = cs => cs.reduce((m, c) => m | 1 << (c >> 2), 0);
  // Cards that put `hole` strictly ahead of a known hand on the next street.
  function outsVs(hole, vill, board) {
    const win = [], tie = [];
    for (const c of deck([...hole, ...vill, ...board])) {
      const b2 = [...board, c], d = evaluate(hole, b2) - evaluate(vill, b2);
      if (d > 0) win.push(c); else if (d === 0) tie.push(c);
    }
    return { win, tie };
  }

  // ---------- 1326 combos and 169 classes ----------
  const C1 = new Uint8Array(1326), C2 = new Uint8Array(1326), IDX = new Int16Array(52 * 52);
  { let k = 0; for (let a = 51; a > 0; a--) for (let b = a - 1; b >= 0; b--) { C1[k] = a; C2[k] = b; IDX[a * 52 + b] = IDX[b * 52 + a] = k++; } }
  const comboIndex = (a, b) => IDX[a * 52 + b];
  function classOf(a, b) {
    let x = a >> 2, y = b >> 2; if (x < y) [x, y] = [y, x];
    return RANKS[x] + RANKS[y] + (x === y ? '' : (a & 3) === (b & 3) ? 's' : 'o');
  }
  const CLASSES = [];
  for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) // 13x13 grid order: suited above the diagonal
    CLASSES.push(i === j ? RANKS[i] + RANKS[i] : i > j ? RANKS[i] + RANKS[j] + 's' : RANKS[j] + RANKS[i] + 'o');
  const COMBO_CLASS = Array.from({ length: 1326 }, (_, k) => classOf(C1[k], C2[k]));
  const CLASS_COMBOS = {};
  COMBO_CLASS.forEach((c, k) => (CLASS_COMBOS[c] = CLASS_COMBOS[c] || []).push(k));

  // ---------- range parser ----------
  // Grammar, comma separated: AA, 77+, 99-66, AKs, AQo, AK, ATs+ (kicker climbs, top card fixed),
  // A5s-A2s, 87s-54s (same gap), AhKh, random.
  function parseRange(text) {
    const combos = new Set();
    const add = (hi, lo, t) => {
      if (hi === lo) return CLASS_COMBOS[RANKS[hi] + RANKS[hi]].forEach(k => combos.add(k));
      for (const x of t ? [t] : ['s', 'o']) CLASS_COMBOS[RANKS[hi] + RANKS[lo] + x].forEach(k => combos.add(k));
    };
    const one = (s, whole) => {
      const m = /^([2-9TJQKA])([2-9TJQKA])([so]?)$/.exec(s);
      if (!m) throw new Error(`Cannot read "${whole}" in range`);
      let hi = RANKS.indexOf(m[1]), lo = RANKS.indexOf(m[2]);
      if (hi < lo) [hi, lo] = [lo, hi];
      if (hi === lo && m[3]) throw new Error(`A pair cannot be suited or offsuit: "${whole}"`);
      return { hi, lo, t: m[3] };
    };
    for (const raw of text.split(',')) {
      const tok = raw.trim();
      if (!tok) continue;
      if (/^(random|any two)$/i.test(tok)) { for (let k = 0; k < 1326; k++) combos.add(k); continue; }
      if (/^[2-9TJQKA][shdc][2-9TJQKA][shdc]$/.test(tok)) { const [a, b] = cards(tok); combos.add(comboIndex(a, b)); continue; }
      if (tok.endsWith('+')) {
        const h = one(tok.slice(0, -1), tok);
        if (h.hi === h.lo) for (let r = h.hi; r < 13; r++) add(r, r);
        else for (let r = h.lo; r < h.hi; r++) add(h.hi, r, h.t);
      } else if (tok.includes('-')) {
        const parts = tok.split('-');
        if (parts.length !== 2) throw new Error(`Cannot read "${tok}" in range`);
        let a = one(parts[0].trim(), tok), b = one(parts[1].trim(), tok);
        if (a.t !== b.t) throw new Error(`Both ends must match in "${tok}"`);
        if (a.hi < b.hi || (a.hi === b.hi && a.lo < b.lo)) [a, b] = [b, a];
        if (a.hi === a.lo && b.hi === b.lo) for (let r = b.hi; r <= a.hi; r++) add(r, r);
        else if (a.hi === a.lo || b.hi === b.lo) throw new Error(`Cannot mix pairs and non-pairs in "${tok}"`);
        else if (a.hi === b.hi) for (let r = b.lo; r <= a.lo; r++) add(a.hi, r, a.t);
        else if (a.hi - a.lo === b.hi - b.lo) for (let d = 0; d <= a.hi - b.hi; d++) add(b.hi + d, b.lo + d, a.t);
        else throw new Error(`The two ends of "${tok}" need the same high card or the same gap`);
      } else { const h = one(tok, tok); add(h.hi, h.lo, h.t); }
    }
    return [...combos].sort((a, b) => a - b);
  }
  const classesIn = text => new Set(parseRange(text).map(k => COMBO_CLASS[k]));
  const live = (combos, dead) => combos.filter(k => !dead.includes(C1[k]) && !dead.includes(C2[k]));

  // ---------- equity: win plus half (or 1/n) of ties ----------
  // Exact hand against hand, any board size.
  function equityExact(h1, h2, board = []) {
    const d = deck([...h1, ...h2, ...board]), need = 5 - board.length, n = d.length;
    const A = [0, 0, 0, 0], B = [0, 0, 0, 0];
    for (const c of [...h1, ...board]) A[c & 3] |= 1 << (c >> 2);
    for (const c of [...h2, ...board]) B[c & 3] |= 1 << (c >> 2);
    let win = 0, tie = 0, total = 0;
    (function rec(start, left, r0, r1, r2, r3) {
      if (!left) {
        const x = evalMasks(A[0] | r0, A[1] | r1, A[2] | r2, A[3] | r3), y = evalMasks(B[0] | r0, B[1] | r1, B[2] | r2, B[3] | r3);
        total++; if (x > y) win++; else if (x === y) tie++;
        return;
      }
      for (let i = start; i <= n - left; i++) {
        const c = d[i], bit = 1 << (c >> 2), s = c & 3;
        rec(i + 1, left - 1, s === 0 ? r0 | bit : r0, s === 1 ? r1 | bit : r1, s === 2 ? r2 | bit : r2, s === 3 ? r3 | bit : r3);
      }
    })(0, need, 0, 0, 0, 0);
    return { eq: (win + tie / 2) / total, win: win / total, tie: tie / total, total };
  }
  // Exact equity of `hole` against every combo with weight > 0. Needs 3+ board cards.
  function comboEquities(hole, board, W) {
    const dead = [...hole, ...board], d = deck(dead), ks = [];
    for (let k = 0; k < 1326; k++) if (W[k] > 0 && !dead.includes(C1[k]) && !dead.includes(C2[k])) ks.push(k);
    const sum = new Float64Array(1326), cnt = new Float64Array(1326), base = [0, 0, 0, 0];
    for (const c of board) base[c & 3] |= 1 << (c >> 2);
    const run = extra => {
      const b = base.slice(); let x = 0, y = 0;
      for (const c of extra) b[c & 3] |= 1 << (c >> 2);
      const h = b.slice(); for (const c of hole) h[c & 3] |= 1 << (c >> 2);
      const hs = evalMasks(h[0], h[1], h[2], h[3]);
      for (const k of ks) {
        x = C1[k]; y = C2[k];
        if (extra.includes(x) || extra.includes(y)) continue;
        M[0] = b[0]; M[1] = b[1]; M[2] = b[2]; M[3] = b[3];
        M[x & 3] |= 1 << (x >> 2); M[y & 3] |= 1 << (y >> 2);
        const vs = evalMasks(M[0], M[1], M[2], M[3]);
        cnt[k]++; if (hs > vs) sum[k]++; else if (hs === vs) sum[k] += 0.5;
      }
    };
    const left = 5 - board.length;
    if (left === 0) run([]);
    else if (left === 1) for (const c of d) run([c]);
    else if (left === 2) for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) run([d[i], d[j]]);
    else throw new Error('comboEquities needs a flop');
    for (const k of ks) sum[k] /= cnt[k];
    return { eq: sum, ks };
  }
  function sampler(W) { // weighted combo picker
    const ks = [], cum = []; let t = 0;
    for (let k = 0; k < 1326; k++) if (W[k] > 0) { t += W[k]; ks.push(k); cum.push(t); }
    if (!ks.length) throw new Error('Empty range');
    return rnd => { const x = rnd() * t; let lo = 0, hi = ks.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] > x) hi = m; else lo = m + 1; } return ks[lo]; };
  }
  // Monte Carlo against any number of weighted ranges. `err` is the 95% margin.
  function equityMC(hole, ranges, board = [], n = 20000, rnd = Math.random) {
    const pick = ranges.map(sampler), dead0 = new Uint8Array(52); let sum = 0, sq = 0, done = 0, tries = 0;
    for (const c of [...hole, ...board]) dead0[c] = 1;
    while (done < n) {
      if (++tries > n * 200) throw new Error('Ranges conflict with the known cards');
      const dead = dead0.slice(), vs = []; let ok = true;
      for (const p of pick) { const k = p(rnd), a = C1[k], b = C2[k]; if (dead[a] || dead[b]) { ok = false; break; } dead[a] = dead[b] = 1; vs.push([a, b]); }
      if (!ok) continue; // redraw every hand so the joint distribution stays right
      const b = board.slice();
      while (b.length < 5) { const c = Math.floor(rnd() * 52); if (!dead[c]) { dead[c] = 1; b.push(c); } }
      const hs = evaluate(hole, b); let ties = 1, lose = false;
      for (const v of vs) { const s = evaluate(v, b); if (s > hs) { lose = true; break; } if (s === hs) ties++; }
      const x = lose ? 0 : 1 / ties; sum += x; sq += x * x; done++;
    }
    const eq = sum / n;
    return { eq, err: 1.96 * Math.sqrt(Math.max(0, sq / n - eq * eq) / n), n };
  }
  const weights = combos => { const W = new Float64Array(1326); for (const k of combos) W[k] = 1; return W; };
  // Hand against a range: exact from the flop on, simulated before it.
  function equityVsRange(hole, combos, board = [], n = 20000, rnd = Math.random) {
    const W = weights(live(combos, [...hole, ...board]));
    if (board.length < 3) return { ...equityMC(hole, [W], board, n, rnd), exact: false };
    const { eq, ks } = comboEquities(hole, board, W);
    if (!ks.length) throw new Error('Empty range');
    return { eq: ks.reduce((s, k) => s + eq[k], 0) / ks.length, err: 0, exact: true, n: ks.length };
  }

  // ---------- hand reading: how strong is this hole hand on this board ----------
  const TIER = ['nothing', 'weak pair', 'middle pair', 'top pair, weak kicker', 'strong top pair or overpair', 'two pair', 'trips or set', 'straight or flush', 'full house or better'];
  const DRAW = ['no draw', 'gutshot', 'flush draw or open-ender', 'flush draw plus straight draw'];
  function classify(a, b, board) {
    const s = evaluate([a, b], board), bs = evaluate(board), cat = s >> 26, bcat = bs >> 26;
    const x = Math.max(a >> 2, b >> 2), y = Math.min(a >> 2, b >> 2), bm = rankMask(board);
    const hitX = bm >> x & 1, hitY = bm >> y & 1;
    const top = HI[bm], second = HI[bm ^ top];
    const pairTier = () => {
      if (x === y) return hitX ? 1 : (1 << x) > top ? 4 : (1 << x) > second ? 2 : 1;
      const hit = hitX ? x : hitY ? y : -1;
      if (hit < 0) return 0;
      const kicker = hit === x ? y : x;
      return (1 << hit) === top ? (kicker >= 9 ? 4 : 3) : (1 << hit) === second ? 2 : 1;
    };
    let tier = 0;
    if (board.length === 5 && s === bs) tier = bcat >= 4 ? 2 : 0; // playing the board
    else if (cat >= 6) tier = bcat >= 6 ? 3 : 8;
    else if (cat >= 4) {
      const n = Math.max(...[0, 1, 2, 3].map(u => board.filter(c => (c & 3) === u).length));
      const fs = [0, 1, 2, 3].find(u => board.filter(c => (c & 3) === u).length >= 4);
      const best = cat === 5 && n >= 4 ? Math.max(...[a, b].filter(c => (c & 3) === fs).map(c => c >> 2), -1) : 12;
      tier = bcat >= 4 ? 5 : best < 10 ? 5 : 7;
    } else if (cat === 3) tier = bcat === 3 ? 0 : 6;
    else if (cat === 2) {
      const bp = (bs >> 13) & 8191;
      if (bcat === 0) tier = 5;
      else if (bcat === 1) tier = x !== y && [x, y].every(r => (s >> 13) >> r & 1) ? 5 : pairTier(); // a pair below the board pair can be counterfeited
      else tier = ((s >> 13) & 8191) === bp ? 0 : pairTier();
    } else if (cat === 1) tier = bcat === 1 ? 0 : pairTier();
    let draw = 0;
    if (board.length < 5 && cat < 5) {
      const fd = [0, 1, 2, 3].some(u => { const n = board.filter(c => (c & 3) === u).length, h = ((a & 3) === u) + ((b & 3) === u); return h && n + h === 4; });
      let sd = 0;
      if (cat < 4) { const m = bm | 1 << x | 1 << y; for (let r = 0; r < 13; r++) if (STR[m | 1 << r] && STR[m | 1 << r] !== STR[bm | 1 << r]) sd++; }
      draw = fd && sd ? 3 : fd || sd >= 2 ? 2 : sd ? 1 : 0;
    }
    return { tier, draw, score: s };
  }

  return {
    RANKS, SUITS, SYM, RANK_NAME, rank, suit, str, card, cards, strs, rng, shuffle, deck, CAT, evalMasks, evaluate, category, describe, describeA, odds,
    drawOuts, outsVs, C1, C2, comboIndex, classOf, CLASSES, COMBO_CLASS, CLASS_COMBOS, parseRange, classesIn, live, weights,
    equityExact, comboEquities, equityMC, equityVsRange, sampler, classify, TIER, DRAW
  };
});
