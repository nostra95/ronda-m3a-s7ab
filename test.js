const assert = require('assert');
const G = require('./game');
const c = (r, s = 'oros') => ({ id: s + r, s, r });
function setup(n, table, hands, extra = {}) {
  const g = G.newGame(n);
  return Object.assign(g, { table, hands, turn: 0, scores: [0, 0], piles: [0, 0], last: null, steal: null, ann: Array(n).fill(null), hold: Array(n).fill(null) }, extra);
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
// four cards each on an empty table; four players get 4 + 4 + 2
for (const [n, want] of [[2, [4, 4, 4, 4, 4]], [4, [4, 4, 2]]]) {
  const g = G.newGame(n, 1e6), got = [g.hands[0].length]; assert.equal(g.table.length, 0);
  while (g.phase === 'play') { const d = g.deal; G.play(g, g.turn, G.botPick(g, g.turn)); if (g.deal !== d) { assert(g.hands.every(h => h.length === g.hands[0].length)); got.push(g.hands[0].length); } }
  assert.deepEqual(got, want);
}
// what may be declared
assert.equal(G.holding([c(1), c(2), c(3), c(4)]), null);
assert.deepEqual(G.holding([c(1), c(1, 'copas'), c(7), c(7, 'copas')]), { ronda: 7 });
assert.deepEqual(G.holding([c(12), c(5), c(5, 'copas'), c(5, 'bastos')]), { ronda: 5, tringa: 5 });
// it counts only when declared, before the first card, and never more than what is held
const deal = say => {
  const g = setup(2, [c(12)], [[c(5), c(5, 'copas')], [c(1), c(3)]], { deck: [], lastCap: 0 }); g.hold = g.hands.map(G.holding);
  say(g); G.play(g, 0, 'oros5'); assert.throws(() => G.declare(g, 0, 'ronda')); G.play(g, 1, 'oros1'); G.play(g, 0, 'copas5'); G.play(g, 1, 'oros3'); return g;
};
assert.deepEqual(deal(() => {}).scores, [5, 0]); // the 5 of the last to take, nothing for the ronda
assert.deepEqual(deal(g => G.declare(g, 0, 'ronda')).scores, [6, 0]);
deal(g => { assert.throws(() => G.declare(g, 0, 'tringa')); assert.throws(() => G.declare(g, 1, 'ronda')); assert.throws(() => G.declare(g, 0, 'constructor')); });
// who hit whom, for the last report
{ const g = setup(2, [c(6), c(12)], [[c(5), c(5, 'bastos'), c(1)], [c(5, 'copas'), c(3), c(2)]]); G.play(g, 0, 'oros5'); G.play(g, 1, 'copas5'); G.play(g, 0, 'bastos5');
  assert.deepEqual(g.tally.map(t => [t.derba, t.rje3, t.taken]), [[0, 1, 1], [1, 0, 1]]); }
// the messages at 20 and at 21 or more, once each
{ // the very last card, always the dealer's: taking with a 12 is +5, with a 1 it is +5 for the others
  const end = (r, table, n = 2, deck = []) => { const h = Array.from({ length: n }, () => []); h[n - 1] = [c(r)]; const g = setup(n, table, h, { deck, turn: n - 1, dealer: n - 1, from: [0, 0], piles: [20, 18] }); G.play(g, n - 1, 'oros' + r); return g; };
  let g = end(12, [c(12, 'copas')]); assert.deepEqual(pts(g), [['Akhir 12', 5]]); assert.deepEqual(g.scores, [0, 5]); assert.equal(g.won, 1);
  g = end(1, [c(1, 'copas')]); assert.deepEqual(g.scores, [5, 0]); assert.equal(g.move.events[0].team, 0);
  g = end(12, [c(12, 'copas')], 4); assert.deepEqual(g.scores, [0, 5]);
  assert.deepEqual(end(12, [c(3)]).scores, [0, 0]); assert.deepEqual(end(1, [c(3)]).scores, [0, 0]); // nothing taken
  assert.deepEqual(end(7, [c(7, 'copas')]).scores, [0, 0]);
  const late = (by, n = 2) => { const h = Array.from({ length: n }, () => []); h[n - 1] = [c(3)]; const g = setup(n, [c(6)], h, { deck: [], turn: n - 1, dealer: n - 1, from: [0, 0], piles: [20, 18], lastCap: by }); G.play(g, n - 1, 'oros3'); return g; };
  g = late(0); assert.deepEqual(pts(g)[0], ['Akhir kla', 5]); assert.equal(g.move.events[0].team, 0); assert.equal(g.scores[1], 0); // the others took last
  assert(!late(1).move.events.some(e => e.label.startsWith('Akhir'))); assert(!late(null).move.events.some(e => e.label.startsWith('Akhir')));
  g = late(0, 4); assert.equal(g.move.events[0].team, 0); assert(!late(1, 4).move.events.some(e => e.label.startsWith('Akhir'))); // the partner took last
  const more = end(12, [c(12, 'copas')], 2, G.newDeck().slice(0, 8)); assert(!more.move.events.some(e => e.label === 'Akhir 12')); // not the last deal
}
{ // each hand of 40 cards has a winner; what is received counts even when not declared
  const g = setup(2, [], [[c(5)], [c(6)]], { deck: [], from: [3, 9], scores: [6, 10], piles: [23, 17], lastCap: 0 });
  G.play(g, 0, 'oros5'); G.play(g, 1, 'oros6'); assert.equal(g.phase, 'roundEnd'); assert.equal(g.won, 0); assert.deepEqual(g.wins, [1, 0]);
  G.startRound(g); assert.deepEqual([g.wins, g.won, g.from], [[1, 0], null, g.scores]);
  const h = G.newGame(4); h.hold.forEach((x, i) => { assert.equal(h.tally[i].tringa, x?.tringa ? 1 : 0); assert.equal(h.tally[i].ronda, x && !x.tringa ? 1 : 0); });
}
const at = (score, target = 41) => { const g = setup(2, [], [[c(5), c(1)], [c(5, 'copas'), c(3)]], { scores: [0, score], target }); G.play(g, 0, 'oros5'); G.play(g, 1, 'copas5'); return g.move.marks; };
assert.deepEqual(at(18), [{ seat: 1, kind: 'sghira' }]); assert.deepEqual(at(19), [{ seat: 1, kind: 'kbira' }]);
assert.deepEqual(at(20), [{ seat: 1, kind: 'kbira' }]); assert.deepEqual(at(10), []); assert.deepEqual(at(19, 21), [{ seat: 1, kind: 'kbira' }]);
// full games: 40 cards always accounted for, always a winner
let rounds = 0;
for (let i = 0; i < 2000; i++) {
  const g = G.newGame(i % 2 ? 4 : 2, i % 3 ? 41 : 21);
  let steps = 0;
  while (g.phase !== 'over') {
    assert(++steps < 5000);
    if (g.phase === 'roundEnd') { rounds++; assert.equal(g.piles[0] + g.piles[1], 40); G.startRound(g); continue; }
    const h = g.hold[g.turn]; if (h && steps % 3) G.declare(g, g.turn, h.tringa ? 'tringa' : 'ronda');
    assert.equal(new Set(g.table.map(x => x.r)).size, g.table.length);
    G.play(g, g.turn, G.botPick(g, g.turn));
    if (g.phase === 'play') assert.equal(g.deck.length + g.table.length + g.piles[0] + g.piles[1] + g.hands.flat().length, 40);
  }
  assert(g.scores[g.winner] >= g.target); { const last = g.move.events.filter(e => e.label.startsWith('Akhir')); assert(last.length < 2); if (last.length) assert.equal(g.move.seat, g.dealer); } assert(g.told[g.winner].kbira); assert(g.wins[0] + g.wins[1] <= g.round && g.wins[0] + g.wins[1] > 0);
}
console.log(`ok: rules + 2000 full games, ${rounds} complete rounds`);

// accounts: the code sent to the inbox, and nothing else, opens a session
(async () => {
  const A = require('./auth'); let t = 1e9, box = [], broken = false;
  const make = o => A.makeCodes({ mail: async (to, code) => { if (broken) throw new Error('down'); box.push({ to, code }); }, now: () => t, ...o });
  const no = (f, code) => assert.rejects(async () => f(), e => e.code === code);
  assert.equal(A.inbox(' A.b+x@Gmail.com '), 'ab@gmail.com');
  for (const bad of ['', null, 'a@yahoo.com', 'a@gmail.com.evil.com', 'a@gmail.com\nBcc: b@gmail.com', '+x@gmail.com', 'a b@gmail.com']) assert.equal(A.inbox(bad), null);
  let c = make(); await no(() => c.ask('a@yahoo.com', 'i'), 400);
  await c.ask('a.b@gmail.com', 'i'); assert.match(box[0].code, /^\d{6}$/); assert.equal(box[0].to, 'a.b@gmail.com');
  await no(() => c.ask('ab@gmail.com', 'i'), 429);
  const wrong = box[0].code === '000000' ? '000001' : '000000';
  await no(() => c.confirm('ab@gmail.com', wrong), 400); await no(() => c.confirm('other@gmail.com', box[0].code), 410);
  const s = c.confirm('ab@gmail.com', box[0].code); assert(A.who(s)); await no(() => c.confirm('ab@gmail.com', box[0].code), 410); // once only
  t += 61e3; await c.ask('ab@gmail.com', 'i'); t += 11 * 60e3; await no(() => c.confirm('ab@gmail.com', box.at(-1).code), 410); // too old
  await c.ask('ab@gmail.com', 'i'); for (let i = 0; i < 5; i++) await no(() => c.confirm('ab@gmail.com', 'x'), 400); await no(() => c.confirm('ab@gmail.com', box.at(-1).code), 410); // guessing
  c = make(); for (let i = 0; i < 10; i++) await c.ask(`u${i}@gmail.com`, 'one'); await no(() => c.ask('z@gmail.com', 'one'), 429); await c.ask('z@gmail.com', 'two');
  c = make({ daily: 2 }); await c.ask('a@gmail.com', 1); await c.ask('b@gmail.com', 2); await no(() => c.ask('c@gmail.com', 3), 429);
  c = make(); broken = true; const err = console.error; console.error = () => {}; await no(() => c.ask('a@gmail.com', 'i'), 502); console.error = err; broken = false; await c.ask('a@gmail.com', 'i'); // may retry at once
  assert.equal(A.who(s), A.who(A.session('ab@gmail.com'))); assert.notEqual(A.who(s), A.who(A.session('x')));
  assert.equal(A.who(s.slice(0, -2) + '..'), null); assert.equal(A.who('e30.x'), null); assert.equal(A.who(A.session('1', 0)), null); assert.equal(A.who(), null);
  // results: kept by mail.gs, run here with stand-ins for Google's services
  const vm = require('vm'), props = {}, { makeStats, points } = require('./stats');
  const gs = vm.createContext({ ContentService: { createTextOutput: t => t }, MailApp: { sendEmail: m => box.push(m) }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, PropertiesService: { getScriptProperties: () => ({ getProperties: () => ({ ...props }), setProperties: o => Object.assign(props, o), getProperty: k => props[k] ?? null, setProperty: (k, v) => props[k] = v }) } });
  vm.runInContext(require('fs').readFileSync(__dirname + '/mail.gs', 'utf8'), gs);
  const ask = o => gs.doPost({ postData: { contents: JSON.stringify(o) } });
  assert.equal(ask({ to: 'a@gmail.com', code: '123456' }), 'ok'); assert.equal(ask({ to: 'a@x.com', code: '123456' }), 'no'); assert.throws(() => ask({ op: 'get', id: 'x' }));
  let down = 0; const call = async o => { if (down-- > 0) throw new Error('down'); return JSON.parse(ask(o)); };
  const id = A.who(s), st = makeStats({ call, delays: [0, 1, 1] });
  assert.deepEqual({ ...await st.get(id) }, { w: 0, l: 0, pts: 0, last: [] });
  for (let i = 0; i < 12; i++) await st.add(id, ['k' + i, i, i % 3 ? 1 : 0, 41, 20, 'x', '', i % 3 ? 20 : 0]);
  await st.add(id, ['k11', 11, 1, 41, 20, 'x', '', 20]); // sent twice, counted once
  down = 2; const end = await st.add(id, ['k12', 12, 1, 41, 20, 'x', '', 20]);
  assert.deepEqual([end.w, end.l, end.pts, end.last.length, end.last[0][0]], [9, 4, 180, 10, 'k12']);
  assert.deepEqual(await makeStats({ call }).get(id), end); // still there after a restart
  await assert.rejects(makeStats({ call: async () => { throw new Error('no'); }, delays: [0, 1] }).add(id, []));
  assert.deepEqual([points(false, true, 41), points(true, true, 41), points(true, true, 21), points(true, false, 41)], [0, 20, 10, 5]);
  // friends
  const { makeSocial } = require('./social'), f = () => makeSocial({ call, pause: 0, retry: 1 }), [p, q, r] = ['1', '2', '3'].map(x => x.repeat(20)); let so = f();
  await so.up(); so.touch(p, { n: 'Anas', av: 1 }); so.touch(q, { n: 'أنَس', av: 2 }); so.touch(r, { n: 'Sara', av: 3 });
  assert.deepEqual(so.search(p, 'an'), []); assert.deepEqual(so.search(p, 'انس'), [q]); assert.deepEqual(so.search(q, 'AN'), [p]); assert.deepEqual(so.search(p, ' '), []);
  assert.equal(so.ask(p, q), false); assert.equal(so.ask(p, q), false); assert.equal(so.users.get(q).rq.length, 1); assert.equal(so.rel(p, q), 'asked'); assert.equal(so.rel(q, p), 'asked-me');
  assert.throws(() => so.accept(p, q)); assert.throws(() => so.accept(r, p)); so.accept(q, p); assert.equal(so.rel(p, q), 'friend'); assert.throws(() => so.ask(p, q)); assert.throws(() => so.ask(p, p));
  so.ask(p, r); assert.equal(so.ask(r, p), true); so.ask(q, r); so.refuse(r, q); assert.equal(so.rel(q, r), 'none'); assert.throws(() => so.ask(p, 'f'.repeat(20)));
  down = 1; so.touch(r, { p: 70 }); const err2 = console.error; console.error = () => {}; await so.idle(); console.error = err2;
  so = f(); await so.up(); assert.equal(so.rel(p, q), 'friend'); assert.equal(so.users.get(r).p, 70); so.remove(p, q); assert.equal(so.rel(q, p), 'none'); await so.idle();
  assert.throws(() => ask({ op: 'save', items: { 'x y': '1' } })); assert(!('u:' in JSON.parse(ask({ op: 'all', prefix: 'u:' })))); assert.equal(Object.keys(JSON.parse(ask({ op: 'all', prefix: 'u:' }))).length, 3);
  console.log('ok: accounts, results, friends');
})().catch(e => { console.error(e); process.exit(1); });
