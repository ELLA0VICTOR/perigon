// Perigon's rules, with no network and no storage. The server calls these and decides from the answer.
// Money is compared in one currency at a time. Times are milliseconds.
export const DAY = 86400000;
export const TICK_DAYS = 30, PRICE = 1, ASK_HOURS = 24, NEW_DAYS = 7, PAIR_DAYS = 90, SETTLE_HOURS = 24, REPLY_HOURS = 48;

// --- 1. Who is this? One record per person, even after they reset something. ---
// Pi's docs say uid changes when someone revokes the app's permission, so uid alone is not an identity.
// The username is the anchor, and a wallet may belong to one person only.
export class People {
  constructor() { this.byName = new Map(); this.byWallet = new Map(); }
  signIn({ uid, username }, now) {
    const name = String(username || '').toLowerCase(); if (!name || !uid) return { ok: false, why: 'no-username' };
    let p = this.byName.get(name);
    if (!p) { p = { name, uids: [], wallet: null, walletAt: 0, tickUntil: 0, joined: now }; this.byName.set(name, p); }
    if (!p.uids.includes(uid)) p.uids.push(uid);
    return { ok: true, person: p };
  }
  // Called only after tickPayment() has said yes.
  tick(person, wallet, now) {
    const owner = this.byWallet.get(wallet);
    if (owner && owner !== person.name) return { ok: false, why: 'wallet-used-by-someone-else' };
    const changed = !!person.wallet && person.wallet !== wallet;
    // An old wallet stays reserved to the same person, so it can't be passed on to a second account.
    this.byWallet.set(wallet, person.name);
    if (person.wallet !== wallet) { person.wallet = wallet; person.walletAt = now; }
    person.tickUntil = Math.max(now, person.tickUntil) + TICK_DAYS * DAY;
    return { ok: true, changed };
  }
}

// --- 2. Is this 1 Pi payment real? Pi's server and the public chain must both agree. ---
export function tickPayment(p, tx, want) {
  if (!p?.status || p.identifier !== want.id) return 'unknown-payment';
  if (p.direction !== 'user_to_app') return 'wrong-direction';
  if (p.network !== want.network) return 'wrong-network';
  if (p.user_uid !== want.uid) return 'someone-elses-payment';
  if (Number(p.amount) !== PRICE) return 'wrong-amount';
  if (p.metadata?.kind !== 'tick') return 'not-a-tick';
  if (p.status.cancelled || p.status.user_cancelled) return 'cancelled';
  if (!p.status.developer_completed || !p.status.transaction_verified || !p.transaction?.verified) return 'not-finished';
  if (!tx || tx.id !== p.transaction.txid || tx.successful !== true) return 'not-on-chain';
  if (tx.memo !== p.identifier) return 'chain-memo-differs';
  if (tx.from !== p.from_address || tx.to !== p.to_address || Number(tx.amount) !== PRICE || tx.asset !== 'native') return 'chain-differs';
  return '';
}

// --- 3. Is the person in the video the person I'm chatting with? ---
// The buyer types the last 4 digits of the number (or the @name) they are chatting with. The seller types their own.
const contact = s => { const t = String(s || '').trim().toLowerCase(); if (t.startsWith('@')) return '@' + t.slice(1).replace(/[^a-z0-9._]/g, ''); const d = t.replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; };
export const match = (buyerSaw, sellerSaid) => { const a = contact(buyerSaw), b = contact(sellerSaid); return !a || !b || a === '@' || b === '@' ? 'missing' : a === b ? 'same' : 'different'; };

