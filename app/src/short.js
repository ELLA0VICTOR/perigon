// What may leave the server: 6 letters of a wallet or user number, never the whole thing.
export const short = s => s ? String(s).slice(0, 6) + '…' : '';
export const mask = s => String(s ?? '').replace(/\b[GM][A-Z2-7]{55,68}\b/g, short).replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{20,30}/gi, short).replace(/\b[0-9a-f]{64}\b/gi, short).replace(/[\w.-]{60,}/g, short);
