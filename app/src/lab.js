import { DurableObject } from 'cloudflare:workers'; import { People } from '../../rules/rules.js'; import { mask } from './short.js';
export const lab = env => env.LAB.get(env.LAB.idFromName('all'));
// The notebook of Stage 1: every sign-in, every payment, every camera try. Results are kept without names.
export class Lab extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS seen (at INTEGER, name TEXT, uid TEXT, wallet TEXT);
      CREATE TABLE IF NOT EXISTS paid (id TEXT PRIMARY KEY, result TEXT);
      CREATE TABLE IF NOT EXISTS people (k INTEGER PRIMARY KEY, json TEXT);
      CREATE TABLE IF NOT EXISTS films (id TEXT PRIMARY KEY, at INTEGER);
      CREATE TABLE IF NOT EXISTS checks (id TEXT PRIMARY KEY, at INTEGER);
      CREATE TABLE IF NOT EXISTS log (at INTEGER, kind TEXT, json TEXT);`);
  }
  // The People rules work in memory, so they are loaded and saved around each use.
  people(use) {
    const p = new People(), row = this.sql.exec('SELECT json FROM people WHERE k = 1').toArray()[0];
    if (row) { const s = JSON.parse(row.json); p.byName = new Map(s.names); p.byWallet = new Map(s.wallets); }
    const r = use(p); this.sql.exec('INSERT OR REPLACE INTO people VALUES (1, ?)', JSON.stringify({ names: [...p.byName], wallets: [...p.byWallet] })); return r;
  }
  before(col, v) { if (!v) return null; const r = this.sql.exec(`SELECT COUNT(*) n, MIN(at) first FROM seen WHERE ${{ name: 'name', uid: 'uid', wallet: 'wallet' }[col]} = ?`, v).one(); return { times: r.n, first: r.first }; }
  number(name) { return 'person ' + (1 + [...new Set(this.sql.exec('SELECT name FROM seen ORDER BY rowid').toArray().map(r => r.name))].indexOf(name)); }
  // On Mainnet (NOTES is not "yes") nothing is written down except whether a payment was confirmed, with 6 letters of the wallet.
  note(kind, o) { if (this.env.NOTES !== 'yes' && kind !== 'tickPayment') return; this.sql.exec('INSERT INTO log VALUES (?, ?, ?)', Date.now(), kind, mask(JSON.stringify(o)).slice(0, 12000)); }
  signIn({ uid, username, where }) {
    const now = Date.now(), name = String(username || '').toLowerCase(), r = this.people(p => p.signIn({ uid, username }, now)); if (!r.ok) return r;
    const out = { ok: true, name: this.before('name', name), uid: this.before('uid', uid), wallet: r.person.wallet, uids: r.person.uids.length };
    this.sql.exec('INSERT INTO seen VALUES (?, ?, ?, NULL)', now, name, uid);
    this.note('sign-in', { who: this.number(name), where, usernameSeenBefore: out.name.times, userNumber: uid.slice(0, 6), userNumberSeenBefore: out.uid.times, userNumbersForThisPerson: out.uids, walletOnRecord: !!out.wallet });
    return out;
  }
  // Called once tickPayment() has said yes. The payment number makes a repeat return the first answer.
  paid({ id, uid, username, wallet }) {
    const old = this.sql.exec('SELECT result FROM paid WHERE id = ?', id).toArray()[0]; if (old) return JSON.parse(old.result);
    const now = Date.now(), name = String(username || '').toLowerCase(), t = this.people(p => { const s = p.signIn({ uid, username }, now); return s.ok ? { ...p.tick(s.person, wallet, now), uids: s.person.uids.length } : s; });
    const out = { tick: t.ok, tickWhy: t.why || '', walletBefore: this.before('wallet', wallet), uids: t.uids };
    this.sql.exec('INSERT INTO seen VALUES (?, ?, ?, ?)', now, name, uid, wallet); this.sql.exec('INSERT INTO paid VALUES (?, ?)', id, JSON.stringify(out));
    this.note('payment counted', { who: this.number(name), userNumber: uid.slice(0, 6), wallet: wallet.slice(0, 6), walletSeenBefore: out.walletBefore.times, tick: t.ok, why: t.why });
    return out;
  }
  check(id) { this.sql.exec('INSERT OR IGNORE INTO checks VALUES (?, ?)', id, Date.now()); }
  results() { return { pictures: this.sql.exec('SELECT (SELECT COUNT(*) FROM films) + (SELECT COUNT(*) FROM checks) n').one().n, log: this.sql.exec('SELECT * FROM log ORDER BY rowid').toArray().map(r => ({ at: r.at, kind: r.kind, ...JSON.parse(r.json.endsWith('}') ? r.json : '{"cut":true}') })) }; }
  // Deletes 40 test films at a time, because the free plan limits how many objects one call may reach.
  // On Mainnet it touches only the old Stage 1 films, never a real person's request.
  async wipe() {
    const table = this.sql.exec('SELECT COUNT(*) n FROM films').one().n || this.env.PI_NETWORK === 'mainnet' ? 'films' : 'checks', at = table === 'films' ? this.env.FILMS : this.env.CHECKS, ids = this.sql.exec(`SELECT id FROM ${table} LIMIT 40`).toArray().map(r => r.id);
    await Promise.all(ids.map(async id => { const o = at.get(at.idFromName(id)); await o.wipe(); this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, id); }));
    return { deleted: ids.length, left: this.results().pictures };
  }
}
