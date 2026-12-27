import { el, icon, draw, post, wait, where, words } from './ui.js';
const later = (p, ms, why) => Promise.race([p, wait(ms).then(() => { throw new Error(why); })]);
export const LEN = 8000;
export const WHY = { 'too-few-pictures': 'Too few pictures arrived. Try a stronger connection.', 'too-late': 'The pictures arrived too late. Try a stronger connection.', 'too-short': 'The film ended too early.', 'broken-stream': 'The connection paused while filming.', 'sent-at-once': 'The pictures did not arrive while filming.', 'too-dark': 'It was too dark. Turn on a light.', 'code-expired': 'The code ran out. You get a new one.', 'no-tries-left': 'All three tries were used.', taken: 'This link was opened again somewhere else.' };

// ---------- Watching ----------
// Plays pictures like a film. It can be stopped and moved by hand, because the buyer has to read a paper in it.
let playing = 0;
export function player(node, count, set, label) {
  clearInterval(playing); let n = 0, still = matchMedia('(prefers-reduced-motion:reduce)').matches; const bar = el('input', { type: 'range', min: 0, max: count - 1, value: 0 }), b = el('button', { type: 'button', className: 'plain' }); bar.setAttribute('aria-label', 'Move through the film');
  const paint = () => { b.replaceChildren(icon(still ? 'play' : 'pause')); b.setAttribute('aria-label', still ? 'Play' : 'Pause'); }, go = x => { n = x; bar.value = n; bar.style.setProperty('--at', n / (count - 1) * 100 + '%'); set(n); }, toggle = () => { still = !still; paint(); };
  b.onclick = node.onclick = toggle; bar.oninput = () => { still = true; paint(); go(+bar.value); }; const me = playing = setInterval(() => { if (!node.isConnected) { clearInterval(me); return; } if (!still && !document.hidden) go((n + 1) % count); }, 1000 / 6); paint(); go(0);
  const box = el('div', { className: 'screen' }), fit = () => { const w = node.naturalWidth || node.width, h = node.naturalHeight || node.height; if (w && h) box.style.setProperty('--r', w / h); }; node.addEventListener('load', fit, { once: true }); if (node.tagName === 'CANVAS') fit(); box.append(...[node, label && el('span', { className: 'tag', textContent: label })].filter(Boolean));
  return el('figure', { className: 'film' }, box, el('div', { className: 'bar' }, b, bar));
}
// A film on the market. The first pictures come fast and spread out, so a weak connection still shows the whole movement.
export function stream(id, count, cover, alt) {
  const got = Array(count), img = el('img', { alt }), at = n => `/api/items/${id}/pictures/${n}`; img.src = at(cover); const order = [6, 3, 1].flatMap(k => Array.from({ length: Math.ceil(count / k) }, (_, i) => i * k)).filter((n, i, a) => a.indexOf(n) === i); let next = 0;
  for (let i = 0; i < 4; i++) (async () => { while (next < order.length) { const n = order[next++]; try { const r = await fetch(at(n)); if (r.ok) got[n] = URL.createObjectURL(await r.blob()); } catch { await wait(800); } } })();
  const f = player(img, count, n => { for (let d = 0; d < count; d++) { const u = got[n - d] || got[n + d]; if (u) { if (img.dataset.u !== u) { img.dataset.u = u; img.src = u; } return; } } }); f.firstChild.style.setProperty('--pic', `url(${at(cover)})`); return f;
}
export const watch = (urls, alt, label) => player(el('img', { id: 'flip', alt }), urls.length, n => { document.getElementById('flip') ? document.getElementById('flip').src = urls[n] : 0; }, label);
export async function load(id, key, count, step) {
  const out = Array(count); let next = 0, got = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (next < count) { const n = next++; for (let i = 0; i < 3 && !out[n]; i++) try { const r = await fetch(`/api/checks/${id}/pictures/${n}`, { headers: { 'x-key': key } }); if (r.ok) out[n] = URL.createObjectURL(await r.blob()); else await wait(400); } catch { await wait(800); } step?.(++got); } })); return out.filter(Boolean);
}

