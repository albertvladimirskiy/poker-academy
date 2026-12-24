// Optional sync between devices through one secret gist in the player's own GitHub account.
// The access key stays in this browser: it is never put in the gist, an export file or the page address.
PA.def('sync', function (PA) {
  const S = PA.store, KEY = 'poker-academy-sync', FILE = 'poker-academy-progress.json', API = 'https://api.github.com/gists', GAP = 20000;
  let cfg = null, state = 'off', note = '', last = 0, timer = 0, running = null, dirty = false, seen = null, tell = () => {};
  const keep = () => { if (!S.persistent) return; try { cfg ? localStorage.setItem(KEY, JSON.stringify(cfg)) : localStorage.removeItem(KEY); } catch { /* storage blocked: sync lasts until the page closes */ } };
  const set = (s, n = '') => { state = s; note = n; tell(false); };
  async function call(url, method = 'GET', body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000); let r;
    try {
      r = await fetch(url, { method, cache: 'no-store', signal: stop.signal, headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (r.ok) return await r.json();
    } catch { throw Object.assign(new Error('No connection. Progress is safe on this device and will sync later.'), { offline: true }); } finally { clearTimeout(t); }
    const limited = r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0');
    throw Object.assign(new Error(r.status === 401 ? 'GitHub did not accept this key. It may be mistyped, expired or deleted.' : limited ? 'GitHub asked us to slow down. Sync will try again later.' : r.status === 403 || r.status === 404 ? 'This key cannot use gists. Make one with the "gist" permission.' : `GitHub had a problem (${r.status}). Sync will try again later.`), { status: r.status });
  }
  async function find() { // the oldest matching gist wins, so two devices set up at once agree
    const hits = [];
    for (let p = 1; p <= 20; p++) { const l = await call(`${API}?per_page=100&page=${p}`); hits.push(...l.filter(g => g.files && Object.hasOwn(g.files, FILE))); if (l.length < 100) break; }
    return hits.sort((a, b) => a.created_at < b.created_at ? -1 : 1).map(g => g.id)[0] || null;
  }
  async function read() {
    const g = await call(`${API}/${cfg.id}`), f = g.files && g.files[FILE]; if (!f) return null;
    if (!f.truncated) return f.content;
    const r = await fetch(f.raw_url, { cache: 'no-store' }).catch(() => null); // files over 1 MB; no key is sent here
    if (!r || !r.ok) throw Object.assign(new Error('Could not download the synced file. Sync will try again later.'), { offline: true });
    return r.text();
  }
  async function once() {
    dirty = false; const mine = cfg;
    if (!cfg.id) cfg.id = await find();
    let text = null;
    if (cfg.id) try { text = await read(); } catch (e) { if (e.status !== 404) throw e; cfg.id = await find(); if (cfg.id) text = await read(); }
    if (cfg !== mine) return;
    let changed = false;
    if (text !== null && text !== seen) {
      try { changed = S.merge(text, !cfg.joined); } catch { throw new Error('The synced file is damaged, so it was left alone. Export your progress, then delete the gist to start fresh.'); }
    }
    const out = S.syncText(), body = { description: 'Poker Academy progress (written by the app)', files: { [FILE]: { content: out } } };
    if (!cfg.id) cfg.id = (await call(API, 'POST', { ...body, public: false })).id; else if (out !== text) await call(`${API}/${cfg.id}`, 'PATCH', body);
    if (cfg !== mine) return;
    seen = out; cfg.joined = true; last = Date.now(); keep(); state = 'ok'; note = ''; tell(changed);
  }
  function run() { // one at a time; changes made meanwhile are picked up by the next run
    clearTimeout(timer); timer = 0; if (!cfg) return Promise.resolve(false); if (running) return running;
    set('busy');
    return running = once().then(() => true, e => { dirty = true; if (cfg) set(e.offline ? 'offline' : 'error', e.message); return false; }).finally(() => { running = null; if (dirty && state === 'ok') later(); });
  }
  function later() { dirty = true; if (cfg && !timer && !running) timer = setTimeout(run, Math.max(4000, last + GAP - Date.now())); }
  async function connect(token) {
    token = String(token).trim(); if (!/^(gh[a-z]_|github_pat_)[A-Za-z0-9_]{10,250}$/.test(token)) { set('off', 'That does not look like a GitHub key. It should start with ghp_ or github_pat_.'); return false; }
    if (running) await running; cfg = { token, id: null, joined: false }; seen = null;
    if (await run()) return true; const why = note; cfg = null; keep(); set('off', why); return false;
  }
  function disconnect() { clearTimeout(timer); timer = 0; cfg = null; seen = null; keep(); set('off'); }
  function start(onChange) {
    tell = onChange; S.onSave = later;
    if (S.persistent) try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && typeof c.token === 'string') cfg = { token: c.token, id: typeof c.id === 'string' && /^\w+$/.test(c.id) ? c.id : null, joined: c.joined === true }; } catch { /* not connected */ }
    return run();
  }
  return { start, connect, disconnect, run, get on() { return !!cfg; }, get joined() { return !!cfg && cfg.joined; }, get dirty() { return dirty; }, get status() { return { state, note, last }; } };
});
