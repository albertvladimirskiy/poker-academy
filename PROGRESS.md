# Progress

| Stage | State |
|---|---|
| 1. Engine | done, tested |
| 2. Lessons (15) | done, tested |
| 3. Drills (24 types, spaced repetition) | done, tested |
| 4. Table play (5 bot styles) | done, tested |
| 5. Coach, replayer, leak report | done, tested |
| Independent review | in progress |

## How to run
- App: open `index.html`.
- Tests in a browser: open `tests.html` (about 1 to 2 minutes).
- Tests in Node: `node tests/run.js`, or `node tests/run.js Coach` for matching groups only.
- Click-through in headless Chrome or Edge: `node tests/browser.js learn`, and the same with `drills`, `table`, `pages` or `tests`.
