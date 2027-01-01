// Ronda rules. No network code here, so it can be tested alone.
const { randomInt } = require('crypto');
const RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const SUITS = ['oros', 'copas', 'espadas', 'bastos'];
const pos = r => RANKS.indexOf(r);

function newDeck() {
  const d = SUITS.flatMap(s => RANKS.map(r => ({ id: s + r, s, r })));
  for (let i = d.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function newGame(n, target = 41) {
  const g = { n, target, scores: [0, 0], wins: [0, 0], dealer: randomInt(n), moveId: 0, deal: 0, round: 0, told: [{}, {}],
    tally: Array.from({ length: n }, () => ({ derba: 0, taken: 0, rje3: 0, missa: 0, ronda: 0, tringa: 0 })) };
  startRound(g);
  return g;
}

function startRound(g) {
  if (g.round) g.dealer = (g.dealer + 1) % g.n;
  g.round++;
  g.phase = 'play';
  g.from = g.scores.slice();
  g.won = null;
  g.deck = newDeck();
  g.table = [];
  g.piles = [0, 0];
  g.lastCap = null;
  g.summary = null;
  g.move = null;
  g.turn = (g.dealer + 1) % g.n;
  dealHands(g);
}

// Four cards each and an empty table. With four players the last deal has only two each (4 + 4 + 2).
function dealHands(g) {
  const each = Math.min(4, g.deck.length / g.n);
  g.hands = Array.from({ length: g.n }, () => g.deck.splice(-each));
  g.deal++;
  g.untouched = true; // nobody has played since the deal
  g.last = null;   // no caida across two deals
  g.steal = null;
  g.ann = Array(g.n).fill(null);   // what each player declared, seen by all
  g.hold = g.hands.map(holding);   // what each player may declare, private
  g.hold.forEach((h, i) => { if (h) g.tally[i][h.tringa ? 'tringa' : 'ronda']++; }); // received, declared or not
}

// The strongest pair, and the triple if there is one: { ronda: rank, tringa: rank }.
function holding(h) {
  const best = n => Math.max(0, ...h.map(c => c.r).filter((r, _, all) => all.filter(x => x === r).length >= n));
  const tringa = best(3), ronda = tringa || best(2);
  return ronda ? { ronda, ...(tringa && { tringa }) } : null;
}

// Counts only if said before playing the first card of the deal.
function declare(g, seat, type) {
  const h = g.hold[seat];
  if (g.phase !== 'play' || !h || !['ronda', 'tringa'].includes(type) || !h[type]) throw new Error('nothing to declare');
  g.ann[seat] = { type, r: h[type] };
  g.hold[seat] = null;
}

function add(g, team, pts, label, events) {
  if (!pts || g.phase === 'over') return;
  g.scores[team] += pts;
  events.push({ team, pts, label });
}

function checkWin(g) {
  const [a, b] = g.scores;
  if (Math.max(a, b) < g.target || a === b) return false;
  g.phase = 'over';
  g.winner = a > b ? 0 : 1;
  return true;
}

// What a rank would take: the equal card, then the run going up from it.
function captures(table, r) {
  const out = [];
  for (let p = pos(r); p < RANKS.length; p++) {
    const c = table.find(x => x.r === RANKS[p]);
    if (!c) break;
    out.push(c);
  }
  return out;
}

function play(g, seat, id) {
  const was = g.scores.slice(), move = playCard(g, seat, id);
  move.marks = [];
  if (g.phase !== 'play') closeHand(g);
  g.scores.forEach((now, team) => {
    const kind = now >= 21 ? 'kbira' : now === 20 ? 'sghira' : null;
    if (!kind || now <= was[team] || g.told[team][kind] || g.told[team].kbira) return;
    g.told[team][kind] = true;
    // the player who made the points: who played, else who declared, else the partner
    const by = seat % 2 === team ? seat : move.shown.find(a => a.seat % 2 === team)?.seat ?? (seat + 1) % g.n;
    move.marks.push({ seat: by, kind });
  });
  return move;
}

// Who won these 40 cards: the most points made since they were dealt, then the most cards. Equal on both: nobody.
function closeHand(g) {
  const [a, b] = [0, 1].map(t => (g.scores[t] - g.from[t]) * 100 + g.piles[t]);
  g.won = a === b ? null : a > b ? 0 : 1;
  if (g.won !== null) g.wins[g.won]++;
}

function playCard(g, seat, id) {
  if (g.phase !== 'play') throw new Error('not playing');
  if (g.turn !== seat) throw new Error('not your turn');
  const hand = g.hands[seat];
  const i = hand.findIndex(c => c.id === id);
  if (i < 0) throw new Error('card not in hand');
  const card = hand.splice(i, 1)[0];
  g.hold[seat] = null; // too late to declare
  g.untouched = false;
  const team = seat % 2;
  const before = g.table.slice();
  const events = [];
  const finalCard = !g.deck.length && g.hands.every(h => !h.length);
  const taken = captures(g.table, card.r);
  let stole = false, undone = 0;

  if (taken.length) {
    const caida = g.last === card.r;
    g.table = g.table.filter(c => !taken.includes(c));
    g.piles[team] += taken.length + 1;
    g.lastCap = team;
    g.steal = caida ? { r: card.r, level: 1, count: taken.length + 1, team, pts: 0 } : null;
    if (caida) add(g, team, 1, 'Derba', events);
    g.last = null;
  } else if (g.steal && g.steal.r === card.r) {
    // Third, then fourth equal card in a row hits back: takes all those cards,
    // and the points of the hit it answers are cancelled.
    const s = g.steal;
    stole = true;
    undone = s.pts;
    g.scores[s.team] -= undone;
    g.piles[s.team] -= s.count;
    g.piles[team] += s.count + 1;
    g.lastCap = team;
    add(g, team, s.level === 1 ? 5 : 10, s.level === 1 ? 'B khamsa' : 'B 3achra', events);
    g.steal = { r: card.r, level: s.level + 1, count: s.count + 1, team, pts: 0 };
    g.last = null;
  } else {
    g.table.push(card);
    g.last = card.r;
    g.steal = null;
  }
  if ((taken.length || stole) && !g.table.length && !finalCard) add(g, team, 1, 'Missa', events);
  // The dealer always plays the last card of the 40: taking with a 12 earns them 5, taking with a 1 gives 5 to the others.
  if (finalCard && (taken.length || stole)) {
    if (card.r === 12) add(g, team, 5, 'Akhir 12', events);
    if (card.r === 1) add(g, 1 - team, 5, 'Akhir 1', events);
  } else if (finalCard && g.lastCap === 1 - team) add(g, 1 - team, 5, 'Akhir kla', events); // the others were the last to take
  if (g.steal && (taken.length || stole)) g.steal.pts = events.reduce((n, e) => n + e.pts, 0);

  const mine = g.tally[seat], hit = events.some(e => e.label === 'Derba'); // who hit whom: always the player just before
  if (hit) mine.derba++;
  if (stole) mine.rje3++;
  if (hit || stole) g.tally[(seat - 1 + g.n) % g.n].taken++;
  if (events.some(e => e.label === 'Missa')) mine.missa++;
  g.move = { id: ++g.moveId, seat, card, before, taken: taken.map(c => c.id), stole, undone, events, shown: [], luck: randomInt(1e6) };
  g.turn = (seat + 1) % g.n;
  if (checkWin(g)) return g.move;

  if (g.hands.every(h => !h.length)) {
    settleAnnouncements(g, g.move);
    if (checkWin(g)) return g.move;
    if (g.deck.length) dealHands(g);
    else endRound(g);
  }
  return g.move;
}

const strength = a => (a.type === 'tringa' ? 100 : 0) + pos(a.r);

function settleAnnouncements(g, move) {
  const all = g.ann.map((a, seat) => a && { ...a, seat }).filter(Boolean);
  if (!all.length) return;
  move.shown = all;
  const total = all.reduce((s, a) => s + (a.type === 'tringa' ? 5 : 1), 0);
  const top = Math.max(...all.map(strength));
  const teams = [...new Set(all.filter(a => strength(a) === top).map(a => a.seat % 2))];
  const label = all.some(a => a.type === 'tringa') ? 'Tringa' : 'Ronda';
  for (const t of teams) add(g, t, Math.floor(total / teams.length), label, move.events);
}

function endRound(g) {
  const left = g.table.length;
  const to = g.lastCap ?? g.dealer % 2;
  g.piles[to] += left;
  g.table = [];
  const bonus = g.piles.map(c => Math.max(0, c - 20));
  g.summary = { piles: g.piles.slice(), bonus, left, to };
  bonus.forEach((b, t) => add(g, t, b, 'Lwra9', g.move.events));
  if (!checkWin(g)) g.phase = 'roundEnd';
}

// Uses only what a person in that seat could see.
function botPick(g, seat) {
  let best = null, bestScore = -Infinity;
  for (const c of g.hands[seat]) {
    const t = captures(g.table, c.r);
    let s;
    if (t.length) {
      s = 10 + t.length * 2 + (g.last === c.r ? 8 : 0) + (t.length === g.table.length ? 8 : 0);
    } else if (g.steal && g.steal.r === c.r) s = 60;
    else {
      // Safer to leave a rank whose twin is also in this hand.
      s = g.hands[seat].filter(x => x.r === c.r).length * 2 - (g.table.length ? 0 : 1);
      const next = RANKS[pos(c.r) + 1], prev = RANKS[pos(c.r) - 1];
      if (g.table.some(x => x.r === next)) s -= 2;
      if (g.table.some(x => x.r === prev)) s -= 2;
    }
    s += randomInt(100) / 100;
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return best.id;
}

module.exports = { RANKS, newGame, startRound, play, captures, botPick, declare, holding, newDeck, settleAnnouncements };
