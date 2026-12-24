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
    clear();
    for (const a of saved.actions) {
      const i = g.toAct, n = g.board.length;
      if (i === saved.hero) { if (g.street === 0 && a.type === 'call' && !g.raises) limped = true; }
      else { const p = B.policy(saved.styles[i], B.context(g, i, mem)), col = a.type === 'raise' ? 2 : a.type === 'fold' ? 0 : 1; for (let k = 0; k < 1326; k++) if (W[i][k] > 0) W[i][k] *= p(k)[col]; }
      B.remember(mem, g, i, a); g.act(a); if (g.board.length !== n) clear();
    }
    for (const i in W) if (!W[i].some(x => x > 0)) { W[i].fill(1); W[i].lost = true; clear(); } // the action did not fit the style: assume any hand
    return { g, mem, W, limped };
  }
  const advance = (saved, extra) => { const t = new PA.game.Hand(saved); for (const a of saved.actions) t.act(a); if (extra) t.act(extra); return t; };

  function options(g, extraTo) {
    const L = g.legal(), out = [];
    if (L.canFold) out.push({ id: 'fold', type: 'fold', add: 0, label: 'Fold' });
    out.push(L.canCheck ? { id: 'check', type: 'check', add: 0, label: 'Check' } : { id: 'call', type: 'call', add: L.call, label: `Call ${bb(L.call)}` });
    if (L.canRaise) {
      const want = g.level === 0 ? [1 / 3, 2 / 3, 1].map(f => Math.round(g.pot * f)) : [g.street || g.raises ? g.level * 3 : g.pos(g.toAct) === 'SB' ? 6 : 5];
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
    const rnd = E.rng(saved.deck.slice(0, 12).reduce((a, c) => Math.imul(a, 53) + c | 0, saved.actions.length)), pick = foes.map(j => E.sampler(W[j]));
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
    if (g.n !== 6) return null;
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
    return { kind: null, cls, acts: E.classesIn('QQ+, AKs, AKo').has(cls) ? ['raise', 'call'] : E.classesIn('JJ-TT, AQs, AJs, A5s, A4s, KQs, AQo').has(cls) ? ['fold', 'call', 'raise'] : ['fold', 'call'], exact: false, note: 'No simplified chart covers this action.' };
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
    const m = !chart ? model(saved, tr, opts) : inPot.length ? { ...E.equityMC(g.hole[hero], inPot.map(j => W[j]), [], 8000, E.rng(saved.deck[0] * 53 + saved.deck[1])), exact: false } : { eq: null, err: 0, exact: false }, eqText = m.eq === null ? '' : `${pct(m.eq)}${m.exact ? '' : ` ± ${n1(m.err * 100)}`}`;
    const ranges = inPot.map(j => ({ seat: j, pos: g.pos(j), style: saved.styles[j], styleName: B.STYLES[saved.styles[j]].name, about: B.STYLES[saved.styles[j]].about, unknown: !!W[j].lost, ...describeRange(g, W[j]) }));
    const how = m.exact ? g.street === 3 ? 'exact, counted over their whole range' : 'exact, counted over their whole range and every remaining card' : 'simulated, 95% margin shown';
    const facts = [], advice = [], assume = [];
    const opening = chart && g.raises === 0 && L.call > 0;
    if (L.call && !opening) facts.push(`You pay ${bb(L.call)} to win ${bb(contest)}. You need ${n1(L.call / 2)} ÷ ${n1((contest + L.call) / 2)} = ${pct(need)} equity to call.`);
    if (opening && L.canRaise) { const to = opts.find(o => o.type === 'raise'), risk = to.add; facts.push(`Raising to ${bb(to.to)} risks ${bb(risk)} to win ${bb(pot)}. If you never won after a call, everyone would have to fold ${pct(O.bluffNeed(pot, risk))} of the time.`); }
    if (inPot.length && !opening) facts.push(`Your equity against ${inPot.length > 1 ? `these ${inPot.length} assumed ranges` : 'the assumed range'}: ${eqText} (${how}).`);
    const base = { street: g.street, pos: g.pos(hero), pot, call: L.call, need, eq: m.eq, eqErr: m.err, exact: m.exact, closing, ranges, foes: foes.length, facts, advice, assume };

    if (chart) {
      const A = chart.acts, legal = opts.map(o => o.type).filter((t, i, a) => a.indexOf(t) === i); let accept = A.filter(t => legal.includes(t));
      if (!accept.length) accept = [legal.includes('check') ? 'check' : 'call'];
      if (!chart.exact) { // outside the charts, only folding a premium hand or raising a hand that never raises is wrong
        const premium = A.includes('raise') && !A.includes('fold') && E.classesIn(PREMIUM).has(chart.cls); accept = legal.filter(t => t === 'fold' ? !premium : t === 'raise' ? A.includes('raise') : true);
      } else if (g.pos(hero) === 'SB' && g.raises === 0) accept = [...new Set([...accept, 'call'])]; // completing the small blind is a real strategy this course skips
      const status = !chart.exact ? 'opinion' : A.length > 1 ? 'mixed' : 'clear', word = { raise: g.raises === 0 ? 'raise' : g.raises === 1 ? '3-bet' : '4-bet', call: g.raises === 0 ? 'limp' : 'call', fold: 'fold', check: 'check' };
      // Usual sizes; far bigger raises are the right idea at the wrong price.
      const usual = g.raises === 0 ? (g.pos(hero) === 'SB' ? 6 : 5) + 2 * mem.limpers : g.raises === 1 ? g.level * (B.POSTFLOP.indexOf(g.pos(hero)) > B.POSTFLOP.indexOf(g.pos(mem.last)) ? 3 : 4) : Math.round(g.level * 2.3), sizeOk = o => o.type !== 'raise' || g.raises > 2 || o.to <= usual * 1.8 || (g.raises === 2 && o.to === L.maxTo && L.maxTo <= g.level * 4);
      if (accept.includes('raise') && L.canRaise && g.raises < 3) advice.push(`If you raise, a normal size here is about ${bb(Math.max(L.minTo, Math.min(L.maxTo, usual)))}. Much more risks a lot to win a little.`);
      const best = accept.includes(A[0]) ? A[0] : accept[0], says = A.map(a => word[a]).join(' or ');
      advice.push(chart.kind ? `The simplified chart (${chart.key.replace(/_/g, ' ')}) says ${says} with ${chart.cls}.` : `Rule of thumb with ${chart.cls}: ${says}.`);
      if (chart.note) advice.push(chart.note);
      if (L.call && !opening) advice.push('Preflop equity is only a guide: position and later betting change what a hand is worth.');
      if (g.pos(hero) === 'SB' && g.raises === 0) advice.push('Limping from the small blind is a real option that this course leaves out, so it is not marked wrong.');
      assume.push('Charts assume 100bb stacks and average opponents. They are simplified, not solver output.');
      const topic = g.raises === 0 ? 'open' : g.raises === 1 ? 'vsraise' : 'vs3bet';
      return { ...base, kind: 'chart', topic, status, best, accept, chart, options: opts.map(o => ({ ...o, ok: accept.includes(o.type) && sizeOk(o) })), word,
        hint: L.call && !opening ? `Price: ${pct(need)} equity needed. ${ranges.length !== 1 ? 'Several players are in.' : `${name(ranges[0].seat)}: ${ranges[0].about}`} Where will you sit after the flop?` : 'Think about your seat and how many players are left to act.' };
    }

    // Model spots: an option is wrong only if it trails the best one by more than `tol` in every scenario.
    const use = SCEN.map((s, y) => y).filter(y => !(SCEN[y].real && closing)), tol = (closing ? 0.02 : g.street === 1 ? 0.12 : 0.08) * pot, slack = x => tol + Math.min(0.05 * pot, m.errs[x]); // each option answers for its own simulation error
    const rows = opts.map((o, x) => ({ ...o, ev: m.ev[x][0], lo: Math.min(...use.map(y => m.ev[x][y])), hi: Math.max(...use.map(y => m.ev[x][y])), foldPct: m.info[x].fold, called: m.info[x].called, raisedPct: m.info[x].raised }));
    const topAt = use.map(y => Math.max(...m.ev.map(e => e[y]))); rows.forEach((r, x) => r.ok = use.some((y, q) => m.ev[x][y] >= topAt[q] - slack(x)));
    const bestRow = rows.reduce((a, r) => r.ev > a.ev ? r : a);
    // A bluff lives on folds, which one street of modelling cannot judge well. Only a last-to-act river bluff against one player is graded strictly.
    const bluffy = bestRow.type === 'raise' && m.eq < 1 / (foes.length + 1) && !(g.street === 3 && foes.length === 1 && closing);
    if (bluffy) rows.filter(r => r.type !== 'raise').reduce((a, r) => r.ev > a.ev ? r : a).ok = true;
    const types = [...new Set(rows.filter(r => r.ok).map(r => r.type))], status = types.length === 1 ? 'clear' : 'opinion';
    const flips = [...new Set(use.filter(y => { const t = m.ev.reduce((a, e, x) => e[y] > m.ev[a][y] ? x : a, 0); return rows[t].type !== bestRow.type; }).map(y => SCEN[y].name))];
    const verb = t => t === 'raise' ? (g.level ? 'raising' : 'betting') : { fold: 'folding', call: 'calling', check: 'checking' }[t], cap = s => s[0].toUpperCase() + s.slice(1);
    const callRow = rows.find(r => r.type === 'call'), raiseRow = rows.filter(r => r.type === 'raise').sort((a, b) => b.ev - a.ev)[0];
    if (callRow) facts.push(`${closing ? 'Calling ends the betting, so pot odds settle call against fold' : 'If no more chips went in after your call'}: calling is worth ${bb(callRow.ev)}${closing && foes.length === 1 && m.exact ? ` (${pct(m.eq)} × ${bb(contest + L.call)} − ${bb(L.call)})` : ''}. Folding is worth 0.`);
    if (raiseRow) advice.push(`Best ${g.level ? 'raise' : 'bet'} in the model: ${raiseRow.label.toLowerCase().replace(/^(bet|raise to) /, '')}. ${foes.length > 1 ? 'Everyone folds' : 'They fold'} ${pct(raiseRow.foldPct)} of the time. ${raiseRow.raisedPct > 0.005 ? `They raise back ${pct(raiseRow.raisedPct)}. ` : ''}When they continue, you win about ${pct(raiseRow.called)} of the pot at showdown on average. EV ${bb(raiseRow.ev)}.`);
    if (bluffy) advice.push('This is mostly a bluff: you are behind on average and the profit comes from folds. That depends on the opponent, so not bluffing is accepted too.');
    advice.push(status === 'clear' ? `${cap(verb(bestRow.type))} comes out best at ${bb(bestRow.ev)}, and it stays best or nearly so when the assumptions change.` : `${cap(verb(bestRow.type))} comes out best at ${bb(bestRow.ev)}, but this spot is close${flips.length ? `. The answer flips if ${flips.join(', or if ')}` : ''}. Accepted: ${types.map(verb).join(' or ')}.`);
    if (raiseRow && rows.filter(r => r.type === 'raise' && r.ok).length > 1 && bestRow.type === 'raise') advice.push('Several sizes are close. Treat the size as a matter of style.');
    assume.push(`Opponent model: ${ranges.map(r => `${r.pos} is ${r.styleName.toLowerCase()} (${r.about.replace(/\.$/, '').toLowerCase()})`).join('; ')}. Ranges follow from that style and every action so far.`);
    if (ranges.some(r => r.unknown)) assume.push('One opponent did something this style never does, so any two cards are assumed for them.');
    if (raiseRow) assume.push('For bets and raises: they fold, call or raise back as their style suggests. If raised, you then fold or call, whichever is better against that range.');
    if (!closing) assume.push('Later betting is not modelled: EV assumes the hand is checked down. Close results mean little here.' + (L.call ? '' : ' Looking at one street only tends to favour betting over checking.'));
    if (foes.length > 1) assume.push('If you check or call, players still to act are assumed not to raise.');
    const initiative = g.street === 1 && mem.last === hero, topic = foes.length > 1 ? 'multiway' : L.call ? 'odds' : initiative ? 'cbet' : m.eq >= 0.5 ? 'value' : 'bluff';
    const made = E.classify(g.hole[hero][0], g.hole[hero][1], g.board.length ? g.board : []), plays = g.street === 3 && made.score === E.evaluate(g.board), pairLike = E.category(made.score) <= 2 && made.tier >= 1 && made.tier <= 4;
    const hand = g.street ? `You have ${E.describeA(made.score)}${plays ? ', all of it on the board' : pairLike ? ` (${E.TIER[made.tier]})` : ''}${made.draw ? `, with a ${E.DRAW[made.draw]}` : ''}.` : '';
    return { ...base, kind: 'model', topic, status, best: bestRow.type, accept: types, options: rows, tol, evErr: Math.max(...m.errs), flips,
      hint: `${hand} ${L.call ? `You need ${pct(need)} to call. Which hands in their range do you beat?` : 'Would worse hands call a bet? Would better hands fold?'} ${foes.length > 1 ? 'You must get past several players.' : cap(ranges[0].about)}`.trim() };
  }

  // Judge an action with the same object that produced the explanation.
  function grade(an, action) {
    const row = an.options.find(o => o.type === action.type && (o.type !== 'raise' || o.to === action.to)) || an.options.find(o => o.type === action.type);
    if (!row) throw new Error('Action not analysed');
    const typeOk = an.accept.includes(row.type), best = an.kind === 'model' ? an.options.reduce((a, r) => r.ev > a.ev ? r : a) : null;
    const cost = best ? Math.max(0, best.ev - row.ev) : null, word = an.kind === 'chart' ? an.word[an.best] : an.best === 'raise' && !an.call ? 'bet' : an.best;
    let ok, title;
    if (!typeOk) { ok = false; title = `Better: ${word}`; }
    else if (!row.ok) { ok = null; title = 'Right idea, costly size'; }
    else if (an.status === 'clear' && (an.accept.length === 1 || row.type === an.best)) { ok = true; title = 'Good decision'; }
    else { ok = null; title = 'Reasonable: this one is close'; }
    const kind = t => t === 'raise' && !an.call ? 'bet' : t;
    return { ok, title, cost, chosen: row.label, err: ok === false ? `${kind(row.type)}>${kind(an.best)}` : null };
  }

  // ---------- drill spots: real situations taken from simulated hands ----------
  function findSpot(want, r, maxTries = 4000) {
    for (let t = 0; t < maxTries; t++) {
      const styles = Array.from({ length: 6 }, () => Z.pick(B.TABLE, r)), hero = Math.floor(r() * 6); styles[hero] = 'balanced';
      const cfg = { stacks: Array(6).fill(200), button: Math.floor(r() * 6), deck: E.shuffle(E.deck(), r).slice(0, 17) }; let hit = false;
      const { h } = B.play(cfg, styles, r, (g, i, mem) => hit = i === hero && g.street > 0 && want(g, i, mem, g.alive().length - 1, E.classify(g.hole[i][0], g.hole[i][1], g.board), r));
      if (hit) return { h: PA.game.pack({ ...cfg, styles, hero, actions: h.actions }) };
    }
    throw new Error('No spot found');
  }
  function buildSpot(s) {
    const h = PA.game.pack(s.h); PA.game.replay(h); const an = analyze(h), g = advance(h);
    return { type: 'choice', prompt: `You are ${an.pos}. The pot is ${bb(an.pot)}${an.call ? ` and it costs ${bb(an.call)} to call` : g.alive().some(j => j !== h.hero && g.acted[j] !== null) ? ' and it is checked to you' : ' and you are first to act'}. What do you do?`, spot: h, analysis: an,
      choices: an.options.map(o => ({ id: o.id, label: o.label })), accept: an.options.filter(o => o.ok).map(o => o.id), status: an.status, hint: an.hint, facts: an.facts, advice: an.advice, assume: an.assume, board: g.board };
  }
  const checkedTo = (g, i) => g.level === 0 && g.alive().every(j => j === i || g.acted[j] !== null);
  const spot = (id, topic, title, want) => { Z.def(id, topic, title, r => findSpot(want, r), buildSpot); Z.G[id].slow = true; };
  spot('river', 'odds', 'River: call, fold or raise', (g, i, m, n, t, r) => g.street === 3 && n === 1 && g.level > 0 && (t.tier > 0 || r() < 0.15));
  spot('cbet', 'cbet', 'C-bet or check', (g, i, m, n) => g.street === 1 && n === 1 && m.last === i && checkedTo(g, i));
  spot('value', 'value', 'Value bet or check', (g, i, m, n, t) => g.street === 3 && n === 1 && checkedTo(g, i) && t.tier >= 2);
  spot('bluff', 'bluff', 'Bluff or give up', (g, i, m, n, t) => g.street >= 2 && n === 1 && checkedTo(g, i) && t.tier <= 1);
  spot('multiway', 'multiway', 'Multiway decision', (g, i, m, n, t, r) => n >= 2 && (t.tier + t.draw > 0 || r() < 0.3));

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
