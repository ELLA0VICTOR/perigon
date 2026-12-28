import { Check } from './check.js'; import { Film } from './film.js'; import { Meter } from './meter.js'; import { Payments, network } from './till.js'; import { Lab, lab } from './lab.js'; import { Book, book } from './book.js'; import { piApi } from './pay.js'; import { short, mask } from './short.js'; import { PRICE, match } from '../../rules/rules.js'; import { tidy, badText, last4, CURS, SHOWS, CATS } from './words.js';
export { Book, Check, Film, Meter, Payments, Lab };
const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const pay = (env, id) => env.PAYMENTS.get(env.PAYMENTS.idFromName('pay:' + id)), check = (env, id) => env.CHECKS.get(env.CHECKS.idFromName(id)), meter = env => env.METER.get(env.METER.idFromName('all'));
const ID = /^[\w-]{6,80}$/, TX = /^[a-f0-9]{64}$/i, hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
// Asks Pi who is calling. Nothing the phone says about itself is used.
async function who(req, env) { const t = (req.headers.get('authorization') || '').match(/^Bearer ([\w.\-~+/=]{10,2000})$/)?.[1]; const me = t && await piApi(env).me(t).catch(() => null); return me?.uid ? me : null; }
// An internet address is never kept. Only a scrambled form of it counts how often it asks today.
const net = async (req, env) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode((env.ADMIN_KEY || '') + (req.headers.get('cf-connecting-ip') || 'local'))))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
const same = async (a, b) => { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), [x, y] = await Promise.all([h(a), h(b)]); return x.every((v, i) => v === y[i]); };
// Chat apps draw a preview of a link. It never shows the item or the price, because anyone in the chat can see it.
const page = (r, u) => { const a = path => u.pathname.startsWith(path), title = a('/a/') ? 'A buyer wants to see it first' : a('/s/') ? 'Ask this seller for proof before you pay' : a('/i/') ? 'Filmed today, on Perigon' : 'Perigon: filmed today, or it isn’t here', text = a('/a/') ? 'Film the item for them. It takes one minute and needs no app.' : 'A market where every item is filmed by its seller, on the day, with a new code beside it.'; const set = v => ({ element: e => { e.setAttribute('content', v); } }); return new HTMLRewriter().on('meta[property="og:image"]', set(u.origin + '/og.png')).on('meta[property="og:title"]', set(title)).on('meta[property="og:description"]', set(text)).transform(r); };
export default {
  async fetch(req, env) {
    const u = new URL(req.url), origin = req.headers.get('origin'), path = u.pathname, post = req.method === 'POST';
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== u.host)) return json({ error: 'Wrong site' }, 403);
    if (path === '/validation-key.txt') return env.VALIDATION_KEY ? new Response(env.VALIDATION_KEY.trim(), { headers: { 'content-type': 'text/plain' } }) : new Response('Not found', { status: 404 });
    if (path === '/api/config') return json({ price: PRICE, network: network(env), test: env.PI_NETWORK !== 'mainnet', pay: !!env.PI_NETWORK_API_KEY, pi: env.PI_PAGE || '' });
    // The test tools exist only on the test site.
    if (/^\/lab(\.html|\.js)?\/?$/.test(path) && env.NOTES !== 'yes') return path.endsWith('.js') ? new Response('Not found', { status: 404 }) : Response.redirect(u.origin + '/', 302);
    // The two links. Both serve the same page, and opening them changes nothing.
    if (path === '/' || /^\/[av]\/[a-f0-9]{32}$/.test(path) || /^\/s\/[\w.-]{1,40}$/.test(path) || /^\/i\/[\w-]{3,40}$/.test(path)) { const r = page(await env.ASSETS.fetch(new Request(new URL('/', u), req)), u); if (env.PI_NETWORK === 'mainnet' && !/^\/[av]\//.test(path)) return r; const q = new Response(r.body, r); q.headers.set('x-robots-tag', 'noindex'); return q; }
    if (path === '/api/checks' && post) {
      const b = await req.json().catch(() => ({})), from = /^[a-f0-9]{32}$/.test(b.from || '') ? await book(env).item(b.from) : null, market = !!from?.ok, item = market ? from.item : tidy(b.item, 60), show = SHOWS[b.show] || tidy(b.own, 60), amount = market ? from.amount : Number(b.amount), contact = market ? '@' + from.name : last4(b.contact), device = /^[a-f0-9]{32}$/.test(b.device || '') ? b.device : '';
      if (market) Object.assign(b, { cur: 'Pi', want: from.name }); else if (from) return json({ ok: false, why: 'gone' }, 400);
      if (item.length < 2) return json({ ok: false, why: 'item' }, 400); if (!(amount > 0 && amount < 1e12) || !CURS.includes(b.cur)) return json({ ok: false, why: 'price' }, 400); if (match(contact, contact) !== 'same') return json({ ok: false, why: 'contact' }, 400); if (show.length < 3) return json({ ok: false, why: 'show' }, 400);
      const bad = badText(item) || badText(show); if (bad) return json({ ok: false, why: bad }, 400); if (!device) return json({ ok: false, why: 'device' }, 400);
      const ip = await net(req, env);
      if (!await meter(env).add('phone-' + device, 1, +env.ASKS_PER_PHONE) || !await meter(env).add('net-' + ip, 1, +env.ASKS_PER_NET)) return json({ ok: false, why: 'enough' }, 429); if (!await meter(env).add('asks', 1, +env.ASKS_PER_DAY)) return json({ ok: false, why: 'full' }, 429);
      const id = hex(); const p = b.me ? await book(env).who(String(b.me)) : null; if (p?.closed || await book(env).isClosed('guest:' + device.slice(0, 16))) return json({ ok: false, why: 'closed' }, 403); const marked = !!p && p.tickUntil > Date.now(), want = /^[\w.-]{1,40}$/.test(b.want || '') ? b.want.toLowerCase() : ''; const asked = want && await book(env).card(want); if (want && (!asked || asked.closed)) return json({ ok: false, why: 'seller' }, 400);
      return json(await check(env, id).ask({ id, item, amount, cur: b.cur, contact, show, want, market, pic: market ? await check(env, from.id).shown(from.cover) : null, buyer: marked ? p.name : 'guest:' + device.slice(0, 16), checked: marked }));
    }
    let m = path.match(/^\/ws\/check\/([a-f0-9]{32})$/); if (m) { if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'Use the page' }, 426); return check(env, m[1]).fetch(req); }
    m = path.match(/^\/api\/checks\/([a-f0-9]{32})\/pictures\/(\d{1,2})$/); if (m) { const k = req.headers.get('x-key') || '', b = +m[2] === 99 ? await check(env, m[1]).face(k, req.headers.get('x-me') || '') : await check(env, m[1]).picture(+m[2], k); if (!b && +m[2] === 99) return new Response(null, { status: 204 }); return b ? new Response(b, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } }) : json({ error: 'Not found' }, 404); }
    m = path.match(/^\/api\/checks\/([a-f0-9]{32})\/(open|claim|fresh|decline|send|view|read|deal)$/); if (m && post) {
      const b = await req.json().catch(() => ({})), o = check(env, m[1]); if (m[2] === 'open') return json(await o.open(String(b.key || '')));
      if (m[2] === 'claim' && !await meter(env).add('films', 1, +env.FILMS_PER_DAY)) return json({ ok: false, why: 'full' }, 429); return json(await o[m[2]](b));
    }
    // ---------- The market ----------
    if (path === '/api/market' && post) { const b = await req.json().catch(() => ({})); return json(await book(env).market({ cat: CATS.includes(b.cat) ? b.cat : '', q: tidy(b.q, 60), seller: /^[\w.-]{1,40}$/.test(b.seller || '') ? b.seller.toLowerCase() : '' })); }
    if (path === '/api/items' && post) {
      const b = await req.json().catch(() => ({})), item = tidy(b.item, 60), note = tidy(b.note, 280), place = tidy(b.place, 40), amount = Number(b.amount); if (item.length < 3) return json({ ok: false, why: 'item' }, 400); if (!CATS.includes(b.cat)) return json({ ok: false, why: 'cat' }, 400); if (!(amount > 0 && amount < 1e7)) return json({ ok: false, why: 'price' }, 400); if (place.length < 2) return json({ ok: false, why: 'place' }, 400);
      for (const [k, v] of [['item', item], ['place', place], ['note', note]]) { const w = badText(v); if (w) return json({ ok: false, why: w, at: k }, 400); } const { why, person } = await book(env).mayPost(String(b.me || '')); if (why) return json({ ok: false, why }, 403); if (!person.shop) return json({ ok: false, why: 'shop' }, 403);
      if (!await meter(env).add('seller-' + person.name, 1, 20)) return json({ ok: false, why: 'enough' }, 429); if (!await meter(env).add('films', 1, +env.FILMS_PER_DAY)) return json({ ok: false, why: 'full' }, 429); const id = hex(); return json(await check(env, id).post({ id, item, cat: b.cat, amount, note, place, person: { name: person.name, username: person.username } }));
    }
    m = path.match(/^\/api\/items\/([a-f0-9]{32})\/pictures\/(\d{1,2})$/); if (m) { const b = await check(env, m[1]).shown(+m[2]); return b ? new Response(b, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=43200, immutable' } }) : json({ error: 'Not found' }, 404); }
    m = path.match(/^\/api\/items\/([a-f0-9]{32})(?:\/(publish|remove|report|want))?$/); if (m && post) {
      const b = await req.json().catch(() => ({})), id = m[1], device = /^[a-f0-9]{32}$/.test(b.device || '') ? b.device : ''; if (!m[2]) return json(await book(env).item(id)); if (m[2] === 'publish') return json(await check(env, id).publish({ key: String(b.key || '') })); if (m[2] === 'remove') return json(await book(env).takeDown(String(b.me || ''), id));
      if (!device) return json({ ok: false, why: 'device' }, 400); if (!await meter(env).add('phone-' + device, 1, 30)) return json({ ok: false, why: 'enough' }, 429); if (m[2] === 'report') return await meter(env).add('flag-' + await net(req, env), 1, 40) ? json(await book(env).report(id, device, String(b.why || ''))) : json({ ok: false, why: 'enough' }, 429);
      const it = await book(env).item(id), p = b.me ? await book(env).who(String(b.me)) : null, marked = !!p && p.tickUntil > Date.now(), by = Number(b.by), reach = tidy(b.reach, 100), amount = Number(b.amount); if (!it.ok) return json(it); if (p?.closed || await book(env).isClosed('guest:' + device.slice(0, 16))) return json({ ok: false, why: 'closed' }, 403); if (p?.name === it.name) return json({ ok: false, why: 'own' }, 400); if (!(amount > 0 && amount < 1e7)) return json({ ok: false, why: 'price' }, 400); if (!(by > Date.now() - 864e5 && by < Date.now() + 120 * 864e5)) return json({ ok: false, why: 'day' }, 400); if (reach.length < 4) return json({ ok: false, why: 'reach' }, 400); if (badText(reach) === 'words') return json({ ok: false, why: 'words' }, 400);
      const oid = hex(); return json(await check(env, oid).order({ id: oid, pic: await check(env, it.id).shown(it.cover), item: it.item, amount, by, reach, person: { name: it.name, username: it.seller.username }, buyer: marked ? p.name : 'guest:' + device.slice(0, 16), checked: marked }));
    }
    // A seller's own account, and the page anyone may see. The browser key is given after Pi's sign-in, or by a one-time link.
    m = path.match(/^\/api\/sellers\/([\w.-]{1,40})$/); if (m && post) { const c = await book(env).card(m[1]); return json(c && (c.tickUntil > Date.now() || c.record.checked + c.record.others + c.record.problems || c.closed) ? { ok: true, now: Date.now(), ...c } : { ok: false, why: 'none' }); }
    m = path.match(/^\/api\/me(?:\/(profile|pair|join|out|forget))?$/); if (m && post) { const b = await req.json().catch(() => ({})), k = String(b.key || ''), o = book(env); return json(!m[1] ? await o.me(k) : m[1] === 'profile' ? await o.profile(k, { shop: b.shop, digits: String(b.digits || ''), handle: String(b.handle || '') }) : m[1] === 'pair' ? await o.pair(k) : m[1] === 'join' ? await o.join(String(b.token || '')) : m[1] === 'out' ? await o.out(k, !!b.others) : await o.forget(k)); }
    if (path === '/api/owner' && post) { const b = await req.json().catch(() => ({})); return json(await book(env).owner(String(b.key || ''), { act: b.act, id: b.id, who: b.who })); }
    if (path === '/api/note' && post && env.NOTES !== 'yes') return json({ ok: true });
    if (path === '/api/note' && post) { const b = await req.json().catch(() => ({})); if (!['camera failed', 'pi said'].includes(b.kind) || !await meter(env).add('notes', 1, +env.NOTES_PER_DAY)) return json({ ok: false }, 400); await lab(env).note(b.kind, { text: String(b.text || '').slice(0, 1500), where: String(b.where || '').slice(0, 200), test: String(b.test || '').slice(0, 40), device: String(b.device || '').slice(0, 300) }); return json({ ok: true }); }
    if (path.startsWith('/api/admin/') && post) {
      if (!env.ADMIN_KEY || !await same(req.headers.get('x-admin-key') || '', env.ADMIN_KEY.trim())) return json({ error: 'Not found' }, 404);
      if (path === '/api/admin/results') return json(await lab(env).results()); if (path === '/api/admin/film') { const b = await req.json().catch(() => ({})); return /^[a-f0-9]{32}$/.test(b.id || '') ? json(await check(env, b.id).replay()) : json({ error: 'Bad request' }, 400); }
      if (path === '/api/admin/wipe') return json(await lab(env).wipe()); if (path === '/api/admin/fresh') return json(await book(env).fresh());
    }
    if (path.startsWith('/api/pi/') && post) {
      if (!env.PI_NETWORK_API_KEY) return json({ ok: false, why: 'Pi payments are not switched on yet.' }, 503);
      const b = await req.json().catch(() => ({})), good = ID.test(b.id || ''), tell = r => ({ ...r, fromPi: short(r.fromPi), fromChain: short(r.fromChain) });
      try {
        // Needs no sign-in: it only finishes a payment that Pi itself confirms, for the person who made it.
        if (path === '/api/pi/complete') { if (!good || (b.txid && !TX.test(b.txid))) return json({ ok: false, why: 'Bad request' }, 400); const r = await pay(env, b.id).complete(b.id, b.txid); if (!r.wait) await lab(env).note('tickPayment', { said: r.said ?? r.why, ok: r.ok, network: r.network, fromPi: short(r.fromPi), fromChain: short(r.fromChain) }); return json(tell(r)); }
        const me = await who(req, env); if (!me) return json({ ok: false, why: 'Please sign in with Pi again.' }, 401);
        if ((path === '/api/pi/signin' || path === '/api/pi/wallet') && env.NOTES !== 'yes') return json({ error: 'Not found' }, 404);
        if (path === '/api/pi/signin') { const r = await lab(env).signIn({ uid: me.uid, username: me.username, where: String(b.where || '').slice(0, 200) }); return json({ ...r, username: me.username, number: short(me.uid), wallet: short(r.wallet) }); }
        if (path === '/api/pi/enter') return json(await book(env).signIn({ uid: me.uid, username: me.username, key: String(b.key || '') }));
        if (path === '/api/pi/approve') return good ? json(await pay(env, b.id).approve(b.id, me)) : json({ ok: false, why: 'Bad request' }, 400);
        // What Pi answers after the wallet_address permission: once to the phone (sent here by the page), once to the server.
        if (path === '/api/pi/wallet') { const server = mask(JSON.stringify({ ...me, username: me.username ? '(given)' : undefined })), phone = mask(b.answer).slice(0, 1500); await lab(env).note('wallet_address permission', { phone, server }); return json({ ok: true, phone, server }); }
      } catch (e) { console.log('payment step failed', path, e.name); return json({ ok: false, wait: true, why: 'Pi did not answer. Please try again.' }, 502); }
    }
    if (path.startsWith('/api/') || path.startsWith('/ws/')) return json({ error: 'Not found' }, 404);
    return env.ASSETS.fetch(req);
  }
};
