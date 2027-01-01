// Ronda server: rooms, private hands, live updates (SSE). No dependencies.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { randomInt, randomBytes, createHash } = require('crypto');
const G = require('./game'), A = require('./auth'), { makeStats, points, send: store } = require('./stats'), { makeSocial } = require('./social');

const PORT = process.env.PORT || 3000;
const codes = A.makeCodes(), stats = makeStats(), social = makeSocial({ call: store });
const TURN = 30000;
const PAGE = path.join(__dirname, 'public', 'index.html');
const ART = Object.fromEntries([['/cards.webp', 'image/webp'], ['/home.svg', 'image/svg+xml'], ['/moul.webp', 'image/webp']].map(([p, type]) => {
  const body = fs.readFileSync(path.join(__dirname, 'public', p));
  return [p, { body, type, tag: `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"` }];
}));
const SOUNDS = path.join(__dirname, 'public', 'sounds'), KINDS = ['derba', 'rje3', 'missa', 'ronda', 'tringa', 'sghira', 'kbira'];
const AUDIO = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
// Any audio file dropped in public/sounds/<kind>/ is used, no code to change.
const listSounds = kind => { try { return fs.readdirSync(path.join(SOUNDS, kind)).filter(f => !f.startsWith('.') && AUDIO[path.extname(f).toLowerCase()]).sort(); } catch { return []; } };
const rooms = new Map();
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BOTS = [['حميدة', 0], ['فاطنة', 5], ['الحاج', 6]];
const EMOTES = ['تبارك الله!', 'زوينة!', 'هههههه', 'زرب شوية', 'ما تقلقش', 'بصحتك'];

const lan = () => Object.values(os.networkInterfaces()).flat()
  .find(i => i && i.family === 'IPv4' && !i.internal)?.address;
const fail = (msg, code = 400) => Object.assign(new Error(msg), { code });
// A message typed by a player: one line, no invisible direction tricks (the joiner inside emoji stays).
const cleanText = s => [...String(s ?? '').slice(0, 400).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/(\p{M}{4})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, 80).join('');
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14) || 'لاعب';

const STYLES = 4;
const styleOf = n => Number.isInteger(n) && n >= 0 && n < STYLES ? n : 0;
function makeRoom(size, target, style) {
  if (rooms.size >= 2000) throw fail('السيرفر عامر، عاود من بعد', 503);
  let code;
  do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const room = { code, size, target, style: styleOf(style), seats: Array(size).fill(null), host: null, game: null, timer: null, touched: Date.now(), deadline: null };
  rooms.set(code, room);
  return room;
}
const pics = new Map(); // small photos of the players seated now
function takePic(s) {
  if (typeof s !== 'string' || s.length > 18000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s)) return null;
  const body = Buffer.from(s.slice(23), 'base64');
  if (body[0] !== 0xff || body[1] !== 0xd8 || body[2] !== 0xff) return null;
  const id = randomBytes(12).toString('hex');
  pics.set(id, body);
  return id;
}
const signedIn = b => { if (A.on && !A.who(b.session)) throw fail('أكد الجيميل ديالك هو اللول', 401); };
const human = b => ({ id: A.on ? A.who(b.session) : null, pts: null, pic: takePic(b.pic), name: cleanName(b.name), av: Number.isInteger(b.av) && b.av >= 0 && b.av < 8 ? b.av : 0, token: randomBytes(18).toString('base64url'), streams: new Set(), bot: false });
const bot = i => ({ name: BOTS[i % BOTS.length][0], av: BOTS[i % BOTS.length][1], bot: true, streams: new Set() });
const online = p => p.bot || p.streams.size > 0;
const anyOnline = r => r.seats.some(p => p && !p.bot && p.streams.size);

