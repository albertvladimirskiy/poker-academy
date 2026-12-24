// node tests/browser.js [tests|learn|drills|table|pages|ui]  (ui = the last four in a row; run them separately to save time)   Drives headless Chrome or Edge through its debugging port. No dependencies.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
const root = path.join(__dirname, '..'), exe = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
const what = process.argv[2] || 'ui', shots = path.join(__dirname, 'shots'), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  if (!exe) throw new Error('Set CHROME to a Chrome or Edge path');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-')), proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--window-size=1366,768', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  let ws; const problems = [], checks = []; let bad = 0;
  try {
    const pf = path.join(prof, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(pf); i++) await sleep(100); await sleep(200);
    const port = fs.readFileSync(pf, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
    ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const wait = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.j(new Error(d.error.message)) : w.r(d.result); }
      if (d.method === 'Runtime.exceptionThrown') problems.push('exception: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
      if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(d.params.type)) problems.push('console ' + d.params.type + ': ' + d.params.args.map(a => a.value || a.description).join(' '));
      if (d.method === 'Log.entryAdded' && ['error', 'warning'].includes(d.params.entry.level)) problems.push('log: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
      if (d.method === 'Network.requestWillBeSent' && /^https?:/.test(d.params.request.url)) problems.push('internet request: ' + d.params.request.url);
      if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); };
    const send = (method, params = {}) => new Promise((r, j) => { wait.set(++id, { r, j }); ws.send(JSON.stringify({ id, method, params })); });
    const js = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(x + ' -> ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
    const until = async (x, ms = 20000) => { for (let t = 0; t < ms; t += 40) { if (await js(`!!(${x})`)) return; await sleep(40); } throw new Error('Timed out: ' + x + '\n' + await js('document.querySelector("#view")?.innerText.slice(0,600)')); };
    const has = s => js(`!!document.querySelector(${JSON.stringify(s)})`), click = async s => { await until(`document.querySelector(${JSON.stringify(s)})`); await js(`document.querySelector(${JSON.stringify(s)}).click()`); };
    const key = async (k, shift) => { const special = { Enter: ['Enter', 13, '\r'], ArrowRight: ['ArrowRight', 39], ArrowLeft: ['ArrowLeft', 37], Home: ['Home', 36], End: ['End', 35] }[k], text = special ? special[2] : k; await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: special ? special[0] : '', windowsVirtualKeyCode: special ? special[1] : k.toUpperCase().charCodeAt(0), ...(text ? { text } : {}), modifiers: shift ? 8 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: special ? special[1] : k.toUpperCase().charCodeAt(0) }); await sleep(15); };
    const shot = async n => { fs.mkdirSync(shots, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, n + '.png'), Buffer.from(r.data, 'base64')); };
    const check = (name, ok, more = '') => { checks.push(name); if (!ok) bad++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : ' ' + more}`); };
    const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    const open = async f => { const p = pathToFileURL(path.join(root, f)).href; await send('Page.navigate', { url: p }); await until('document.readyState === "complete"'); };
    const wide = async n => check(`${n}: no sideways scrolling`, await js('document.documentElement.scrollWidth <= innerWidth + 1'), await js('document.documentElement.scrollWidth'));
    for (const d of ['Page', 'Runtime', 'Log', 'Network']) await send(d + '.enable'); await size(1366, 768);

    if (what === 'tests') {
      await open('tests.html'); await until('globalThis.testsDone', 300000); const r = await js('testsDone'); console.log(await js('document.querySelector("#out").innerText')); check(`tests.html: ${r.total - r.fail} of ${r.total} groups`, !r.fail && r.total > 20);
      check('tests.html leaves saved progress alone', await js('localStorage.length === 0'));
    } else {
      // Answer the question on screen, right or wrong, by asking the app's own key.
      const S = 'PA.store.state', solve = async good => {
        await until('document.querySelector(".choices button:not(:disabled), form[data-form=answer] input:not(:disabled)")'); if (await has('form[data-form=answer]')) { await js(`(()=>{const i=document.querySelector('form[data-form=answer] input');i.value=${JSON.stringify(good)};i.form.requestSubmit()})()`); } else await key(String(good)); await until('document.querySelector(".verdict")'); };
      const part = p => what === p || what === 'ui'; await open('index.html'); await until('document.querySelector(".path button")');
      if (part('learn')) {
      check('Learn: path loads with only lesson 1 open', await js('document.querySelectorAll(".path button:not(:disabled)").length === 1')); check('Equity work runs in a Blob worker from file://', await js('PA.app.usingWorker()')); await shot('learn');
      await key('Enter'); await until('document.querySelector("article")'); await key('h'); check('Lesson: hint', await has('.hint')); await key('1'); await until('document.querySelector(".verdict")'); check('Lesson: practice question gives feedback', await has('.say')); await key('n'); await until('!document.querySelector(".verdict") && document.querySelector(".choices")');
      // Fail once, then pass every lesson's check by looking up the right answers.
      const doCheck = async right => { await key('m'); for (let i = 0; i < 5; i++) { await until(`document.body.innerText.includes("question ${i + 1} of 5") && !document.querySelector(".verdict")`);
          const q = await js('PA.app.peek()'), pickI = q.type === 'number' ? (right ? q.answer.toFixed(2) : '-999') : q.choices.findIndex(c => q.accept.includes(c.id) === right) + 1; await solve(pickI); await key('Enter'); } await until('/Passed|Not yet/.test(document.querySelector("h1")?.textContent)'); };
      await doCheck(false); check('Mastery check: 0 of 5 does not unlock', await js(`document.querySelector("h1").textContent.includes("Not yet: 0 of 5") && !${S}.lessons.rules.passed`)); check('Misses are queued for review', await js(`Object.keys(${S}.srs).length >= 4`));
      // A second Enter while questions load must do nothing (found in review).
      await js(`(()=>{location.hash='learn'})()`); await until('document.querySelector(".path")'); await js(`location.hash='learn/rules'`); await until('document.querySelector("article h1")'); await key('1'); await until('document.querySelector(".verdict")'); await js(`['m','Enter','1','Enter'].forEach(k=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true})))`); await until('document.body.innerText.includes("question 1 of 5") && PA.app.peek()'); check('Impatient keys cannot pass or skip a mastery check', await js(`!${S}.lessons.rules.passed && ${S}.lessons.rules.tries === 1 && !document.querySelector(".verdict")`));
      { const q = await js('PA.app.peek()'); await solve(q.type === 'number' ? q.answer.toFixed(2) : q.choices.findIndex(c => q.accept.includes(c.id)) + 1); await js(`(()=>{const b=document.querySelector('[data-act=next]');b.click();b.click();for(let i=0;i<3;i++)document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))})()`); await until('PA.app.peek()'); check('Repeated Enter moves one question at a time', await js('document.body.innerText.includes("question 2 of 5")')); }
      check('Numbers with commas', await js(`[PA.app.readNumber('1,000'),PA.app.readNumber('2,5'),PA.app.readNumber('−3.5bb'),PA.app.readNumber('1,234.5'),PA.app.readNumber('33%')].join() === '1000,2.5,-3.5,1234.5,33' && isNaN(PA.app.readNumber('abc'))`));
      const ids = await js('PA.lessons.list.map(l=>l.id)');
      for (const l of ids) { await js(`location.hash='learn'`); await until('document.querySelector(".path")'); await js(`location.hash='learn/${l}'`); await until(`document.querySelector("article h1")?.textContent === PA.lessons.byId("${l}").title`); if (l === 'outs') await shot('lesson'); if (await js('/undefined|NaN/.test(document.body.innerText)')) check(l + ' text', false); await doCheck(true); }
      check(`All ${ids.length} lessons open and pass in order`, await js(`PA.lessons.list.every(l=>${S}.lessons[l.id].passed)`)); await js(`PA.store.state.srs = {}`);

      }
      if (part('drills')) {
      await key('D', true); await until('document.querySelector(".chips")'); const drills = await js('Object.keys(PA.quiz.G).filter(g=>PA.quiz.G[g].make)');
      for (const d of drills) { await js(`location.hash='drills/${d}'`); await until(`document.querySelector('[data-set=mode]')?.value === "${d}" && document.querySelector(".choices button:not(:disabled), form[data-form=answer] input:not(:disabled)")`); await js('document.querySelector("[data-act=hint]").click()'); if (!(await has('.hint'))) check('hint ' + d, false);
        const a = await js('PA.app.peek()'); await solve(a.type === 'number' ? '-999' : (a.choices.findIndex(c => !a.accept.includes(c.id)) + 1) || 1); const txt = await js('document.querySelector("#view").innerText'); if (/undefined|NaN|\[object/.test(txt)) check('text ' + d, false, txt); if (['cbet', 'river', 'vsopen'].includes(d)) { await js('document.querySelector("h2").scrollIntoView()'); await shot('drill-' + d); } if (d === 'cbet') await wide('Drill spot'); await js(`PA.store.state.srs = {}`); }
      check(`All ${drills.length} drill types: question, hint, answer, explanation`, true);
      await js(`(()=>{PA.store.state.srs={};PA.store.miss({g:'need',P:10,B:5},Date.now()-7e5);location.hash='drills/review'})()`); await until('document.body.innerText.includes("Review of a spot you missed")'); await solve('25'); check('Spaced repetition: a due miss comes back and moves out a day', await js(`(()=>{const x=Object.values(${S}.srs)[0];return x.box===1&&x.due>Date.now()+8e7})()`));

      }
      if (part('table')) {
      await js(`(()=>{${S}.settings.speed=0;PA.store.save();location.hash='table'})()`); await until('document.querySelector(".felt")'); let acts = { f: 0, c: 0, r: 0 }, hands = 0, hinted = 0;
      const act = what => `document.querySelector('.controls [data-act=${what}]:not(:disabled)')`;
      for (let i = 0; i < 900 && hands < 25; i++) {
        await until(`${act('deal')} || ${act('go')} || ${act('call')} || ${act('skip')}`);
        if (await js(`!!${act('deal')}`)) { hands++; const net = await js(`(()=>{const h=${S}.hands.at(-1),g=PA.game.replay(h);return g.done&&g.stacks.reduce((a,b)=>a+b)===h.stacks.reduce((a,b)=>a+b)})()`); if (!net) check('hand saved', false); if (hands === 25) break; await key('n'); await sleep(20); continue; }
        if (await js(`!!${act('go')}`)) { if (!(await has('.verdict'))) check('coach feedback after a decision', false); if (acts.r === 2) await shot('table-coach'); await key('Enter'); await sleep(15); continue; }
        if (await js(`!!${act('call')}`)) { if (!hinted) { await key('h'); await until('document.querySelector(".hint") && !document.querySelector(".hint").innerText.includes("One moment")'); hinted = 1; await shot('table'); await wide('Table'); }
          const n = i % 5, k = n === 0 && await js(`!!${act('raise')}`) ? 'r' : n === 4 && await js(`!!${act('fold')}`) ? 'f' : 'c'; if (k === 'r') { await key(String(1 + i % 3)); await key('+'); } await key(k); acts[k]++; await sleep(15); } else await sleep(20);
      }
      check(`Table: 25 hands by keyboard (${acts.f} folds, ${acts.c} checks or calls, ${acts.r} raises), hint and coach shown`, hands === 25 && acts.f && acts.c && acts.r); check('Table decisions feed the leak report', await js(`${S}.results.filter(r=>r.src==='table').length === ${acts.f + acts.c + acts.r}`));

      // Leaving while the coach is thinking must not paint the table over another page (found in review).
      await until(`${act('deal')}`); await key('n'); for (let i = 0; i < 400; i++) { if (await js(`!!${act('deal')}`)) await key('n'); else if (await js(`!!${act('go')}`)) await key('Enter'); else if (await js(`!!${act('skip')}`)) await key('n'); if (await js(`!!${act('call')}`)) break; await sleep(15); }
      await js(`(()=>{document.querySelector('.controls [data-act=call]').click();location.hash='charts'})()`); await sleep(1200); check('Leaving mid-decision keeps the new page', await has('.grid13') && !(await has('.felt'))); await js(`location.hash='table'`); await until('document.querySelector(".felt")');
      for (let i = 0; i < 900 && !(await js(`!!${act('deal')}`)); i++) { await key((await js(`!!${act('go')}`)) ? 'Enter' : (await js(`!!${act('skip')}`)) ? 'n' : (await js(`!!${act('fold')}`)) ? 'f' : 'c'); await sleep(15); }
      await key('p'); await until('document.body.innerText.includes("Step 0 of")'); const steps = await js(`${S}.hands.at(-1).actions.length`); for (let i = 0; i < steps; i++) await key('ArrowRight'); check('Replayer: steps to the end', await js(`document.body.innerText.includes("Step ${steps} of ${steps}")`)); await key('v'); check('Replayer: show all cards', !(await has('.felt .card.back')));
      let graded = 0; for (let n = await js(`${S}.hands.length`) - 1; n >= 0 && graded < 5; n--) { await js(`location.hash='replay'`); await until('document.querySelector(".path")'); await js(`location.hash='replay/${n}'`); await until('document.body.innerText.includes("Step 0 of")'); await key('n'); if (!(await js('document.querySelector("#note").innerText.includes("comments when")'))) { await until('document.querySelector("#note .verdict")'); graded++; if (graded === 1) await shot('replay'); } } check('Replayer: coach explains your decisions', graded === 5); await js('location.hash="replay"'); await until('document.querySelector(".path")');

      }
      if (part('pages')) {
      await js(`['outs','odds','bluff','cbet','open','value'].forEach((t,i)=>{for(let k=0;k<7;k++)PA.store.record(t,'table',k>i,k>i?{}:{err:'call>fold'})})`); await js(`PA.store.miss({g:'need',P:10,B:5})`);
      await key('C', true); await until('document.querySelector(".grid13")'); let charts = 0; for (const k of ['1', '2', '3']) { await key(k); const n = await js('document.querySelectorAll("[data-act=chart]").length'); for (let i = 0; i < n; i++) { if (await js('document.querySelectorAll(".grid13 > *").length') === 169) charts++; await key('ArrowRight'); } } check(`Charts: ${charts} charts draw 169 hands`, charts === 28); await js('document.querySelector("[data-act=cell]").click()'); await shot('charts');
      await key('P', true); await until('document.body.innerText.includes("Leak report")'); await shot('progress'); await wide('Progress'); check('Leak report lists topics and a next step', await js('document.querySelectorAll("table tr").length > 5 && !!document.querySelector("h2")'));
      const before = await js('PA.store.exportText()'); await js(`(()=>{const f=new File([${JSON.stringify(before)}],'p.json');PA.store.reset();const i=document.querySelector('[data-import]');const d=new DataTransfer();d.items.add(f);i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()`); await until(`${S}.results.length > 0`); check('Export then import restores everything', await js('PA.store.exportText()') === before);
      await js(`(()=>{const i=document.querySelector('[data-import]');const d=new DataTransfer();d.items.add(new File(['{oops'],'p.json'));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()`); await until('document.querySelector("#toast").innerText.includes("not valid JSON")'); check('A broken file is refused and nothing is lost', await js('PA.store.exportText()') === before);
      await send('Page.reload'); await sleep(300); await until('document.body.innerText.includes("Leak report")'); check('Progress survives a reload', await js('PA.store.exportText()') === before);
      const t0 = await js('document.documentElement.dataset.theme'); await key('M', true); check('Dark and light mode switch', await js('document.documentElement.dataset.theme') !== t0); for (const p of ['learn', 'table', 'charts']) { await js(`location.hash='${p}'`); await sleep(400); await shot('theme2-' + p); }
      { const id = await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError')}})` }); await send('Page.reload'); await sleep(300); await js(`location.hash='progress'`); await until('document.body.innerText.includes("blocking saved data")'); check('Blocked storage: the app still runs and says so', true); await send('Page.removeScriptToEvaluateOnNewDocument', id); await send('Page.reload'); await sleep(300); await until('document.querySelector("#nav a")'); }
      await key('?'); check('Keyboard help opens', await js('document.querySelector("#help").open')); await key('?'); await size(390, 844); for (const p of ['learn', 'drills/open', 'table', 'progress']) { await js(`location.hash='${p}'`); await sleep(500); await wide('Phone width, ' + p); if (p === 'table') await shot('phone-table'); }
      }
    }
    check('No console errors, warnings or internet requests', !problems.length, problems.slice(0, 8).join('\n'));
  } catch (e) { bad++; console.log('FAIL ' + e.message + '\n' + problems.join('\n')); }
  try { ws && ws.close(); } catch {} proc.kill(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
  console.log(`\n${checks.length - Math.min(bad, checks.length)} of ${checks.length} browser checks passed`); process.exit(bad ? 1 : 0);
})();
