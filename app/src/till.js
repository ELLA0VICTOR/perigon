import { DurableObject } from 'cloudflare:workers'; import { Till, piApi, chainApi } from './pay.js'; import { lab } from './lab.js'; import { book } from './book.js';
export const network = env => env.PI_NETWORK === 'mainnet' ? 'Pi Network' : 'Pi Testnet';
// One object per payment, named "pay:<id>".
export class Payments extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.till = new Till({ store: ctx.storage, pi: piApi(env), chain: chainApi(env.CHAIN), network: network(env), mayPay: x => book(env).mayPay(x), paid: async x => ({ ...(env.NOTES === 'yes' ? await lab(env).paid(x) : {}), ...await book(env).paid(x) }) }); }
  approve(id, me) { return this.till.approve(id, me); }
  complete(id, txid) { return this.till.complete(id, txid); }
}