function view(room, seat) {
  const g = room.game;
  const v = {
    code: room.code, size: room.size, target: room.target, style: room.style, you: seat, host: room.host, phase: g ? g.phase : 'lobby',
    players: room.seats.map((p, i) => p && {
      vid: p.vid || null, mic: !!p.mic, name: p.name, av: p.av, pic: p.pic || null, pts: p.pts ?? null, bot: p.bot, online: online(p), count: g ? g.hands[i].length : 0, ann: g?.ann[i]?.type || null }),
  };
  if (g) Object.assign(v, {
    can: g.hold[seat], deal: g.deal, hand: g.hands[seat], table: g.table, deck: g.deck.length, turn: g.turn, dealer: g.dealer, scores: g.scores,
    piles: g.piles, move: g.move, summary: g.summary, winner: g.winner, round: g.round, wins: g.wins, won: g.won, tally: g.phase === 'over' ? g.tally : null,
    left: room.deadline ? Math.max(0, room.deadline - Date.now()) : null,
  });
  return v;
}
const send = (p, type, data) => { for (const s of p.streams) s.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); };
const push = room => room.seats.forEach((p, i) => p && !p.bot && send(p, 'state', view(room, i)));

function botDeclare(g, seat) {
  const h = g.phase === 'play' && g.hold[seat];
  if (h) G.declare(g, seat, h.tringa ? 'tringa' : 'ronda');
  return !!h;
}

// Time the players' screens need to show the last move.
const showing = g => {
  const m = g.move, took = m && (m.taken.length || m.stole);
  return (took ? 900 + 330 * m.taken.length : 0) + (m?.events.length ? 750 : 0) + (m?.marks.length ? 1500 : 0) + (g.untouched ? 1600 : 0);
};

// ---- Results of each account
function meet(p, room) { // the level shows as soon as it is known
  if (p.id) stats.get(p.id).then(s => { p.pts = s.pts; if (rooms.has(room.code)) push(room); }).catch(e => console.error('stats:', e.message));
}
function newGame(room) {
  room.game = G.newGame(room.size, room.target);
  room.key = randomBytes(5).toString('base64url');
  room.roster = room.seats.map(p => ({ id: p.id || null, name: p.name }));
}
function record(room, seat, won, quit) {
  const p = room.seats[seat], r = room.roster, t = seat % 2;
  if (!p?.id) return;
  const foes = r.filter((_, i) => i % 2 !== t), gain = points(won, foes.some(f => f.id && f.id !== p.id), room.target);
  const match = [room.key, Math.floor(Date.now() / 1000), won ? 1 : 0, room.game.scores[t], room.game.scores[1 - t], foes.map(f => f.name).join('، '), room.size === 4 ? r[(seat + 2) % 4].name : '', gain];
  stats.add(p.id, match).then(s => {
    p.pts = s.pts; social.up().then(() => social.touch(p.id, { p: s.pts })).catch(() => {});
    if (!quit) { send(p, 'stats', { gain, pts: s.pts }); if (rooms.has(room.code)) push(room); }
  }).catch(e => console.error('result lost:', e.message));
}

function schedule(room) {
  clearTimeout(room.timer);
  room.deadline = null;
  const g = room.game;
  if (g?.phase === 'over' && room.scored !== g) { room.scored = g; room.seats.forEach((p, i) => record(room, i, g.winner === i % 2)); }
  if (!g || g.phase === 'over' || !anyOnline(room)) { room.clock = null; return; }
  if (room.deal !== g.deal || room.dealt !== g) { // bots declare once the cards have landed
    room.deal = g.deal; room.dealt = g;
    const deal = g.deal;
    setTimeout(() => {
      if (room.game !== g || g.deal !== deal || !rooms.has(room.code)) return;
      if (room.seats.map((p, i) => p?.bot && botDeclare(g, i)).some(Boolean)) push(room);
    }, 2200);
  }
  let ms, act;
  if (g.phase === 'roundEnd') { ms = 5200 + showing(g); act = () => G.startRound(g); }
  else {
    const p = room.seats[g.turn];
    ms = (p.bot ? 1150 : TURN) + showing(g);
    if (!p.bot) { // leaving and coming back does not restart the clock
      const key = `${g.round}.${g.moveId}`;
      if (room.clock?.g !== g || room.clock.key !== key) room.clock = { g, key, end: Date.now() + ms };
      room.deadline = room.clock.end; ms = Math.max(0, room.clock.end - Date.now());
    }
    act = () => { if (room.seats[g.turn].bot) botDeclare(g, g.turn); G.play(g, g.turn, G.botPick(g, g.turn)); };
  }
  room.timer = setTimeout(() => { act(); schedule(room); push(room); }, ms);
}

