import { DurableObject } from 'cloudflare:workers'; import { People, record, shopName, mayPost, onMarket, DAY } from '../../rules/rules.js'; import { last4, badText } from './words.js';
export const book = env => env.BOOK.get(env.BOOK.idFromName('all'));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), key32 = () => hex(crypto.getRandomValues(new Uint8Array(16))), hash = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('perigon:' + s))), no = why => ({ ok: false, why }), isKey = k => /^[a-f0-9]{32}$/.test(k || '');
const PAIR_MINUTES = 10, PHONES = 6, WHYS = ['code', 'banned', 'cheat'];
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
      CREATE INDEX IF NOT EXISTS deal_seller ON deal (seller);
      CREATE TABLE IF NOT EXISTS item (id TEXT PRIMARY KEY, seller TEXT, filmed INTEGER, json TEXT);
      CREATE INDEX IF NOT EXISTS item_filmed ON item (filmed);
      CREATE TABLE IF NOT EXISTS report (item TEXT, device TEXT, PRIMARY KEY (item, device));
      CREATE TABLE IF NOT EXISTS flag (item TEXT, device TEXT, who TEXT, kind TEXT, text TEXT, why TEXT, at INTEGER, PRIMARY KEY (item, device));
      CREATE TABLE IF NOT EXISTS closed (who TEXT PRIMARY KEY, at INTEGER);
      CREATE TABLE IF NOT EXISTS inbox (id TEXT PRIMARY KEY, seller TEXT, at INTEGER, state TEXT, json TEXT);
      CREATE INDEX IF NOT EXISTS inbox_seller ON inbox (seller, at);`);
    ctx.blockConcurrencyWhile(async () => { if (!await ctx.storage.getAlarm()) await ctx.storage.setAlarm(Date.now() + DAY); });
  }
  // Once a day, everything that is past its time goes.
  async alarm() { const now = Date.now(); this.sql.exec('DELETE FROM flag WHERE at < ?', now - 30 * DAY); this.sql.exec('DELETE FROM inbox WHERE at < ?', now - 8 * DAY); this.sql.exec('DELETE FROM pair WHERE until < ?', now); this.sql.exec('DELETE FROM item WHERE filmed < ?', now - 2 * DAY); for (const r of this.sql.exec('SELECT id, json FROM deal').toArray()) if (now - JSON.parse(r.json).accepted > 366 * DAY) this.sql.exec('DELETE FROM deal WHERE id = ?', r.id); await this.ctx.storage.setAlarm(now + DAY); }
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
  async who(key) { if (!isKey(key)) return null; const h = await hash(key), d = this.one('SELECT name, at FROM device WHERE hash = ?', h), p = d && this.get(d.name); return p ? { ...p, deviceAt: d.at, uids: undefined, closed: this.isClosed(p.name), ...(this.isClosed(p.name) ? { tickUntil: 0 } : {}) } : null; }
  deals(name) { return this.sql.exec('SELECT json FROM deal WHERE seller = ?', name).toArray().map(r => JSON.parse(r.json)); }
  // What any buyer may see. Problems show only when they count, and always with the seller's own words beside them.
  card(name) {
    const p = this.get(String(name).toLowerCase()), now = Date.now(); if (!p) return null; const all = this.deals(p.name), rec = record(all, p.name, now), counted = all.filter(d => d.checked && d.accepted && d.buyer !== p.name && d.problem && !d.problem.settled && now - d.problem.at >= 48 * 3600000);
    return { name: p.name, username: p.username, shop: p.shop || '', joined: p.joined, closed: this.isClosed(p.name), tickUntil: this.isClosed(p.name) ? 0 : p.tickUntil, tickSince: p.tickSince || 0, walletAt: p.walletAt, record: rec, problems: counted.slice(-5).map(d => ({ at: d.problem.at, text: d.problem.text, reply: d.problem.reply || '' })) };
  }
  // ---------- The market ----------
  items(where = '', ...v) { const now = Date.now(); return this.sql.exec(`SELECT json FROM item WHERE filmed > ? ${where} ORDER BY filmed DESC LIMIT 300`, now - DAY, ...v).toArray().map(r => JSON.parse(r.json)).filter(i => onMarket(i, now)); }
  async mayPost(key) { const p = await this.who(key); return { why: p?.closed ? 'closed' : mayPost(p, p ? this.items('AND seller = ?', p.name).length : 0, Date.now()), person: p }; }
  addItem(i) { const p = this.get(i.seller), why = this.isClosed(i.seller) ? 'closed' : mayPost(p, this.items('AND seller = ?', i.seller).length, Date.now()); if (why) return no(why); this.sql.exec('INSERT OR REPLACE INTO item VALUES (?, ?, ?, ?)', i.id, i.seller, i.filmed, JSON.stringify({ ...i, reports: 0 })); return { ok: true }; }
  dropItem(id) { this.sql.exec('DELETE FROM item WHERE id = ?', id); this.sql.exec('DELETE FROM report WHERE item = ?', id); }
  async takeDown(key, id) { const p = await this.who(key), r = p && this.one('SELECT json FROM item WHERE id = ? AND seller = ?', id, p.name); if (!r) return no('gone'); this.sql.exec('UPDATE item SET json = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(r.json), removed: true }), id); return { ok: true }; }
  // One phone counts once. The seller cannot see who said it.
  report(id, device, why) { const r = this.one('SELECT json, seller FROM item WHERE id = ?', id); if (!r) return no('gone'); this.sql.exec('INSERT OR IGNORE INTO flag VALUES (?, ?, ?, ?, ?, ?, ?)', id, device, r.seller, 'item', JSON.parse(r.json).item, WHYS.includes(why) ? why : 'code', Date.now()); this.sql.exec('INSERT OR IGNORE INTO report VALUES (?, ?)', id, device); const i = JSON.parse(r.json); i.reports = this.one('SELECT COUNT(*) n FROM report WHERE item = ?', id).n; this.sql.exec('UPDATE item SET json = ? WHERE id = ?', JSON.stringify(i), id); return { ok: true }; }
  // ---------- For the person who runs Perigon ----------
  // The owner signs in with Pi like everyone else. Their username is a Cloudflare secret called OWNER.
  isOwner(p) { return !!p && !!this.env.OWNER && p.name === this.env.OWNER.trim().toLowerCase(); }
  isClosed(who) { return !!who && !!this.one('SELECT who FROM closed WHERE who = ?', who); }
  // A rude or dangerous request. The person behind it is a username or part of a random browser number.
  flagAsk({ id, text, buyer }) { this.sql.exec('INSERT OR IGNORE INTO flag VALUES (?, ?, ?, ?, ?, ?, ?)', id, 'seller', buyer, 'ask', text, 'rude', Date.now()); return { ok: true }; }
  flags() { const out = new Map(); for (const f of this.sql.exec('SELECT * FROM flag ORDER BY at DESC LIMIT 300').toArray()) { const g = out.get(f.item) || { id: f.item, kind: f.kind, text: f.text, who: f.who, at: f.at, why: {}, live: f.kind === 'item' && this.item(f.item).ok, closed: this.isClosed(f.who) }; g.why[f.why] = (g.why[f.why] || 0) + 1; out.set(f.item, g); } return [...out.values()]; }
  async owner(key, { act, id, who }) {
    const p = await this.who(key); if (!this.isOwner(p)) return no('not-you'); who = String(who || '').trim().replace(/^@/, '').toLowerCase(); id = String(id || '');
    if (act === 'close') { if (!who.startsWith('guest:') && !this.get(who)) return no('nobody'); if (who === p.name) return no('yourself'); this.sql.exec('INSERT OR IGNORE INTO closed VALUES (?, ?)', who, Date.now()); for (const r of this.sql.exec('SELECT id FROM item WHERE seller = ?', who).toArray()) this.hide(r.id); this.sql.exec("UPDATE inbox SET state = 'closed' WHERE seller = ? AND state = 'new'", who); }
    if (act === 'open') this.sql.exec('DELETE FROM closed WHERE who = ?', who); if (act === 'down') this.hide(id);
    // "It is fine": the reports go, and the item is on the market again if its day is not over.
    if (act === 'fine') { this.sql.exec('DELETE FROM flag WHERE item = ?', id); this.sql.exec('DELETE FROM report WHERE item = ?', id); const r = this.one('SELECT json FROM item WHERE id = ?', id); if (r) this.sql.exec('UPDATE item SET json = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(r.json), reports: 0 }), id); }
    return { ok: true, now: Date.now(), flags: this.flags(), closed: this.sql.exec('SELECT who, at FROM closed ORDER BY at DESC LIMIT 100').toArray() };
  }
  hide(id) { const r = this.one('SELECT json FROM item WHERE id = ?', id); if (r) this.sql.exec('UPDATE item SET json = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(r.json), removed: true }), id); }
  short(name, seen = new Map()) { if (!seen.has(name)) { const c = this.card(name); seen.set(name, c && { username: c.username, shop: c.shop, mark: c.tickUntil > Date.now(), deals: c.record.checked + c.record.others, problems: c.record.problems }); } return seen.get(name); }
  face({ id, item, amount, cat, place, filmed, until, pictures, cover, seller }, seen) { return { id, item, amount, cat, place, filmed, until, pictures, cover, seller: this.short(seller, seen) }; }
  market({ cat, q, seller }) { const w = String(q || '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6), seen = new Map(); return { ok: true, now: Date.now(), items: this.items().filter(i => (!cat || i.cat === cat) && (!seller || i.seller === seller) && w.every(x => `${i.item} ${i.place} ${i.note}`.toLowerCase().includes(x))).slice(0, 60).map(i => this.face(i, seen)) }; }
  item(id) { const r = this.one('SELECT json FROM item WHERE id = ?', id), i = r && JSON.parse(r.json); return i && onMarket(i, Date.now()) ? { ok: true, now: Date.now(), ...this.face(i), note: i.note, code: i.code, name: i.seller } : no('gone'); }
  // Requests made to a seller by name wait here, so nobody has to send a link.
  ring(x) { this.sql.exec('INSERT OR REPLACE INTO inbox VALUES (?, ?, ?, ?, ?)', x.id, x.seller, Date.now(), 'new', JSON.stringify(x)); this.sql.exec('DELETE FROM inbox WHERE at < ?', Date.now() - 8 * DAY); }
  turn(id, state) { this.sql.exec('UPDATE inbox SET state = ? WHERE id = ?', state, id); }
  async me(key) {
    const p = await this.who(key); if (!p) return no('signed-out'); const deals = this.deals(p.name).sort((a, b) => b.accepted - a.accepted).slice(0, 40).map(({ id, item, amount, cur, by, accepted, done, problem }) => ({ id, item, amount, cur, by, accepted, done, problem }));
    return { ok: true, now: Date.now(), ...this.card(p.name), ...(this.isOwner(p) ? { owner: { waiting: this.flags().filter(f => !f.closed).length } } : {}), items: this.items('AND seller = ?', p.name).map(i => this.face(i)), inbox: this.sql.exec("SELECT at, state, json FROM inbox WHERE seller = ? AND (state = 'deal' OR state = 'new' AND (json LIKE '%\"kind\":\"deal\"%' OR at > ?)) ORDER BY at DESC LIMIT 40", p.name, Date.now() - DAY).toArray().map(r => ({ ...JSON.parse(r.json), at: r.at, state: r.state })), wallet: p.wallet ? p.wallet.slice(0, 6) + '…' : '', digits: p.digits || '', handle: p.handle || '', browsers: this.one('SELECT COUNT(*) n FROM device WHERE name = ?', p.name).n, deals };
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
    const w = await this.who(key); if (!w) return no('signed-out'); const p = this.get(w.name), r = record(this.deals(p.name), p.name, Date.now()), stays = r.problems + r.open > 0 || !!w.closed; this.sql.exec('DELETE FROM device WHERE name = ?', p.name); this.sql.exec('DELETE FROM pair WHERE name = ?', p.name); this.sql.exec('DELETE FROM item WHERE seller = ?', p.name); this.sql.exec('DELETE FROM inbox WHERE seller = ?', p.name);
    if (stays) this.put({ name: p.name, username: p.username, uids: p.uids, wallet: p.wallet, walletAt: p.walletAt, tickUntil: 0, joined: p.joined }); else for (const t of ['person', 'wallet']) this.sql.exec(`DELETE FROM ${t} WHERE name = ?`, p.name); if (!stays) this.sql.exec('DELETE FROM deal WHERE seller = ?', p.name); return { ok: true, stays };
  }
  // Asked before a person pays, when Pi already tells us the wallet, so nobody pays for a mark they cannot get.
  mayPay({ username, wallet }) { if (this.isClosed(String(username).toLowerCase())) return 'Perigon closed this account, so it cannot get the blue tick'; const o = wallet && this.one('SELECT name FROM wallet WHERE wallet = ?', wallet); return o && o.name !== String(username).toLowerCase() ? 'This Pi wallet already belongs to another Perigon account' : ''; }
  // Called only after tickPayment() has said yes. The payment number makes a repeat return the first answer.
  paid({ id, uid, username, wallet }) {
    const old = this.one('SELECT json FROM paid WHERE id = ?', id); if (old) return JSON.parse(old.json); const now = Date.now(), name = String(username || '').toLowerCase();
    const t = this.rules(name, wallet, r => { const s = r.signIn({ uid, username }, now); if (!s.ok) return s; const p = s.person; p.username = username; const fresh = p.tickUntil < now, x = r.tick(p, wallet, now); if (x.ok && fresh) p.tickSince = now; return { ...x, until: p.tickUntil }; }), out = { tick: t.ok, tickWhy: t.why || '', until: t.until };
    this.sql.exec('INSERT INTO paid VALUES (?, ?, ?)', id, name, JSON.stringify(out)); return out;
  }
  // Empties the market, the waiting requests and the deals of the test site, 40 at a time. Accounts, wallets and blue ticks stay.
  async fresh() {
    if (this.env.PI_NETWORK === 'mainnet') return no('only-on-the-test-site'); const ids = this.sql.exec('SELECT id FROM item UNION SELECT id FROM inbox UNION SELECT id FROM deal LIMIT 40').toArray().map(r => r.id);
    await Promise.all(ids.map(async id => { await this.env.CHECKS.get(this.env.CHECKS.idFromName(id)).wipe(); for (const t of ['item', 'inbox', 'deal']) this.sql.exec(`DELETE FROM ${t} WHERE id = ?`, id); this.sql.exec('DELETE FROM report WHERE item = ?', id); }));
    return { ok: true, deleted: ids.length, left: this.one('SELECT (SELECT COUNT(*) FROM item) + (SELECT COUNT(*) FROM inbox) + (SELECT COUNT(*) FROM deal) n').n };
  }
  // Each request keeps its own deal. The book holds a copy, so the record can be counted.
  deal(d) { this.sql.exec('INSERT OR REPLACE INTO deal VALUES (?, ?, ?, ?)', d.id, d.seller, d.buyer, JSON.stringify(d)); }
}
