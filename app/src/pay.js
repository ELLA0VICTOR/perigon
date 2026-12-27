// One Mic's payment pattern, changed for Perigon. Pi's own answer and the public chain decide; the phone is never trusted.
import { tickPayment, PRICE } from '../../rules/rules.js';
// Checked before the person pays. tickPayment() makes the final decision afterwards.
export function problem(p, want) {
  if (!p || typeof p !== 'object' || !p.status) return 'Pi does not know this payment';
  if (p.identifier !== want.id) return 'Wrong payment';
  if (p.direction !== 'user_to_app') return 'Wrong kind of payment';
  if (p.network !== want.network) return 'Wrong Pi network';
  if (Number(p.amount) !== PRICE) return 'Wrong amount';
  if (p.metadata?.kind !== 'tick') return 'This payment is not for Perigon';
  if (p.status.cancelled || p.status.user_cancelled) return 'This payment was cancelled';
  return '';
}
const no = why => ({ ok: false, why });
// One Till handles one payment, one step at a time, so a repeat can never count twice.
export class Till {
  constructor(d) { this.d = d; this.line = Promise.resolve(); }
  next(job) { const r = this.line.then(job); this.line = r.catch(() => {}); return r; }
  approve(id, me) { return this.next(async () => {
    const { store, pi, network } = this.d, p = await pi.get(id), bad = problem(p, { id, network }); if (bad) return no(bad);
    if (p.user_uid !== me.uid) return no('This payment belongs to someone else');
    const wrong = p.from_address && this.d.mayPay ? await this.d.mayPay({ username: me.username, wallet: p.from_address }) : ''; if (wrong) return no(wrong);
    await store.put('rec', { ...(await store.get('rec')), uid: me.uid, username: me.username });
    if (!p.status.developer_approved) { const a = await pi.approve(id); if (!a?.status?.developer_approved) return no('Pi did not accept the approval'); }
    return { ok: true };
  }); }
  complete(id, txid) { return this.next(async () => {
    const { store, pi, chain, network, paid } = this.d, rec = await store.get('rec'); if (!rec?.uid) return no('This payment was never approved here'); if (rec.result) return rec.result;
    let p = await pi.get(id), bad = problem(p, { id, network }); if (bad) return no(bad);
    if (!p.status.developer_completed) { if (!txid) return no('No transaction yet'); if (p.transaction && p.transaction.txid !== txid) return no('Wrong transaction'); await pi.complete(id, txid); p = await pi.get(id); }
    const tx = p?.transaction?.txid ? await chain(p.transaction.txid) : null, said = tickPayment(p, tx, { id, uid: rec.uid, network });
    const seen = { said, network: p?.network, fromPi: p?.from_address || '', fromChain: tx?.from || '' };
    if (said === 'not-finished' || said === 'not-on-chain') return { ok: false, wait: true, why: 'Not confirmed yet', ...seen };
    const result = said ? { ok: false, why: said, ...seen } : { ok: true, ...seen, ...await paid({ id, uid: rec.uid, username: rec.username, wallet: p.from_address }) };
    await store.put('rec', { ...rec, txid: p?.transaction?.txid, result }); return result;
  }); }
}
export function piApi(env, base = env.PI_API || 'https://api.minepi.com/v2') {
  const call = async (path, method = 'GET', body, auth = 'Key ' + (env.PI_NETWORK_API_KEY || '').trim()) => {
    const r = await fetch(base + path, { method, signal: AbortSignal.timeout(15000), headers: { authorization: auth, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    if (!r.ok) { console.log('Pi answered', r.status, 'to', method, path.replace(/payments\/[^/]+/, 'payments/…')); await r.body?.cancel(); return null; } return r.json();
  };
  const at = id => '/payments/' + encodeURIComponent(id);
  return { get: id => call(at(id)), approve: id => call(at(id) + '/approve', 'POST'), complete: (id, txid) => call(at(id) + '/complete', 'POST', { txid }), me: token => call('/me', 'GET', null, 'Bearer ' + token) };
}
// Reads one transaction from Pi's public chain, in the shape tickPayment() expects. Anything but a single plain payment is refused.
export function readChain(t, ops) {
  if (!t?.id || !Array.isArray(ops)) return null;
  const o = ops.length === 1 && ops[0].type === 'payment' && ops[0].transaction_hash === t.id ? ops[0] : {};
  return { id: t.id, successful: t.successful, memo: t.memo_type === 'text' ? t.memo : '', from: o.from, to: o.to, amount: o.amount, asset: o.asset_type };
}
export const chainApi = base => async txid => {
  if (!/^[a-f0-9]{64}$/i.test(txid)) return null;
  const get = async path => { const r = await fetch(base + path, { signal: AbortSignal.timeout(15000) }); if (!r.ok) { await r.body?.cancel(); return null; } return r.json(); };
  const [t, o] = await Promise.all([get('/transactions/' + txid), get('/transactions/' + txid + '/operations?limit=5')]);
  return readChain(t, o?._embedded?.records);
};
