# Progress

| Stage | State |
|---|---|
| 1. Engine | done, tested |
| 2. Lessons (17) | done, tested |
| 3. Drills (24 types, spaced repetition) | done, tested |
| 4. Table play (5 bot styles) | done, tested |
| 5. Coach, replayer, leak report | done, tested |
| 6. Sync, iPhone app, GitHub Pages | done, tested with a stand-in for GitHub |
| Independent review | done: 17 confirmed defects, all fixed with regression tests where practical |

## How to run
- App: open `index.html`.
- Tests in a browser: open `tests.html` (about 1 to 2 minutes).
- Tests in Node: `node tests/run.js`, or `node tests/run.js Coach` for matching groups only.
- Click-through in headless Chrome or Edge: `node tests/browser.js learn`, and the same with `drills`, `table`, `pages` or `tests`.

## Last full run
- Node: 36 of 36 groups. `tests.html` in headless Chrome: 36 of 36 groups.
- Click-through: learn 11 of 11, drills 4 of 4, table 8 of 8, pages 14 of 14. No console errors and no internet requests.

## Known limits
- Postflop EV models one street. It does not plan later bets.
- Flop c-bet spots nearly always favour betting, because of that limit and how the bots defend.
- Charts and bot styles are hand-written and have not been checked against a solver or real players.
- iPhone layout, touch play and sync were checked in WebKit (Safari's engine) on Windows, not on a real iPhone. Not checked in Firefox.
- Sync has not been run against a real gist with a real key.
