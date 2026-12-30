const assert = require('assert');
const G = require('./game');
const c = (r, s = 'oros') => ({ id: s + r, s, r });
function setup(n, table, hands, extra = {}) {
  const g = G.newGame(n);
  return Object.assign(g, { table, hands, turn: 0, scores: [0, 0], piles: [0, 0], last: null, steal: null, ann: Array(n).fill(null) }, extra);
}
const pts = g => g.move.events.map(e => [e.label, e.pts]);

// run capture: 6 takes 6,7,10 and leaves 12
let g = setup(2, [c(6), c(7), c(10), c(12)], [[c(6, 'copas'), c(1)], [c(2), c(3)]]);
G.play(g, 0, 'copas6');
assert.deepEqual(g.table.map(x => x.r), [12]); assert.equal(g.piles[0], 4); assert.deepEqual(g.scores, [0, 0]);
// derba + missa
g = setup(2, [], [[c(5), c(1)], [c(5, 'copas'), c(3)]]);
G.play(g, 0, 'oros5'); G.play(g, 1, 'copas5');
assert.deepEqual(pts(g), [['Derba', 1], ['Missa', 1]]); assert.deepEqual(g.scores, [0, 2]);
// matching an older table card is not a derba
g = setup(2, [c(5), c(9 + 3)], [[c(2), c(1)], [c(5, 'copas'), c(3)]]);
G.play(g, 0, 'oros2'); G.play(g, 1, 'copas5'); assert.deepEqual(pts(g), []);
// 1, 5, 10 in a row, pile moves each time
g = setup(4, [c(12)], ['oros', 'copas', 'espadas', 'bastos'].map(s => [c(4, s), c(1, s)]));
G.play(g, 0, 'oros4'); G.play(g, 1, 'copas4'); G.play(g, 2, 'espadas4'); G.play(g, 3, 'bastos4');
assert.deepEqual(g.scores, [0, 10]); assert.deepEqual(g.piles, [0, 4]);
// two players: whoever dropped the card hits back with its twin, and the first hit counts for nothing
g = setup(2, [c(6), c(12)], [[c(5), c(5, 'bastos'), c(1)], [c(5, 'copas'), c(3), c(2)]]);
G.play(g, 0, 'oros5'); G.play(g, 1, 'copas5');
assert.deepEqual(g.scores, [0, 1]); assert.deepEqual(g.piles, [0, 3]);
G.play(g, 0, 'bastos5');
assert.deepEqual(g.scores, [5, 0]); assert.deepEqual(g.piles, [4, 0]); assert.equal(g.move.undone, 1); assert.deepEqual(g.table.map(x => x.r), [12]);
// the missa that came with the first hit is cancelled too
g = setup(2, [], [[c(5), c(5, 'bastos'), c(1)], [c(5, 'copas'), c(3), c(2)]]);
G.play(g, 0, 'oros5'); G.play(g, 1, 'copas5'); assert.deepEqual(g.scores, [0, 2]);
G.play(g, 0, 'bastos5'); assert.deepEqual(pts(g), [['B khamsa', 5], ['Missa', 1]]); assert.deepEqual(g.scores, [6, 0]);
// too late once another card has been played, and an ordinary capture cannot be answered
g = setup(2, [c(12)], [[c(5), c(1), c(5, 'bastos')], [c(5, 'copas'), c(3), c(2)]]);
G.play(g, 0, 'oros5'); G.play(g, 1, 'copas5'); G.play(g, 0, 'oros1'); G.play(g, 1, 'oros3'); G.play(g, 0, 'bastos5');
assert.deepEqual(g.scores, [0, 1]);
g = setup(2, [c(5), c(12)], [[c(1), c(5, 'bastos')], [c(5, 'copas'), c(3)]]);
G.play(g, 0, 'oros1'); G.play(g, 1, 'copas5'); G.play(g, 0, 'bastos5'); assert.deepEqual(g.scores, [0, 0]); assert.equal(g.move.stole, false);
// announcements
const settle = (n, ann) => { const g = setup(n, [], []); g.ann = ann; const m = { events: [] }; G.settleAnnouncements(g, m); return g.scores; };
const R = r => ({ type: 'ronda', r }), T = r => ({ type: 'tringa', r });
assert.deepEqual(settle(2, [R(3), R(12)]), [0, 2]);
assert.deepEqual(settle(2, [T(1), R(12)]), [6, 0]);
assert.deepEqual(settle(2, [T(1), T(2)]), [0, 10]);
assert.deepEqual(settle(2, [R(7), R(7)]), [1, 1]);
// illegal moves
g = setup(2, [], [[c(5)], [c(6)]]);
assert.throws(() => G.play(g, 1, 'oros6')); assert.throws(() => G.play(g, 0, 'oros6'));
// opening table
for (let i = 0; i < 5000; i++) {
  const d = G.newDeck(), t = G.dealTable(d), p = t.map(x => G.RANKS.indexOf(x.r)).sort((a, b) => a - b);
  assert.equal(new Set(p).size, 4); assert.notEqual(p[3] - p[0], 3); assert.equal(d.length, 36);
}
// full games: 40 cards always accounted for, always a winner
let rounds = 0;
for (let i = 0; i < 2000; i++) {
  const g = G.newGame(i % 2 ? 4 : 2, i % 3 ? 41 : 21);
  let steps = 0;
  while (g.phase !== 'over') {
    assert(++steps < 5000);
    if (g.phase === 'roundEnd') { rounds++; assert.equal(g.piles[0] + g.piles[1], 40); G.startRound(g); continue; }
    assert.equal(new Set(g.table.map(x => x.r)).size, g.table.length);
    G.play(g, g.turn, G.botPick(g, g.turn));
    if (g.phase === 'play') assert.equal(g.deck.length + g.table.length + g.piles[0] + g.piles[1] + g.hands.flat().length, 40);
  }
  assert(g.scores[g.winner] >= g.target);
}
console.log(`ok: rules + 2000 full games, ${rounds} complete rounds`);
