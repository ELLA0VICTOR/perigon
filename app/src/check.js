import { DurableObject } from 'cloudflare:workers'; import { live, newCode, mayFilm, codeSeen, match, verdict, record, ASK_HOURS, CODE_MINUTES, TRIES, READS } from '../../rules/rules.js'; import { lab } from './lab.js'; import { mask } from './short.js'; import { print } from './film.js'; import { last4 } from './words.js';
const LEN = 8000, LATE = 4000, GREY = 72, MAX = 90, BIG = 300000, CLAIMS = 5, CODES = 5, KEEP_DAYS = 7;
const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const no = why => ({ ok: false, why });
// One object per request. It holds the ask, the film and the answer, and deletes itself.
// The seller is never told what the buyer typed, and the buyer never sees the code: each side proves its own half.
export class Check extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.blockConcurrencyWhile(async () => { this.c = await ctx.storage.get('c') || null; }); }
  save() { return this.ctx.storage.put('c', this.c); }
  async alarm() { this.over = true; try { this.ws?.close(1000, 'ended'); } catch {} this.c = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  state(now = Date.now()) { const c = this.c; return !c ? 'gone' : c.declined ? 'declined' : c.sent ? 'sent' : now > c.ask.expires ? 'expired' : 'open'; }
  async ask({ id, item, amount, cur, contact, show }) {
    if (this.c) return null; const now = Date.now(), key = hex(); this.c = { id, ask: { key, item, amount, cur, contact, show, made: now, expires: now + ASK_HOURS * 3600000 }, seller: null, claims: 0, code: null, codes: 0, tries: 0, live: 'not-filmed', film: null, sent: 0, declined: '', typed: '', reads: 0 };
    await this.save(); await this.ctx.storage.setAlarm(now + (ASK_HOURS + 24) * 3600000); return { ok: true, id, key };
  }
  // What anyone with the link may see. Opening it changes nothing, because chat apps open links by themselves.
  open(key) { const c = this.c, state = this.state(); if (state !== 'open') return { ok: true, state }; const { item, amount, cur, show } = c.ask, mine = !!c.seller && c.seller.key === key; return { ok: true, state, item, amount, cur, show, mine, filmed: mine && c.live === '' ? c.film : null, triesLeft: TRIES - c.tries }; }
  code() { const c = this.c; if (c.codes >= CODES) return false; c.codes++; c.code = { text: newCode(crypto.getRandomValues(new Uint8Array(64))), made: Date.now(), filmed: 0 }; c.live = 'not-filmed'; c.film = null; return true; }
  give() { const c = this.c; return { ok: true, key: c.seller.key, code: c.code.text, until: c.code.made + CODE_MINUTES * 60000, now: Date.now(), triesLeft: TRIES - c.tries }; }
  // The seller types their own number and gets a code. Until something is sent they may start again in another browser,
  // because chat apps often block the camera.
  async claim({ contact }) {
    const c = this.c; contact = last4(contact); if (this.state() !== 'open') return no(this.state()); if (match(contact, contact) !== 'same') return no('contact'); if (c.tries >= TRIES) return no('no-tries-left'); if (c.claims >= CLAIMS || !this.code()) return no('too-many');
    this.stop(); c.claims++; c.seller = { key: hex(), contact }; await this.save(); return this.give();
  }
  async fresh({ key }) { const c = this.c; if (this.state() !== 'open') return no(this.state()); if (!key || c.seller?.key !== key) return no('taken'); if (c.tries >= TRIES) return no('no-tries-left'); if (mayFilm({ made: c.code.made, tries: c.tries }, Date.now()) && !this.code()) return no('too-many'); await this.save(); return this.give(); }
  async decline({ key, why }) { const c = this.c; if (this.state() !== 'open') return no(this.state()); if (c.seller && c.seller.key !== key) return no('taken'); c.declined = why === 'report' ? 'report' : 'not-mine'; this.stop(); await this.save(); if (why === 'report') await lab(this.env).note('request reported', { item: c.ask.item, show: c.ask.show }); return { ok: true }; }
  async send({ key }) { const c = this.c, now = Date.now(); if (this.state() !== 'open') return no(this.state()); if (!key || c.seller?.key !== key) return no('taken'); if (c.live !== '') return no('not-filmed'); c.sent = now; await this.save(); await this.ctx.storage.setAlarm(now + KEEP_DAYS * 864e5); return { ok: true }; }
  // The buyer's side. rules.js decides what they are told. Pictures are held back until the numbers match.
  answer() { const c = this.c; return c.sent ? { at: c.sent, contact: c.seller.contact, live: c.live, seen: false, code: c.code, typed: c.typed, tryNo: c.tries, person: null } : null; }
  told(key) { const c = this.c, now = Date.now(); return verdict({ ...c.ask, asker: c.ask.key }, this.answer(), key || '', record([], '', now), now); }
  view({ key }) {
    if (!this.c) return { ok: true, state: 'gone' }; const c = this.c, now = Date.now(); if (key !== c.ask.key) return { ok: true, state: 'done', verdict: { level: 'stop', say: 'made-for-someone-else', notes: [] } };
    const { item, amount, cur, show, made, expires } = c.ask, base = { ok: true, now, item, amount, cur, show, made, expires, sent: c.sent, filmed: c.code?.filmed || 0, tryNo: c.tries }; if (c.declined) return { ...base, state: 'done', verdict: { level: 'stop', say: c.declined === 'report' ? 'seller-refused' : 'not-theirs', notes: [] } };
    const v = this.told(key); if (v.say === 'waiting') return { ...base, state: 'waiting', filming: !!c.seller }; if (v.say === 'type-the-code') return { ...base, state: 'read', pictures: c.film.pictures, readsLeft: READS - c.reads };
    return { ...base, state: 'done', verdict: v, pictures: v.level === 'stop' ? 0 : c.film.pictures };
  }
  // The buyer types what they see on the paper. One slip is allowed, because handwriting can be unclear.
  async read({ key, typed }) {
    const c = this.c; if (!c || key !== c.ask.key) return no('gone'); if (this.told(key).say !== 'type-the-code') return this.view({ key }); const t = String(typed || '').slice(0, 12), said = codeSeen(c.code, t); if (said === 'not-typed') return no('empty');
    c.reads++; const again = said === 'wrong-code' && c.reads < READS; if (!again) c.typed = t; await this.save(); if (this.env.NOTES === 'yes') await lab(this.env).note('code read', { said: said || 'same', reads: c.reads, tryNo: c.tries }); return again ? { ok: true, again: true } : this.view({ key });
  }
  async picture(n, key) { const c = this.c; if (!c?.film || !key) return null; const seller = c.seller?.key === key, buyer = key === c.ask.key && c.sent && ['type-the-code', 'live-but-unknown', 'live-and-checked'].includes(this.told(key).say); return seller || buyer ? await this.ctx.storage.get('jpg:' + n) || null : null; }

  // ---------- Filming ----------
  stop() { this.turn = (this.turn || 0) + 1; this.over = true; try { this.ws?.close(1000, 'stopped'); } catch {} }
  async fetch() {
    const [out, ws] = Object.values(new WebSocketPair()); ws.accept(); ws.binaryType = 'arraybuffer'; let mine = 0; const quit = why => { try { ws.send(JSON.stringify({ t: 'no', why })); ws.close(1000, why); } catch {} };
    const wait = setTimeout(() => mine || quit('no-hello'), 10000);
    ws.addEventListener('message', async e => {
      if (mine) { if (mine === this.turn) this.got(e.data); return; } if (typeof e.data !== 'string') return; let m; try { m = JSON.parse(e.data.slice(0, 3000)); } catch { return quit('bad'); }
      const c = this.c, state = this.state(); if (state !== 'open') return quit(state); if (!m.key || c.seller?.key !== m.key) return quit('taken'); const why = mayFilm({ made: c.code.made, tries: c.tries }, Date.now()); if (why) return quit(why);
      this.stop(); mine = this.turn; clearTimeout(wait); this.over = false; this.ws = ws; this.frames = []; this.bytes = 0; this.shoot = null; this.info = m; c.tries++; c.live = 'not-finished'; c.film = null; c.code.filmed = 0;
      await this.save(); for (const p of ['jpg:', 'grey:']) await this.ctx.storage.delete([...(await this.ctx.storage.list({ prefix: p, limit: 128 })).keys()]); this.at(30000, () => this.shoot || this.judge('no picture came')); this.say({ t: 'go' });
    });
    const end = why => { clearTimeout(wait); if (mine && mine === this.turn) this.judge(why); }; ws.addEventListener('close', () => end('connection closed')); ws.addEventListener('error', () => end('connection broke')); return new Response(null, { status: 101, webSocket: out });
  }
  at(ms, f) { const t = this.turn; setTimeout(() => { if (t === this.turn && !this.over) f(); }, ms); }
  say(o) { try { this.ws.send(JSON.stringify(o)); } catch {} }
  got(data) {
    const at = Date.now(); if (this.over) return; if (typeof data === 'string') { let m; try { m = JSON.parse(data.slice(0, 1000)); } catch { return; } if (m.t === 'done') { this.info.skipped = +m.skipped || 0; this.judge(''); } return; }
    const b = new Uint8Array(data); if (b.length < GREY + 100 || b.length > BIG || b[GREY] !== 0xff || b[GREY + 1] !== 0xd8 || this.frames.length >= MAX) return; let sum = 0; for (let i = 0; i < GREY; i++) sum += b[i];
    const n = this.frames.length, keep = { ['jpg:' + n]: data.slice(GREY) }; if (this.env.NOTES === 'yes') keep['grey:' + n] = data.slice(0, GREY); this.ctx.storage.put(keep); this.frames.push({ at, light: sum / GREY, print: print(b) }); this.bytes += b.length - GREY;
    if (!this.shoot) { this.shoot = { start: at }; this.c.code.filmed = at; this.say({ t: 'started' }); this.at(LEN, () => this.say({ t: 'stop' })); this.at(LEN + LATE + 500, () => this.judge('no end came')); }
  }
  async judge(note) {
    if (this.over) return; this.over = true; const c = this.c, ws = this.ws, f = this.frames, t = f.map(x => x.at - (this.shoot?.start || 0)), said = live(this.shoot, f), i = this.info;
    c.live = said; c.film = said ? null : { pictures: f.length, bytes: this.bytes, seconds: t.at(-1) / 1000 }; await this.save();
    if (this.env.NOTES === 'yes') { await this.ctx.storage.put('times', t); await lab(this.env).check(c.id); await lab(this.env).note('camera', { said, tryNo: c.tries, pictures: f.length, bytes: this.bytes, longestGap: t.reduce((g, x, n) => n ? Math.max(g, x - t[n - 1]) : 0, 0), seconds: t.length ? t.at(-1) / 1000 : 0, note, where: mask(i.where).slice(0, 200), device: String(i.device || '').slice(0, 300), size: String(i.size || '').slice(0, 20), skipped: i.skipped || 0, codeSeconds: +i.codeSeconds || 0, film: c.id, light: f.map(x => Math.round(x.light)), times: t, prints: f.map(x => x.print) }); }
    try { ws.send(JSON.stringify({ t: 'result', said, pictures: f.length, triesLeft: TRIES - c.tries })); } catch {} setTimeout(() => { try { ws.close(1000, 'done'); } catch {} }, 500);
  }
  async replay() { return { times: await this.ctx.storage.get('times') || [], greys: [...(await this.ctx.storage.list({ prefix: 'grey:' })).entries()].sort((a, b) => a[0].slice(5) - b[0].slice(5)).map(([, v]) => [...new Uint8Array(v)]) }; }
}
