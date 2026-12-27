// Everything that talks to Pi. It runs only inside Pi Browser: calling Pi anywhere else ends the visit.
import { post, wait, inPi, saved, where, words } from './ui.js';
let token = '', started = false; const settling = new Map(), later = (p, ms, why) => Promise.race([p, wait(ms).then(() => { throw new Error(why); })]);
const load = () => window.Pi ? Promise.resolve() : new Promise((yes, no) => { const s = document.createElement('script'); s.src = 'https://sdk.minepi.com/pi-sdk.js'; s.onload = yes; s.onerror = () => no(new Error('Pi did not load')); document.head.append(s); });
const note = e => post('/api/note', { kind: 'pi said', text: words(e), where, device: navigator.userAgent });
// Asks the server until Pi and the public chain both confirm the payment. Safe to repeat: a payment counts once.
export function settle(id, txid) { if (!settling.has(id)) settling.set(id, (async () => { let r; for (let i = 0; i < 20; i++) { r = await post('/api/pi/complete', { id, txid }); if (!r.wait && r.why !== 'offline') break; await wait(2000); } if (r.wait || r.why === 'offline') settling.delete(id); return r; })()); return settling.get(id); }
export async function enter() {
  if (!inPi) throw new Error('Open this in Pi Browser'); await load(); if (!started) { await window.Pi.init({ version: '2.0', sandbox: false }); started = true; }
  try { token = (await later(window.Pi.authenticate(['username', 'payments'], p => { if (p?.transaction?.txid) settle(p.identifier, p.transaction.txid); }), 120000, 'Pi sign-in did not finish')).accessToken; } catch (e) { note(e); throw e; }
  const r = await post('/api/pi/enter', { key: saved.get('me', '') }, token); if (!r.ok) throw new Error(r.why || 'Sign-in was refused'); saved.set('me', r.key); return r.key;
}
export async function pay(price, step) {
  await enter(); step('Opening Pi'); let refused = '';
  try { return await new Promise((yes, no) => window.Pi.createPayment({ amount: price, memo: 'Perigon mark, 30 days', metadata: { kind: 'tick' } }, {
    onReadyForServerApproval: id => post('/api/pi/approve', { id }, token).then(r => { if (!r.ok) { refused = r.why; no(new Error(r.why)); } }), onReadyForServerCompletion: (id, txid) => { step('Checking the payment'); settle(id, txid).then(yes, no); }, onCancel: () => no(new Error('cancelled')), onError: e => no(e || new Error('Pi gave no reason')) })); } catch (e) { note(e); throw refused ? new Error(refused) : e; }
}
