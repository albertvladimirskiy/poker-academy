// Lesson text and written questions. In `questions`, the FIRST answer is the correct one (it is shuffled on screen).
// `fact: true` marks rules and arithmetic; everything else is shown as strategy advice.
PA.def('lessons', function (PA) {
  const E = PA.engine, O = E.odds, { pct, bb, n1 } = PA.quiz;
  const eqHH = (a, b, board = '') => E.equityExact(E.cards(a), E.cards(b), board ? E.cards(board) : []).eq;
  const c = s => `<span class="cards" data-cards="${s}"></span>`; // the app draws the cards
  const questions = {};
  let topic = '';
  const Q = (id, q, a, why, o = {}) => { if (questions[id]) throw new Error('Duplicate question ' + id); questions[id] = { q, a, why, topic, ...o }; return id; };
  const list = [];
  function lesson(t, title, body, example, practice, drills, qs) { topic = t; list.push({ id: t, title, body, example, practice, drills, statics: qs() }); }
  const F = { fact: true };

  lesson('rules', 'Hands and showdown', `
    <p>In Texas Hold'em you get two private cards. Up to five shared cards arrive in three steps: the <b>flop</b> (three cards), the <b>turn</b> (one) and the <b>river</b> (one). At showdown, each player makes the best <b>five-card</b> hand from the seven available.</p>
    <p>From best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, one pair, high card.</p>
    <p>Three things trip up new players:</p>
    <ul><li><b>Only five cards count.</b> If two players share the same best five, they split, even if a sixth card differs.</li>
    <li><b>Kickers</b> break ties, but only when they make the best five.</li>
    <li>The ace can be low in A-2-3-4-5 (the wheel, the lowest straight) or high in T-J-Q-K-A. It cannot sit in the middle: Q-K-A-2-3 is nothing.</li></ul>`,
  () => { const b = 'KhKd9s9c4d', x = E.evaluate(E.cards('QhJh'), E.cards(b)), y = E.evaluate(E.cards('8s8d'), E.cards(b));
    return `<p>Board: ${c(b)}. You hold ${c('8s8d')} and your opponent holds ${c('QhJh')}.</p><p>You have a pocket pair, but the board already shows two bigger pairs. Your best five are K-K-9-9-8. Theirs are K-K-9-9-Q. They win with the ${y < x ? 'queen' : 'eight'} kicker. Your pair was <b>counterfeited</b>.</p>`; },
  'winner', ['winner'], () => [
    Q('r1', 'Which hand is best?', ['Full house', 'Flush', 'Straight', 'Three of a kind'], 'A full house beats a flush, which beats a straight, which beats three of a kind.', F),
    Q('r2', 'The board is T-J-Q-K-A in mixed suits. You hold a pair of aces in your hand. Your opponent holds a pair of twos. No flush is possible. Who wins?', ['Split pot', 'You', 'Your opponent'], 'Both players play the ace-high straight on the board, so the best five are identical.', F),
    Q('r3', 'Is Q-K-A-2-3 a straight?', ['No', 'Yes'], 'An ace can be the top or bottom of a straight, never the middle.', F),
    Q('r4', 'You hold A-3 and your opponent holds A-2. The board is A-K-Q-J-9 with no flush. What happens?', ['Split pot', 'You win with the 3 kicker', 'Your opponent wins'], 'Both best fives are A-A-K-Q-J. The 3 and the 2 do not play.', F)]);

  lesson('betting', 'Blinds, betting and the table', `
    <p>Two players post forced bets: the <b>small blind</b> (0.5bb) and the <b>big blind</b> (1bb). We measure everything in big blinds, or <b>bb</b>. A normal cash game stack is 100bb.</p>
    <p>There are four betting rounds: preflop, flop, turn, river. On your turn you can fold, check (if nobody has bet), call, bet or raise. A round ends when everyone still in has acted and put in the same amount, or is all in.</p>
    <ul><li><b>Minimum raise:</b> you must raise by at least the size of the last bet or raise. After a bet of 4bb, the smallest raise is to 8bb.</li>
    <li><b>All in for less:</b> you can always put in your last chips. If that is less than a full raise, players who already acted can call or fold, but cannot raise again.</li>
    <li><b>Side pots:</b> you can only win from each opponent as much as you put in yourself.</li>
    <li><b>Big blind option:</b> if nobody raises, the big blind may still raise.</li></ul>`,
  () => `<p>Three players are all in: Ana for 20bb, Ben for 50bb and Cy for 80bb.</p><ul><li>Main pot: 3 × 20 = <b>60bb</b>. All three can win it.</li><li>Side pot: 2 × 30 = <b>60bb</b>. Only Ben and Cy can win it.</li><li>Cy's last 30bb has nobody to call it, so it goes back to Cy.</li></ul><p>If Ana has the best hand, she wins only the main pot. Ben and Cy then compare hands for the side pot.</p>`,
  'minraise', ['minraise', 'mainpot'], () => [
    Q('b1', 'The flop bet is 6bb. What is the smallest legal raise (stacks are deep)?', ['Raise to 12bb', 'Raise to 7bb', 'Raise to 18bb', 'Raise to 9bb'], 'A raise must add at least the last bet: 6 + 6 = 12bb.', F),
    Q('b2', 'A player bets 10bb and the next player raises to 25bb. What is the smallest re-raise?', ['To 40bb', 'To 35bb', 'To 50bb', 'To 26bb'], 'The last raise added 15bb, so the next must add at least 15bb: 25 + 15 = 40bb.', F),
    Q('b3', 'You are all in for 30bb. Two opponents each put in 70bb. How big is the pot you can win, with your own chips included?', ['90bb', '170bb', '30bb', '140bb'], 'You match 30bb from each player: 3 × 30 = 90bb. The rest is a side pot between the other two.', F),
    Q('b4', 'You bet 10bb. A player goes all in for 14bb and everyone else folds. What can you do?', ['Call or fold only', 'Call, fold or re-raise', 'Nothing, the hand is over'], 'The all in added only 4bb, less than a full raise of 10bb, so it does not reopen the betting for you.', F),
    Q('b5', 'Everyone just calls the big blind preflop. The action reaches the big blind. What can they do?', ['Check or raise', 'Only check', 'They must fold or call'], 'The big blind has not acted voluntarily yet, so they keep the option to raise.', F)]);

  lesson('position', 'Position', `
    <p>At a six-player table the seats are UTG, hijack (HJ), cutoff (CO), button (BTN), small blind (SB) and big blind (BB). Preflop, UTG acts first and the big blind last. After the flop, the small blind acts first and the <b>button acts last</b> every time.</p>
    <p>Acting last is called being <b>in position</b>. It helps because:</p>
    <ul><li>You see what others do before you decide.</li><li>You choose the final price: you can check to see a free card, or bet when they show weakness.</li><li>You bluff more accurately and get paid more often.</li></ul>
    <p>So the closer you are to the button, the more hands you can play. Early seats need stronger hands because more players can still wake up with something better.</p>`,
  () => { const n = p => { let k = 0; for (const x of Object.entries(PA.charts.table('open', p))) k += E.CLASS_COMBOS[x[0]].length * (x[1].length > 1 ? 0.5 : 1); return pct(k / 1326); };
    return `<p>Here is how much of all starting hands our simplified charts open from each seat, counting close hands as half:</p><table><tr><th>UTG</th><th>HJ</th><th>CO</th><th>BTN</th></tr><tr><td>${n('UTG')}</td><td>${n('HJ')}</td><td>${n('CO')}</td><td>${n('BTN')}</td></tr></table><p>The button plays far more hands than UTG with the same cards available. The seat is the only difference.</p>`; },
  'order', ['order'], () => [
    Q('p1', 'Which seat acts last on the flop, turn and river if everyone is still in?', ['Button', 'Big blind', 'UTG', 'Cutoff'], 'The button acts last on every round after the flop.', F),
    Q('p2', 'Who acts first after the flop when all six players are in?', ['Small blind', 'UTG', 'Button', 'Big blind'], 'Action starts with the first active player to the left of the button, which is the small blind.', F),
    Q('p3', 'You call a cutoff raise from the big blind. Who has position after the flop?', ['The cutoff', 'You', 'Nobody'], 'The big blind acts before the cutoff on every later round.', F),
    Q('p4', 'Why can you open more hands on the button than UTG?', ['Fewer players are left to act, and you act last after the flop', 'The button gets better cards', 'The blinds must fold to the button', 'Raises are cheaper on the button'], 'Only the two blinds remain, and you will have position on both of them.'),
    Q('p5', 'You have a medium-strength hand. Which situation is easier to play well?', ['Being last to act', 'Being first to act', 'It makes no difference'], 'Acting last lets you check behind for a cheap showdown or a free card.')]);

  lesson('open', 'Opening ranges', `
    <p>When everyone folds to you, this course uses one rule: <b>raise or fold</b>. A raise can win the blinds right away. It also gives you the initiative, because you are the player who showed strength.</p>
    <p>A normal open is <b>2.5bb</b> (3bb from the small blind). Use the same size with every hand so it gives nothing away.</p>
    <p>What makes a good opening hand?</p>
    <ul><li><b>High cards</b> make top pair with a good kicker.</li><li><b>Pairs</b> can flop a set, about one time in eight.</li><li><b>Suited and connected cards</b> make flushes and straights that win big pots.</li></ul>
    <p>Weak offsuit hands like K7o look tempting. From early seats they mostly make second-best pairs. Fold them.</p>
    <p>Learn the shape rather than each cell. See the Charts page for every seat.</p>`,
  () => { const e = O.bluffNeed(1.5, 2.5); return `<p>You are on the button with ${c('Kd9s')} and everyone folds to you. Raising to 2.5bb risks 2.5bb to win the 1.5bb in blinds.</p><p>If you never won after a call, both blinds would need to fold ${pct(e)} of the time. You also win some pots after a call, so the real number is lower. That is why K9o is a raise on the button in our charts and a fold UTG, where five players remain.</p>`; },
  'open', ['open'], () => [
    Q('o1', 'Everyone folds to you UTG with K7 offsuit. What does this course recommend?', ['Fold', 'Call 1bb', 'Raise'], 'K7o is far outside the UTG range. It often makes a second-best pair.'),
    Q('o2', 'Why use the same raise size with every opening hand?', ['So your size does not reveal your hand', 'Because the rules require it', 'To make the pot as large as possible'], 'If you raise bigger only with big pairs, attentive opponents will notice.'),
    Q('o3', 'You hold a pocket pair. Roughly how often do you flop a set or better?', ['About 1 in 8', 'About 1 in 3', 'About 1 in 20', 'About 1 in 2'], `The chance of at least one of your two cards arriving in three is 1 − (48×47×46)/(50×49×48) = ${pct(1 - 48 * 47 * 46 / (50 * 49 * 48))}.`, F),
    Q('o4', 'Which seat should open the fewest hands?', ['UTG', 'Cutoff', 'Button', 'Hijack'], 'UTG has five players left to act, so it plays the tightest range.')]);

  lesson('limp', 'When someone limps', `
    <p>A <b>limp</b> is calling 1bb before the flop when nobody has raised. In casual games it happens all the time. Many limpers have weak or medium hands they do not want to fold.</p>
    <ul><li><b>Raise your good hands.</b> A normal size is 2.5bb plus 1bb for each limper. You want to play against the weak hand alone, with position.</li>
    <li><b>Do not limp along with weak hands.</b> "It is only 1bb" adds up, and weak hands make second-best pairs.</li>
    <li><b>Calling behind</b> is fine with hands that like many players: small pairs and suited connectors, on or near the button.</li>
    <li>In the big blind you may check for free, and raise your strong hands.</li></ul>
    <p>Do not open with a limp yourself. A raise can win the blinds at once. A limp cannot.</p>`,
  () => { const w = x => E.weights(E.live(E.parseRange(x), [])), loose = '22-99, A2s-A9s, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, A2o-A9o, K8o+, Q9o+, J9o+, T9o', q = E.equityMC(E.cards('AcQd'), [w(loose)], [], 20000, E.rng(8)); return `<p>Suppose a limper has a loose range: small pairs, any suited ace or king, and many offsuit high cards. ${c('AcQd')} has ${pct(q.eq)} equity against it before you count your position. That is why you raise instead of calling.</p>`; },
  'limp', ['limp'], () => [
    Q('lm1', 'Two players limp. You have A-Q offsuit on the button. What is a normal raise size?', ['About 4.5bb', 'About 2bb', 'About 15bb', '1bb'], '2.5bb plus 1bb for each limper.'),
    Q('lm2', 'What is the main problem with joining in with J-4 offsuit for 1bb?', ['It mostly makes weak pairs that lose more money later', 'The rules do not allow it', 'It costs too much right away'], 'The first bb is small. The losses come after the flop.'),
    Q('lm3', 'Three players limp and you hold 4-4 on the button. Which plan is reasonable?', ['Call and hope for a set', 'Raise to 50bb', 'Fold, because fours are never playable'], 'A small pair gets a good price to look for a third four.'),
    Q('lm4', 'What can an opening raise do that an opening limp cannot?', ['Win the blinds at once', 'See a flop', 'Make a flush'], 'If everyone folds to a raise, you win. Nobody has to fold to a limp.', F)]);

  lesson('vsraise', 'Facing a raise', `
    <p>When someone raises before you, you have three options: fold, call or <b>3-bet</b> (re-raise).</p>
    <p>Start with <b>who raised</b>. A UTG raise shows a tight range, so you need a stronger hand than you would to open yourself. A button raise is much wider, so you can fight back more.</p>
    <ul><li><b>3-bet for value</b> with hands that are happy to get called: QQ+, AK, and more against late seats.</li>
    <li><b>Call</b> with hands that play well after the flop but do not want a huge pot: medium pairs, suited broadways.</li>
    <li><b>3-bet some bluffs</b> such as A5 suited. The ace makes it less likely they hold AA or AK, and the hand can still make a straight or flush.</li></ul>
    <p>In the big blind you may call more, because 1bb is already in and nobody can raise behind you. In the small blind, prefer 3-bet or fold: you are out of position and the big blind can still squeeze.</p>
    <p>Sizing: about 3 times the raise in position, about 4 times out of position.</p>`,
  () => { const n = O.need(4, 1.5), k = E.live(E.parseRange('AA, AK'), E.cards('Ah5h')).length, k0 = E.parseRange('AA, AK').length; return `<p>The button raises to 2.5bb and you are in the big blind. You call 1.5bb to win 4bb (2.5 + 0.5 + your 1), so you need ${pct(n)} equity before thinking about later betting.</p><p>Now the blocker idea: holding ${c('Ah5h')}, your opponent can have only ${k} combos of AA and AK instead of ${k0}. That makes your 3-bet bluff safer.</p>`; },
  'vsopen', ['vsopen'], () => [
    Q('v1', 'UTG raises and you hold AJ offsuit in the hijack. Why can this be a fold even though you would have opened it yourself?', ['UTG has a strong range that often dominates AJ', 'AJ is never playable', 'You must have a pair to continue'], 'Hands like AK, AQ and big pairs are a large part of a UTG range. AJ often makes a second-best top pair.'),
    Q('v2', 'You have AA and the cutoff raises. What is the standard play in this course?', ['3-bet', 'Just call to trap', 'Fold'], 'Build the pot while you are ahead. Slow-playing invites more players and loses value.'),
    Q('v3', 'Why is A5 suited a popular 3-bet bluff?', ['It blocks AA and AK and can still make strong hands', 'It is the best hand', 'It always wins when called'], 'Holding an ace removes combos of the hands you fear, and suited wheel cards have some equity when called.'),
    Q('v4', 'The button raises to 2.5bb. Which player gets the best price to call?', ['The big blind', 'The small blind', 'They pay the same'], 'The big blind already has 1bb in, so calling costs only 1.5bb. The small blind must add 2bb.', F)]);

  lesson('vs3bet', 'Facing a 3-bet', `
    <p>You opened and someone re-raised. Most of your opening range now folds, and that is fine. You only need to continue often enough that they cannot profit with any two cards.</p>
    <ul><li><b>4-bet for value</b> with your best hands: AA, KK and AK suited. QQ and AK offsuit can 4-bet or call.</li>
    <li><b>Call</b> with strong hands that play well: JJ to 99, AQ suited, KQ suited, especially in position.</li>
    <li><b>Fold</b> weak offsuit hands without regret: KJo, ATo, QJo.</li></ul>
    <p>Your opponent matters a lot. If a very tight player 3-bets, folding JJ or AQ can be right. If a very aggressive player does, continue wider. Our charts assume an average opponent and do not adjust for you.</p>`,
  () => { const pot = 2.5 + 7.5 + 1.5, call = 5; return `<p>You open UTG to 2.5bb with ${c('QsQh')}. The button makes it 7.5bb and the blinds fold. You call 5bb to win ${n1(pot)}bb, so you need ${pct(O.need(pot, call))}.</p><p>Your equity depends on their range. All in before the flop, QQ has ${pct(eqHH('QsQh', 'KdKc'))} against KK and ${pct(eqHH('QsQh', 'AsKd'))} against AK offsuit. Our chart accepts both calling and 4-betting with QQ here, because it depends on how often this opponent bluffs.</p>`; },
  'vs3bet', ['vs3bet'], () => [
    Q('t1', 'You open the cutoff with K9 suited and the big blind 3-bets. How should you feel about folding?', ['Fine: most opens fold to a 3-bet', 'Bad: you must defend every open', 'You must 4-bet'], 'Your opening range is wide. Only its better part continues.'),
    Q('t2', 'A very tight player who 3-bets only QQ+ and AK re-raises you. You hold AJ offsuit. What now?', ['Fold', 'Call', '4-bet for value'], 'Every hand in that range is ahead of AJ, and most of it dominates you.'),
    Q('t3', 'You hold KK and get 3-bet. What does this course recommend by default?', ['4-bet', 'Fold', 'Call and give up without a set'], 'Only AA is ahead. Get more money in.'),
    Q('t4', 'How does position change your calls against a 3-bet?', ['Call wider when you will act last', 'Call wider when you will act first', 'It has no effect'], 'In position it is easier to realise your equity.')]);

  lesson('odds', 'Pot odds and calling', `
    <p>You know this one already, so treat it as a speed check. You can take the mastery check straight away.</p>
    <p>Equity needed = <b>call ÷ (pot after your call)</b>. If your equity is higher, calling beats folding, as long as no more money goes in.</p>
    <table><tr><th>Bet size</th><th>Equity needed</th></tr><tr><td>⅓ pot</td><td>${pct(O.need(4 / 3, 1 / 3))}</td></tr><tr><td>½ pot</td><td>${pct(O.need(1.5, 0.5))}</td></tr><tr><td>⅔ pot</td><td>${pct(O.need(5 / 3, 2 / 3))}</td></tr><tr><td>Pot</td><td>${pct(O.need(2, 1))}</td></tr><tr><td>2 × pot</td><td>${pct(O.need(3, 2))}</td></tr></table>
    <p>The comparison is exact when the call ends the betting: on the river when you act last, or when someone is all in. Earlier, future bets matter too, so pot odds are only the starting point.</p>`,
  () => { const h = 'AhTh', v = 'KsKd', b = 'Kh8h3c5d', eq = eqHH(h, v, b), need = O.need(30, 10); return `<p>Turn. Pot 20bb. Your opponent bets their last 10bb and shows ${c(v)}. You hold ${c(h)} on ${c(b)}.</p><p>Price: 10 ÷ (20 + 10 + 10) = ${pct(need)}. You have nine hearts, but the ${c('3h')} and ${c('5h')} give them a full house, so only seven win. Exact equity is ${pct(eq)}. Calling is worth ${bb(O.evCall(30, 10, eq))}, so <b>fold</b>.</p>`; },
  'allin', ['need', 'allin'], () => [
    Q('d1', 'Your opponent bets the full pot. How much equity do you need to call with no more betting?', ['33.3%', '50%', '25%', '40%'], 'Call 1 to win 2: 1 ÷ 3 = 33.3%.', F),
    Q('d2', 'When are pot odds alone enough to decide a call?', ['When your call ends the betting', 'Always', 'Only preflop'], 'With no more bets to come, only the price and your equity matter.', F),
    Q('d3', 'You have 30% equity and need 25% on the river, closing the action. What is right?', ['Call', 'Fold', 'It depends on whether you feel lucky'], 'Your equity is above the price, so calling has positive EV compared with folding.', F)]);

  lesson('ev', 'Expected value', `
    <p>Expected value, or <b>EV</b>, is the average result of a decision over many repeats. Good poker is choosing the option with the highest EV, not the option that wins most often.</p>
    <p>We measure EV from this moment. Chips already in the pot are no longer yours, so <b>folding is always worth 0</b>.</p>
    <ul><li>Call: equity × pot − (1 − equity) × call.</li><li>Bet: fold% × pot + call% × (what you make when called).</li></ul>
    <p>A decision can be right and still lose the hand. Judge the decision, not the result. The coach in this app does the same.</p>`,
  () => { const x = O.evBet(20, 15, 0.45, 0.2); return `<p>Pot 20bb. You bet 15bb with a draw. You think they fold 45% of the time, and you have 20% equity when called with no more betting.</p><p>45% × 20 + 55% × (20% × 50 − 15) = 9 + 55% × (−5) = <b>${bb(x)}</b>. A draw can bet profitably even though it is usually behind when called.</p>`; },
  'evcall', ['evcall', 'evbluff'], () => [
    Q('e1', 'What is the EV of folding, measured from this decision?', ['0', 'Minus what you already put in', 'It depends on your cards'], 'Chips already in the pot are gone either way, so folding is the zero point.', F),
    Q('e2', 'Option A wins 5bb 80% of the time and loses 10bb 20% of the time. Option B wins 20bb 40% of the time and loses 6bb 60% of the time. Which has the higher EV?', ['Option B', 'Option A', 'They are equal'], 'A: 4 − 2 = 2bb. B: 8 − 3.6 = 4.4bb. B wins less often but earns more.', F),
    Q('e3', 'You make a call that was worth +4bb on average, and lose the pot. Was it a good decision?', ['Yes', 'No', 'Only if you win next time'], 'One result says very little about the quality of a decision.', F)]);

  lesson('outs', 'Outs without double counting', `
    <p>An <b>out</b> is an unseen card that improves you to the hand you want. You know the rule of 2 and 4. The harder part is counting correctly.</p>
    <table><tr><th>Draw</th><th>Outs</th><th>Next card</th><th>By the river (from the flop)</th></tr>${[['Gutshot', 4], ['Open-ender', 8], ['Flush draw', 9], ['Flush draw + gutshot', 12], ['Flush draw + open-ender', 15]].map(([n, o]) => `<tr><td>${n}</td><td>${o}</td><td>${pct(O.hitNext(o, 47))}</td><td>${pct(O.hitByRiver(o))}</td></tr>`).join('')}</table>
    <ul><li><b>Count each card once.</b> With a flush draw and an open-ender, two of the eight straight cards are also flush cards: 9 + 8 − 2 = 15.</li>
    <li><b>Discount dirty outs.</b> A card that completes your straight may also put a third heart on the board or pair it.</li>
    <li>Use × 4 only when you will see both cards for one price.</li></ul>`,
  () => { const h = E.cards('9h8h'), b = E.cards('7h6hKs'), o = E.drawOuts(h, b); return `<p>You hold ${c('9h8h')} on ${c('7h6hKs')}.</p><p>Hearts: ${o.flush.length}. Tens and fives: ${o.straight.length}. The ${E.strs(o.flush.filter(x => o.straight.includes(x))).match(/../g).map(x => c(x)).join(' and ')} are on both lists. Total: <b>${o.all.length}</b>. By the river you get there ${pct(O.hitByRiver(o.all.length))} of the time.</p>`; },
  'outs', ['outs', 'outsvs', 'hit'], () => [
    Q('u1', 'How many outs does a flush draw plus an open-ended straight draw have?', ['15', '17', '13', '9'], '9 flush cards plus 8 straight cards, less the 2 counted twice.', F),
    Q('u2', 'You are on the flop with a flush draw. Your opponent bets and has chips behind. Which shortcut fits the price of this one bet?', ['Outs × 2', 'Outs × 4', 'Outs × 3'], 'This bet buys only the turn card. You may have to pay again to see the river.', F),
    Q('u3', 'You hold two overcards against a likely pair. Why might six outs be too generous?', ['Some of those cards can still leave you behind', 'You always have more', 'Overcards never win'], 'They may hold two pair, a set, or a hand that shares your card with a better kicker.')]);

  lesson('implied', 'Implied odds', `
    <p>Sometimes the direct price is not good enough, but you will win more chips on later streets when you hit. Those future winnings are your <b>implied odds</b>.</p>
    <p>Extra needed = call × (1 − equity) ÷ equity − pot now. Then ask: can I really win that much, on average?</p>
    <p>Implied odds are better when stacks are deep, your draw is hidden, and your opponent has a strong hand they will not fold. They are worse when the draw is obvious or your opponent gives up easily.</p>
    <p><b>Reverse implied odds</b> are the opposite: you hit, and lose more to something better. A low flush draw or the bottom end of a straight often has this problem.</p>`,
  () => { const x = O.impliedExtra(30, 10, 4 / 46); return `<p>Turn, pot 20bb, your opponent bets 10bb. You have a gutshot: 4 outs of 46, or ${pct(4 / 46)}. The price needs ${pct(O.need(30, 10))}.</p><p>To break even you must win another <b>${bb(x)}</b> on the river when you hit. With 40bb behind that is impossible. Fold.</p><p>With an open-ender (8 outs) the same bet needs only ${bb(O.impliedExtra(30, 10, 8 / 46))} more. That is realistic against someone who pays off.</p>`; },
  'implied', ['implied'], () => [
    Q('i1', 'Which situation gives the best implied odds?', ['A hidden straight draw against a strong hand, with deep stacks', 'An obvious four-card flush on the board, short stacks', 'A draw against someone who is already all in'], 'You need chips left to win and an opponent willing to pay them.'),
    Q('i2', 'Your opponent is all in. What are your implied odds?', ['None: there is nothing more to win', 'Very high', 'The same as the pot'], 'No more money can go in, so only the direct price matters.', F),
    Q('i3', 'What are reverse implied odds?', ['The risk of losing more when you hit a second-best hand', 'The chance of missing your draw', 'A discount on your next call'], 'A small flush against a bigger flush is the classic case.', F)]);

  lesson('ranges', 'Thinking in ranges', `
    <p>You rarely know your opponent's exact cards. Instead of guessing one hand, list all the hands they could hold: their <b>range</b>.</p>
    <p>Count in <b>combos</b>. A pair has 6 combos, a suited hand 4, an offsuit hand 12. So AK (16) is more common than AA (6).</p>
    <p><b>Blockers</b> change the count. If you hold an ace, only three aces remain: AA drops from 6 combos to 3, and AK from 16 to 12.</p>
    <p>Then narrow the range street by street. Ask of each group: would they have played it this way?</p>`,
  () => { const h = E.cards('AsQs'), b = E.cards('Qh8d3c'), R = 'QQ+, AK, AQ, KQs', live = E.live(E.parseRange(R), [...h, ...b]), eq = E.equityVsRange(h, live, b).eq, n = (t => E.live(E.parseRange(t), [...h, ...b]).length);
    return `<p>You hold ${c('AsQs')} on ${c('Qh8d3c')}. You put your opponent on ${R}.</p><table><tr><th>Hands</th><th>Combos left</th></tr><tr><td>AA, KK</td><td>${n('KK+')}</td></tr><tr><td>QQ</td><td>${n('QQ')}</td></tr><tr><td>AK</td><td>${n('AK')}</td></tr><tr><td>AQ</td><td>${n('AQ')}</td></tr><tr><td>KQs</td><td>${n('KQs')}</td></tr></table><p>Against all ${live.length} combos you have ${pct(eq)} equity. The many AK combos keep you in good shape, even though AA, KK and QQ beat you.</p>`; },
  'combos', ['combos', 'rangeeq'], () => [
    Q('g1', 'With no cards known, which is dealt more often: AK or QQ?', ['AK, 16 combos against 6', 'QQ, 16 combos against 6', 'They are equal'], 'Unpaired hands have 16 combos (4 suited, 12 offsuit). Pairs have 6.', F),
    Q('g2', 'You hold one king. How many combos of KK can your opponent have?', ['3', '6', '1', '4'], 'Three kings remain: 3 × 2 ÷ 2 = 3 combos.', F),
    Q('g3', 'What is the most useful way to think about an opponent\'s hand?', ['As a set of possible hands with weights', 'As the one hand you fear most', 'As a random hand on every street'], 'Every action makes some hands more likely and others less likely.')]);

  lesson('types', 'Player types', `
    <p>The best play depends on who is across the table. Two questions sort most players: do they play <b>many</b> hands or few, and do they mostly <b>bet</b> or mostly call?</p>
    <table><tr><th>Type</th><th>What you see</th><th>What to do</th></tr>
    <tr><td><b>Loose-passive</b><br>plays a lot, calls a lot</td><td>Limps, calls with any pair, almost never raises</td><td>Bet good hands bigger and more often. Do not bluff. Believe their raises.</td></tr>
    <tr><td><b>Tight</b><br>plays few hands</td><td>Folds a lot, raises only strong hands</td><td>Steal their blinds. Fold medium hands when they bet or raise.</td></tr>
    <tr><td><b>Loose-aggressive</b><br>plays a lot, bets a lot</td><td>Many raises and bluffs</td><td>Call with medium hands more often. Let them bluff.</td></tr>
    <tr><td><b>Tight-aggressive</b><br>picks good hands, plays them fast</td><td>Few hands, but bets them</td><td>Play solid hands in position and stay out of their way otherwise.</td></tr></table>
    <p>You need to see several hands before you label somebody. Until then, play your normal game. Real people also change with their mood and results.</p>`,
  () => `<p>The same river bet of half the pot, from two players. You hold a medium pair that beats only bluffs, and you need ${pct(O.need(3, 1))}.</p><ul><li>A tight player bluffs with 1 bet in 10. You win 10% of the time. Fold.</li><li>A loose-aggressive player bluffs with 4 bets in 10. You win 40% of the time. Call.</li></ul><p>Nothing changed but the player.</p>`,
  'q:ty1', ['types'], () => [
    Q('ty1', 'A player who has only called all night suddenly raises your river bet. What does it usually mean?', ['A very strong hand', 'A bluff', 'A weak pair', 'Nothing'], 'Passive players rarely raise without a big hand.'),
    Q('ty2', 'Which change is best against a player who calls with any pair?', ['Bet good hands more often and bigger', 'Bluff more', 'Check your good hands'], 'They pay you with worse hands and do not fold to bluffs.'),
    Q('ty3', 'The blinds fold almost everything. What do you do on the button?', ['Open more hands than usual', 'Open fewer hands', 'Limp more'], 'When both fold you win 1.5bb at once.'),
    Q('ty4', 'A loose-aggressive player bets the river. You have a medium pair. Compared with a tight player making the same bet, you should…', ['Call more often', 'Call less often', 'Always raise'], 'Their betting range contains more bluffs, so your pair wins more often.'),
    Q('ty5', 'You have seen a new player play one hand, a big bluff. What is the sensible conclusion?', ['Too little to go on yet', 'They always bluff', 'They will not bluff again'], 'One hand tells you very little. Watch for a pattern.'),
    Q('ty6', 'You win 40% of the time when you call a half-pot bet. The price needs 25%. What is right?', ['Call', 'Fold'], '40% is more than 25%, so the call makes money.', F)]);

  lesson('bayes', 'Updating with Bayes', `
    <p>Each action is evidence. Bayes' rule tells you how to update a range:</p>
    <p class="formula">new weight = old combos × chance they would act this way with that hand</p>
    <p>Do this for each group of hands, then compare the totals. Two mistakes are common:</p>
    <ul><li>Forgetting the starting count. If they had very few bluffs to begin with, even an eager bluffer shows up with few.</li>
    <li>Forgetting the style. A bet from a loose-passive player who rarely bets means much more than the same bet from an aggressive one.</li></ul>
    <p>The coach at the table does exactly this. It starts from the bot's preflop range and multiplies by how that bot plays each hand.</p>`,
  () => { const f = (x) => 20 * x / (20 * 0.9 + 20 * x); return `<p>River. You think they hold 20 strong combos and 20 missed draws. They bet strong hands 90% of the time. The pot was 20bb and they bet 20bb, so your bluff-catcher needs ${pct(O.need(40, 20))}.</p><ul><li>An aggressive player bets missed draws 60% of the time. Bluffs: 12 of 30, or <b>${pct(f(0.6))}</b>. Call.</li><li>A passive player bets them 10% of the time. Bluffs: 2 of 20, or <b>${pct(f(0.1))}</b>. Fold.</li></ul><p>Same cards, same bet, different answer.</p>`; },
  'bayes', ['bayes'], () => [
    Q('y1', 'A player who almost never raises the river suddenly raises. What should happen to your estimate of their strength?', ['It should go up a lot', 'It should not change', 'It should go down'], 'If they raise strong hands sometimes and weak hands almost never, a raise is strong evidence.'),
    Q('y2', 'They have 30 value combos and 10 bluff combos, and they bet all of them. What share of the bets are bluffs?', ['25%', '10%', '33%', '50%'], '10 ÷ (30 + 10) = 25%.', F),
    Q('y3', 'They have 12 value combos and 24 missed draws. They always bet value and bet a quarter of missed draws. What share of the bets are bluffs?', ['33.3%', '66.7%', '25%', '50%'], 'Bluffs that bet: 24 × 25% = 6. 6 ÷ (12 + 6) = 33.3%.', F)]);

  lesson('cbet', 'Continuation betting', `
    <p>You raised preflop, and the flop arrives. A bet now is a <b>continuation bet</b>, or c-bet. It often works because most hands miss most flops, and you are the one who showed strength.</p>
    <p>Bet more often when:</p>
    <ul><li>you face one opponent rather than several;</li><li>the board is dry and high, such as K-7-2 with three suits, which tends to fit the raiser;</li><li>you have a strong hand, or a draw that can improve.</li></ul>
    <p>Check more often when the board is low and connected, such as 8-7-6, which tends to help the caller. Also check medium hands that hate being raised.</p>
    <p>Match your size to your goal. A small bet of about a third of the pot needs few folds. Larger bets suit wet boards, where draws should pay.</p>`,
  () => { const s = O.bluffNeed(6, 2), l = O.bluffNeed(6, 6); return `<p>You raise, one player calls, and the pot is 6bb. You miss the flop.</p><p>A 2bb c-bet needs ${pct(s)} folds to break even with no equity. A 6bb c-bet needs ${pct(l)}. On a dry board many opponents fold about as often to the small bet, so the small one risks less for the same result.</p>`; },
  'cbet', ['cbet'], () => [
    Q('c1', 'You raised preflop from the button and the big blind called. Which flop is usually best for a c-bet with a missed hand?', ['K-7-2, three suits', '8-7-6, two hearts', '9-8-7, all one suit'], 'The dry king-high board fits the raiser and gives the caller few draws.'),
    Q('c2', 'You raise, three players call, and you miss the flop. What should you usually do?', ['Check', 'Bet small, someone might fold', 'Bet the pot'], 'All three must fold for a bluff to work, and one of them often has something.'),
    Q('c3', 'You c-bet a third of the pot as a pure bluff. How often must they fold for you to break even?', ['25%', '33%', '50%', '67%'], 'One third ÷ (1 + one third) = 25%.', F),
    Q('c4', 'What is a c-bet?', ['A bet by the player who made the last preflop raise', 'Any bet on the flop', 'A call followed by a bet'], 'It continues the story you started before the flop.', F)]);

  lesson('value', 'Value betting', `
    <p>A <b>value bet</b> wants a call from worse hands. Against beginners and loose players, this is where most of your profit comes from.</p>
    <p>Before you bet, name three worse hands that would call. If you cannot, it is not a value bet.</p>
    <p>On the river, when you act last, the test is simple: when you are <b>called</b>, you must win more than half the time. Hands that fold do not matter, because you were beating them anyway.</p>
    <ul><li>Against a player who calls too much: bet more hands, and bet bigger.</li><li>Against a tight player: bet fewer medium hands for value.</li><li>If they raise a river value bet and rarely bluff, a fold with one pair is often fine.</li></ul>`,
  () => { const w = 14, l = 6, B = 10; return `<p>River, pot 15bb, you act last with top pair. You bet 10bb. You expect ${w} worse combos and ${l} better combos to call.</p><p>You win ${pct(w / (w + l))} of the time when called. Compared with checking, each call earns you ${bb(B * (w - l) / (w + l))} on average. Many players check here because they fear the ${l} combos and forget the ${w}.</p>`; },
  'thin', ['thin', 'value'], () => [
    Q('l1', 'You act last on the river. When is a value bet better than checking, if they never raise?', ['When you win more than half the time you are called', 'When you win more than half the time overall', 'Only when you have the nuts'], 'Only the hands that call change the result. You already beat the hands that fold.', F),
    Q('l2', 'You have a strong top pair against a very loose-passive player who calls too much. What is the best adjustment?', ['Bet bigger for value', 'Bluff more', 'Check to trap'], 'They pay with worse hands, so charge them. Do not bluff someone who does not fold.'),
    Q('l3', 'You hold the best hand on the river, but no worse hand would call. What does a bet gain compared with checking last?', ['Nothing', 'The whole pot', 'Half the pot'], 'The pot is already yours at showdown. A bet only adds value when something worse pays.', F)]);

  lesson('bluff', 'Bluffing', `
    <p>A <b>bluff</b> wants a better hand to fold. It needs two things: an opponent who can fold, and a believable story.</p>
    <p>Break-even folds = <b>bet ÷ (pot + bet)</b>. A half-pot bluff needs ${pct(O.bluffNeed(2, 1))}, a pot-size bluff needs ${pct(O.bluffNeed(1, 1))}.</p>
    <ul><li><b>Semi-bluff</b> with draws on the flop and turn. You win when they fold and sometimes when they call.</li>
    <li>On the river, bluff with hands that have no showdown value. A medium pair prefers to check.</li>
    <li>Good bluffs hold <b>blockers</b> to the hands that would call.</li>
    <li>Do not bluff players who do not fold. A loose-passive player calls with any pair, so bluff them only when they probably have nothing at all.</li></ul>`,
  () => { const a = O.evBet(20, 10, 0.4, 0), b = O.evBet(20, 10, 0.4, 0.2); return `<p>Pot 20bb, you bet 10bb, and they fold 40% of the time.</p><p>With no equity: 40% × 20 − 60% × 10 = <b>${bb(a)}</b>. With 20% equity when called and no more betting: <b>${bb(b)}</b>. Those extra outs are why draws make better bluffs than nothing at all.</p>`; },
  'bluffneed', ['bluffneed', 'evbluff', 'bluff'], () => [
    Q('f1', 'Which opponent is the worst target for a bluff?', ['A loose-passive player who calls with any pair, when the board gave them one', 'A tight player who folds to pressure', 'A thoughtful regular'], 'A bluff earns only when they fold.'),
    Q('f2', 'What makes a semi-bluff better than a pure bluff?', ['You can still win when called', 'It is always called', 'It costs nothing'], 'The equity you hold when called lowers the number of folds you need.', F),
    Q('f3', 'You reach the river in position with a medium pair and it is checked to you. Why is turning it into a bluff usually poor?', ['It can win at showdown by checking', 'Pairs cannot bluff', 'The bet would be too small'], 'Worse hands fold and better hands call. Checking keeps the value it has.'),
    Q('f4', 'You bluff the size of the pot. How often must they fold for you to break even with no equity?', ['50%', '33%', '67%', '25%'], 'Risk 1 to win 1: 1 ÷ 2 = 50%.', F)]);

  lesson('turn', 'Playing the turn', `
    <p>The turn is where many beginners bet by habit or give up by habit. You bet the flop, somebody called, and a new card arrived. Ask three things:</p>
    <ul><li><b>What changed?</b> An ace or king usually helps the player who raised before the flop. A card that completes a straight or flush usually helps the caller.</li>
    <li><b>What do they still have?</b> A flop call removed their worst hands. Expect pairs and draws.</li>
    <li><b>What is my hand for?</b> Strong hands bet for value. Good draws can bet again as a semi-bluff. Medium hands often check.</li></ul>
    <p>Turn bets are usually bigger than flop bets, about two thirds of the pot, because the hands left on both sides are stronger.</p>
    <p>Giving up on the turn is not weak. With no pair, no draw and a player who likes to call, a second bet burns money.</p>`,
  () => { const need = O.bluffNeed(3, 2); return `<p>The pot is 10.5bb. You bet 7bb with a flush draw. If you never won when called, you would need folds ${pct(7 / 17.5)} of the time.</p><p>But you hit your flush on the river with 9 of 46 cards, ${pct(9 / 46)}. That is why a draw can bet again where a hand with nothing should stop. (A plain two-thirds pot bluff needs ${pct(need)}.)</p>`; },
  'turn', ['turn'], () => [
    Q('tu1', 'You raised, bet the flop and got called. Which turn card usually helps you, the raiser, the most?', ['An ace', 'A card that completes a flush', 'A small card that pairs the board'], 'The raiser has more ace-high hands than the caller.'),
    Q('tu2', 'You bet the flop with nothing. A player who calls a lot called. The turn gives you nothing. What now?', ['Check and give up', 'Bet bigger', 'Always bet again'], 'No draw and no folds means a second bluff loses money.'),
    Q('tu3', 'Why is a flush draw a better second bluff than a hand with no draw?', ['It can still win when called', 'It is called less often', 'It costs less'], 'You have two ways to win: a fold now, or a flush on the river.', F),
    Q('tu4', 'You have 9 outs on the turn. About how often do you hit on the river?', ['20%', '36%', '9%', '50%'], '9 ÷ 46 = 19.6%.', F)]);

  lesson('catch', 'Bluff-catching and folding one pair', `
    <p>A <b>bluff-catcher</b> is a hand that beats bluffs but loses to the hands that bet for value. Most one-pair hands become bluff-catchers when the bets get big.</p>
    <p>Then the strength of your pair matters less than two other things:</p>
    <ul><li><b>The price.</b> A bet of the whole pot needs 33%. A half-pot bet needs 25%.</li>
    <li><b>How often this player bluffs.</b> Name the hands they missed with. If you cannot name any, fold.</li></ul>
    <p>Raises on the turn and river deserve extra respect. In small games, one pair is usually beaten when a quiet player raises late in the hand.</p>
    <p>A good fold is worth as much as a good bet. Paying off "just to see it" is the most expensive habit most beginners have.</p>`,
  () => `<p>The river pot is 20bb and they bet 20bb. You need ${pct(O.need(40, 20))}.</p><p>You can name 12 combos that beat you and 3 missed draws that would bluff. You win 3 of 15 times, ${pct(3 / 15)}. Fold.</p><p>Against someone who bluffs with 9 combos, you win 9 of 21, ${pct(9 / 21)}. Call with the same hand.</p>`,
  'catch', ['catch'], () => [
    Q('ca1', 'What is a bluff-catcher?', ['A hand that beats bluffs but not value bets', 'A hand that is always best', 'A bet that stops bluffs'], 'It wins only when they are bluffing.', F),
    Q('ca2', 'They bet the pot on the river. You think they bluff one time in five. You hold a bluff-catcher. What now?', ['Fold: 20% is less than 33%', 'Call: one time in five is enough', 'Raise'], 'A pot-size bet needs 33.3%. You win 20%.', F),
    Q('ca3', 'You cannot name a single bluff this player could have. What does that tell you?', ['A bluff-catcher should fold', 'They must be bluffing', 'You should raise'], 'If there are no bluffs, a hand that beats only bluffs never wins.'),
    Q('ca4', 'Which hand is the better bluff-catch on K-9-5-3-2 with no flush?', ['They are close: both beat only bluffs', 'K-J is far better than K-10', 'K-10 is far better than K-J'], 'Against a range of two pair and better plus bluffs, the kicker hardly matters.')]);

  lesson('spr', 'Stack-to-pot ratio', `
    <p>The <b>stack-to-pot ratio</b> is the smaller stack left, divided by the pot on the flop. It tells you how big a hand you need to play for everything.</p>
    <table><tr><th>Ratio</th><th>Usual situation</th><th>Rough plan</th></tr>
    <tr><td>Below 4</td><td>Pots that were re-raised before the flop</td><td>Top pair with a good kicker or an overpair is often enough to get all in.</td></tr>
    <tr><td>4 to 10</td><td>Raised pots with shorter stacks</td><td>Bet strong pairs for value, and slow down when raised.</td></tr>
    <tr><td>Above 10</td><td>Normal raised pots at 100bb</td><td>One pair wants a small pot. Play big pots with two pair or better.</td></tr></table>
    <p>It also explains set-mining: calling a raise with a small pair is good when a lot of money is behind, because you flop a set only about one time in eight and need to be paid when you do.</p>`,
  () => `<p><b>Normal raise.</b> You open to 2.5bb and the big blind calls. The pot is 5.5bb and 97.5bb is left: 97.5 ÷ 5.5 = ${n1(97.5 / 5.5)}. One pair should not play for everything.</p><p><b>Re-raised pot.</b> A 7.5bb re-raise is called. The pot is 16.5bb and 92.5bb is left: ${n1(92.5 / 16.5)}. An overpair can play a big pot much more comfortably.</p>`,
  'spr', ['spr'], () => [
    Q('sp1', 'The pot is 20bb and both players have 40bb left. What is the ratio?', ['2', '0.5', '3', '20'], '40 ÷ 20 = 2.', F),
    Q('sp2', 'You have 200bb, your opponent 30bb. The pot is 10bb. What is the ratio?', ['3', '20', '23'], 'The smaller stack counts: 30 ÷ 10 = 3.', F),
    Q('sp3', 'The ratio is 15 and you have one pair, top pair. A tight player raises your turn bet. What fits best?', ['Slow down: one pair should not play for 100bb', 'Move all in', 'It does not matter'], 'At a high ratio a tight player who puts in all the money rarely has less than two pair.'),
    Q('sp4', 'When is calling a raise with 4-4 best?', ['When a lot of money is left behind', 'When both stacks are nearly gone', 'When you have already lost a buy-in'], 'You hit a set about one time in eight, so you need to win a big pot when you do.')]);

  lesson('multiway', 'Multiway pots', `
    <p>With three or more players, everything tightens.</p>
    <ul><li><b>Equity falls.</b> You must beat everyone, not just one player.</li>
    <li><b>Bluffs fail more often.</b> If each of two players folds 60% of the time, both fold only 36% of the time.</li>
    <li><b>Bets mean more.</b> Someone betting into several players usually has a real hand.</li>
    <li><b>Draws to the best hand gain value</b>, because more players can pay you. Weak top pairs lose value.</li></ul>
    <p>A simple plan: bet strong hands, call with strong draws at a good price, and check the rest.</p>`,
  () => { const r = E.weights(E.parseRange('random')), q = [1, 2, 3, 5].map(n => E.equityMC(E.cards('AsAh'), Array(n).fill(r), [], 8000, E.rng(n + 40))); return `<p>Even ${c('AsAh')} suffers. Equity against random hands, simulated (within about ${n1(Math.max(...q.map(x => x.err)) * 100)} points):</p><table><tr><th>1 opponent</th><th>2</th><th>3</th><th>5</th></tr><tr>${q.map(x => `<td>${Math.round(x.eq * 100)}%</td>`).join('')}</tr></table>`; },
  'allfold', ['allfold', 'multiway'], () => [
    Q('m1', 'Four players see the flop. You have top pair with a weak kicker. A tight player bets and another tight player raises. What is usually best?', ['Fold', 'Raise again', 'Call and hope'], 'A bet and a raise into several players from tight opponents shows real strength.'),
    Q('m2', 'Two opponents each fold half the time, independently. How often do both fold?', ['25%', '50%', '100%', '75%'], '50% × 50% = 25%.', F),
    Q('m3', 'Which hand gains the most from extra players in the pot?', ['A draw to the ace-high flush', 'Top pair, weak kicker', 'A pure bluff'], 'It makes the best hand when it hits, and more players can pay it off.')]);

  lesson('bankroll', 'Bankroll and variance', `
    <p>Even strong players lose for long stretches. A <b>bankroll</b> is money set aside for poker so that normal bad luck cannot ruin you. This app uses play money, but the maths is worth knowing.</p>
    <p>A buy-in is 100bb. A common cautious guideline is <b>30 to 50 buy-ins</b> for your stake, moving down when you drop below that. This is a rule of thumb, not a guarantee.</p>
    <p>Results are noisy. A typical standard deviation is 80 to 100bb per 100 hands, while a very good win rate is only a few bb per 100. Luck grows with the square root of hands; your edge grows in a straight line. So skill shows only over tens of thousands of hands.</p>
    <p>Judge your sessions by the quality of your decisions. Stop when you are tired or upset.</p>`,
  () => `<p>You win 4bb per 100 with a standard deviation of 90bb per 100.</p><table><tr><th>Hands</th><th>Expected</th><th>One standard deviation</th></tr>${[1000, 10000, 100000].map(h => `<tr><td>${h.toLocaleString('en-US')}</td><td>+${n1(4 * h / 100)}bb</td><td>± ${Math.round(90 * Math.sqrt(h / 100))}bb</td></tr>`).join('')}</table><p>After 10,000 hands a losing result is still quite possible for a winning player.</p>`,
  'swing', ['swing'], () => [
    Q('k1', 'Why keep many buy-ins in reserve?', ['Normal bad luck can cost many buy-ins even for a winning player', 'Casinos require it', 'It improves your cards'], 'Variance is large compared with any realistic win rate.'),
    Q('k2', 'You play four times as many hands. What happens to the standard deviation of your total result?', ['It doubles', 'It becomes four times larger', 'It stays the same', 'It halves'], 'It grows with the square root: √4 = 2.', F),
    Q('k3', 'You lost 5 buy-ins this week over 2,000 hands. What is the best first reaction?', ['Review the key hands for decision errors', 'Move up to win it back', 'Assume you are a losing player'], 'A 5 buy-in loss over 2,000 hands is within normal luck. Check decisions rather than results.'),
    Q('k4', 'You have $1,000 for poker and follow a 40 buy-in rule. What is the largest 100bb buy-in that fits?', ['$25', '$100', '$40', '$10'], '$1,000 ÷ 40 = $25.', F)]);

  // The one idea to take from each lesson, shown above the hand you play.
  const KEY = {
    rules: 'You play the best five cards out of seven. The other two do not count.', betting: 'A raise must add at least as much as the last raise did, and you can win from each player only what you put in yourself.',
    position: 'Acting last means you see what everyone does before you decide.', open: 'The closer you are to the button, the more hands you can raise.',
    limp: 'When someone just calls 1bb, raise your good hands and fold your weak ones.', vsraise: 'Someone who raises has a strong range. You need a better hand to continue than to open.',
    vs3bet: 'Most hands you open should fold to a re-raise. Look at who is doing it.', odds: 'Your call ÷ the final pot = how often you must win.', ev: 'Judge the decision by its average result, not by the card that fell.',
    outs: 'Count each helpful card once.', implied: 'A draw that is too expensive now can still be right if enough money is left to win.', ranges: 'Think of all the hands they can have, then remove the cards you can see.',
    types: 'The same bet means different things from different players.', bayes: 'Start with what they had before, then weigh it by how often each hand would do this.',
    cbet: 'Raising before the flop lets you bet often against one player. It does not force you to.', value: 'Bet when worse hands will call.', bluff: 'A bluff needs folds. Count how many, and ask whether this player gives them.',
    turn: 'After a call, ask what the new card changed before you bet again.', catch: 'With one pair against a big bet, the question is how often they bluff, not how pretty your pair is.',
    spr: 'Smaller stack ÷ pot. The lower it is, the less you need to play for everything.', multiway: 'More players means stronger hands. Bluff less and believe bets more.', bankroll: 'Good decisions still lose often. Keep enough money aside for that.'
  };
  const byId = id => list.find(l => l.id === id);
  // Five questions: a mix of written ones and generated ones. Four of five (80%) passes.
  const CHECK = 5, PASS = 0.8;
  function check(id, r = Math.random, avoid = []) { // avoid = written questions seen in the last check
    const l = byId(id), gens = l.drills.filter(d => PA.quiz.G[d] && id === (PA.quiz.G[d].topic)), nS = gens.length ? 2 : CHECK, pool = E.shuffle(l.statics.slice(), r);
    const out = [...pool.filter(x => !avoid.includes(x)), ...pool.filter(x => avoid.includes(x))].slice(0, nS).map(q => ({ g: 's', id: q, o: Math.floor(r() * 1e6) }));
    for (let i = 0; out.length < CHECK; i++) { let s, q, t = 0; do { s = PA.quiz.make(gens[i % gens.length], r); q = PA.quiz.build(s); } while ((q.status !== 'clear' || out.some(o => JSON.stringify(o) === JSON.stringify(s))) && ++t < 500); out.push(s); }
    return E.shuffle(out, r);
  }
  const practice = (id, r = Math.random) => { const p = byId(id).practice; return p.startsWith('q:') ? { g: 's', id: p.slice(2), o: Math.floor(r() * 1e6) } : PA.quiz.make(p, r); };
  // Open once the lesson before it is passed, or anything later is (you can test out of lessons you already know).
  const unlocked = (id, st) => { const i = list.findIndex(l => l.id === id); return i === 0 || list.slice(Math.max(0, i - 1)).some(l => (st.lessons[l.id] || {}).passed); };
  const next = st => list.find(l => !(st.lessons[l.id] || {}).passed);
  return { list, questions, KEY, byId, check, practice, unlocked, next, CHECK, PASS };
});