// ---------- Filming ----------
// One small picture, 6 times a second, sent while the camera runs. Before each picture go 72 grey bytes for the light check.
export async function film({ id, key, show, codeSeconds }) {
  const video = el('video', { muted: true, autoplay: true, playsInline: true }), close = el('button', { type: 'button', className: 'plain close' }, icon('x')), count = el('span', { className: 'count' }), order = el('b'), hint = el('span'), start = el('button', { type: 'button', textContent: 'Start filming' }), dial = draw('<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="52"/><circle class="run-a" cx="60" cy="60" r="52" pathLength="100"/><circle class="run-b" cx="60" cy="60" r="52" pathLength="100"/></svg>'), says = el('p', {}, order, hint); video.setAttribute('playsinline', ''); close.setAttribute('aria-label', 'Close the camera'); says.setAttribute('aria-live', 'assertive');
  const stage = el('div', { id: 'stage' }, el('div', { className: 'frame' }, video, close, el('p', { className: 'asked' }, el('small', { textContent: 'They asked' }), show)), el('div', { className: 'panel' }, el('div', { className: 'ring' }, dial, count), says, start)); stage.setAttribute('role', 'dialog'); stage.setAttribute('aria-label', 'Camera');
  const tell = (step, big, small) => { stage.dataset.step = step; order.textContent = big; hint.textContent = small; }, turn = p => { dial.querySelector('.run-a').style.strokeDasharray = `${Math.min(p, .5) * 100} 100`; dial.querySelector('.run-b').style.strokeDasharray = `${Math.max(p - .5, 0) * 100} 100`; };
  let stream, ws, timer, spin, opened = false; const kept = [];
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser gives the page no camera');
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    turn(0); tell('ready', 'Fit both in', 'The item and the paper'); document.body.append(stage); document.body.classList.add('locked'); video.srcObject = stream; await video.play(); for (let i = 0; i < 50 && !video.videoWidth; i++) await wait(100); if (!video.videoWidth) throw new Error('The camera opened but gave no picture'); opened = true;
    if (!await new Promise(r => { start.onclick = () => r(true); close.onclick = () => r(false); start.focus({ preventScroll: true }); })) return { closed: true };
    start.hidden = true; tell('open', 'One moment', 'Hold the phone still');
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { alpha: false }), tiny = document.createElement('canvas'), tctx = tiny.getContext('2d', { willReadFrequently: true }); tiny.width = 9; tiny.height = 8; canvas.width = 480; canvas.height = Math.round(480 * video.videoHeight / video.videoWidth);
    const picture = () => { ctx.drawImage(video, 0, 0, canvas.width, canvas.height); tctx.drawImage(canvas, 0, 0, 9, 8); const d = tctx.getImageData(0, 0, 9, 8).data, grey = new Uint8Array(72); for (let i = 0; i < 72; i++) grey[i] = Math.round(.299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]); return new Promise(r => canvas.toBlob(b => r(b && [grey, b]), 'image/jpeg', .55)); };
    ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws/check/' + id); await later(new Promise((yes, no) => { ws.onopen = yes; ws.onerror = () => no(new Error('The connection did not open')); }), 15000, 'The connection did not open');
    ws.send(JSON.stringify({ t: 'hello', key, where, device: navigator.userAgent, size: canvas.width + 'x' + canvas.height, codeSeconds }));
    const r = await new Promise((yes, no) => {
      let busy = false, over = false, skipped = 0; const steps = [[0, 'Show the front', 'Item and paper together'], [2400, 'Move to the side', 'Walk around it, slowly'], [5600, 'Now the paper', 'Go closer, keep it sharp']];
      const end = () => { if (over) return; over = true; clearInterval(timer); cancelAnimationFrame(spin); turn(1); count.textContent = ''; tell('done', 'Done', 'Checking the film'); ws.send(JSON.stringify({ t: 'done', skipped })); };
      const send = async () => { if (busy || over) return; if (ws.bufferedAmount > 200000) { skipped++; return; } busy = true; try { const p = await picture(); if (p && !over && ws.readyState === 1) { ws.send(new Blob(p)); kept.push(p[1]); } } finally { busy = false; } };
      close.onclick = () => yes({ closed: true });
      ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'go') { timer = setInterval(send, 1000 / 6); send(); }
        if (m.t === 'started') { const t0 = performance.now(); let at = -1; const step = () => { const t = Math.min(performance.now() - t0, LEN), k = steps.findLastIndex(s => t >= s[0]); turn(t / LEN); count.textContent = Math.max(1, Math.ceil((LEN - t) / 1000)); if (k !== at) { at = k; tell('film-' + (k + 1), steps[k][1], steps[k][2]); if (k) navigator.vibrate?.(60); } if (t < LEN && !over) spin = requestAnimationFrame(step); }; step(); }
        if (m.t === 'no') yes({ refused: m.why }); if (m.t === 'stop') end(); if (m.t === 'result') yes(m); };
      ws.onclose = () => no(new Error('The connection closed too early')); ws.onerror = () => no(new Error('The connection broke')); setTimeout(() => no(new Error('No answer after 40 seconds')), 40000);
    });
    return { ...r, urls: r.said === '' ? kept.slice(0, r.pictures).map(b => URL.createObjectURL(b)) : [] };
  } catch (e) { post('/api/note', { kind: 'camera failed', text: (opened ? 'after opening: ' : '') + words(e), where, device: navigator.userAgent }); return { failed: words(e), opened }; }
  finally { clearInterval(timer); cancelAnimationFrame(spin); stream?.getTracks().forEach(t => t.stop()); try { ws?.close(); } catch {} stage.remove(); document.body.classList.remove('locked'); }
}
