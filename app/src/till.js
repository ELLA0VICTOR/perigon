import { DurableObject } from 'cloudflare:workers'; import { Till, piApi, chainApi } from './pay.js'; import { lab } from './lab.js';
export const network = env => env.PI_NETWORK === 'mainnet' ? 'Pi Network' : 'Pi Testnet';
// One object per payment, named "pay:<id>".
export class Payments extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.till = new Till({ store: ctx.storage, pi: piApi(env), chain: chainApi(env.CHAIN), network: network(env), paid: x => lab(env).paid(x) }); }
  approve(id, me) { return this.till.approve(id, me); }
  complete(id, txid) { return this.till.complete(id, txid); }
}
