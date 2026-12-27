// A pretend Pi server and chain, for this computer only. It lets the payment and sign-in screens run with no real Pi.
// Run: node test/pretend-pi.mjs <port>. Every sign-in gets a new user number for the same username, like a removed permission.
import { createServer } from 'node:http';
const W = 'G' + 'ABCDE234567'.repeat(5), APP = 'G' + 'B'.repeat(55), TX = 'a'.repeat(63), pays = new Map();
createServer(async (q, s) => {
  let b = ''; for await (const x of q) b += x; const send = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); }, u = q.url.split('?')[0]; let m;
  if (u === '/me') { const n = q.headers.authorization.match(/token-number-(\d)/)?.[1]; return n ? send({ uid: `aaaa${n}bbb-1111-4222-8333-444455556666`, username: 'sampleperson' }) : send({}, 401); }
  if (m = u.match(/^\/payments\/(\w+-(\d))(\/\w+)?$/)) { const n = m[2], p = pays.get(m[1]) || { identifier: m[1], user_uid: `aaaa${n}bbb-1111-4222-8333-444455556666`, amount: 1, metadata: { kind: 'tick' }, direction: 'user_to_app', network: 'Pi Testnet', from_address: W, to_address: APP, status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false }, transaction: null }; pays.set(m[1], p); if (m[3] === '/approve') p.status.developer_approved = true; if (m[3] === '/complete') { p.transaction = { txid: JSON.parse(b).txid, verified: true }; p.status.transaction_verified = p.status.developer_completed = true; } return send(p); }
  if (m = u.match(/^\/transactions\/(a{63}(\d))(\/operations)?$/)) return send(m[3] ? { _embedded: { records: [{ type: 'payment', transaction_hash: m[1], from: W, to: APP, amount: '1.0000000', asset_type: 'native' }] } } : { id: m[1], successful: true, memo_type: 'text', memo: 'pretend-' + m[2] });
  send({}, 404);
}).listen(+process.argv[2] || 8799, '127.0.0.1');
