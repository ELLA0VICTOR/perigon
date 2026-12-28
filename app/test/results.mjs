// Reads the test log, deletes every test picture (wipe), or empties the test market and its deals (fresh). Run: node test/results.mjs <address> [wipe|fresh]
import { readFileSync } from 'node:fs';
const base = process.argv[2].replace(/\/$/, ''), key = process.env.ADMIN_KEY || readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(/^ADMIN_KEY=(\S+)/m)[1];
const ask = async what => { const r = await fetch(`${base}/api/admin/${what}`, { method: 'POST', headers: { 'x-admin-key': key } }); if (!r.ok) throw new Error('refused: ' + r.status); return r.json(); };
if (process.argv[3] === 'wipe') { let r; do { r = await ask('wipe'); console.log(r); } while (r.left && r.deleted); }
else if (process.argv[3] === 'fresh') { let r; do { r = await ask('fresh'); console.log(r); } while (r.left && r.deleted); }
else { const r = await ask('results'); console.log('videos stored:', r.pictures); for (const { at, kind, light, times, prints, ...o } of r.log) console.log(new Date(at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos' }), '|', kind, '|', JSON.stringify(o)); }
