// The sample film: a small radio on a table with a spoon and a paper code, drawn from a camera that really moves to the side.
export const CODE = 'K7TX', PICTURES = 48;
const PEN = { K: [[[0, 0], [.03, 1]], [[.6, .02], [.04, .56], [.66, 1]]], 7: [[[0, .02], [.6, 0], [.2, 1]]], T: [[[0, .02], [.7, 0]], [[.35, .02], [.33, 1]]], X: [[[0, 0], [.62, 1]], [[.6, 0], [0, .98]]] };
const mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), clamp = t => Math.min(1, Math.max(0, t));
// t runs from 0 to 1. near: how much it goes close to the paper at the end.
export function scene(c, w, h, t, { near = 0 } = {}) {
  const yaw = mix(-.34, .62, ease(clamp(t / .72))), close = near * ease(clamp((t - .7) / .22)), pitch = mix(.4, .74, close), far = mix(9.4, 5.6, close), tx = mix(.1, 1.45, close), ty = mix(.62, 0, close), tz = mix(.35, 1.62, close), f = Math.min(w, h) * 1.42;
  const at = ([x, y, z]) => { x -= tx; y -= ty; z -= tz; const X = x * Math.cos(yaw) - z * Math.sin(yaw), Z = x * Math.sin(yaw) + z * Math.cos(yaw), Y = y * Math.cos(pitch) - Z * Math.sin(pitch), D = far - (y * Math.sin(pitch) + Z * Math.cos(pitch)); return [w / 2 + X * f / D, h / 2 - Y * f / D, f / D]; };
  const path = (ps, shut = true) => { c.beginPath(); ps.forEach((p, i) => { const [x, y] = at(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); if (shut) c.closePath(); }, fill = (ps, colour) => { path(ps); c.fillStyle = colour; c.fill(); };
  const line = (ps, colour, size) => { path(ps, false); c.strokeStyle = colour; c.lineWidth = size * at(ps[0])[2]; c.stroke(); }, round = (f, n = 40) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));
  c.lineCap = c.lineJoin = 'round'; c.fillStyle = '#C6A884'; c.fillRect(0, 0, w, h);
  // Lines along the table, drawn from edge to edge of the picture. Everything above the last one is wall.
  const across = z => { const a = at([-1, 0, z]), b = at([1, 0, z]), k = (b[1] - a[1]) / (b[0] - a[0]); return x => a[1] + (x - a[0]) * k; }, edge = across(-2.6), above = (y, colour) => { c.beginPath(); c.moveTo(0, y(0)); c.lineTo(w, y(w)); c.lineTo(w, -h); c.lineTo(0, -h); c.closePath(); c.fillStyle = colour; c.fill(); };
  for (const z of [-1.1, .5, 2.1, 3.4]) { const y = across(z); c.beginPath(); c.moveTo(0, y(0)); c.lineTo(w, y(w)); c.strokeStyle = '#B79671'; c.lineWidth = w / 260; c.stroke(); } above(edge, '#B4BCB4'); above(x => edge(x) - h * .012, '#D9DED8');
  fill(round(a => [.28 + Math.cos(a) * 2.05, 0, .12 + Math.sin(a) * .98]), 'rgba(67,44,22,.26)');
  const X = 1.5, Y = 1.9, Z = .55, face = (ps, colour) => fill(ps, colour);
  if (yaw > 0) face([[X, 0, Z], [X, 0, -Z], [X, Y, -Z], [X, Y, Z]], '#0A4437'); else face([[-X, 0, Z], [-X, 0, -Z], [-X, Y, -Z], [-X, Y, Z]], '#0A4437');
  face([[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]], '#1C7460'); line([[-1.05, Y, 0], [-1.05, 2.36, 0], [-.92, 2.46, 0], [.92, 2.46, 0], [1.05, 2.36, 0], [1.05, Y, 0]], '#E9E4D6', .1);
  face([[-X, 0, Z], [X, 0, Z], [X, Y, Z], [-X, Y, Z]], '#0E5A48'); face([[-X + .1, .1, Z], [X - .1, .1, Z], [X - .1, Y - .1, Z], [-X + .1, Y - .1, Z]], '#EFE9DB');
  const disc = (x, y, r, colour) => fill(round(a => [x + Math.cos(a) * r, y + Math.sin(a) * r, Z]), colour); disc(-.62, .95, .64, '#123D33'); for (const r of [.53, .41, .29, .17]) line([...round(a => [-.62 + Math.cos(a) * r, .95 + Math.sin(a) * r, Z]), [-.62 + r, .95, Z]], '#3E7566', .025); disc(-.62, .95, .07, '#F0AFBF');
  face([[.2, 1.18, Z], [1.24, 1.18, Z], [1.24, 1.56, Z], [.2, 1.56, Z]], '#F0AFBF'); for (let i = 0; i < 9; i++) line([[.3 + i * .105, 1.28, Z], [.3 + i * .105, i % 2 ? 1.36 : 1.42, Z]], '#7C3D4C', .02); line([[.83, 1.22, Z], [.83, 1.52, Z]], '#0F211D', .03);
  for (const x of [.47, .98]) { disc(x, .62, .23, '#0F211D'); line([[x, .62, Z], [x + .1, .77, Z]], '#EFE9DB', .035); }
  // The spoon the buyer asked for, then the paper with the code.
  const sx = -1.75, sz = 1.62; fill([...round(a => [sx + .06 + Math.cos(a) * .37, 0, sz + .07 + Math.sin(a) * .23])], 'rgba(67,44,22,.24)'); line([[sx + .3, .02, sz], [sx + 1.62, .02, sz + .2]], '#8F9A98', .1); fill(round(a => [sx + Math.cos(a) * .37, .02, sz + Math.sin(a) * .23]), '#A3AEAC'); fill(round(a => [sx - .02 + Math.cos(a) * .27, .02, sz - .01 + Math.sin(a) * .15]), '#C9D1CF');
  const P = (u, v) => [.42 + u * 2.06 + v * .1, .01, 1.12 + v * 1.02 - u * .16]; fill([[.5, 0, 1.2], [2.55, 0, 1.04], [2.65, 0, 2.08], [.6, 0, 2.24]], 'rgba(67,44,22,.22)'); fill([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], '#FBFAF4');
  [...CODE].forEach((k, i) => { for (const s of PEN[k]) line(s.map(([x, y]) => P(.1 + i * .215 + x * .2, .24 + y * .5 + (i % 2) * .03)), '#14211E', .062); });
}
