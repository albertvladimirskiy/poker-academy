// Bot players. Each style is a public recipe: preflop ranges plus the chance of betting, calling or raising with
// each strength of hand. Bots sample from the recipe; the coach uses the same recipe with Bayes' rule to track ranges.
// Bots only ever read their own two cards and public information.
PA.def('bots', function (PA) {
  const E = PA.engine, Ch = PA.charts, POS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
  // `float` = extra chance of continuing with nothing but an ace or a card above the board.
  // Postflop tables are indexed by hand tier (see engine TIER) and draw (see engine DRAW).
  const STYLES = {
    tight: { name: 'Tight', about: 'Plays few hands and rarely bluffs.', float: 0.06, sizes: [0.5, 0.66],
      open: { UTG: '88+, AJs+, KQs, AQo+', HJ: '77+, ATs+, KQs, AQo+', CO: '66+, ATs+, KJs+, QJs, AJo+, KQo', BTN: '44+, A8s+, KTs+, QTs+, JTs, ATo+, KJo+', SB: '55+, A9s+, KTs+, QJs, ATo+, KQo', BB: 'TT+, AQs+, AKo' },
      limp: '', limpBB: '', three: 'QQ+, AKs, AKo', call: 'JJ-77, AQs-ATs, KQs, AQo', callBB: 'JJ-44, AQs-A8s, KQs-KTs, QJs, JTs, AQo-AJo, KQo', four: 'KK+', call3: 'QQ-JJ, AKs, AKo, AQs', jam: 'AA', call4: 'KK',
      bet: [.05, .12, .3, .6, .85, .9, .9, .9, .9], cbet: .45, drawBet: [0, .1, .3, .5], cont: [.02, .3, .58, .8, .95, 1, 1, 1, 1], drawCont: [0, .15, .6, .9], raise: [0, 0, 0, .02, .08, .35, .5, .55, .7], drawRaise: [0, 0, .03, .1] },
    passive: { name: 'Loose-passive', about: 'Plays many hands, calls too much and rarely raises.', float: 0.4, sizes: [0.4, 0.5],
      open: { UTG: 'TT+, AQs+, AKo', HJ: 'TT+, AQs+, AKo', CO: '99+, AJs+, AQo+', BTN: '99+, AJs+, KQs, AQo+', SB: '99+, AJs+, AQo+', BB: 'JJ+, AQs+, AKo' },
      limp: '22+, A2s+, K5s+, Q7s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A5o+, K9o+, Q9o+, J9o+, T9o, 98o', limpBB: '', three: 'KK+', call: 'QQ-22, A2s+, K8s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, ATo+, KTo+, QTo+, JTo', callBB: 'QQ-22, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o',
      four: 'AA', call3: 'KK-66, ATs+, KTs+, QTs+, JTs, AJo+, KQo', jam: 'AA', call4: 'KK-JJ, AKs, AKo, AQs',
      bet: [.04, .08, .15, .3, .45, .6, .65, .7, .75], cbet: .2, drawBet: [0, .03, .08, .15], cont: [.12, .75, .9, .97, 1, 1, 1, 1, 1], drawCont: [0, .65, .95, 1], raise: [0, 0, 0, .01, .04, .15, .25, .35, .5], drawRaise: [0, 0, 0, .02] },
    aggressive: { name: 'Loose-aggressive', about: 'Bets and raises a lot, with plenty of bluffs.', float: 0.45, sizes: [0.66, 1],
      open: { UTG: '22+, A2s+, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 76s, 65s, 54s, A9o+, KTo+, QJo', HJ: '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo', CO: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 97s+, 86s+, 75s+, 64s+, 54s, A5o+, K9o+, Q9o+, J9o+, T9o',
        BTN: '22+, A2s+, K2s+, Q2s+, J4s+, T6s+, 95s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o+, K5o+, Q7o+, J8o+, T8o+, 98o, 87o', SB: '22+, A2s+, K2s+, Q2s+, J5s+, T6s+, 95s+, 85s+, 74s+, 64s+, 53s+, A2o+, K6o+, Q8o+, J8o+, T8o+, 98o', BB: '22+, A2s+, K9s+, Q9s+, J9s+, T9s, A9o+, KJo+' },
      limp: '', limpBB: '', three: '99+, ATs+, A5s-A2s, KTs+, QTs+, JTs, T9s, 98s, AJo+, KQo', call: '88-22, A9s-A6s, K9s, Q9s, J9s, T8s, 87s, 76s, 65s, ATo, KJo, QJo', callBB: '88-22, A9s-A6s, K9s-K2s, Q9s-Q5s, J9s-J7s, T8s-T7s, 97s, 87s, 86s, 76s, 75s, 65s, 54s, ATo-A2o, KJo-K8o, QJo-Q9o, JTo, J9o, T9o',
      four: 'QQ+, AKs, AKo, A5s-A3s, KJs', call3: 'JJ-55, AQs-A9s, KQs, KTs, QJs, QTs, JTs, T9s, 98s, AQo-AJo, KQo', jam: 'QQ+, AKs, AKo', call4: 'JJ-TT, AQs',
      bet: [.5, .45, .5, .75, .85, .85, .8, .85, .85], cbet: .8, drawBet: [0, .6, .75, .85], cont: [.18, .68, .82, .9, .97, 1, 1, 1, 1], drawCont: [0, .45, .85, 1], raise: [.08, .05, .06, .12, .25, .5, .55, .6, .65], drawRaise: [0, .12, .25, .4] },
    balanced: { name: 'Balanced', about: 'Follows our simplified charts and mixes value with some bluffs.', float: 0.38, sizes: [0.5, 0.75], charts: true,
      open: { BB: '99+, ATs+, KJs+, AJo+, KQo' }, limp: '', limpBB: '', three: 'QQ+, AKs, AKo', call: 'JJ-88, AQs-AJs, KQs', callBB: 'JJ-77, AQs-ATs, KQs, KJs, QJs, JTs', four: 'KK+', call3: 'QQ-JJ, AKs, AKo', jam: 'KK+, AKs', call4: 'QQ, AKo',
      bet: [.22, .2, .35, .65, .8, .85, .8, .85, .85], cbet: .55, drawBet: [0, .35, .5, .65], cont: [.06, .62, .8, .9, .98, 1, 1, 1, 1], drawCont: [0, .35, .85, 1], raise: [.03, .02, .02, .04, .1, .35, .45, .5, .6], drawRaise: [0, .06, .12, .25] },
    solid: { name: 'Tight-aggressive', about: 'Picks good hands, then plays them fast.', float: 0.25, sizes: [0.66, 0.75],
      open: { UTG: '77+, ATs+, KJs+, QJs, AJo+, KQo', HJ: '66+, A9s+, KTs+, QTs+, JTs, AJo+, KQo', CO: '44+, A7s+, K9s+, Q9s+, J9s+, T9s, 98s, ATo+, KJo+', BTN: '22+, A2s+, K7s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, A8o+, KTo+, QTo+, JTo', SB: '22+, A5s+, K9s+, Q9s+, J9s+, T9s, 98s, A9o+, KTo+, QJo', BB: 'TT+, AJs+, KQs, AQo+' },
      limp: '', limpBB: '', three: 'JJ+, AQs+, AKo, A5s', call: 'TT-77, AJs-ATs, KQs-KJs, QJs, JTs, AQo', callBB: 'TT-22, AJs-A6s, KQs-K9s, QJs-Q9s, JTs, J9s, T9s, 98s, 87s, 76s, 65s, AQo-ATo, KQo, KJo', four: 'KK+, AKs', call3: 'QQ-TT, AKo, AQs, KQs', jam: 'KK+', call4: 'QQ, AKs, AKo',
      bet: [.15, .15, .35, .7, .88, .9, .88, .9, .9], cbet: .65, drawBet: [0, .3, .55, .7], cont: [.04, .5, .72, .87, .97, 1, 1, 1, 1], drawCont: [0, .25, .75, 1], raise: [.02, .01, .02, .06, .15, .45, .55, .6, .7], drawRaise: [0, .04, .15, .3] }
  };
  const TABLE = ['tight', 'passive', 'aggressive', 'balanced', 'solid'];

  const memo = {}, flags = text => memo[text] || (memo[text] = (() => { const f = new Float64Array(1326); for (const k of E.parseRange(text)) f[k] = 1; return f; })());
  const chartMemo = {};
  function chartProbs(kind, key) { // [raise, call] flags per combo; a mixed hand splits evenly
    const id = kind + key; if (chartMemo[id]) return chartMemo[id];
    const R = new Float64Array(1326), C = new Float64Array(1326), t = Ch.table(kind, key);
    for (const cls in t) for (const k of E.CLASS_COMBOS[cls]) { const p = 1 / t[cls].length; if (t[cls].includes('raise')) R[k] = p; if (t[cls].includes('call')) C[k] = p; }
    return chartMemo[id] = [R, C];
  }

  // Public facts seat `i` can use. Never touches h.hole or the undealt board.
  function context(h, i, mem) {
    const L = h.legal(i), before = h.pot - L.call, pos = h.pos(i);
    return { street: h.street, board: h.board, pos, raises: h.raises, call: L.call, frac: L.call / Math.max(1, before), canRaise: L.canRaise, canCheck: L.canCheck, nOpp: h.alive().length - 1,
      opener: mem.opener, threeBettor: mem.three, iOpened: mem.opener === i, initiative: mem.last === i, cold: mem.callers > 0, posOf: j => j >= 0 ? h.pos(j) : '', n: h.n };
  }
  // Who raised preflop, tracked from public actions.
  const memory = () => ({ opener: -1, three: -1, last: -1, callers: 0, cold: 0, limpers: 0 });
  function remember(mem, h, i, a) { // call before h.act
    if (h.street) return;
    if (a.type === 'raise') { if (h.raises === 0) mem.opener = i; if (h.raises === 1) mem.three = i; mem.last = i; mem.callers = 0; }
    if (a.type === 'call') { if (h.raises) { mem.callers++; mem.cold++; } else mem.limpers++; }
  }

  // Returns f(combo) -> [passive exit, call or check, raise]; the three always add to 1.
  function policy(style, x) {
    const s = STYLES[style], out = [0, 0, 0];
    const done = (cont, raise) => { // cont = chance of not folding, raise = part of it that raises
      if (!x.canRaise) raise = 0;
      if (x.canCheck) cont = 1;
      out[0] = 1 - cont; out[1] = cont - raise; out[2] = raise; return out;
    };
    if (x.street === 0) {
      let R, C;
      const lvl = Math.max(x.raises, x.call >= 60 ? 3 : x.call >= 24 ? 2 : 0), po = x.posOf(x.opener), charts = s.charts && x.n === 6;
      if (lvl === 0) {
        if (charts && Ch.open[x.pos]) [R, C] = chartProbs('open', x.pos); else R = flags(s.open[x.pos] || s.open.BTN || '');
        if (s.limp && x.pos !== 'BB') C = flags(s.limp);
      } else if (lvl === 1) {
        if (charts && Ch.vsOpen[`${x.pos}_vs_${po}`] && !x.cold) [R, C] = chartProbs('vsOpen', `${x.pos}_vs_${po}`);
        else { R = flags(s.three); C = flags(x.pos === 'BB' ? s.callBB : s.call); }
      } else if (lvl === 2) {
        const ip = POSTFLOP.indexOf(x.pos) > POSTFLOP.indexOf(x.posOf(x.threeBettor)), key = `${x.pos}_${ip ? 'ip' : 'oop'}`;
        if (charts && x.iOpened && x.raises === 2 && Ch.vs3bet[key]) [R, C] = chartProbs('vs3bet', key); else { R = flags(s.four); C = flags(s.call3); }
      } else { R = flags(s.jam); C = flags(s.call4); }
      return k => { let r = R[k], c = r === 1 ? 0 : C ? Math.min(C[k], 1 - r) : 0; if (!x.canRaise) { c += r; r = 0; } return done(r + c, r); };
    }
    const crowd = x.nOpp > 1 ? 0.4 : 1, late = style === 'passive' ? 1 : [1, 1, 0.95, 0.88][x.street];
    const topRank = Math.max(...x.board.map(c => c >> 2));
    return k => {
      const { tier, draw } = E.classify(E.C1[k], E.C2[k], x.board);
      if (x.canCheck) { // bet or check
        let b = s.bet[tier]; if (tier === 0 && x.street === 1 && x.initiative) b = s.cbet;
        if (tier < 3) b *= crowd;
        b = Math.max(b, s.drawBet[draw] * (x.nOpp > 1 ? 0.7 : 1));
        return done(1, b);
      }
      let c = s.cont[tier]; if (tier === 0 && ((E.C1[k] >> 2) === 12 || (E.C1[k] >> 2) > topRank)) c += s.float; // C1 is the higher card
      let r = Math.max(s.raise[tier], s.drawRaise[draw]);
      if (tier < 4) c *= late * Math.max(0.35, Math.min(1.15, 1.25 - 0.5 * x.frac * (tier < 3 ? 1 : 0.5)));
      if (draw) c = Math.max(c, s.drawCont[draw] * Math.max(0.4, Math.min(1, 1.3 - 0.5 * x.frac)));
      if (x.raises >= 2) { if (tier < 4) c *= 0.4; else if (tier === 4) c *= 0.65; if (tier < 6) r = 0; }
      if (x.nOpp > 1 && tier < 3) c *= 0.7;
      c = Math.min(1, c); return done(c, Math.min(c, r));
    };
  }
  const POSTFLOP = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];

  // Bet size depends only on public information and dice, never on the hand, so it reveals nothing.
  function size(style, h, i, mem, rnd) {
    const L = h.legal(i), s = STYLES[style]; let to;
    if (h.street === 0) {
      if (h.raises === 0) to = (h.pos(i) === 'SB' ? 6 : 5) + 2 * mem.limpers;
      else if (h.raises === 1) to = h.level * (POSTFLOP.indexOf(h.pos(i)) > POSTFLOP.indexOf(h.pos(mem.last)) ? 3 : 4);
      else to = h.raises === 2 ? Math.round(h.level * 2.3) : L.maxTo;
    } else {
      const f = s.sizes[Math.floor(rnd() * s.sizes.length)];
      to = h.level === 0 ? Math.round(h.pot * f) : h.level * 3;
    }
    if (to > L.maxTo * 0.6) to = L.maxTo;
    return Math.max(L.minTo, Math.min(L.maxTo, to));
  }
  function decide(style, h, i, mem, rnd = Math.random) {
    const p = policy(style, context(h, i, mem))(E.comboIndex(h.hole[i][0], h.hole[i][1])), L = h.legal(i), u = rnd();
    if (u < p[2]) return { type: 'raise', to: size(style, h, i, mem, rnd) };
    if (u < p[2] + p[1]) return { type: L.canCheck ? 'check' : 'call' };
    return { type: 'fold' };
  }
  // Play a whole hand; `stop(h, i, mem)` can halt it at a decision.
  function play(cfg, styles, rnd, stop) {
    const h = new PA.game.Hand(cfg), mem = memory(); let steps = 0;
    while (!h.done) { if (++steps > 300) throw new Error('Hand is stuck'); const i = h.toAct; if (stop && stop(h, i, mem)) break; const a = decide(styles[i], h, i, mem, rnd); remember(mem, h, i, a); h.act(a); }
    return { h, mem };
  }
  return { STYLES, TABLE, context, memory, remember, policy, decide, play, size, POSTFLOP };
});
