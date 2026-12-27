import { el, screen, title, button, linkButton, act, rows, field, copy, post, saved } from './ui.js'; import { ask, askFor, askItem, link, view, sample } from './buyer.js'; import { me, mark, join, page } from './me.js'; import { home, item, sell, deals, leave, again } from './market.js'; import { answer } from './answer.js';
function seller() {
  const input = el('input', { inputMode: 'url', autocomplete: 'off', spellcheck: false }), f = field('The link the buyer sent you', input), text = `Not sure about me? Ask me to film it before you pay: ${location.origin}/#ask`;
  screen('seller', { back: '#' }, ...title('Show buyers you have it', 'You film the item once, for one buyer. No app and no sign-in.'), el('form', { className: 'paste', noValidate: true, onsubmit: e => { e.preventDefault(); const id = input.value.match(/\/a\/([a-f0-9]{32})/)?.[1]; id ? location.href = '/a/' + id : f.wrong('That is not a Perigon link. It has /a/ in it.'); } }, f, button('Open it', null, { type: 'submit' })), linkButton('Get known with a Pi wallet', '#me', true),
    rows([['paper', 'Have a pen and paper near', 'You will write a short code'], ['video', 'Film for 8 seconds', 'The item, its side and the paper'], ['clock', 'You get three tries', 'You see the film before you send it']]), el('h3', { textContent: 'Offer it first' }), el('div', { className: 'bubble' }, el('p', { textContent: text })), act(button('Copy this message', e => copy(text, e.currentTarget), { name: 'copy', quiet: true })));
}
const where = location.pathname.match(/^\/([av])\/([a-f0-9]{32})$/), OPEN = /^\/(?:$|i\/|s\/)/; let at = null, path = location.pathname, just = '';
function go() {
  const h = location.hash.slice(1), is = r => h.match(r)?.[1], n = h.match(/^ask(?:-([23]))?$/), was = at; at = h; if (h === 'wall' && document.body.dataset.screen === 'home') return document.getElementById('wall').scrollIntoView({ behavior: 'smooth' }); if (!h && was === 'wall' && document.body.dataset.screen === 'home') return scrollTo({ top: 0, behavior: 'smooth' });
  const from = is(/^ask-for-([\w.-]{1,40})$/); if (from) { askFor(from); return location.replace('#ask'); } const l = is(/^link-([a-f0-9]{32})$/), j = is(/^join-([a-f0-9]{32})$/), f = is(/^film-for-([a-f0-9]{32})$/);
  j ? join(j) : f ? askItem(f) : l ? link(l) : n ? ask(+n[1] || 1) : ({ me, mark, seller, sample, sell, deals }[h] || home)();
}
function route(back) {
  path = location.pathname; const shop = path.match(/^\/s\/([\w.-]{1,40})$/)?.[1], one = path.match(/^\/i\/([\w-]{3,40})$/)?.[1]; if (shop) return page(shop); if (one) return item(one);
  if (back && (!location.hash || location.hash === '#wall') && again()) { at = location.hash.slice(1); return; } go();
}
// A small number on Deals when somebody waits for this seller.
async function bell() { const k = saved.get('me', ''), dot = document.getElementById('waiting'); if (!k || document.hidden) return; const r = await post('/api/me', { key: k }), n = r.ok ? r.inbox.length : 0; dot.textContent = n || ''; dot.hidden = !n; }
if (where) where[1] === 'a' ? answer(where[2]) : view(where[2]); else {
  // The market, an item and a seller's page change without a new page load. Links for one buyer or one seller still load fresh.
  history.scrollRestoration = 'manual'; route();
  addEventListener('hashchange', () => { if (just !== location.href) route(); }); addEventListener('popstate', () => { if (location.pathname === path) return; just = location.href; setTimeout(() => just = '', 60); route(true); });
  addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.origin !== location.origin || !OPEN.test(a.pathname) || a.pathname === location.pathname) return; e.preventDefault(); if (a.pathname.startsWith('/i/')) leave(a); history.pushState(null, '', a.href); at = null; route(); });
}
setTimeout(bell, 1500); setInterval(bell, 60000);
