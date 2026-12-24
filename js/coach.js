// The coach. For any decision it works out the opponents' ranges from their public style and actions, the equity
// against them, and the EV of each option under stated assumptions. Grade and explanation come from one result object.
PA.def('coach', function (PA) {
  const E = PA.engine, O = E.odds, B = PA.bots, Z = PA.quiz, { pct, n1 } = Z, bb = chips => Z.bb(chips / 2);
  // Multiply the odds of folding: 15% becomes 22% or 10%, 50% becomes 62% or 38%.
  const shift = (f, k) => f * k / (1 - f + f * k);
  const SCEN = [ // reasonable changes to the assumptions; if one flips the answer the spot is "opinion"
    { name: 'as assumed' }, { name: 'they fold less often', fold: f => shift(f, 1 / 1.6) }, { name: 'they fold more often', fold: f => shift(f, 1.6) },
    { name: 'they have fewer weak hands', weak: 0.5 }, { name: 'they have more weak hands', weak: 1.6 }, { name: 'you win less than your share later', real: 0.85 }, { name: 'you win more than your share later', real: 1.1 }];
  const PREMIUM = 'TT+, AQs+, AKo';

  // Bayes: start every opponent at "any two cards", multiply by how often their style takes each action they took.
  function track(saved) {
    const g = new PA.game.Hand(saved), mem = B.memory(), W = {}; let limped = false;
    for (let i = 0; i < g.n; i++) if (i !== saved.hero) W[i] = new Float64Array(1326).fill(1);
    const dead = new Uint8Array(52); g.hole[saved.hero].forEach(c => dead[c] = 1);
    const clear = () => { g.board.forEach(c => dead[c] = 1); for (const i in W) for (let k = 0; k < 1326; k++) if (dead[E.C1[k]] || dead[E.C2[k]]) W[i][k] = 0; };
    clear(); const soft = saved.real ? 0.15 : 0; // real people do not follow a recipe, so never rule a hand out completely
    for (const a of saved.actions) {
      const i = g.toAct, n = g.board.length;
      if (i === saved.hero) { if (g.street === 0 && a.type === 'call' && !g.raises) limped = true; }
      else { const p = B.policy(saved.styles[i], B.context(g, i, mem)), col = a.type === 'raise' ? 2 : a.type === 'fold' ? 0 : 1; for (let k = 0; k < 1326; k++) if (W[i][k] > 0) W[i][k] *= (1 - soft) * p(k)[col] + soft / 3; }
      B.remember(mem, g, i, a); g.act(a); if (g.board.length !== n) clear();
    }
    for (const i in W) if (!W[i].some(x => x > 0)) { W[i].fill(1); W[i].lost = true; clear(); } // the action did not fit the style: assume any hand
    return { g, mem, W, limped };
  }
  // Ranges that cannot be dealt together (possible with unusual hands): start again from any two cards.
  function widen({ g, W }, hero) { const dead = new Set([...g.hole[hero], ...g.board]); for (const i in W) { for (let k = 0; k < 1326; k++) W[i][k] = dead.has(E.C1[k]) || dead.has(E.C2[k]) ? 0 : 1; W[i].lost = true; } }
  const advance = (saved, extra) => { const t = new PA.game.Hand(saved); for (const a of saved.actions) t.act(a); if (extra) t.act(extra); return t; };

  function options(g, extraTo) {
    const L = g.legal(), out = [];
    if (L.canFold) out.push({ id: 'fold', type: 'fold', add: 0, label: 'Fold' });
    out.push(L.canCheck ? { id: 'check', type: 'check', add: 0, label: 'Check' } : { id: 'call', type: 'call', add: L.call, label: `Call ${bb(L.call)}` });
    if (L.canRaise) {
      const want = g.level === 0 ? [1 / 3, 2 / 3, 1].map(f => Math.round(g.pot * f)) : [g.street || g.raises ? g.level * 3 : (g.pos(g.toAct) === 'SB' ? 6 : 5) + 2 * g.alive().filter(i => i !== g.toAct && g.acted[i] !== null).length];
      if (L.maxTo <= (g.pot + L.call) * 1.5) want.push(L.maxTo);
      if (extraTo) want.push(extraTo);
      const word = g.level === 0 ? 'Bet' : 'Raise to';
      [...new Set(want.map(t => { t = Math.max(L.minTo, Math.min(L.maxTo, t)); return t !== extraTo && t > L.maxTo * 0.75 ? L.maxTo : t; }))].sort((a, b) => a - b)
        .forEach(to => out.push({ id: 'raise' + to, type: 'raise', to, add: to - g.bet[g.toAct], label: `${word} ${bb(to)}${to === L.maxTo ? ' (all in)' : g.level === 0 ? ` (${Math.round(to / g.pot * 100)}% pot)` : ''}` }));
    }
    return out;
  }

  // For one option: how each opponent responds (fold chance per combo) and what they add if they continue.
  function responses(saved, tr, opt) {
    const { g, mem, W } = tr, hero = saved.hero, after = { ...mem }, act = { type: opt.type, to: opt.to };
    B.remember(after, g, hero, act);
    const level = opt.type === 'raise' ? opt.to : g.level, out = {};
    // Look at the table right after hero acts, before the engine moves to a new street.
    const t = Object.create(g); t.bet = g.bet.slice(); t.stacks = g.stacks.slice(); t.total = g.total.slice(); t.acted = g.acted.slice(); t.pay(hero, opt.add); t.level = level; t.acted[hero] = level;
    if (opt.type === 'raise') { t.raises = g.raises + 1; t.lastRaise = Math.max(g.lastRaise, level - g.level); }
    for (const j of g.alive()) {
      if (j === hero) continue;
      const add = Math.min(level - g.bet[j], g.stacks[j]);
      if (add <= 0) { out[j] = { add: 0, fold: null, raise: null }; continue; }
      const x = B.context(t, j, after), p = B.policy(saved.styles[j], x), f = new Float64Array(1326), r = opt.type === 'raise' && x.canRaise ? new Float64Array(1326) : null;
      for (let k = 0; k < 1326; k++) if (W[j][k] > 0) { const q = p(k); f[k] = q[0]; if (r) r[k] = q[2]; }
      out[j] = { add, fold: f, raise: r, to: r ? B.size(saved.styles[j], t, j, after, () => 0) : 0 };
    }
    return out;
  }
  const weakSet = g => { const w = new Uint8Array(1326), prem = new Set(E.parseRange(PREMIUM)); for (let k = 0; k < 1326; k++) w[k] = g.street ? (g.board.includes(E.C1[k]) || g.board.includes(E.C2[k]) ? 0 : E.classify(E.C1[k], E.C2[k], g.board).tier === 0 ? 1 : 0) : prem.has(k) ? 0 : 1; return w; };
  // Money hero gets back with final contributions `tot`, a share of the pots he can win, and folded flags.
  function heroPay(tot, out, score, hero) {
    let pay = 0, prev = 0; const n = tot.length, T = tot[hero];
    while (prev < T) {
      let lv = T; for (let i = 0; i < n; i++) if (!out[i] && tot[i] > prev && tot[i] < lv) lv = tot[i];
      let pot = 0, ties = 1, lose = false;
      for (let i = 0; i < n; i++) { pot += Math.min(tot[i], lv) - Math.min(tot[i], prev); if (i !== hero && !out[i] && tot[i] >= lv) { if (score[i] > score[hero]) lose = true; else if (score[i] === score[hero]) ties++; } }
      if (!lose) pay += pot / ties; prev = lv;
    }
    return pay;
  }

  // EV of every option in every scenario. Exact after the flop against one opponent, otherwise simulated.
  function model(saved, tr, opts, n = 12000, forceMC = false) {
    const { g, W } = tr, hero = saved.hero, foes = g.alive().filter(j => j !== hero), weak = weakSet(g), hole = g.hole[hero];
    const resp = opts.map(o => responses(saved, tr, o)), ev = opts.map(() => SCEN.map(() => 0)), info = opts.map(() => ({ fold: 0, called: 0, raised: 0 }));
    // After an all-in nobody can bet later, so the "share later" scenarios do not apply to that option.
    const over = opts.map(o => o.add >= g.stacks[hero] || foes.every(j => g.bet[j] + g.stacks[j] <= (o.type === 'raise' ? o.to : g.level)));
    if (foes.length === 1 && g.street > 0 && !forceMC) {
      const v = foes[0], { eq: e, ks } = E.comboEquities(hole, g.board, W[v]); let eq0 = 0, w0 = 0;
      for (const k of ks) { eq0 += W[v][k] * e[k]; w0 += W[v][k]; }
      opts.forEach((o, x) => {
        if (o.type === 'fold') return;
        const r = resp[x][v];
        // Money back at showdown as [share of the contested pot, unmatched chips returned].
        const back = (addH, addV) => { const tot = g.total.slice(); tot[hero] += addH; tot[v] += addV; const m = Math.min(tot[hero], tot[v]); let win = 0, sure = 0; tot.forEach(t => { win += Math.min(t, m); if (tot[hero] > tot[v]) sure += t - Math.min(t, m); }); return [win, sure]; };
        const [win, sure] = back(o.add, r.add), add3 = r.raise ? Math.min(r.to - g.bet[hero], g.stacks[hero]) : 0, [win3, sure3] = r.raise ? back(add3, r.to - g.bet[v]) : [0, 0];
        SCEN.forEach((s, y) => {
          let sum = 0, wt = 0, cw = 0, ce = 0, giveUp = 0, goOn = 0, rw = 0; const real = s.real && !over[x] ? s.real : 1;
          for (const k of ks) {
            const w = W[v][k] * (s.weak && weak[k] ? s.weak : 1); let f = r.fold ? r.fold[k] : 0; if (s.fold && r.fold) f = s.fold(f);
            const up = r.raise ? Math.min(r.raise[k], 1 - f) : 0, c = 1 - f - up;
            sum += w * (f * g.pot + c * (e[k] * win * real + sure - o.add)); wt += w;
            giveUp -= w * up * o.add; goOn += w * up * (e[k] * win3 * real + sure3 - add3);
            if (!y) { cw += w * (1 - f); ce += w * (1 - f) * e[k]; rw += w * up; }
          }
          ev[x][y] = (sum + Math.max(giveUp, goOn)) / wt; // facing a raise, hero folds or calls, whichever is better against that range
          if (!y) info[x] = { fold: 1 - cw / wt, called: cw ? ce / cw : 0, raised: rw / wt };
        });
      });
      return { eq: eq0 / w0, err: 0, exact: true, ev, info, errs: opts.map(() => 0) };
    }
    const rnd = E.rng([...g.hole[saved.hero], ...g.board].reduce((a, c) => Math.imul(a, 53) + c | 0, saved.actions.length)), pick = foes.map(j => E.sampler(W[j]));
    const base = new Uint8Array(52); [...hole, ...g.board].forEach(c => base[c] = 1);
    let eq = 0, eqSq = 0, done = 0, tries = 0; const giveUp = opts.map(() => SCEN.map(() => 0)), goOn = opts.map(() => SCEN.map(() => 0)), wt = SCEN.map(() => 0), sq = opts.map(() => 0), N = g.n, score = Array(N).fill(0), combo = Array(N).fill(0), u = Array(N).fill(0);
    while (done < n) {
      if (++tries > n * 300) throw new Error('Ranges conflict');
      const dead = base.slice(); let ok = true;
      for (let q = 0; q < foes.length; q++) { const k = pick[q](rnd); if (dead[E.C1[k]] || dead[E.C2[k]]) { ok = false; break; } dead[E.C1[k]] = dead[E.C2[k]] = 1; combo[foes[q]] = k; }
      if (!ok) continue; done++;
      const b = g.board.slice(); while (b.length < 5) { const c = Math.floor(rnd() * 52); if (!dead[c]) { dead[c] = 1; b.push(c); } }
      score[hero] = E.evaluate(hole, b); let top = 0, ties = 1, nw = 0;
      for (const j of foes) { score[j] = E.evaluate([E.C1[combo[j]], E.C2[combo[j]]], b); u[j] = rnd(); if (score[j] > top) { top = score[j]; ties = 1; } else if (score[j] === top) ties++; nw += weak[combo[j]]; }
      const share = score[hero] > top ? 1 : score[hero] === top ? 1 / (ties + 1) : 0; eq += share; eqSq += share * share;
      const ws = SCEN.map(s => s.weak ? s.weak ** nw : 1); ws.forEach((w, y) => wt[y] += w);
      opts.forEach((o, x) => {
        if (o.type === 'fold') return; const seen = [];
        SCEN.forEach((s, y) => {
          const fk = y === 1 || y === 2 ? y : 0, real = s.real && !over[x] ? s.real : 1; let p = seen[fk];
          if (p === undefined) {
            const tot = g.total.slice(), out = g.folded.slice(); tot[hero] += o.add; let called = 0, up = -1;
            for (const j of foes) { const r = resp[x][j]; let f = r.fold ? r.fold[combo[j]] : 0; if (r.fold && s.fold) f = s.fold(f); if (u[j] < f) out[j] = true; else { called++; if (r.raise && up < 0 && u[j] >= 1 - r.raise[combo[j]]) up = j; } }
            let add = o.add;
            if (up >= 0) { // one opponent raises, the others step aside, hero folds or calls
              const r = resp[x][up]; add = Math.min(r.to - g.bet[hero], g.stacks[hero]); tot[hero] += add - o.add; tot[up] += r.to - g.bet[up];
              for (const j of foes) if (j !== up && resp[x][j].fold) out[j] = true;
            } else for (const j of foes) if (!out[j]) tot[j] += resp[x][j].add;
            const sum = tot.reduce((a, t) => a + t, 0), m = Math.max(0, ...foes.filter(j => !out[j]).map(j => tot[j])); // hero's uncalled chips simply come back
            p = seen[fk] = { sure: called && tot[hero] > m ? tot.reduce((a, t) => a + Math.max(0, t - m), 0) : 0, back: called ? heroPay(tot, out, score, hero) : sum, add, up: up >= 0, called };
            if (!y) { if (called) info[x].called += p.back / Math.max(1, sum); else info[x].fold++; if (up >= 0) info[x].raised++; sq[x] += (p.back - add) ** 2; }
          }
          const got = p.called ? (p.back - p.sure) * real + p.sure - p.add : p.back - p.add;
          if (p.up) { giveUp[x][y] -= ws[y] * o.add; goOn[x][y] += ws[y] * got; } else ev[x][y] += ws[y] * got;
        });
      });
    }
    const errs = opts.map(() => 0);
    opts.forEach((o, x) => { if (o.type === 'fold') return; ev[x] = ev[x].map((t, y) => (t + Math.max(giveUp[x][y], goOn[x][y])) / wt[y]); errs[x] = 1.96 * Math.sqrt(Math.max(0, sq[x] / n - ev[x][0] ** 2) / n); info[x].called /= Math.max(1, n - info[x].fold); info[x].fold /= n; info[x].raised /= n; });
    eq /= n; return { eq, err: 1.96 * Math.sqrt(Math.max(0, eqSq / n - eq * eq) / n), exact: false, ev, info, errs };
  }

  // ---------- describing ranges ----------
  const GROUPS = [['Two pair or better', t => t.tier >= 5], ['Top pair or overpair', t => t.tier === 3 || t.tier === 4], ['Weaker pair', t => t.tier === 1 || t.tier === 2], ['Draw, no pair', t => t.tier === 0 && t.draw > 0], ['Nothing yet', () => true]];
  function describeRange(g, W) {
    let total = 0; const cls = {}, parts = GROUPS.map(() => 0);
    for (let k = 0; k < 1326; k++) if (W[k] > 0) { total += W[k]; cls[E.COMBO_CLASS[k]] = (cls[E.COMBO_CLASS[k]] || 0) + W[k]; if (g.street) { const t = E.classify(E.C1[k], E.C2[k], g.board); parts[GROUPS.findIndex(x => x[1](t))] += W[k]; } }
    const max = Math.max(...Object.keys(cls).map(c => cls[c] / E.CLASS_COMBOS[c].length)); for (const c in cls) cls[c] = cls[c] / E.CLASS_COMBOS[c].length / max;
    return { combos: total, share: total / 1326, classes: cls, parts: g.street ? GROUPS.map((x, i) => [x[0], parts[i] / total]).filter(x => x[1] > 0.004) : [] };
  }

  // ---------- preflop: which chart, if any, covers this spot ----------
  function preflopChart(saved, tr) {
    const { g, mem, limped } = tr, hero = saved.hero, pos = g.pos(hero), cls = E.classOf(...g.hole[hero]);
    if (g.n === 2) return { kind: null, cls, acts: E.classesIn('77+, A9s+, KTs+, ATo+, KQo').has(cls) ? ['raise', 'call'] : E.classesIn(g.raises ? '22+, A2s+, K7s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s, A2o+, K9o+, QTo+, JTo' : '22+, A2s+, K2s+, Q2s+, J4s+, T5s+, 95s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K3o+, Q6o+, J7o+, T7o+, 97o+, 87o').has(cls) ? (g.raises ? ['call'] : g.legal().canCheck ? ['check', 'raise'] : ['raise', 'call']) : [g.legal().canCheck ? 'check' : 'fold'], exact: false, note: 'No chart covers heads-up play.' };
    const get = (kind, key, exact, note) => ({ kind, key, cls, acts: PA.charts.actions(kind, key, cls), exact, note });
    if (g.raises === 0) {
      if (pos === 'BB') return { kind: null, cls, acts: E.classesIn('TT+, AJs+, KQs, AQo+').has(cls) ? ['raise'] : E.classesIn('66+, A8s+, A5s-A4s, KTs+, QTs+, JTs, T9s, ATo+, KJo+').has(cls) ? ['check', 'raise'] : ['check'], exact: false, note: 'No chart covers the big blind against limpers.' };
      return get('open', pos, !mem.limpers, mem.limpers ? 'Someone limped in. The chart is for unopened pots, so use it only as a guide and raise about 1bb more for each limper.' : '');
    }
    const op = g.pos(mem.opener);
    if (g.raises === 1 && !limped && PA.charts.vsOpen[`${pos}_vs_${op}`]) {
      const big = g.level > 8, note = mem.limpers ? 'There was a limper before the raise.' : mem.callers ? 'Another player already called, which the chart does not cover.' : big ? 'The raise is larger than the chart assumes, so continue with fewer hands.' : '';
      return get('vsOpen', `${pos}_vs_${op}`, !note, note);
    }
    if (g.raises === 2 && mem.opener === hero && g.stacks[mem.three] > 0) {
      const ip = B.POSTFLOP.indexOf(pos) > B.POSTFLOP.indexOf(g.pos(mem.three)), key = `${pos}_${ip ? 'ip' : 'oop'}`;
      if (PA.charts.vs3bet[key]) { const note = mem.cold ? 'Another player also called, which the chart does not cover.' : mem.limpers ? 'There was a limper before your raise.' : g.level > 26 ? 'The 3-bet is larger than the chart assumes.' : ''; return get('vs3bet', key, !note, note); }
    }
    return { kind: null, cls, acts: E.classesIn('QQ+, AKs, AKo').has(cls) ? ['raise', 'call'] : E.classesIn('JJ-TT, AQs, AJs, A5s, A4s, KQs, AQo').has(cls) ? ['fold', 'call', 'raise'] : ['fold'], exact: false, note: 'No simplified chart covers this action, so the price and their likely range decide.' };
  }

  // ---------- the one entry point ----------
  // saved = { stacks, button, deck, styles, hero, actions }; it must be hero's turn. extraTo = a raise size to include.
  function analyze(saved, extraTo) {
    const tr = track(saved), { g, mem, W } = tr, hero = saved.hero;
    if (g.done || g.toAct !== hero) throw new Error('Not your turn');
    const L = g.legal(), foes = g.alive().filter(j => j !== hero), pot = g.pot, opts = options(g, extraTo);
    const passive = opts.find(o => o.type === 'call' || o.type === 'check'), closing = advance(saved, { type: passive.type }).done;
    const contest = g.total.reduce((s, t, i) => s + (i === hero ? 0 : Math.min(t, g.total[hero] + L.call)), 0) + g.total[hero]; // pot hero can actually win
    const need = L.call ? O.need(contest, L.call) : 0, name = j => `${g.pos(j)} (${B.STYLES[saved.styles[j]].name.toLowerCase()})`;
    const chart = g.street === 0 && !(closing && L.call) ? preflopChart(saved, tr) : null;
    // Before the flop, compare only with players who have already put chips in by choice.
    const inPot = g.street ? foes : foes.filter(j => g.acted[j] !== null || (g.bb === j && g.raises === 0 && L.call === 0));
    const safe = f => { try { return f(); } catch { widen(tr, hero); return f(); } };
    const m = !chart ? safe(() => model(saved, tr, opts)) : inPot.length ? { ...safe(() => E.equityMC(g.hole[hero], inPot.map(j => W[j]), [], 8000, E.rng(g.hole[hero][0] * 53 + g.hole[hero][1]))), exact: false } : { eq: null, err: 0, exact: false }, eqText = m.eq === null ? '' : `${pct(m.eq)}${m.exact ? '' : ` ± ${n1(m.err * 100)}`}`;
    const ranges = inPot.map(j => ({ seat: j, pos: g.pos(j), style: saved.styles[j], styleName: B.STYLES[saved.styles[j]].name, about: B.STYLES[saved.styles[j]].about, unknown: !!W[j].lost, ...describeRange(g, W[j]) }));
    const how = m.exact ? g.street === 3 ? 'exact, counted over their whole range' : 'exact, counted over their whole range and every remaining card' : 'simulated, 95% margin shown';
    const facts = [], advice = [], assume = [];
    const opening = chart && g.raises === 0 && L.call > 0;
    if (L.call && !opening) facts.push(`You pay ${bb(L.call)} to win ${bb(contest)}. You need ${n1(L.call / 2)} ÷ ${n1((contest + L.call) / 2)} = ${pct(need)} equity to call.`);
    if (opening && L.canRaise) { const to = opts.find(o => o.type === 'raise'), risk = to.add; facts.push(`Raising to ${bb(to.to)} risks ${bb(risk)} to win ${bb(pot)}. If you never won after a call, everyone would have to fold ${pct(O.bluffNeed(pot, risk))} of the time.`); }
    if (inPot.length && !opening) facts.push(`Your equity against ${inPot.length > 1 ? `these ${inPot.length} assumed ranges` : 'the assumed range'}: ${eqText} (${how}).`);
    const made = g.street ? E.classify(g.hole[hero][0], g.hole[hero][1], g.board) : null;
    const base = { easy: !!chart && (chart.kind && chart.exact ? !Z.edge(chart.kind, chart.key, chart.cls) : false), basis: chart ? 'opinion' : closing && L.call ? 'range' : 'model', cls: E.classOf(...g.hole[hero]), tier: made ? made.tier : -1, draw: made ? made.draw : 0, raises: g.raises, level: g.level, limpers: mem.limpers, styles: foes.map(j => saved.styles[j]), initiative: mem.last === hero, street: g.street, pos: g.pos(hero), pot, call: L.call, need, eq: m.eq, eqErr: m.err, exact: m.exact, closing, ranges, foes: foes.length, facts, advice, assume };

    if (chart) {
      const A = chart.acts, legal = opts.map(o => o.type).filter((t, i, a) => a.indexOf(t) === i), inSet = t => E.classesIn(t).has(chart.cls), pos = g.pos(hero);
      const word = { raise: g.raises === 0 ? 'raise' : g.raises === 1 ? '3-bet' : '4-bet', call: g.raises === 0 ? 'limp' : 'call', fold: 'fold', check: 'check' };
      let accept = A.slice(), adjusted = ''; const premium = inSet(PREMIUM), gap = m.eq === null ? 0 : m.eq - need, e = m.err || 0;
      if (g.raises === 0) {
        if (mem.limpers && pos !== 'BB' && g.n > 2) { // limped pot: raise strong hands, calling behind is for playable hands only
          const can = A.includes('raise'), solid = PA.charts.actions('open', 'UTG', chart.cls).includes('raise'), playable = PA.charts.actions('open', 'BTN', chart.cls).includes('raise');
          accept = [...(can ? ['raise'] : []), ...(playable && !premium ? ['call'] : []), ...(solid ? [] : ['fold'])];
        } else if (pos === 'SB' && A.includes('raise')) accept.push('call'); // completing with a playable hand is a real strategy this course skips
      } else if (m.eq !== null) { // facing a raise: the chart is for average opponents, so check it against this player's likely range
        const behind = Math.min(g.stacks[hero], Math.max(...inPot.map(j => g.stacks[j]))), mine = chart.cls.length === 2 && L.call * 12 <= behind, big = L.call > (g.stacks[hero] + g.bet[hero]) / 3;
        if (chart.exact) {
          if (gap < -e && !accept.includes('fold')) { accept.push('fold'); adjusted = 'price'; }
          if (gap < -0.1 && !mine) accept = accept.filter(t => t !== 'call');
        } else {
          accept = A.includes('raise') ? ['raise'] : [];
          if (mine || gap >= (big ? 0 : A[0] === 'fold' && A.length === 1 ? 0.05 : -0.03)) accept.push('call');
          if (!(premium && g.raises < 3 && gap > 0) && !(gap > 0.08 && (big || premium)) || gap < -e) accept.push('fold');
        }
        if (accept.includes('raise') && L.canRaise && m.eq < 0.5) { // a re-raise with less than half the equity needs folds; does this player fold?
          const o = opts.find(x => x.type === 'raise'), t = safe(() => model(saved, tr, [o], 3000));
          if (t.ev[0][0] < -0.1 * pot - t.errs[0]) { accept = accept.filter(x => x !== 'raise'); if (gap < 0 && !accept.includes('fold')) accept.push('fold'); if (gap >= 0 && !accept.includes('call')) accept.push('call'); adjusted = 'raise'; advice.push(`A ${word.raise} does badly against this player: they fold only ${pct(t.info[0].fold)} of the time, and when they continue you win about ${pct(t.info[0].called)}. The model puts it at ${bb(t.ev[0][0])}.`); }
        }
      }
      accept = [...new Set(accept)].filter(t => legal.includes(t)); if (!accept.length) accept = [legal.includes('check') ? 'check' : legal.includes('fold') ? 'fold' : 'call'];
      const status = accept.length === 1 || (chart.exact && !adjusted && A.length === 1 && accept.includes(A[0])) ? 'clear' : chart.exact && !adjusted ? 'mixed' : 'opinion';
      // Usual sizes; bigger raises are the right idea at the wrong price, and wild ones are a mistake of their own.
      const usual = g.raises === 0 ? (pos === 'SB' ? 6 : 5) + 2 * mem.limpers : g.raises === 1 ? g.level * (B.POSTFLOP.indexOf(pos) > B.POSTFLOP.indexOf(g.pos(mem.last)) ? 3 : 4) + 2 * mem.callers : Math.round(g.level * 2.3), short = L.maxTo <= g.level * 4 || L.maxTo <= 40, sizeOk = o => o.type !== 'raise' || g.raises > 2 || o.to <= usual * 1.8 || (o.to === L.maxTo && short);
      if (accept.includes('raise') && L.canRaise && g.raises < 3) advice.push(`If you raise, a normal size here is about ${bb(Math.max(L.minTo, Math.min(L.maxTo, usual)))}. Much more risks a lot to win a little.`);
      const best = accept.includes(A[0]) && !(adjusted && gap < -e && !premium) ? A[0] : gap < 0 && accept.includes('fold') ? 'fold' : accept.find(t => t !== 'fold') || accept[0], says = A.map(a => word[a]).join(' or ');
      advice.push(chart.kind ? `The simplified chart (${chart.key.replace(/_/g, ' ')}) says ${says} with ${chart.cls}.` : `Rule of thumb with ${chart.cls}: ${says}.`);
      if (adjusted) advice.push(`The chart assumes an average opponent. ${name(ranges[0].seat)} is not average, so the answer here is adjusted: ${accept.map(t => word[t]).join(' or ')}.`);
      if (chart.note) advice.push(chart.note);
      if (L.call && !opening) advice.push('Preflop equity is only a guide: position and later betting change what a hand is worth.');
      if (pos === 'SB' && g.raises === 0) advice.push('Limping from the small blind with a playable hand is a real option that this course leaves out, so it is not marked wrong.');
      assume.push('Charts assume 100bb stacks and average opponents. They are simplified, not solver output.');
      const topic = g.raises === 0 ? 'open' : g.raises === 1 ? 'vsraise' : 'vs3bet';
      return { ...base, kind: 'chart', topic, status, best, accept, chart, adjusted, usual, options: opts.map(o => ({ ...o, ok: accept.includes(o.type) && sizeOk(o), bad: o.type === 'raise' && g.raises < 3 && !short && o.to > usual * 4 })), word,
        hint: L.call && !opening ? `Price: ${pct(need)} equity needed. ${ranges.length !== 1 ? 'Several players are in.' : `${name(ranges[0].seat)}: ${ranges[0].about}`} Where will you sit after the flop?` : 'Think about your seat and how many players are left to act.' };
    }

    // Model spots: an option is wrong only if it trails the best one by more than `tol` in every scenario.
    const use = SCEN.map((s, y) => y).filter(y => !(SCEN[y].real && closing)), tol = (closing ? 0.02 : g.street === 1 ? 0.12 : 0.08) * pot, slack = x => tol + Math.min(0.05 * pot, m.errs[x]); // each option answers for its own simulation error
    const rows = opts.map((o, x) => ({ ...o, ev: m.ev[x][0], lo: Math.min(...use.map(y => m.ev[x][y])), hi: Math.max(...use.map(y => m.ev[x][y])), foldPct: m.info[x].fold, called: m.info[x].called, raisedPct: m.info[x].raised }));
    const topAt = use.map(y => Math.max(...m.ev.map(e => e[y]))); const bestRow = rows.reduce((a, r) => r.ev > a.ev ? r : a), room = (closing ? 0.12 : 0.2) * pot;
    // Near the best in some scenario, and not far behind in the main one.
    const near = (r, x, k) => bestRow.ev - r.ev <= Math.max(room, slack(x) * k) && use.some((y, q) => m.ev[x][y] >= topAt[q] - slack(x) * k); rows.forEach((r, x) => r.ok = near(r, x, 1));
    // A bet that is worse than simply checking, calling or folding under every assumption is a mistake, not a matter of size.
    rows.forEach((r, x) => r.bad = r.type === 'raise' && !r.ok && use.every(y => m.ev[x][y] < Math.max(...opts.map((o, q) => o.type === 'raise' ? -1e9 : m.ev[q][y])) - tol));
    // Sizes are judged loosely, because one street of modelling likes big bets too much. A small flop bet is never called costly.
    if (rows.some(r => r.type === 'raise' && r.ok)) rows.forEach((r, x) => { if (r.type === 'raise' && !r.bad && (near(r, x, 2) || (g.street === 1 && !g.level && r.to <= g.pot * 0.4) || (!g.level && r.to >= g.pot * 0.4 && r.to <= g.pot && r.ev > Math.max(...rows.map(q => q.type === 'raise' ? -1e9 : q.ev))))) r.ok = true; }); // so is any bet from 40% to 100% of the pot that beats not betting
    // A bet that usually loses when called lives on folds, which one street of modelling cannot judge well. Only a last-to-act river bluff
    // with nothing, against one player who can fold, is graded strictly.
    const tier = made ? made.tier : 0, small = !!made && (tier === 1 || tier === 2), passiveFoe = foes.length === 1 && saved.styles[foes[0]] === 'passive';
    const bluffy = bestRow.type === 'raise' && bestRow.called < 0.5 && !(g.street === 3 && foes.length === 1 && closing && tier === 0 && !passiveFoe);
    if (bluffy) rows.filter(r => r.type !== 'raise').reduce((a, r) => r.ev > a.ev ? r : a).ok = true;
    if (small && g.street < 3 && L.canCheck) rows.find(r => r.type === 'check').ok = true; // medium pairs may always check: they beat bluffs and hate a raise
    rows.forEach(r => { if (!r.ok && !r.bad && r.type !== 'raise' && rows.some(q => q.ok && q.type !== r.type && q.ev <= r.ev)) r.ok = true; }); // never reject something better than an accepted option
    const types = [...new Set(rows.filter(r => r.ok).map(r => r.type))], status = types.length === 1 ? 'clear' : 'opinion';
    const flips = [...new Set(use.filter(y => { const t = m.ev.reduce((a, e, x) => e[y] > m.ev[a][y] ? x : a, 0); return rows[t].type !== bestRow.type; }).map(y => SCEN[y].name))];
    const verb = t => t === 'raise' ? (g.level ? 'raising' : 'betting') : { fold: 'folding', call: 'calling', check: 'checking' }[t], cap = s => s[0].toUpperCase() + s.slice(1);
    const callRow = rows.find(r => r.type === 'call'), raiseRow = rows.filter(r => r.type === 'raise').sort((a, b) => b.ev - a.ev)[0];
    if (callRow) facts.push(`${closing ? 'Calling ends the betting, so pot odds settle call against fold' : 'If no more chips went in after your call'}: calling is worth ${bb(callRow.ev)}${closing && foes.length === 1 && m.exact ? ` (${pct(m.eq)} × ${bb(contest + L.call)} − ${bb(L.call)})` : ''}. Folding is worth 0.`);
    const showRow = raiseRow && g.street === 1 && !g.level ? rows.find(r => r.type === 'raise' && r.ok) || raiseRow : raiseRow; // on the flop show the smallest bet that does the job
    if (raiseRow) advice.push(`${showRow === raiseRow ? `Best ${g.level ? 'raise' : 'bet'} in the model` : 'A small bet does the job'}: ${showRow.label.toLowerCase().replace(/^(bet|raise to) /, '')}. ${foes.length > 1 ? 'Everyone folds' : 'They fold'} ${pct(showRow.foldPct)} of the time. ${showRow.raisedPct > 0.005 ? `They raise back ${pct(showRow.raisedPct)}. ` : ''}When they continue, you win about ${pct(showRow.called)} of the pot at showdown on average. EV ${bb(showRow.ev)}.`);
    if (bluffy) advice.push(`When this ${g.level ? 'raise' : 'bet'} is called you usually lose, so its profit comes from folds. That depends on the opponent, so ${g.level ? 'not raising' : 'checking'} is accepted too.${passiveFoe ? ' A loose-passive player calls with any pair and folds only when they have nothing.' : ''}`);
    advice.push(status === 'clear' ? `${cap(verb(bestRow.type))} comes out best at ${bb(bestRow.ev)}, and it stays best or nearly so when the assumptions change.` : `${cap(verb(bestRow.type))} comes out best at ${bb(bestRow.ev)}, but this spot is close${flips.length ? `. The answer flips if ${flips.join(', or if ')}` : ''}. Accepted: ${types.map(verb).join(' or ')}.`);
    if (raiseRow && rows.filter(r => r.type === 'raise' && r.ok).length > 1 && bestRow.type === 'raise') advice.push('Several sizes are close. The size is a matter of style: this model looks at one street and likes big bets too much.');
    assume.push(`Opponent model: ${ranges.map(r => `${r.pos} is ${r.styleName.toLowerCase()} (${r.about.replace(/\.$/, '').toLowerCase()})`).join('; ')}. Ranges follow from that style and every action so far.`);
    if (ranges.some(r => r.unknown)) assume.push('One opponent did something this style never does, so any two cards are assumed for them.');
    if (raiseRow) assume.push('For bets and raises: they fold, call or raise back as their style suggests. If raised, you then fold or call, whichever is better against that range.');
    if (!closing) assume.push('Later betting is not modelled: EV assumes the hand is checked down. Close results mean little here.' + (L.call ? '' : ' Looking at one street only tends to favour betting over checking.'));
    if (foes.length > 1) assume.push('If you check or call, players still to act are assumed not to raise.');
    const topic = foes.length > 1 ? 'multiway' : L.call ? 'odds' : base.initiative && g.street === 1 ? 'cbet' : m.eq >= 0.5 ? 'value' : 'bluff';
    const plays = g.street === 3 && made.score === E.evaluate(g.board), pairLike = made && E.category(made.score) <= 2 && made.tier >= 1 && made.tier <= 4;
    const hand = g.street ? `You have ${E.describeA(made.score)}${plays ? ', all of it on the board' : pairLike ? ` (${E.TIER[made.tier]})` : ''}${made.draw ? `, with a ${E.DRAW[made.draw]}` : ''}.` : '';
    return { ...base, basis: base.basis === 'range' && bestRow.type === 'raise' ? 'model' : base.basis, kind: 'model', topic, hand, bluffy, status, best: bestRow.type, accept: types, options: rows, tol, evErr: Math.max(...m.errs), flips,
      hint: `${hand} ${L.call ? `You need ${pct(need)} to call. ${tier >= 3 ? 'Is this bet more likely to come from a worse hand or a better one?' : base.draw ? 'Count your outs and compare.' : 'Which hands that would bet like this do you beat?'}` : tier >= 3 ? 'Name three worse hands that would call a bet.' : tier ? 'If you bet, who calls: worse hands or better ones?' : base.draw ? 'A bet can win now, or later when you hit.' : 'You rarely win at showdown. How often would they fold?'} ${foes.length > 1 ? `You are up against ${foes.length} players, and every one of them can have something.` : `${ranges[0].pos} is ${ranges[0].styleName.toLowerCase()}. ${cap(ranges[0].about)}`}`.trim() };
  }

  // Judge an action with the same object that produced the explanation.
  function grade(an, action) {
    const row = an.options.find(o => o.type === action.type && (o.type !== 'raise' || o.to === action.to)) || an.options.find(o => o.type === action.type);
    if (!row) throw new Error('Action not analysed');
    const typeOk = an.accept.includes(row.type), best = an.kind === 'model' ? an.options.reduce((a, r) => r.ev > a.ev ? r : a) : null;
    const cost = best ? Math.max(0, best.ev - row.ev) : null, word = an.kind === 'chart' ? an.word[an.best] : an.best === 'raise' && !an.call ? 'bet' : an.best;
    let ok, title;
    if (!typeOk || (row.bad && an.best !== 'raise')) { ok = false; title = `Better: ${word}`; }
    else if (row.bad) { ok = false; title = 'Right idea, far too big'; }
    else if (!row.ok) { ok = null; title = 'Right idea, costly size'; }
    else if (an.status === 'clear' && (an.accept.length === 1 || row.type === an.best)) { ok = true; title = 'Good decision'; }
    else { ok = null; title = 'Reasonable: this one is close'; }
    const kind = t => t === 'raise' && !an.call ? 'bet' : t;
    return { ok, title, cost, type: row.type, row, chosen: row.label, err: ok === false && row.type !== an.best ? `${kind(row.type)}>${kind(an.best)}` : null };
  }

  // ---------- drill spots: real situations taken from simulated hands ----------
  function findSpot(want, r, maxTries = 4000) {
    for (let t = 0; t < maxTries; t++) {
      const styles = Array.from({ length: 6 }, () => Z.pick(B.TABLE, r)), hero = Math.floor(r() * 6); styles[hero] = 'balanced';
      const cfg = { stacks: Array(6).fill(200), button: Math.floor(r() * 6), deck: E.shuffle(E.deck(), r).slice(0, 17) }; let hit = false;
      const { h } = B.play(cfg, styles, r, (g, i, mem) => hit = i === hero && want(g, i, mem, g.alive().length - 1, E.classify(g.hole[i][0], g.hole[i][1], g.board), r));
      if (hit) return { h: PA.game.pack({ ...cfg, styles, hero, actions: h.actions }) };
    }
    throw new Error('No spot found');
  }
  function buildSpot(s) {
    const h = PA.game.pack(s.h); PA.game.replay(h); const an = analyze(h), g = advance(h);
    return { type: 'choice', prompt: g.street === 0 ? `You are ${an.pos}. ${an.limpers} player${an.limpers > 1 ? 's' : ''} limped in for 1bb. What do you do?` : `You are ${an.pos}. The pot is ${bb(an.pot)}${an.call ? ` and it costs ${bb(an.call)} to call` : g.alive().some(j => j !== h.hero && g.acted[j] !== null) ? ' and it is checked to you' : ' and you are first to act'}. What do you do?`, spot: h, analysis: an,
      choices: an.options.map(o => ({ id: o.id, label: o.label })), accept: an.options.filter(o => o.ok).map(o => o.id), status: an.status, hint: an.hint, facts: an.facts, advice: an.advice, assume: an.assume, board: g.board };
  }
  const checkedTo = (g, i) => g.level === 0 && g.alive().every(j => j === i || g.acted[j] !== null);
  // Skip spots where every answer is right, and make sure checking is the answer often enough, or the drill teaches "always bet".
  const spot = (id, topic, title, want) => { Z.def(id, topic, title, r => { let s, spare = null; const pass = r() < 0.4 && (id === 'cbet' || id === 'value'); for (let i = 0; i < 14; i++) { s = findSpot(want, r); const q = buildSpot(s); if (q.accept.length === q.choices.length) continue; spare = s; if (!pass || q.accept.includes('check')) return s; } return spare || s; }, buildSpot); Z.G[id].slow = true; };
  spot('river', 'odds', 'River: call, fold or raise', (g, i, m, n, t, r) => g.street === 3 && n === 1 && g.level > 0 && (t.tier > 0 || r() < 0.15));
  spot('cbet', 'cbet', 'C-bet or check', (g, i, m, n) => g.street === 1 && n === 1 && m.last === i && checkedTo(g, i));
  spot('value', 'value', 'Value bet or check', (g, i, m, n, t) => g.street === 3 && n === 1 && checkedTo(g, i) && t.tier >= 2);
  spot('bluff', 'bluff', 'Bluff or give up', (g, i, m, n, t) => g.street >= 2 && n === 1 && checkedTo(g, i) && t.tier <= 1);
  spot('multiway', 'multiway', 'Multiway decision', (g, i, m, n, t, r) => g.street > 0 && n >= 2 && (t.tier + t.draw > 0 || r() < 0.3));

  spot('catch', 'catch', 'Bluff-catch or fold', (g, i, m, n, t) => g.street >= 2 && n === 1 && g.level > 0 && t.tier >= 1 && t.tier <= 5);
  spot('turn', 'turn', 'Turn: bet again or stop', (g, i, m, n) => g.street === 2 && n === 1 && m.last === i && checkedTo(g, i));
  spot('limp', 'limp', 'Someone limped', (g, i, m) => g.street === 0 && !g.raises && m.limpers > 0 && g.pos(i) !== 'BB' && Z.playable(g.hole[i]));

  // ---------- leak report ----------
  const SAY = { 'fold>call': 'You fold hands that should call.', 'fold>raise': 'You fold hands that should raise.', 'call>fold': 'You call when folding is better.', 'call>raise': 'You call when raising is better.', 'raise>fold': 'You raise hands that should fold.', 'raise>call': 'You raise when calling is better.', 'check>bet': 'You check when betting is better.', 'bet>check': 'You bet when checking is better.', 'check>raise': 'You check when raising is better.', 'raise>check': 'You raise when checking is better.' };
  function report(state, min = 5) {
    const T = {}; for (const id in Z.TOPICS) T[id] = { id, name: Z.TOPICS[id], right: 0, graded: 0, close: 0 };
    const errs = {};
    for (const r of state.results) { const t = T[r.topic]; if (r.ok === null) t.close++; else { t.graded++; if (r.ok) t.right++; } if (r.err) errs[r.err] = (errs[r.err] || 0) + 1; }
    const topics = Object.values(T).filter(t => t.graded + t.close).map(t => ({ ...t, rate: t.graded ? t.right / t.graded : null, enough: t.graded >= min })).sort((a, b) => (b.enough - a.enough) || (a.rate ?? 2) - (b.rate ?? 2));
    const weak = topics.find(t => t.enough && t.rate < 0.8), next = PA.lessons.next(state);
    return { topics, patterns: Object.entries(errs).filter(e => e[1] >= 2 && SAY[e[0]]).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ text: SAY[k], n })),
      recommend: weak ? { id: weak.id, why: `You got ${weak.right} of ${weak.graded} graded ${weak.name.toLowerCase()} decisions right, your lowest rate.` } : next ? { id: next.id, why: topics.some(t => t.enough) ? 'No clear leak so far, so carry on with the path.' : 'There is not enough data for a leak report yet, so carry on with the path.' } : null };
  }
  return { SCEN, track, options, model, analyze, grade, findSpot, report, heroPay };
});
