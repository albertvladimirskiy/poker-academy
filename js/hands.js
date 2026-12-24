// Lesson hands: short scripted hands that you play yourself at the table.
// `line` lists every action in order: f fold, x check, c call, r20 raise or bet to 20 chips (1bb = 2 chips). * marks your own turns.
// steps, in order:
//   { auto }                 your next turn is played for you
//   { ask, note }            you act; the coach grades it with the same model as at the table
//   { ask, note, want, why } you act; `want` lists the right actions, for hands where cards are shown or the point is fixed
//   { seat | num | pick }    a question about what you see: tap a seat, type a number, or choose (the first answer is right)
// `at` shows the table after that many actions; `end` shows the finished hand.
// After a mistake the hand carries on with the better play. fact: true marks rules and arithmetic; the rest is strategy opinion.
PA.def('hands', function (PA) {
  const E = PA.engine, O = E.odds, SEAT = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], X = { auto: true }, F = { fact: true };
  const list = [], H = (lesson, title, cards, o) => list.push({ id: lesson + (list.filter(h => h.lesson === lesson).length + 1), lesson, title, cards, ...o });

  H('rules', 'A pair that disappears', '8s8d', { hero: 'BTN', board: 'KhKd9s9c4d', foes: { BB: 'QhJh' }, line: 'f f f r5* f c x x* x x* x x*', steps: [X, X, X, X,
    { seat: 'BB', end: true, ask: 'All cards are shown. Tap the player who wins.', note: 'Both of you have kings and nines from the board. The fifth card decides: the big blind plays a queen, you play an eight. Your pair does not count, because the board already has two bigger pairs.', ...F }] });
  H('rules', 'Same ace, different kicker', 'As3s', { hero: 'BB', board: 'AhKdQcJs9h', foes: { BTN: 'Ad2d' }, line: 'f f f r5 f c* x* x x* x x* x', steps: [X, X, X, X,
    { pick: ['We split it', 'I win with the 3', 'The button wins'], end: true, ask: 'You have A-3 and the button has A-2. Who gets the pot?', note: 'Both best hands are A-A-K-Q-J. The 3 and the 2 never play, so it is a split.', ...F }] });

  H('betting', 'The smallest legal raise', '7h7d', { hero: 'BB', board: '7s9cKd2h3s', line: 'r5 f f c f c* x* r12 r24 r36*', steps: [X, X,
    { pick: ['18bb', '13bb', '24bb', '15bb'], ask: 'You flopped three sevens. UTG bet 6bb and the button raised to 12bb. What is the smallest total you may raise to?', note: 'The button added 6bb, so you must add at least 6bb more: 12 + 6 = 18bb.', ...F }, X] });
  H('betting', 'Everyone limped', 'Kc4d', { hero: 'BB', board: 'Ts8c3h2d9s', line: 'c c f c c x*', steps: [
    { pick: ['Check or raise', 'Only check', 'Call or fold'], ask: 'Four players just called 1bb. It is on you in the big blind. What may you do?', note: 'You have not chosen anything yet, so you may still raise. This is the big blind option.', ...F },
    { ask: 'Now play it.', note: 'K-4 offsuit is a weak hand against four callers. See the flop for free.' }] });
  H('betting', 'All in for less', 'AsAd', { hero: 'BTN', stacks: { BTN: 60 }, board: '9s7c2d4h3s', line: 'r6 f f r60* f r200 c', steps: [X,
    { num: 90.5, tol: 0, unit: 'bb', end: true, ask: 'You were all in for 30bb. The big blind and UTG put in 100bb each, and the small blind folded 0.5bb. How big is the pot you can win?', note: '30bb from each of three players, plus the folded 0.5bb: 90.5bb. The other 140bb is a side pot between the big blind and UTG.', traps: [[200.5 + 30, 'That is every chip in the middle. You can win only 30bb from each player.'], [90, 'Nearly: the small blind folded 0.5bb, and that stays in the pot.']], ...F }] });

  H('position', 'Who has position?', 'AhJd', { hero: 'CO', board: 'Js6c2d8h3s', line: 'f f r5* c f c x r5* f f', steps: [X,
    { seat: 'BB', at: 6, ask: 'You raised, and the button and big blind called. Tap the player who acts first on the flop.', note: 'After the flop, action starts left of the button. The small blind folded, so the big blind goes first.', ...F },
    { seat: 'BTN', at: 6, ask: 'Now tap the player who acts last on every street from here.', note: 'The button always acts last after the flop. That player sees what you do before deciding.', ...F },
    { ask: 'The big blind checks to you, with the button still to act. You have top pair, jacks. What now?', note: 'Top pair with a good kicker gets called by worse jacks, sixes and draws. The button behind you is a reason to bet for value rather than wait.' }] });
  H('position', 'Same cards, other seat', 'KdTc', { hero: 'UTG', board: '9s7c2d4h3s', line: 'f*', steps: [{ ask: 'You are first to act with K-10 offsuit. Raise or fold?', note: 'Five players can still wake up with a better hand, and most of them will act after you on every street.' }] });
  H('position', 'Same cards, last seat', 'KdTc', { hero: 'BTN', board: '9s7c2d4h3s', line: 'f f f r5* f f', steps: [{ ask: 'The same K-10 offsuit, but now everyone folded to you on the button.', note: 'Only two players are left, and you will act last after the flop. The seat turned a fold into a raise.' }] });

  H('open', 'First to act', 'Kh7c', { hero: 'UTG', board: 'Ts8c3h2d9s', line: 'f*', steps: [{ ask: 'You are UTG with K-7 offsuit. What do you do?', note: 'It looks fine because of the king, but when a king comes, a better king is often out there.' }] });
  H('open', 'On the button', 'Ah5h', { hero: 'BTN', board: 'Kh8h2c7dJs', foes: { BB: 'Kd9d' }, styles: { BB: 'passive' }, line: 'f f f r5* f c x r4* c x x* x x*', steps: [
    { ask: 'Everyone folds to you on the button with A-5 suited.', note: 'Raise to about 2.5bb. You can win the blinds right now, and the hand can make the best flush.' },
    { ask: 'The big blind called and checks. You flopped the best flush draw.', note: 'A bet can win at once. If it is called, nine hearts and three aces can still improve you.' }, X, X] });

  H('vsraise', 'A hand you would open yourself', 'AdJc', { hero: 'HJ', board: 'Ts8c3h2d9s', styles: { UTG: 'tight' }, line: 'r5 f*', steps: [{ ask: 'UTG plays few hands and raises to 2.5bb. You have A-J offsuit in the hijack.', note: 'You would open this hand yourself. But a tight UTG raise is mostly bigger aces and pairs, so you are usually behind.' }] });
  H('vsraise', 'Kings facing a raise', 'KsKd', { hero: 'BTN', board: 'Qs8c3h2d9s', styles: { CO: 'solid' }, line: 'f f r5 r15* f f c x r20* f', steps: [
    { ask: 'The cutoff raises to 2.5bb. You have kings on the button.', note: 'Re-raise to about 7.5bb. You are ahead of nearly everything, so build the pot. Calling lets the blinds in cheaply.' },
    { ask: 'The cutoff called and checks. What now?', note: 'Queens, tens and draws will pay you. Keep betting.' }] });

  H('vs3bet', 'Queens against a very tight re-raise', 'QdQc', { hero: 'BTN', board: 'Ts8c3h2d9s', styles: { SB: 'passive' }, line: 'f f f r5* r20 f f*', steps: [X,
    { ask: 'The small blind is loose-passive: calls a lot, but re-raises only with kings or aces. They make it 10bb.', note: 'Queens are usually great. Not here: this player only does it with KK or AA. Folding is fine. Calling can work only as a hunt for a third queen, because 90bb is left to win.' }] });
  H('vs3bet', 'Letting go', 'KdJc', { hero: 'BTN', board: 'Ts8c3h2d9s', styles: { SB: 'tight' }, line: 'f f f r5* r20 f f*', steps: [X,
    { ask: 'You opened K-J offsuit and a tight small blind re-raises to 10bb.', note: 'The 2.5bb you put in is gone either way. Folding most of your opens to a re-raise is normal.' }] });
  H('vs3bet', 'A hand to go to war with', 'AsKs', { hero: 'CO', board: 'Ts8c3h2d9s', styles: { BB: 'aggressive' }, line: 'f f r5* f f r20 r46* f', steps: [X,
    { ask: 'The big blind is loose-aggressive and re-raises often. You have A-K suited.', note: 'They re-raise with many weaker hands, and your ace and king make AA and KK less likely.' }] });

  H('odds', 'He shows you the hand', 'AhTh', { hero: 'BTN', board: 'Kh8h3c2d9s', stacks: { BB: 39 }, foes: { BB: 'AsKd' }, show: true, line: 'f f f r5* f c x r14* c r20 f*', steps: [X, X,
    { num: 100 * O.need(59, 20), tol: 1, unit: '%', ask: 'The pot was 19.5bb. The big blind bets the last 10bb and shows A-K. What equity do you need to call?', note: '10 ÷ (19.5 + 10 + 10) = 25.3%.', traps: [[100 * 20 / 59, 'You left your own call out of the final pot.']], ...F },
    { want: ['fold'], ask: 'Nine hearts win for you, out of 44 cards you cannot see. Call or fold?', why: { call: 'You win 9 of 44, or 20.5%, and you need 25.3%. This call loses about 1.9bb each time.' }, note: '9 ÷ 44 = 20.5%, less than the 25.3% you need. There is nothing more to win later, because they are all in.', leak: { call: 'chase' }, ...F }] });
  H('odds', 'A cheap look', '9h8h', { hero: 'BB', board: '7h6hKs2dQc', styles: { BTN: 'solid' }, line: 'f f f r5 f c* x* r6 c* x* x x* x', steps: [X, X,
    { want: ['call', 'raise'], why: { fold: 'You need 26% and win far more often than that. Folding gives up money.' }, leak: { fold: 'overfold' }, ask: 'You have a flush draw and an open-ended straight draw. The button bets 3bb into 5.5bb.', note: 'Fifteen cards give you a straight or a flush. The price is far better than you need. Raising is an option too.' }, X, X] });

  H('ev', 'Right decision, bad result', 'AsAh', { hero: 'BTN', board: 'Kc7d2s9h3s', foes: { CO: 'KdKh' }, styles: { CO: 'solid' }, line: 'f f r5 r15* f f r45 r200* c', steps: [
    { ask: 'The cutoff raises. You have aces on the button.', note: 'Always re-raise here in this course.' },
    { ask: 'The cutoff raises again, to 22.5bb.', note: 'Nothing is ahead of you. Get the rest in, or raise smaller. Never fold.' },
    { pick: ['Nothing. Getting it in was right', 'Just call before the flop', 'Fold aces against two raises'], end: true, ask: 'They had kings and hit a third one. You lost 100bb. What should you change?', note: `Aces win ${PA.quiz.pct(E.equityMC(E.cards('AsAh'), [E.weights(E.live(E.parseRange('KK'), []))], [], 20000, E.rng(4)).eq)} of the time against kings, so on average this earns more than 60bb. Judge the decision, not the card that fell.`, ...F }] });

  H('outs', 'Count them once', '9h8h', { hero: 'CO', board: '7h6hKs2dQc', styles: { BB: 'balanced' }, line: 'f f r5* f f c x r4* c x x* x x*', steps: [X,
    { num: 15, tol: 0, unit: 'outs', ask: 'You have a flush draw and an open-ended straight draw. How many cards complete one of them?', note: '9 hearts plus 8 tens and fives, minus the ten and five of hearts that you counted twice: 15.', traps: [[17, 'You counted the ten and the five of hearts twice.'], [9, 'Those are the hearts. Tens and fives help too.'], [8, 'Those are the straight cards. Hearts help too.']], ...F },
    { ask: 'The big blind checks to you.', note: 'With 15 outs you win often even when called. A bet can also win right now.' }, X, X] });

  H('implied', 'The same draw with money behind', 'AhTh', { hero: 'BTN', board: 'Kh8h3c2d9s', line: 'f f f r5* f c x r14* c r20 c* x x*', steps: [X, X,
    { num: O.impliedExtra(59, 20, 9 / 46) / 2, tol: 1.2, unit: 'bb', ask: 'Now they are not all in: 71bb is left behind. The pot was 19.5bb and they bet 10bb. You hit 9 of 46 cards. How much more must you win on average when you hit, to break even?', note: 'Total needed: 10 × 37 ÷ 9 = 41.1bb. In the middle already: 29.5bb. So 11.6bb more.', traps: [[10 * 37 / 9, 'That is the total. 29.5bb of it is already in the pot.']], ...F },
    { want: ['call', 'raise'], ask: '71bb is behind, and your flush would be the best possible. Call or fold?', why: { fold: 'You need only 11.6bb more when you hit, and 71bb is left to win. Folding gives up a good draw.', }, note: 'Winning 11.6bb more is realistic when they bet twice and your flush is the best one. In the pot odds lesson the same draw was a fold, because nothing was left to win.', leak: { fold: 'overfold' } }, X] });

  H('ranges', 'Blockers', 'AsQs', { hero: 'BTN', board: 'Qh8d3cKs5h', styles: { UTG: 'tight' }, line: 'r5 f f c* f f x r8* c x x* x x*', steps: [
    { num: 3, tol: 0, unit: 'combos', ask: 'A tight UTG raises. You hold an ace. How many ways can UTG have two aces?', note: 'Three aces are left, and they make 3 pairs: 3 × 2 ÷ 2. Without your ace it would be 6.', traps: [[6, 'That is without your ace. You hold one, so only three are left.']], ...F },
    X,
    { num: 6, tol: 0, unit: 'combos', at: 6, ask: 'You called, and the flop brought a queen. How many ways can UTG have A-Q now?', note: 'You hold one ace and one queen, and one queen is on the board. Three aces and two queens are left: 3 × 2 = 6.', traps: [[9, 'You forgot the queen on the board. Only two queens are left.'], [16, 'That is before removing any card you can see.']], ...F }, X, X, X] });

  H('bayes', 'A bet from someone who never bluffs', 'KhTs', { hero: 'BB', board: 'Kd8s4c2h6d', styles: { BTN: 'tight' }, line: 'f f f r5 f c* x* r8 c* x* r18 c* x* r60 f*', steps: [X, X, X, X, X, X,
    { ask: 'The button is tight and rarely bluffs. They have now bet the flop, the turn and 30bb on the river.', note: 'Start with what they raise, then keep only the hands this player bets three times. Hardly any bluffs are left.' }] });
  H('bayes', 'The same bet from a bluffer', 'KhTs', { hero: 'BB', board: 'Kd8s4c2h6d', styles: { BTN: 'aggressive' }, line: 'f f f r5 f c* x* r8 c* x* r18 c* x* r60 c*', steps: [X, X, X, X, X, X,
    { ask: 'Same cards, same bets. But this button is loose-aggressive and bluffs a lot.', note: 'This player bets three times with many missed hands too. The bet is the same, but it means something else.' }] });

  H('cbet', 'You missed, they checked', 'AdQc', { hero: 'BTN', board: 'Kh7s2c5d9h', styles: { BB: 'balanced' }, line: 'f f f r5* f c x r4* f', steps: [X,
    { ask: 'You raised, the big blind called, and the flop missed you. They check.', note: 'This dry king-high board fits the raiser. A small bet of about a third of the pot needs only one fold in four. Checking is not a disaster; it just wins less often.' }] });
  H('cbet', 'A small pair is not a reason to bet', '7h6h', { hero: 'BTN', board: '6cKd4c9sJd', styles: { BB: 'balanced' }, line: 'f f f r5* f c x x* x x* x x*', steps: [X,
    { want: ['check', 'raise'], best: 'check', ask: 'You have a pair of sixes with a king on the board. The big blind checks.', why: { }, note: 'Checking is easy here. Your pair wins some showdowns, better hands will not fold, and you would hate a raise. A small bet is acceptable too, to charge overcards.' }, X, X] });
  H('cbet', 'Everyone came along', 'AsKs', { hero: 'CO', board: 'Qh8d7h2c4s', line: 'f f r5* c c c x x x* x x x x* x x x x* x', steps: [X,
    { want: ['check'], ask: 'You raised and three players called. The flop missed you, and two of them check.', why: { raise: 'All three must fold. If each folds half the time, that happens one time in eight, and a half-pot bet needs one in three.' }, note: 'Being the raiser is not enough against three players. Check and hope for an ace or a king.', leak: { raise: 'hopeless' } }, X, X] });

  H('value', 'Do not be shy', 'KdQs', { hero: 'BTN', board: 'Kh8c4s6d2h', styles: { BB: 'passive' }, foes: { BB: 'KcJc' }, line: 'f f f r5* f c x r6* c x r14* c x r30* c', steps: [X,
    { ask: 'The big blind is loose-passive and calls too much. You have top pair, kings.', note: 'Name worse hands that call: K-J, K-10, any eight, any pair. Bet.' },
    { ask: 'They called and check again.', note: 'Nothing changed. They still call with worse.' },
    { ask: 'They called twice and check the river. Bet again?', note: 'Many beginners check here because they fear two pair. This player calls with far more worse kings and small pairs than hands that beat you.' }] });

  H('bluff', 'A medium pair on the river', '8s8c', { hero: 'BTN', board: 'Js9d4hTcAd', styles: { BB: 'passive' }, line: 'f f f r5* f c x r6* c x x* x x*', steps: [X, X, X,
    { want: ['check'], ask: 'The river is an ace. This big blind calls with any pair, and checks to you. Bet your eights, or check?', why: { raise: 'Every nine, ten, jack and ace calls and beats you. Only hands you already beat fold. You turned a hand that can win at showdown into a bluff.' }, note: 'Your eights still beat the hands that missed. Check, and see if they are good.', leak: { raise: 'turnbluff' } }] });
  H('bluff', 'Nothing to lose at showdown', '7s6s', { hero: 'BTN', board: 'Ks8s3d2hQd', styles: { BB: 'tight' }, line: 'f f f r5* f c x r5* c x r16* f', steps: [X,
    { ask: 'You flopped a flush draw against a tight big blind, who checks.', note: 'Bet. They fold often, and nine spades can still save you. That is a semi-bluff.' },
    { ask: 'They called once and check again. You still have only the draw.', note: 'Seven high never wins by checking down. A second bet puts pressure on eights and small pairs, and you still have outs.' }] });

  H('multiway', 'Top pair in a crowd', 'KcTd', { hero: 'BB', board: 'Kh9s5s2dJh', styles: { UTG: 'tight', CO: 'tight', BTN: 'passive' }, line: 'r5 f c c f c* x* r14 r42 f f*', steps: [X, X,
    { ask: 'Four players saw the flop. A tight UTG bets, and a tight cutoff raises big. You have a pair of kings.', note: 'Two tight players say they are strong into a crowd. Your ten kicker is not enough.' }] });

  H('limp', 'Punish the limper', 'AcQd', { hero: 'BTN', board: 'Qs8d3h5c2s', styles: { HJ: 'passive' }, foes: { HJ: 'Qc9c' }, line: 'f c f r8* f f c x r12* c x r26* c x x*', steps: [
    { ask: 'The hijack just calls 1bb. That is a limp, and limpers often have weak hands. You have A-Q on the button.', note: 'Raise to about 4bb: your normal 2.5bb plus 1bb for each limper, or a bit more. You want to play against this weak hand alone, in position.' },
    { ask: 'It worked: only the limper called. You have top pair and they check.', note: 'Bet for value. This player calls with any queen and any pair.' }, X, X] });
  H('limp', 'Join in, or stay out?', 'Jd4c', { hero: 'CO', board: 'Qs8d3h5c2s', styles: { UTG: 'passive', HJ: 'passive' }, line: 'c c f*', steps: [{ ask: 'Two players limped. It costs only 1bb to join with J-4 offsuit.', note: 'Cheap calls with weak hands are the most common beginner leak. You will flop something good very rarely and lose more when you flop something small.' }] });

  H('types', 'Against a player who calls everything', 'Ad9d', { hero: 'BTN', board: 'As7c4h8s2d', styles: { BB: 'passive' }, foes: { BB: 'Ac5c' }, line: 'f f f r5* f c x r6* c x r14* c x r28* c', steps: [X, X,
    { ask: 'You have top pair with a middling kicker. This big blind calls with any pair. They check the turn.', note: 'Keep betting. Against a caller, good hands bet more often and bigger, and bluffs less often.' },
    { ask: 'River, checked to you again.', note: 'Worse aces, sevens and fours still pay. Against a tight player you might check here.' }] });
  H('types', 'When a passive player wakes up', 'AcQd', { hero: 'BTN', board: 'Qh8d4c2s7h', styles: { BB: 'passive' }, line: 'f f f r5* f c x r8* c x r20* c x r24* r96 f*', steps: [X, X, X, X,
    { ask: 'You bet top pair three times. The loose-passive big blind, who almost never raises, suddenly raises to 48bb.', note: 'A raise from a player who only calls means a very strong hand. Top pair was a value bet. Now it is a fold.' }] });

  H('turn', 'Fire again', 'KsQs', { hero: 'CO', board: 'Js8s3d2c4h', styles: { BB: 'tight' }, line: 'f f r5* f f c x r5* c x r16* f', steps: [X, X,
    { ask: 'You bet the flop with a flush draw and two overcards, and a tight big blind called. The turn missed you. They check.', note: 'You still have many outs, and a tight player folds a lot of small pairs to a second bet. A second bet with a strong draw is a good bluff.' }] });
  H('turn', 'Know when to stop', 'Ad5d', { hero: 'BTN', board: 'Kc9s8c7hTc', styles: { BB: 'passive' }, line: 'f f f r5* f c x r4* c x x* x x*', steps: [X, X,
    { ask: 'You bet the flop with nothing and a loose-passive player called. The turn makes a straight possible. They check.', note: 'They called once and like to call. The new card helps them more than you. Stop here and save the money.' }, X] });

  H('catch', 'Is he bluffing?', 'AhTc', { hero: 'BB', board: 'KsTd7d3s2h', styles: { BTN: 'aggressive' }, foes: { BTN: 'Qh9h' }, line: 'f f f r5 f c* x* r8 c* x* x x* r18 c*', steps: [X, X,
    { ask: 'You have a pair of tens with a king on the board. The loose-aggressive button bets 4bb.', note: 'This player bets with much worse, so do not fold.' }, X, X,
    { ask: 'The button checked the turn and now bets 9bb on the river.', note: 'You beat every bluff, and this player has many. A hand that beats bluffs but few value bets is called a bluff-catcher.' }] });
  H('catch', 'Too good to fold?', 'KcJd', { hero: 'HJ', board: 'Kh9d5c3s2h', styles: { BB: 'tight' }, line: 'f r5* f f f c x r7* c x r18* r60 f*', steps: [X, X, X,
    { ask: 'You bet top pair twice, and the tight big blind check-raises the turn to 30bb.', note: 'What would this player raise? Sets and two pair, and almost never a bluff. Good hands lose their value when a tight player raises late in the hand.' }] });

  H('spr', 'A big pot and a small stack', 'AhAc', { hero: 'BTN', stacks: { CO: 100 }, board: 'Js7d3c5h2s', styles: { CO: 'solid' }, foes: { CO: 'JcTc' }, line: 'f f r5 r15* f f c x r20* c x r65*', steps: [X,
    { num: 85 / 33, tol: 0.15, unit: '', ask: 'You re-raised and were called. The pot is 16.5bb and your opponent has 42.5bb left. What is the stack-to-pot ratio?', note: '42.5 ÷ 16.5 = 2.6. That is low.', traps: [[33 / 85, 'Upside down: divide the stack by the pot.']], ...F },
    { ask: 'The ratio is low and you have an overpair. They check.', note: 'With so little left behind, plan to get all of it in. Bet, and do not fold later.' },
    { ask: 'They called, and check the turn.', note: 'Keep going. A bet of any good size leaves them almost nothing, so getting all in is fine with one pair at this ratio.' }] });

  H('bankroll', 'After a bad beat', 'KsKc', { hero: 'CO', board: 'Qs8d3h5c2s', foes: { BB: 'AhAd' }, styles: { BB: 'aggressive' }, line: 'f f r5* f f r20 r46* r200 c*', steps: [X, X,
    { ask: 'You re-raised with kings, and a loose-aggressive big blind moves all in.', note: 'Only aces are ahead, and this player does it with many weaker hands. The price is good enough. Against a very tight player it would be a fold.' },
    { pick: ['Check that the decision was fine, then carry on', 'Move up to win it back', 'Play every hand until you are even'], end: true, ask: 'They had aces and you lost 100bb. What is the best next step?', note: 'One buy-in is normal luck. Chasing it with looser play or bigger games is how one lost buy-in becomes five. If you feel angry, stop for the day.' },
    { num: 40, tol: 0, unit: 'buy-ins', end: true, ask: 'You keep 4,000bb for this game. How many 100bb buy-ins is that?', note: '4,000 ÷ 100 = 40. A common cautious guideline is 30 to 50, so losing one changes little.', ...F }] });

  // ---------- building and stepping ----------
  const of = lesson => list.filter(h => h.lesson === lesson), byId = id => list.find(h => h.id === id);
  const parse = t => { const m = /^(f|x|c|r(\d+))(\*?)$/.exec(t); if (!m) throw new Error('Bad action ' + t); return { a: m[2] ? { type: 'raise', to: +m[2] } : { type: { f: 'fold', x: 'check', c: 'call' }[m[1]] }, mine: !!m[3] }; };
  function build(def) { // -> { h: saved hand with every action, turns: indexes of your actions, foes: seats with known cards }
    const hero = 0, b = (6 - SEAT.indexOf(def.hero)) % 6, seat = p => (SEAT.indexOf(p) + b) % 6, mine = E.cards(def.cards), board = E.cards(def.board), known = Object.fromEntries(Object.entries(def.foes || {}).map(([p, c]) => [seat(p), E.cards(c)]));
    const used = [...mine, ...board, ...Object.values(known).flat()]; if (new Set(used).size !== used.length) throw new Error('Card used twice in ' + def.id);
    const free = E.shuffle(E.deck(used), E.rng(7)), deck = []; for (let i = 0; i < 6; i++) deck.push(...(i === hero ? mine : known[i] || [free.pop(), free.pop()]));
    const stacks = Array(6).fill(200), styles = Array(6).fill('balanced'); for (const p in def.stacks || {}) stacks[seat(p)] = def.stacks[p]; for (const p in def.styles || {}) styles[seat(p)] = def.styles[p];
    const h = { stacks, button: b, deck: [...deck, ...board], styles, hero, actions: [] }, g = new PA.game.Hand(h), turns = [];
    for (const t of def.line.split(' ')) { const { a, mine: m } = parse(t); if (m !== (g.toAct === hero)) throw new Error(`${def.id}: whose turn at action ${h.actions.length} (${t})`); if (m) turns.push(h.actions.length); g.act(a); h.actions.push(a); }
    return { h, turns, foes: Object.keys(known).map(Number), seat };
  }
  return { list, of, byId, build, SEAT };
});
