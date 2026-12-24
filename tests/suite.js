// Shared by tests.html and tests/run.js. Expected values come from published tables,
// hand calculation, or a separately written naive evaluator, never from the app's own output.
(function () {
  const groups = [];
  const group = (name, fn) => groups.push({ name, fn });
  function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
  function eq(got, want, msg) { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${msg || 'mismatch'}: expected ${b}, got ${a}`); }
  function near(got, want, tol, msg) { if (!(Math.abs(got - want) <= tol)) throw new Error(`${msg || 'mismatch'}: expected ${want} ± ${tol}, got ${got}`); }
  function throws(fn, msg) { let t = false; try { fn(); } catch { t = true; } assert(t, msg || 'expected an error'); }
  globalThis.PATests = { groups, group, assert, eq, near, throws };
})();
