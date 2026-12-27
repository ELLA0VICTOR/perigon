import { el, icon, ring, lines, more, words, wait, where, inPi } from './ui.js';
const $ = id => document.getElementById(id), later = (p, ms, why) => Promise.race([p, wait(ms).then(() => { throw new Error(why); })]);
const ago = t => t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '', details = rows => more('Details', lines(rows));
const answer = (yes, title, text) => el('div', { className: 'answer' }, ring(yes, yes), el('div', {}, el('h2', { textContent: title, tabIndex: -1 }), text ? el('p', { className: 'lead', textContent: text }) : null));
function show(id, said, ...kids) { const box = $(id), intro = { payOut: 'payIntro', idOut: 'idIntro' }[id]; box.replaceChildren(...kids.filter(Boolean)); box.dataset.said = said; box.hidden = false; if (intro) $(intro).hidden = true; if (id !== 'walletOut') scrollTo(0, 0); }
for (const a of document.querySelectorAll('[data-icon]')) { a.prepend(icon(a.dataset.icon)); if (a.closest('nav')) a.append(icon('next')); }
const views = ['home', 'payment', 'identity']; function go() { const to = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'; for (const v of views) $('v-' + v).hidden = v !== to; scrollTo(0, 0); } addEventListener('hashchange', go); go(); $('where').textContent = `Open in ${where}.`;
const post = async (path, body, token) => { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }); return r.json(); }, note = (kind, text) => post('/api/note', { kind, text, where, device: navigator.userAgent }).catch(() => {});
const cfg = await (await fetch('/api/config')).json(), coin = cfg.test ? '1 Test Pi' : '1 real Pi'; $('net').textContent = cfg.test ? 'Test Pi' : 'Real Pi'; $('net').classList.toggle('real', !cfg.test); $('payRow').textContent = $('payTitle').textContent = 'Pay ' + coin;
$('payNote').textContent = !cfg.pay ? 'Payments are not switched on yet.' : !inPi ? 'Open this page in Pi Browser to pay.' : cfg.test ? 'A practice payment on Pi Testnet. It costs nothing real.' : 'This is a real payment on Pi Mainnet. It cannot be sent back.';
$('pay').disabled = $('signin').disabled = !inPi || !cfg.pay; if (!inPi) $('idNote').textContent = 'Open this page in Pi Browser to sign in.';

