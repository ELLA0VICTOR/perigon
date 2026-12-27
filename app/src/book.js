import { DurableObject } from 'cloudflare:workers'; import { People, record, shopName, DAY } from '../../rules/rules.js'; import { last4, badText } from './words.js';
export const book = env => env.BOOK.get(env.BOOK.idFromName('all'));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), key32 = () => hex(crypto.getRandomValues(new Uint8Array(16))), hash = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('perigon:' + s))), no = why => ({ ok: false, why }), isKey = k => /^[a-f0-9]{32}$/.test(k || '');
const PAIR_MINUTES = 10, PHONES = 6;
// One book for the whole app: who the sellers are, which wallet is whose, and every deal both sides accepted.
// Browser keys are kept only as fingerprints, so a copy of this book cannot be used to sign in.
export class Book extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS person (name TEXT PRIMARY KEY, json TEXT);
      CREATE TABLE IF NOT EXISTS wallet (wallet TEXT PRIMARY KEY, name TEXT);
      CREATE TABLE IF NOT EXISTS device (hash TEXT PRIMARY KEY, name TEXT, at INTEGER);
      CREATE TABLE IF NOT EXISTS pair (hash TEXT PRIMARY KEY, name TEXT, until INTEGER);
      CREATE TABLE IF NOT EXISTS paid (id TEXT PRIMARY KEY, name TEXT, json TEXT);
      CREATE TABLE IF NOT EXISTS deal (id TEXT PRIMARY KEY, seller TEXT, buyer TEXT, json TEXT);
      CREATE INDEX IF NOT EXISTS deal_seller ON deal (seller);`);
  }
  one(q, ...v) { return this.sql.exec(q, ...v).toArray()[0] || null; }
  get(name) { const r = this.one('SELECT json FROM person WHERE name = ?', name); return r ? JSON.parse(r.json) : null; }
  put(p) { this.sql.exec('INSERT OR REPLACE INTO person VALUES (?, ?)', p.name, JSON.stringify(p)); }
  // The identity rules in rules.js work in memory. Only the one person and the one wallet they need are loaded.
  rules(name, wallet, use) {
    const r = new People(), p = this.get(name), o = wallet && this.one('SELECT name FROM wallet WHERE wallet = ?', wallet); if (p) r.byName.set(name, p); if (o) r.byWallet.set(wallet, o.name);
    const out = use(r), now = r.byName.get(name); if (now) this.put(now); if (wallet && out.ok) this.sql.exec('INSERT OR REPLACE INTO wallet VALUES (?, ?)', wallet, r.byWallet.get(wallet)); return out;
  }
  addDevice(h, name) { this.sql.exec('INSERT OR REPLACE INTO device VALUES (?, ?, ?)', h, name, Date.now()); this.sql.exec('DELETE FROM device WHERE name = ? AND hash NOT IN (SELECT hash FROM device WHERE name = ? ORDER BY at DESC, rowid DESC LIMIT ?)', name, name, PHONES); }
  async signIn({ uid, username, key }) {
    const now = Date.now(), name = String(username || '').toLowerCase(), old = isKey(key) ? await hash(key) : '', fresh = key32(), freshHash = await hash(fresh), s = this.rules(name, '', r => { const x = r.signIn({ uid, username }, now); if (x.ok) x.person.username = username; return x; }); if (!s.ok) return s;
    if (old && this.one('SELECT name FROM device WHERE hash = ?', old)?.name === name) return { ok: true, key }; this.addDevice(freshHash, name); return { ok: true, key: fresh };
  }
  async who(key) { if (!isKey(key)) return null; const h = await hash(key), d = this.one('SELECT name, at FROM device WHERE hash = ?', h), p = d && this.get(d.name); return p ? { ...p, deviceAt: d.at, uids: undefined } : null; }
  deals(name) { return this.sql.exec('SELECT json FROM deal WHERE seller = ?', name).toArray().map(r => JSON.parse(r.json)); }
  // What any buyer may see. Problems show only when they count, and always with the seller's own words beside them.
  card(name) {
    const p = this.get(String(name).toLowerCase()), now = Date.now(); if (!p) return null; const all = this.deals(p.name), rec = record(all, p.name, now), counted = all.filter(d => d.checked && d.accepted && d.buyer !== p.name && d.problem && !d.problem.settled && now - d.problem.at >= 48 * 3600000);
    return { name: p.name, username: p.username, shop: p.shop || '', joined: p.joined, tickUntil: p.tickUntil, tickSince: p.tickSince || 0, walletAt: p.walletAt, record: rec, problems: counted.slice(-5).map(d => ({ at: d.problem.at, text: d.problem.text, reply: d.problem.reply || '' })) };
  }
  async me(key) {
    const p = await this.who(key); if (!p) return no('signed-out'); const deals = this.deals(p.name).sort((a, b) => b.accepted - a.accepted).slice(0, 40).map(({ id, item, amount, cur, by, accepted, done, problem }) => ({ id, item, amount, cur, by, accepted, done, problem }));
    return { ok: true, now: Date.now(), ...this.card(p.name), wallet: p.wallet ? p.wallet.slice(0, 6) + '…' : '', digits: p.digits || '', handle: p.handle || '', browsers: this.one('SELECT COUNT(*) n FROM device WHERE name = ?', p.name).n, deals };
  }
  setContact(name, typed) { const p = this.get(name), v = last4(typed), kind = v.startsWith('@') ? 'handle' : 'digits'; if (!p || !(kind === 'handle' ? /^@[a-z0-9._]*[a-z0-9][a-z0-9._]*$/i.test(v) : /^\d{4}$/.test(v))) return no('contact'); if (p[kind] !== v) { p[kind] = v; p[kind + 'At'] = Date.now(); this.put(p); } return { ok: true }; }
  async profile(key, { shop, digits, handle }) {
    const w = await this.who(key); if (!w) return no('signed-out'); const clean = shopName(shop); if (!clean || badText(clean)) return no('shop'); if (!digits && !handle) return no('contact');
    if (digits && last4(digits).length !== 4 || digits && last4(digits).startsWith('@')) return no('digits'); const at = handle && ('@' + String(handle).trim().replace(/^@+/, '')); if (at && !/^@[a-z0-9._]{2,31}$/i.test(at)) return no('handle');
    const p = this.get(w.name); p.shop = clean; for (const [k, v] of [['digits', digits], ['handle', at]]) if (!v) { delete p[k]; delete p[k + 'At']; } this.put(p); if (digits) this.setContact(w.name, digits); if (at) this.setContact(w.name, at); return this.me(key);
  }
  // A seller signs in inside Pi Browser but often films in Safari or Chrome. This one-time link carries the sign-in across.
  async pair(key) { const w = await this.who(key); if (!w) return no('signed-out'); const t = key32(), h = await hash(t); this.sql.exec('DELETE FROM pair WHERE name = ? OR until < ?', w.name, Date.now()); this.sql.exec('INSERT INTO pair VALUES (?, ?, ?)', h, w.name, Date.now() + PAIR_MINUTES * 60000); return { ok: true, token: t, minutes: PAIR_MINUTES }; }
  async join(token) { if (!isKey(token)) return no('pair'); const h = await hash(token), k = key32(), kh = await hash(k), r = this.one('SELECT name, until FROM pair WHERE hash = ?', h); this.sql.exec('DELETE FROM pair WHERE hash = ?', h); if (!r || r.until < Date.now()) return no('pair'); this.addDevice(kh, r.name); return { ok: true, key: k }; }
  async out(key, others) { const w = await this.who(key); if (!w) return { ok: true }; const h = await hash(key); this.sql.exec(others ? 'DELETE FROM device WHERE name = ? AND hash <> ?' : 'DELETE FROM device WHERE name = ? AND hash = ?', w.name, h); this.sql.exec('DELETE FROM pair WHERE name = ?', w.name); return { ok: true }; }
  // Deletes everything about a person. An unfinished deal and the name and wallet it belongs to stay, or a cheat could wipe a bad record.
  async forget(key) {
    const w = await this.who(key); if (!w) return no('signed-out'); const p = this.get(w.name), r = record(this.deals(p.name), p.name, Date.now()), stays = r.problems + r.open > 0; this.sql.exec('DELETE FROM device WHERE name = ?', p.name); this.sql.exec('DELETE FROM pair WHERE name = ?', p.name);
    if (stays) this.put({ name: p.name, username: p.username, uids: p.uids, wallet: p.wallet, walletAt: p.walletAt, tickUntil: 0, joined: p.joined }); else for (const t of ['person', 'wallet']) this.sql.exec(`DELETE FROM ${t} WHERE name = ?`, p.name); if (!stays) this.sql.exec('DELETE FROM deal WHERE seller = ?', p.name); return { ok: true, stays };
  }
  // Asked before a person pays, when Pi already tells us the wallet, so nobody pays for a mark they cannot get.
  mayPay({ username, wallet }) { const o = wallet && this.one('SELECT name FROM wallet WHERE wallet = ?', wallet); return o && o.name !== String(username).toLowerCase() ? 'This Pi wallet already belongs to another Perigon account' : ''; }
  // Called only after tickPayment() has said yes. The payment number makes a repeat return the first answer.
  paid({ id, uid, username, wallet }) {
    const old = this.one('SELECT json FROM paid WHERE id = ?', id); if (old) return JSON.parse(old.json); const now = Date.now(), name = String(username || '').toLowerCase();
    const t = this.rules(name, wallet, r => { const s = r.signIn({ uid, username }, now); if (!s.ok) return s; const p = s.person; p.username = username; const fresh = p.tickUntil < now, x = r.tick(p, wallet, now); if (x.ok && fresh) p.tickSince = now; return { ...x, until: p.tickUntil }; }), out = { tick: t.ok, tickWhy: t.why || '', until: t.until };
    this.sql.exec('INSERT INTO paid VALUES (?, ?, ?)', id, name, JSON.stringify(out)); return out;
  }
  // Each request keeps its own deal. The book holds a copy, so the record can be counted.
  deal(d) { this.sql.exec('INSERT OR REPLACE INTO deal VALUES (?, ?, ?, ?)', d.id, d.seller, d.buyer, JSON.stringify(d)); if (Math.random() < .02) for (const r of this.sql.exec('SELECT id, json FROM deal').toArray()) { const x = JSON.parse(r.json); if (Date.now() - x.accepted > 366 * DAY) this.sql.exec('DELETE FROM deal WHERE id = ?', r.id); } }
}
