// "Sign in with Google": checks the proof Google gives the player's browser, then hands out our own signed session.
// No password and no e-mail address is ever stored here.
const { createPublicKey, createHmac, createHash, verify, timingSafeEqual, randomBytes } = require('crypto');
const KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const SECRET = process.env.SESSION_SECRET || randomBytes(32).toString('hex'); // without the variable, a restart signs everyone out
const parse = s => JSON.parse(Buffer.from(s, 'base64url'));

// Returns what Google says about the player, or null.
function check(credential, clientId, keys, now = Date.now() / 1000) {
  try {
    const [h, p, sig, extra] = String(credential).split('.');
    const head = parse(h), key = keys.find(k => k.kid === head.kid);
    if (extra !== undefined || head.alg !== 'RS256' || !key || !clientId) return null;
    if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(sig, 'base64url'))) return null;
    const c = parse(p);
    const good = c.aud === clientId && ['accounts.google.com', 'https://accounts.google.com'].includes(c.iss)
      && c.exp > now && c.iat < now + 300 && c.email_verified === true && typeof c.sub === 'string';
    return good ? c : null;
  } catch { return null; }
}

let keys = [], got = 0;
async function google(credential, clientId) {
  let kid; try { kid = parse(String(credential).split('.')[0]).kid; } catch { return null; }
  const age = Date.now() - got;
  if (age > 3600e3 || (age > 60e3 && !keys.some(k => k.kid === kid))) {
    const r = await fetch(KEYS_URL, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('google keys ' + r.status);
    keys = (await r.json()).keys; got = Date.now();
  }
  return check(credential, clientId, keys);
}

const mac = s => createHmac('sha256', SECRET).update(s).digest('base64url');
function session(sub, now = Date.now()) {
  const s = Buffer.from(JSON.stringify({ id: createHash('sha256').update('ronda' + sub).digest('hex').slice(0, 20), exp: now + 180 * 864e5 })).toString('base64url');
  return `${s}.${mac(s)}`;
}
function who(token, now = Date.now()) {
  const [s, m] = String(token ?? '').split('.');
  if (!s || !m) return null;
  const a = Buffer.from(m), b = Buffer.from(mac(s));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const o = parse(s);
  return o.exp > now ? o.id : null;
}

module.exports = { check, google, session, who };
