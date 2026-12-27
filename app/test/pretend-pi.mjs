// A pretend Pi server and chain, for this computer only. It lets the payment and sign-in screens run with no real Pi.
// Run: node test/pretend-pi.mjs <port>. A sign-in is "tok-<name>-<n>": every new n is a new user number for the same username,
// like a removed permission. "thief" with any ending pays from the wallet of "adaobi" with the same ending.
import { createServer } from 'node:http';
const APP = 'G' + 'B'.repeat(55), pays = new Map(), wallet = n => 'G' + Buffer.from(n.startsWith('thief') ? 'adaobi' + n.slice(5) : n).toString('hex').toUpperCase().replace(/[018 9]/g, 'X').padEnd(55, 'A').slice(0, 55), uid = (n, k) => `${Buffer.from(n).toString('hex').padEnd(8, 'a').slice(0, 8)}-1111-4222-8333-${String(k).padStart(12, '4')}`;
createServer(async (q, s) => {
  let b = ''; for await (const x of q) b += x; const send = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); }, u = q.url.split('?')[0]; let m;
  if (u === '/me') { m = q.headers.authorization?.match(/tok-([a-z]+)-(\d+)/); return m ? send({ uid: uid(m[1], m[2]), username: m[1] }) : send({}, 401); }
  if (m = u.match(/^\/payments\/(pay-([a-z]+)-(\d+)-\d+_)(\/\w+)?$/)) { const p = pays.get(m[1]) || { identifier: m[1], user_uid: uid(m[2], m[3]), amount: 1, metadata: { kind: 'tick' }, direction: 'user_to_app', network: 'Pi Testnet', from_address: wallet(m[2]), to_address: APP, status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false }, transaction: null }; pays.set(m[1], p); if (m[4] === '/approve') p.status.developer_approved = true; if (m[4] === '/complete') { p.transaction = { txid: JSON.parse(b).txid, verified: true }; p.status.transaction_verified = p.status.developer_completed = true; } return send(p); }
  if (m = u.match(/^\/transactions\/([a-f0-9]{64})(\/operations)?$/)) { const id = Buffer.from(m[1], 'hex').toString().replace(/\0+$/, ''), who = id.split('-')[1]; return send(m[2] ? { _embedded: { records: [{ type: 'payment', transaction_hash: m[1], from: wallet(who), to: APP, amount: '1.0000000', asset_type: 'native' }] } } : { id: m[1], successful: true, memo_type: 'text', memo: id }); }
  send({}, 404);
}).listen(+process.argv[2] || 8799, '127.0.0.1');
