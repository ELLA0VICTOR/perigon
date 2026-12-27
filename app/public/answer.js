// The seller's side: see who asks, give your own number, write the code, film, send. No sign-in and no app.
import { el, icon, ring, screen, title, button, linkButton, act, rows, lines, field, copy, post, saved, money } from './ui.js'; import { film, watch, load, WHY } from './film.js'; import { deal } from './deal.js';
const OVER = { gone: ['This link is over', 'Requests are deleted after a while. Ask the buyer for a new link.'], expired: ['This link ran out', 'It was good for 24 hours. Ask the buyer for a new link.'], sent: ['This film was sent', 'The buyer has it. For another film, ask them for a new link.'], declined: ['This request is closed', 'Somebody with this link said no to it. The buyer can ask again.'], 'too-many': ['This link is used up', 'It was opened too many times. Ask the buyer for a new link.'], 'no-tries-left': ['No tries left', 'A link gives three tries. Ask the buyer for a new link.'], enough: ['That is all for today', 'One seller can answer 20 requests a day. Please try again tomorrow.'], full: ['Perigon is full for today', 'We allow a set number of films a day. Please try again tomorrow.'], offline: ['No connection', 'Check your internet, then try again.'] };
let id, ask, key, codeAt = 0, ticking = 0, off = 0;
const me = () => saved.get('me', ''); let who = ''; const api = (what, body) => post(`/api/checks/${id}/${what}`, { key, ...body }), keep = k => { key = k; saved.set('sell', Object.fromEntries([...Object.entries(saved.get('sell', {})).slice(-20), [id, k]])); };
const over = why => { clearInterval(ticking); const [a, b] = OVER[why] || ['Something went wrong', 'Please open the link again.']; screen('over', { cls: 'middle' }, ring(false, false, 'big'), ...title(a, b), act(why === 'offline' || !OVER[why] ? button('Try again', () => answer(id)) : linkButton('What is Perigon?', '/', true))); };
export async function answer(x) {
  id = x; key = saved.get('sell', {})[id] || ''; ask = await api('open'); if (!ask.ok) return over(ask.why); if (ask.state === 'sent' && (key || me())) { const r = await api('deal', { me: me() }); if (r.ok) return r.deal ? deal(id, { key, me: me() }, r) : done(); } if (ask.state !== 'open') return over(ask.state);
  if (ask.mine && ask.filmed) { const urls = await load(id, key, ask.filmed.pictures); if (urls.length) return review(urls, ask.triesLeft); } if (ask.mine) return code(); request();
}
function request() {
  screen('request', {}, el('p', { className: 'over', textContent: 'A buyer asks you' }), ...title('Show it before they pay', 'Film the item for them. It takes one minute and needs no app.'), lines([['Item', ask.item], ['Price', money(ask.amount, ask.cur)], ['Please show', ask.show], ...(ask.want ? [['Asked of', '@' + ask.want]] : [])]),
    act(button('Film it', begin, { name: 'video' }), el('div', { className: 'pair' }, button('Not mine', () => sure('Not your item?', 'The buyer will see a red STOP and will be told not to pay.', 'Yes, not mine', 'not-mine'), { quiet: true }), button('Report', () => sure('Report this request?', 'Use this when the request is rude or unsafe. It closes, and we look at it.', 'Report it', 'report'), { quiet: true }))));
}
function sure(a, b, yes, why) { screen('sure', { back: request }, ...title(a, b), act(button(yes, async e => { e.currentTarget.disabled = true; const r = await api('decline', { why }); if (!r.ok) return over(r.why); screen('declined', { cls: 'middle' }, ring(true, false, 'big'), ...title(why === 'report' ? 'Reported' : 'Closed', why === 'report' ? 'Thank you. You do not have to answer.' : 'We told the buyer this is not your item.')); }), button('Go back', request, { quiet: true }))); }
// Someone signed in is known by their account and types nothing. The buyer's request may be for one seller only.
async function begin() {
  if (me()) { const r = await api('claim', { me: me() }); if (r.ok) { keep(r.key); who = r.as; return code(r); } if (r.why === 'not-you') return notYou(); if (r.why !== 'contact') return over(r.why); } else if (ask.want) return notYou(); number();
}
const notYou = () => screen('not-you', { back: request }, ring(true, false, 'big'), ...title(`Only @${ask.want} can answer`, 'The buyer asked from that seller’s page. If this is you, sign in to your seller account in this browser, then open the link again.'), act(linkButton('My seller account', '/#me')));
function number() {
  const at = ask.kind === 'name', bad4 = at ? 'Type the @name this buyer writes to.' : 'Type the last 4 digits.', good = v => at ? /[a-z0-9]/i.test(v) : v.replace(/\D/g, '').length >= 4, send = v => at ? '@' + v.replace(/^@+/, '') : v;
  const input = el('input', { id: 'mine', maxLength: 32, autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterKeyHint: 'next' }), f = field(at ? 'Your @name' : 'Last 4 digits of your number', input, at ? 'The buyer typed the name in their chat, and we compare the two.' : 'We keep only the last 4 digits. The buyer typed the ones in their chat, and we compare the two.'), go = button('Next', null, { type: 'submit' });
  const form = el('form', { className: 'grow', noValidate: true, onsubmit: async e => { e.preventDefault(); const v = input.value.trim(); if (!good(v)) return f.wrong(bad4); go.disabled = true; const r = await api('claim', { contact: send(v), me: me() }); go.disabled = false; if (r.why === 'contact') return f.wrong(bad4); if (r.why === 'not-you') return notYou(); if (!r.ok) return over(r.why); keep(r.key); who = r.as; code(r); } }, f, act(go));
  screen('number', { back: request }, ...title(at ? 'Your own name' : 'Your own number', 'The one this buyer is chatting with now.'), form); input.focus();
}
async function code(r) {
  clearInterval(ticking); r ||= await api('fresh'); if (!r.ok) return r.why === 'taken' ? begin() : over(r.why); who = r.as || ''; off = r.now - Date.now(); codeAt = r.until - 600000 - off; ask.triesLeft = r.triesLeft;
  const left = el('span'), go = button('Open the camera', () => shoot(go), { name: 'video' }), tick = () => { const s = Math.ceil((r.until - Date.now() - off) / 1000); if (s <= 5) { clearInterval(ticking); if (!document.getElementById('stage')) code(); return; } left.textContent = `Good for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const big = el('p', { id: 'code', textContent: r.code }); big.setAttribute('aria-label', [...r.code].join(' '));
  screen('code', { back: request }, who && el('p', { className: 'over', textContent: `You answer as @${who}` }), ...title('Write this on paper', 'Big and dark, so the buyer can read it.'), el('div', { className: 'sheet' }, big, el('p', { className: 'left' }, icon('clock'), left)),
    rows([['paper', 'Lay it beside the item', 'Leave both where they are'], ['eye', ask.show, 'This is what the buyer asked for'], ['around', 'Move the phone, not the item', 'Front, then the side, then the paper']]), act(go, el('p', { textContent: 'Film the item only. No faces, children, ID cards or bank cards. No sound is recorded.' })));
  tick(); ticking = setInterval(tick, 500);
}
async function shoot(b) {
  b.disabled = true; b.querySelector('span').textContent = 'Opening the camera'; const r = await film({ id, key, show: ask.show, codeSeconds: Math.round((Date.now() - codeAt) / 1000) });
  if (r.closed) return code(); if (r.refused) return r.refused === 'code-expired' ? code() : r.refused === 'taken' ? begin() : over(r.refused);
  if (r.failed) return r.opened ? bad('The film stopped', 'The camera worked, but the connection did not. Try again where the signal is better.', r.failed) : noCamera(r.failed);
  clearInterval(ticking); ask.triesLeft = r.triesLeft; r.said ? bad('Film it again', WHY[r.said] || 'Something in the film was not right.') : review(r.urls, r.triesLeft);
}
const triesText = n => n === 1 ? 'One try left' : `${n} tries left`;
const bad = (a, b, exact) => screen('bad', { cls: 'middle' }, ring(true, false, 'big'), ...title(a, b), exact && el('p', { className: 'hint', textContent: exact }), act(ask.triesLeft > 0 ? button('Film again', () => code(), { name: 'again' }) : null, el('p', { textContent: ask.triesLeft > 0 ? triesText(ask.triesLeft) + '. You can use the same paper while the code is good.' : 'No tries left. Ask the buyer for a new link.' })));
const noCamera = exact => { clearInterval(ticking); screen('no-camera', { back: () => code() }, ...title('The camera did not open', 'Allow the camera if your phone asks. If this page is open inside a chat app, open it in Chrome or Safari.'), el('p', { className: 'hint', textContent: exact }), act(button('Copy the link', e => copy(location.origin + location.pathname, e.currentTarget, 'Copied. Paste it in Chrome or Safari'), { name: 'copy' }), button('Try again', () => code(), { quiet: true }))); };
function review(urls, left) {
  clearInterval(ticking); const send = button('Send it', async () => { send.disabled = true; const r = await api('send'); if (!r.ok) { send.disabled = false; return r.why === 'offline' ? send.querySelector('span').textContent = 'No connection. Try again' : over(r.why); } done(); });
  screen('review', {}, ...title('Can you read the code?', 'If you can, so can the buyer.'), watch(urls, 'The film you just made'), act(send, left > 0 ? button(`Film again (${triesText(left).toLowerCase()})`, () => code(), { quiet: true }) : null));
}
// Stays open and watches: the buyer may write the deal down next.
async function done() {
  screen('sent', { cls: 'middle' }, ring(true, true, 'big closing'), ...title('Sent', 'Go back to your chat and tell the buyer.'), el('p', { className: 'lead', textContent: 'Only the buyer who asked can open it. If they write the deal down, open this link again to agree.' }), act(me() ? linkButton('My account', '/#me', true) : linkButton('Get known, so buyers trust you more', '/#me', true)));
  for (let i = 0; document.body.dataset.screen === 'sent'; i++) { await new Promise(r => setTimeout(r, i < 100 ? 5000 : 30000)); if (document.hidden || document.body.dataset.screen !== 'sent') continue; const r = await api('deal', { me: me() }); if (r.ok && r.deal && document.body.dataset.screen === 'sent') return deal(id, { key, me: me() }, r); }
}
