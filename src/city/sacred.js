// CINZA — the buildings that are not houses: churches with their fronts, towers and tiles, and
// the big stone blocks the city built for its trade, its post and its theatres. Drawn by the
// workers with the same few strokes near and far; far away the small ones are left out.
import { Face } from '../engine/quads.js';
import { fitted } from './front.js';

const PLAIN = { ashlar: [0.55, 0.51, 0.44], stone: [0.47, 0.44, 0.38], plinth: [0.40, 0.38, 0.33], azul: [0.40, 0.50, 0.66], glass: [0.035, 0.045, 0.055], dark: [0.02, 0.02, 0.022], iron: [0.05, 0.055, 0.06], roof: [1, 1, 1] };
export const WHITE = [0.86, 0.82, 0.73], DOORS = [[0.055, 0.12, 0.08], [0.17, 0.03, 0.025], [0.10, 0.065, 0.04]];

// one hand for both drawings
export class Pen {
  constructor(q, mats, far = null) { this.q = q; this.M = mats; this.far = far; }
  quad(k, a, b, c, d, o = {}) { if (this.far) this.far(a, b, c, d, k === 'roof' ? 3 : 0, o.color || PLAIN[k]); else this.q.quad(this.M[k], a, b, c, d, k === 'glass' || k === 'dark' ? { cast: false, ...o } : o); }
}
const dome = (u, v, r, n, a0 = 0, a1 = Math.PI) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [u + Math.cos(a) * r, v + Math.sin(a) * r]; });

// a flat shape with no dents in it, corners counter-clockwise
function flat(F, k, pts, w, o) { const P = pts.map(([u, v]) => F.at(u, v, w)); for (let i = 1; i + 1 < P.length; i += 2) F.m.quad(k, P[0], P[i], P[i + 1], P[Math.min(i + 2, P.length - 1)], o); }
// a band of stone following a line of points, `t` thick on the outside of it
function band(F, k, inner, outer, w1, w2, o) {
  for (let i = 0; i + 1 < inner.length; i++) { const a = inner[i], b = inner[i + 1], c = outer[i + 1], d = outer[i], A = (p, w) => F.at(p[0], p[1], w); F.m.quad(k, A(d, w2), A(c, w2), A(b, w2), A(a, w2), o); F.m.quad(k, A(d, w1), A(c, w1), A(c, w2), A(d, w2), o); F.m.quad(k, A(a, w2), A(b, w2), A(b, w1), A(a, w1), o); }
}
const ring = (F, k, u, v, r0, r1, w1, w2, n = 10, a0 = 0, a1 = Math.PI) => band(F, k, dome(u, v, r0, n, a0, a1), dome(u, v, r1, n, a0, a1), w1, w2);

// a round-headed light in a stone frame, with its lead
export function light(F, u, v, w, h, near, { pane = 'glass', frame = 0.24, sill = true, out = 0.18 } = {}) {
  const r = w / 2, s = v + h - r; if (pane) flat(F, pane, [[u - r, v], [u + r, v], ...dome(u, s, r, near ? 10 : 4)], near ? 0.05 : 0.14); if (!near) return;
  ring(F, 'stone', u, s, r, r + frame, 0, out); F.block('stone', u - r - frame, v, u - r, s, 0, out); F.block('stone', u + r, v, u + r + frame, s, 0, out); if (sill) F.block('stone', u - r - frame - 0.1, v - 0.2, u + r + frame + 0.1, v, 0, out + 0.12);
  if (pane !== 'glass') return; const n = Math.max(2, Math.round(w / 0.5)); for (let i = 1; i < n; i++) { const x = -r + (w * i) / n; F.block('iron', u + x - 0.02, v, u + x + 0.02, s + Math.sqrt(Math.max(0, r * r - x * x)), 0.05, 0.085, { cast: false }); } for (let y = v + 0.6; y < v + h - 0.2; y += 0.6) { const q = y > s ? Math.sqrt(Math.max(0, r * r - (y - s) ** 2)) : r; F.block('iron', u - q, y - 0.018, u + q, y + 0.018, 0.05, 0.08, { cast: false }); }
}
function oculus(F, u, v, r, near, pane = 'glass') { flat(F, pane, dome(u, v, r, near ? 14 : 6, 0, Math.PI * 2).slice(0, -1), near ? 0.05 : 0.14); if (near) ring(F, 'stone', u, v, r, r + 0.24, 0, 0.2, 16, 0, Math.PI * 2); }
export function pilaster(F, u, v0, v1, w, near, out = 0.2) { F.block('stone', u - w / 2, v0, u + w / 2, v1, 0, out); if (!near) return; F.block('stone', u - w * 0.6, v0, u + w * 0.6, v0 + 0.5, 0, out + 0.08); F.block('stone', u - w * 0.58, v1 - 0.62, u + w * 0.58, v1 - 0.5, 0, out + 0.06); F.block('stone', u - w * 0.64, v1 - 0.22, u + w * 0.64, v1, 0, out + 0.12); }
export function cornice(F, u0, u1, v, near, out = 0.42, h = 0.62) { if (!near) { F.block('stone', u0, v, u1, v + h, 0, out); return; } F.block('stone', u0, v, u1, v + h * 0.35, 0, out * 0.4); F.block('stone', u0, v + h * 0.35, u1, v + h * 0.75, 0, out * 0.78); F.block('stone', u0, v + h * 0.75, u1, v + h, 0, out); }