function begin(room) {
  room.seats = room.seats.map((p, i) => p || bot(i));
  newGame(room);
  schedule(room);
}

function leave(room, seat) {
  if (room.game && room.game.phase !== 'over' && room.game.moveId) record(room, seat, false, true); // walking out is a loss
  for (const s of room.seats[seat].streams) s.end();
  pics.delete(room.seats[seat].pic);
  room.seats[seat] = room.game ? bot(seat) : null;
  const next = room.seats.findIndex(p => p && !p.bot);
  if (next < 0) { clearTimeout(room.timer); rooms.delete(room.code); return; }
  if (room.host === seat) room.host = next;
  schedule(room);
  push(room);
}

// ---- People with the site open, their friends, and invitations to play
const people = new Map(), tickets = new Map(), invites = new Map(); // people: id -> { name, av, pic, streams }
const here = id => people.get(id)?.streams.size > 0;
const playing = id => [...rooms.values()].some(r => r.game && r.game.phase !== 'over' && r.seats.some(p => p?.id === id && p.streams.size));
const tellMe = (id, type, data = {}) => { const p = people.get(id); if (p) send(p, type, data); };
const card = (me, id) => { const u = social.users.get(id), p = people.get(id); return { id, name: u.n, av: u.av, pts: u.p, pic: here(id) ? p.pic : null, on: here(id), busy: here(id) && playing(id), rel: social.rel(me, id) }; };
const known = l => l.filter(i => social.users.has(i));
const tellFriends = id => { for (const f of social.users.get(id)?.f || []) if (here(f)) tellMe(f, 'friends'); };
function openTable(a, b, style) { // both players seated and the game begun
  const room = makeRoom(2, 41, style);
  room.seats = [a, b].map(id => {
    const w = people.get(id), p = { ...human({ name: w.name, av: w.av }), id };
    if (w.pic) { p.pic = randomBytes(12).toString('hex'); pics.set(p.pic, pics.get(w.pic)); }
    return p;
  });
  room.host = 0; newGame(room); room.seats.forEach(p => meet(p, room));
  [a, b].forEach((id, i) => tellMe(id, 'go', { room: room.code, token: room.seats[i].token }));
}

const find = b => {
  const room = rooms.get(String(b.room ?? '').toUpperCase());
  if (!room) throw fail('هاد الكود ما كاينش', 404);
  const seat = room.seats.findIndex(p => p && p.token && p.token === b.token);
  return { room, seat };
};

