// What people may type into a request. The seller will read it, so no links, no numbers to call, nothing rude or unsafe.
const BAD = /\b(nudes?|naked|sex\w*|porn\w*|boobs?|breasts?|dick|pussy|penis|vagina|undress\w*|strip|underwear|panties|lingerie|fuck\w*|shit\w*|bitch\w*|whore|slut|idiot|stupid|ashawo|olosho|mumu|kill|gun|knife to|passport|id card|nin|bvn|atm|card number|cvv|pin code|otp|password|passphrase|seed phrase)\b/i;
export const tidy = (s, max) => String(s ?? '').normalize('NFKC').replace(/[\p{C}\u200b-\u200f\u202a-\u202e]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
export function badText(s) { const flat = s.toLowerCase().replace(/[0@]/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/\$/g, 's'); if (BAD.test(s) || BAD.test(flat)) return 'words'; if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|ng|io|me|link|app|co|xyz|ly)\b/i.test(s)) return 'link'; if ((s.match(/\d/g) || []).length > 9) return 'number'; return ''; }
// Only the last 4 digits or the @name are kept, never a whole phone number.
export const last4 = s => { const t = tidy(s, 40); return t.startsWith('@') ? t : t.replace(/\D/g, '').slice(-4); };
export const CURS = ['NGN', 'GHS', 'KES', 'ZAR', 'USD', 'EUR', 'GBP', 'INR', 'PHP', 'VND', 'IDR', 'Pi'];
export const CATS = ['phones', 'fashion', 'home', 'electronics', 'beauty', 'other'];
export const SHOWS = { spoon: 'Put a spoon beside it', on: 'Switch it on', sides: 'Show the sides and the back', room: 'Show the room and the window' };
