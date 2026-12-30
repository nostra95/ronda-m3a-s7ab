// Who has an account, and who is friends with whom. Loaded once from mail.gs, then every change is written back.
// Players are known by a hash of their address; nobody ever sees an address.
const wait = ms => new Promise(r => setTimeout(r, ms));
const fail = (msg, code = 400) => Object.assign(new Error(msg), { code });
const plain = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g, '').replace(/[أإآ]/g, 'ا').toLowerCase().trim();
const ID = /^[0-9a-f]{20}$/;

function makeSocial({ call, pause = 400, retry = 5000 }) {
  const users = new Map(), dirty = new Set(); let ready = null, writing = null;
  const up = () => ready ??= call({ op: 'all', prefix: 'u:' }).then(all => {
    for (const [k, v] of Object.entries(all)) { const u = JSON.parse(v); if (ID.test(k.slice(2)) && Array.isArray(u.f)) users.set(k.slice(2), u); }
  }).catch(e => { ready = null; console.error('friends:', e.message); throw fail('لائحة صحابك ما متوفراش دابا، عاود من بعد', 502); });
  async function flush() {
    while (dirty.size) {
      const ids = [...dirty].slice(0, 50); ids.forEach(i => dirty.delete(i));
      try { if (await call({ op: 'save', items: Object.fromEntries(ids.map(i => ['u:' + i, JSON.stringify(users.get(i))])) }) !== 'ok') throw new Error('unexpected answer'); }
      catch (e) { ids.forEach(i => dirty.add(i)); console.error('friends not saved yet:', e.message); await wait(retry); }
    }
  }
  const save = (...ids) => { ids.forEach(i => dirty.add(i)); writing ??= wait(pause).then(flush).finally(() => writing = null); };
  const get = id => { const u = users.get(id); if (!u) throw fail('هاد اللاعب ما كاينش', 404); return u; };
  const drop = (l, id) => { const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); return i >= 0; };
  const rel = (a, b) => { const u = get(a), v = get(b); return u.f.includes(b) ? 'friend' : u.rq.includes(b) ? 'asked-me' : v.rq.includes(a) ? 'asked' : 'none'; };
  const join = (a, b) => {
    const u = get(a), v = get(b);
    if (u.f.length >= 100 || v.f.length >= 100) throw fail('لائحة الصحاب عامرة');
    drop(u.rq, b); drop(v.rq, a);
    if (!u.f.includes(b)) u.f.push(b); if (!v.f.includes(a)) v.f.push(a);
    save(a, b);
  };
  return {
    up, users, rel,
    idle: async () => { while (writing) await writing; },
    // name, avatar and points, kept so that others can find and recognise the player
    touch(id, { n, av, p }) {
      const u = users.get(id) || { n: '', av: 0, p: 0, f: [], rq: [] }, was = JSON.stringify(u);
      if (n != null) u.n = n; if (av != null) u.av = av; if (p != null) u.p = p;
      users.set(id, u); if (JSON.stringify(u) !== was) save(id);
    },
    search(me, q) {
      const w = plain(q); if (!w) return [];
      return [...users].filter(([id, u]) => id !== me && u.n && plain(u.n).includes(w))
        .sort((a, b) => plain(b[1].n).startsWith(w) - plain(a[1].n).startsWith(w)).slice(0, 20).map(([id]) => id);
    },
    ask(me, id) { // true when it makes them friends at once
      const r = me === id ? 'friend' : rel(me, id);
      if (r === 'friend') throw fail('راكم صحاب ديجا');
      if (r === 'asked-me') { join(me, id); return true; }
      if (r === 'none') { const v = get(id); if (v.rq.length >= 50) throw fail('عندو بزاف ديال الطلبات دابا'); v.rq.push(me); save(id); }
      return false;
    },
    accept(me, id) { if (rel(me, id) !== 'asked-me') throw fail('هاد الطلب ما بقاش'); join(me, id); },
    refuse(me, id) { if (drop(get(me).rq, id)) save(me); },
    remove(me, id) { const u = get(me), v = get(id); if (drop(u.f, id) | drop(v.f, me)) save(me, id); },
  };
}
module.exports = { makeSocial };