// --- 4. Was it made for this buyer, just now? ---
// a) The pictures must arrive while the camera is running. This only stops a file sent in one go. A script that sends
//    ready-made pictures at the right speed passes live(), so live() alone is never proof. The written code is.
// frames: [{ at: server arrival time, light: 0..255 }], shoot: { start } set by the server when the first picture arrives.
export function live(shoot, frames, { len = 8000, late = 4000, gap = 2500 } = {}) {
  if (!shoot?.start || frames.length < 12) return 'too-few-pictures';
  const t = frames.map(f => f.at - shoot.start);
  if (t[0] > gap || t.at(-1) > len + late) return 'too-late';
  if (t.at(-1) < len * .75) return 'too-short';
  for (let i = 1; i < t.length; i++) if (t[i] < t[i - 1] || t[i] - t[i - 1] > gap) return 'broken-stream';
  const burst = t.filter(x => x > t.at(-1) - 400).length; if (burst > frames.length / 2) return 'sent-at-once';
  const mid = frames.map(f => f.light).sort((a, b) => a - b)[frames.length >> 1]; if (mid < 18) return 'too-dark';
  return '';
}
// b) The written code. It is made when the seller opens the link, and the seller films it on paper beside the item.
//    The buyer is never shown it: they type what they see on the paper, so an old film cannot get past them.
// 14 characters that stay apart in handwriting: no 0 O Q D, 1 I L, 2 Z, 5 S, 6 G, 8 B, 9, F, P, N, U V W.
export const CODE_ABC = 'ACEHJKMRTXY347', CODE_MINUTES = 10, TRIES = 3, READS = 2;
export const newCode = bytes => [...bytes].filter(b => b < 252).slice(0, 4).map(b => CODE_ABC[b % 14]).join('');
// May the seller film now? Three tries per link, all with the same code, inside ten minutes.
export const mayFilm = ({ made, tries }, now) => tries >= TRIES ? 'no-tries-left' : now > made + CODE_MINUTES * 60000 ? 'code-expired' : '';
// code: { text, made, filmed }, typed: what the buyer read, or 'none' when they see no code on paper.
export function codeSeen(code, typed) {
  if (!/^[A-Z0-9]{4}$/.test(code?.text || '')) return 'no-code';
  if (!(code.filmed >= code.made && code.filmed <= code.made + CODE_MINUTES * 60000)) return 'code-expired';
  if (!typed) return 'not-typed'; if (typed === 'none') return 'no-code';
  return String(typed).toUpperCase().replace(/[^A-Z0-9]/g, '') === code.text ? '' : 'wrong-code';
}

// --- 5. Have we seen this video before? 64-bit picture fingerprints, compared by how many bits differ. ---
export const differ = (a, b) => { let x = BigInt(a) ^ BigInt(b), n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };
export const seenBefore = (prints, old, me) => old.some(o => o.who !== me && prints.filter(p => o.prints.some(q => differ(p, q) <= 5)).length >= 2);

// --- 6. The record: only deals both sides accepted, each buyer counted once per 90 days. ---
// deal: { buyer: person name or 'guest:<device>', checked: bool, seller, accepted, done:[buyerAt,sellerAt], problem:{at,reply,settled}, amount, cur }
export function record(deals, seller, now) {
  const out = { checked: 0, others: 0, people: 0, biggest: {}, open: 0, problems: 0 }, last = new Map(), who = new Set();
  for (const d of [...deals].filter(d => d.seller === seller && d.accepted).sort((a, b) => a.accepted - b.accepted)) {
    if (d.buyer === seller) continue;
    if (d.problem && !d.problem.settled) { if (d.checked && now - d.problem.at >= REPLY_HOURS * 3600000) out.problems++; else out.open++; continue; }
    if (!(d.done?.[0] && d.done?.[1])) { out.open++; continue; }
    const at = Math.max(...d.done); if (now - at < SETTLE_HOURS * 3600000) { out.open++; continue; }
    if (last.has(d.buyer) && at - last.get(d.buyer) < PAIR_DAYS * DAY) continue;
    last.set(d.buyer, at); who.add(d.buyer); d.checked ? out.checked++ : out.others++;
    if (d.checked) out.biggest[d.cur] = Math.max(out.biggest[d.cur] || 0, d.amount);
  }
  out.people = who.size; return out;
}

