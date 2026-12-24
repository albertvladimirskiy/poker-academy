// No-Limit Hold'em table rules. Chips are whole numbers: small blind 1, big blind 2, so 1 chip = 0.5bb.
// A hand is fully described by { stacks, button, deck, actions }, which makes replay and testing exact.
PA.def('game', function (PA) {
  const E = PA.engine, SB = 1, BB = 2, STREETS = ['preflop', 'flop', 'turn', 'river'];

  // Split `totals` (chips each player put in) into main and side pots and pay the best hands.
  // score[i] is only read for players who have not folded. `first` = seat that gets odd chips first.
  function settle(totals, folded, score, first = 0) {
    const n = totals.length, won = Array(n).fill(0), pots = [], t = totals.slice();
    const order = t.map((x, i) => i).sort((a, b) => t[b] - t[a]);
    const extra = t[order[0]] - t[order[1]]; let refund = null;
    if (extra > 0) { t[order[0]] -= extra; won[order[0]] += extra; refund = { seat: order[0], amount: extra }; } // nobody matched it
    const inHand = t.map((_, i) => i).filter(i => !folded[i]);
    const levels = [...new Set(inHand.map(i => t[i]))].filter(x => x > 0).sort((a, b) => a - b);
    let prev = 0;
    levels.forEach((lv, k) => {
      const cap = k === levels.length - 1 ? Infinity : lv; // folded chips above the last level stay in the last pot
      const amount = t.reduce((s, x) => s + Math.min(x, cap) - Math.min(x, prev), 0), eligible = inHand.filter(i => t[i] >= lv);
      prev = lv; if (!amount) return;
      const best = eligible.length > 1 ? Math.max(...eligible.map(i => score[i])) : 0;
      const winners = eligible.length > 1 ? eligible.filter(i => score[i] === best) : eligible;
      const each = Math.floor(amount / winners.length); let odd = amount - each * winners.length;
      winners.slice().sort((a, b) => (a - first + n) % n - (b - first + n) % n).forEach(i => { won[i] += each + (odd-- > 0 ? 1 : 0); });
      pots.push({ amount, eligible, winners });
    });
    return { won, pots, refund };
  }

  class Hand {
    constructor({ stacks, button, deck }) {
      const n = this.n = stacks.length;
      if (n < 2 || n > 6 || !stacks.every(s => Number.isInteger(s) && s > 0 && s < 1e7)) throw new Error('Bad stacks');
      if (!Number.isInteger(button) || button < 0 || button >= n) throw new Error('Bad button');
      if (deck.length < 2 * n + 5 || new Set(deck).size !== deck.length || !deck.every(c => Number.isInteger(c) && c >= 0 && c < 52)) throw new Error('Bad deck');
      this.start = stacks.slice(); this.stacks = stacks.slice(); this.button = button; this.deck = deck.slice(0, 2 * n + 5);
      this.hole = stacks.map((_, i) => [deck[2 * i], deck[2 * i + 1]]); this.runout = deck.slice(2 * n, 2 * n + 5);
      this.board = []; this.street = 0; this.bet = Array(n).fill(0); this.total = Array(n).fill(0); this.folded = Array(n).fill(false);
      this.acted = Array(n).fill(null); // bet level each player last acted at this street; null = not yet
      this.level = BB; this.lastRaise = BB; this.raises = 0; this.actions = []; this.done = false; this.result = null;
      this.sb = n === 2 ? button : (button + 1) % n; this.bb = (this.sb + 1) % n;
      this.pay(this.sb, Math.min(SB, this.stacks[this.sb])); this.pay(this.bb, Math.min(BB, this.stacks[this.bb]));
      this.toAct = this.bb; this.advance();
    }
    pay(i, x) { this.stacks[i] -= x; this.bet[i] += x; this.total[i] += x; }
    get pot() { return this.total.reduce((a, b) => a + b, 0); }
    alive() { return this.folded.map((f, i) => i).filter(i => !this.folded[i]); }
    pos(i) { // seat name for any table size
      const d = (i - this.button + this.n) % this.n;
      if (this.n === 2) return d === 0 ? 'BTN' : 'BB';
      return d < 3 ? ['BTN', 'SB', 'BB'][d] : ['UTG', 'HJ', 'CO'].slice(6 - this.n)[d - 3];
    }
    // Does seat i still owe a decision this street?
    owes(i) {
      if (this.folded[i] || this.stacks[i] === 0) return false;
      const others = this.alive().filter(j => j !== i), most = Math.max(...others.map(j => this.bet[j]));
      if (others.every(j => this.stacks[j] === 0) && this.bet[i] >= most) return false; // nobody left to bet against
      return this.acted[i] === null || this.bet[i] < this.level;
    }
    order() { const f = this.street === 0 ? this.bb : this.button; return Array.from({ length: this.n }, (_, k) => (f + 1 + k) % this.n); }
    legal(i = this.toAct) {
      const owe = Math.min(this.level - this.bet[i], this.stacks[i]), all = this.bet[i] + this.stacks[i];
      const open = this.acted[i] === null || this.level - this.acted[i] >= this.lastRaise; // a short all-in does not reopen the betting
      const canRaise = open && all > this.level && this.alive().some(j => j !== i && this.stacks[j] > 0);
      return { canCheck: owe === 0, canFold: owe > 0, call: owe, canRaise, minTo: Math.min(this.level + this.lastRaise, all), maxTo: all };
    }
    act({ type, to }) {
      if (this.done) throw new Error('Hand is over');
      const i = this.toAct, L = this.legal(i);
      if (type === 'fold') { if (!L.canFold) throw new Error('Cannot fold when checking is free'); this.folded[i] = true; }
      else if (type === 'check') { if (!L.canCheck) throw new Error('Cannot check facing a bet'); }
      else if (type === 'call') { if (!L.call) throw new Error('Nothing to call'); this.pay(i, L.call); }
      else if (type === 'raise') {
        if (!L.canRaise) throw new Error('Raise not allowed');
        if (!Number.isInteger(to) || to < L.minTo || to > L.maxTo) throw new Error(`Raise must be ${L.minTo} to ${L.maxTo}, got ${to}`);
        this.pay(i, to - this.bet[i]);
        this.lastRaise = Math.max(this.lastRaise, to - this.level); this.level = to; this.raises++;
      } else throw new Error('Unknown action ' + type);
      this.acted[i] = this.level;
      this.actions.push(type === 'raise' ? { type, to } : { type });
      this.advance();
    }
    advance() {
      if (this.alive().length === 1) return this.finish();
      for (let k = 1; k <= this.n; k++) { const j = (this.toAct + k) % this.n; if (this.owes(j)) { this.toAct = j; return; } }
      if (this.street === 3) return this.finish();
      this.street++; this.board = this.runout.slice(0, this.street + 2);
      this.bet.fill(0); this.acted.fill(null); this.level = 0; this.lastRaise = BB; this.raises = 0; this.toAct = this.button;
      this.advance();
    }
    finish() {
      const alive = this.alive(), show = alive.length > 1;
      const score = this.hole.map((h, i) => show && !this.folded[i] ? E.evaluate(h, this.board) : 0);
      const r = settle(this.total, this.folded, score, (this.button + 1) % this.n);
      r.won.forEach((x, i) => this.stacks[i] += x);
      this.done = true; this.toAct = -1; this.result = { ...r, showdown: show, score, net: this.stacks.map((s, i) => s - this.start[i]) };
    }
  }
  // real = a hand you entered yourself (other players' cards are fillers); stop = how many actions really happened.
  const pack = h => ({ ...(h.real ? { real: 1 } : {}), ...(h.real && Number.isInteger(h.stop) ? { stop: h.stop } : {}), stacks: h.stacks.map(Number), button: h.button, deck: h.deck.map(Number), styles: h.styles.map(String), hero: h.hero, actions: h.actions.map(a => a.type === 'raise' ? { type: 'raise', to: a.to } : { type: String(a.type) }) });
  // Rebuild a saved hand up to `upto` actions.
  function replay(h, upto = Infinity) {
    if (!Array.isArray(h.styles) || h.styles.length !== h.stacks.length || !h.styles.every((s, i) => i === h.hero || (PA.bots && Object.hasOwn(PA.bots.STYLES, s))) || !Number.isInteger(h.hero) || !(h.hero >= 0 && h.hero < h.stacks.length)) throw new Error('Bad hand');
    const g = new Hand(h); for (const a of h.actions.slice(0, upto)) g.act(a); return g;
  }
  return { Hand, settle, replay, pack, SB, BB, STREETS };
});