const api = {
  async code(b, ip) {
    if (!A.on) throw fail('?');
    await codes.ask(b.email, ip);
    return {};
  },
  confirm(b) {
    if (!A.on) throw fail('?');
    return { session: codes.confirm(b.email, b.code) };
  },
  async hello(b) {
    const id = A.on && A.who(b.session);
    if (!id) throw fail('أكد الجيميل ديالك هو اللول', 401);
    const p = people.get(id) || { streams: new Set(), pic: null };
    p.name = cleanName(b.name); p.av = human({ av: b.av }).av;
    pics.delete(p.pic); p.pic = takePic(b.pic); people.set(id, p);
    await social.up();
    social.touch(id, { n: p.name, av: p.av });
    stats.get(id).then(s => social.touch(id, { p: s.pts })).catch(() => {});
    const t = randomBytes(18).toString('base64url');
    for (const [k, v] of tickets) if (v.exp < Date.now()) tickets.delete(k);
    tickets.set(t, { id, exp: Date.now() + 864e5 });
    return { ticket: t, asks: social.users.get(id).rq.length };
  },
  async friends(b) {
    const me = A.on && A.who(b.session), id = String(b.id ?? '');
    if (!me) throw fail('أكد الجيميل ديالك هو اللول', 401);
    await social.up();
    if (!social.users.has(me)) throw fail('حل الصفحة من جديد');
    switch (b.op) {
      case 'list': { const u = social.users.get(me); return { friends: known(u.f).map(i => card(me, i)).sort((x, y) => y.on - x.on), asks: known(u.rq).map(i => card(me, i)) }; }
      case 'search': return { found: social.search(me, String(b.q ?? '').slice(0, 20)).map(i => card(me, i)) };
      case 'add': { const now = social.ask(me, id); tellMe(id, 'friends', { name: people.get(me)?.name, now }); return { now }; }
      case 'accept': social.accept(me, id); tellMe(id, 'friends', { name: people.get(me)?.name, now: true }); return {};
      case 'refuse': social.refuse(me, id); return {};
      case 'remove': social.remove(me, id); tellMe(id, 'friends'); return {};
      case 'invite': {
        const p = people.get(me);
        if (social.users.has(id) && social.rel(me, id) !== 'friend' || !social.users.has(id)) throw fail('خاصكم تكونو صحاب هو اللول');
        if (!here(me)) throw fail('حل الصفحة من جديد');
        if (!here(id)) throw fail('صاحبك ماشي هنا دابا');
        if (playing(id)) throw fail('صاحبك كيلعب دابا');
        if (Date.now() - (p.invited || 0) < 3000) throw fail('زرب شوية بلا ما تعاود');
        p.invited = Date.now();
        for (const [k, v] of invites) if (v.exp < Date.now() || (v.from === me && v.to === id)) invites.delete(k);
        const k = randomBytes(9).toString('base64url');
        invites.set(k, { from: me, to: id, style: styleOf(b.style), exp: Date.now() + 60e3 });
        tellMe(id, 'invite', { k, name: p.name, av: p.av, pic: p.pic, pts: social.users.get(me).p });
        return {};
      }
      case 'answer': {
        const v = invites.get(b.k); invites.delete(b.k);
        if (!v || v.to !== me || v.exp < Date.now()) throw fail('هاد الدعوة فات وقتها');
        if (!b.ok) { tellMe(v.from, 'no', { name: people.get(me)?.name }); return {}; }
        if (!here(v.from) || !here(me)) throw fail('صاحبك خرج');
        if (playing(v.from)) throw fail('صاحبك بدا طرح آخر');
        openTable(v.from, me, v.style);
        return {};
      }
      default: throw fail('?');
    }
  },
  async profile(b) { // mine, or the one of somebody at my table
    if (!A.on) throw fail('?');
    let id = A.who(b.session), who = {};
    if (b.room) {
      const { room, seat } = find(b), p = seat >= 0 && Number.isInteger(b.seat) && room.seats[b.seat];
      if (!p || !p.id) throw fail('هاد اللاعب ما عندوش كونط');
      id = p.id; who = { name: p.name, av: p.av, pic: p.pic };
    } else if (id && b.id) {
      await social.up(); const u = social.users.get(String(b.id));
      if (!u) throw fail('هاد اللاعب ما كاينش', 404);
      id = String(b.id); who = { name: u.n, av: u.av };
    } else if (!id) throw fail('أكد الجيميل ديالك هو اللول', 401);
    try { const { w, l, pts, last } = await stats.get(id); return { ...who, w, l, pts, last }; }
    catch (e) { console.error('stats:', e.message); throw fail('النتائج ما متوفراش دابا، عاود من بعد', 502); }
  },
  create(b) {
    signedIn(b);
    const room = makeRoom(b.size === 4 ? 4 : 2, b.target === 21 ? 21 : 41, b.style);
    const p = human(b);
    room.seats[0] = p; room.host = 0; meet(p, room);
    if (b.solo) begin(room);
    return { room: room.code, token: p.token };
  },
  join(b) {
    const { room, seat } = find(b);
    if (seat >= 0) return { room: room.code, token: b.token };
    if (room.game) throw fail('الطرح بدا ديجا');
    const free = room.seats.indexOf(null);
    if (free < 0) throw fail('الطابلة عامرة');
    signedIn(b);
    const p = human(b);
    room.seats[free] = p; meet(p, room);
    push(room);
    return { room: room.code, token: p.token };
  },
  act(b) {
    const { room, seat } = find(b);
    if (seat < 0) throw fail('بلاصتك ما بقاتش فهاد الطرح', 403);
    room.touched = Date.now();
    const g = room.game, isHost = seat === room.host;
    switch (b.type) {
      case 'sit': {
        const to = b.seat;
        if (g || !Number.isInteger(to) || to < 0 || to >= room.size || room.seats[to]) throw fail('البلاصة ماشي خاوية');
        room.seats[to] = room.seats[seat]; room.seats[seat] = null;
        if (isHost) room.host = to;
        break;
      }
      case 'swap': { // the host arranges the teams before the start: seats 0 and 2 against 1 and 3
        const { a, b: to } = b, ok = n => Number.isInteger(n) && n >= 0 && n < room.size;
        if (!isHost) throw fail('غير مول الطابلة');
        if (g || !ok(a) || !ok(to) || a === to) throw fail('ما يمكنش دابا');
        [room.seats[a], room.seats[to]] = [room.seats[to], room.seats[a]];
        if (room.host === a) room.host = to; else if (room.host === to) room.host = a;
        break;
      }
      case 'start': if (g || !isHost) throw fail('غير مول الطابلة'); begin(room); break;
      case 'play': if (!g) throw fail('مازال ما بدا'); 
        try { G.play(g, seat, b.card); } catch { throw fail('ماشي نوبتك'); }
        schedule(room); break;
      case 'say':
        if (!g) throw fail('مازال ما بدا');
        try { G.declare(g, seat, b.what); } catch { throw fail('فات الوقت ديال التعلان'); }
        break;
      case 'style': if (!isHost) throw fail('غير مول الطابلة'); room.style = styleOf(b.style); break;
      case 'next': if (g?.phase === 'roundEnd') { G.startRound(g); schedule(room); } break;
      case 'again': if (g?.phase === 'over' && isHost) { newGame(room); schedule(room); } break;
      case 'emote': {
        const p = room.seats[seat], now = Date.now();
        const text = typeof b.text === 'string' ? cleanText(b.text) : EMOTES[b.n];
        if (!text || now - (p.said || 0) < 1500) return {};
        p.said = now;
        room.seats.forEach(q => q && send(q, 'emote', { seat, text }));
        return {};
      }
      case 'voice': {
        if (!/^[a-z0-9]{8,24}$/.test(b.vid)) throw fail('?');
        room.seats[seat].vid = b.vid; room.seats[seat].mic = !!b.on;
        break;
      }
      case 'rtc': { // passes a call offer or answer between two players of this room; the sound itself never comes here
        const from = room.seats[seat].vid, to = room.seats.find((q, i) => q && !q.bot && q.vid && q.vid === b.to && i !== seat);
        if (!from || !to || !['offer', 'answer'].includes(b.kind) || typeof b.sdp !== 'string') return {};
        send(to, 'rtc', { to: b.to, from, kind: b.kind, sdp: b.sdp });
        return {};
      }
      case 'leave': leave(room, seat); return {};
      default: throw fail('?');
    }
    push(room);
    return {};
  },
};

