// Each account's games: won, lost, points and the last ten. Kept by mail.gs in the owner's Google account,
// because this server forgets everything when it restarts. Players are known here by a hash, never by address.
const wait = ms => new Promise(r => setTimeout(r, ms));
async function send(body) {
  const r = await fetch(process.env.MAIL_URL, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  return JSON.parse(await r.text());
}
function makeStats({ call = send, delays = [0, 2000, 10000, 60000] } = {}) {
  const cache = new Map();
  const keep = (id, s) => {
    if (!s || !Number.isInteger(s.w) || !Number.isInteger(s.pts)) throw new Error('unexpected answer');
    if (cache.size > 5000) cache.clear();
    cache.set(id, s); return s;
  };
  return {
    async get(id) { return cache.get(id) || keep(id, await call({ op: 'get', id })); },
    // match: [key, time, won, mine, theirs, opponents, partner, points]. The key makes a retry harmless.
    async add(id, match) {
      for (let i = 0; ; i++) {
        await wait(delays[i]);
        try { return keep(id, await call({ op: 'add', id, match })); }
        catch (e) { if (i === delays.length - 1) throw e; }
      }
    },
  };
}
// Beating people is worth more than beating bots, and points are never taken away.
const points = (won, people, target) => !won ? 0 : !people ? 5 : target === 41 ? 20 : 10;
module.exports = { makeStats, points, send };
