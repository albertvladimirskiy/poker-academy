// Progress: localStorage plus JSON export and import. Imported files are untrusted, so every field is rebuilt.
PA.def('store', function (PA) {
  const KEY = 'poker-academy-v1', DAY = 864e5, STEPS = [10 * 6e4, DAY, 3 * DAY, 7 * DAY, 16 * DAY];
  // gen: raised when progress is erased or replaced, so sync does not bring the old data back.
  // gone: reviews that were finished, with the time, so another device does not bring them back.
  const blank = () => ({ v: 1, gen: 0, lessons: {}, results: [], srs: {}, gone: {}, hands: [], days: {}, daily: null, settings: { theme: 'auto', pause: true, speed: 500 } });
  let S = blank(), ok = true, onSave = () => {};
  const has = typeof document !== 'undefined' && !globalThis.PA_NO_STORAGE; // tests.html must never touch real progress
  const num = (x, d = 0) => typeof x === 'number' && isFinite(x) ? x : d;
  // Postflop spots are only replayed here, not analysed: a long review list must not freeze a phone.
  const okMemo = new Map();
  function specOk(s) {
    const k = JSON.stringify(s) || ''; if (k.length >= 4000) return false; if (okMemo.has(k)) return okMemo.get(k); let good = true;
    try { const G = PA.quiz.G; if (s && typeof s.g === 'string' && Object.hasOwn(G, s.g) && G[s.g].slow) { const h = PA.game.replay(PA.game.pack(s.h)); good = !h.done && h.toAct === s.h.hero; } else PA.quiz.build(s); } catch { good = false; }
    okMemo.set(k, good); return good;
  }
  function cleanDaily(d) { // today's session, so a reload on the phone does not lose it
    if (!d || typeof d !== 'object' || !Array.isArray(d.items) || !/^\d{4}-\d\d-\d\d$/.test(d.day)) return null;
    const items = d.items.slice(0, 40).map(x => x && { why: String(x.why || '').replace(/[<>&"]/g, '').slice(0, 60), ...(x.spec && specOk(x.spec) ? { spec: x.spec } : PA.quiz && typeof x.g === 'string' && Object.hasOwn(PA.quiz.G, x.g) && PA.quiz.G[x.g].make ? { g: x.g } : PA.hands && PA.hands.byId(x.hand) ? { hand: x.hand } : { bad: 1 }) }).filter(x => x && !x.bad);
    return items.length ? { day: d.day, items, i: Math.min(items.length, Math.max(0, num(d.i) | 0)), right: num(d.right) | 0, graded: num(d.graded) | 0, ms: Math.max(0, num(d.ms)), from: Math.max(0, num(d.from)), done: d.done === true } : null;
  }
  function clean(o) {
    if (!o || typeof o !== 'object' || o.v !== 1) throw new Error('This is not a Poker Academy progress file.');
    const s = blank(); s.gen = Number.isSafeInteger(o.gen) && o.gen > 0 && o.gen < 1e14 ? o.gen : 0;
    for (const [k, t] of Object.entries(o.gone && typeof o.gone === 'object' ? o.gone : {}).slice(-2000)) if (k.length < 4000 && k[0] === '{') s.gone[k] = num(t);
    for (const l of PA.lessons ? PA.lessons.list : []) { const x = o.lessons && o.lessons[l.id]; if (x) s.lessons[l.id] = { passed: x.passed === true, best: Math.min(1, Math.max(0, num(x.best))), tries: num(x.tries) }; }
    const topics = PA.quiz ? PA.quiz.TOPICS : {};
    s.results = (Array.isArray(o.results) ? o.results : []).filter(r => r && Object.hasOwn(topics, r.topic)).slice(-5000).map(r => ({
      t: num(r.t), topic: r.topic, src: ['drill', 'table', 'lesson', 'daily', 'real'].includes(r.src) ? r.src : 'drill', ok: r.ok === true ? true : r.ok === false ? false : null,
      ...(/^(fold|check|call|bet|raise)>(fold|check|call|bet|raise)$/.test(r.err) ? { err: r.err } : {}), ...(PA.train && typeof r.leak === 'string' && Object.hasOwn(PA.train.LEAKS, r.leak) ? { leak: r.leak } : {}), ...(r.e ? { e: 1 } : {}) }));
    for (const d of Object.keys(o.days && typeof o.days === 'object' ? o.days : {}).slice(-2000)) if (/^\d{4}-\d\d-\d\d$/.test(d)) s.days[d] = 1;
    s.daily = cleanDaily(o.daily);
    for (const x of Object.values(o.srs && typeof o.srs === 'object' ? o.srs : {})) if (x && specOk(x.spec)) s.srs[JSON.stringify(x.spec)] = { spec: x.spec, box: Math.min(4, Math.max(0, num(x.box) | 0)), due: num(x.due) };
    s.hands = (Array.isArray(o.hands) ? o.hands : []).slice(-60).filter(h => { try { return PA.game.replay(h).done; } catch { return false; } })
      .map(h => ({ ...PA.game.pack(h), t: num(h.t), ...(num(h.bad) > 0 ? { bad: Math.min(99, num(h.bad) | 0) } : {}) }));
    const g = o.settings || {};
    s.settings = { theme: ['auto', 'light', 'dark'].includes(g.theme) ? g.theme : 'auto', pause: g.pause !== false, speed: Math.min(2000, Math.max(0, num(g.speed, 500))) };
    return s;
  }
  function save(quiet) { if (quiet !== true) onSave(); if (!has) return; try { localStorage.setItem(KEY, JSON.stringify(S)); ok = true; } catch { ok = false; } }
  function load() {
    if (!has) return;
    let raw; try { raw = localStorage.getItem(KEY); } catch { ok = false; return; } // storage blocked: play on, and Progress says so
    if (!raw) return;
    try { S = clean(JSON.parse(raw)); } catch { try { localStorage.setItem(KEY + '-damaged', raw); } catch { ok = false; } S = blank(); } // keep the unreadable copy
  }
  function record(topic, src, good, extra = {}) { S.results.push({ t: Date.now(), topic, src, ok: good, ...extra }); if (S.results.length > 5000) S.results.shift(); save(); }
  // Leitner boxes: a miss goes to box 0, each later success moves it one step out, and success in the last box retires it.
  function miss(spec, now = Date.now()) { delete S.gone[JSON.stringify(spec)]; S.srs[JSON.stringify(spec)] = { spec, box: 0, due: now + STEPS[0] }; save(); }
  function reviewed(spec, good, now = Date.now()) {
    const k = JSON.stringify(spec), x = S.srs[k];
    if (!x) { if (!good) miss(spec, now); return; }
    if (!good) return miss(spec, now);
    if (x.box >= 4) { delete S.srs[k]; S.gone[k] = now; } else { x.box++; x.due = now + STEPS[x.box]; }
    save();
  }
  const drop = spec => { delete S.srs[JSON.stringify(spec)]; save(); }; // a review that can no longer be built
  const due = (now = Date.now()) => Object.values(S.srs).filter(x => x.due <= now).sort((a, b) => a.due - b.due);

  // ---------- merging two devices ----------
  const at = x => x.due - STEPS[x.box]; // when a review was last answered
  const sorted = o => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1));
  const union = (a, b, key, max) => [...[...a, ...b].reduce((m, x) => { const k = key(x), y = m.get(k); if (!y || JSON.stringify(x).length > JSON.stringify(y).length) m.set(k, x); return m; }, new Map()).entries()].sort((p, q) => p[1].t - q[1].t || (p[0] < q[0] ? -1 : 1)).slice(-max).map(p => p[1]);
  function mix(a, b) { // the order of a and b never matters
    if (a.gen !== b.gen) return a.gen > b.gen ? a : b;
    const o = { ...a, lessons: {}, srs: {}, gone: {}, days: { ...a.days, ...b.days } };
    for (const id of new Set([...Object.keys(a.lessons), ...Object.keys(b.lessons)])) { const x = a.lessons[id], y = b.lessons[id]; o.lessons[id] = x && y ? { passed: x.passed || y.passed, best: Math.max(x.best, y.best), tries: Math.max(x.tries, y.tries) } : { ...(x || y) }; }
    o.results = union(a.results, b.results, r => JSON.stringify([r.t, r.topic, r.src, r.ok, r.err || '']), 5000);
    o.hands = union(a.hands, b.hands, h => JSON.stringify([h.t, h.deck, h.actions]), 60);
    for (const k of new Set([...Object.keys(a.srs), ...Object.keys(b.srs), ...Object.keys(a.gone), ...Object.keys(b.gone)])) {
      const xs = [a.srs[k], b.srs[k]].filter(Boolean).sort((x, y) => at(y) - at(x) || x.box - y.box), g = Math.max(a.gone[k] ?? -1, b.gone[k] ?? -1);
      if (xs.length && at(xs[0]) > g) o.srs[k] = { ...xs[0] }; else o.gone[k] = g; // the latest answer wins
    }
    return o;
  }
  // Settings such as theme and bot speed stay on each device.
  function syncText(x = S) { const o = mix(x, x); return JSON.stringify({ v: 1, gen: o.gen, lessons: sorted(o.lessons), results: o.results.map(r => ({ t: r.t, topic: r.topic, src: r.src, ok: r.ok, ...(r.err ? { err: r.err } : {}), ...(r.leak ? { leak: r.leak } : {}), ...(r.e ? { e: 1 } : {}) })), srs: sorted(o.srs), gone: sorted(o.gone), days: sorted(o.days), hands: o.hands }); }
  // join = first contact between this device and the shared file: keep both sides whatever their gen.
  function merge(text, join) {
    const o = clean(JSON.parse(text)), before = syncText(); if (join) S.gen = o.gen = Math.max(S.gen, o.gen);
    S = { ...mix(S, o), settings: S.settings, daily: S.daily }; if (syncText() === before) return false; save(true); return true;
  }
  return { KEY, persistent: has, syncText, merge, set onSave(f) { onSave = f; }, get state() { return S; }, get saving() { return ok; }, load, save, record, miss, reviewed, drop, due, STEPS,
    exportText: () => JSON.stringify(S), // `replace` = the device is syncing, so this must win over the shared copy.
    importText(t, replace) { const o = clean(JSON.parse(t)); if (replace) o.gen = Math.max(Date.now(), S.gen + 1); S = o; save(); }, reset(replace) { const gen = replace ? Math.max(Date.now(), S.gen + 1) : 0; S = blank(); S.gen = gen; save(); } };
});
