// Ronda server: rooms, private hands, live updates (SSE). No dependencies.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { randomInt, randomBytes, createHash } = require('crypto');
const G = require('./game');

const PORT = process.env.PORT || 3000;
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
const human = b => ({ name: cleanName(b.name), av: Number.isInteger(b.av) && b.av >= 0 && b.av < 8 ? b.av : 0, token: randomBytes(18).toString('base64url'), streams: new Set(), bot: false });
const bot = i => ({ name: BOTS[i % BOTS.length][0], av: BOTS[i % BOTS.length][1], bot: true, streams: new Set() });
const online = p => p.bot || p.streams.size > 0;
const anyOnline = r => r.seats.some(p => p && !p.bot && p.streams.size);

function view(room, seat) {
  const g = room.game;
  const v = {
    code: room.code, size: room.size, target: room.target, you: seat, host: room.host, phase: g ? g.phase : 'lobby',
    players: room.seats.map((p, i) => p && {
      vid: p.vid || null, mic: !!p.mic, name: p.name, av: p.av, bot: p.bot, online: online(p), count: g ? g.hands[i].length : 0, ann: g?.ann[i]?.type || null }),
  };
  if (g) Object.assign(v, {
    hand: g.hands[seat], table: g.table, deck: g.deck.length, turn: g.turn, dealer: g.dealer, scores: g.scores,
    piles: g.piles, move: g.move, summary: g.summary, winner: g.winner, round: g.round,
    left: room.deadline ? Math.max(0, room.deadline - Date.now()) : null,
  });
  return v;
}
const send = (p, type, data) => { for (const s of p.streams) s.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); };
const push = room => room.seats.forEach((p, i) => p && !p.bot && send(p, 'state', view(room, i)));

function schedule(room) {
  clearTimeout(room.timer);
  room.deadline = null;
  const g = room.game;
  if (!g || g.phase === 'over' || !anyOnline(room)) return;
  let ms, act;
  if (g.phase === 'roundEnd') { ms = 15000; act = () => G.startRound(g); }
  else {
    const p = room.seats[g.turn];
    const busy = g.move && (g.move.taken.length || g.move.stole);
    ms = p.bot ? (busy ? 2700 : 1500) : online(p) ? 45000 : 12000;
    if (!p.bot) room.deadline = Date.now() + ms;
    act = () => G.play(g, g.turn, G.botPick(g, g.turn));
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
  create(b) {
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
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer' });
      return res.end(fs.readFileSync(PAGE));
    }
    if (req.method === 'GET' && Object.hasOwn(ART, url.pathname)) {
      const a = ART[url.pathname], head = { 'content-type': a.type, 'cache-control': 'public, max-age=3600', etag: a.tag };
      if (req.headers['if-none-match'] === a.tag) { res.writeHead(304, head); return res.end(); }
      res.writeHead(200, head);
      return res.end(a.body);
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
    if (req.method === 'POST' && name && Object.hasOwn(api, name)) return json(200, api[name](await readBody(req)));
    json(404, { error: 'not found' });
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e);
    if (!res.headersSent) json(typeof e.code === 'number' ? e.code : 500, { error: typeof e.code === 'number' ? e.message : 'شي مشكل فالسيرفر' });
  }
});

setInterval(() => {
  for (const [code, r] of rooms) if (!anyOnline(r) && Date.now() - r.touched > 30 * 60e3) { clearTimeout(r.timer); rooms.delete(code); }
}, 60e3).unref();

server.listen(PORT, () => {
  console.log(`Ronda: http://localhost:${PORT}`);
  if (lan() && !process.env.PORT) console.log(`Nefs l'wifi: http://${lan()}:${PORT}`);
});
