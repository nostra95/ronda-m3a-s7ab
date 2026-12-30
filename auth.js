// Accounts: a 6-digit code goes to the player's Gmail; typing it back proves the address is theirs.
// Addresses stay in memory only while a code is pending. Afterwards the player holds a signed session.
const { createHmac, createHash, timingSafeEqual, randomBytes, randomInt } = require('crypto');
const URL_ = process.env.MAIL_URL || ''; // the private address of mail.gs once deployed; empty: no e-mail step
const SECRET = process.env.SESSION_SECRET || (URL_ && createHash('sha256').update('session' + URL_).digest('hex')) || randomBytes(32).toString('hex');
const LIFE = 10 * 60e3, HOUR = 3600e3;
const fail = (msg, code = 400) => Object.assign(new Error(msg), { code });

async function send(to, code) {
  const r = await fetch(URL_, { method: 'POST', body: JSON.stringify({ to, code }), signal: AbortSignal.timeout(20000) });
  if (!r.ok || (await r.text()).trim() !== 'ok') throw new Error('mail refused, status ' + r.status);
}
// One inbox, one account: Gmail ignores dots and anything after a plus.
function inbox(s) {
  const m = /^([a-z0-9._+-]{1,64})@(gmail|googlemail)\.com$/.exec(String(s ?? '').trim().toLowerCase());
  const name = m && m[1].split('+')[0].replace(/\./g, '');
  return name ? name + '@gmail.com' : null;
}

function makeCodes({ mail = send, now = Date.now, daily = 90 } = {}) {
  const pending = new Map(), hits = new Map();
  const limit = (key, max, span) => {
    const t = now(), l = (hits.get(key) || []).filter(x => t - x < span);
    if (l.length >= max) return false;
    l.push(t); hits.set(key, l); return true;
  };
  return {
    async ask(address, ip) {
      const to = inbox(address), t = now();
      if (!to) throw fail('كتب جيميل صحيح، بحال smiya@gmail.com');
      for (const [k, v] of pending) if (v.exp < t) pending.delete(k);
      for (const [k, v] of hits) if (t - v.at(-1) > 24 * HOUR) hits.delete(k);
      if (t - (pending.get(to)?.at ?? -Infinity) < 60e3) throw fail('الكود يالاه تصيفط، تسنى دقيقة', 429);
      if (!limit('ip ' + ip, 10, HOUR) || !limit(to, 5, HOUR)) throw fail('طلبتي بزاف ديال الكودات، عاود من بعد ساعة', 429);
      if (!limit('all', daily, 24 * HOUR)) throw fail('سالاو الإيميلات ديال اليوم، عاود غدا', 429);
      const p = { code: String(randomInt(1e6)).padStart(6, '0'), exp: t + LIFE, at: t, tries: 0 };
      pending.set(to, p);
      try { await mail(String(address).trim(), p.code); }
      catch (e) { if (pending.get(to) === p) pending.delete(to); console.error('mail:', e.message); throw fail('ما قدرناش نصيفطو الإيميل، عاود', 502); }
    },
    confirm(address, code) {
      const to = inbox(address), p = pending.get(to);
      if (!p || p.exp < now()) throw fail('الكود فات عليه الوقت، طلب واحد جديد', 410);
      if (++p.tries > 5) { p.exp = 0; throw fail('غلطتي بزاف، طلب كود جديد', 410); }
      const a = Buffer.from(String(code ?? '').trim()), b = Buffer.from(p.code);
      if (a.length !== b.length || !timingSafeEqual(a, b)) throw fail('الكود ماشي هو هاداك');
      pending.delete(to);
      return session(to);
    },
  };
}

const mac = s => createHmac('sha256', SECRET).update(s).digest('base64url');
function session(sub, now = Date.now()) {
  const s = Buffer.from(JSON.stringify({ id: createHmac('sha256', SECRET).update('id' + sub).digest('hex').slice(0, 20), exp: now + 180 * 864e5 })).toString('base64url');
  return `${s}.${mac(s)}`;
}
function who(token, now = Date.now()) {
  const [s, m] = String(token ?? '').split('.');
  if (!s || !m) return null;
  const a = Buffer.from(m), b = Buffer.from(mac(s));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const o = JSON.parse(Buffer.from(s, 'base64url'));
  return o.exp > now ? o.id : null;
}

module.exports = { on: !!URL_, makeCodes, inbox, session, who };
