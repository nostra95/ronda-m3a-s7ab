// Ronda server: rooms, private hands, live updates (SSE). No dependencies.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { randomInt, randomBytes, createHash } = require('crypto');
const G = require('./game'), A = require('./auth');

const PORT = process.env.PORT || 3000;
// The Google client ID is public (every visitor's browser sees it). Empty: players only choose a name and a picture.
const GID = process.env.GOOGLE_CLIENT_ID || '';
const PAGE = path.join(__dirname, 'public', 'index.html');
const ART = Object.fromEntries([['/cards.webp', 'image/webp'], ['/home.svg', 'image/svg+xml']].map(([p, type]) => {
  const body = fs.readFileSync(path.join(__dirname, 'public', p));
  return [p, { body, type, tag: `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"` }];
}));
const SOUNDS = path.join(__dirname, 'public', 'sounds'), KINDS = ['derba', 'rje3', 'missa', 'makla', 'makla-kbira'];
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
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14) || 'لاعب';

function makeRoom(size, target) {
  if (rooms.size >= 2000) throw fail('السيرفر عامر، عاود من بعد', 503);
  let code;
  do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const room = { code, size, target, seats: Array(size).fill(null), host: null, game: null, timer: null, touched: Date.now(), deadline: null };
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
const signedIn = b => { if (GID && !A.who(b.session)) throw fail('دخل بالجيميل ديالك هو اللول', 401); };
const human = b => ({ pic: takePic(b.pic), name: cleanName(b.name), av: Number.isInteger(b.av) && b.av >= 0 && b.av < 8 ? b.av : 0, token: randomBytes(18).toString('base64url'), streams: new Set(), bot: false });
const bot = i => ({ name: BOTS[i % BOTS.length][0], av: BOTS[i % BOTS.length][1], bot: true, streams: new Set() });
const online = p => p.bot || p.streams.size > 0;
const anyOnline = r => r.seats.some(p => p && !p.bot && p.streams.size);

function view(room, seat) {
  const g = room.game;
  const v = {
    code: room.code, size: room.size, target: room.target, you: seat, host: room.host, phase: g ? g.phase : 'lobby',
    players: room.seats.map((p, i) => p && {
      vid: p.vid || null, mic: !!p.mic, name: p.name, av: p.av, pic: p.pic || null, bot: p.bot, online: online(p), count: g ? g.hands[i].length : 0, ann: g?.ann[i]?.type || null }),
  };
  if (g) Object.assign(v, {
    can: g.hold[seat], deal: g.deal, hand: g.hands[seat], table: g.table, deck: g.deck.length, turn: g.turn, dealer: g.dealer, scores: g.scores,
    piles: g.piles, move: g.move, summary: g.summary, winner: g.winner, round: g.round,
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

function schedule(room) {
  clearTimeout(room.timer);
  room.deadline = null;
  const g = room.game;
  if (!g || g.phase === 'over' || !anyOnline(room)) return;
  if (room.deal !== g.deal || room.dealt !== g) { // bots declare once the cards have landed
    room.deal = g.deal; room.dealt = g;
    const deal = g.deal;
    setTimeout(() => {
      if (room.game !== g || g.deal !== deal || !rooms.has(room.code)) return;
      if (room.seats.map((p, i) => p?.bot && botDeclare(g, i)).some(Boolean)) push(room);
    }, 2200);
  }
  let ms, act;
  if (g.phase === 'roundEnd') { ms = 15000; act = () => G.startRound(g); }
  else {
    const p = room.seats[g.turn];
    const busy = g.move && (g.move.taken.length || g.move.stole);
    ms = p.bot ? (busy ? 2100 : 1150) + (g.untouched ? 1600 : 0) + (g.move?.marks.length ? 1500 : 0) : online(p) ? 45000 : 12000;
    if (!p.bot) room.deadline = Date.now() + ms;
    act = () => { if (room.seats[g.turn].bot) botDeclare(g, g.turn); G.play(g, g.turn, G.botPick(g, g.turn)); };
  }
  room.timer = setTimeout(() => { act(); schedule(room); push(room); }, ms);
}

function begin(room) {
  room.seats = room.seats.map((p, i) => p || bot(i));
  room.game = G.newGame(room.size, room.target);
  schedule(room);
}

function leave(room, seat) {
  for (const s of room.seats[seat].streams) s.end();
  pics.delete(room.seats[seat].pic);
  room.seats[seat] = room.game ? bot(seat) : null;
  const next = room.seats.findIndex(p => p && !p.bot);
  if (next < 0) { clearTimeout(room.timer); rooms.delete(room.code); return; }
  if (room.host === seat) room.host = next;
  schedule(room);
  push(room);
}

const find = b => {
  const room = rooms.get(String(b.room ?? '').toUpperCase());
  if (!room) throw fail('هاد الكود ما كاينش', 404);
  const seat = room.seats.findIndex(p => p && p.token && p.token === b.token);
  return { room, seat };
};

const api = {
  async google(b) {
    if (!GID) throw fail('?');
    const c = await A.google(b.credential, GID);
    if (!c) throw fail('گوگل ما أكدش هاد الجيميل، عاود', 401);
    return { session: A.session(c.sub), name: cleanName(c.given_name || c.name), picture: typeof c.picture === 'string' ? c.picture : null };
  },
  create(b) {
    signedIn(b);
    const room = makeRoom(b.size === 4 ? 4 : 2, b.target === 21 ? 21 : 41);
    const p = human(b);
    room.seats[0] = p; room.host = 0;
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
    room.seats[free] = p;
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
      case 'start': if (g || !isHost) throw fail('غير مول الطابلة'); begin(room); break;
      case 'play': if (!g) throw fail('مازال ما بدا'); 
        try { G.play(g, seat, b.card); } catch { throw fail('ماشي نوبتك'); }
        schedule(room); break;
      case 'say':
        if (!g) throw fail('مازال ما بدا');
        try { G.declare(g, seat, b.what); } catch { throw fail('فات الوقت ديال التعلان'); }
        break;
      case 'next': if (g?.phase === 'roundEnd') { G.startRound(g); schedule(room); } break;
      case 'again': if (g?.phase === 'over' && isHost) { room.game = G.newGame(room.size, room.target); schedule(room); } break;
      case 'emote': {
        const p = room.seats[seat], now = Date.now();
        if (!EMOTES[b.n] || now - (p.said || 0) < 1500) return {};
        p.said = now;
        room.seats.forEach(q => q && send(q, 'emote', { seat, text: EMOTES[b.n] }));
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
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'referrer-policy': 'strict-origin-when-cross-origin' });
      return res.end(fs.readFileSync(PAGE, 'utf8').replace('__GOOGLE_CLIENT_ID__', () => GID.replace(/[^\w.-]/g, '')));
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
    if (req.method === 'POST' && name && Object.hasOwn(api, name)) return json(200, await api[name](await readBody(req)));
    json(404, { error: 'not found' });
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e);
    if (!res.headersSent) json(typeof e.code === 'number' ? e.code : 500, { error: typeof e.code === 'number' ? e.message : 'شي مشكل فالسيرفر' });
  }
});

setInterval(() => {
  for (const [code, r] of rooms) if (!anyOnline(r) && Date.now() - r.touched > 30 * 60e3) { clearTimeout(r.timer); r.seats.forEach(p => p && pics.delete(p.pic)); rooms.delete(code); }
}, 60e3).unref();

server.listen(PORT, () => {
  console.log(`Ronda: http://localhost:${PORT}`);
  if (lan() && !process.env.PORT) console.log(`Nefs l'wifi: http://${lan()}:${PORT}`);
});