// something turned on a lathe, round a point of the front
function turned(F, k, u, w, prof, n = 8) { const P = (r, v, a) => F.at(u + Math.cos(a) * r, v, w + Math.sin(a) * r); for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319 + 0.3927, b = ((i + 1) / n) * 6.28319 + 0.3927, [r0, v0] = prof[j], [r1, v1] = prof[j + 1]; F.m.quad(k, P(r0, v0, b), P(r0, v0, a), P(r1, v1, a), P(r1, v1, b)); } }
const cross = (F, u, v, w, k = 1) => { F.block('iron', u - 0.05 * k, v, u + 0.05 * k, v + 1.5 * k, w - 0.05, w + 0.05); F.block('iron', u - 0.42 * k, v + 0.92 * k, u + 0.42 * k, v + 1.02 * k, w - 0.05, w + 0.05); };

function belfry(F, u0, u1, H, h, near, top) {
  const tw = u1 - u0, c = (u0 + u1) / 2, sides = [[F, u0], ...[1, 2, 3].map((k) => { const [U, N] = [F.u, F.n], q = [[N, U, [u1, -0.1]], [[-U[0], 0, -U[2]], [-N[0], 0, -N[2]], [u1, -tw - 0.1]], [N, [-U[0], 0, -U[2]], [u0, -tw - 0.1]]][k - 1]; const o = F.at(q[2][0], 0, q[2][1]), V = k === 1 ? [-N[0], 0, -N[2]] : k === 2 ? [-U[0], 0, -U[2]] : N, W = k === 1 ? U : k === 2 ? [-N[0], 0, -N[2]] : [-U[0], 0, -U[2]]; return [new Face(F.m, o, V, W), 0]; })];
  sides.forEach(([S, o], i) => { S.rect('ashlar', o, H - 0.1, o + tw, H + h, i ? 0 : -0.1); const G = i ? S : new Face(F.m, F.at(0, 0, -0.1), F.u, F.n); light(G, o + tw / 2, H + h * 0.2, tw * 0.4, h * 0.56, near, { pane: 'dark', frame: 0.22 }); for (const e of [0.3, tw - 0.3]) pilaster(G, o + e, H, H + h - 0.5, 0.5, near, 0.14); cornice(G, o - 0.25, o + tw + 0.25, H + h - 0.5, near, 0.4, 0.55); });
  const r = tw * 0.52, v = H + h + 0.02; if (top === 'spire') turned(F, 'ashlar', c, -tw / 2 - 0.1, [[r * 1.15, v], [r * 0.95, v + 0.4], [r * 0.34, v + tw * 0.95], [0.12, v + tw * 1.45], [0, v + tw * 1.5]], 8); else turned(F, 'ashlar', c, -tw / 2 - 0.1, [[r * 1.1, v], [r * 1.12, v + 0.3], [r * 1.02, v + tw * 0.3], [r * 0.72, v + tw * 0.56], [r * 0.34, v + tw * 0.7], [r * 0.28, v + tw * 0.98], [r * 0.4, v + tw * 1.04], [0.1, v + tw * 1.3], [0, v + tw * 1.32]], near ? 12 : 8); if (near) cross(F, c, v + tw * 1.3, -tw / 2 - 0.1, 0.8);
}

