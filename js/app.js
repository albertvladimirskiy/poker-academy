// The user interface. Everything here is display and input; rules, odds and grading live in the other files.
(function () {
  const E = PA.engine, Z = PA.quiz, L = PA.lessons, S = PA.store, B = PA.bots, A = PA.coach, Ch = PA.charts, { Hand, replay, pack } = PA.game;
  const $ = s => document.querySelector(s), view = $('#view');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const bb = chips => Z.bb(chips / 2), SUIT = ['spades', 'hearts', 'diamonds', 'clubs'];
  const card = c => `<span class="card s${c & 3}" role="img" aria-label="${E.RANK_NAME[c >> 2]} of ${SUIT[c & 3]}">${E.RANKS[c >> 2] === 'T' ? '10' : E.RANKS[c >> 2]}${E.SYM[c & 3]}</span>`;
  const cardsHTML = cs => cs.map(card).join(''), back = '<span class="card back" role="img" aria-label="hidden card"></span>';
  const rich = html => html.replace(/<span class="cards" data-cards="([^"]*)"><\/span>/g, (_, s) => cardsHTML(E.cards(s)));
  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };

  // ---------- worker built from the loaded modules (importScripts and fetch fail on file://) ----------
  const jobs = new Map(); let worker = null, jobId = 0;
  try {
    const src = 'globalThis.PA={def(n,f){PA[n]=f(PA)}};\n' + PA.src.filter(([n]) => n !== 'store' && n !== 'sync').map(([n, f]) => `PA.def(${JSON.stringify(n)},${f});`).join('\n') +
      '\nonmessage=e=>{const{id,fn,args}=e.data;try{const[m,f]=fn.split(".");postMessage({id,out:PA[m][f](...args)})}catch(x){postMessage({id,err:x.message})}};';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); worker = new Worker(url);
    worker.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); e.data.err ? j.no(new Error(e.data.err)) : j.yes(e.data.out); };
    worker.onerror = e => { e.preventDefault(); worker = null; for (const j of jobs.values()) j.retry(); jobs.clear(); };
  } catch { worker = null; }
  function run(fn, ...args) { // same call with or without a worker
    const local = () => { const [m, f] = fn.split('.'); return PA[m][f](...args); };
    if (!worker) return new Promise((yes, no) => setTimeout(() => { try { yes(local()); } catch (e) { no(e); } }));
    return new Promise((yes, no) => { const id = ++jobId; jobs.set(id, { yes, no, retry: () => { try { yes(local()); } catch (e) { no(e); } } }); worker.postMessage({ id, fn, args }); });
  }
  const build = spec => run('quiz.build', spec);
  const usingWorker = () => !!worker;

  // ---------- shared pieces ----------
  const say = (kind, title, items) => items && items.length ? `<div class="say ${kind}"><b>${title}</b>${items.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : '';
  const sayAll = x => say('fact', 'Math', x.facts) + say('advice', 'Strategy advice (simplified)', x.advice) + say('assume', 'Assumptions', x.assume);
  const verdict = (ok, title) => `<div class="verdict ${ok === true ? 'good' : ok === false ? 'bad' : 'close'}">${ok === true ? '✓' : ok === false ? '✗' : '≈'} ${esc(title)}</div>`;
  function evTable(an) {
    if (an.kind !== 'model') return '';
    return `<div class="scroll"><table><tr><th>Option</th><th>EV</th><th>If assumptions change</th><th></th></tr>${an.options.map(o => `<tr><td>${esc(o.label)}</td><td>${bb(o.ev)}</td><td>${o.type === 'fold' ? '0bb' : `${bb(o.lo)} to ${bb(o.hi)}`}</td><td>${o.ok ? 'accepted' : ''}</td></tr>`).join('')}</table></div><p class="small soft">EV ${an.exact ? 'computed exactly from the assumptions' : `simulated, about ± ${bb(an.evErr)}`}.</p>`;
  }
  const rangeGrid = cls => `<div class="grid13 mini" role="img" aria-label="Assumed range grid">${E.CLASSES.map(c => `<div><i style="opacity:${(cls[c] || 0).toFixed(2)}"></i><span${(cls[c] || 0) > 0.5 ? ' style="color:var(--accent-ink)"' : ''}>${c}</span></div>`).join('')}</div>`;
  const rangesHTML = (an, open) => an.ranges.map(r => `<details${open ? ' open' : ''}><summary>${r.pos}, ${esc(r.styleName.toLowerCase())}: assumed range</summary><p class="small">${esc(r.about)} About ${Z.n1(r.combos)} weighted combos fit their actions, ${Z.pct(r.share)} of all hands.${r.parts.length ? ' ' + r.parts.map(p => `${esc(p[0])} ${Math.round(p[1] * 100)}%`).join(', ') + '.' : ''}</p>${rangeGrid(r.classes)}</details>`).join('');

  const XY = [[50, 87], [13, 72], [13, 25], [50, 11], [87, 25], [87, 72]], BXY = [[50, 67], [29, 62], [29, 35], [50, 27], [71, 35], [71, 62]];
  const verb = (a, g, i) => a.type === 'raise' ? `${g.level === 0 ? 'bets' : 'raises to'} ${bb(a.to)}${a.to === g.legal(i).maxTo ? ' (all in)' : ''}` : a.type === 'call' ? `calls ${bb(g.legal(i).call)}` : a.type + 's';
  function walk(h, upto = Infinity) { // replay once, collecting the log and each seat's latest action
    const g = new Hand(h), log = [], last = []; let street = -1;
    for (const a of h.actions.slice(0, upto)) { if (g.street !== street) { street = g.street; log.push({ street, board: g.board.slice(), acts: [] }); last.length = 0; } const i = g.toAct, t = verb(a, g, i); log[log.length - 1].acts.push({ i, t }); last[i] = t; g.act(a); }
    if (g.street !== street) last.length = 0;
    return { g, log, last };
  }
  const logHTML = (h, w) => `<div class="log">${w.log.map(s => `<p><b>${['Preflop', 'Flop', 'Turn', 'River'][s.street]}</b>${s.street ? ' ' + cardsHTML(s.street === 1 ? s.board : s.board.slice(-1)) : ''} ${s.acts.map(a => `${a.i === h.hero ? 'You' : w.g.pos(a.i)} ${esc(a.i === h.hero ? a.t.replace(/^(\w+?)s\b/, '$1') : a.t)}`).join(', ')}.</p>`).join('') || '<p class="soft">Blinds are posted.</p>'}</div>`;
  function tableHTML(h, w, o = {}) {
    const g = w.g, n = g.n, res = g.result, show = i => i === h.hero || o.reveal || (res && res.showdown && !g.folded[i]);
    const strip = `<div class="order"><b>Action order</b>${g.order().map(i => `<span class="${g.folded[i] ? 'out' : i === g.toAct ? 'on' : ''}">${g.pos(i)}${i === h.hero ? ' (you)' : ''}</span>`).join('')}</div>`;
    let seats = '';
    for (let i = 0; i < n; i++) {
      const p = (i - h.hero + n) % n, [x, y] = XY[p], [bx, by] = BXY[p], st = B.STYLES[h.styles[i]];
      seats += `<div class="seat${i === g.toAct ? ' on' : ''}${g.folded[i] ? ' out' : ''}${i === h.hero ? ' me' : ''}" style="left:${x}%;top:${y}%"><div><b>${g.pos(i)}</b>${i === g.button ? '<span class="dealer" title="Dealer button">D</span>' : ''} <span class="about soft">${i === h.hero ? 'You' : esc(st.name)}</span></div><div>${show(i) ? cardsHTML(g.hole[i]) : g.folded[i] ? '' : back + back}</div><div class="stack">${bb(g.stacks[i])}</div><div class="soft">${esc(res && res.won[i] > (res.refund && res.refund.seat === i ? res.refund.amount : 0) ? 'wins ' + bb(res.won[i] - (res.refund && res.refund.seat === i ? res.refund.amount : 0)) : w.last[i] || (g.folded[i] ? 'folded' : ' '))}</div></div>`;
      if (g.bet[i] && !g.done) seats += `<div class="bet" style="left:${bx}%;top:${by}%">${bb(g.bet[i])}</div>`;
    }
    const board = g.board.map(card).join('') + '<span class="card empty"></span>'.repeat(5 - g.board.length);
    return `${strip}<div class="felt">${seats}<div class="mid">${board}<div>Pot ${bb(res ? res.pots.reduce((s, p) => s + p.amount, 0) : g.pot)}</div></div></div>`;
  }
  function resultHTML(h, g) {
    const r = g.result, who = i => i === h.hero ? 'You' : g.pos(i), net = r.net[h.hero];
    return `<p><b>${net > 0 ? `You win ${bb(net)}` : net < 0 ? `You lose ${bb(-net)}` : 'You break even'} on this hand.</b></p>${r.pots.map((p, k) => `<p class="small">${r.pots.length > 1 ? (k ? `Side pot ${k}` : 'Main pot') : 'Pot'} ${bb(p.amount)}: ${p.winners.map(who).join(' and ')}${r.showdown && p.eligible.length > 1 ? ` with ${E.describe(r.score[p.winners[0]])}` : ''}${p.winners.length > 1 ? ' (split)' : ''}.</p>`).join('')}${r.refund ? `<p class="small soft">${bb(r.refund.amount)} was not called and went back to ${who(r.refund.seat) === 'You' ? 'you' : who(r.refund.seat)}.</p>` : ''}`;
  }

  // ---------- questions (used by drills, practice and mastery checks) ----------
  // qs = { q, ans, res, hint }
  function questionHTML(x, foot = '', focus = true) {
    const q = x.q, done = x.res, sp = q.spot ? walk(q.spot) : null, long = q.type === 'choice' && q.choices.some(c => c.label.length > 34);
    const form = q.type === 'number'
      ? `<form data-form="answer" class="row"><label>Your answer <input type="text" inputmode="decimal" name="n" size="8" autocomplete="off" ${focus && !done ? 'data-auto' : ''} ${done ? 'disabled' : ''} value="${esc((done ? x.ans : x.draft) || '')}"></label> ${q.unit === 'bb' && !done ? '<button type="button" data-act="sign" aria-label="Change sign">±</button> ' : ''}<span class="soft">${q.unit}</span>${done ? '' : '<button class="main">Check<kbd>Enter</kbd></button>'}</form>`
      : `<div class="choices${long ? ' stack' : ''}">${q.choices.map((c, i) => `<button data-act="choose" data-v="${esc(c.id)}" ${done ? 'disabled' : ''} class="${done ? (q.accept.includes(c.id) ? 'yes' : c.id === x.ans ? (done.ok === null ? 'meh' : 'no') : '') : ''}">${esc(c.label)}<kbd>${i + 1}</kbd></button>`).join('')}</div>`;
    const shows = q.show.length ? `<div class="shows">${q.show.map(([t, cs]) => `<div><small>${esc(t)}</small>${cardsHTML(cs)}</div>`).join('')}</div>` : '';
    const body = `<h2>${esc(q.prompt)}</h2>${shows}${form}
      ${!done && x.hint ? `<div class="hint">${esc(q.hint)}</div>` : ''}${!done ? `<button data-act="hint" class="quiet">Hint<kbd>H</kbd></button>` : ''}
      ${done ? `<div aria-live="polite">${verdict(done.ok, done.verdict + (done.ok === true && q.type === 'choice' && !q.analysis ? '' : `. Answer: ${done.answer}`))}${sayAll(q)}${q.analysis ? evTable(q.analysis) : ''}${q.chart ? `<p><a href="#charts/${q.chart.kind}/${q.chart.key}/${q.chart.cls}">See this chart</a></p>` : ''}</div>` : ''}${foot}`;
    return sp ? `<div class="play drill"><div>${tableHTML(q.spot, sp)}${body}</div><div><h3>So far</h3>${logHTML(q.spot, sp)}${rangesHTML(q.analysis, !done)}</div></div>` : body;
  }
  // 0,125 and 33,333 with a decimal comma: "1,000" is also read as 1, and the reading that fits the question counts.
  const comma = s => { const m = /^\s*([+\-−]?\d{1,3}),(\d{3})\s*(bb|%)?\s*$/i.exec(s); return m ? parseFloat(m[1].replace('−', '-') + '.' + m[2]) : NaN; };
  const showHint = x => { const i = view.querySelector('input[name=n]'); x.hint = true; if (i) x.draft = i.value; };
  const readNumber = s => { const t = String(s).trim().replace(/[−–]/g, '-').replace(/(bb|%|outs?|combos?)$/i, '').trim().replace(/^([+-]?\d{1,3}(,\d{3})+)(?=\.|$)/, x => x.replace(/,/g, '')).replace(',', '.'); return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : NaN; };
  // Returns true if the answer was accepted for grading.
  function answer(x, v, src, review) {
    if (!x || x.res) return false; let val = v;
    if (x.q.type === 'number') { val = readNumber(v); if (!isFinite(val)) { toast('Type a number, for example 33 or 2.5'); return false; } const alt = comma(v); if (isFinite(alt) && (x.q.unit === '%' || Math.abs(alt - x.q.answer) < Math.abs(val - x.q.answer))) val = alt; }
    x.ans = v; x.res = Z.grade(x.q, val); S.record(x.q.topic, src, x.res.ok);
    if (x.res.ok === false) S.miss(x.q.spec); else if (review) S.reviewed(x.q.spec, true); return true;
  }

  // ---------- router ----------
  const PAGES = { learn: 'Learn', drills: 'Drills', table: 'Table', replay: 'Replays', charts: 'Charts', progress: 'Progress' }, KEYS = { L: 'learn', D: 'drills', T: 'table', R: 'replay', C: 'charts', P: 'progress' };
  let page = 'learn', args = [], ctl = null, token = 0;
  const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
  function route() {
    let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* malformed address: go to the first page */ } const [p, ...a] = h.split('/'); page = Object.hasOwn(PAGES, p) ? p : 'learn'; args = a; token++;
    $('#nav').innerHTML = Object.entries(PAGES).map(([k, t]) => `<a href="#${k}"${k === page ? ' aria-current="page"' : ''}>${t}</a>`).join('');
    document.title = PAGES[page] + ' · Poker Academy'; ctl = views[page]; Promise.resolve(ctl.open(...a)).catch(fail); window.scrollTo(0, 0);
  }
  const fail = e => { console.error(e); view.innerHTML = `<div class="panel"><h1>Something went wrong</h1><p>${esc(e.message)}</p><button data-act="reload" class="main">Try again</button></div>`; };
  function paint(html) { view.innerHTML = html; const f = view.querySelector('[data-auto]'); if (f) f.focus({ preventScroll: true }); }
  const loading = t => view.innerHTML = `<div class="panel soft">${t || 'Working it out…'}</div>`;
  const views = {};

  // ---------- learn ----------
  views.learn = (() => {
    let les = null, mode = 'list', x = null, chk = null; const seenQ = {};
    const list = () => {
      const st = S.state, nx = L.next(st), n = L.list.filter(l => (st.lessons[l.id] || {}).passed).length;
      paint(`<div class="read"><h1>Your path</h1><p class="soft">${n} of ${L.list.length} lessons passed. Pass each mastery check with 4 of 5 to unlock the next lesson. If you know a topic already, go straight to its check.</p>
        <div class="panel"><ol class="path">${L.list.map((l, i) => { const p = (st.lessons[l.id] || {}).passed, u = L.unlocked(l.id, st); return `<li class="${p ? 'done' : l === nx ? 'now' : ''}"><button data-act="lesson" data-v="${l.id}" ${u ? '' : 'disabled'}><span class="mark">${p ? '✓' : i + 1}</span><span><b>${l.title}</b><br><span class="small soft">${p ? `Passed, best ${Math.round(st.lessons[l.id].best * 100)}%` : u ? (l === nx ? 'Next up' : 'Open') : 'Locked'}</span></span></button></li>`; }).join('')}</ol></div></div>`);
    };
    const show = () => {
      if (mode === 'check') {
        const n = chk.i + 1, last = n === chk.specs.length;
        return paint(`<div class="${x.q.spot ? '' : 'read'}"><p class="soft">${les.title}: mastery check, question ${n} of ${chk.specs.length}. ${chk.right} right so far.</p><div class="panel">${questionHTML(x, x.res ? `<button class="main" data-act="next" data-auto>${last ? 'See result' : 'Next question'}<kbd>Enter</kbd></button>` : '')}</div></div>`);
      }
      if (mode === 'result') {
        const pass = chk.right / chk.specs.length >= L.PASS, i = L.list.indexOf(les), nx = L.list[i + 1];
        return paint(`<div class="read panel"><h1>${pass ? 'Passed' : 'Not yet'}: ${chk.right} of ${chk.specs.length}</h1><p>${pass ? (nx ? `You unlocked <b>${nx.title}</b>.` : 'That was the last lesson. Drills and table play are where the skill grows now.') : 'You need 4 of 5. Your misses are saved in Drills and will come back for review. Reread the lesson and try a fresh set of questions.'}</p><div class="row">${pass && nx ? `<button class="main" data-act="lesson" data-v="${nx.id}" data-auto>Next lesson<kbd>Enter</kbd></button>` : `<button class="main" data-act="lesson" data-v="${les.id}" data-auto>Back to the lesson<kbd>Enter</kbd></button>`}<button data-act="list">All lessons</button></div></div>`);
      }
      paint(`<article class="read"><p><a href="#learn" data-act="list">All lessons</a></p><h1>${les.title}</h1><section class="panel">${rich(les.body)}</section><section class="panel"><h2>Worked example</h2>${rich(les.html)}</section>
        <section class="panel"><h2>Try one</h2>${questionHTML(x, x.res ? '<button data-act="again">Another one<kbd>N</kbd></button>' : '', false)}</section><button class="main" data-act="check">Take the mastery check<kbd>M</kbd></button></article>`);
    };
    const load = async spec => { const t = token; x = null; loading(); const q = await build(spec); if (t !== token) return false; x = { q }; show(); return true; };
    const openLesson = async id => { if (!L.byId(id) || !L.unlocked(id, S.state)) { go('learn'); return; } les = L.byId(id); les.html = les.html || les.example(); mode = 'read'; await load(L.practice(id)); window.scrollTo(0, 0); };
    const next = async () => {
      if (mode !== 'check' || !chk || !x || !x.res) return;
      if (++chk.i < chk.specs.length) return load(chk.specs[chk.i]);
      const st = S.state.lessons[les.id] || { passed: false, best: 0, tries: 0 }, r = chk.right / chk.specs.length; S.state.lessons[les.id] = { passed: st.passed || r >= L.PASS, best: Math.max(st.best, r), tries: st.tries + 1 }; S.save(); mode = 'result'; show();
    };
    const ans = v => { if (!x) return; if (answer(x, v, 'lesson') && mode === 'check' && x.res.ok !== false) chk.right++; show(); };
    return { open: id => { mode = 'list'; return id ? openLesson(id) : list(); },
      act: { lesson: v => go('learn/' + v), list: () => go('learn'), choose: ans, hint: () => { if (x && !x.res) { showHint(x); show(); } }, again: () => load(L.practice(les.id)),
        check: async () => { if (mode !== 'read') return; mode = 'check'; x = chk = null; loading('Preparing five questions…'); const t = token, specs = await run('lessons.check', les.id, undefined, seenQ[les.id]); if (t !== token) return; seenQ[les.id] = specs.filter(s => s.g === 's').map(s => s.id); chk = { specs, i: 0, right: 0 }; await load(specs[0]); }, next },
      submit: ans, peek: () => x && x.q,
      key: k => { if (mode === 'list') { if (k === 'Enter') { const n = L.next(S.state); if (n) go('learn/' + n.id); } return; }
        if (mode === 'result' || !x) return; if (/^[1-9]$/.test(k) && !x.res && x.q.type === 'choice' && x.q.choices[k - 1]) return ans(x.q.choices[k - 1].id); if (k === 'h') return this_('hint'); if (mode === 'read') { if (k === 'n' && x.res) return this_('again'); if (k === 'm') return this_('check'); } if (mode === 'check' && k === 'Enter' && x.res) return next(); } };
  })();
  const this_ = (name, v) => Promise.resolve(ctl.act[name](v)).catch(fail);

  // ---------- drills ----------
  views.drills = (() => {
    let mode = 'mix', x = null, streak = 0, review = false;
    const SETS = [['Rules', ['winner', 'minraise', 'mainpot', 'order']], ['Preflop', ['open', 'vsopen', 'vs3bet']], ['Postflop', ['cbet', 'value', 'bluff', 'river', 'multiway']], ['Math', ['need', 'evcall', 'allin', 'implied', 'bluffneed', 'evbluff', 'thin', 'allfold', 'swing']], ['Reading', ['outs', 'outsvs', 'hit', 'combos', 'rangeeq', 'bayes']]];
    const all = SETS.flatMap(s => s[1]), mixW = [...SETS[1][1], ...SETS[2][1], 'need', 'evcall', 'allin', 'outs', 'outsvs', 'combos', 'bayes', 'rangeeq', 'implied'];
    const head = () => { const due = S.due().length, chip = (id, t) => `<button data-act="mode" data-v="${id}" aria-pressed="${mode === id}">${t}</button>`;
      return `<div class="chips"><h1>Drills</h1>${chip('mix', 'Mixed practice')}${chip('review', `Reviews due (${due})`)}<label class="soft">One skill <select data-set="mode"><option value="">Choose…</option>${SETS.map(([n, g]) => `<optgroup label="${n}">${g.map(id => `<option value="${id}" ${id === mode ? 'selected' : ''}>${Z.G[id].name}</option>`).join('')}</optgroup>`).join('')}</select></label></div>`; };
    const show = () => {
      if (!x) { const nxt = Object.values(S.state.srs).sort((a, b) => a.due - b.due)[0], mins = nxt && Math.max(1, Math.round((nxt.due - Date.now()) / 6e4));
        return paint(`${head()}<div class="panel read"><h2>No reviews due</h2><p>${nxt ? `Your next missed spot comes back in ${mins < 90 ? mins + ' min' : mins < 2880 ? Math.round(mins / 60) + ' hours' : Math.round(mins / 1440) + ' days'}.` : 'Spots you miss will show up here after 10 minutes, then 1, 3, 7 and 16 days.'}</p><button class="main" data-act="mode" data-v="mix" data-auto>Practise something new</button></div>`); }
      paint(`${head()}<div class="panel"><p class="soft small">${review ? 'Review of a spot you missed. ' : ''}${Z.TOPICS[x.q.topic]}. ${streak > 1 ? `${streak} in a row.` : ''}</p>${questionHTML(x, x.res ? '<button class="main" data-act="next" data-auto>Next<kbd>Enter</kbd></button>' : '')}</div>`);
    };
    const next = async () => {
      const t = ++token, due = S.due(); x = null; review = false; let spec;
      if (mode === 'review' || due.length) { if (!due.length) { x = null; return show(); } spec = due[0].spec; review = true; }
      loading('Finding a spot…'); if (!spec) spec = await run('quiz.make', mode === 'mix' ? Z.pick(mixW, Math.random) : mode);
      if (t !== token) return; let q; try { q = await build(spec); } catch (e) { if (!review) throw e; S.drop(spec); return next(); } if (t !== token) return; x = { q }; show();
    };
    const ans = v => { if (!x) return; if (answer(x, v, 'drill', review)) streak = x.res.ok === false ? 0 : streak + 1; show(); };
    return { open: m => { if (m && (all.includes(m) || m === 'review' || m === 'mix')) mode = m; return next(); }, set: (k, e) => { if (e.value) go('drills/' + e.value); }, act: { mode: v => go('drills/' + v), choose: ans, next: () => x && !x.res ? undefined : next(), hint: () => { if (x && !x.res) { showHint(x); show(); } } }, submit: ans, peek: () => x && x.q,
      key: k => { if (!x) return; if (/^[1-9]$/.test(k) && !x.res && x.q.type === 'choice' && x.q.choices[k - 1]) ans(x.q.choices[k - 1].id); else if (k === 'h') this_('hint'); else if ((k === 'Enter' || k === 'n') && x.res) next().catch(fail); } };
  })();

  // ---------- table ----------
  views.table = (() => {
    let h = null, g = null, mem = null, stacks = null, button = Math.floor(Math.random() * 6), net = 0, played = 0, an = null, fb = null, hint = false, busy = false, paused = false, to = 0, timer = 0, seatStyles = null;
    const hero = 0;
    function deal() {
      clearTimeout(timer); seatStyles = seatStyles || ['balanced', ...E.shuffle(B.TABLE.slice())];
      stacks = (stacks || Array(6).fill(200)).map(s => s < 200 || s > 400 ? 200 : s); button = (button + 1) % 6;
      h = { stacks, button, deck: E.shuffle(E.deck()).slice(0, 17), styles: seatStyles, hero, actions: [] }; g = new Hand(h); mem = B.memory(); an = fb = null; hint = busy = paused = false; step();
    }
    function push(a) { B.remember(mem, g, g.toAct, a); g.act(a); h.actions.push(a); }
    function finish() { if (h.saved) return; h.saved = true; stacks = g.stacks.slice(); net += g.result.net[hero]; played++; S.state.hands.push({ ...pack(h), t: Date.now() }); if (S.state.hands.length > 60) S.state.hands.shift(); S.save(); }
    function step() {
      clearTimeout(timer); if (page !== 'table') return;
      if (g.done) { finish(); return show(); }
      if (g.toAct === hero) { const P = presets(); const oop = g.raises && B.POSTFLOP.indexOf(g.pos(hero)) < B.POSTFLOP.indexOf(g.pos(mem.last)), d = g.street ? 1 : g.raises ? (oop ? 1 : 0) : g.pos(hero) === 'SB' ? 1 : 0; to = P[d] ? P[d][1] : g.legal().minTo; an = null; const me = h, n = h.actions.length; show(); run('coach.analyze', pack(h)).then(r => { if (h === me && h.actions.length === n) { an = r; if (hint) show(); } }).catch(oops); return; }
      show(); timer = setTimeout(() => { if (page !== 'table' || g.done || g.toAct === hero) return; push(B.decide(h.styles[g.toAct], g, g.toAct, mem)); step(); }, g.folded[hero] ? S.state.settings.speed / 4 : S.state.settings.speed);
    }
    async function act(a) {
      if (busy || paused || !g || g.done || g.toAct !== hero) return; busy = true; const me = h; lock();
      try {
        const r = await run('coach.analyze', pack(h), a.type === 'raise' ? a.to : undefined); if (h !== me) return; const v = A.grade(r, a);
        S.record(r.topic, 'table', v.ok, v.err ? { err: v.err } : {}); fb = { r, v }; hint = false; push(a); busy = false; paused = S.state.settings.pause && !g.done; paused ? show() : step();
      } catch (e) { busy = false; oops(e); }
    }
    const oops = e => { if (page === 'table') fail(e); else console.error(e); };
    const lock = () => view.querySelectorAll('.controls button').forEach(b => b.disabled = true);
    function presets() {
      const l = g.legal(); if (!l.canRaise) return []; const c = t => Math.max(l.minTo, Math.min(l.maxTo, Math.round(t))), k = 2 * mem.limpers;
      const p = g.street === 0 ? (g.raises === 0 ? [['2.5bb', 5 + k], ['3bb', 6 + k], ['4bb', 8 + k]].map(([n, t]) => [k ? bb(t) : n, t]) : [['3×', g.level * 3], ['4×', g.level * 4]]) : g.level === 0 ? [['⅓ pot', g.pot / 3], ['⅔ pot', g.pot * 2 / 3], ['Pot', g.pot]] : [['Min', l.minTo], ['3×', g.level * 3], ['4×', g.level * 4]];
      return [...p.map(([n, t]) => [n, c(t)]), ['All in', l.maxTo]];
    }
    function controls() {
      if (g.done) return `${resultHTML(h, g)}<div class="row"><button class="main" data-act="deal" data-auto>Next hand<kbd>N</kbd></button><button data-act="review">Replay this hand<kbd>P</kbd></button></div>`;
      if (paused) return `${verdict(fb.v.ok, fb.v.title)}<div class="row"><button class="main" data-act="go" data-auto>Continue<kbd>Enter</kbd></button><span class="soft">Read the coach, then continue.</span></div>`;
      if (g.toAct !== hero) return `<div class="row"><span class="soft">${g.folded[hero] ? 'You folded. Watching the rest.' : `${g.pos(g.toAct)} is thinking…`}</span>${g.folded[hero] ? '<button data-act="skip">Skip to the end<kbd>N</kbd></button>' : ''}</div>`;
      const l = g.legal(), w = g.level === 0 ? 'Bet' : 'Raise to';
      return `<div class="row">${l.canFold ? '<button data-act="fold">Fold<kbd>F</kbd></button>' : ''}<button data-act="call">${l.canCheck ? 'Check' : `Call ${bb(l.call)}`}<kbd>C</kbd></button>${l.canRaise ? `<button class="main" data-act="raise"><span id="rl">${w} ${bb(to)}</span><kbd>R</kbd></button>` : ''}<button class="quiet right" data-act="hint">Hint<kbd>H</kbd></button></div>
        ${l.canRaise ? `<div class="row sizes"><input type="range" min="${l.minTo}" max="${l.maxTo}" step="1" value="${to}" data-slide aria-label="${w} size in half big blinds">${presets().map(([n, t], i) => `<button data-act="size" data-v="${t}">${n}<kbd>${i + 1}</kbd></button>`).join('')}</div>` : ''}`;
    }
    const setTo = t => { const l = g.legal(); to = Math.max(l.minTo, Math.min(l.maxTo, t)); const s = view.querySelector('[data-slide]'), b = $('#rl'); if (s) s.value = to; if (b) b.textContent = `${g.level === 0 ? 'Bet' : 'Raise to'} ${bb(to)}`; };
    function coach() {
      let out = '';
      if (hint && g.toAct === hero && !paused) out += `<div class="hint"><b>Hint.</b> ${an ? esc(an.hint) : 'One moment…'}</div>`;
      if (fb) { const { r, v } = fb; out += `${verdict(v.ok, v.title)}<p><b>You chose:</b> ${esc(v.chosen)} (${PA.game.STREETS[r.street]}).${v.cost > 0.5 && v.ok !== true ? ` The model puts that ${bb(v.cost)} behind the best option.` : ''}</p>${sayAll(r)}${evTable(r)}${rangesHTML(r)}`; }
      return out || '<p class="soft">Make a decision and the coach will explain it here, with the numbers. Use Hint first if you are unsure.</p>';
    }
    function show() {
      if (page !== 'table') return; // the coach may answer after you have left
      const w = walk(h);
      paint(`<div class="play"><div>${tableHTML(h, w)}<div class="panel controls">${controls()}</div></div><div><div class="panel"><h2>Coach</h2><div aria-live="polite">${coach()}</div></div><div class="panel"><h2>This hand</h2>${logHTML(h, w)}</div><p class="small soft">Hands this session: ${played}. Result: ${bb(net)}. <button class="quiet" data-act="seats">New opponents</button></p></div></div>`);
    }
    const mine = () => g && !g.done && !paused && !busy && g.toAct === hero;
    const acts = { deal: () => { if (g.done) deal(); }, go: () => { if (paused) { paused = false; step(); } }, fold: () => { if (mine() && g.legal().canFold) act({ type: 'fold' }); }, call: () => { if (mine()) act({ type: g.legal().canCheck ? 'check' : 'call' }); }, raise: () => { if (mine() && g.legal().canRaise) act({ type: 'raise', to }); }, size: v => { if (mine() && g.legal().canRaise) setTo(+v); },
      hint: () => { if (mine()) { hint = true; show(); } }, review: () => { if (g.done) go('replay/' + (S.state.hands.length - 1)); }, skip: () => { if (g.done || !g.folded[hero]) return; clearTimeout(timer); while (!g.done) push(B.decide(h.styles[g.toAct], g, g.toAct, mem)); paused = false; step(); },
      seats: () => { if (!g.done && h.actions.length) { if (busy || !confirm('Leave this hand? You fold (or check it down if you are all in), the result counts, and new opponents sit down.')) return; clearTimeout(timer); while (!g.done) push(g.toAct === hero ? { type: g.legal().canFold ? 'fold' : 'check' } : B.decide(h.styles[g.toAct], g, g.toAct, mem)); finish(); } seatStyles = null; stacks = null; deal(); } };
    return { open: () => { if (!h) deal(); else if (paused || g.done) show(); else step(); }, act: acts, slide: v => { if (mine()) setTo(+v); },
      key: k => { const p = mine() ? presets() : []; if (k === 'f') acts.fold(); else if (k === 'c') acts.call(); else if (k === 'r') acts.raise(); else if (k === 'h') acts.hint(); else if (/^[1-4]$/.test(k) && p[k - 1]) setTo(p[k - 1][1]); else if (k === 'a' && p.length) setTo(g.legal().maxTo); else if ((k === '+' || k === '=') && p.length) setTo(to + 1); else if (k === '-' && p.length) setTo(to - 1);
        else if (k === 'n') { if (g.done) deal(); else if (g.folded[hero]) acts.skip(); } else if (k === 'p') acts.review(); else if (k === 'Enter' || k === ' ') { if (paused) acts.go(); else if (g.done) deal(); } } };
  })();

  // ---------- replayer ----------
  views.replay = (() => {
    let id = -1, h = null, at = 0, reveal = false, note = null;
    const list = () => { const H = S.state.hands; paint(`<div class="read"><h1>Replays</h1>${H.length ? `<p class="soft">Your last ${H.length} hands. Open one to step through it with the coach.</p><div class="panel"><ul class="path">${H.map((x, i) => { const g = replay(x), n = g.result.net[x.hero]; return `<li><button data-act="open" data-v="${i}"><span>${cardsHTML(g.hole[x.hero])}</span><span>${g.pos(x.hero)}, ${n > 0 ? 'won ' + bb(n) : n < 0 ? 'lost ' + bb(-n) : 'even'}<br><span class="small soft">${x.t ? new Date(x.t).toLocaleString() : ''}</span></span></button></li>`; }).reverse().join('')}</ul></div>` : '<div class="panel"><p>No hands yet. Play a hand and it will appear here.</p><a href="#table">Go to the table</a></div>'}</div>`); };
    const heroTurn = () => at < h.actions.length && walk(h, at).g.toAct === h.hero;
    async function show() {
      const w = walk(h, at), mineNow = heroTurn(), key = id + ':' + at;
      paint(`<p><a href="#replay">All hands</a></p><div class="play"><div>${tableHTML(h, w, { reveal })}<div class="panel controls"><div class="row"><button data-act="first" ${at ? '' : 'disabled'}>Start<kbd>Home</kbd></button><button data-act="prev" ${at ? '' : 'disabled'}>Back<kbd>←</kbd></button><button class="main" data-act="fwd" ${at < h.actions.length ? '' : 'disabled'}>Forward<kbd>→</kbd></button><button data-act="mine">My next decision<kbd>N</kbd></button><button class="quiet" data-act="reveal" aria-pressed="${reveal}">${reveal ? 'Hide' : 'Show'} all cards<kbd>V</kbd></button></div><p class="soft">Step ${at} of ${h.actions.length}</p>${w.g.done ? resultHTML(h, w.g) : ''}</div></div>
        <div><div class="panel"><h2>Coach</h2><div id="note">${mineNow ? (note && note.key === key ? note.html : '<p class="soft">Working it out…</p>') : '<p class="soft">The coach comments when the action is on you. Press N to jump there.</p>'}</div></div><div class="panel"><h2>So far</h2>${logHTML(h, w)}</div></div></div>`);
      if (!mineNow || (note && note.key === key)) return;
      const a = h.actions[at], r = await run('coach.analyze', { ...pack(h), actions: h.actions.slice(0, at) }, a.type === 'raise' ? a.to : undefined), v = A.grade(r, a);
      note = { key, html: `${verdict(v.ok, v.title)}<p><b>You chose:</b> ${esc(v.chosen)}.</p>${sayAll(r)}${evTable(r)}${rangesHTML(r)}` }; const box = $('#note'); if (page === 'replay' && id + ':' + at === key && box) box.innerHTML = note.html;
    }
    const move = n => { if (!h) return; at = Math.max(0, Math.min(h.actions.length, n)); return show(); };
    const acts = { open: v => go('replay/' + v), first: () => move(0), prev: () => move(at - 1), fwd: () => move(at + 1), last: () => move(h.actions.length), reveal: () => { reveal = !reveal; return show(); }, mine: () => { if (!h) return; for (let i = at + 1; i < h.actions.length; i++) if (walk(h, i).g.toAct === h.hero) return move(i); toast('No more decisions by you in this hand'); } };
    return { open: v => { id = v === undefined ? -1 : +v; h = S.state.hands[id] || null; note = null; at = 0; reveal = false; return h ? show() : list(); }, act: acts,
      key: k => { if (!h) return; const f = { ArrowRight: 'fwd', ArrowLeft: 'prev', Home: 'first', End: 'last', n: 'mine', v: 'reveal' }[k]; if (f) this_(f); } };
  })();

  // ---------- charts ----------
  views.charts = (() => {
    let kind = 'open', key = 'UTG', cls = null; const T = { open: 'Opening', vsOpen: 'Facing a raise', vs3bet: 'Facing a 3-bet' }, V = { open: 'raise', vsOpen: '3-bet', vs3bet: '4-bet' };
    const title = k => kind === 'open' ? k : kind === 'vsOpen' ? k.replace('_vs_', ' against ') : k.replace('_ip', ' opened, in position').replace('_oop', ' opened, out of position');
    const show = () => { const t = Ch.table(kind, key), say = a => a.map(x => x === 'raise' ? V[kind] : x).join(' or '); let n = 0; for (const c in t) n += E.CLASS_COMBOS[c].length * (t[c].includes('fold') ? 0.5 : 1);
      paint(`<h1>Preflop charts</h1><p class="soft read">Simplified teaching charts for 100bb six-player games. They are not solver output. You can edit them in <code>js/charts.js</code>.</p><div class="chips"><span>Situation</span>${Object.keys(T).map(k => `<button data-act="kind" data-v="${k}" aria-pressed="${k === kind}">${T[k]}</button>`).join('')}</div><div class="chips"><span>Seat</span>${Object.keys(Ch.sets[kind]).map(k => `<button data-act="chart" data-v="${k}" aria-pressed="${k === key}">${title(k)}</button>`).join('')}</div>
        <div class="panel"><h2>${title(key)}: plays about ${Z.pct(n / 1326)} of all hands</h2><div class="grid13">${E.CLASSES.map(c => { const a = t[c]; return `<button data-act="cell" data-v="${c}" class="${!a ? '' : a.length > 1 ? 'mix' : a[0]}${c === cls ? ' pick' : ''}" title="${c}: ${say(a || ['fold'])}">${c}</button>`; }).join('')}</div><div class="key"><span class="raise">${V[kind]}</span>${kind === 'open' ? '' : '<span class="call">call</span>'}<span class="mix">close, two plays accepted</span><span>fold</span></div>
        <p aria-live="polite">${cls ? `<b>${cls}</b>: ${say(t[cls] || ['fold'])}${(t[cls] || []).length > 1 ? ' (close)' : ''}.` : 'Pick a hand to read its action. Suited hands are above the diagonal, offsuit below.'}</p><button data-act="drill">Drill this<kbd>Enter</kbd></button></div>`); };
    const acts = { kind: v => { kind = v; key = Object.keys(Ch.sets[v])[0]; show(); }, chart: v => { key = v; show(); }, cell: v => { cls = v; show(); }, drill: () => go('drills/' + { open: 'open', vsOpen: 'vsopen', vs3bet: 'vs3bet' }[kind]) };
    return { open: (k, y, c) => { if (Object.hasOwn(Ch.sets, k || '') && Object.hasOwn(Ch.sets[k], y || '')) { kind = k; key = y; cls = E.CLASSES.includes(c) ? c : null; } show(); }, act: acts,
      key: k => { const K = Object.keys(Ch.sets[kind]), i = K.indexOf(key); if (k === 'ArrowRight') acts.chart(K[(i + 1) % K.length]); else if (k === 'ArrowLeft') acts.chart(K[(i + K.length - 1) % K.length]); else if (/^[1-3]$/.test(k)) acts.kind(Object.keys(T)[k - 1]); else if (k === 'Enter') acts.drill(); } };
  })();

  // ---------- progress ----------
  const Y = PA.sync, NEWKEY = 'https://github.com/settings/tokens/new?scopes=gist&description=Poker%20Academy%20sync';
  function syncHTML() {
    const s = Y.status, when = s.last ? new Date(s.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '', phone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
    const line = { busy: 'Syncing…', ok: `Up to date. Last synced at ${when}.`, offline: esc(s.note), error: esc(s.note), off: '' }[s.state];
    if (Y.on && Y.joined) return `<div class="panel" id="sync"><h2>Sync between devices</h2><p aria-live="polite">${line}</p><div class="row"><button data-act="syncNow" ${s.state === 'busy' ? 'disabled' : ''}>Sync now</button><button class="quiet" data-act="syncOff">Disconnect this device</button></div></div>`;
    return `<div class="panel" id="sync"><h2>Sync between devices</h2>${phone ? '<p class="hint"><b>On iPhone, first add this page to your Home Screen</b> (Share, then Add to Home Screen) and set up sync inside that app. The app and Safari keep separate progress.</p>' : ''}<p>Keep the same progress on your computer and phone. It is stored in a secret gist in your own GitHub account. Secret means unlisted: anyone who has its exact link could read it. It holds only poker progress.</p>
      <ol><li><a href="${NEWKEY}" target="_blank" rel="noopener">Create a key on GitHub</a>. Leave only <b>gist</b> ticked and press Generate token.</li><li>Copy the key, paste it here and press Connect.</li><li>Do the same on your other device. Each one can have its own key.</li></ol>
      <form data-form="sync" class="row"><label>GitHub key <input type="password" name="key" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><button class="main" ${s.state === 'busy' ? 'disabled' : ''}>${s.state === 'busy' ? 'Connecting…' : 'Connect'}</button></form><p aria-live="polite">${esc(s.note)}</p><p class="small soft">The key is stored only on this device. Treat it like a password and do not use this on a shared computer.</p></div>`;
  }
  views.progress = (() => {
    const show = () => { const st = S.state, r = A.report(st), g = st.results.filter(x => x.ok !== null), ok = g.filter(x => x.ok).length, s = st.settings, rec = r.recommend && L.byId(r.recommend.id);
      paint(`<h1>Progress</h1><div class="panel"><h2>${rec ? 'Recommended next' : 'All lessons passed'}</h2>${rec ? `<p>${esc(r.recommend.why)}</p>${L.unlocked(rec.id, st) ? `<button class="main" data-act="lesson" data-v="${rec.id}">Lesson: ${rec.title}<kbd>Enter</kbd></button>` : `<p>The lesson for that is <b>${rec.title}</b>, which is still locked. Keep going on the path to reach it.</p><button class="main" data-act="lesson" data-v="${L.next(st).id}">Next on the path: ${L.next(st).title}<kbd>Enter</kbd></button>`} <button data-act="drill" data-v="${rec.id}">Drill this topic</button>` : '<p>Keep drilling and playing. The leak report below updates as you go.</p>'}</div>
        <div class="panel"><h2>Leak report</h2>${r.topics.length ? `<p>${ok} of ${g.length} graded decisions right. Close spots are counted separately and never as mistakes. Topics need 5 graded decisions before they are judged.</p><div class="scroll"><table><tr><th>Topic</th><th>Right</th><th></th><th>Graded</th><th>Close spots</th></tr>${r.topics.map(t => `<tr><td>${t.name}</td><td>${t.enough ? Math.round(t.rate * 100) + '%' : 'too few'}</td><td><div class="bar"><i class="${t.rate < 0.8 ? 'low' : ''}" style="width:${t.enough ? t.rate * 100 : 0}%"></i></div></td><td>${t.graded}</td><td>${t.close}</td></tr>`).join('')}</table></div>${r.patterns.length ? `<h3>Habits at the table</h3><ul>${r.patterns.map(p => `<li>${p.text} (${p.n} times)</li>`).join('')}</ul>` : ''}` : '<p>Nothing yet. Answer some drills or play some hands.</p>'}</div>
        <div class="panel"><h2>Settings</h2><div class="row"><label>Theme <select data-set="theme">${['auto', 'light', 'dark'].map(t => `<option ${s.theme === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Bot speed <select data-set="speed">${[['1000', 'slow'], ['500', 'normal'], ['150', 'fast'], ['0', 'instant']].map(([v, t]) => `<option value="${v}" ${s.speed === +v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label><input type="checkbox" data-set="pause" ${s.pause ? 'checked' : ''}> Pause after each of my decisions</label></div></div>
        ${syncHTML()}<div class="panel"><h2>Backup</h2><p>${S.saving ? 'Progress is saved on this device.' : '<b>This browser is blocking saved data. Export before you close the page.</b>'} Export a file to keep it safe or move it to another computer.</p><div class="row"><button data-act="export">Export progress</button><label class="btn">Import progress <input type="file" accept="application/json,.json" data-import hidden></label><button class="quiet" data-act="reset">Erase everything</button></div></div>`); };
    return { open: show, submitKey: async v => { if (await Y.connect(v)) { theme(); show(); toast('This device is syncing'); } }, act: { syncNow: () => Y.run(), syncOff: () => { if (confirm('Stop syncing on this device? Progress stays here and in the gist.')) Y.disconnect(); }, lesson: v => go('learn/' + v), drill: v => go('drills/' + Object.keys(Z.G).find(g => Z.G[g].topic === v) || 'mix'), export: async () => { const file = new File([S.exportText()], 'poker-academy-progress.json', { type: 'application/json' }); if (navigator.standalone && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* cancelled */ } return; } const u = URL.createObjectURL(new Blob([S.exportText()], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `poker-academy-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); toast('Progress exported'); },
      reset: () => { if (confirm(`Erase all progress ${Y.on ? 'on every synced device' : 'in this browser'}? This cannot be undone unless you exported a file.`)) { S.reset(Y.on); theme(); show(); toast('Progress erased'); } } },
      key: k => { if (k === 'Enter') { const b = view.querySelector('[data-act=lesson]'); if (b) b.click(); } },
      set: (k, e) => { S.state.settings[k] = k === 'pause' ? e.checked : k === 'speed' ? +e.value : e.value; S.save(); theme(); toast('Saved'); },
      load: async f => { try { if (f.size > 2e7) throw new Error('That file is too large.'); const t = await f.text(); if (S.state.results.length && !confirm(`Replace the progress ${Y.on ? 'on every synced device' : 'in this browser'} with this file?`)) return show(); S.importText(t, Y.on); theme(); show(); toast('Progress imported'); } catch (e) { toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message); show(); } } };
  })();

  // ---------- theme, help, events ----------
  const mq = matchMedia('(prefers-color-scheme: dark)');
  function theme() { const t = S.state.settings.theme, d = t === 'dark' || (t === 'auto' && mq.matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; $('#themeBtn').textContent = d ? 'Light mode' : 'Dark mode'; }
  const flip = () => { S.state.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; S.save(); theme(); if (page === 'progress') ctl.open(); };
  const HELP = [['Anywhere', 'Shift + L, D, T, R, C, P', 'Learn, Drills, Table, Replays, Charts, Progress'], ['', 'Shift + M', 'Light or dark mode'], ['', '?', 'This list'], ['Questions', '1 to 9', 'Pick an answer'], ['', 'H', 'Hint'], ['', 'Enter', 'Check, or next question'], ['Lessons', 'N, M', 'Another practice question, mastery check'], ['Table', 'F, C, R', 'Fold, check or call, bet or raise'], ['', '1 to 4, A', 'Size presets, all in (then R to confirm)'], ['', '+ and −', 'Change the size by 0.5bb'], ['', 'H', 'Hint before you act'], ['', 'Enter, N, P', 'Continue, next hand or skip, replay the hand'], ['Replays', '← →, Home, End', 'Step through the hand'], ['', 'N, V', 'Your next decision, show all cards'], ['Charts', '← →, 1 to 3', 'Change seat, change situation']];
  function help() { const d = $('#help'); if (d.open) return d.close(); d.innerHTML = `<h2>Keyboard shortcuts</h2><table>${HELP.map(r => `<tr><td class="soft">${r[0]}</td><td><b>${r[1]}</b></td><td>${r[2]}</td></tr>`).join('')}</table><button class="main" data-act="help">Close</button>`; d.showModal(); }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act; if (b.tagName === 'A') e.preventDefault();
    if (a === 'theme') return flip(); if (a === 'help') return help(); if (a === 'sign') { const i = view.querySelector('input[name=n]'); i.value = /^[-−]/.test(i.value) ? i.value.slice(1) : '-' + i.value; return i.focus(); } if (a === 'reload') return route(); if (ctl.act[a]) this_(a, b.dataset.v);
  });
  document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.form === 'sync') return ctl.submitKey(new FormData(e.target).get('key')); if (e.target.dataset.form === 'answer' && ctl.submit) ctl.submit(new FormData(e.target).get('n')); });
  document.addEventListener('input', e => { if (e.target.matches('[data-slide]') && ctl.slide) ctl.slide(e.target.value); });
  document.addEventListener('change', e => { const t = e.target; if (t.dataset.set && ctl.set) ctl.set(t.dataset.set, t); if (t.matches('[data-import]') && t.files[0]) ctl.load(t.files[0]); });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const t = e.target, box = t.matches('input[name=n]') && (/^[A-Z?]$/.test(e.key) || (!t.value && /^[hm]$/.test(e.key))), typing = !box && t.matches('input[type=text], input[type=password], select');
    if (box) e.preventDefault(); // capitals, h, m and ? are never part of an answer
    if (e.key === '?' && !typing) { e.preventDefault(); return help(); } if ($('#help').open) return;
    if (!typing && e.shiftKey && KEYS[e.key.toUpperCase()] && /^[a-z]$/i.test(e.key)) { e.preventDefault(); return go(KEYS[e.key.toUpperCase()]); }
    if (!typing && e.shiftKey && e.key.toUpperCase() === 'M') return flip();
    if (typing || ((e.key === 'Enter' || e.key === ' ') && t.closest('button, a, summary, label')) || (t.matches('input[type=range]') && /^(Arrow|Home|End|Page)/.test(e.key))) return;
    if (/^(Arrow|Home|End)/.test(e.key) && page === 'replay' || e.key === ' ' || e.key === 'Enter') e.preventDefault(); // Enter must not also click the button we focus next
    if (ctl.key) ctl.key(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  mq.addEventListener('change', theme);
  // Another tab saved: keep both in step.
  addEventListener('storage', e => { if (e.key === S.KEY) { S.load(); theme(); if (page === 'progress') ctl.open(); } });
  addEventListener('hashchange', route);
  S.load(); theme(); route();
  let told = '';
  Y.start(changed => { // called on every sync step; `changed` = progress arrived from another device
    const { state, note } = Y.status; if (state === 'error' && note !== told) toast('Sync: ' + note); told = state === 'error' ? note : state === 'ok' ? '' : told;
    if (page === 'progress') { const box = $('#sync'); if (changed) ctl.open(); else if (box) { const typed = box.querySelector('input'); box.outerHTML = syncHTML(); const i = $('#sync input'); if (i && typed) i.value = typed.value; } }
    else if (changed && page === 'learn' && !args.length) ctl.open();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' || Y.dirty) Y.run(); });
  addEventListener('online', () => Y.run());
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline mode is unavailable: ' + e.message));
  PA.app = { usingWorker, readNumber, peek: () => ctl.peek && ctl.peek() }; // peek is for tests/browser.js
})();