// --- 7. What the buyer is told. Worst news first. Never "safe". ---
// ask: { asker, made, expires, contact, amount, cur, want }, want: the seller's name when the buyer asked from a seller's own page
// ans: { at, contact, live, seen, code, typed, tryNo, person, deviceAt, contactAt } or null
export function verdict(ask, ans, viewer, rec, now) {
  if (viewer !== ask.asker) return { level: 'stop', say: 'made-for-someone-else', notes: [] };
  if (!ans) return now > ask.expires ? { level: 'stop', say: 'no-answer', notes: [] } : { level: 'wait', say: 'waiting', notes: [] };
  // Anyone can copy a seller's page link, so a request made from it can be answered by that seller only.
  if (ask.want && ans.person?.name !== ask.want) return { level: 'stop', say: 'not-that-seller', notes: [] };
  const m = match(ask.contact, ans.contact);
  if (m !== 'same') return { level: 'stop', say: m === 'different' ? 'different-person' : 'contact-not-given', notes: [] };
  if (ans.live) return { level: 'stop', say: 'not-live', notes: [ans.live] };
  if (ans.seen) return { level: 'stop', say: 'seen-on-another-account', notes: [] };
  const c = codeSeen(ans.code, ans.typed);
  if (c === 'not-typed') return { level: 'wait', say: 'type-the-code', notes: [] };
  if (c) return { level: 'stop', say: c, notes: [] };
  const again = ans.tryNo > 1 ? ['film-number-' + ans.tryNo] : [];
  const p = ans.person; if (!p || p.tickUntil < now) return { level: 'unknown', say: 'live-but-unknown', notes: [...again, 'pay-on-delivery'] };
  const notes = again, big = rec.biggest[ask.cur] || 0;
  if (rec.problems) notes.push('has-unsettled-problems');
  if (!rec.checked) notes.push('no-checked-deals-yet');
  else if (ask.amount > big * 3) notes.push(big ? 'much-bigger-than-before' : 'no-deal-in-this-currency');
  if (now - p.walletAt < NEW_DAYS * DAY && now - p.joined > NEW_DAYS * DAY) notes.push('new-wallet');
  if (now - ans.deviceAt < NEW_DAYS * DAY && now - p.joined > NEW_DAYS * DAY) notes.push('new-phone');
  if (now - ans.contactAt < NEW_DAYS * DAY && now - p.joined > NEW_DAYS * DAY) notes.push('new-number');
  return { level: 'known', say: 'live-and-checked', notes };
}

// --- 9. The market. A film is on it for one day, so nothing old can stay. ---
// A seller without the mark may have one item up. The mark allows ten. Two buyers who find no code on the paper take an item down.
export const ITEM_HOURS = 24, ITEMS_FREE = 1, ITEMS_MARK = 10, REPORTS = 2;
export const itemUntil = filmed => filmed + ITEM_HOURS * 3600000;
export const mayPost = (person, up, now) => !person ? 'signed-out' : up >= (person.tickUntil > now ? ITEMS_MARK : ITEMS_FREE) ? person.tickUntil > now ? 'ten-items' : 'one-item' : '';
// it: { filmed, until, live, reports, removed }
export const onMarket = (it, now) => !!it && it.live === '' && !it.removed && it.reports < REPORTS && now >= it.filmed && now < Math.min(it.until, itemUntil(it.filmed));

// --- 8. Names people type. No fake ticks, no pretending to be a bank or to be us. ---
const TICKS = /[\u2705\u2713\u2714\u{1F5F8}\u{1F535}\u{1F539}\u2611\u{1F6E1}\u{1F3C5}\u{1F396}\uFE0F]/gu;
export function shopName(s) {
  const n = String(s || '').normalize('NFKC').replace(TICKS, '').replace(/[\p{C}\u200b-\u200f\u202a-\u202e]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const flat = n.toLowerCase().replace(/[^a-z]/g, '');
  return !n || /verified|official|perigon|support|customercare|bank|pinetwork|admin/.test(flat) ? '' : n;
}