// The front of a church, w wide, from the ground at v0 to the eaves at H.
export function front(F, w, v0, H, near, { skin = 'wall', color = WHITE, azul = false, door = DOORS[0], spire = false, plainTop = false, low = v0 - 1.6 } = {}) {
  const h = H - v0, c = w / 2, big = w >= 13.5, so = { color }, tw = Math.min(4.3, w * 0.25), T = 1.5, wall = skin === 'wall' ? so : {};
  F.block(skin, -0.04, low, w + 0.04, H - 0.02, -T, 0, wall); F.block('plinth', -0.09, low, w + 0.09, v0 + 0.85, 0, 0.12);
  const P = big ? [0.5, tw - 0.1, w - tw + 0.1, w - 0.5] : w > 8.5 ? [0.45, w * 0.27, w * 0.73, w - 0.45] : [0.4, w - 0.4], pw = Math.min(0.85, w * 0.08);
  if (azul) for (let i = 0; i + 1 < P.length; i++) F.rect('azul', P[i] + pw / 2, v0 + 0.85, P[i + 1] - pw / 2, H - 0.9, near ? 0.03 : 0.12);
  for (const u of P) pilaster(F, u, v0 + 0.85, H - 0.85, pw, near); cornice(F, -0.15, w + 0.15, H - 0.85, near, 0.5, 0.85); if (h > 11) cornice(F, 0, w, v0 + h * 0.47, near, 0.26, 0.4);
  // the door: leaves, jambs, and a curved hood held on scrolls
  const dw = Math.min(2.3, w * 0.24), dh = Math.min(4.1, h * 0.34); F.rect('paint', c - dw / 2, v0, c + dw / 2, v0 + dh, near ? 0.05 : 0.16, { color: door });
  if (near) {
    for (let i = 0; i < 2; i++) for (const [a, b] of [[0.05, 0.3], [0.34, 0.62], [0.66, 0.95]]) F.block('paint', c - dw / 2 + (i * dw) / 2 + 0.12, v0 + dh * a, c - dw / 2 + ((i + 1) * dw) / 2 - 0.12, v0 + dh * b, 0.05, 0.1, { color: door });
    for (const s of [-1, 1]) { const u = c + s * (dw / 2 + 0.28); F.block('stone', u - 0.28, v0, u + 0.28, v0 + dh + 0.1, 0, 0.42); F.block('stone', u - 0.36, v0, u + 0.36, v0 + 0.6, 0, 0.52); } F.block('stone', c - dw / 2 - 0.75, v0 + dh, c + dw / 2 + 0.75, v0 + dh + 0.55, 0, 0.6); ring(F, 'stone', c, v0 + dh + 0.55, dw * 0.42, dw * 0.42 + 0.3, 0, 0.5, 10); flat(F, 'stone', [[c - dw * 0.42, v0 + dh + 0.55], [c + dw * 0.42, v0 + dh + 0.55], ...dome(c, v0 + dh + 0.55, dw * 0.42, 8)], 0.16);
    for (let i = 0; i < 2; i++) F.block('stone', c - dw * 0.9 - 0.4 + i * 0.35, v0 - 0.4, c + dw * 0.9 + 0.4 - i * 0.35, v0 + 0.14 * (i + 1) - 0.02, 0, 0.95 - i * 0.38);
  }
  const wy = v0 + h * 0.53, wh = Math.min(3.6, h * 0.27); light(F, c, wy, Math.min(2.1, w * 0.2), wh, near); if (w > 8.5) for (const s of [-1, 1]) { const u = big ? c + s * (c - tw / 2 - 0.2) : c + s * w * 0.32; light(F, u, wy + 0.2, Math.min(1.0, w * 0.09), wh * 0.75, near, big ? {} : { pane: 'dark' }); if (big) light(F, u, v0 + h * 0.17, 0.9, 2.1, near); }
  // what stands over the eaves: a gable of two curves with an eye in it, between the bells
  const a = big ? tw : w * 0.04, b = w - a, m = (b - a) / 2, rise = plainTop ? m * 0.42 : Math.min(5.2, m * 0.74), L = []; if (plainTop) L.push([a, H], [c, H + rise], [b, H]); else for (let i = 0; i <= 12; i++) { const t = i / 6 - 1, k = Math.abs(t), y = k > 0.62 ? 0.34 * ((1 - k) / 0.38) ** 0.5 : 0.34 + 0.66 * Math.sqrt(Math.max(0, 1 - (k / 0.62) ** 2.2)); L.push([c + t * m, H + rise * y]); }
  for (let i = 0; i + 1 < L.length; i++) { const p = L[i], q = L[i + 1]; F.m.quad(skin, F.at(p[0], H, -0.04), F.at(q[0], H, -0.04), F.at(q[0], q[1], -0.04), F.at(p[0], p[1], -0.04), wall); F.m.quad(skin, F.at(q[0], H, -0.7), F.at(p[0], H, -0.7), F.at(p[0], p[1], -0.7), F.at(q[0], q[1], -0.7), wall); }
  const up = L.map(([x, y]) => [x + (x - c) * 0.012, y + 0.32]), rev = [...L].reverse(), upr = [...up].reverse(); band(F, 'stone', rev, upr, -0.8, 0.26); if (rise > 2) oculus(F, c, H + rise * 0.42, Math.min(0.75, rise * 0.17), near);
  turned(F, 'stone', c, -0.35, [[0.42, H + rise + 0.2], [0.42, H + rise + 0.62], [0.2, H + rise + 0.8], [0.12, H + rise + 1.2]], 6); if (near) cross(F, c, H + rise + 1.15, -0.35, 1);
  if (big) { const bh = Math.min(6.2, 3.4 + tw * 0.6); belfry(F, 0.02, tw, H, bh, near, spire ? 'spire' : 'dome'); belfry(F, w - tw, w - 0.02, H, bh, near, spire ? 'spire' : 'dome'); } else if (near) for (const u of [0.45, w - 0.45]) turned(F, 'stone', u, -0.4, [[0.34, H], [0.34, H + 0.4], [0.14, H + 0.55], [0.38, H + 1.0], [0.3, H + 1.3], [0.08, H + 1.7], [0, H + 1.9]], 8);
}

