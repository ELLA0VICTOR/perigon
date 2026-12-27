import { ICONS } from './icons.js';
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter(k => k != null && k !== false)); return n; };
export const draw = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
export const icon = (name, cls = '') => draw(`<svg viewBox="0 0 24 24" class="icon ${cls}" aria-hidden="true">${ICONS[name]}</svg>`);
export const words = e => e instanceof Error || e?.message ? `${e.name || 'Error'}: ${e.message}` : typeof e === 'string' ? e : JSON.stringify(e);

// The mark: two halves of a circle. A half is solid when that side has done its part, and an outline when it has not.
const half = (x, turn, r) => `M${x} 6A54 54 0 0 ${turn} ${x} 114V${60 + r}A${r} ${r} 0 0 ${1 - turn} ${x} ${60 - r}Z`;
export const ring = (you, seller, cls = '', r = 39) => draw(`<svg viewBox="0 0 120 120" class="ring2 ${cls}" aria-hidden="true"><path class="you ${you ? 'full' : ''}" d="${half(58, 0, r)}"/><path class="them ${seller ? 'full' : ''}" d="${half(62, 1, r)}"/></svg>`);

// One task per screen. The name is only for tests and styling.
export function screen(name, { back, cls = '' } = {}, ...kids) {
  const goBack = back && el(typeof back === 'string' ? 'a' : 'button', { className: 'back', ...(typeof back === 'string' ? { href: back } : { type: 'button', onclick: back }) }, icon('back')); goBack?.setAttribute('aria-label', 'Back');
  const s = el('section', { className: 'view ' + cls }, goBack, ...kids); s.dataset.screen = name; document.body.dataset.screen = name;
  document.getElementById('main').replaceChildren(s); scrollTo(0, 0); s.querySelector('h1,h2')?.focus({ preventScroll: true }); return s;
}
export const title = (text, lead) => [el('h2', { textContent: text, tabIndex: -1 }), lead && el('p', { className: 'lead', textContent: lead })];
export const button = (text, onclick, { quiet, name, type = 'button' } = {}) => el('button', { type, className: quiet ? 'quiet' : '', onclick }, name && icon(name), el('span', { textContent: text }));
export const linkButton = (text, href, quiet) => el('a', { className: 'button' + (quiet ? ' quiet' : ''), href, textContent: text });
export const act = (...kids) => el('div', { className: 'act' }, ...kids);
export const rows = list => el('ul', { className: 'rows' }, list.map(([name, big, small]) => el('li', {}, icon(name), el('span', {}, el('b', { textContent: big }), small && el('small', { textContent: small })))));
// Rows that open something: [address, big, small, press].
export const nav = list => el('nav', {}, list.map(([href, big, small, press]) => el(press ? 'button' : 'a', press ? { type: 'button', className: 'row', onclick: press } : { href }, el('span', {}, el('b', { textContent: big }), small && el('small', { textContent: small })), icon('next'))));
export const lines = list => el('dl', { className: 'lines' }, list.map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: String(b) }))));
export const more = (text, ...kids) => el('details', {}, el('summary', {}, text, icon('down')), ...kids);
export const field = (label, input, hint) => { const p = el('p', { className: 'hint', textContent: hint || '' }); p.setAttribute('role', 'status'); input.id ||= 'f' + Math.random().toString(36).slice(2); const f = el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input, p); f.wrong = text => { p.textContent = text; f.classList.add('bad'); (input.matches('input,textarea') ? input : input.querySelector('input'))?.focus(); }; input.addEventListener('input', () => { if (f.classList.contains('bad')) { f.classList.remove('bad'); p.textContent = hint || ''; } }); return f; };
export async function copy(text, b, said = 'Copied') { let ok = true; try { await navigator.clipboard.writeText(text); } catch { const t = el('textarea', { value: text, className: 'away' }); document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } t.remove(); } const s = b.querySelector('span'), was = b.dataset.was ||= s.textContent; s.textContent = ok ? said : 'Hold the text to copy it'; setTimeout(() => s.textContent = was, 2200); return ok; }

// Talks to the server. No answer is an answer too: 'offline'.
export async function post(path, body, key) { try { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout?.(20000) }); return await r.json(); } catch { return { ok: false, why: 'offline' }; } }

// What this browser remembers. The keys here are what make a film open only for the person who asked.
const mem = {}; export const saved = { ok: true, get(k, or) { try { return JSON.parse(localStorage.getItem('perigon.' + k)) ?? or; } catch { return mem[k] ?? or; } }, set(k, v) { mem[k] = v; try { localStorage.setItem('perigon.' + k, JSON.stringify(v)); } catch { this.ok = false; } } };
export const device = () => { let d = saved.get('device'); if (!/^[a-f0-9]{32}$/.test(d || '')) saved.set('device', d = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')); return d; };
export const asks = () => saved.get('asks', []).filter(a => Date.now() - a.made < (a.deal ? 400 : 8) * 864e5);
export const money = (n, cur) => cur === 'Pi' ? `${(+n).toLocaleString('en')} Pi` : `${cur} ${(+n).toLocaleString('en')}`;
export const ago = ms => { const m = Math.max(1, Math.round(ms / 60000)), h = Math.round(m / 60), d = Math.round(h / 24); return m < 60 ? `${m} minute${m > 1 ? 's' : ''} ago` : h < 24 ? `${h} hour${h > 1 ? 's' : ''} ago` : `${d} day${d > 1 ? 's' : ''} ago`; };

// Where is this page open? Worked out from the browser, so nobody has to type it.
const ua = navigator.userAgent, framed = window.top !== window; export const inPi = /PiBrowser/i.test(ua);
const phone = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'computer', app = inPi ? 'Pi Browser' : /Instagram/.test(ua) ? 'inside Instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'inside Facebook' : /WhatsApp/i.test(ua) ? 'inside WhatsApp' : /; wv\)/.test(ua) ? 'inside another app' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'unknown browser';
export const where = `${app} on ${phone}, ${framed ? 'in a frame on ' + (location.ancestorOrigins?.[0] || 'another site').replace('https://', '') : 'own address'}`;
