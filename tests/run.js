// node tests/run.js [filter]   Runs every group; the slow ones are split over worker threads.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path'), os = require('os');
const js = f => path.join(__dirname, '..', 'js', f);
for (const f of ['engine.js', 'charts.js', 'game.js', 'bots.js', 'drills.js', 'coach.js', 'lessons.js', 'hands.js', 'train.js', 'store.js', 'sync.js']) if (fs.existsSync(js(f))) require(js(f));
require('./suite.js');
for (const f of ['engine', 'game', 'learn', 'train']) if (fs.existsSync(path.join(__dirname, f + '.test.js'))) require(`./${f}.test.js`);
const T = globalThis.PATests, SPLIT = /133,784,560|100,000|random pairs|\[split\]/;
const KNOWN7 = [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584];
if (!isMainThread) {
  T.part = workerData.part;
  const g = T.groups[workerData.i], t = Date.now();
  (async () => { try { parentPort.postMessage({ ok: true, out: await g.fn(), ms: Date.now() - t }); } catch (e) { parentPort.postMessage({ ok: false, err: e.message + '\n' + e.stack, ms: Date.now() - t }); } })();
} else (async () => {
  const filter = process.argv[2] || '', cores = Math.max(1, Math.min(6, os.cpus().length - 2)), jobs = [];
  T.groups.forEach((g, i) => { if (!g.name.includes(filter)) return; const of = SPLIT.test(g.name) ? cores : 1; for (let p = 0; p < of; p++) jobs.push({ i, part: [p, of] }); });
  const res = T.groups.map(() => []); let next = 0;
  await Promise.all(Array.from({ length: cores }, async () => {
    while (next < jobs.length) { const j = jobs[next++]; res[j.i].push(await new Promise(done => { const w = new Worker(__filename, { workerData: j }); w.once('message', done); w.once('error', e => done({ ok: false, err: e.stack, ms: 0 })); })); }
  }));
  let fail = 0, ran = 0;
  T.groups.forEach((g, i) => {
    if (!res[i].length) return; ran++;
    const bad = res[i].find(r => !r.ok); let err = bad && bad.err, note = '';
    if (!err && /133,784,560/.test(g.name) && res[i][0].out) {
      const sum = KNOWN7.map((_, k) => res[i].reduce((s, r) => s + r.out.counts[k], 0));
      if (sum.join() !== KNOWN7.join()) err = `expected ${KNOWN7}, got ${sum}`;
    }
    if (!err && /100,000/.test(g.name)) { const h = res[i].reduce((s, r) => s + r.out.hands, 0); note = ` (${h} hands)`; if (h < 100000) err = 'only ' + h + ' hands'; }
    if (err) fail++;
    console.log(`${err ? 'FAIL' : 'pass'}  ${g.name}${note}  ${Math.max(...res[i].map(r => r.ms))} ms${err ? '\n      ' + err : ''}`);
  });
  console.log(`\n${ran - fail} of ${ran} groups passed`); process.exit(fail || !ran ? 1 : 0);
})();
