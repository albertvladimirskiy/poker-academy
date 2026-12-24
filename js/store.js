// Progress: localStorage plus JSON export and import. Imported files are untrusted, so every field is rebuilt.
PA.def('store', function (PA) {
  const KEY = 'poker-academy-v1', DAY = 864e5, STEPS = [10 * 6e4, DAY, 3 * DAY, 7 * DAY, 16 * DAY];
  const blank = () => ({ v: 1, lessons: {}, results: [], srs: {}, hands: [], settings: { theme: 'auto', pause: true, speed: 500 } });
  let S = blank(), ok = true;
  const has = typeof document !== 'undefined' && !globalThis.PA_NO_STORAGE; // tests.html must never touch real progress
  const num = (x, d = 0) => typeof x === 'number' && isFinite(x) ? x : d;
  const specOk = s => { try { PA.quiz.build(s); return JSON.stringify(s).length < 4000; } catch { return false; } };
  function clean(o) {
    if (!o || typeof o !== 'object' || o.v !== 1) throw new Error('This is not a Poker Academy progress file.');
    const s = blank();
    for (const l of PA.lessons ? PA.lessons.list : []) { const x = o.lessons && o.lessons[l.id]; if (x) s.lessons[l.id] = { passed: x.passed === true, best: Math.min(1, Math.max(0, num(x.best))), tries: num(x.tries) }; }
    const topics = PA.quiz ? PA.quiz.TOPICS : {};
    s.results = (Array.isArray(o.results) ? o.results : []).filter(r => r && Object.hasOwn(topics, r.topic)).slice(-5000).map(r => ({
      t: num(r.t), topic: r.topic, src: ['drill', 'table', 'lesson'].includes(r.src) ? r.src : 'drill', ok: r.ok === true ? true : r.ok === false ? false : null,
      ...(/^(fold|check|call|bet|raise)>(fold|check|call|bet|raise)$/.test(r.err) ? { err: r.err } : {}) }));
    for (const x of Object.values(o.srs && typeof o.srs === 'object' ? o.srs : {})) if (x && specOk(x.spec)) s.srs[JSON.stringify(x.spec)] = { spec: x.spec, box: Math.min(4, Math.max(0, num(x.box) | 0)), due: num(x.due) };
    s.hands = (Array.isArray(o.hands) ? o.hands : []).slice(-60).filter(h => { try { return PA.game.replay(h).done; } catch { return false; } })
      .map(h => ({ ...PA.game.pack(h), t: num(h.t) }));
    const g = o.settings || {};
    s.settings = { theme: ['auto', 'light', 'dark'].includes(g.theme) ? g.theme : 'auto', pause: g.pause !== false, speed: Math.min(2000, Math.max(0, num(g.speed, 500))) };
    return s;
  }
  function save() { if (!has) return; try { localStorage.setItem(KEY, JSON.stringify(S)); ok = true; } catch { ok = false; } }
  function load() {
    if (!has) return;
    let raw; try { raw = localStorage.getItem(KEY); } catch { ok = false; return; } // storage blocked: play on, and Progress says so
    if (!raw) return;
    try { S = clean(JSON.parse(raw)); } catch { try { localStorage.setItem(KEY + '-damaged', raw); } catch { ok = false; } S = blank(); } // keep the unreadable copy
  }
  function record(topic, src, good, extra = {}) { S.results.push({ t: Date.now(), topic, src, ok: good, ...extra }); if (S.results.length > 5000) S.results.shift(); save(); }
  // Leitner boxes: a miss goes to box 0, each later success moves it one step out, and success in the last box retires it.
  function miss(spec, now = Date.now()) { S.srs[JSON.stringify(spec)] = { spec, box: 0, due: now + STEPS[0] }; save(); }
  function reviewed(spec, good, now = Date.now()) {
    const k = JSON.stringify(spec), x = S.srs[k];
    if (!x) { if (!good) miss(spec, now); return; }
    if (!good) return miss(spec, now);
    if (x.box >= 4) delete S.srs[k]; else { x.box++; x.due = now + STEPS[x.box]; }
    save();
  }
  const due = (now = Date.now()) => Object.values(S.srs).filter(x => x.due <= now).sort((a, b) => a.due - b.due);
  return { KEY, get state() { return S; }, get saving() { return ok; }, load, save, record, miss, reviewed, due, STEPS,
    exportText: () => JSON.stringify(S), importText(t) { S = clean(JSON.parse(t)); save(); }, reset() { S = blank(); save(); } };
});
