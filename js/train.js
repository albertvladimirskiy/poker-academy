// Turns graded decisions into coaching: why a choice was wrong, which mistakes repeat, what to practise next,
// and XP, levels, streaks and skill ratings. Everything is worked out from the saved decisions. Chips won never count.
PA.def('train', function (PA) {
  const Z = PA.quiz, E = PA.engine, O = E.odds, { pct } = Z, bb = chips => Z.bb(chips / 2), DAY = 864e5;
  // think = the thought that usually leads to it; fix = one line to remember; drill and lesson = where to work on it.
  const LEAKS = {
    loose: { name: 'Playing too many hands', think: '"It looks playable."', fix: 'Seat first, cards second.', drill: 'open', lesson: 'open' },
    tight: { name: 'Folding hands that should play', think: '"I will wait for something better."', fix: 'If the chart opens it, raise it.', drill: 'open', lesson: 'open' },
    dominated: { name: 'Calling raises with hands that are behind', think: '"I would have opened this, so I can call."', fix: 'Their raise shrinks their range. Ask which of those hands you beat.', drill: 'vsopen', lesson: 'vsraise' },
    passive: { name: 'Calling when you should raise', think: '"I do not want to scare them away."', fix: 'Strong hands build pots.', drill: 'vsopen', lesson: 'vsraise' },
    stubborn: { name: 'Not letting go after a re-raise', think: '"I already put money in."', fix: 'Ask who re-raises here, and with what.', drill: 'vs3bet', lesson: 'vs3bet' },
    overfold: { name: 'Folding when the price is good', think: '"They must have it."', fix: 'Price first, fear second.', drill: 'river', lesson: 'odds' },
    payoff: { name: 'Paying off strong hands', think: '"My hand is too good to fold."', fix: 'Before you call, name the bluffs they can have.', drill: 'catch', lesson: 'catch' },
    chase: { name: 'Calling with too little chance to win', think: '"I might get there."', fix: 'Count your outs, then compare with the price.', drill: 'allin', lesson: 'odds' },
    missed: { name: 'Missing value', think: '"What if they have me beaten?"', fix: 'Name three worse hands that call. If you can, bet.', drill: 'value', lesson: 'value' },
    giveup: { name: 'Giving up on good bluffs', think: '"I missed, so I check."', fix: 'Ask how often they fold, then compare with what the bet needs.', drill: 'bluff', lesson: 'bluff' },
    hopeless: { name: 'Bluffing when they will not fold', think: '"I can only win by betting."', fix: 'No folds, no bluff.', drill: 'bluff', lesson: 'bluff' },
    turnbluff: { name: 'Betting hands that only better hands call', think: '"I bet to see where I am."', fix: 'If only better hands call, check.', drill: 'value', lesson: 'value' },
    overplay: { name: 'Raising when a call does the job', think: '"I am probably ahead, so I raise."', fix: 'Ask what worse hands call your raise.', drill: 'river', lesson: 'catch' },
    size: { name: 'Betting far too much', think: '"A big bet ends it now."', fix: 'Risk only what the job needs.', drill: 'cbet', lesson: 'cbet' },
    price: { name: 'Pot odds and EV arithmetic', think: 'The formula slipped.', fix: 'Your call goes into the final pot too.', drill: 'need', lesson: 'odds' },
    count: { name: 'Counting outs and combos', think: 'A card was counted twice or not removed.', fix: 'Count each card once, then remove the ones you can see.', drill: 'outs', lesson: 'outs' }
  };
  const PRICE = ['need', 'evcall', 'bluffneed', 'evbluff', 'implied', 'allfold', 'bayes'], COUNT = ['outs', 'outsvs', 'combos'];

  // Which mistake was this? `an` is the coach's analysis and `v` its grade for the chosen action.
  function leakOf(an, v) {
    if (v.ok !== false) return null; const c = v.type, best = an.best;
    if (c === best) return 'size';
    if (an.kind === 'chart') {
      if (c === 'fold') return an.raises ? 'overfold' : 'tight';
      if (c === 'raise' && best === 'check') return 'loose';
      if (best === 'fold') return an.raises >= 2 ? 'stubborn' : an.raises ? 'dominated' : 'loose';
      return best === 'raise' ? 'passive' : an.raises >= 2 ? 'stubborn' : 'overplay';
    }
    if (c === 'fold') return 'overfold';
    if (c === 'call' && best === 'fold') return an.street === 0 ? 'stubborn' : an.tier > 0 && !an.draw ? 'payoff' : 'chase';
    if (best === 'raise') return an.eq >= 0.5 ? 'missed' : 'giveup';
    if (c === 'raise') return best === 'call' ? 'overplay' : an.tier > 0 ? 'turnbluff' : 'hopeless';
    return null;
  }
  function leakQ(q, a, ok) { // the same for drill questions
    if (ok !== false) return null; const g = q.spec.g;
    if (PRICE.includes(g)) return 'price'; if (COUNT.includes(g)) return 'count';
    if (g === 'allin') return a === 'call' ? 'chase' : 'overfold'; if (g === 'thin') return a === 'check' ? 'missed' : 'turnbluff';
    if (q.chart) { const best = q.accept[0], re = q.chart.kind === 'vs3bet'; return a === 'fold' ? (q.chart.kind === 'open' ? 'tight' : 'overfold') : best === 'fold' ? (re ? 'stubborn' : q.chart.kind === 'open' ? 'loose' : 'dominated') : best === 'raise' ? 'passive' : 'overplay'; }
    return null;
  }

  // ---------- why, in plain words ----------
  const foe = an => an.ranges.length === 1 ? `the ${an.ranges[0].styleName.toLowerCase()} player in ${an.ranges[0].pos}` : 'these players', They = an => an.ranges.length === 1 ? 'they' : 'they all';
  const cap = s => s[0].toUpperCase() + s.slice(1);
  function why(an, v) {
    const c = v.type, best = an.best, eq = an.eq === null ? '' : pct(an.eq), need = pct(an.need), row = v.row, bestRow = an.options.filter(o => o.type === best).sort((x, y) => (y.ev || 0) - (x.ev || 0))[0];
    const say = [];
    if (v.ok !== false) {
      if (an.street === 0 && !an.raises) say.push(c === 'fold' ? `${an.cls} is too weak to play from ${an.pos}. Folding costs nothing.` : c === 'raise' ? `${Z.handReason(an.cls, 'raise')}` : `${an.cls} can see a cheap flop here.`);
      else if (c === 'fold') say.push(`You needed ${need} and had about ${eq} against ${foe(an)}. Folding saves money.`);
      else if (c === 'call') say.push(`You needed ${need} and had about ${eq} against ${foe(an)}.${an.eq < an.need ? ' That is a little short, so this call relies on winning more later.' : ''}`);
      else if (c === 'check') say.push(an.kind === 'chart' ? `${an.cls} can take a free flop.` : an.tier >= 1 && an.tier <= 3 ? 'Your hand can win at showdown, and mostly better hands would call a bet.' : 'A bet would need more folds than you can count on.');
      else say.push(an.kind === 'chart' ? Z.handReason(an.cls, 'raise') : row.called >= 0.5 ? `Worse hands can call: you still win ${pct(row.called)} when they continue.` : `They fold about ${pct(row.foldPct)} of the time, and the bet needs ${pct(O.bluffNeed(an.pot, row.add))} if you never win when called.`);
      if (v.title === 'Right idea, costly size') say.push(`The size is the problem: ${v.chosen.toLowerCase()} risks more than it needs to.`);
      return say;
    }
    if (c === best) say.push(`${cap(v.chosen.toLowerCase())} risks ${bb(row.add)} to win ${bb(an.pot)}. Weaker hands fold and only strong ones call, so you win little and lose a lot.`);
    else if (an.kind === 'chart') {
      if (an.raises === 0) say.push(c === 'fold' ? `You folded ${an.cls} in ${an.pos}, but it is good enough. ${Z.handReason(an.cls, 'raise')}` : best === 'raise' ? `Just calling lets everyone behind you see a cheap flop. ${Z.handReason(an.cls, 'raise')}` : `You played ${an.cls} from ${an.pos}${an.limpers ? ' behind a limper' : ''}. ${Z.handReason(an.cls, 'fold')}`);
      else if (c === 'fold') say.push(`You folded, but ${an.cls} has about ${eq} against ${foe(an)} and needed only ${need}.${best === 'raise' ? ' It is strong enough to re-raise.' : ''}`);
      else if (best === 'fold') say.push(`You need ${need} and have about ${eq} against ${foe(an)}${an.ranges.length === 1 ? `, who plays only about ${pct(an.ranges[0].share)} of hands this way` : ''}.${c === 'raise' ? ' A re-raise mostly gets called by hands that beat you.' : ` ${Z.handReason(an.cls, 'fold')}`}`);
      else if (best === 'raise') say.push(`Calling wins nothing when they would have folded, and it lets others in. ${Z.handReason(an.cls, 'raise')}`);
      else say.push(`A re-raise folds out the hands you beat and gets called by the ones you do not. ${an.cls} does better by calling.`);
    } else if (c === 'fold') say.push(`You needed only ${need} and had ${eq} against the hands ${foe(an)} can have. Folding gives up about ${bb(bestRow.ev)}.`);
    else if (c === 'call' && best === 'fold') say.push(`You need ${need}, but against the hands ${foe(an)} plays this way you win only ${eq}. On average this call loses ${bb(-row.ev)}.`, an.ranges.length === 1 && an.ranges[0].parts[0] && an.ranges[0].parts[0][0].startsWith('Two pair') && an.ranges[0].parts[0][1] > 0.35 ? `They have two pair or better about ${Math.round(an.ranges[0].parts[0][1] * 100)}% of the time here.` : '');
    else if (best === 'raise' && an.eq >= 0.5) say.push(`You are ahead: ${eq} against ${foe(an)}. ${c === 'check' ? 'Checking' : 'Just calling'} wins nothing extra, and when a bet is called you still win ${pct(bestRow.called)}.`);
    else if (best === 'raise') say.push(`You will rarely win by ${c === 'check' ? 'checking' : 'calling'}, but ${They(an)} fold about ${pct(bestRow.foldPct)} to a ${an.call ? 'raise' : 'bet'}. It needs ${pct(O.bluffNeed(an.pot, bestRow.add))} if you never win when called.`);
    else if (an.tier > 0 || best === 'call') say.push(`When ${They(an)} continue you win only ${pct(row.called)}. The hands you beat fold and the hands that beat you stay.${best === 'call' ? ' A call keeps their weaker hands in.' : ' Checking keeps the value your hand has.'}`);
    else say.push(`This bet needs ${pct(O.bluffNeed(an.pot, row.add))} folds if you never win when called, and ${foe(an)} fold${an.ranges.length === 1 ? 's' : ''} about ${pct(row.foldPct)}. ${row.called > 0.02 ? `When called you win ${pct(row.called)}.` : ''}`);
    return say.filter(Boolean);
  }
  function whyQ(q, a, res) { // drills: match the wrong answer to a known slip, or compare the choice with the right one
    if (res.ok !== false) return [];
    if (q.type === 'number') { const t = (q.traps || []).filter(([x]) => Math.abs(a - x) <= Math.max(q.tol, 0.06) && Math.abs(x - q.answer) > q.tol)[0]; return t ? [t[1]] : typeof a === 'number' && isFinite(a) ? [`You were ${a > q.answer ? 'too high' : 'too low'} by ${Z.n1(Math.abs(a - q.answer))}${q.unit === '%' ? ' points' : ' ' + q.unit}.`] : []; }
    if (q.wrong && q.wrong[a]) return [q.wrong[a]];
    return [];
  }

  // ---------- repeated mistakes and the next thing to practise ----------
  const RECENT = 60, AGAIN = 3;
  function habits(results) { // mistakes among the last 60 graded decisions
    const last = results.filter(r => r.ok !== null).slice(-RECENT), n = {}; for (const r of last) if (r.leak && LEAKS[r.leak]) n[r.leak] = (n[r.leak] || 0) + 1;
    return Object.entries(n).map(([id, k]) => ({ id, n: k, of: last.length, ...LEAKS[id] })).sort((a, b) => b.n - a.n);
  }
  const known = st => { const nx = PA.lessons.next(st); return Object.keys(Z.TOPICS).filter(t => (st.lessons[t] || {}).passed || t === (nx && nx.id) || t === 'odds' || t === 'outs' || t === 'rules'); };
  // Always returns something that can be opened right now.
  function next(st, now = Date.now()) {
    const h = habits(st.results).find(x => x.n >= AGAIN), due = Object.values(st.srs).filter(x => x.due <= now).length;
    if (h) return { kind: 'leak', id: h.id, go: 'drills/' + h.drill, g: h.drill, button: `Drill: ${Z.G[h.drill].name}`, title: h.name, why: `This came up ${h.n} times in your last ${h.of} graded decisions. ${h.fix}`, lesson: h.lesson };
    if (due) return { kind: 'review', go: 'drills/review', button: `Review ${due} missed spot${due > 1 ? 's' : ''}`, title: 'Spots you missed are due', why: 'Seeing a mistake again after a gap is what makes the fix stick.' };
    const w = ratings(st.results).filter(t => t.settled && t.rating < 75 && gens(t.id).length).sort((a, b) => a.rating - b.rating)[0];
    if (w) return { kind: 'skill', id: w.id, go: 'drills/' + gens(w.id)[0], g: gens(w.id)[0], button: `Drill: ${w.name}`, title: `Your lowest skill is ${w.name.toLowerCase()}`, why: `Rated ${w.rating} of 100, counting recent decisions most.` };
    const l = PA.lessons.next(st); if (l) return { kind: 'lesson', id: l.id, go: 'learn/' + l.id, button: `Lesson: ${l.title}`, title: 'Next on your path', why: 'No mistake is repeating, so learn something new.' };
    return { kind: 'play', go: 'table', button: 'Play at the table', title: 'No clear weakness', why: 'All lessons are passed and no mistake is repeating. Play hands and let the coach look for new ones.' };
  }
  const gens = topic => Object.keys(Z.G).filter(g => Z.G[g].make && Z.G[g].topic === topic);

  // ---------- XP, levels, ratings, streak ----------
  // e = 1 marks decisions that are easy, such as folding 7-2. They count for little, so folding junk cannot farm a level.
  const xpOf = r => r.ok === true ? (r.e ? 2 : 10) : r.ok === null ? (r.e ? 1 : 5) : 0, TOP = 20, need = n => 50 * n * (n - 1);
  const NAMES = ['Beginner', 'Beginner', 'Beginner', 'Student', 'Student', 'Student', 'Regular', 'Regular', 'Regular', 'Solid', 'Solid', 'Solid', 'Solid', 'Sharp', 'Sharp', 'Sharp', 'Sharp', 'Expert', 'Expert', 'Expert'];
  function level(results) { const xp = results.reduce((s, r) => s + xpOf(r), 0); let n = 1; while (n < TOP && xp >= need(n + 1)) n++; return { xp, n, name: NAMES[n - 1], from: need(n), to: n < TOP ? need(n + 1) : null }; }
  // Rating: share of good decisions, recent ones weighing more (half as much every 25), pulled toward 50 until there is enough data.
  function ratings(results) {
    const T = {}, seen = {};
    for (let i = results.length - 1; i >= 0; i--) { const r = results[i], t = T[r.topic] = T[r.topic] || { good: 0, w: 0, n: 0 }; if (r.ok === null) continue; const w = 0.5 ** ((seen[r.topic] = (seen[r.topic] || 0) + 1) / 25) * (r.e ? 0.25 : 1); t.w += w; t.n += r.e ? 0.25 : 1; if (r.ok) t.good += w; }
    return Object.entries(T).filter(([id]) => Z.TOPICS[id]).map(([id, t]) => ({ id, name: Z.TOPICS[id], rating: Math.round(100 * (t.good + 2) / (t.w + 4)), n: t.n, settled: t.n >= 8 }));
  }
  function overall(results) { const r = ratings(results).filter(t => t.settled); return r.length ? Math.round(r.reduce((s, t) => s + t.rating, 0) / r.length) : null; }
  const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const back = (key, n = 1) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d - n, 12).getTime()); }; // noon avoids clock changes
  function streak(days, today = dayKey()) { let k = days[today] ? today : back(today), n = 0; while (days[k]) { n++; k = back(k); } let best = n; for (const s in days) if (!days[back(s)]) { let c = 1, q = s; const fwd = x => back(x, -1); while (days[fwd(q)]) { q = fwd(q); c++; } best = Math.max(best, c); } return { now: n, best, doneToday: !!days[today] }; }

  // ---------- the daily session ----------
  // Up to 3 due reviews, then your main weakness, a lesson hand, and a mix of topics you have reached. About 40 seconds each.
  const SIZE = 14, MINUTES = 10, ENOUGH = 8;
  function plan(st, rnd = Math.random, now = Date.now()) {
    const due = Object.values(st.srs).filter(x => x.due <= now).sort((a, b) => a.due - b.due).slice(0, 3).map(x => ({ spec: x.spec, why: 'A spot you missed' })), nx = next(st, now), ok = known(st);
    const focus = nx.g || (nx.kind === 'lesson' && gens(nx.id)[0]) || null, mix = ok.flatMap(gens).filter(g => g !== focus), spots = mix.filter(g => Z.G[g].slow || ['open', 'vsopen', 'vs3bet'].includes(g)), l = PA.lessons.next(st) || Z.pick(PA.lessons.list, rnd);
    const hands = (PA.hands ? PA.hands.of(l.id) : []).slice(0, 2).map(h => ({ hand: h.id, why: 'At the table' })), out = [...due];
    for (let i = 0; i < 4 && focus; i++) out.push({ g: focus, why: nx.kind === 'leak' ? 'Your repeated mistake' : 'Your focus' });
    out.push(...hands); for (let i = 0; out.length < SIZE; i++) out.push({ g: Z.pick(i % 2 && spots.length ? spots : mix.length ? mix : ['winner'], rnd), why: 'Mixed practice' });
    return out;
  }
  return { LEAKS, leakOf, leakQ, why, whyQ, habits, next, gens, known, xpOf, level, ratings, overall, dayKey, back, streak, plan, SIZE, MINUTES, ENOUGH, AGAIN };
});
