// Question generators. A question is always rebuilt from a small JSON `spec`, so missed spots can come back
// exactly as they were, and the answer key and the explanation are computed from the same numbers.
PA.def('quiz', function (PA) {
  const E = PA.engine, O = E.odds, Ch = PA.charts;
  const TOPICS = { rules: 'Rules and hand rankings', betting: 'Betting rules', position: 'Position', open: 'Opening preflop', vsraise: 'Facing a raise', vs3bet: 'Facing a 3-bet',
    odds: 'Pot odds and calling', ev: 'Expected value', outs: 'Outs', implied: 'Implied odds', ranges: 'Ranges and combos', bayes: 'Bayes updating',
    cbet: 'C-betting', value: 'Value betting', bluff: 'Bluffing', multiway: 'Multiway pots', limp: 'Limpers', types: 'Player types', turn: 'Turn play', catch: 'Bluff-catching', spr: 'Stack-to-pot ratio', bankroll: 'Bankroll and variance' };
  const pick = (a, r) => a[Math.floor(r() * a.length)], int = (a, b, r) => a + Math.floor(r() * (b - a + 1));
  const n1 = x => String(+x.toFixed(1) + 0), pct = x => (x * 100).toFixed(1) + '%', bb = x => (x < 0 && n1(-x) !== '0' ? '−' : '') + n1(Math.abs(x)) + 'bb';
  const deal = (n, r) => { const d = E.deck(); for (let i = 0; i < n; i++) { const j = i + Math.floor(r() * (52 - i)); [d[i], d[j]] = [d[j], d[i]]; } return d.slice(0, n); };
  const S = E.strs, C = E.cards;
  const list = cs => cs.map(c => E.RANKS[c >> 2] + E.SYM[c & 3]).join(' ');
  const until = (f, r) => { for (let i = 0; i < 5000; i++) { const x = f(r); if (x) return x; } throw new Error('generator found nothing'); };
  const inRange = (x, a, b) => { if (typeof x !== 'number' || !(x >= a && x <= b)) throw new Error('Bad question data'); return x; };
  // sign: 1 = an answer on the wrong side of zero is wrong even if it is close; 2 = zero is wrong too.
  const number = (q, answer, tol, unit, sign = 0) => ({ ...q, type: 'number', answer, tol, unit, sign });
  const choice = (q, choices, accept, status = 'clear') => ({ ...q, type: 'choice', choices: choices.map(c => Array.isArray(c) ? { id: c[0], label: c[1] } : { id: c, label: c }), accept, status });
  const known = (h, n) => { const c = C(h); if (n && c.length !== n) throw new Error('Bad question data'); return c; };
  const distinct = (...a) => { if (new Set(a.flat()).size !== a.flat().length) throw new Error('Duplicate cards'); };

  const five = cs => { let top = -1, out = null; for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) { const k = cs.filter((_, i) => i !== a && i !== b), v = E.evaluate(k.slice(0, 2), k.slice(2)); if (v > top) { top = v; out = k; } } return out.sort((x, y) => (y >> 2) - (x >> 2)); }; // best five of seven
  // Why a starting hand is a raise or a fold, in words. This is strategy opinion.
  function handReason(cls, act) {
    const a = E.RANKS.indexOf(cls[0]), b = E.RANKS.indexOf(cls[1]), pair = cls.length === 2, suited = cls[2] === 's';
    if (act === 'raise') return pair ? (a >= 8 ? `${cls} is ahead of most hands that call, so build the pot now.` : `${cls} can win at once, and it can flop a set.`) : a >= 10 && b >= 8 ? `${cls} makes top pair with a good kicker, so raise while you are ahead.` : a === 12 ? `Holding an ace makes AA and AK less likely for them${suited ? ', and the hand can still make a flush' : ''}.` : suited ? `${cls} can win at once, and it can still make a flush or straight when called.` : `${cls} is good enough from this seat, where few players are left.`;
    return pair ? `${cls} usually needs a set, which comes only about one flop in eight.` : a === 12 ? `When you pair the ace, a better ace often beats you.` : a >= 9 && !suited ? `${cls} mostly makes second-best pairs that cost you money.` : suited ? `Being suited helps only a little: a flopped flush comes less than 1% of the time.` : `${cls} rarely makes a hand you can be happy with.`;
  }
  const edge = (kind, key, cls) => { const t = Ch.table(kind, key), me = (t[cls] || ['fold']).join(), i = E.CLASSES.indexOf(cls); return me.includes(',') || [i % 13 ? i - 1 : -1, i % 13 < 12 ? i + 1 : -1, i - 13, i + 13].some(j => E.CLASSES[j] && (t[E.CLASSES[j]] || ['fold']).join() !== me); }; // is a neighbouring hand played differently?
  const playable = hole => { const c = E.classOf(...hole); return Ch.actions('open', 'BTN', c).includes('raise') || edge('open', 'BTN', c); };

  const G = {}; // name -> { topic, name, make(rnd) -> spec, build(spec) -> question }
  const def = (id, topic, name, make, build) => G[id] = { topic, name, make: r => ({ g: id, ...make(r) }), build };

  // ----- rules -----
  def('winner', 'rules', 'Who wins', r => until(() => {
    const d = deal(9, r), a = E.evaluate(d.slice(0, 2), d.slice(4)), b = E.evaluate(d.slice(2, 4), d.slice(4));
    return E.category(Math.max(a, b)) >= (r() < 0.7 ? 1 : 0) && (a === b || Math.abs(E.category(a) - E.category(b)) < 2) && { a: S(d.slice(0, 2)), b: S(d.slice(2, 4)), board: S(d.slice(4)) };
  }, r), s => {
    const a = known(s.a, 2), b = known(s.b, 2), bd = known(s.board, 5); distinct(a, b, bd);
    const x = E.evaluate(a, bd), y = E.evaluate(b, bd), w = x > y ? 'A' : x < y ? 'B' : 'split';
    return choice({ prompt: 'Who wins at showdown?', show: [['Hand A', a], ['Hand B', b], ['Board', bd]], hint: 'Find the best five cards out of seven for each player. Kickers count only if they make the best five.',
      facts: [`Hand A has ${E.describeA(x)}: ${list(five([...a, ...bd]))}.`, `Hand B has ${E.describeA(y)}: ${list(five([...b, ...bd]))}.`, w === 'split' ? 'The best five cards are equal, so the pot is split.' : `Hand ${w} wins${E.describe(x) === E.describe(y) ? ' on the next highest cards (kickers)' : ''}.`] },
    [['A', 'Hand A'], ['B', 'Hand B'], ['split', 'Split pot']], [w]);
  });

  def('minraise', 'betting', 'Smallest legal raise', r => { const B = int(2, 12, r), R = B * 2 + int(0, 10, r); return { B, R }; }, s => { inRange(s.B, 0.5, 500); inRange(s.R, 2 * s.B, 2000); const x = 2 * s.R - s.B;
    return number({ prompt: `Flop, deep stacks. A player bets ${bb(s.B)} and the next raises to ${bb(s.R)}. What is the smallest total you can re-raise to, in bb?`, hint: 'How much did the last raise add? You must add at least that much again.',
      facts: [`The raise added ${n1(s.R)} − ${n1(s.B)} = ${bb(s.R - s.B)}. So the next must be at least ${n1(s.R)} + ${n1(s.R - s.B)} = ${bb(x)}.`] }, x, 0, 'bb'); });
  def('mainpot', 'betting', 'What can you win?', r => ({ a: int(4, 40, r), n: int(2, 4, r), f: int(0, 4, r) }), s => { inRange(s.a, 1, 500); inRange(s.n, 1, 5); inRange(s.f, 0, s.a); const x = s.a * (s.n + 1) + s.f;
    return number({ prompt: `You are all in for ${bb(s.a)}. ${s.n} opponents cover you and put in more.${s.f ? ` Another player put in ${bb(s.f)} and folded.` : ''} How big is the pot you can win, your own chips included?`, hint: 'You can win only as much from each player as you put in yourself. Folded chips stay in.',
      facts: [`${s.n + 1} × ${n1(s.a)}${s.f ? ` + ${n1(s.f)}` : ''} = ${bb(x)}. Everything above that is a side pot you cannot win.`] }, x, 0, 'bb'); });
  const PRE = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], POST = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];
  def('order', 'position', 'Who acts when', r => { const n = int(3, 4, r), left = PRE.slice(), seats = []; while (seats.length < n) seats.push(left.splice(Math.floor(r() * left.length), 1)[0]); return { seats: PRE.filter(p => seats.includes(p)), st: pick(['preflop', 'flop', 'flop', 'turn', 'river'], r), end: pick(['first', 'last'], r) }; }, s => {
    if (!Array.isArray(s.seats) || s.seats.length < 2 || !s.seats.every(p => PRE.includes(p)) || !['preflop', 'flop', 'turn', 'river'].includes(s.st) || !['first', 'last'].includes(s.end)) throw new Error('Bad question data');
    const line = (s.st === 'preflop' ? PRE : POST).filter(p => s.seats.includes(p)), x = s.end === 'first' ? line[0] : line[line.length - 1];
    return choice({ prompt: `${s.st === 'preflop' ? 'Preflop, everyone else is out before the action starts. These players remain' : `These players see the ${s.st}`}: ${PRE.filter(p => s.seats.includes(p)).join(', ')}. Who acts ${s.end}${s.st === 'preflop' ? ', if nobody raises' : ''}?`, hint: s.st === 'preflop' ? 'Preflop starts left of the big blind.' : 'After the flop, start at the small blind and go round to the button.', facts: [`Order: ${line.join(', then ')}.`] }, s.seats, [x]);
  });

  // ----- odds, EV, outs -----
  const bets = [[10, 5], [12, 6], [12, 4], [20, 10], [20, 15], [30, 10], [30, 20], [40, 40], [24, 16], [15, 5], [18, 12], [50, 25], [16, 16], [10, 15], [20, 30], [60, 20], [36, 27]];
  const PB = r => { const [P, B] = pick(bets, r); return { P, B }; };
  const chk = s => { inRange(s.P, 0.5, 1000); inRange(s.B, 0.5, 1000); };
  def('need', 'odds', 'Equity needed to call', PB, s => { chk(s); const t = s.P + s.B, x = O.need(t, s.B);
    return number({ prompt: `The pot is ${bb(s.P)}. Your opponent bets ${bb(s.B)}. What equity do you need to call, if there is no more betting?`, hint: 'Your call divided by the final pot, with your call included.',
      traps: [[100 * s.B / t, 'You left your own call out of the final pot. The pot you play for includes it.'], [100 * s.B / s.P, 'You divided by the pot before the bet. Their bet and your call belong in it too.']],
      facts: [`${n1(s.B)} ÷ (${n1(s.P)} + ${n1(s.B)} + ${n1(s.B)}) = ${pct(x)}.`] }, x * 100, 1, '%'); });
  def('evcall', 'ev', 'EV of a call', r => ({ ...PB(r), eq: int(4, 14, r) * 5 }), s => { chk(s); inRange(s.eq, 0, 100); const t = s.P + s.B, x = O.evCall(t, s.B, s.eq / 100);
    return number({ prompt: `The pot is ${bb(s.P)} and your opponent bets ${bb(s.B)} all in. You have ${s.eq}% equity. What is the EV of calling, in bb?`, hint: 'Equity × (what is out there now) − (1 − equity) × your call.', traps: [[s.eq / 100 * t, 'You left out what you lose when you miss: the call itself.'], [s.eq / 100 * s.P - (1 - s.eq / 100) * s.B, 'You left their bet out of the money you can win.'], [s.eq / 100 * (t + s.B) - (1 - s.eq / 100) * s.B, 'You counted your own call as winnings.'], [-x, 'Right size, wrong sign.']],
      facts: [`${s.eq}% × ${n1(t)} − ${100 - s.eq}% × ${n1(s.B)} = ${bb(x)}.`, `You needed ${pct(O.need(t, s.B))}, so calling ${x > 1e-9 ? 'makes' : x < -1e-9 ? 'loses' : 'breaks even, compared with'} ${Math.abs(x) < 1e-9 ? 'folding' : 'money compared with folding'}.`] }, x, 0.5, 'bb', 1); });
  def('bluffneed', 'bluff', 'Folds a bluff needs', PB, s => { chk(s); const x = O.bluffNeed(s.P, s.B);
    return number({ prompt: `The pot is ${bb(s.P)}. You bluff ${bb(s.B)} with a hand that never wins if called. How often must your opponent fold for you to break even?`, hint: 'Risk divided by risk plus reward.', traps: [[100 * O.need(s.P + s.B, s.B), 'That is the price of a call. A bluff risks the bet to win only the pot: bet ÷ (pot + bet).'], [100 - x * 100, 'That is how often they may continue. The question asks how often they must fold.'], [100 * s.B / s.P, 'You divided by the pot alone. Divide by pot plus bet.']],
      facts: [`${n1(s.B)} ÷ (${n1(s.P)} + ${n1(s.B)}) = ${pct(x)}.`, `If they defend more than ${pct(1 - x)} of the time (often called the minimum defence frequency), this bluff loses money.`] }, x * 100, 1, '%'); });
  def('evbluff', 'bluff', 'EV of a bluff', r => ({ ...PB(r), f: int(4, 14, r) * 5 }), s => { chk(s); inRange(s.f, 0, 100); const x = O.evBet(s.P, s.B, s.f / 100, 0);
    return number({ prompt: `The pot is ${bb(s.P)}. You bluff ${bb(s.B)} with no chance if called. You expect a fold ${s.f}% of the time. What is the EV in bb?`, hint: 'Fold% × pot − call% × bet.', traps: [[s.f / 100 * s.P, 'You left out what the bluff loses when it is called.'], [s.f / 100 * (s.P + s.B) - (1 - s.f / 100) * s.B, 'Your own bet coming back is not a win.'], [-x, 'Right size, wrong sign.']],
      facts: [`${s.f}% × ${n1(s.P)} − ${100 - s.f}% × ${n1(s.B)} = ${bb(x)}.`, `Break-even was ${pct(O.bluffNeed(s.P, s.B))} folds.`] }, x, 0.5, 'bb', 1); });
  const drawSpot = (n, r) => until(() => { const d = deal(2 + n, r), h = d.slice(0, 2), b = d.slice(2); if (E.category(E.evaluate(h, b)) > 1) return 0; const o = E.drawOuts(h, b).all.length; return o >= 4 && (o !== 9 && o !== 4 || r() < 0.4) && { h: S(h), b: S(b) }; }, r);
  def('outs', 'outs', 'Count your outs', r => drawSpot(r() < 0.7 ? 3 : 4, r), s => { const h = known(s.h, 2), b = known(s.b); distinct(h, b); if (b.length < 3 || b.length > 4) throw new Error('Bad board'); const o = E.drawOuts(h, b);
    const both = o.flush.filter(c => o.straight.includes(c));
    return number({ prompt: 'How many cards give you a straight or better on the next card, using at least one of your own two cards?', show: [['Your hand', h], ['Board', b]], traps: [[o.flush.length + o.straight.length, both.length ? `You counted ${list(both)} twice: once as a flush card and once as a straight card.` : ''], [o.flush.length, 'You found the flush cards but missed the straight cards.'], [o.straight.length, 'You found the straight cards but missed the flush cards.']].filter(x => x[0] && x[1]), hint: 'Count the flush cards first. Then add only the straight cards you have not already counted.',
      facts: [o.flush.length ? `Flush cards: ${o.flush.length}.` : '', o.straight.length ? `Straight cards: ${o.straight.length}.` : '', o.boat.length ? `Full house or better: ${o.boat.length}.` : '', both.length ? `${list(both)} ${both.length > 1 ? 'are' : 'is'} on both lists, so count ${both.length > 1 ? 'them' : 'it'} once.` : '', `Total: ${o.all.length} outs (${list(o.all)}).`],
      advice: ['These are cards that complete your draw. Some may still lose to a better hand, so treat the count as a ceiling.'] }, o.all.length, 0, 'outs'); });
  def('outsvs', 'outs', 'Outs against a shown hand', r => until(() => { const d = deal(8, r), h = d.slice(0, 2), v = d.slice(2, 4), b = d.slice(4, 4 + (r() < 0.6 ? 3 : 4)); if (E.evaluate(h, b) >= E.evaluate(v, b)) return 0; const o = E.outsVs(h, v, b).win.length; return o >= 2 && o <= 21 && E.category(E.evaluate(v, b)) >= 1 && { h: S(h), v: S(v), b: S(b) }; }, r), s => {
    const h = known(s.h, 2), v = known(s.v, 2), b = known(s.b); distinct(h, v, b); if (b.length < 3 || b.length > 4) throw new Error('Bad board'); const o = E.outsVs(h, v, b);
    return number({ prompt: 'Your opponent shows you their hand. How many cards put you strictly ahead on the next card?', show: [['Your hand', h], ['Opponent', v], ['Board', b]], traps: [[o.win.length + o.tie.length, 'You counted cards that only tie.']], hint: 'Go rank by rank. Check that the card does not also improve your opponent.',
      facts: [`You have ${E.describeA(E.evaluate(h, b))}; they have ${E.describeA(E.evaluate(v, b))}.`, `Outs: ${o.win.length} (${list(o.win)}).`, o.tie.length ? `Another ${o.tie.length} would tie: ${list(o.tie)}.` : ''] }, o.win.length, 0, 'outs'); });
  def('hit', 'outs', 'Chance to hit', r => ({ o: pick([4, 6, 8, 9, 12, 15], r), k: pick([1, 2], r) }), s => { inRange(s.o, 1, 21); inRange(s.k, 1, 2); const x = s.k === 1 ? O.hitNext(s.o, 47) : O.hitByRiver(s.o), rule = s.o * (s.k === 1 ? 2 : 4);
    return number({ prompt: `You are on the flop with ${s.o} outs. About how often do you hit ${s.k === 1 ? 'on the turn alone' : 'by the river, if you see both cards'}? The shortcut answer, or anything within 5 points, counts.`, hint: 'Rule of 2 and 4: outs × 2 for one card, × 4 for two cards.',
      facts: [`Exact: ${pct(x)}. The shortcut gives ${rule}%${Math.abs(rule - x * 100) > 3 ? ', which runs high because you count hitting twice' : ''}.`, 'Use ×4 only when you will see both cards without paying again, for example when you are all in.'] }, x * 100, Math.max(5, Math.abs(rule - x * 100) + 0.01), '%'); });
  def('allin', 'odds', 'Call an all-in or fold', r => until(() => {
    const d = deal(8, r), nb = r() < 0.5 ? 3 : 4, h = d.slice(0, 2), v = d.slice(2, 4), b = d.slice(4, 4 + nb), P = pick([10, 20, 30], r), B = P * pick([0.5, 0.75, 1, 1.5], r);
    if (E.evaluate(h, b) >= E.evaluate(v, b) || E.category(E.evaluate(v, b)) < 1 || E.outsVs(h, v, b).win.length < 3) return 0;
    const gap = E.equityExact(h, v, b).eq - O.need(P + B, B); return Math.abs(gap) > 0.03 && { h: S(h), v: S(v), b: S(b), P, B };
  }, r), s => { chk(s); const h = known(s.h, 2), v = known(s.v, 2), b = known(s.b); distinct(h, v, b); if (b.length < 3) throw new Error('Bad board'); const eq = E.equityExact(h, v, b).eq, t = s.P + s.B, need = O.need(t, s.B), ev = O.evCall(t, s.B, eq);
    return choice({ prompt: `The pot is ${bb(s.P)}. Your opponent goes all in for ${bb(s.B)} and flashes their hand. Call or fold?`, show: [['Your hand', h], ['Opponent', v], ['Board', b]], wrong: { call: `You win only ${pct(eq)} and need ${pct(need)}, so this call loses ${bb(-ev)} on average.`, fold: `You win ${pct(eq)} and need only ${pct(need)}, so folding gives up ${bb(ev)}.` }, hint: `You need ${pct(need)}. Count your outs and use the rule of ${b.length === 3 ? '4' : '2'}.`,
      facts: [`Price: ${n1(s.B)} ÷ ${n1(t + s.B)} = ${pct(need)} needed.`, `Your exact equity is ${pct(eq)} (every remaining board counted).`, `Calling is worth ${bb(ev)}; folding is worth 0.`] }, [['call', 'Call'], ['fold', 'Fold']], [ev > 0 ? 'call' : 'fold'], Math.abs(eq - need) < 0.01 ? 'opinion' : 'clear'); });
  def('implied', 'implied', 'Implied odds', r => until(() => { const s = { ...PB(r), o: pick([4, 8, 9], r) }; s.S = Math.max(s.B * 2, 100 - Math.round(s.P / 2) - s.B); return O.impliedExtra(s.P + s.B, s.B, s.o / 46) <= s.S * 1.2 && s; }, r), s => { chk(s); inRange(s.o, 1, 21); if (s.S !== undefined) inRange(s.S, 0, 1000); const t = s.P + s.B, eq = s.o / 46, x = O.impliedExtra(t, s.B, eq), d = O.need(t, s.B);
    return number({ prompt: `Turn. The pot is ${bb(s.P)} and your opponent bets ${bb(s.B)}${s.S ? `, with ${bb(s.S)} left behind after that` : ''}. You have ${s.o} clean outs (of 46 unseen cards). How many extra bb must you win on the river, on average when you hit, to break even? Answer 0 if the direct price is already enough.`, traps: [[s.B * (46 - s.o) / s.o, 'That is the total you must win. Part of it is already in the middle, so subtract that.']], hint: 'Find the total you must win: call × (46 − outs) ÷ outs. Subtract what is already in the middle.',
      facts: [`Direct price: you need ${pct(d)} and hit ${pct(eq)}.`, `Total needed when you hit: ${n1(s.B)} × ${46 - s.o} ÷ ${s.o} = ${bb(s.B * (46 - s.o) / s.o)}. Already there: ${bb(t)}.`, x ? `Extra needed: ${bb(x)}.` : 'The pot already covers it, so extra needed is 0.', x && s.S ? (x > s.S ? `Only ${bb(s.S)} is left, so even winning everything is not enough. Fold.` : `That is ${pct(x / s.S)} of the ${bb(s.S)} left behind.`) : ''],
      advice: ['Whether you can really win that much depends on stacks behind, how hidden your draw is, and how willing this opponent is to pay.'] }, x, Math.max(1, x * 0.05), 'bb', 2); });

  // ----- ranges and Bayes -----
  def('combos', 'ranges', 'Count combos', r => until(() => { const d = deal(5, r), t = pick(['AA', 'KK', 'QQ', 'AK', 'AKs', 'AQ', 'KQ', 'KQo', 'AQs', 'JJ', 'QQ+', 'AK, QQ+', 'AQ+', 'TT+', 'KK+, AK'], r), k = E.parseRange(t); return E.live(k, d).length < k.length && { t, h: S(d.slice(0, 2)), b: S(d.slice(2)) }; }, r), s => {
    const h = known(s.h, 2), b = known(s.b, 3); distinct(h, b); const all = E.parseRange(s.t), n = E.live(all, [...h, ...b]).length;
    const parts = [...new Set(all.map(k => E.COMBO_CLASS[k]))].map(c => `${c}: ${E.live(E.CLASS_COMBOS[c], [...h, ...b]).length} of ${E.CLASS_COMBOS[c].length}`);
    return number({ prompt: `How many combinations of ${E.live(all, []).length ? s.t.replace(/[^2-9TJQKAso+,\- ]/g, '') : ''} can your opponent hold, given the cards you can see?`, show: [['Your hand', h], ['Board', b]], traps: [[all.length, 'You did not remove the combos that use a card you can see.']], hint: 'A pair has 6 combos, suited 4, offsuit 12. Remove every combo that uses a visible card.',
      facts: [`Unblocked total: ${all.length}. With visible cards removed: ${n}.`, parts.join('; ') + '.'] }, n, 0, 'combos'); });
  def('bayes', 'bayes', 'Update with Bayes', r => ({ v: int(2, 8, r) * 5, a: int(2, 8, r) * 5, pv: pick([60, 70, 80, 90, 100], r), pa: pick([10, 20, 25, 30, 40, 50], r) }), s => { for (const k of ['v', 'a', 'pv', 'pa']) inRange(s[k], 1, 100); const x = s.v * s.pv / 100, y = s.a * s.pa / 100, p = y / (x + y);
    return number({ prompt: `On the river you put your opponent on ${s.v} strong combos and ${s.a} missed combos. They bet strong hands ${s.pv}% of the time and missed hands ${s.pa}%. They bet. What share of their betting hands are bluffs?`, traps: [[100 * s.a / (s.a + s.v), 'That is the share before the bet. Weigh each group by how often it bets.'], [100 - p * 100, 'That is the share of strong hands. The question asks for bluffs.'], [100 * y / x, 'You divided by the strong hands alone. Divide by all the hands that bet.']], hint: 'Multiply each group by how often it bets, then divide the bluffs by the new total.',
      facts: [`Strong hands that bet: ${s.v} × ${s.pv}% = ${n1(x)}. Missed hands that bet: ${s.a} × ${s.pa}% = ${n1(y)}.`, `Bluff share: ${n1(y)} ÷ ${n1(x + y)} = ${pct(p)}. Before the bet it was ${pct(s.a / (s.a + s.v))}.`] }, p * 100, 1.5, '%'); });
  const rangePool = ['QQ+, AK', 'TT+, AQ+', '22+, AT+, KQ', '88+, AJ+, KQs', '99-22, A9s-A2s, 98s-54s', 'AK, AQ, KQ'];
  def('rangeeq', 'ranges', 'Estimate equity against a range', r => until(() => { const d = deal(5, r), t = pick(rangePool, r), k = d.slice(0, 2); return E.classify(k[0], k[1], d.slice(2)).tier + E.classify(k[0], k[1], d.slice(2)).draw > 0 && { t, h: S(k), b: S(d.slice(2)) }; }, r), s => {
    const h = known(s.h, 2), b = known(s.b, 3); distinct(h, b); const ks = E.parseRange(s.t), q = E.equityVsRange(h, ks, b), live = E.live(ks, [...h, ...b]), n = live.filter(k => E.evaluate([E.C1[k], E.C2[k]], b) > E.evaluate(h, b)).length;
    return number({ prompt: `Your opponent has exactly this range: ${s.t.replace(/[^2-9TJQKAso+,\- ]/g, '')}. Estimate your equity. Within 10 points counts.`, show: [['Your hand', h], ['Board', b]], hint: 'First ask what share of the range is ahead of you now. Then adjust for draws on both sides.',
      facts: [`Exact equity: ${pct(q.eq)} (all ${live.length} live combos, all remaining boards).`, `${n} of those ${live.length} combos are ahead of you right now.`] }, q.eq * 100, 10, '%'); });

  // ----- value, multiway, bankroll -----
  def('thin', 'value', 'Is this a value bet?', r => until(() => { const w = int(3, 24, r), l = int(3, 24, r); return Math.abs(w - l) >= 3 && { ...PB(r), w, l }; }, r), s => { chk(s); inRange(s.w, 0, 500); inRange(s.l, 0, 500); if (s.w === s.l) throw new Error('No clear answer'); const d = s.B * (s.w - s.l) / (s.w + s.l), eq = s.w / (s.w + s.l);
    return choice({ prompt: `River, you act last, pot ${bb(s.P)}. If you bet ${bb(s.B)}, you expect calls from ${s.w} worse combos and ${s.l} better combos. Everything else folds, you beat all of it, and nobody raises. Bet or check?`, wrong: { check: `Checking misses value: ${s.w} worse combos pay you and only ${s.l} beat you.`, bet: `More better hands call (${s.l}) than worse ones (${s.w}), so the bet loses money.` }, hint: 'You already win the pot against the hands that fold. Look only at the hands that call.',
      facts: [`When called you win ${s.w} of ${s.w + s.l} = ${pct(eq)}. A river bet when last to act needs more than 50% when called.`, `Compared with checking, betting changes your result by ${bb(d)} each time you are called.`] }, [['bet', 'Bet'], ['check', 'Check']], [d > 0 ? 'bet' : 'check']); });
  def('allfold', 'multiway', 'Everyone must fold', r => ({ f: pick([40, 50, 60, 70], r), n: pick([2, 3], r), ...PB(r) }), s => { chk(s); inRange(s.f, 1, 99); inRange(s.n, 2, 5); const x = (s.f / 100) ** s.n, k = O.bluffNeed(s.P, s.B);
    return number({ prompt: `You bluff into ${s.n} opponents. Each folds ${s.f}% of the time, independently. How often do they all fold?`, hint: 'Multiply the fold chances together.', traps: [[s.f, 'That is the chance for one player. All of them must fold.'], [100 * (1 - (1 - s.f / 100) ** s.n), 'That is the chance that at least one folds. All of them must.']],
      facts: [`${Array(s.n).fill(s.f + '%').join(' × ')} = ${pct(x)}.`, `A ${bb(s.B)} bluff into ${bb(s.P)} needs ${pct(k)}, so with no equity it would ${x > k ? 'profit' : 'lose money'} here.`], advice: ['Real opponents are not fully independent, but the direction holds: each extra player makes a bluff worse.'] }, x * 100, 2, '%'); });
  def('swing', 'bankroll', 'How big are swings?', r => ({ h: pick([2500, 10000, 40000, 90000], r), w: pick([2, 4, 5], r), sd: pick([80, 100], r) }), s => { inRange(s.h, 100, 1e7); inRange(s.w, -100, 100); inRange(s.sd, 10, 300); const b = s.h / 100, e = s.w * b, d = s.sd * Math.sqrt(b);
    return number({ prompt: `You win ${s.w}bb per 100 hands with a standard deviation of ${s.sd}bb per 100. Over ${s.h.toLocaleString('en-US')} hands, what is one standard deviation of your total result, in bb?`, hint: 'Standard deviation grows with the square root of the number of 100-hand blocks.',
      facts: [`${b} blocks of 100. ${s.sd} × √${b} = ${n1(d)}bb. Your expected win is only ${n1(e)}bb.`, `${e > d ? 'The expected win is now larger than one standard deviation.' : 'Luck is still larger than skill over this sample.'}`] }, d, d * 0.03, 'bb'); });

  def('spr', 'spr', 'Stack-to-pot ratio', r => ({ P: int(3, 20, r) * 2, S: int(2, 12, r) * 10 }), s => { inRange(s.P, 1, 500); inRange(s.S, 1, 1000); const x = s.S / s.P;
    return number({ prompt: `The flop is dealt. The pot is ${bb(s.P)} and the smaller stack left is ${bb(s.S)}. What is the stack-to-pot ratio?`, hint: 'Smaller stack left divided by the pot.', traps: [[s.P / s.S, 'Upside down: divide the stack by the pot.'], [(s.S + s.P) / s.P, 'Do not add the pot to the stack.']],
      facts: [`${n1(s.S)} ÷ ${n1(s.P)} = ${n1(x)}.`], advice: [x <= 3.5 ? 'Low. One pair is often enough to get all in.' : x <= 8 ? 'Medium. A strong top pair can bet two or three streets, but be careful when raised.' : 'High. One pair wants a small pot; two pair or better can play a big one.'] }, x, Math.max(0.15, x * 0.05), ''); });

  // ----- preflop charts -----
  const POS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], ACT = { raise: 'Raise', call: 'Call', fold: 'Fold' };
  const grid = cls => E.CLASSES.indexOf(cls);
  const suitUp = (cls, r) => { const k = pick(E.CLASS_COMBOS[cls], r); return S([E.C1[k], E.C2[k]]); };
  // Prefer hands near the edge of the chart; 72o teaches nothing after the first time.
  function edgeHand(kind, key, r, only) {
    const t = Ch.table(kind, key), pool = E.CLASSES.filter(c => !only || only[c]);
    const inside0 = pool.filter(c => t[c]), near = pool.filter(c => { if (t[c]) return false; const i = grid(c); return [i - 1, i + 1, i - 13, i + 13].some(j => E.CLASSES[j] && t[E.CLASSES[j]]); });
    const every = kind === 'open' ? 2 : 3, inside = inside0.filter(c => t[c].length < every); // skip hands where every answer is accepted
    const from = r() < 0.55 ? inside : near.length && r() < 0.85 ? near : pool.filter(c => !t[c]);
    return pick(from.length ? from : inside, r);
  }
  const names = (kind, a) => a === 'raise' ? { open: 'raise', vsOpen: '3-bet', vs3bet: '4-bet' }[kind] : a;
  function chartQ(kind, key, cls, q) {
    const acc = Ch.actions(kind, key, cls), reason = handReason(cls, acc.includes('raise') ? 'raise' : 'fold'), mixed = acc.length > 1, label = acc.map(a => names(kind, a)).join(' or ');
    return choice({ ...q, chart: { kind, key, cls }, status: mixed ? 'mixed' : 'clear', basis: 'opinion', facts: q.facts || [],
      wrong: { raise: `You chose to ${names(kind, 'raise')} with ${cls}. ${acc[0] === 'fold' ? handReason(cls, 'fold') : 'That mostly folds out worse hands and gets called by better ones. It plays well as a call.'}`, call: acc[0] === 'raise' ? `Calling gives everyone a cheap look. ${reason}` : `Calling with ${cls} looks cheap, but ${kind === 'vs3bet' ? 'a re-raise shows a strong range' : 'the raise shows a stronger range than you need to open'}. ${handReason(cls, 'fold')}`, fold: acc.includes('raise') ? `${cls} is too good to fold here. ${reason}` : `${cls} is worth the price. It plays well after the flop, though it does not want a huge pot.` },
      advice: [mixed ? `The simplified chart marks ${cls} as close here: ${label} are all fine. Which is better depends on the table.` : `The simplified chart says ${label} with ${cls} here.`, acc[0] === 'call' ? 'It is strong enough to continue, but a re-raise would mostly be called by better hands.' : reason, q.why || ''] },
    kind === 'open' ? [['raise', 'Raise'], ['fold', 'Fold']] : [['fold', 'Fold'], ['call', 'Call'], ['raise', kind === 'vsOpen' ? '3-bet' : '4-bet']], acc, mixed ? 'mixed' : 'clear');
  }
  const cls2 = s => { const h = known(s.h, 2); return [h, E.classOf(h[0], h[1])]; };
  def('open', 'open', 'Open or fold', r => { const p = pick(POS.slice(0, 5), r); return { p, h: suitUp(edgeHand('open', p, r), r) }; }, s => { const [h, cls] = cls2(s), size = s.p === 'SB' ? 3 : 2.5, behind = 5 - POS.indexOf(s.p);
    return chartQ('open', s.p, cls, { prompt: `You are ${s.p}. Everyone before you folded. 100bb stacks. Raise to ${size}bb or fold?`, show: [['Your hand', h]], seat: s.p, hint: `${behind} player${behind > 1 ? 's' : ''} can still wake up with a hand. The fewer left, the wider you can open.`, why: s.p === 'SB' ? 'From the small blind this course uses raise or fold, to keep things simple. Limping is a real option that it leaves out.' : 'Limping first in is left out of this course: raising can win the blinds at once and builds a pot with initiative.' }); });
  def('vsopen', 'vsraise', 'Facing a raise', r => { const key = pick(Object.keys(Ch.vsOpen), r); return { key, h: suitUp(edgeHand('vsOpen', key, r), r) }; }, s => { const [h, cls] = cls2(s), [me, , op] = s.key.split('_'); if (!Object.hasOwn(Ch.vsOpen, s.key)) throw new Error('No chart'); const size = op === 'SB' ? 3 : 2.5, mine = me === 'BB' ? 1 : me === 'SB' ? 0.5 : 0, pot = size + (op === 'SB' ? 1 : 1.5), c = size - mine;
    return chartQ('vsOpen', s.key, cls, { prompt: `${op} opens to ${size}bb. Everyone else folds to you in the ${me}. Fold, call or 3-bet?`, show: [['Your hand', h]], seat: me, hint: `${op} opens ${op === 'UTG' ? 'the tightest range at the table' : op === 'BTN' || op === 'SB' ? 'a wide range' : 'a medium range'}. ${me === 'BB' ? 'You get a discount because 1bb is already in.' : me === 'SB' ? 'You will be out of position with the big blind still to act.' : 'Players behind you can still raise.'}`,
      facts: [`Calling costs ${bb(c)} to win ${bb(pot)}, so it needs ${pct(O.need(pot, c))} equity if there were no more betting.`] }); });
  def('vs3bet', 'vs3bet', 'Facing a 3-bet', r => { const key = pick(Object.keys(Ch.vs3bet), r); return { key, h: suitUp(edgeHand('vs3bet', key, r, Ch.table('open', key.split('_')[0])), r) }; }, s => { const [h, cls] = cls2(s), [me, where] = s.key.split('_'); if (!Object.hasOwn(Ch.vs3bet, s.key)) throw new Error('No chart');
    const o = me === 'SB' ? 3 : 2.5, t = me === 'SB' ? 9 : where === 'ip' ? 10 : 7.5, pot = t + o + (me === 'SB' ? 0 : where === 'ip' ? 1 : 1.5), who = me === 'SB' ? 'the big blind' : where === 'ip' ? 'the small blind' : 'a player behind you';
    return chartQ('vs3bet', s.key, cls, { prompt: `You opened ${me} to ${o}bb. ${who[0].toUpperCase() + who.slice(1)} 3-bets to ${t}bb and the rest fold. Fold, call or 4-bet?`, show: [['Your hand', h]], seat: me, hint: where === 'ip' ? 'You will act last after the flop, so you can continue a little wider.' : 'You will be out of position after the flop, so tighten up.',
      facts: [`Calling costs ${bb(t - o)} to win ${bb(pot)}, so it needs ${pct(O.need(pot, t - o))} equity if there were no more betting.`] }); });

  // ----- written questions from the lessons -----
  G.s = { build(s) {
    const x = PA.lessons.questions[s.id]; if (!x) throw new Error('No question ' + s.id);
    const ids = E.shuffle(x.a.map((_, i) => i), E.rng(inRange(s.o, 0, 1e9)));
    return { ...choice({ prompt: x.q, hint: x.h || 'Think back to the main idea of the lesson.', facts: x.fact ? [x.why] : [], advice: x.fact ? [] : [x.why] }, ids.map(i => ['a' + i, x.a[i]]), ['a0'], 'clear'), basis: x.fact ? 'math' : 'opinion', topic: x.topic };
  } };

  function build(spec) {
    const g = spec && typeof spec.g === 'string' && Object.hasOwn(G, spec.g) && G[spec.g]; if (!g) throw new Error('Unknown question');
    const q = g.build(spec); return { topic: g.topic, status: 'clear', basis: 'math', advice: [], show: [], ...q, facts: (q.facts || []).filter(Boolean), advice: (q.advice || []).filter(Boolean), spec };
  }
  function grade(q, a) {
    if (q.type === 'number') { const side = q.sign && Math.abs(q.answer) > 0.05 && (a * q.answer < 0 || (q.sign === 2 && a === 0)), good = typeof a === 'number' && isFinite(a) && !side && Math.abs(a - q.answer) <= q.tol + 1e-9; return { ok: good, verdict: good ? 'Correct' : 'Not quite', answer: n1(q.answer) + (q.unit === '%' ? '%' : ' ' + q.unit) }; }
    if (q.analysis) { // postflop spots use the coach's own grade, so drills and table never disagree
      const o = q.analysis.options.find(x => x.id === a), v = PA.coach.grade(q.analysis, o); return { ok: v.ok, verdict: v.title, answer: q.accept.map(i => q.choices.find(c => c.id === i).label).join(' or ') };
    }
    const good = q.accept.includes(a), names = q.accept.map(i => q.choices.find(c => c.id === i).label);
    return { ok: good && q.status !== 'clear' ? null : good, verdict: !good ? 'Not quite' : q.status === 'clear' ? 'Correct' : 'Accepted: this one is close', answer: names.join(' or ') };
  }
  const make = (g, r = Math.random) => G[g].make(r);
  return { G, TOPICS, POS, handReason, edge, playable, five, build, grade, make, pick, int, deal, list, bb, n1, pct, def, choice, number, inRange };
});
