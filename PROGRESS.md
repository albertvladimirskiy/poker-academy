# Progress

| Stage | State |
|---|---|
| 1. Engine | done, tested |
| 2. Lessons (22, each with hands you play) | done, tested |
| 3. Drills (31 types, spaced repetition) | done, tested |
| 4. Table play (5 bot styles) | done, tested |
| 5. Coach, replayer, leak report | done, tested |
| 6. Sync, iPhone app, GitHub Pages | done, tested with a stand-in for GitHub |
| Independent review | done: 17 confirmed defects, all fixed with regression tests where practical |

| Review of December 2026 | done: every item in `IMPROVEMENTS.md`, except the topics listed there as "left for later" |
| 7. Daily session, levels, ratings, streaks, real-hand review | done, tested |

## How to run
- App: open `index.html`.
- Tests in a browser: open `tests.html` (about 1 to 2 minutes).
- Tests in Node: `node tests/run.js`, or `node tests/run.js Coach` for matching groups only.
- Click-through in headless Chrome or Edge: `node tests/browser.js learn`, and the same with `drills`, `table`, `pages`, `new` or `tests`.

## Last full run
- Node: 47 of 47 groups. `tests.html` in headless Chrome: 47 of 47 groups.
- Click-through: learn 12 of 12, drills 4 of 4, table 8 of 8, pages 15 of 15, new 22 of 22. No console errors and no internet requests.

## Known limits
- Postflop EV models one street. It does not plan later bets.
- C-bet spots still mostly favour betting, because of that limit and how the bots defend.
- The coach reads real players through the bot styles. If the style you pick is wrong, the advice is wrong too.
- Real hands: 2 to 6 players, no antes or straddles, amounts rounded to 0.5bb.
- Charts and bot styles are hand-written and have not been checked against a solver or real players.
- iPhone layout, touch play and sync were checked in WebKit (Safari's engine) on Windows, not on a real iPhone. Not checked in Firefox.
- Sync has not been run against a real gist with a real key.
