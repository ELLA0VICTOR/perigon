// For the person who runs Perigon: what people reported, and closing an account. The server checks who is asking every time.
import { el, screen, title, button, act, field, post, saved, ago, thing } from './ui.js';
const WHY = { code: 'the letters are not there', banned: 'it should not be sold', cheat: 'tried to cheat', rude: 'rude or dangerous request' }, key = () => saved.get('me', ''), name = who => who.startsWith('guest:') ? 'A phone with no account' : '@' + who;
export async function owner(back) {
  const ask = async (act, more = {}) => { const r = await post('/api/owner', { key: key(), act, ...more }); r.ok ? draw(r) : back(); return r; };
  // Closing asks twice, because it takes everything of that person off the market.
  const twice = (text, run) => button(text, async e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.querySelector('span').textContent = 'Press again: ' + text.toLowerCase(); return; } b.disabled = true; run(); }, { quiet: true });
  function draw(r) {
    const who = el('input', { maxLength: 40, autocomplete: 'off', autocapitalize: 'none', spellcheck: false }), f = field('Their Pi username', who, 'Their items leave the market. Deals already agreed stay open.');
    screen('owner', { back }, ...title('Reports', r.flags.length ? 'Newest first. Two reports hide an item until you look.' : 'Nobody has reported anything.'),
      r.flags.map(g => el('div', { className: 'flagged' }, g.live ? thing(`/api/items/${g.id}/pictures/3`, g.text, [name(g.who)]) : el('div', {}, el('b', { textContent: g.text }), el('small', { textContent: `${g.kind === 'ask' ? 'Asked by: ' : ''}${name(g.who)}` })),
        el('p', { className: 'hint', textContent: `${Object.entries(g.why).map(([w, n]) => `${n} × ${WHY[w] || w}`).join(', ')}. ${ago(r.now - g.at)}. ${g.closed ? 'Account closed.' : g.kind === 'item' ? g.live ? 'Still on the market.' : 'Not on the market now.' : ''}` }),
        el('div', { className: 'pair gap' }, button('It is fine', () => ask('fine', { id: g.id }), { quiet: true }), g.live ? twice('Take it down', () => ask('down', { id: g.id })) : null, g.closed ? button('Open again', () => ask('open', { who: g.who }), { quiet: true }) : twice(g.kind === 'ask' ? 'Stop this person' : 'Close account', () => ask('close', { who: g.who }))))),
      el('h3', { textContent: 'Close an account' }), el('form', { noValidate: true, onsubmit: async e => { e.preventDefault(); const r = await post('/api/owner', { key: key(), act: 'close', who: who.value }); r.ok ? draw(r) : f.wrong({ nobody: 'Nobody here has that username.', yourself: 'That is you.' }[r.why] || 'That did not work. Try again.'); } }, f, act(button('Close this account', null, { type: 'submit', quiet: true }))),
      r.closed.length ? [el('h3', { textContent: 'Closed accounts' }), ...r.closed.map(c => el('div', { className: 'flagged' }, el('b', { textContent: name(c.who) }), el('p', { className: 'hint', textContent: 'Closed ' + ago(r.now - c.at) }), button('Open again', () => ask('open', { who: c.who }), { quiet: true })))] : null);
  }
  return ask('list');
}