function readBody(req) {
  return new Promise((ok, no) => {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 24000) { no(fail('too big', 413)); req.destroy(); } });
    req.on('end', () => { try { const b = JSON.parse(s); b && typeof b === 'object' ? ok(b) : no(fail('bad json')); } catch { no(fail('bad json')); } });
    req.on('error', no);
  });
}

const server = http.createServer(async (req, res) => {
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  try {
    const url = new URL(req.url, 'http://x');
    const name = url.pathname.startsWith('/api/') ? url.pathname.slice(5) : null;
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer' });
      return res.end(fs.readFileSync(PAGE, 'utf8').replace('__MAIL__', A.on ? '1' : ''));
    }
    if (req.method === 'GET' && Object.hasOwn(ART, url.pathname)) {
      const a = ART[url.pathname], head = { 'content-type': a.type, 'cache-control': 'public, max-age=3600', etag: a.tag };
      if (req.headers['if-none-match'] === a.tag) { res.writeHead(304, head); return res.end(); }
      res.writeHead(200, head);
      return res.end(a.body);
    }
    if (req.method === 'GET' && name?.startsWith('pic/')) {
      const body = pics.get(name.slice(4));
      if (!body) return json(404, { error: 'not found' });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400, immutable' });
      return res.end(body);
    }
    if (req.method === 'GET' && url.pathname.startsWith('/sounds/')) {
      let parts = []; try { parts = decodeURIComponent(url.pathname).split('/').slice(2); } catch {}
      if (parts.length !== 2 || !KINDS.includes(parts[0]) || !listSounds(parts[0]).includes(parts[1])) return json(404, { error: 'not found' });
      res.writeHead(200, { 'content-type': AUDIO[path.extname(parts[1]).toLowerCase()], 'cache-control': 'public, max-age=3600' });
      return res.end(fs.readFileSync(path.join(SOUNDS, ...parts)));
    }
    if (req.method === 'GET' && name === 'info') return json(200, { sounds: Object.fromEntries(KINDS.map(k => [k, listSounds(k).map(f => `/sounds/${k}/${encodeURIComponent(f)}`)])), lan: process.env.PORT ? null : lan() && `http://${lan()}:${PORT}` });
    if (req.method === 'GET' && name === 'me') {
      const t = tickets.get(url.searchParams.get('t')), p = t && t.exp > Date.now() && people.get(t.id);
      if (!p) return json(403, { error: 'no' });
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' });
      const was = here(t.id);
      p.streams.add(res); res.write(': hi\n\n');
      if (!was) tellFriends(t.id);
      const beat = setInterval(() => res.write(': hi\n\n'), 15000);
      res.on('close', () => { clearInterval(beat); p.streams.delete(res); if (!p.streams.size) tellFriends(t.id); });
      return;
    }
    if (req.method === 'GET' && name === 'events') {
      const { room, seat } = find({ room: url.searchParams.get('room'), token: url.searchParams.get('token') });
      if (seat < 0) return json(403, { error: 'no' });
      const p = room.seats[seat];
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' });
      const was = anyOnline(room);
      p.streams.add(res);
      room.touched = Date.now();
      if (!was) schedule(room);
      push(room);
      const beat = setInterval(() => res.write(': hi\n\n'), 15000);
      res.on('close', () => {
        clearInterval(beat); p.streams.delete(res);
        const at = room.seats.indexOf(p);
        if (at < 0 || !rooms.has(room.code)) return;
        if (!p.streams.size && room.game && (room.game.turn === at || !anyOnline(room))) schedule(room);
        push(room);
      });
      return;
    }
    if (req.method === 'POST' && name && Object.hasOwn(api, name)) return json(200, await api[name](await readBody(req), String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0]));
    json(404, { error: 'not found' });
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e);
    if (!res.headersSent) json(typeof e.code === 'number' ? e.code : 500, { error: typeof e.code === 'number' ? e.message : 'شي مشكل فالسيرفر' });
  }
});

setInterval(() => {
  for (const [code, r] of rooms) if (!anyOnline(r) && Date.now() - r.touched > 30 * 60e3) { clearTimeout(r.timer); r.seats.forEach(p => p && pics.delete(p.pic)); rooms.delete(code); }
  for (const [id, p] of people) if (!p.streams.size && (p.gone = (p.gone || 0) + 1) > 5) { pics.delete(p.pic); people.delete(id); } else if (p.streams.size) p.gone = 0;
}, 60e3).unref();
process.on('SIGTERM', () => { setTimeout(() => process.exit(), 15000).unref(); social.idle().finally(() => process.exit()); }); // finish writing first

server.listen(PORT, () => {
  console.log(`Ronda: http://localhost:${PORT}`);
  if (lan() && !process.env.PORT) console.log(`Nefs l'wifi: http://${lan()}:${PORT}`);
});