// Any other side of a church: bare wall, high windows, and something to hold the roof back.
export function flank(F, L, g, H, near, { skin = 'wall', color = WHITE, azul = false } = {}) {
  const base = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((t) => g(t * L))), h = H - base; F.rect(skin, 0, -0.8, L, H, 0, skin === 'wall' ? { color } : {}); if (h < 2) return;
  F.block('plinth', 0, -0.8, L, base + 0.55, 0, 0.1); if (azul) F.rect('azul', 0.3, base + 0.55, L - 0.3, H - 0.5, near ? 0.03 : 0.1); cornice(F, 0, L, H - 0.5, near, 0.34, 0.5);
  if (L > 3.4) { const n = Math.max(1, Math.round(L / 5.2)), p = L / n; for (let i = 0; i < n; i++) light(F, (i + 0.5) * p, base + h * 0.5, Math.min(1.5, p * 0.3), Math.min(3.2, h * 0.32), near); for (let i = 0; i <= n; i++) pilaster(F, Math.min(L - 0.3, Math.max(0.3, i * p)), base + 0.55, H - 0.5, 0.55, near, 0.14); }
}

// A public building, one storey of arches and then tall windows with stone over them.
export function palace(F, W, H, base, { color = null, wood = DOORS[0], grand = true, r, fh: level = 0 }) {
  // `fh`: floors at one height along the whole building, however the street falls (see facade)
  const wall = color ? ['wall', { color }] : ['ashlar', {}], h = H - base, open = h > 3.4, up = level ? fitted(h - 0.5, level, 3.75) : 0, G = open ? (level ? (up ? h - 0.5 - up * level : h - 0.2) : Math.min(4.5, h - 0.2)) : 0; if (base > 0.02) F.rect('plinth', 0, -0.6, W, base, 0); F.rect(open ? 'ashlar' : wall[0], 0, base, W, base + G, 0, open ? {} : wall[1]); F.rect(...[wall[0], 0, base + G, W, H, 0, wall[1]]); if (!open || W < 1.6) return;
  const n = Math.max(1, Math.round(W / 3.3)), p = W / n, fl = level ? up : Math.max(0, Math.round((h - G - 0.5) / 3.9)), fh = fl ? (h - G - 0.5) / fl : 0, door = Math.floor(n / 2); let from = 0;
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * p, w = Math.min(1.7, p - 1.1), a = G > 3.6; if (w < 0.5) continue; if (a) { const s = base + 3.15 - w / 2, shut = i === door || r() < 0.45; if (shut) { F.rect('paint', c - w / 2, base + 0.03, c + w / 2, s, 0.05, { color: wood }); for (const e of [-1, 1]) for (const [q, t] of [[0.06, 0.4], [0.46, 0.94]]) F.block('paint', c + e * w * 0.25 - w * 0.19, base + (s - base) * q, c + e * w * 0.25 + w * 0.19, base + (s - base) * t, 0.05, 0.09, { color: wood }); flat(F, 'glass', dome(c, s, w / 2, 8), 0.05); } light(F, c, base + (shut ? 0.03 : 0.9), w, shut ? 3.12 : 2.25, true, shut ? { pane: null, out: 0.13, sill: false } : { out: 0.13 }); if (shut) { F.block('stone', from, base, c - w / 2 - 0.24, base + 0.5, 0, 0.09); from = c + w / 2 + 0.24; }; }
    if (G > 5.5) { const v = base + 4.35, t = Math.min(v + 1.15, base + G - 0.45), e = w * 0.36; light(F, c, v, e * 2, t - v, true, { out: 0.13 }); }
    for (let f = 0; f < fl; f++) { const v = base + G + f * fh + 0.75, wh = Math.min(2.5, fh - 1.35), ww = w * 0.8; F.rect('glass', c - ww / 2, v, c + ww / 2, v + wh, 0.05); F.block('stone', c - ww / 2 - 0.2, v, c - ww / 2, v + wh, 0, 0.14); F.block('stone', c + ww / 2, v, c + ww / 2 + 0.2, v + wh, 0, 0.14); F.block('stone', c - ww / 2 - 0.2, v + wh, c + ww / 2 + 0.2, v + wh + 0.22, 0, 0.14); F.block('stone', c - ww / 2 - 0.3, v - 0.18, c + ww / 2 + 0.3, v, 0, 0.26);
      F.block('paint', c - 0.05, v, c + 0.05, v + wh, 0.05, 0.1, { color: [0.62, 0.6, 0.54], cast: false }); for (const q of [0.36, 0.72]) F.block('paint', c - ww / 2, v + wh * q - 0.03, c + ww / 2, v + wh * q + 0.03, 0.05, 0.09, { color: [0.62, 0.6, 0.54], cast: false });
      if (grand && f === 0) { const y = v + wh + 0.34, e = ww / 2 + 0.38; F.block('stone', c - e, y, c + e, y + 0.16, 0, 0.36); if (i % 2) flat(F, 'stone', [[c - e, y + 0.16], [c + e, y + 0.16], [c, y + 0.62]], 0.22); else flat(F, 'stone', [[c - e, y + 0.16], [c + e, y + 0.16], ...Array.from({ length: 7 }, (_, k) => { const t = 1 - k / 3; return [c + e * t, y + 0.16 + 0.42 * (1 - t * t)]; })], 0.22); } }
  }
  if (W - from > 0.05) F.block('stone', from, base, W, base + 0.5, 0, 0.09);
  F.block('stone', 0, base + G - 0.2, W, base + G + 0.12, 0, 0.24); if (grand && fl) for (let i = 0; i <= n; i++) pilaster(F, Math.min(W - 0.28, Math.max(0.28, i * p)), base + G + 0.12, H - 0.75, 0.5, true, 0.16); cornice(F, 0, W, H - 0.78, true, 0.5, 0.78);
}
