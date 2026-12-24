// The user interface. Everything here is display and input; rules, odds and grading live in the other files.
(function () {
  const E = PA.engine, Z = PA.quiz, L = PA.lessons, S = PA.store, B = PA.bots, A = PA.coach, Ch = PA.charts, T = PA.train, HS = PA.hands, { Hand, replay, pack } = PA.game;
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
  const BASIS = { math: 'Math or rules', range: 'Math, based on the hands they probably have', model: 'Estimate from a simple model', opinion: 'Strategy opinion' };
  const tag = b => `<span class="tag ${b === 'math' ? 'fact' : 'advice'}">${BASIS[b] || BASIS.opinion}</span>`, ps = items => items.filter(Boolean).map(t => `<p>${esc(t)}</p>`).join('');
  // One line to remember, and a nudge when the same mistake keeps coming back.
  function lesson1(leak) {
    if (!leak) return ''; const l = T.LEAKS[leak], h = T.habits(S.state.results).find(x => x.id === leak);
    return `<p class="take"><b>Remember:</b> ${esc(l.fix)}</p>${h && h.n >= T.AGAIN ? `<p class="again"><b>This keeps happening.</b> ${esc(l.name)}: ${h.n} times in your last ${h.of} graded decisions. <a href="#drills/${l.drill}">Practise it now</a></p>` : ''}`;
  }
  const numbers = an => `<details class="nums"><summary>Show the numbers</summary>${sayAll(an)}${evTable(an)}${rangesHTML(an)}</details>`;
  const coachHTML = (an, v, leak) => `${verdict(v.ok, v.title)}<p class="small"><b>You chose:</b> ${esc(v.chosen)}. ${tag(an.basis)}</p>${ps(T.why(an, v))}${lesson1(leak)}${numbers(an)}`;
  function rec(topic, src, ok, extra = {}) { // every graded decision goes through here
    const a = T.level(S.state.results).n; S.record(topic, src, ok, extra); const b = T.level(S.state.results); if (b.n > a) toast(`Level ${b.n}! You are now: ${b.name}`);
  }
  const sayAll = x => say('fact', 'Math', x.facts) + say('advice', 'Strategy opinion (simplified)', x.advice) + say('assume', 'Assumptions', x.assume);
  const verdict = (ok, title) => `<div class="verdict ${ok === true ? 'good' : ok === false ? 'bad' : 'close'}">${ok === true ? '✓' : ok === false ? '✗' : '≈'} ${esc(title)}</div>`;
  function evTable(an) {
    if (an.kind !== 'model') return '';
    return `<div class="scroll"><table><tr><th>Option</th><th>EV</th><th>If assumptions change</th><th></th></tr>${an.options.map(o => `<tr><td>${esc(o.label)}</td><td>${bb(o.ev)}</td><td>${o.type === 'fold' ? '0bb' : `${bb(o.lo)} to ${bb(o.hi)}`}</td><td>${o.ok ? 'accepted' : ''}</td></tr>`).join('')}</table></div><p class="small soft">EV ${an.exact ? 'computed exactly from the assumptions' : `simulated, about ± ${bb(an.evErr)}`}.</p>`;
  }
  const rangeGrid = cls => `<div class="grid13 mini" role="img" aria-label="Assumed range grid">${E.CLASSES.map(c => `<div><i style="opacity:${(cls[c] || 0).toFixed(2)}"></i><span${(cls[c] || 0) > 0.5 ? ' style="color:var(--accent-ink)"' : ''}>${c}</span></div>`).join('')}</div>`;
  const rangesHTML = (an, open) => an.ranges.map(r => `<details${open ? ' open' : ''}><summary>${r.pos}, ${esc(r.styleName.toLowerCase())}: assumed range</summary><p class="small">${esc(r.about)} About ${Z.n1(r.combos)} weighted combos fit their actions, ${Z.pct(r.share)} of all hands.${r.parts.length ? ' ' + r.parts.map(p => `${esc(p[0])} ${Math.round(p[1] * 100)}%`).join(', ') + '.' : ''}</p>${rangeGrid(r.classes)}</details>`).join('');

  const XY = [[50, 87], [13, 72], [13, 25], [50, 11], [87, 25], [87, 72]], BXY = [[50, 67], [29, 62], [29, 35], [50, 27], [71, 35], [71, 62]];
  const SPOTS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
  const verb = (a, g, i) => a.type === 'raise' ? `${g.level === 0 ? 'bets' : 'raises to'} ${bb(a.to)}${a.to === g.legal(i).maxTo ? ' (all in)' : ''}` : a.type === 'call' ? `calls ${bb(g.legal(i).call)}` : a.type + 's';
  function walk(h, upto = Infinity) { // replay once, collecting the log and each seat's latest action
    const g = new Hand(h), log = [], last = []; let street = -1;
    for (const a of h.actions.slice(0, upto)) { if (g.street !== street) { street = g.street; log.push({ street, board: g.board.slice(), acts: [] }); last.length = 0; } const i = g.toAct, t = verb(a, g, i); log[log.length - 1].acts.push({ i, t }); last[i] = t; g.act(a); }
    if (g.street !== street) last.length = 0;
    return { g, log, last };
  }
  const logHTML = (h, w) => `<div class="log">${w.log.map(s => `<p><b>${['Preflop', 'Flop', 'Turn', 'River'][s.street]}</b>${s.street ? ' ' + cardsHTML(s.street === 1 ? s.board : s.board.slice(-1)) : ''} ${s.acts.map(a => `${a.i === h.hero ? 'You' : w.g.pos(a.i)} ${esc(a.i === h.hero ? a.t.replace(/^(\w+?)s\b/, '$1') : a.t)}`).join(', ')}.</p>`).join('') || '<p class="soft">Blinds are posted.</p>'}</div>`;
  function tableHTML(h, w, o = {}) {
    const g = w.g, n = g.n, res = o.quiet || h.real ? null : g.result, show = i => i === h.hero || o.reveal || (o.known || []).includes(i) || (o.quiet && g.result && g.result.showdown && !g.folded[i]) || (res && res.showdown && !g.folded[i]);
    const strip = `<div class="order"><b>Action order</b>${g.order().map(i => `<span class="${g.folded[i] ? 'out' : i === g.toAct ? 'on' : ''}">${g.pos(i)}${i === h.hero ? ' (you)' : ''}</span>`).join('')}</div>`;
    let seats = '';
    for (let i = 0; i < n; i++) {
      const p = SPOTS[n][(i - h.hero + n) % n], [x, y] = XY[p], [bx, by] = BXY[p], st = B.STYLES[h.styles[i]];
      seats += `<${o.tap ? `button data-act="hseat" data-v="${g.pos(i)}"` : 'div'} class="seat${i === g.toAct ? ' on' : ''}${g.folded[i] ? ' out' : ''}${i === h.hero ? ' me' : ''}" style="left:${x}%;top:${y}%"><div><b>${g.pos(i)}</b>${i === g.button ? '<span class="dealer" title="Dealer button">D</span>' : ''} <span class="about soft">${i === h.hero ? 'You' : esc(st.name)}</span></div><div>${show(i) ? cardsHTML(g.hole[i]) : g.folded[i] ? '' : back + back}</div><div class="stack">${bb(g.stacks[i])}</div><div class="soft">${esc(res && res.won[i] > (res.refund && res.refund.seat === i ? res.refund.amount : 0) ? 'wins ' + bb(res.won[i] - (res.refund && res.refund.seat === i ? res.refund.amount : 0)) : w.last[i] || (g.folded[i] ? 'folded' : ' '))}</div></${o.tap ? 'button' : 'div'}>`;
      if (g.bet[i] && !g.done) seats += `<div class="bet" style="left:${bx}%;top:${by}%">${bb(g.bet[i])}</div>`;
    }
    const seen = h.real && g.done && w.log.length ? w.log[w.log.length - 1].board : g.board, board = seen.map(card).join('') + '<span class="card empty"></span>'.repeat(5 - seen.length); // never show cards that were not entered
    return `${strip}<div class="felt">${seats}<div class="mid">${board}<div>Pot ${bb(g.result ? g.result.pots.reduce((s, p) => s + p.amount, 0) : g.pot)}</div></div></div>`;
  }
  function resultHTML(h, g) {
    const r = g.result, who = i => i === h.hero ? 'You' : g.pos(i), net = r.net[h.hero];
    return `<p><b>${net > 0 ? `You win ${bb(net)}` : net < 0 ? `You lose ${bb(-net)}` : 'You break even'} on this hand.</b></p>${r.pots.map((p, k) => `<p class="small">${r.pots.length > 1 ? (k ? `Side pot ${k}` : 'Main pot') : 'Pot'} ${bb(p.amount)}: ${p.winners.map(who).join(' and ')}${r.showdown && p.eligible.length > 1 ? ` with ${E.describe(r.score[p.winners[0]])}` : ''}${p.winners.length > 1 ? ' (split)' : ''}.</p>`).join('')}${r.showdown ? '' : '<p class="small soft">Everyone else folded.</p>'}${r.refund && r.showdown ? `<p class="small soft">${bb(r.refund.amount)} was not called and went back to ${who(r.refund.seat) === 'You' ? 'you' : who(r.refund.seat)}.</p>` : ''}`;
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
      ${done ? `<div aria-live="polite">${q.analysis ? `${coachHTML(q.analysis, x.v, x.leak)}${done.ok === true ? '' : `<p class="small soft">Accepted here: ${esc(done.answer)}.</p>`}` : `${verdict(done.ok, done.verdict + (done.ok === true && q.type === 'choice' ? '' : `. Answer: ${done.answer}`))}<p class="small">${tag(q.basis)}</p>${ps(T.whyQ(q, x.val, done))}${lesson1(x.leak)}${sayAll(q)}`}${q.chart ? `<p><a href="#charts/${q.chart.kind}/${q.chart.key}/${q.chart.cls}">See this chart</a></p>` : ''}</div>` : ''}${foot}`;
    return sp ? `<div class="play drill"><div>${tableHTML(q.spot, sp)}${body}</div><div><h3>So far</h3>${logHTML(q.spot, sp)}${done ? '' : rangesHTML(q.analysis, true)}</div></div>` : body;
  }
  // 0,125 and 33,333 with a decimal comma: "1,000" is also read as 1, and the reading that fits the question counts.
  const comma = s => { const m = /^\s*([+\-−]?\d{1,3}),(\d{3})\s*(bb|%)?\s*$/i.exec(s); return m ? parseFloat(m[1].replace('−', '-') + '.' + m[2]) : NaN; };
  const showHint = x => { const i = view.querySelector('input[name=n]'); x.hint = true; if (i) x.draft = i.value; };
  const readNumber = s => { const t = String(s).trim().replace(/[−–]/g, '-').replace(/(bb|%|outs?|combos?)$/i, '').trim().replace(/^([+-]?\d{1,3}(,\d{3})+)(?=\.|$)/, x => x.replace(/,/g, '')).replace(',', '.'); return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : NaN; };
  // Returns true if the answer was accepted for grading.
  function answer(x, v, src, review) {
    if (!x || x.res) return false; let val = v;
    if (x.q.type === 'number') { val = readNumber(v); if (!isFinite(val)) { toast('Type a number, for example 33 or 2.5'); return false; } const alt = comma(v); if (isFinite(alt) && (x.q.unit === '%' || Math.abs(alt - x.q.answer) < Math.abs(val - x.q.answer))) val = alt; }
    const q = x.q, an = q.analysis; x.ans = v; x.val = val; x.res = Z.grade(q, val); x.v = an ? A.grade(an, an.options.find(o => o.id === v)) : null; x.leak = an ? T.leakOf(an, x.v) : T.leakQ(q, val, x.res.ok);
    if (x.again) return true; // a second try is practice only
    rec(q.topic, src, x.res.ok, { ...(x.leak ? { leak: x.leak } : {}), ...(an ? an.easy : q.chart && x.res.ok && v === 'fold' && !Z.edge(q.chart.kind, q.chart.key, q.chart.cls)) ? { e: 1 } : {} });
    if (x.res.ok === false) S.miss(x.q.spec); else if (review) S.reviewed(x.q.spec, true); return true;
  }

  // ---------- router ----------
  const PAGES = { today: 'Today', learn: 'Learn', drills: 'Drills', table: 'Table', replay: 'Hands', charts: 'Charts', progress: 'Progress', daily: 'Daily session', real: 'Enter a hand' }, UNDER = { daily: 'today', real: 'replay' }, KEYS = { S: 'today', L: 'learn', D: 'drills', T: 'table', R: 'replay', C: 'charts', P: 'progress' };
  let page = 'today', args = [], ctl = null, token = 0;
  const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
  function route() {
    let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* malformed address: go to the first page */ } const [p, ...a] = h.split('/'); page = Object.hasOwn(PAGES, p) ? p : 'today'; args = a; token++;
    $('#nav').innerHTML = Object.entries(PAGES).filter(([k]) => !UNDER[k]).map(([k, t]) => `<a href="#${k}" class="to-${k}"${k === (UNDER[page] || page) ? ' aria-current="page"' : ''}>${t}</a>`).join('');
    document.title = PAGES[page] + ' · Poker Academy'; ctl = views[page]; Promise.resolve(ctl.open(...a)).catch(fail); window.scrollTo(0, 0);
  }
  const fail = e => { console.error(e); view.innerHTML = `<div class="panel"><h1>Something went wrong</h1><p>${esc(e.message)}</p><button data-act="reload" class="main">Try again</button></div>`; };
  function paint(html) { view.innerHTML = html; const vd = view.querySelector('.verdict'); if (vd) vd.scrollIntoView({ block: 'nearest' }); const f = view.querySelector('[data-auto]'); if (f) f.focus({ preventScroll: true }); }
  const loading = t => view.innerHTML = `<div class="panel soft">${t || 'Working it out…'}</div>`;
  const views = {};

  // ---------- lesson hands: a scripted hand you play at the table ----------
  function handPlayer(src, onDone) {
    let defs = [], di = 0, d = null, b = null, k = 0, n = 0, at = 0, target = 0, x = null, done = false, right = 0, asked = 0, timer = 0;
    const isAct = s => !s.auto && !s.seat && s.num === undefined && !s.pick, more = () => d.steps.slice(k).some(s => !s.auto), here = () => $('#hand');
    const draw = () => { const e = here(); if (!e) return clearTimeout(timer); e.innerHTML = html(); const f = e.querySelector('[data-auto]'), v = e.querySelector('.verdict'); if (f) f.focus({ preventScroll: true }); if (v) v.scrollIntoView({ block: 'nearest' }); };
    function load(i) { di = i; d = defs[i]; b = HS.build(d); k = n = at = right = asked = 0; done = false; settle(); }
    function settle() { while (more() && d.steps[k].auto) { n++; k++; } if (!more()) { done = true; x = null; draw(); if (onDone && di === defs.length - 1) onDone(); return; } const s = d.steps[k]; x = { s }; target = s.end ? b.h.actions.length : s.at !== undefined ? s.at : b.turns[n] !== undefined ? b.turns[n] : b.h.actions.length; play(); }
    function play() { clearTimeout(timer); const v = S.state.settings.speed; if (!v) at = target; else if (at < target) at++; draw(); if (at < target) timer = setTimeout(play, Math.min(v, 450)); }
    const ready = () => x && !x.res && !x.busy && at >= target;
    function options() { // legal actions with a few sensible sizes
      const w = walk(b.h, at), g = w.g, l = g.legal(), S1 = b.h.actions[at], c = t => Math.max(l.minTo, Math.min(l.maxTo, Math.round(t))), out = [];
      if (l.canFold) out.push([{ type: 'fold' }, 'Fold']); out.push(l.canCheck ? [{ type: 'check' }, 'Check'] : [{ type: 'call' }, `Call ${bb(l.call)}`]);
      if (l.canRaise) { let t = g.street ? (g.level ? [g.level * 3] : [g.pot / 3, g.pot * 2 / 3, g.pot]) : g.raises ? [g.level * 3] : [5]; t = t.map(c); if (S1 && S1.type === 'raise' && !t.some(q => Math.abs(q - S1.to) <= Math.max(1, S1.to * 0.15))) t.push(S1.to); else if (S1 && S1.type === 'raise') t = t.map(q => Math.abs(q - S1.to) <= Math.max(1, S1.to * 0.15) ? S1.to : q);
        for (const q of [...new Set([...t, l.maxTo])].sort((p, z) => p - z)) out.push([{ type: 'raise', to: q }, q === l.maxTo ? `All in ${bb(q)}` : `${g.level ? 'Raise to' : 'Bet'} ${bb(q)}`]); }
      return out;
    }
    const picks = s => E.shuffle(s.pick.map((_, i) => i), E.rng(k + 11));
    async function settleAnswer(ok, more = {}) { const s = x.s; x.res = { ok, ...more }; if (ok !== null) asked++; if (ok) right++; rec(d.lesson, src, ok, more.leak ? { leak: more.leak } : {}); draw(); }
    async function act(i) {
      if (!ready() || !isAct(x.s)) return; const o = options()[i]; if (!o) return; const me = x, s = x.s, a = o[0]; me.busy = true; here().querySelectorAll('button').forEach(q => q.disabled = true);
      const an = await run('coach.analyze', { ...pack(b.h), actions: b.h.actions.slice(0, at) }, a.to); if (x !== me) return; me.busy = false; const v = A.grade(an, a);
      const ok = s.want ? s.want.includes(a.type) : v.ok; settleAnswer(ok, { an, v, a, label: o[1], leak: s.want ? (ok ? null : (s.leak || {})[a.type] || null) : T.leakOf(an, v) });
    }
    const seat = p => { if (ready() && x.s.seat) settleAnswer(p === x.s.seat, { label: p }); }, pick = i => { if (ready() && x.s.pick) settleAnswer(+i === 0, { label: x.s.pick[i] }); };
    const num = v => { if (!ready() || x.s.num === undefined) return; let val = readNumber(v); if (!isFinite(val)) return toast('Type a number, for example 33 or 2.5'); const s = x.s, tr = (s.traps || []).find(t => Math.abs(t[0] - val) < 0.6 && Math.abs(val - s.num) > s.tol); settleAnswer(Math.abs(val - s.num) <= s.tol + 1e-9, { label: v, trap: tr && tr[1] }); };
    const next = () => { if (done) return di < defs.length - 1 ? load(di + 1) : undefined; if (!x || !x.res) return; if (isAct(x.s)) n++; k++; settle(); };
    function html() {
      const w = walk(b.h, at), s = x && x.s, R = x && x.res, wait = x && at < target; let q = '';
      if (done) q = `<p class="fin">Hand finished. ${asked ? `${right} of ${asked} right.` : ''}</p>${di < defs.length - 1 ? `<button class="main" data-act="hnext" data-auto>Next hand: ${esc(defs[di + 1].title)}<kbd>Enter</kbd></button>` : `<button data-act="hagain">Play ${defs.length > 1 ? 'these hands' : 'it'} again</button>`}`;
      else if (wait) q = '<p class="soft">The others are acting…</p>';
      else {
        const body = isAct(s) ? `<div class="choices">${options().map(([a, t], i) => `<button data-act="hact" data-v="${i}" ${R ? 'disabled' : ''} class="${R && R.a.type === a.type && R.a.to === a.to ? (R.ok === true ? 'yes' : R.ok === false ? 'no' : 'meh') : ''}">${t}<kbd>${i + 1}</kbd></button>`).join('')}</div>`
          : s.seat ? (R ? '' : '<p class="soft">Tap a seat on the table.</p>') : s.pick ? `<div class="choices stack">${picks(s).map((i, j) => `<button data-act="hpick" data-v="${i}" ${R ? 'disabled' : ''} class="${R ? (i === 0 ? 'yes' : s.pick[i] === R.label ? 'no' : '') : ''}">${esc(s.pick[i])}<kbd>${j + 1}</kbd></button>`).join('')}</div>`
          : `<form data-form="hand" class="row"><label>Your answer <input type="text" inputmode="decimal" name="n" size="8" autocomplete="off" ${R ? 'disabled' : ''} value="${esc(R ? R.label : '')}"></label> <span class="soft">${s.unit}</span>${R ? '' : '<button class="main">Check</button>'}</form>`;
        q = `<h2>${esc(s.ask)}</h2>${body}`;
        if (R) { const S1 = b.h.actions[at], went = isAct(s) && S1 && (S1.type !== R.a.type || S1.to !== R.a.to), nm = S1 && (S1.type === 'raise' ? `${w.g.level ? 'raise to' : 'bet'} ${bb(S1.to)}` : S1.type);
          const title = isAct(s) && !s.want ? R.v.title : R.ok ? 'Right' : `Not quite${s.seat ? `: it is ${s.seat}` : s.num !== undefined ? `: ${Z.n1(s.num)} ${s.unit}` : isAct(s) ? `. Better: ${s.want.map(t => t === 'raise' && !w.g.level ? 'bet' : t).join(' or ')}` : ''}`;
          q += `${verdict(R.ok, title)}<p class="small">${tag(s.fact ? 'math' : 'opinion')}</p>${ps([R.trap || '', isAct(s) && R.ok === false ? (s.want ? (s.why || {})[R.a.type] : T.why(R.an, R.v).join(' ')) : '', s.note])}${lesson1(R.leak)}${went && more() ? `<p class="soft small">The hand goes on with: ${nm}.</p>` : ''}${isAct(s) && !d.show && !s.want ? numbers(R.an) : ''}<button class="main" data-act="hnext" data-auto>Continue<kbd>Enter</kbd></button>`; }
      }
      return `<h2 class="soft handname">Play it${defs.length > 1 ? ` (${di + 1} of ${defs.length})` : ''}: ${esc(d.title)}</h2><div class="play drill"><div>${tableHTML(b.h, w, { known: d.show ? b.foes : [], tap: !!(s && s.seat && !R && !wait), quiet: !!(x && !R) })}</div><div class="panel" aria-live="polite">${q}<details class="sofar"><summary>The hand so far</summary>${logHTML(b.h, w)}<p class="small soft">Turns without a question are played for you, to reach the point of the hand. They are not always the best play.</p></details></div></div>`;
    }
    return { start: list => { defs = list; load(0); }, stop: () => clearTimeout(timer), html: () => '<div id="hand"></div>', draw, busy: () => !!d && !done, peek: () => x && !x.res && at >= target ? { ...x.s, act: isAct(x.s), opts: isAct(x.s) ? options().map(o => o[0]) : null, script: b.h.actions[at], picks: x.s.pick ? picks(x.s) : null } : null,
      acts: { hact: i => act(+i), hseat: seat, hpick: pick, hnext: next, hagain: () => load(0) }, num,
      key: q => { if (!d) return false; if (/^[1-9]$/.test(q) && ready()) { if (isAct(x.s)) { act(q - 1).catch(fail); return true; } if (x.s.pick) { pick(picks(x.s)[q - 1]); return true; } } if (q === 'Enter' && (done ? di < defs.length - 1 : x && x.res)) { next(); return true; } return !done; } };
  }

  // ---------- today ----------
  const bar = (v, low) => `<div class="bar"><i class="${low ? 'low' : ''}" style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
  const levelHTML = () => { const l = T.level(S.state.results); return `<div><b>Level ${l.n}</b> <span class="soft">${l.name}</span>${bar(l.to ? 100 * (l.xp - l.from) / (l.to - l.from) : 100)}<span class="small soft">${l.to ? `${l.xp - l.from} of ${l.to - l.from} XP to level ${l.n + 1}` : `${l.xp} XP, top level`}</span></div>`; };
  const streakText = s => s.now ? `${s.now} day${s.now > 1 ? 's' : ''} in a row${s.best > s.now ? `, best ${s.best}` : ''}` : s.best ? `Best so far: ${s.best} day${s.best > 1 ? 's' : ''}` : 'Finish a daily session to start a streak';
  const nextHTML = nx => `<h2>${esc(nx.title)}</h2><p>${esc(nx.why)}</p><p><a class="btn main" href="#${nx.go}">${esc(nx.button)}</a>${nx.lesson ? ` <a href="#learn/${nx.lesson}">Reread the lesson</a>` : ''}</p>`;
  views.today = { open() {
    const st = S.state, s = T.streak(st.days), d = st.daily && st.daily.day === T.dayKey() ? st.daily : null, h = T.habits(st.results).filter(x => x.n >= T.AGAIN).slice(1, 4), R = T.ratings(st.results).filter(x => x.settled).sort((a, b) => a.rating - b.rating), all = T.overall(st.results);
    paint(`<div class="read"><h1>Today</h1><div class="panel duo">${levelHTML()}<div><b>Streak</b><br>${streakText(s)}${s.now && !s.doneToday ? '<br><span class="small soft">Practise today to keep it.</span>' : ''}</div></div>
      <div class="panel hero"><h2>${s.doneToday ? 'Session done for today' : 'Your 10-minute session'}</h2><p>${s.doneToday ? 'Come back tomorrow for the next one. More practice is always open below.' : `${T.SIZE} short decisions: spots you missed, your weak point, a hand at the table and a mix.`}</p>${s.doneToday ? '<a class="btn" href="#drills/mix">Extra practice</a>' : `<a class="btn main" href="#daily" data-start>${d && d.i ? `Continue (${d.i} of ${d.items.length} done)` : 'Start'}</a>`}</div>
      <div class="panel"><p class="small soft">What to work on next</p>${nextHTML(T.next(st))}${h.length ? `<h3>Other mistakes that repeat</h3><ul>${h.map(x => `<li>${esc(x.name)} (${x.n} times). <a href="#drills/${x.drill}">Practise</a></li>`).join('')}</ul>` : ''}</div>
      <div class="panel"><h2>Skill ratings${all === null ? '' : `: ${all} of 100 overall`}</h2>${R.length ? `<div class="skills">${R.slice(0, 5).map(x => `<div><span>${x.name}</span>${bar(x.rating, x.rating < 60)}<b>${x.rating}</b></div>`).join('')}</div><p class="small"><a href="#progress">All skills</a></p>` : '<p>A skill gets a rating after about 8 graded decisions.</p>'}<p class="small soft">XP and ratings count good decisions only. Winning or losing chips changes nothing.</p></div>
      <p>Played a hand with real people? <a href="#real">Enter it and get it reviewed</a>.</p></div>`);
  }, act: {}, key: k => { if (k === 'Enter') { const b = view.querySelector('[data-start]') || view.querySelector('a.btn'); if (b) b.click(); } } };

  // ---------- daily session ----------
  views.daily = (() => {
    let x = null, t0 = 0, handDone = false, xp0 = 0; const D = () => S.state.daily, hp = handPlayer('daily', () => { handDone = true; const b = $('#dnext'); if (b) { b.hidden = false; b.querySelector('button').focus({ preventScroll: true }); } });
    const head = () => { const d = D(), left = Math.max(1, Math.round((1 - Math.max(d.i / d.items.length, d.ms / 6e4 / T.MINUTES)) * T.MINUTES)); return `<div class="dhead"><b>Daily session</b> <span class="soft">${d.i + 1} of ${d.items.length}, about ${left} min left</span>${bar(100 * d.i / d.items.length)}<p class="small soft">${esc(d.items[d.i].why)}</p></div>`; };
    const nextBtn = '<button class="main" data-act="next" data-auto>Next<kbd>Enter</kbd></button>';
    const show = () => paint(`${head()}<div class="panel">${questionHTML(x, x.res ? nextBtn : '')}</div>`);
    function end() {
      const d = D(), first = !S.state.days[d.day]; d.done = true; S.state.days[d.day] = 1; S.save(); const s = T.streak(S.state.days), xp = T.level(S.state.results).xp - xp0, h = T.next(S.state);
      paint(`<div class="read"><div class="panel hero"><h1>${first ? 'Session complete' : 'Done for today'}</h1><p>${d.graded ? `${d.right} of ${d.graded} good decisions.` : ''}${xp > 0 ? ` +${xp} XP.` : ''}</p><p><b>Streak: ${streakText(s)}.</b></p>${levelHTML()}</div><div class="panel"><p class="small soft">What to work on next</p>${nextHTML(h)}</div><p><a href="#today">Back to Today</a></p></div>`);
    }
    async function item() {
      const d = D(), t = token; x = null; handDone = false; hp.stop(); if (d.done || d.i >= d.items.length || (d.ms >= T.MINUTES * 6e4 && d.i >= T.ENOUGH)) return end(); const it = d.items[d.i]; t0 = Date.now();
      if (it.hand) { paint(`${head()}${hp.html()}<p id="dnext" hidden>${nextBtn}</p>`); return hp.start([HS.byId(it.hand)]); }
      loading('Finding a spot…'); const spec = it.spec || await run('quiz.make', it.g); if (t !== token) return; let q; try { q = await build(spec); } catch (e) { if (!it.spec) throw e; S.drop(it.spec); d.i++; S.save(); return item(); } if (t !== token) return; x = { q, review: !!it.spec }; show();
    }
    const next = () => { const d = D(); if (d.done || !(handDone || (x && x.res))) return; d.ms += Math.min(9e4, Date.now() - t0); d.i++; S.save(); return item(); };
    const ans = v => { if (x && answer(x, v, 'daily', x.review)) { const d = D(); if (x.res.ok !== null) { d.graded++; if (x.res.ok) d.right++; } S.save(); } if (x) show(); };
    return { open: () => { const st = S.state, day = T.dayKey(); if (!st.daily || st.daily.day !== day) { st.daily = { day, items: T.plan(st), i: 0, right: 0, graded: 0, ms: 0, from: 0, done: false }; S.save(); } xp0 = T.level(st.results.filter(r => r.src !== 'daily' || T.dayKey(r.t) !== day)).xp; return item(); },
      act: { choose: ans, next, hint: () => { if (x && !x.res) { showHint(x); show(); } }, ...hp.acts }, submit: ans, submitHand: hp.num, peek: () => x ? x.q : null, hand: () => D() && D().items[D().i] && D().items[D().i].hand ? hp.peek() : null,
      key: k => { const d = D(); if (d.items[d.i] && d.items[d.i].hand && !d.done) { if (handDone) { if (k === 'Enter') next(); return; } return void hp.key(k); } if (!x) return; if (/^[1-9]$/.test(k) && !x.res && x.q.type === 'choice' && x.q.choices[k - 1]) ans(x.q.choices[k - 1].id); else if (k === 'h') this_('hint'); else if (k === 'Enter' && x.res) this_('next'); } };
  })();

  // ---------- learn ----------
  views.learn = (() => {
    let les = null, mode = 'list', x = null, chk = null; const seenQ = {}, hp = handPlayer('lesson');
    const list = () => {
      const st = S.state, nx = L.next(st), n = L.list.filter(l => (st.lessons[l.id] || {}).passed).length;
      paint(`<div class="read"><h1>Your path</h1><p class="soft">${n} of ${L.list.length} lessons passed. Play the hand, then pass the check with 4 of 5 to open the next lesson. If you know a topic already, press <b>Test out</b>.</p>
        <div class="panel"><ol class="path">${L.list.map((l, i) => { const p = (st.lessons[l.id] || {}).passed, u = L.unlocked(l.id, st); return `<li class="${p ? 'done' : l === nx ? 'now' : ''}"><button data-act="lesson" data-v="${l.id}${u ? '' : '/test'}"><span class="mark">${p ? '✓' : i + 1}</span><span><b>${l.title}</b><br><span class="small soft">${p ? `Passed, best ${Math.round(st.lessons[l.id].best * 100)}%` : u ? (l === nx ? 'Next up' : 'Open') : 'Test out: 4 of 5 opens it'}</span></span></button></li>`; }).join('')}</ol></div><p><a href="#charts">Preflop charts</a></p></div>`);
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
      const full = view.querySelector('details.full'), was = full && full.open;
      paint(`<article><p><a href="#learn" data-act="list">All lessons</a></p><h1>${les.title}</h1><p class="formula read">${les.key}</p>${hp.html()}
        <div class="read"><details class="panel full"${was ? ' open' : ''}><summary>Read the full lesson</summary>${rich(les.body)}<h2>Worked example</h2>${rich(les.html)}</details>
        <section class="panel"><h2>Quick question</h2>${questionHTML(x, x.res ? '<button data-act="again">Another one<kbd>N</kbd></button>' : '', false)}</section><button class="main" data-act="check">Take the mastery check<kbd>M</kbd></button></div></article>`); hp.draw();
    };
    const load = async spec => { const t = token; x = null; loading(); const q = await build(spec); if (t !== token) return false; x = { q }; show(); return true; };
    const openLesson = async (id, test) => { if (!L.byId(id) || !(test || L.unlocked(id, S.state))) { go('learn'); return; } les = L.byId(id); les.html = les.html || les.example(); les.key = L.KEY[id]; mode = 'read'; if (test) return startCheck(); const t = token; hp.stop(); hp.start(HS.of(id)); await load(L.practice(id)); if (t === token) window.scrollTo(0, 0); };
    const startCheck = async () => { if (mode !== 'read') return; hp.stop(); mode = 'check'; x = chk = null; loading('Preparing five questions…'); const t = token, specs = await run('lessons.check', les.id, undefined, seenQ[les.id]); if (t !== token) return; seenQ[les.id] = specs.filter(s => s.g === 's').map(s => s.id); chk = { specs, i: 0, right: 0 }; await load(specs[0]); };
    const next = async () => {
      if (mode !== 'check' || !chk || !x || !x.res) return;
      if (++chk.i < chk.specs.length) return load(chk.specs[chk.i]);
      const st = S.state.lessons[les.id] || { passed: false, best: 0, tries: 0 }, r = chk.right / chk.specs.length; if (r >= L.PASS && !st.passed) toast(`Lesson passed: ${les.title}`); S.state.lessons[les.id] = { passed: st.passed || r >= L.PASS, best: Math.max(st.best, r), tries: st.tries + 1 }; S.save(); mode = 'result'; show();
    };
    const ans = v => { if (!x) return; if (answer(x, v, 'lesson') && mode === 'check' && x.res.ok !== false) chk.right++; show(); };
    return { open: (id, test) => { mode = 'list'; hp.stop(); return id ? openLesson(id, test === 'test') : list(); }, submitHand: hp.num, hand: () => mode === 'read' ? hp.peek() : null,
      act: { lesson: v => go('learn/' + v), list: () => go('learn'), choose: ans, hint: () => { if (x && !x.res) { showHint(x); show(); } }, again: () => load(L.practice(les.id)),
        check: startCheck, ...hp.acts, next },
      submit: ans, peek: () => x && x.q,
      key: k => { if (mode === 'list') { if (k === 'Enter') { const n = L.next(S.state); if (n) go('learn/' + n.id); } return; }
        if (mode === 'result' || !x) return; if (mode === 'read' && !['h', 'm', 'n'].includes(k) && hp.key(k)) return; if (/^[1-9]$/.test(k) && !x.res && x.q.type === 'choice' && x.q.choices[k - 1]) return ans(x.q.choices[k - 1].id); if (k === 'h') return this_('hint'); if (mode === 'read') { if (k === 'n' && x.res) return this_('again'); if (k === 'm') return this_('check'); } if (mode === 'check' && k === 'Enter' && x.res) return next(); } };
  })();
  const this_ = (name, v) => Promise.resolve(ctl.act[name](v)).catch(fail);

  // ---------- drills ----------
  views.drills = (() => {
    let mode = 'mix', x = null, streak = 0, review = false;
    const SETS = [['Rules', ['winner', 'minraise', 'mainpot', 'order']], ['Preflop', ['open', 'limp', 'vsopen', 'vs3bet']], ['Postflop', ['cbet', 'turn', 'value', 'bluff', 'catch', 'river', 'multiway', 'spr']], ['Math', ['need', 'evcall', 'allin', 'implied', 'bluffneed', 'evbluff', 'thin', 'allfold', 'swing']], ['Reading', ['outs', 'outsvs', 'hit', 'combos', 'rangeeq', 'bayes']]];
    const all = SETS.flatMap(s => s[1]), mixW = () => T.known(S.state).filter(t => t !== 'rules' || !S.state.lessons.rules).flatMap(T.gens); // only topics you have reached
    const head = () => { const due = S.due().length, chip = (id, t) => `<button data-act="mode" data-v="${id}" aria-pressed="${mode === id}">${t}</button>`;
      return `<div class="chips"><h1>Drills</h1>${chip('mix', 'Mixed practice')}${chip('review', `Reviews due (${due})`)}${mode === 'mix' ? '<span class="soft small wide">From lessons you have reached</span>' : ''}<label class="soft">One skill <select data-set="mode"><option value="">Choose…</option>${SETS.map(([n, g]) => `<optgroup label="${n}">${g.map(id => `<option value="${id}" ${id === mode ? 'selected' : ''}>${Z.G[id].name}</option>`).join('')}</optgroup>`).join('')}</select></label></div>`; };
    const show = () => {
      if (!x) { const nxt = Object.values(S.state.srs).sort((a, b) => a.due - b.due)[0], mins = nxt && Math.max(1, Math.round((nxt.due - Date.now()) / 6e4));
        return paint(`${head()}<div class="panel read"><h2>No reviews due</h2><p>${nxt ? `Your next missed spot comes back in ${mins < 90 ? mins + ' min' : mins < 2880 ? Math.round(mins / 60) + ' hours' : Math.round(mins / 1440) + ' days'}.` : 'Spots you miss will show up here after 10 minutes, then 1, 3, 7 and 16 days.'}</p>${nxt ? '<button data-act="ahead">Practise my misses now</button> ' : ''}<button class="main" data-act="mode" data-v="mix" data-auto>Practise something new</button></div>`); }
      paint(`${head()}<div class="panel"><p class="soft small">${review ? 'Review of a spot you missed. ' : ''}${Z.TOPICS[x.q.topic]}. ${streak > 1 ? `${streak} in a row.` : ''}</p>${questionHTML(x, x.res ? `<div class="row"><button class="main" data-act="next" data-auto>Next<kbd>Enter</kbd></button>${x.res.ok === false ? '<button data-act="retry">Try it again</button>' : ''}</div>` : '')}</div>`);
    };
    const next = async ahead => {
      const t = ++token, due = ahead === true ? Object.values(S.state.srs).sort((a, b) => a.due - b.due) : S.due(); x = null; review = false; let spec;
      if (mode === 'review' || (mode === 'mix' && due.length)) { if (!due.length) { x = null; return show(); } spec = due[0].spec; review = true; }
      loading('Finding a spot…'); if (!spec) spec = await run('quiz.make', mode === 'mix' ? Z.pick(mixW(), Math.random) : mode);
      if (t !== token) return; let q; try { q = await build(spec); } catch (e) { if (!review) throw e; S.drop(spec); return next(ahead); } if (t !== token) return; x = { q }; show();
    };
    const ans = v => { if (!x) return; if (answer(x, v, 'drill', review)) streak = x.res.ok === false ? 0 : streak + 1; show(); };
    return { open: m => { if (m && (all.includes(m) || m === 'review' || m === 'mix')) mode = m; return next(); }, set: (k, e) => { if (e.value) go('drills/' + e.value); }, act: { mode: v => go('drills/' + v), choose: ans, next: () => x && !x.res ? undefined : next(), ahead: () => next(true), retry: () => { if (x && x.res) { x = { q: x.q, again: true }; show(); } }, hint: () => { if (x && !x.res) { showHint(x); show(); } } }, submit: ans, peek: () => x && x.q,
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
    function finish() { if (h.saved) return; h.saved = true; stacks = g.stacks.slice(); net += g.result.net[hero]; played++; S.state.hands.push({ ...pack(h), t: Date.now(), ...(h.bad ? { bad: h.bad } : {}) }); if (S.state.hands.length > 60) S.state.hands.shift(); S.save(); }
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
        const leak = T.leakOf(r, v); rec(r.topic, 'table', v.ok, { ...(v.err ? { err: v.err } : {}), ...(leak ? { leak } : {}), ...(r.easy ? { e: 1 } : {}) }); if (v.ok === false) h.bad = (h.bad || 0) + 1; fb = { r, v, leak }; hint = false; push(a); busy = false; paused = S.state.settings.pause && !g.done; paused ? show() : step();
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
      if (paused) return `<div class="row"><button class="main" data-act="go" data-auto>Continue<kbd>Enter</kbd></button><span class="soft">Read the coach, then continue.</span></div>`;
      if (g.toAct !== hero) return `<div class="row"><span class="soft">${g.folded[hero] ? 'You folded. Watching the rest.' : `${g.pos(g.toAct)} is thinking…`}</span>${g.folded[hero] ? '<button data-act="skip">Skip to the end<kbd>N</kbd></button>' : ''}</div>`;
      const l = g.legal(), w = g.level === 0 ? 'Bet' : 'Raise to';
      return `<div class="row">${l.canFold ? '<button data-act="fold">Fold<kbd>F</kbd></button>' : ''}<button data-act="call">${l.canCheck ? 'Check' : `Call ${bb(l.call)}`}<kbd>C</kbd></button>${l.canRaise ? `<button class="main" data-act="raise"><span id="rl">${w} ${bb(to)}</span><kbd>R</kbd></button>` : ''}<button class="quiet right" data-act="hint">Hint<kbd>H</kbd></button></div>
        ${l.canRaise ? `<div class="row sizes"><input type="range" min="${l.minTo}" max="${l.maxTo}" step="1" value="${to}" data-slide aria-label="${w} size in half big blinds">${presets().map(([n, t], i) => `<button data-act="size" data-v="${t}">${n}<kbd>${i + 1}</kbd></button>`).join('')}</div>` : ''}`;
    }
    const setTo = t => { const l = g.legal(); to = Math.max(l.minTo, Math.min(l.maxTo, t)); const s = view.querySelector('[data-slide]'), b = $('#rl'); if (s) s.value = to; if (b) b.textContent = `${g.level === 0 ? 'Bet' : 'Raise to'} ${bb(to)}`; };
    function coach() {
      let out = '';
      if (hint && g.toAct === hero && !paused) out += `<div class="hint"><b>Hint.</b> ${an ? esc(an.hint) : 'One moment…'}</div>`;
      if (fb) { out += coachHTML(fb.r, fb.v, fb.leak); }
      return out || '<p class="soft">Make a decision and the coach will explain it here. Use Hint first if you are unsure.</p>';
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
    const list = () => { const H = S.state.hands; paint(`<div class="read"><h1>Hands</h1><p><a class="btn main" href="#real">Enter a hand you played</a></p>${H.length ? `<p class="soft">Your last ${H.length} hands. Open one to step through it with the coach.</p><div class="panel"><ul class="path">${H.map((x, i) => { const g = replay(x), n = g.result.net[x.hero]; return `<li><button data-act="open" data-v="${i}"><span>${cardsHTML(g.hole[x.hero])}</span><span>${g.pos(x.hero)}, ${x.real ? 'your real hand' : n > 0 ? 'won ' + bb(n) : n < 0 ? 'lost ' + bb(-n) : 'even'}<br><span class="small soft">${x.t ? new Date(x.t).toLocaleString() : ''}</span></span>${x.bad ? `<span class="flag right">${x.bad} to review</span>` : ''}</button></li>`; }).reverse().join('')}</ul></div>` : '<div class="panel"><p>No hands yet. Play a hand and it will appear here.</p><a href="#table">Go to the table</a></div>'}</div>`); };
    const end = () => h.real && h.stop !== undefined ? Math.min(h.stop, h.actions.length) : h.actions.length, cache = new Map();
    async function judge(i) { const key = id + ':' + i; if (!cache.has(key)) { const a = h.actions[i], r = await run('coach.analyze', { ...pack(h), actions: h.actions.slice(0, i) }, a.type === 'raise' ? a.to : undefined), v = A.grade(r, a); cache.set(key, { r, v, leak: T.leakOf(r, v) }); } return cache.get(key); }
    const mineAt = () => { const out = [], g = new Hand(h); h.actions.slice(0, end()).forEach((a, i) => { if (g.toAct === h.hero) out.push([i, g.street]); g.act(a); }); return out; };
    const sumHTML = () => `<ul class="path sum">${mineAt().map(([i, st]) => { const c = cache.get(id + ':' + i); return `<li><button data-act="goto" data-v="${i}"${i === at ? ' aria-current="true"' : ''}><span class="mark ${c ? (c.v.ok === true ? 'g' : c.v.ok === false ? 'b' : 'c') : ''}">${c ? (c.v.ok === true ? '✓' : c.v.ok === false ? '✗' : '≈') : '…'}</span><span><b>${['Preflop', 'Flop', 'Turn', 'River'][st]}</b>${c ? `: ${esc(c.v.chosen)}<br><span class="small soft">${esc(c.v.title)}</span>` : ''}</span></button></li>`; }).join('') || '<li class="soft">You made no decisions in this hand.</li>'}</ul>`;
    async function summary() { const me = h; for (const [i] of mineAt()) { await judge(i); if (h !== me || page !== 'replay') return; const b = $('#sum'); if (b) b.innerHTML = sumHTML(); } }
    const heroTurn = () => at < end() && walk(h, at).g.toAct === h.hero;
    async function show() {
      const w = walk(h, at), mineNow = heroTurn(), key = id + ':' + at;
      paint(`<p><a href="#replay">All hands</a></p><div class="play"><div>${tableHTML(h, w, { reveal })}<div class="panel controls"><div class="row"><button data-act="first" ${at ? '' : 'disabled'}>Start<kbd>Home</kbd></button><button data-act="prev" ${at ? '' : 'disabled'}>Back<kbd>←</kbd></button><button class="main" data-act="fwd" ${at < end() ? '' : 'disabled'}>Forward<kbd>→</kbd></button><button data-act="mine">My next decision<kbd>N</kbd></button><button class="quiet" data-act="reveal" ${h.real ? 'hidden' : ''} aria-pressed="${reveal}">${reveal ? 'Hide' : 'Show'} all cards<kbd>V</kbd></button></div><p class="soft">Step ${at} of ${end()}</p>${h.real ? '<p class="small soft">A hand you entered. Other cards are unknown, so no result is shown.</p>' : w.g.done ? resultHTML(h, w.g) : ''}</div></div>
        <div><div class="panel"><h2>Coach</h2><div id="note">${mineNow ? (note && note.key === key ? note.html : '<p class="soft">Working it out…</p>') : '<p class="soft">The coach comments when the action is on you. Pick a decision below to jump there.</p>'}</div><h3>Your decisions</h3><div id="sum">${sumHTML()}</div></div><div class="panel"><h2>So far</h2>${logHTML(h, w)}</div></div></div>`);
      if (!mineNow || (note && note.key === key)) return;
      const c = await judge(at); note = { key, html: coachHTML(c.r, c.v, c.leak) }; const box = $('#note'); if (page === 'replay' && id + ':' + at === key && box) box.innerHTML = note.html;
    }
    const move = n => { if (!h) return; at = Math.max(0, Math.min(end(), n)); return show(); };
    const acts = { open: v => go('replay/' + v), first: () => move(0), prev: () => move(at - 1), fwd: () => move(at + 1), last: () => move(end()), goto: v => move(+v), reveal: () => { if (h.real) return; reveal = !reveal; return show(); }, mine: () => { if (!h) return; for (let i = at + 1; i < end(); i++) if (walk(h, i).g.toAct === h.hero) return move(i); toast('No more decisions by you in this hand'); } };
    return { open: v => { id = v === undefined ? -1 : +v; h = S.state.hands[id] || null; note = null; at = 0; reveal = false; cache.clear(); if (!h) return list(); show().catch(fail); return summary(); }, act: acts,
      key: k => { if (!h) return; const f = { ArrowRight: 'fwd', ArrowLeft: 'prev', Home: 'first', End: 'last', n: 'mine', v: 'reveal' }[k]; if (f) this_(f); } };
  })();

  // ---------- enter a real hand ----------
  // Unknown cards are random fillers: the coach never looks at them, and they are never shown or used for a result.
  views.real = (() => {
    const blank = () => ({ phase: 'setup', n: 6, pos: 'BTN', cards: [], stack: 100, stacks: {}, styles: {}, board: [], actions: [] }); let s = blank(), rank = null, busy = false;
    const names = n => { const g = new Hand({ stacks: Array(n).fill(200), button: 0, deck: E.deck().slice(0, 2 * n + 5), styles: Array(n).fill('balanced'), hero: 0, actions: [] }); return Array.from({ length: n }, (_, i) => g.pos(i)); };
    const used = () => [...s.cards, ...s.board], chips = v => Math.round(v * 2);
    function hand() { const N = names(s.n), me = N.indexOf(s.pos), b = (s.n - me) % s.n, posOf = i => N[(i - b + s.n) % s.n], free = E.shuffle(E.deck(used()), E.rng(5)), deck = [...s.cards]; for (let i = 1; i < s.n; i++) deck.push(free.pop(), free.pop()); const bd = [...s.board]; while (bd.length < 5) bd.push(free.pop());
      return { real: 1, stacks: Array.from({ length: s.n }, (_, i) => chips(s.stacks[posOf(i)] || s.stack)), button: b, deck: [...deck, ...bd], styles: Array.from({ length: s.n }, (_, i) => i ? s.styles[posOf(i)] || 'balanced' : 'balanced'), hero: 0, actions: s.actions }; }
    const picker = label => `<div class="picker"><p><b>${label}</b></p><div class="chips">${[...E.RANKS].map((_, i) => 12 - i).map(i => `<button data-act="rank" data-v="${i}" aria-pressed="${rank === i}">${E.RANKS[i] === 'T' ? '10' : E.RANKS[i]}</button>`).join('')}</div><div class="chips">${[0, 1, 2, 3].map(u => `<button data-act="suit" data-v="${u}" class="card s${u}" ${rank === null || used().includes(rank * 4 + u) ? 'disabled' : ''} aria-label="${SUIT[u]}">${E.SYM[u]}</button>`).join('')} <button class="quiet" data-act="uncard">Undo card</button></div></div>`;
    function show() {
      const N = names(s.n); if (!N.includes(s.pos)) s.pos = N[0];
      if (s.phase === 'setup') return paint(`<div class="read"><p><a href="#replay">All hands</a></p><h1>Enter a hand you played</h1><p class="soft">Blinds are 0.5bb and 1bb. For a $1/$2 game, 1bb is $2. No antes or straddles.</p>
        <div class="panel"><div class="row"><label>Players <select data-set="n">${[2, 3, 4, 5, 6].map(n => `<option ${n === s.n ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Your seat <select data-set="pos">${N.map(p => `<option ${p === s.pos ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label>Everyone's stack <input type="text" inputmode="decimal" size="5" data-set="stack" value="${s.stack}"> bb</label></div>
        <h2>Your cards</h2><p>${cardsHTML(s.cards)}${'<span class="card empty2"></span>'.repeat(2 - s.cards.length)}</p>${s.cards.length < 2 ? picker('Pick a rank, then a suit') : '<button data-act="uncard">Change a card</button>'}</div>
        <details class="panel"><summary>Other players (optional, but it makes the advice better)</summary><p class="small soft">Leave a player on Balanced if you do not know how they play.</p>${N.map(p => `<div class="row foe"><b>${p}</b>${p === s.pos ? '<span class="soft">you</span>' : `<label>Plays <select data-set="style:${p}">${['balanced', ...B.TABLE.filter(t => t !== 'balanced')].filter((t, i, a) => a.indexOf(t) === i).map(t => `<option value="${t}" ${(s.styles[p] || 'balanced') === t ? 'selected' : ''}>${B.STYLES[t].name}</option>`).join('')}</select></label>`}<label>Stack <input type="text" inputmode="decimal" size="5" data-set="stack:${p}" placeholder="${s.stack}" value="${s.stacks[p] || ''}"> bb</label></div>`).join('')}</details>
        <button class="main" data-act="begin" ${s.cards.length < 2 ? 'disabled' : ''}>Enter the action</button></div>`);
      const h = hand(), w = walk(h), g = w.g, open = !g.done && g.board.length > s.board.length; let c;
      if (g.done) c = '<p>The hand is complete.</p>';
      else if (open) { const st = ['', 'flop', 'turn', 'river'][g.street], want = g.board.length - s.board.length; c = picker(`Pick the ${st}${want > 1 ? ` (${want} cards to go)` : ''}`); }
      else { const l = g.legal(), p = g.pos(g.toAct), me = g.toAct === 0; c = `<h2>${me ? `You (${p})` : p} to act</h2><div class="row">${l.canFold ? '<button data-act="a" data-v="fold">Fold</button>' : ''}<button data-act="a" data-v="${l.canCheck ? 'check' : 'call'}">${l.canCheck ? 'Check' : `Call ${bb(l.call)}`}</button>${!me && !g.street && !s.actions.some((_, i) => walk(h, i).g.toAct === 0) ? '<button data-act="tome">Everyone folds to me</button>' : ''}</div>${l.canRaise ? `<form data-form="hand" class="row"><label>${g.level ? 'Raise to' : 'Bet'} <input type="text" inputmode="decimal" name="n" size="6" autocomplete="off"> bb in total</label><button class="main">${g.level ? 'Raise' : 'Bet'}</button><button type="button" data-act="allin">All in ${bb(l.maxTo)}</button></form><p class="small soft">From ${bb(l.minTo)} to ${bb(l.maxTo)}.</p>` : ''}`; }
      const acted = s.actions.some((_, i) => walk(h, i).g.toAct === 0), shown = open ? { ...w, g: Object.assign(Object.create(Object.getPrototypeOf(g)), g, { board: s.board }) } : w;
      paint(`<h1>What happened?</h1><div class="play"><div>${tableHTML(h, shown)}<div class="panel controls">${c}</div></div><div><div class="panel"><h2>So far</h2>${logHTML(h, open ? { ...w, log: w.log.filter(q => q.acts.length) } : w)}<div class="row"><button data-act="undo" ${s.actions.length || s.board.length ? '' : 'disabled'}>Undo</button><button data-act="setup" class="quiet">Change the setup</button></div></div><div class="panel"><button class="main" data-act="review" ${acted ? '' : 'disabled'}>Review my decisions</button><p class="small soft">You can stop at any point, for example after your last decision.</p></div></div></div>`);
    }
    const push = a => { s.actions = [...s.actions, a]; show(); }, live = () => { const g = walk(hand()).g; return s.phase === 'play' && !busy && !g.done && g.board.length <= s.board.length ? g : null; };
    const acts = {
      rank: v => { rank = +v; show(); }, suit: v => { if (rank === null) return; const c = rank * 4 + +v; if (used().includes(c)) return; if (s.phase === 'setup') { if (s.cards.length < 2) s.cards.push(c); } else s.board.push(c); rank = null; show(); },
      uncard: () => { if (rank !== null) rank = null; else if (s.phase === 'setup') s.cards.pop(); else if (s.board.length && ![3, 4].includes(s.board.length)) s.board.pop(); show(); },
      begin: () => { if (s.cards.length === 2) { s.phase = 'play'; show(); window.scrollTo(0, 0); } }, setup: () => { if (s.actions.length && !confirm('Go back to the setup? The action you entered is cleared.')) return; s.phase = 'setup'; s.actions = []; s.board = []; show(); },
      a: v => { const g = live(), l = g && g.legal(); if (g && (v === 'fold' ? l.canFold : v === 'check' ? l.canCheck : l.call > 0)) push({ type: v }); }, allin: () => { const g = live(); if (g && g.legal().canRaise) push({ type: 'raise', to: g.legal().maxTo }); },
      tome: () => { let g; while ((g = live()) && g.toAct !== 0 && g.legal().canFold) s.actions = [...s.actions, { type: 'fold' }]; show(); },
      undo: () => { if (s.board.length > walk({ ...hand(), actions: s.actions.slice(0, -1) }).g.board.length || !s.actions.length) s.board = s.board.slice(0, walk({ ...hand(), actions: s.actions.slice(0, -1) }).g.board.length); s.actions = s.actions.slice(0, -1); show(); },
      review: async () => {
        if (busy) return; const h = hand(), g = new Hand(h), mine = []; h.actions.forEach((a, i) => { if (g.toAct === 0) mine.push(i); g.act(a); }); if (!mine.length) return; busy = true; const t = token, out = []; loading('Reviewing your decisions…');
        try { for (const i of mine) { const a = h.actions[i], r = await run('coach.analyze', { ...pack(h), actions: h.actions.slice(0, i) }, a.type === 'raise' ? a.to : undefined); out.push([r, A.grade(r, a)]); } } catch (e) { busy = false; if (t === token) show(); console.error(e); return toast('The coach could not read this hand: ' + e.message); }
        busy = false; let bad = 0; for (const [r, v] of out) { const leak = T.leakOf(r, v); if (v.ok === false) bad++; rec(r.topic, 'real', v.ok, { ...(v.err ? { err: v.err } : {}), ...(leak ? { leak } : {}), ...(r.easy ? { e: 1 } : {}) }); }
        h.stop = h.actions.length; h.actions = h.actions.slice(); while (!g.done) { const a = { type: g.legal().canFold ? 'fold' : 'check' }; g.act(a); h.actions.push(a); } // close the hand so it can be stored; steps after `stop` are never shown
        S.state.hands.push({ ...pack(h), t: Date.now(), ...(bad ? { bad } : {}) }); if (S.state.hands.length > 60) S.state.hands.shift(); S.save(); s = blank(); if (t === token) go('replay/' + (S.state.hands.length - 1));
      } };
    const amount = v => { const g = live(), x = readNumber(v); if (!g || !g.legal().canRaise) return; if (!isFinite(x)) return toast('Type the total in big blinds, for example 7.5'); const l = g.legal(), to = chips(x); if (to < l.minTo || to > l.maxTo) return toast(`That must be from ${bb(l.minTo)} to ${bb(l.maxTo)}`); if (to !== x * 2) toast(`Rounded to ${bb(to)}`); push({ type: 'raise', to }); };
    return { open: show, act: acts, submitHand: amount, key: () => {}, set: (k, e) => { const [a, p] = k.split(':'); if (a === 'n') s.n = +e.value; else if (a === 'pos') s.pos = e.value; else if (a === 'style') { s.styles[p] = e.value; return; } else { const v = readNumber(e.value), ok = isFinite(v) && v >= 2 && v <= 1000; if (!ok && e.value.trim()) toast('Stacks go from 2 to 1,000 big blinds'); if (p) { if (ok) s.stacks[p] = v; else { delete s.stacks[p]; e.value = ''; } return; } if (ok) s.stack = v; } const d = view.querySelector('details'), was = d && d.open; show(); if (was) view.querySelector('details').open = true; } };
  })();

  // ---------- charts ----------
  views.charts = (() => {
    let kind = 'open', key = 'UTG', cls = null; const T = { open: 'Opening', vsOpen: 'Facing a raise', vs3bet: 'Facing a 3-bet' }, V = { open: 'raise', vsOpen: '3-bet', vs3bet: '4-bet' };
    const title = k => kind === 'open' ? k : kind === 'vsOpen' ? k.replace('_vs_', ' against ') : k.replace('_ip', ' opened, in position').replace('_oop', ' opened, out of position');
    const show = () => { const t = Ch.table(kind, key), say = a => a.map(x => x === 'raise' ? V[kind] : x).join(' or '); let n = 0; for (const c in t) n += E.CLASS_COMBOS[c].length * (t[c].includes('fold') ? 0.5 : 1);
      paint(`<h1>Preflop charts</h1><p class="soft read">Simplified teaching charts for 100bb six-player games. They are strategy opinion, not solver output.</p><div class="chips"><span>Situation</span>${Object.keys(T).map(k => `<button data-act="kind" data-v="${k}" aria-pressed="${k === kind}">${T[k]}</button>`).join('')}</div><div class="chips"><span>Seat</span>${kind === 'open' ? Object.keys(Ch.sets[kind]).map(k => `<button data-act="chart" data-v="${k}" aria-pressed="${k === key}">${title(k)}</button>`).join('') : `<select data-set="key" aria-label="Seats">${Object.keys(Ch.sets[kind]).map(k => `<option value="${k}" ${k === key ? 'selected' : ''}>${title(k)}</option>`).join('')}</select>`}</div>
        <div class="panel"><h2>${title(key)}: plays about ${Z.pct(n / 1326)} of all hands</h2><p class="cellsay" aria-live="polite">${cls ? `<b>${cls}</b>: ${say(t[cls] || ['fold'])}${(t[cls] || []).length > 1 ? ' (close)' : ''}. <span class="soft">${esc(Z.handReason(cls, (t[cls] || ['fold']).includes('raise') ? 'raise' : 'fold'))}</span>` : 'Pick a hand to read its action. Suited hands are above the diagonal, offsuit below.'}</p><div class="grid13">${E.CLASSES.map(c => { const a = t[c]; return `<button data-act="cell" data-v="${c}" class="${!a ? '' : a.length > 1 ? 'mix' : a[0]}${c === cls ? ' pick' : ''}" title="${c}: ${say(a || ['fold'])}">${c}</button>`; }).join('')}</div><div class="key"><span class="raise">${V[kind]}</span>${kind === 'open' ? '' : '<span class="call">call</span>'}<span class="mix">close, more than one play accepted</span><span>fold</span></div>
        <button data-act="drill">Drill this<kbd>Enter</kbd></button></div>`); };
    const acts = { kind: v => { kind = v; key = Object.keys(Ch.sets[v])[0]; show(); }, chart: v => { key = v; show(); }, cell: v => { cls = v; show(); }, drill: () => go('drills/' + { open: 'open', vsOpen: 'vsopen', vs3bet: 'vs3bet' }[kind]) };
    return { open: (k, y, c) => { if (Object.hasOwn(Ch.sets, k || '') && Object.hasOwn(Ch.sets[k], y || '')) { kind = k; key = y; cls = E.CLASSES.includes(c) ? c : null; } show(); }, act: acts, set: (k, e) => acts.chart(e.value),
      key: k => { const K = Object.keys(Ch.sets[kind]), i = K.indexOf(key); if (k === 'ArrowRight') acts.chart(K[(i + 1) % K.length]); else if (k === 'ArrowLeft') acts.chart(K[(i + K.length - 1) % K.length]); else if (/^[1-3]$/.test(k)) acts.kind(Object.keys(T)[k - 1]); else if (k === 'Enter') acts.drill(); } };
  })();

  // ---------- progress ----------
  const Y = PA.sync, NEWKEY = 'https://github.com/settings/tokens/new?scopes=gist&description=Poker%20Academy%20sync';
  function syncHTML() {
    const s = Y.status, when = s.last ? new Date(s.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '', phone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
    const line = { busy: 'Syncing…', ok: `Up to date. Last synced at ${when}.`, offline: esc(s.note), error: esc(s.note), off: '' }[s.state];
    if (Y.on && Y.joined) return `<div class="panel" id="sync"><h2>Sync between devices</h2><p aria-live="polite">${line}</p><div class="row"><button data-act="syncNow" ${s.state === 'busy' ? 'disabled' : ''}>Sync now</button><button class="quiet" data-act="syncOff">Disconnect this device</button></div></div>`;
    return `<details class="panel" id="sync"${s.note || s.state === 'busy' ? ' open' : ''}><summary>Sync between devices (optional)</summary>${phone ? '<p class="hint"><b>On iPhone, first add this page to your Home Screen</b> (Share, then Add to Home Screen) and set up sync inside that app. The app and Safari keep separate progress.</p>' : ''}<p>Keep the same progress on your computer and phone. It is stored in a secret gist in your own GitHub account. Secret means unlisted: anyone who has its exact link could read it. It holds only poker progress.</p>
      <ol><li><a href="${NEWKEY}" target="_blank" rel="noopener">Create a key on GitHub</a>. Leave only <b>gist</b> ticked and press Generate token.</li><li>Copy the key, paste it here and press Connect.</li><li>Do the same on your other device. Each one can have its own key.</li></ol>
      <form data-form="sync" class="row"><label>GitHub key <input type="password" name="key" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><button class="main" ${s.state === 'busy' ? 'disabled' : ''}>${s.state === 'busy' ? 'Connecting…' : 'Connect'}</button></form><p aria-live="polite">${esc(s.note)}</p><p class="small soft">The key is stored only on this device. Treat it like a password and do not use this on a shared computer.</p></details>`;
  }
  views.progress = (() => {
    const show = () => { const st = S.state, r = A.report(st), g = st.results.filter(x => x.ok !== null), ok = g.filter(x => x.ok).length, s = st.settings, hs = T.habits(st.results), R = Object.fromEntries(T.ratings(st.results).map(x => [x.id, x]));
      paint(`<h1>Progress</h1><div class="panel duo">${levelHTML()}<div><b>Streak</b><br>${streakText(T.streak(st.days))}</div></div><div class="panel"><p class="small soft">What to work on next</p>${nextHTML(T.next(st))}</div>
        <div class="panel"><h2>Leak report</h2>${hs.length ? `<p>Mistakes in your last ${hs[0].of} graded decisions, most common first.</p><ul class="leaks">${hs.slice(0, 6).map(x => `<li><b>${esc(x.name)}</b> (${x.n})${x.n >= T.AGAIN ? ' <span class="flag">repeating</span>' : ''}<br>${esc(x.fix)} <span class="soft">The usual thought: ${esc(x.think)}</span> <a href="#drills/${x.drill}">Practise</a></li>`).join('')}</ul>` : `<p>${r.topics.length ? 'No mistakes of a known kind in your recent decisions.' : 'Nothing yet. Answer some drills or play some hands.'}</p>`}</div>
        ${r.topics.length ? `<div class="panel"><h2>Skills</h2><p>${ok} of ${g.length} graded decisions right. Close spots never count as mistakes. A rating needs about 8 decisions, and recent ones count most.</p><table class="skilltable"><tr><th>Skill</th><th>Rating</th><th class="wide"></th><th>Right</th></tr>${r.topics.map(t => { const x = R[t.id]; return `<tr><td>${t.name}</td><td>${x && x.settled ? x.rating : 'settling'}</td><td class="wide">${bar(x && x.settled ? x.rating : 0, x && x.rating < 60)}</td><td>${t.right} of ${t.graded}</td></tr>`; }).join('')}</table></div>` : ''}
        <div class="panel"><h2>Settings</h2><div class="row"><label>Theme <select data-set="theme">${['auto', 'light', 'dark'].map(t => `<option ${s.theme === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Bot speed <select data-set="speed">${[['1000', 'slow'], ['500', 'normal'], ['150', 'fast'], ['0', 'instant']].map(([v, t]) => `<option value="${v}" ${s.speed === +v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label><input type="checkbox" data-set="pause" ${s.pause ? 'checked' : ''}> Pause after each of my decisions</label></div></div>
        ${syncHTML()}<div class="panel"><h2>Backup</h2><p>${S.saving ? 'Progress is saved on this device.' : '<b>This browser is blocking saved data. Export before you close the page.</b>'} Export a file to keep it safe or move it to another computer.</p><div class="row"><button data-act="export">Export progress</button><label class="btn">Import progress <input type="file" accept="application/json,.json" data-import hidden></label><button class="quiet" data-act="reset">Erase everything</button></div></div>`); };
    return { open: show, submitKey: async v => { if (await Y.connect(v)) { theme(); show(); toast('This device is syncing'); } }, act: { syncNow: () => Y.run(), syncOff: () => { if (confirm('Stop syncing on this device? Progress stays here and in the gist.')) Y.disconnect(); }, export: async () => { const file = new File([S.exportText()], 'poker-academy-progress.json', { type: 'application/json' }); if (navigator.standalone && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* cancelled */ } return; } const u = URL.createObjectURL(new Blob([S.exportText()], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `poker-academy-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); toast('Progress exported'); },
      reset: () => { if (confirm(`Erase all progress ${Y.on ? 'on every synced device' : 'in this browser'}? This cannot be undone unless you exported a file.`)) { S.reset(Y.on); theme(); show(); toast('Progress erased'); } } },
      key: k => { if (k === 'Enter') { const b = view.querySelector('a.btn'); if (b) b.click(); } },
      set: (k, e) => { S.state.settings[k] = k === 'pause' ? e.checked : k === 'speed' ? +e.value : e.value; S.save(); theme(); toast('Saved'); },
      load: async f => { try { if (f.size > 2e7) throw new Error('That file is too large.'); const t = await f.text(); if (S.state.results.length && !confirm(`Replace the progress ${Y.on ? 'on every synced device' : 'in this browser'} with this file?`)) return show(); S.importText(t, Y.on); theme(); show(); toast('Progress imported'); } catch (e) { toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message); show(); } } };
  })();

  // ---------- theme, help, events ----------
  const mq = matchMedia('(prefers-color-scheme: dark)');
  function theme() { const t = S.state.settings.theme, d = t === 'dark' || (t === 'auto' && mq.matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; $('#themeBtn').textContent = d ? 'Light mode' : 'Dark mode'; }
  const flip = () => { S.state.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; S.save(); theme(); if (page === 'progress') ctl.open(); };
  const HELP = [['Anywhere', 'Shift + S, L, D, T, R, C, P', 'Today, Learn, Drills, Table, Hands, Charts, Progress'], ['', 'Shift + M', 'Light or dark mode'], ['', '?', 'This list'], ['Questions', '1 to 9', 'Pick an answer'], ['', 'H', 'Hint'], ['', 'Enter', 'Check, or next question'], ['Lessons', 'N, M', 'Another practice question, mastery check'], ['Table', 'F, C, R', 'Fold, check or call, bet or raise'], ['', '1 to 4, A', 'Size presets, all in (then R to confirm)'], ['', '+ and −', 'Change the size by 0.5bb'], ['', 'H', 'Hint before you act'], ['', 'Enter, N, P', 'Continue, next hand or skip, replay the hand'], ['Replays', '← →, Home, End', 'Step through the hand'], ['', 'N, V', 'Your next decision, show all cards'], ['Charts', '← →, 1 to 3', 'Change seat, change situation']];
  const WORDS = [['bb', 'Big blind. All amounts are counted in it.'], ['Seats', 'UTG acts first before the flop, then HJ (hijack), CO (cutoff), BTN (button), SB and BB (the blinds).'], ['Equity', 'Your share of the pot on average if all cards were dealt out now.'], ['EV', 'Expected value: what a choice wins or loses on average.'], ['Pot odds', 'The price of a call compared with the final pot.'], ['Outs', 'Cards that give you the better hand.'], ['Range', 'All the hands a player can have.'], ['Combos', 'The number of ways to be dealt a hand. A pair has 6, A-K has 16.'], ['Open', 'The first raise before the flop.'], ['3-bet, 4-bet', 'A re-raise before the flop, and the re-raise after that.'], ['C-bet', 'A bet on the flop by the player who raised before it.'], ['Limp', 'Calling 1bb instead of raising.'], ['Gutshot', 'A straight draw with one rank that fills it.'], ['Open-ender', 'A straight draw that fills at both ends.'], ['Overpair', 'A pair in your hand higher than every card on the board.'], ['Set', 'Three of a kind with a pair in your hand.'], ['Bluff-catcher', 'A hand that beats only bluffs.'], ['Semi-bluff', 'A bet with a draw: it can win now or later.'], ['Loose, tight', 'Plays many hands, plays few hands.'], ['Passive, aggressive', 'Mostly calls, mostly bets and raises.'], ['Solver', 'Software that computes near-perfect play. This app does not use one.']];
  function help() { const d = $('#help'); if (d.open) return d.close(); d.innerHTML = `<h2>Poker words</h2><table>${WORDS.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td></tr>`).join('')}</table><div class="keysonly"><h2>Keyboard shortcuts</h2><table>${HELP.map(r => `<tr><td class="soft">${r[0]}</td><td><b>${r[1]}</b></td><td>${r[2]}</td></tr>`).join('')}</table></div><button class="main" data-act="help">Close</button>`; d.showModal(); }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act; if (b.tagName === 'A') e.preventDefault();
    if (a === 'theme') return flip(); if (a === 'help') return help(); if (a === 'sign') { const i = view.querySelector('input[name=n]'); i.value = /^[-−]/.test(i.value) ? i.value.slice(1) : '-' + i.value; return i.focus(); } if (a === 'reload') return route(); if (ctl.act[a]) this_(a, b.dataset.v);
  });
  document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.form === 'sync') return ctl.submitKey(new FormData(e.target).get('key')); if (e.target.dataset.form === 'hand' && ctl.submitHand) return ctl.submitHand(new FormData(e.target).get('n')); if (e.target.dataset.form === 'answer' && ctl.submit) ctl.submit(new FormData(e.target).get('n')); });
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
    if (page === 'progress') { const box = $('#sync'); if (changed) ctl.open(); else if (box) { const typed = box.querySelector('input'); const was = box.open; box.outerHTML = syncHTML(); if (was) $('#sync').open = true; const i = $('#sync input'); if (i && typed) i.value = typed.value; } }
    else if (changed && (page === 'today' || (page === 'learn' && !args.length))) ctl.open();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' || Y.dirty) Y.run(); });
  addEventListener('online', () => Y.run());
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline mode is unavailable: ' + e.message));
  PA.app = { usingWorker, readNumber, peek: () => ctl.peek && ctl.peek(), hand: () => ctl.hand && ctl.hand() }; // peek is for tests/browser.js
})();
