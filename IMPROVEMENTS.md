# Improvements

Merged from three independent reviews on 24 December 2026: a poker coach (C), a beginner (B) and a tester (T).
Work order: bugs and wrong advice, then coaching, lessons, interactivity. Within each part, the most important comes first.

Kind: **math** can be proved. **opinion** is strategy judgement. **app** is behaviour of the app.

## 1. Bugs and wrong advice

| # | Problem | Kind | From | State |
|---|---|---|---|---|
| 1.1 | Preflop grades ignore the range shown on screen. 4-betting QQ into a player who 3-bets only KK+ is "Good decision" (18% equity, 36% needed). | math | C1 | done |
| 1.2 | Trash calls outside the charts are never wrong. Calling a 100bb jam with 72o is "Reasonable". | math | C2 T1 B2 | done |
| 1.3 | A bet of 98bb into 2.5bb is only a "costly size", even when checking was best. | math | T3 | done |
| 1.4 | A call worth +12.9bb is marked wrong while folding is accepted. | math | T2 | done |
| 1.5 | Medium pairs are pushed into bets that only better hands call. | opinion | C3 | done |
| 1.6 | "This one is close" is overused, and some drills accept every answer. | app | B2 | done |
| 1.7 | A right bet with another size silently loses a mastery point. | app | T4 | done |
| 1.8 | One odd saved spot blocks the whole Drills page. | app | T5 | done |
| 1.9 | The Betting and Position checks never change. "Fresh questions" are not fresh. | app | T6 B6 | done |
| 1.10 | "Drill this topic" opens unrelated drills for two topics. | app | T7 | done |
| 1.11 | Small flop bets are marked costly although the lesson teaches them. | opinion | C4 | done |
| 1.12 | Lesson and coach disagree about bluffing loose-passive players. | opinion | C5 | done |
| 1.13 | Charts are too black-and-white: AQo against UTG, strong hands in the big blind, QQ and AKo against a 3-bet, suited aces UTG. | opinion | C6 | done |
| 1.14 | EV and implied odds answers with the wrong sign can pass. | math | T12 | done |
| 1.15 | Typing "9 combos" starts the check. `33,333` is read as 33333. A bad address blanks the app. | app | T8-10 | done |
| 1.16 | Leaving a hand hides the loss. A hostile import can undo an erase on synced devices. | app | T11 T13 | done |
| 1.17 | The implied odds drill gives no stack sizes and can ask for more than is on the table. | math | C7 | done |

## 2. Coaching

| # | Problem | From | State |
|---|---|---|---|
| 2.1 | Feedback explains the best play, never why your own choice was wrong. | C B1 B7 | done |
| 2.2 | It is a wall of numbers. Say it in one sentence first and fold the maths away. | B1 | done |
| 2.3 | No thinking error is named. Add leak types with a one-line fix. | C | done |
| 2.4 | Repeated mistakes are not spotted, and drill mistakes never count. | C B9 | done |
| 2.5 | The next drill should be picked for you, from recent mistakes, and the button must always work. | C B8 | done |
| 2.6 | Show whether a verdict rests on math, on a model or on opinion. | user | done |
| 2.7 | Hints repeat themselves. | B14 | done |

## 3. Lessons

| # | Problem | From | State |
|---|---|---|---|
| 3.1 | Lessons are read, not played. Put a real hand on the first screen and fold the text away. | C B5 | done |
| 3.2 | Missing topics: limpers, player types, turn play, bluff-catching, stack-to-pot ratio. | C | done |
| 3.3 | You cannot test out of a lesson you already know. | B3 | done |
| 3.4 | Mixed drills use topics you have not reached. | B4 | done |
| 3.5 | No glossary, and no help button on the phone. | B10 | done |

## 4. Interactivity

| # | Problem | From | State |
|---|---|---|---|
| 4.1 | Nothing says where to start. Add a Today page with a 10-minute session. | user B | done |
| 4.2 | Streaks, levels and skill ratings for good decisions, not chips won. | user B18 | done |
| 4.3 | Enter and review a real hand you played. | user | done |
| 4.4 | Replays: list every decision with its verdict, and flag hands with mistakes. | B11 B20 | done |
| 4.5 | Phone: controls hidden behind the menu, opponent styles hidden, tiny chart cells, cut-off table. | B12 B13 B15 | done |
| 4.6 | Missed spots cannot be retried at once. | B17 | done |
| 4.7 | Sync looks too technical and takes a lot of space. | B19 | done |

## Left for later

Topics the coach review asked for that are only touched on, not taught: 3-bet pots, defending the blinds, check-raising, squeezes, board texture and bet sizing, rake, tilt.
