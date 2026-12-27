import { DurableObject } from 'cloudflare:workers';
// 64-bit fingerprint of one picture: is each grey square brighter than the one to its right?
export const print = g => { let x = 0n; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) x = x << 1n | (g[r * 9 + c] > g[r * 9 + c + 1] ? 1n : 0n); return '0x' + x.toString(16); };
// The Stage 1 test films. Nothing new is stored here. It stays until Victor says the phone tests are done, then goes.
export class Film extends DurableObject {
  async wipe() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  alarm() { return this.wipe(); }
}
