// EDITABLE PREFLOP CHARTS. This is the only place preflop advice lives.
//
// These are simplified teaching charts for 6-max cash, 100bb deep, written by hand from common
// beginner guidance. They are NOT solver output and are not GTO. Sizes assumed: open to 2.5bb
// (small blind 3bb), 3-bet to about 3x in position or 4x out of position.
//
// Range notation: 77+, 99-66, ATs+ (kicker climbs), A5s-A2s, KQo, AK.
// `raise` and `call` are the clear plays. `mix` hands are close: all named actions are accepted.
// Anything not listed is a fold. A hand may appear only once per chart (tests.html checks this).
PA.def('charts', function (PA) {
  const open = {
    UTG: { raise: '66+, ATs+, A5s-A4s, KTs+, QTs+, JTs, T9s, AJo+, KQo',
      mix: { 'raise/fold': '55, A9s-A6s, A3s, A2s, K9s, 98s, 87s, 76s, ATo, KJo' } },
    HJ: { raise: '55+, A8s+, A5s-A3s, K9s+, QTs+, JTs, T9s, 98s, ATo+, KJo+',
      mix: { 'raise/fold': '44, 33, A7s, A6s, A2s, K8s, Q9s, J9s, 87s, 76s, 65s, KTo, QJo' } },
    CO: { raise: '33+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s, 87s, 76s, 65s, ATo+, KTo+, QJo',
      mix: { 'raise/fold': '22, K7s, K6s, Q8s, J8s, T8s, 97s, 86s, 54s, A9o, A8o, QTo, JTo' } },
    BTN: { raise: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A3o+, K9o+, Q9o+, J9o+, T9o',
      mix: { 'raise/fold': 'Q4s-Q2s, J6s, J5s, T6s, 96s, 85s, 74s, 64s, 53s, 43s, A2o, K8o, K7o, Q8o, J8o, T8o, 98o' } },
    SB: { raise: '22+, A2s+, K4s+, Q7s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, 54s, A4o+, K9o+, QTo+, JTo, T9o',
      mix: { 'raise/fold': 'K3s, K2s, Q6s-Q4s, J6s, T6s, 96s, 75s, 64s, 53s, A3o, A2o, K8o, K7o, Q9o, J9o, 98o' } }
  };

  // Facing one raise and nobody else in: hero_vs_opener. `raise` means 3-bet.
  const vsOpen = {
    HJ_vs_UTG: { raise: 'QQ+, AKs, AKo', call: 'TT-88, AJs, KQs',
      mix: { 'raise/call': 'JJ, AQs', 'raise/fold': 'A5s', 'raise/call/fold': 'AQo', 'call/fold': '77, 66, ATs, KJs, QJs, JTs, T9s' } },
    CO_vs_UTG: { raise: 'QQ+, AKs, AKo', call: 'TT-77, AJs, KQs',
      mix: { 'raise/call': 'JJ, AQs', 'raise/fold': 'A5s', 'raise/call/fold': 'AQo', 'call/fold': '66, 55, ATs, KJs, QJs, JTs, T9s, 98s' } },
    CO_vs_HJ: { raise: 'QQ+, AKs, AKo', call: 'TT-77, AJs, KQs',
      mix: { 'raise/call': 'JJ, AQs', 'raise/fold': 'A5s, A4s', 'raise/call/fold': 'AQo', 'call/fold': '66, 55, ATs, KJs, QJs, JTs, T9s, 98s' } },
    BTN_vs_UTG: { raise: 'QQ+, AKs, AKo', call: 'TT-66, AJs, ATs, KQs, KJs, QJs, JTs, T9s',
      mix: { 'raise/call': 'JJ, AQs', 'raise/fold': 'A5s, A4s', 'raise/call/fold': 'AQo', 'call/fold': '55-22, KTs, QTs, 98s, 87s, 76s' } },
    BTN_vs_HJ: { raise: 'JJ+, AQs+, AKo', call: 'TT-55, AJs, ATs, KQs, KJs, QJs, JTs, T9s, 98s',
      mix: { 'raise/call': 'AQo', 'raise/fold': 'A5s-A3s', 'call/fold': '44-22, KTs, QTs, 87s, 76s, KQo, AJo' } },
    BTN_vs_CO: { raise: 'JJ+, AKs, AQo+', call: '99-44, ATs, KJs, KTs, QJs, QTs, JTs, T9s, 98s',
      mix: { 'raise/call': 'TT, AQs, AJs, KQs, AJo, KQo', 'raise/fold': 'A5s-A2s, K9s', 'call/fold': '33, 22, A9s, Q9s, J9s, 87s, 76s, 65s, ATo, KJo' } },
    SB_vs_UTG: { raise: 'QQ+, AKs, AKo',
      mix: { 'raise/call': 'JJ, TT, AQs, AJs, KQs', 'raise/fold': 'A5s, A4s, KJs, AQo', 'call/fold': '99-66' } },
    SB_vs_HJ: { raise: 'JJ+, AQs+, AKo, KQs',
      mix: { 'raise/call': 'TT, 99, AJs', 'raise/fold': 'A5s, A4s, ATs, KJs, AQo', 'call/fold': '88-66, QJs, JTs' } },
    SB_vs_CO: { raise: 'TT+, AJs+, KQs, AQo+',
      mix: { 'raise/call': '99, 88, ATs, KJs', 'raise/fold': 'A5s-A3s, KTs, QJs, AJo, KQo', 'call/fold': '77-55, JTs, T9s' } },
    SB_vs_BTN: { raise: '99+, ATs+, KJs+, QJs, AJo+, KQo',
      mix: { 'raise/call': '88, 77, JTs', 'raise/fold': 'A9s, A5s-A3s, K9s, KTs, QTs, T9s, ATo, KJo', 'call/fold': '66-22, 98s' } },
    BB_vs_UTG: { raise: 'QQ+, AKs, AKo', call: 'TT-22, AJs-A6s, A3s, A2s, KQs-K9s, QJs-Q9s, JTs, J9s, T9s, T8s, 98s, 97s, 87s, 76s, 65s, 54s, AQo, AJo, KQo',
      mix: { 'raise/call': 'JJ, AQs, A5s, A4s', 'call/fold': 'K8s-K6s, Q8s, J8s, T7s, 86s, 75s, 64s, 53s, ATo, KJo, QJo' } },
    BB_vs_HJ: { raise: 'QQ+, AKs, AKo', call: '99-22, ATs-A6s, A3s, A2s, KJs-K9s, QJs-Q9s, JTs, J9s, T9s, T8s, 98s, 97s, 87s, 86s, 76s, 75s, 65s, 54s, AQo-ATo, KQo, KJo',
      mix: { 'raise/call': 'JJ, TT, AQs, AJs, KQs, A5s, A4s', 'call/fold': 'K8s-K4s, Q8s, J8s, T7s, 96s, 64s, 53s, 43s, A9o, KTo, QJo, QTo, JTo' } },
    BB_vs_CO: { raise: 'QQ+, AKs, AKo', call: '88-22, A9s-A6s, A3s, A2s, KTs-K5s, QJs-Q8s, JTs-J8s, T9s-T7s, 98s-96s, 87s, 86s, 76s, 75s, 65s, 64s, 54s, AJo-A9o, KQo-KTo, QJo, QTo, JTo',
      mix: { 'raise/call': 'JJ-99, AQs-ATs, KQs, KJs, A5s, A4s, AQo', 'call/fold': 'K4s-K2s, Q7s-Q5s, J7s, 85s, 74s, 53s, 43s, A8o-A5o, K9o, Q9o, J9o, T9o' } },
    BB_vs_BTN: { raise: 'JJ+, AKs, AQo+', call: '77-22, A8s-A6s, A2s, K9s-K2s, QTs-Q5s, J9s-J7s, T8s, T7s, 98s-96s, 87s-85s, 76s, 75s, 65s, 64s, 54s, 53s, 43s, ATo-A4o, KJo-K9o, QJo-Q9o, JTo, J9o, T9o, 98o',
      mix: { 'raise/call': 'TT-88, AQs-A9s, KQs, KJs, KTs, QJs, JTs, T9s, A5s-A3s, AJo, KQo', 'call/fold': 'Q4s-Q2s, J6s-J4s, T6s, 95s, 74s, 63s, 52s, A3o, A2o, K8o, K7o, Q8o, J8o, T8o, 87o' } },
    BB_vs_SB: { raise: 'JJ+, AKs, AQo+', call: '77-22, A8s-A6s, K9s-K2s, QTs-Q4s, J9s-J6s, T8s-T6s, 97s, 96s, 87s-85s, 76s-74s, 65s, 64s, 54s, 53s, 43s, ATo-A2o, KJo-K8o, QJo-Q9o, JTo, J9o, T9o, T8o, 98o',
      mix: { 'raise/call': 'TT-88, AQs-A9s, KQs, KJs, KTs, QJs, JTs, T9s, 98s, A5s-A2s, AJo, KQo', 'call/fold': 'Q3s, Q2s, J5s-J2s, T5s, 95s, 63s, 52s, K7o-K5o, Q8o, J8o, 97o, 87o, 76o' } }
  };

  // You opened and one player 3-bet. `ip` = you will have position after the flop, `oop` = you will not.
  // `raise` means 4-bet. Only hands you would have opened belong here.
  const vs3bet = {
    UTG_oop: { raise: 'KK+, AKs', call: 'JJ, TT, AQs', mix: { 'raise/call': 'QQ, AKo', 'raise/fold': 'A5s', 'call/fold': '99, 88, AJs, KQs, AQo' } },
    UTG_ip: { raise: 'KK+, AKs', call: 'JJ-99, AQs, AJs, KQs', mix: { 'raise/call': 'QQ, AKo', 'raise/fold': 'A5s', 'call/fold': '88, 77, ATs, KJs, QJs, JTs, T9s, AQo' } },
    HJ_oop: { raise: 'KK+, AKs', call: 'JJ, TT, AQs', mix: { 'raise/call': 'QQ, AKo', 'raise/fold': 'A5s, A4s', 'call/fold': '99, 88, AJs, KQs, AQo' } },
    HJ_ip: { raise: 'KK+, AKs', call: 'JJ-99, AQs-ATs, KQs, KJs', mix: { 'raise/call': 'QQ, AKo', 'raise/fold': 'A5s, A4s', 'call/fold': '88-66, KTs, QJs, JTs, T9s, 98s, AQo' } },
    CO_oop: { raise: 'KK+, AKs', call: 'TT, 99, AQs, AJs, KQs', mix: { 'raise/call': 'QQ, JJ, AKo', 'raise/fold': 'A5s, A4s', 'call/fold': '88, 77, ATs, KJs, QJs, JTs, AQo' } },
    CO_ip: { raise: 'KK+, AKs', call: 'TT-88, AQs-ATs, KQs, KJs, QJs, JTs, AQo', mix: { 'raise/call': 'QQ, JJ, AKo', 'raise/fold': 'A5s-A3s', 'call/fold': '77-55, KTs, QTs, T9s, 98s, 87s, AJo, KQo' } },
    BTN_ip: { raise: 'KK+, AKs', call: '99-66, AJs, ATs, KQs-KTs, QJs, QTs, JTs, T9s, 98s, AQo', mix: { 'raise/call': 'QQ-TT, AQs, AKo', 'raise/fold': 'A5s-A2s', 'call/fold': '55-22, A9s, K9s, Q9s, J9s, 87s, 76s, 65s, AJo, KQo' } },
    SB_oop: { raise: 'KK+, AKs', call: '99-77, AJs, ATs, KQs, KJs, QJs, JTs, AQo', mix: { 'raise/call': 'QQ-TT, AQs, AKo', 'raise/fold': 'A5s-A3s', 'call/fold': '66-44, A9s, KTs, QTs, T9s, 98s, AJo, KQo' } }
  };

  // ---------- lookup code (no advice below this line) ----------
  const sets = { open, vsOpen, vs3bet }, memo = {};
  // class -> ['raise'] | ['call'] | ['raise','call'] | ... ; missing means fold
  function table(kind, key) {
    const id = kind + ':' + key;
    if (memo[id]) return memo[id];
    const c = sets[kind][key]; if (!c) throw new Error('No chart ' + id);
    const t = {}, put = (text, acts) => { for (const k of PA.engine.classesIn(text || '')) { if (t[k]) throw new Error(`${k} appears twice in chart ${id}`); t[k] = acts; } };
    put(c.raise, ['raise']); put(c.call, ['call']);
    for (const m in c.mix || {}) put(c.mix[m], m.split('/'));
    return memo[id] = t;
  }
  const actions = (kind, key, cls) => table(kind, key)[cls] || ['fold'];
  return { open, vsOpen, vs3bet, sets, table, actions };
});
