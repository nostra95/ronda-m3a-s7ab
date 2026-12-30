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

// The opening four cards: all different ranks, and not one run of four.
function dealTable(deck) {
  const t = [];
  while (t.length < 4) {
    const c = deck.pop();
    const p = [...t, c].map(x => pos(x.r)).sort((a, b) => a - b);
    const bad = t.some(x => x.r === c.r) || (p.length === 4 && p[3] - p[0] === 3);
    if (bad) deck.splice(randomInt(deck.length + 1), 0, c);
    else t.push(c);
  }
  return t;
}

function newGame(n, target = 41) {
  const g = { n, target, scores: [0, 0], dealer: randomInt(n), moveId: 0, round: 0 };
  startRound(g);
  return g;
}

function startRound(g) {
  if (g.round) g.dealer = (g.dealer + 1) % g.n;
  g.round++;
  g.phase = 'play';
  g.deck = newDeck();
  g.table = dealTable(g.deck);
  g.piles = [0, 0];
  g.lastCap = null;
  g.summary = null;
  g.move = null;
  g.turn = (g.dealer + 1) % g.n;
  dealHands(g);
}

function dealHands(g) {
  g.hands = Array.from({ length: g.n }, () => g.deck.splice(-3));
  g.last = null;   // no caida across two deals
  g.steal = null;
  g.ann = g.hands.map(h => {
    const twin = h.find((c, i) => h.some((d, j) => j !== i && d.r === c.r));
    if (!twin) return null;
    return { type: h.every(c => c.r === twin.r) ? 'tringa' : 'ronda', r: twin.r };
  });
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
  if (g.phase !== 'play') throw new Error('not playing');
  if (g.turn !== seat) throw new Error('not your turn');
  const hand = g.hands[seat];
  const i = hand.findIndex(c => c.id === id);
  if (i < 0) throw new Error('card not in hand');
  const card = hand.splice(i, 1)[0];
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
  if (g.steal && (taken.length || stole)) g.steal.pts = events.reduce((n, e) => n + e.pts, 0);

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

module.exports = { RANKS, newGame, startRound, play, captures, botPick, dealTable, newDeck, settleAnnouncements };