// ---------- Pi ----------
// Pi's script is loaded only inside Pi Browser. Calling it anywhere else ends the visit.
let token = '', started = false; const settling = new Map();
const loadPi = () => window.Pi ? Promise.resolve() : new Promise((yes, no) => { const s = document.createElement('script'); s.src = 'https://sdk.minepi.com/pi-sdk.js'; s.onload = yes; s.onerror = () => no(new Error('Pi did not load')); document.head.append(s); });
async function signIn(scopes) {
  await loadPi(); if (!started) { await window.Pi.init({ version: '2.0', sandbox: false }); started = true; }
  const a = await later(window.Pi.authenticate(scopes, p => { if (p?.transaction?.txid) settle(p.identifier, p.transaction.txid); }), 120000, 'Pi sign-in did not finish after 2 minutes'); token = a.accessToken; return a;
}
const busyAs = (b, text) => { b.disabled = true; b.textContent = text; };
// Finishes a payment. Asks again while Pi or the chain has not confirmed it yet.
function settle(id, txid) {
  if (!settling.has(id)) settling.set(id, (async () => {
    let r; $('pay').textContent = 'Checking the public chain…'; for (let i = 0; i < 15; i++) { r = await post('/api/pi/complete', { id, txid }).catch(() => ({ wait: true, why: 'No answer from the server' })); if (!r.wait) break; await wait(2000); }
    if (r.wait) settling.delete(id); const yes = r.said === '';
    show('payOut', yes ? 'yes' : r.said || r.why, answer(yes, yes ? coin + ' paid' : 'Not counted', yes ? 'Pi’s record and the public chain agree.' : 'Pi’s record and the public chain do not both confirm it.'),
      lines([['Paying wallet', r.fromPi || r.fromChain || 'empty'], ['Network', r.network || 'unknown'], ...(r.walletBefore ? [['Wallet seen before', r.walletBefore.times ? 'Yes, ' + ago(r.walletBefore.first) : 'No, first time']] : [])]),
      details([['tickPayment() said', yes ? 'yes' : r.said || r.why], ['Wallet, from Pi', r.fromPi || 'empty'], ['Wallet, from the chain', r.fromChain || 'empty'], ...(r.walletBefore ? [['Counted for this person', r.tick ? 'yes' : 'no: ' + r.tickWhy], ['User numbers so far', r.uids]] : [])])); return r;
  })()); return settling.get(id);
}
const failed = (id, e) => { show(id, 'error', answer(false, 'Pi stopped this', ''), lines([['Exact words', words(e)]])); return note('pi said', words(e)); };
async function identify() {
  await signIn(['username', 'payments']); const r = await post('/api/pi/signin', { where }, token); if (!r.ok) throw new Error(r.why || 'The server refused the sign-in');
  const seen = s => s.times ? 'Yes, ' + ago(s.first) : 'No, first time', known = r.name.times, fresh = known && !r.uid.times;
  show('idOut', fresh ? 'same name, new number' : known ? 'known' : 'new', answer(!!known, '@' + r.username, fresh ? 'We still know you, though Pi gave you a new user number.' : known ? 'We have seen you before.' : 'This is the first time we see you.'),
    lines([['Username seen before', seen(r.name)], ['User number seen before', seen(r.uid)], ['Wallet on record', r.wallet || 'None yet']]), details([['User number', r.number], ['User numbers so far', r.uids], ['Network', cfg.network]]));
  $('wallet').hidden = false; $('signin').textContent = 'Sign in again'; $('pay').textContent = 'Pay ' + coin; $('payNote').textContent = `Signed in as @${r.username}. ` + (cfg.test ? 'This costs nothing real.' : 'This is real Pi. It cannot be sent back.');
}
$('signin').onclick = async () => { const was = $('signin').textContent; busyAs($('signin'), 'Waiting for Pi…'); try { await identify(); } catch (e) { $('signin').textContent = was; failed('idOut', e); } $('signin').disabled = false; };
$('pay').onclick = async () => {
  const b = $('pay'); if (!token) { busyAs(b, 'Waiting for Pi…'); $('payOut').hidden = true; $('payIntro').hidden = false; try { await identify(); } catch (e) { b.textContent = 'Sign in with Pi'; failed('payOut', e); } b.disabled = false; return; }
  busyAs(b, 'Opening Pi…'); $('payOut').hidden = true; $('payIntro').hidden = false; let refused = '';
  try { await new Promise((yes, no) => window.Pi.createPayment({ amount: cfg.price, memo: 'Perigon test payment', metadata: { kind: 'tick' } }, {
    onReadyForServerApproval: id => post('/api/pi/approve', { id }, token).then(r => { if (!r.ok) { refused = 'Our server refused: ' + r.why; note('pi said', refused); show('payOut', 'refused', answer(false, 'Not started', refused)); } }).catch(() => {}),
    onReadyForServerCompletion: (id, txid) => settle(id, txid).then(yes, no),
    onCancel: () => no(new Error('The payment was cancelled (Pi called onCancel)')), onError: e => no(e || new Error('Pi gave no reason')) })); } catch (e) { failed('payOut', refused ? new Error(refused) : e); }
  b.textContent = 'Pay ' + coin + ' again'; b.disabled = false;
};
$('wallet').onclick = async () => {
  busyAs($('wallet'), 'Waiting for Pi…'); let answerText;
  try { await signIn(['username', 'payments', 'wallet_address']); answerText = 'permission: given. '; try { answerText += 'wallets: ' + JSON.stringify(window.Pi.Wallet?.getUserWalletAddresses ? await later(window.Pi.Wallet.getUserWalletAddresses(), 30000, 'No answer after 30 seconds') : 'this Pi Browser has no such function'); } catch (e) { answerText += 'wallets: ' + words(e); } } catch (e) { answerText = 'permission: ' + words(e); }
  const r = await post('/api/pi/wallet', { answer: answerText }, token).catch(() => ({})); show('walletOut', 'asked', lines([['Pi told the phone', r.phone || (r.why ? 'not saved: ' + r.why : 'not saved')], ['Pi told our server', r.server || 'nothing']])); $('wallet').textContent = 'Ask Pi again'; $('wallet').disabled = false;
};
