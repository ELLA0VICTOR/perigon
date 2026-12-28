import { DurableObject } from 'cloudflare:workers'; import { itemUntil, live, newCode, mayFilm, codeSeen, match, verdict, record, ASK_HOURS, CODE_MINUTES, TRIES, READS } from '../../rules/rules.js'; import { lab } from './lab.js'; import { mask } from './short.js'; import { print } from './film.js'; import { last4, badText, tidy } from './words.js'; import { book } from './book.js';
const LEN = 8000, LATE = 4000, GREY = 72, MAX = 90, BIG = 300000, CLAIMS = 5, CODES = 5, KEEP_DAYS = 7;
const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const no = why => ({ ok: false, why });
// One object per request. It holds the ask, the film and the answer, and deletes itself.
// The seller is never told what the buyer typed, and the buyer never sees the code: each side proves its own half.
export class Check extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.blockConcurrencyWhile(async () => { this.c = await ctx.storage.get('c') || null; }); }
  save() { return this.ctx.storage.put('c', this.c); }
  // A film goes after 7 days. When both sides accepted a deal, two pictures stay 30 days and the note itself stays until
  // 30 days after both tap Done, or 12 months when it was never finished.
  async alarm() {
    const c = this.c, d = c?.deal, now = Date.now(), DAY = 864e5; if (c?.kind === 'post') { await book(this.env).dropItem(c.id); return this.wipe(); } if (!d?.accepted) return this.wipe(); const end = d.done[0] && d.done[1] ? Math.max(...d.done) + 30 * DAY : d.accepted + 365 * DAY, half = d.accepted + 30 * DAY; if (now >= end) return this.wipe();
    const last = c.film ? c.film.pictures - 1 : 0, keep = now >= half || !c.film ? [] : [Math.round(last * .3), last].map(n => 'jpg:' + n); for (const p of ['jpg:', 'grey:']) await this.ctx.storage.delete([...(await this.ctx.storage.list({ prefix: p, limit: 128 })).keys()].filter(k => !keep.includes(k)));
    if (now >= half) await this.ctx.storage.delete('cover'); c.stills = keep.map(k => +k.slice(4)); c.thin = true; await this.save(); await this.ctx.storage.setAlarm(now < half ? Math.min(half, end) : Math.min(end, now + 30 * DAY));
  }
  async wipe() { this.over = true; try { this.ws?.close(1000, 'ended'); } catch {} this.c = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  // A market item uses the same camera and the same code, but it is never a request, so nobody else may claim or answer it.
  state(now = Date.now(), post = false) { const c = this.c; return !c || (c.kind === 'post') !== post ? 'gone' : c.declined ? 'declined' : c.sent ? 'sent' : now > c.ask.expires ? 'expired' : 'open'; }
  async post({ id, item, cat, amount, note, place, person }) {
    if (this.c) return null; const now = Date.now(); this.c = { id, kind: 'post', ask: { item, cat, amount, cur: 'Pi', note, place, contact: '', made: now, expires: now + 3600000 }, seller: { key: hex(), name: person.name, username: person.username }, claims: 1, code: null, codes: 0, tries: 0, live: 'not-filmed', film: null, sent: 0, declined: '' };
    this.code(); await this.save(); await this.ctx.storage.setAlarm(now + 2 * 3600000); return { ...this.give(), id };
  }
  async publish({ key }) {
    const c = this.c; if (this.state(Date.now(), true) !== 'open') return no(c?.kind === 'post' && c.sent ? 'sent' : 'gone'); if (!key || c.seller.key !== key) return no('taken'); if (c.live !== '') return no('not-filmed'); const filmed = c.code.filmed, until = itemUntil(filmed), { item, cat, amount, note, place } = c.ask;
    const r = await book(this.env).addItem({ id: c.id, seller: c.seller.name, item, cat, amount, note, place, code: c.code.text, filmed, until, live: '', pictures: c.film.pictures, cover: Math.round(c.film.pictures * .12) }); if (!r.ok) return r; c.sent = Date.now(); await this.save(); await this.ctx.storage.setAlarm(until); return { ok: true, id: c.id };
  }
  async shown(n) { const c = this.c; return c?.kind === 'post' && c.sent && Date.now() < itemUntil(c.code.filmed) ? await this.ctx.storage.get('jpg:' + n) || null : null; }
  // A buyer on the market can go straight to a deal, with no private film.
  async order({ id, item, amount, by, reach, person, buyer, checked, pic }) {
    if (this.c) return null; if (pic) await this.ctx.storage.put('cover', pic); const now = Date.now(), key = hex(); this.c = { id, direct: true, ask: { key, item, amount, cur: 'Pi', contact: '@' + person.name, show: '', want: person.name, buyer, checked, made: now, expires: now + KEEP_DAYS * 864e5 }, seller: { key: '', name: person.name, username: person.username, contact: '@' + person.name }, claims: 0, code: null, codes: 0, tries: 0, live: 'not-filmed', film: null, sent: now, declined: '', typed: '', reads: 0, reach: [reach, ''], deal: { amount, by, made: now, accepted: 0, refused: 0, done: [0, 0], problem: null } };
    await this.save(); await this.ctx.storage.setAlarm(now + KEEP_DAYS * 864e5); await book(this.env).ring({ id, seller: person.name, kind: 'deal', item, amount, cur: 'Pi' }); return { ok: true, id, key };
  }
  async ask({ id, item, amount, cur, contact, show, want, buyer, checked, market, pic }) {
    if (this.c) return null; if (pic) await this.ctx.storage.put('cover', pic); const now = Date.now(), key = hex(); this.c = { id, ask: { key, item, amount, cur, contact, show, want, buyer, checked, market: !!market, made: now, expires: now + ASK_HOURS * 3600000 }, seller: null, claims: 0, code: null, codes: 0, tries: 0, live: 'not-filmed', film: null, sent: 0, declined: '', typed: '', reads: 0 };
    await this.save(); await this.ctx.storage.setAlarm(now + (ASK_HOURS + 24) * 3600000); if (want) await book(this.env).ring({ id, seller: want, kind: 'film', item, amount, cur, show }); return { ok: true, id, key };
  }
  // What anyone with the link may see. Opening it changes nothing, because chat apps open links by themselves.
  open(key) { const c = this.c, state = this.state(), mine = !!c?.seller && c.seller.key === key; if (state !== 'open') return { ok: true, state, mine }; const { item, amount, cur, show, want } = c.ask; return { ok: true, state, item, amount, cur, show, want, kind: c.ask.contact.startsWith('@') ? 'name' : 'number', mine, filmed: mine && c.live === '' ? c.film : null, triesLeft: TRIES - c.tries }; }
  code() { const c = this.c; if (c.codes >= CODES) return false; c.codes++; c.code = { text: newCode(crypto.getRandomValues(new Uint8Array(64))), made: Date.now(), filmed: 0 }; c.live = 'not-filmed'; c.film = null; return true; }
  give() { const c = this.c; return { ok: true, key: c.seller.key, code: c.code.text, until: c.code.made + CODE_MINUTES * 60000, now: Date.now(), triesLeft: TRIES - c.tries, as: c.seller.name ? c.seller.username : '' }; }
  // The seller types their own number and gets a code. Until something is sent they may start again in another browser,
  // because chat apps often block the camera.
  // Someone signed in to Perigon does not type it again: it is fixed in their account, so a cheat cannot talk them into another one.
  async claim({ contact, me }) {
    const p = me ? await book(this.env).who(me) : null, c = this.c; contact = last4(contact); if (this.state() !== 'open') return no(this.state()); if (p?.closed) return no('closed'); if (c.ask.want && p?.name !== c.ask.want) return no('not-you'); const at = c.ask.contact.startsWith('@'), kind = at ? 'handle' : 'digits';
    if (c.ask.market) contact = c.ask.contact; else if (p?.[kind]) contact = p[kind]; if (match(contact, contact) !== 'same' || contact.startsWith('@') !== at) return no('contact'); if (c.tries >= TRIES) return no('no-tries-left'); if (c.claims >= CLAIMS) return no('too-many'); if (p && !await this.env.METER.get(this.env.METER.idFromName('all')).add('seller-' + p.name, 1, 20)) return no('enough'); if (this.state() !== 'open') return no(this.state()); if (!this.code()) return no('too-many');
    if (p && !p[kind] && !c.ask.market) await book(this.env).setContact(p.name, contact);
    this.stop(); c.claims++; c.seller = { key: hex(), contact, ...(p ? { name: p.name, username: p.username, deviceAt: p.deviceAt, contactAt: p[kind + 'At'] || Date.now() } : {}) }; await this.save(); return this.give();
  }
  async fresh({ key }) { const c = this.c, state = this.state(Date.now(), c?.kind === 'post'); if (state !== 'open') return no(state); if (!key || c.seller?.key !== key) return no('taken'); if (c.tries >= TRIES) return no('no-tries-left'); if (mayFilm({ made: c.code.made, tries: c.tries }, Date.now()) && !this.code()) return no('too-many'); await this.save(); return this.give(); }
  async decline({ key, why }) { const c = this.c; if (this.state() !== 'open') return no(this.state()); if (c.seller && c.seller.key !== key) return no('taken'); c.declined = why === 'report' ? 'report' : 'not-mine'; this.stop(); await this.save(); if (c.ask.want) await book(this.env).turn(c.id, 'closed'); if (why === 'report') await book(this.env).flagAsk({ id: c.id, text: `${c.ask.item}: ${c.ask.show}`, buyer: c.ask.buyer }); return { ok: true }; }
  async send({ key }) { const c = this.c, now = Date.now(); if (this.state() !== 'open') return no(this.state()); if (!key || c.seller?.key !== key) return no('taken'); if (c.live !== '') return no('not-filmed'); c.sent = now; await this.save(); await this.ctx.storage.setAlarm(now + KEEP_DAYS * 864e5); if (c.ask.want) await book(this.env).turn(c.id, 'closed'); return { ok: true }; }
  // The buyer's side. rules.js decides what they are told. Pictures are held back until the numbers match.
  answer(person) { const c = this.c, s = c.seller; return c.sent ? { at: c.sent, contact: c.seller.contact, live: c.live, seen: false, code: c.code, typed: c.typed, tryNo: c.tries, person: person || (s.name ? { name: s.name, tickUntil: 0 } : null), deviceAt: s.deviceAt || 0, contactAt: s.contactAt || 0 } : null; }
  told(key, card) { const c = this.c, now = Date.now(); return verdict({ ...c.ask, asker: c.ask.key }, this.answer(card), key || '', card?.record || record([], '', now), now); }
  async view({ key }) {
    if (!this.c || this.c.kind === 'post') return { ok: true, state: 'gone' }; const c = this.c, now = Date.now(); if (key !== c.ask.key) return { ok: true, state: 'done', verdict: { level: 'stop', say: 'made-for-someone-else', notes: [] } };
    const { item, amount, cur, show, made, expires } = c.ask, base = { ok: true, now, item, amount, cur, show, want: c.ask.want, made, expires, sent: c.sent, filmed: c.code?.filmed || 0, tryNo: c.tries }; if (c.declined) return { ...base, state: 'done', verdict: { level: 'stop', say: c.declined === 'report' ? 'seller-refused' : 'not-theirs', notes: [] } };
    if (c.direct) return { ...base, state: 'deal', deal: c.deal, seller: '@' + c.seller.username };
    const card = c.sent && c.seller.name ? await book(this.env).card(c.seller.name) : null, v = this.told(key, card); if (v.say === 'waiting') return { ...base, state: 'waiting', filming: !!c.seller }; if (v.say === 'type-the-code') return { ...base, state: 'read', pictures: c.film.pictures, readsLeft: READS - c.reads };
    return { ...base, state: 'done', verdict: v, pictures: v.level === 'stop' || c.thin ? 0 : c.film.pictures, deal: v.level === 'stop' ? null : c.deal || null, ...(v.level === 'known' ? { who: card } : {}) };
  }
  // The buyer types what they see on the paper. One slip is allowed, because handwriting can be unclear.
  async read({ key, typed }) {
    const c = this.c; if (!c || c.kind === 'post' || c.direct || !key || key !== c.ask.key) return no('gone'); if (this.told(key).say !== 'type-the-code') return this.view({ key }); const t = String(typed || '').slice(0, 12), said = codeSeen(c.code, t); if (said === 'not-typed') return no('empty');
    c.reads++; const again = said === 'wrong-code' && c.reads < READS; if (!again) c.typed = t; await this.save(); if (this.env.NOTES === 'yes') await lab(this.env).note('code read', { said: said || 'same', reads: c.reads, tryNo: c.tries }); return again ? { ok: true, again: true } : this.view({ key });
  }
  // One small picture for lists and deal notes. A market item's own picture was public already. Anything from a private film follows the same rule as the film.
  async face(key, me) {
    const c = this.c; if (!c) return null; const own = c.ask.want || c.seller?.name, side = !!key && (key === c.ask.key || key === c.seller?.key) || !!me && !!own && (await book(this.env).who(me))?.name === own; if (!side) return null;
    return await this.ctx.storage.get('cover') || (c.film ? await this.picture(c.stills?.[0] ?? Math.round((c.film.pictures - 1) * .3), key) : null);
  }
  async picture(n, key) { const c = this.c; if (!c?.film || !key || c.kind === 'post' && key !== c.seller.key) return null; const seller = c.seller?.key === key, buyer = key === c.ask.key && c.sent && ['type-the-code', 'live-but-unknown', 'live-and-checked'].includes(this.told(key).say); return seller || buyer ? await this.ctx.storage.get('jpg:' + n) || null : null; }

  // ---------- The deal note ----------
  // The buyer writes it, the seller accepts it, and later both tap Done. Perigon never touches the money.
  async side({ key, me }) { const c = this.c; if (!c?.sent || c.kind === 'post' || !key && !me) return -1; if (key === c.ask.key) return 0; if (key && key === c.seller.key) return 1; if (me && c.seller.name && (await book(this.env).who(me))?.name === c.seller.name) return 1; return -1; }
  async deal(b) {
    const side = await this.side(b), c = this.c, now = Date.now(); if (side < 0 || !c) return no('gone'); let d = c.deal; const act = b.act || 'see', say = () => { const t = tidy(b.text, 200); return t.length < 3 ? 'text' : badText(t) || t; };
    const show = () => ({ ok: true, side, now, item: c.ask.item, amount: c.ask.amount, cur: c.ask.cur, show: c.ask.show, market: !!(c.ask.market || c.direct), direct: !!c.direct, reach: d?.accepted ? (c.reach || [])[1 - side] || '' : '', stills: c.stills || (d?.accepted && c.film ? [Math.round((c.film.pictures - 1) * .3), c.film.pictures - 1] : []), thin: !!c.thin, counts: !!(c.ask.checked && c.seller.name), seller: c.seller.name ? '@' + c.seller.username : '', deal: d || null }); if (act === 'see') return show();
    if ((c.acts = (c.acts || 0) + 1) > 40) return no('too-many');
    if (act === 'write' && side === 0) { if (d?.accepted) return no('accepted'); if (!c.direct && !['unknown', 'known'].includes(this.told(c.ask.key).level)) return no('gone'); const reach = tidy(b.reach, 100); if (reach && badText(reach) === 'words') return no('words'); if ((c.ask.market || c.direct) && reach.length < 4 && !c.reach?.[0]) return no('reach'); const amount = Number(b.amount), by = Number(b.by); if (!(amount > 0 && amount < 1e12)) return no('price'); if (!(by > now - 864e5 && by < now + 120 * 864e5)) return no('day'); if (reach) c.reach = [reach, c.reach?.[1] || '']; if (c.ask.want) await book(this.env).turn(c.id, 'deal'); d = c.deal = { amount, by, made: now, accepted: 0, refused: 0, done: [0, 0], problem: null }; }
    else if (!d) return no('no-deal'); else if (act === 'accept' && side === 1) { if (d.accepted) return show(); if (d.refused || b.made !== d.made) return no('changed'); const reach = tidy(b.reach, 100); if (reach && badText(reach) === 'words') return no('words'); if ((c.ask.market || c.direct) && reach.length < 4) return no('reach'); c.reach = [c.reach?.[0] || '', reach]; d.accepted = now; if (c.ask.want) await book(this.env).turn(c.id, 'closed'); await this.ctx.storage.setAlarm(Math.max(c.sent + KEEP_DAYS * 864e5, now + 864e5)); }
    else if (act === 'refuse' && side === 1 && !d.accepted) { d.refused = now; if (c.ask.want) await book(this.env).turn(c.id, 'closed'); } else if (!d.accepted) return no('not-accepted');
    else if (act === 'done' && !(d.problem && !d.problem.settled)) d.done[side] ||= now; else if (act === 'problem' && side === 0 && !d.done[0] && !d.problem) { const t = say(); if (['text', 'words', 'link', 'number'].includes(t)) return no(t); d.problem = { at: now, text: t, reply: '', replyAt: 0, settled: 0 }; }
    else if (act === 'reply' && side === 1 && d.problem && !d.problem.reply) { const t = say(); if (['text', 'words', 'link', 'number'].includes(t)) return no(t); d.problem.reply = t; d.problem.replyAt = now; } else if (act === 'settle' && side === 0 && d.problem) { d.problem.settled ||= now; d.done[0] ||= now; } else return no('not-now');
    await this.save(); if (d.accepted) await book(this.env).deal({ id: c.id, seller: c.seller.name || 'guest:' + c.id, buyer: c.ask.buyer, checked: c.ask.checked, item: c.ask.item, amount: d.amount, cur: c.ask.cur, by: d.by, accepted: d.accepted, done: d.done, problem: d.problem }); return show();
  }

  // ---------- Filming ----------
  stop() { this.turn = (this.turn || 0) + 1; this.over = true; try { this.ws?.close(1000, 'stopped'); } catch {} }
  async fetch() {
    const [out, ws] = Object.values(new WebSocketPair()); ws.accept(); ws.binaryType = 'arraybuffer'; let mine = 0; const quit = why => { try { ws.send(JSON.stringify({ t: 'no', why })); ws.close(1000, why); } catch {} };
    const wait = setTimeout(() => mine || quit('no-hello'), 10000);
    ws.addEventListener('message', async e => {
      if (mine) { if (mine === this.turn) this.got(e.data); return; } if (typeof e.data !== 'string') return; let m; try { m = JSON.parse(e.data.slice(0, 3000)); } catch { return quit('bad'); }
      const c = this.c, state = this.state(Date.now(), c?.kind === 'post'); if (state !== 'open') return quit(state); if (!m.key || c.seller?.key !== m.key) return quit('taken'); const why = mayFilm({ made: c.code.made, tries: c.tries }, Date.now()); if (why) return quit(why);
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
