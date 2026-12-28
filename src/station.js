// CINZA — the hall of São Bento: tall arched windows to the west, granite piers, and twenty
// thousand painted tiles that outlived everybody they were painted for.
import * as THREE from 'three';
import { texture, uv, vec2, vec3, float, mix, smoothstep, sin, dot, positionWorld, normalWorldGeometry, normalize, cameraViewMatrix, cross, select, abs } from 'three/tsl';
import { NOISE, skySeen } from './engine/materials.js';
import { tex } from './engine/assets.js';

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------- the painter
// Everything is laid down as ink on white: 0 is bare glaze, 1 the deepest cobalt.
const ink = (a, d = 1) => `rgba(${Math.round(255 * (1 - d))},0,0,${a})`;

function ridge(x, W, y, amp, seed, d, H) {
  const r = rng(seed), p = Array.from({ length: 7 }, () => [r() * 6.28, 0.6 + r() * 3.5, r()]);
  const at = (u) => y + p.reduce((s, [f, k, a], i) => s + Math.sin(u * k * (i + 1) * 1.7 + f) * a / (i + 1), 0) * amp;
  x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 200; i++) x.lineTo(i / 200 * W, at(i / 200 * 6)); x.lineTo(W, H); x.closePath();
  const g = x.createLinearGradient(0, y - amp, 0, y + amp * 5); g.addColorStop(0, ink(0.95, d)); g.addColorStop(1, ink(0.95, d * 0.45)); x.fillStyle = g; x.fill();
  x.save(); x.clip();
  for (let i = 0; i < 420; i++) { const u = r() * W, v = y + r() * amp * 4; x.strokeStyle = ink(0.10 + r() * 0.12, r() < 0.4 ? 0 : d + 0.25); x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + 14, v + 5, u + 24 + r() * 40, v + 12 + r() * 10); x.stroke(); }
  x.restore();
  return (px) => at(px / W * 6);
}
function tree(x, cx, y, s, r) {
  x.strokeStyle = ink(0.9, 0.8); x.lineWidth = s * 0.07; x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo(cx + s * 0.06, y - s * 0.4, cx - s * 0.03, y - s * 0.7); x.stroke();
  for (let i = 0; i < 190; i++) {
    const a = r() * 6.28, q = Math.sqrt(r()), u = cx + Math.cos(a) * q * s * 0.42, v = y - s * 0.86 + Math.sin(a) * q * s * 0.36, lit = (u - cx) / s * -0.6 + (y - s * 0.86 - v) / s * 1.0;
    x.fillStyle = ink(0.42, Math.max(0.08, Math.min(1, 0.6 - lit * 1.1 + (r() - 0.5) * 0.3))); x.beginPath(); x.ellipse(u, v, s * 0.035 + r() * s * 0.045, s * 0.02 + r() * s * 0.03, r() * 3, 0, 7); x.fill();
  }
}
function castle(x, cx, y, s, r) {
  const wall = (u, w, h, d) => {
    const g = x.createLinearGradient(u, 0, u + w, 0); g.addColorStop(0, ink(1, d * 0.35)); g.addColorStop(0.55, ink(1, d * 0.6)); g.addColorStop(1, ink(1, d)); x.fillStyle = g; x.fillRect(u, y - h, w, h);
    const m = Math.max(3, Math.round(w / (s * 0.055))), k = w / (m * 2 - 1); for (let i = 0; i < m; i++) x.fillRect(u + i * 2 * k, y - h - k * 1.2, k, k * 1.3);
    x.fillStyle = ink(0.8, 0.95); for (let i = 0; i < w / (s * 0.16); i++) x.fillRect(u + (i + 0.5) * s * 0.16, y - h * 0.66, s * 0.018, s * 0.055);
    x.strokeStyle = ink(0.16, 0.9); x.lineWidth = 1; for (let v = 0; v < h; v += s * 0.035) { x.beginPath(); x.moveTo(u, y - v); x.lineTo(u + w, y - v + r()); x.stroke(); }
  };
  wall(cx - s * 0.62, s * 1.24, s * 0.30, 0.5); wall(cx - s * 0.7, s * 0.2, s * 0.5, 0.55); wall(cx + s * 0.46, s * 0.22, s * 0.46, 0.6); wall(cx - s * 0.16, s * 0.34, s * 0.78, 0.6); wall(cx - s * 0.4, s * 0.14, s * 0.42, 0.62);
  x.fillStyle = ink(0.95, 0.95); x.beginPath(); x.arc(cx + s * 0.01, y - s * 0.12, s * 0.06, Math.PI, 0); x.lineTo(cx + s * 0.07, y); x.lineTo(cx - s * 0.05, y); x.fill();
}
const blob = (x, pts, d, a = 1) => { x.fillStyle = ink(a, d); x.beginPath(); pts.forEach(([u, v], i) => { const n = pts[(i + 1) % pts.length], mx = (u + n[0]) / 2, my = (v + n[1]) / 2; i ? x.quadraticCurveTo(u, v, mx, my) : x.moveTo(mx, my); }); const [u, v] = pts[0], n = pts[1]; x.quadraticCurveTo(u, v, (u + n[0]) / 2, (v + n[1]) / 2); x.fill(); };
const limb = (x, pts, w, d) => { x.strokeStyle = ink(1, d); x.lineCap = x.lineJoin = 'round'; for (let i = 0; i < pts.length - 1; i++) { x.lineWidth = w * (1 - i * 0.28); x.beginPath(); x.moveTo(...pts[i]); x.lineTo(...pts[i + 1]); x.stroke(); } };

function rider(x, cx, y, s, dir, r, d0) {
  x.save(); x.translate(cx, y); x.scale(dir * s, s);
  const g = r() * 0.12, d = d0, up = r() < 0.3 ? -0.2 : 0;
  x.fillStyle = ink(0.35, 0.8); x.beginPath(); x.ellipse(0.05, 0.02, 0.62, 0.045, 0, 0, 7); x.fill();
  // far legs, near legs
  limb(x, [[-0.34, -0.52], [-0.46 - g, -0.26], [-0.38 - g, -0.02]], 0.1, d + 0.25); limb(x, [[0.32, -0.52], [0.52 + g, -0.34 + up], [0.46 + g, -0.10 + up]], 0.09, d + 0.25);
  blob(x, [[-0.52, -0.66], [-0.3, -0.82], [0.1, -0.76], [0.38, -0.86], [0.5, -0.68], [0.36, -0.46], [0, -0.42], [-0.36, -0.44], [-0.54, -0.52]], d);
  blob(x, [[0.28, -0.72], [0.42, -0.98], [0.56, -1.14], [0.68, -1.1], [0.62, -0.9], [0.52, -0.62]], d); blob(x, [[0.54, -1.18], [0.68, -1.16], [0.88, -0.94], [0.84, -0.86], [0.68, -0.93], [0.56, -1.02]], d);
  limb(x, [[-0.36, -0.5], [-0.28 + g, -0.26], [-0.34 + g, 0]], 0.115, d + 0.08); limb(x, [[0.34, -0.5], [0.42 - g, -0.26], [0.36 - g, 0]], 0.10, d + 0.08);
  blob(x, [[-0.5, -0.68], [-0.66, -0.6], [-0.72, -0.34], [-0.66, -0.2], [-0.6, -0.42]], d + 0.3);
  blob(x, [[0.4, -0.98], [0.5, -1.16], [0.42, -1.02], [0.28, -0.78], [0.3, -0.72]], Math.min(1, d + 0.4));
  // light along the back and the neck, dark under the belly
  blob(x, [[-0.44, -0.72], [-0.25, -0.79], [0.1, -0.73], [0.05, -0.66], [-0.3, -0.68]], Math.max(0, d - 0.35), 0.75); blob(x, [[-0.3, -0.47], [0.05, -0.45], [0.35, -0.5], [0.05, -0.41]], 1, 0.6);
  // saddle cloth, leg, body, arm, helm
  blob(x, [[-0.2, -0.82], [0.16, -0.8], [0.2, -0.5], [-0.04, -0.4], [-0.26, -0.5]], 0.25 + r() * 0.5); limb(x, [[0, -0.84], [0.14, -0.62], [0.1, -0.4]], 0.11, 0.75); 
  blob(x, [[-0.13, -0.8], [-0.17, -1.16], [-0.02, -1.26], [0.13, -1.16], [0.11, -0.8]], 0.3 + r() * 0.35); blob(x, [[-0.16, -1.1], [-0.34, -0.95], [-0.42, -0.62], [-0.2, -0.76]], 0.7);
  limb(x, [[0.06, -1.12], [0.2, -0.98], [0.3, -1.02]], 0.075, 0.5); x.fillStyle = ink(1, 0.12); x.beginPath(); x.arc(0.0, -1.33, 0.075, 0, 7); x.fill(); blob(x, [[-0.09, -1.34], [-0.04, -1.45], [0.06, -1.44], [0.1, -1.34], [0, -1.37]], 0.8);
  x.lineCap = 'butt'; x.strokeStyle = ink(1, 0.92); x.lineWidth = 0.022; const lean = (r() - 0.3) * 0.7; x.beginPath(); x.moveTo(0.3 - lean * 0.6, -0.55); x.lineTo(0.3 + lean, -2.1); x.stroke();
  if (r() < 0.6) blob(x, [[0.3 + lean, -2.08], [0.02 + lean, -2.02], [-0.18 + lean, -1.94], [0.0 + lean, -1.84], [0.27 + lean * 0.86, -1.82]], 0.35 + r() * 0.5);
  x.strokeStyle = ink(0.75, 1); x.lineWidth = 0.014; x.beginPath(); x.moveTo(-0.5, -0.67); x.quadraticCurveTo(0, -0.82, 0.38, -0.86); x.moveTo(0.42, -0.98); x.lineTo(0.57, -1.17); x.lineTo(0.88, -0.93); x.stroke();
  x.restore();
}
function walker(x, cx, y, s, dir, r, load) {
  x.save(); x.translate(cx, y); x.scale(dir * s, s); const k = 0.1 + r() * 0.12, d = 0.35 + r() * 0.4;
  x.fillStyle = ink(0.3, 0.8); x.beginPath(); x.ellipse(0.04, 0.01, 0.26, 0.03, 0, 0, 7); x.fill();
  limb(x, [[0, -0.5], [-k, -0.26], [-k * 1.7, 0]], 0.12, d + 0.3); limb(x, [[0, -0.5], [k, -0.27], [k * 0.9, 0]], 0.12, d + 0.15);
  blob(x, [[-0.13, -0.44], [-0.15, -0.8], [-0.05, -0.92], [0.1, -0.88], [0.15, -0.46], [0, -0.38]], d); blob(x, [[-0.1, -0.5], [-0.11, -0.8], [-0.03, -0.86], [-0.02, -0.5]], Math.max(0, d - 0.3), 0.7);
  limb(x, [[0.04, -0.82], [0.17, -0.66], [0.28, -0.76]], 0.075, d + 0.1); x.fillStyle = ink(1, 0.1); x.beginPath(); x.arc(0.02, -0.99, 0.07, 0, 7); x.fill(); blob(x, [[-0.08, -1.0], [-0.04, -1.1], [0.06, -1.1], [0.11, -1.0], [0, -1.03]], 0.85);
  if (load) blob(x, [[-0.2, -1.1], [-0.16, -1.34], [0.18, -1.36], [0.24, -1.1], [0.02, -1.06]], 0.75); else { x.strokeStyle = ink(1, 0.9); x.lineWidth = 0.022; x.beginPath(); x.moveTo(0.28, -0.3); x.lineTo(0.3 + (r() - 0.5) * 0.3, -1.75); x.stroke(); }
  x.restore();
}

function scene(kind) {
  const W = 3072, H = 640;
  return canvas(W, H, (x) => {
    const r = rng(kind === 'war' ? 1140 : 1905), P = 58;
    x.fillStyle = '#ff0000'; x.fillRect(0, 0, W, H);                         // red channel holds the glaze
    const sky = x.createLinearGradient(0, P, 0, H * 0.55); sky.addColorStop(0, ink(1, 0.42)); sky.addColorStop(1, ink(1, 0.06)); x.fillStyle = sky; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const cx = r() * W, cy = P + 20 + r() * H * 0.28, s = 30 + r() * 60; for (let k = 0; k < 16; k++) { const u = cx + (r() - 0.5) * s * 4, v = cy + (r() - 0.5) * s * 0.6, q = s * (0.3 + r() * 0.5), g = x.createRadialGradient(u, v - q * 0.3, 0, u, v, q); const lit = r() < 0.65; g.addColorStop(0, ink(0.5, lit ? 0 : 0.35)); g.addColorStop(1, ink(0, lit ? 0 : 0.35)); x.fillStyle = g; x.fillRect(u - q, v - q, q * 2, q * 2); } }
    ridge(x, W, H * 0.44, 26, 31 + kind.length, 0.26, H); const far = ridge(x, W, H * 0.52, 24, 77 + kind.length, 0.36, H);
    if (kind === 'war') {
      castle(x, W * 0.26, far(W * 0.26) + 22, 210, r); castle(x, W * 0.79, far(W * 0.79) + 16, 150, r);
      for (let i = 0; i < 26; i++) tree(x, r() * W, H * 0.60 + r() * 20, 50 + r() * 34, r);
      ridge(x, W, H * 0.66, 9, 5, 0.3, H);
      for (let i = 0; i < 70; i++) { const u = r() * W; walker(x, u, H * 0.70 + r() * 18, 54 + r() * 12, u < W * 0.5 ? 1 : -1, r, false); }
      for (let i = 0; i < 17; i++) { const u = (i + r()) / 17 * W; rider(x, u, H * 0.79 + r() * 18, 82 + r() * 16, u < W * 0.52 ? 1 : -1, r, 0.2 + r() * 0.4); }
      for (let i = 0; i < 34; i++) { const u = r() * W; walker(x, u, H * 0.855 + r() * 12, 98 + r() * 16, u < W * 0.5 ? 1 : -1, r, false); }
      for (let i = 0; i < 13; i++) { const u = (i + 0.2 + r() * 0.6) / 13 * W; rider(x, u, H * 0.9 + r() * 6, 140 + r() * 24, u < W * 0.5 ? 1 : -1, r, 0.16 + r() * 0.5); }
    } else {
      // the Douro in September: terraces, the river, boats going down with the wine
      for (let k = 0; k < 11; k++) { const y0 = H * (0.5 + k * 0.014); x.strokeStyle = ink(0.5, 0.75); x.lineWidth = 2.2; x.beginPath(); for (let u = 0; u <= W; u += 24) x.lineTo(u, y0 + Math.sin(u / 210 + k * 0.5) * 9 + Math.sin(u / 77) * 3); x.stroke(); for (let u = 0; u < W; u += 13) { x.fillStyle = ink(0.45, 0.8); x.beginPath(); x.arc(u + r() * 5, y0 - 4 + Math.sin(u / 210 + k * 0.5) * 9 + Math.sin(u / 77) * 3, 2 + r() * 2.4, 0, 7); x.fill(); } }
      const w = x.createLinearGradient(0, H * 0.64, 0, H * 0.78); w.addColorStop(0, ink(1, 0.12)); w.addColorStop(1, ink(1, 0.38)); x.fillStyle = w; x.fillRect(0, H * 0.645, W, H * 0.15);
      for (let i = 0; i < 700; i++) { const v = H * (0.65 + r() * 0.14), u = r() * W; x.strokeStyle = ink(0.3, r() < 0.5 ? 0 : 0.7); x.lineWidth = 1.3; x.beginPath(); x.moveTo(u, v); x.lineTo(u + 14 + r() * 40, v); x.stroke(); }
      for (let i = 0; i < 7; i++) { const u = (i + 0.2 + r() * 0.6) / 7 * W, y = H * 0.71 + r() * 28, s = 120 + r() * 50; x.fillStyle = ink(0.35, 0.75); x.fillRect(u - s * 0.6, y, s * 1.2, 7); blob(x, [[u - s * 0.75, y - s * 0.24], [u - s * 0.45, y - s * 0.05], [u + s * 0.4, y - s * 0.05], [u + s * 0.7, y - s * 0.2], [u + s * 0.4, y + 4], [u - s * 0.45, y + 4]], 0.8); for (let k = 0; k < 6; k++) { x.fillStyle = ink(1, 0.35 + r() * 0.25); x.beginPath(); x.ellipse(u - s * 0.3 + k * s * 0.12, y - s * 0.1, s * 0.055, s * 0.07, 0, 0, 7); x.fill(); x.strokeStyle = ink(0.8, 0.9); x.lineWidth = 1.6; x.stroke(); } x.strokeStyle = ink(1, 0.9); x.lineWidth = 3; x.beginPath(); x.moveTo(u, y); x.lineTo(u, y - s * 0.95); x.stroke(); const g = x.createLinearGradient(u - s * 0.34, 0, u + s * 0.34, 0); g.addColorStop(0, ink(1, 0.04)); g.addColorStop(1, ink(1, 0.42)); x.fillStyle = g; x.beginPath(); x.moveTo(u - s * 0.32, y - s * 0.9); x.lineTo(u + s * 0.32, y - s * 0.9); x.quadraticCurveTo(u + s * 0.42, y - s * 0.5, u + s * 0.28, y - s * 0.22); x.lineTo(u - s * 0.28, y - s * 0.22); x.quadraticCurveTo(u - s * 0.16, y - s * 0.55, u - s * 0.32, y - s * 0.9); x.fill(); }
      ridge(x, W, H * 0.80, 9, 9, 0.34, H);
      for (let i = 0; i < 12; i++) tree(x, r() * W, H * 0.87 + r() * 20, 150 + r() * 60, r);
      for (let i = 0; i < 44; i++) walker(x, r() * W, H * 0.88 + r() * 14, 104 + r() * 20, r() < 0.7 ? 1 : -1, r, r() < 0.7);
    }
    for (let i = 0; i < 900; i++) { const u = r() * W, v = H * 0.84 + r() * H * 0.08; x.strokeStyle = ink(0.35, 0.5 + r() * 0.5); x.lineWidth = 1.6; x.beginPath(); x.moveTo(u, v + 6); x.quadraticCurveTo(u + 2, v, u + (r() - 0.5) * 12, v - 5 - r() * 9); x.stroke(); }
    // the painted frame: a dark band, scrolling leaves, a bead
    for (const [y0, f] of [[0, 1], [H, -1]]) {
      x.save(); x.translate(0, y0); x.scale(1, f); x.fillStyle = ink(1, 0.05); x.fillRect(0, 0, W, P); x.fillStyle = ink(1, 0.9); x.fillRect(0, 0, W, 7); x.fillRect(0, P - 9, W, 9); x.fillStyle = ink(1, 0.5); x.fillRect(0, 10, W, 3);
      for (let u = 0; u < W; u += 96) { x.strokeStyle = ink(1, 0.75); x.lineWidth = 4.5; for (const q of [1, -1]) { x.beginPath(); for (let a = 0; a < 5.4; a += 0.2) x.lineTo(u + 48 + q * (Math.cos(a) * (19 - a * 2.6) + 24), 30 + q * Math.sin(a) * (17 - a * 2.3)); x.stroke(); } blob(x, [[u + 40, 30], [u + 48, 17], [u + 56, 30], [u + 48, 43]], 0.65); blob(x, [[u - 6, 30], [u, 20], [u + 6, 30], [u, 40]], 0.85); }
      x.restore();
    }
  });
}
const frieze = () => canvas(1024, 256, (x) => {
  x.fillStyle = '#d9b45a'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#20457f'; x.fillRect(0, 0, 1024, 26); x.fillRect(0, 230, 1024, 26); x.fillStyle = '#efe9d6'; x.fillRect(0, 26, 1024, 8); x.fillRect(0, 222, 1024, 8);
  for (let i = 0; i < 4; i++) { const u = i * 256 + 128; x.fillStyle = '#efe9d6'; x.beginPath(); x.ellipse(u, 128, 92, 72, 0, 0, 7); x.fill(); x.strokeStyle = '#7a3f22'; x.lineWidth = 8; x.stroke(); x.fillStyle = '#3a6a9e'; for (let k = 0; k < 8; k++) { x.save(); x.translate(u, 128); x.rotate(k * Math.PI / 4); x.beginPath(); x.ellipse(0, -34, 11, 26, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = '#a8542c'; x.beginPath(); x.arc(u, 128, 13, 0, 7); x.fill(); x.strokeStyle = '#2f6b52'; x.lineWidth = 9; for (const q of [1, -1]) { x.beginPath(); for (let a = 0; a < 5; a += 0.2) x.lineTo(u + 128 + Math.cos(a) * (30 - a * 4) * q, 128 + q * 30 + q * Math.sin(a) * (30 - a * 4)); x.stroke(); } }
});

// Painted tile on a wall: `map` stretched over its uv, `du` by `dv` tiles across it.
function glazed(map, du, dv, { inked = false, repeat = 1, lost = 0.2 } = {}) {
  const m = new THREE.MeshStandardNodeMaterial(), t = new THREE.CanvasTexture(map); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = inked ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.userData.ink = inked;
  const hash = (p) => sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453).fract();
  const q = uv().mul(vec2(du, dv)), cell = q.floor(), f = q.fract(), h1 = hash(cell), h2 = hash(cell.add(37.7)), h3 = hash(cell.add(91.3));
  const s = texture(t, uv().mul(vec2(repeat, 1))), P = vec2(positionWorld.x.add(positionWorld.z), positionWorld.y), N = normalize(normalWorldGeometry);
  let c = s.rgb;
  if (inked) { const d = float(1).sub(s.r).add(texture(NOISE, P.div(0.9)).r.sub(0.5).mul(0.10)).clamp(0, 1).toVar(); c = mix(mix(vec3(0.74, 0.755, 0.735), vec3(0.17, 0.30, 0.55), smoothstep(0, 0.55, d)), vec3(0.018, 0.04, 0.145), smoothstep(0.45, 1, d)); }
  const e = 0.03, joint = smoothstep(0, e, f.x).mul(smoothstep(0, e, f.y)).mul(smoothstep(0, e, f.x.oneMinus())).mul(smoothstep(0, e, f.y.oneMinus()));
  const field = texture(NOISE, P.div(11)).b.mul(0.65).add(texture(NOISE, P.div(2.7)).a.mul(0.35)), gone = smoothstep(0, 0.01, field.add(h3.mul(0.16)).sub(float(1.02).sub(lost)));
  const streak = smoothstep(0.45, 0.85, texture(NOISE, vec2(P.x.div(1.7), P.y.div(15))).b), bed = texture(tex('white_plaster_02_d', true), P.div(1.4)).rgb.mul(vec3(0.40, 0.36, 0.30));
  const glaze = c.mul(h1.mul(0.13).add(0.87)).mul(mix(vec3(1), vec3(0.58, 0.54, 0.45), streak.mul(0.75)));
  m.colorNode = mix(mix(vec3(0.27, 0.26, 0.235), glaze, joint), bed, gone);
  m.roughnessNode = mix(mix(float(0.9), h2.mul(0.1).add(0.13).add(streak.mul(0.3)), joint), float(0.96), gone);
  const T = normalize(cross(vec3(0, 1, 0), N)), n = vec2(h1.sub(0.5), h2.sub(0.5)).mul(0.05).mul(gone.oneMinus()), w = normalize(N.add(T.mul(n.x)).add(vec3(0, 1, 0).mul(n.y)));
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = skySeen(positionWorld, w).mul(mix(float(0.75), float(1), joint));
  return m;
}

export function buildHall(world, { X1, X2, Z1, Z2, FY, H, holes }) {
  const M = world.mats, wall = M.graniteBig, solidBox = (x1, x2, y1, y2, z1, z2, mat = wall, o = {}) => world.box(x2 - x1, y2 - y1, z2 - z1, mat, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, { occlude: true, ...o });
  const trim = (x1, x2, y1, y2, z1, z2, mat = M.granite) => solidBox(x1, x2, y1, y2, z1, z2, mat, { solid: false, occlude: false });
  const iron = (x1, x2, y1, y2, z1, z2) => trim(x1, x2, y1, y2, z1, z2, M.iron);

  // ---- west front: the way in, and a great window either side of it
  const SILL = FY + 3.4, SPRING = FY + 8.6, TOP = FY + H;
  for (const [a, b] of [[Z1, -134], [-126, Z2]]) {
    const mid = (a + b) / 2, w1 = mid - 2.7, w2 = mid + 2.7;
    solidBox(X1, X1 + 1, FY, SILL, a, b); solidBox(X1, X1 + 1, SILL, TOP, a, w1); solidBox(X1, X1 + 1, SILL, TOP, w2, b); 
    // the round head, stepped in stone behind an arch
    const N = 9; for (let i = 0; i < N; i++) { const y1 = SPRING + i / N * 2.7, y2 = SPRING + (i + 1) / N * 2.7, k = Math.sqrt(Math.max(0, 2.7 * 2.7 - (y2 - SPRING) ** 2)); trim(X1, X1 + 1, y1, y2, w1, mid - k, wall); trim(X1, X1 + 1, y1, y2, mid + k, w2, wall); }
    trim(X1, X1 + 1, SPRING + 2.7, TOP, w1, w2, wall);
    world.solid(X1, X1 + 1, SILL, TOP, w1, w2);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.78, 0.2, 8, 28, Math.PI), M.granite); arch.rotation.y = Math.PI / 2; 
    for (const x of [X1 - 0.02, X1 + 1.02]) { const g = arch.clone(); g.position.set(x, SPRING, mid); g.castShadow = true; world.scene.add(g); }
    trim(X1 - 0.2, X1 + 1.25, SILL - 0.22, SILL, w1 - 0.3, w2 + 0.3);
    // what is left of the glazing bars
    for (let i = -2; i <= 2; i++) iron(X1 + 0.46, X1 + 0.54, SILL, SPRING + Math.sqrt(2.7 * 2.7 - (i * 0.9) ** 2), mid + i * 0.9 - (i ? 0.03 : 0.05), mid + i * 0.9 + (i ? 0.03 : 0.05));
    for (let y = SILL + 1.05, k = 0; y < SPRING + 1.9; y += 1.05, k++) if ((k + (a < -140 ? 0 : 2)) % 5 !== 3) { const q = y > SPRING ? Math.sqrt(2.7 * 2.7 - (y - SPRING) ** 2) : 2.7; iron(X1 + 0.47, X1 + 0.53, y - 0.028, y + 0.028, mid - q, mid + q); }
  }
  trim(X1, X1 + 1, FY + 5, TOP, -134, -126, wall);
  // ---- the other three walls
  solidBox(X1, X2, FY, TOP, Z1, Z1 + 1); solidBox(X2 - 1, X2, FY, TOP, Z1, Z2);
  solidBox(X1, 60, FY, TOP, Z2 - 1, Z2); solidBox(70, X2, FY, TOP, Z2 - 1, Z2); solidBox(60, 70, FY + 4.2, TOP, Z2 - 1, Z2, wall, { solid: false });

  // ---- tile: a dado of granite, the painted scenes, and a coloured frieze under the cornice
  const LO = FY + 2.5, HI = FY + 9.1, FR = FY + 10.7, war = glazed(scene('war'), 270, 46, { inked: true }), douro = glazed(scene('douro'), 242, 46, { inked: true }), band = glazed(frieze(), 270, 11, { repeat: 7, lost: 0.12 });
  const panel = (mat, w, y1, y2, x, z, turn) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, y2 - y1), mat); p.position.set(x, (y1 + y2) / 2, z); p.rotation.y = turn; p.receiveShadow = true; world.scene.add(p); };
  const long = X2 - X1 - 2, deep = Z2 - Z1 - 2, cx = (X1 + X2) / 2, cz = (Z1 + Z2) / 2;
  panel(war, long, LO, HI, cx, Z1 + 1.03, 0); panel(band, long, HI + 0.3, FR, cx, Z1 + 1.03, 0);
  panel(douro, deep, LO, HI, X2 - 1.03, cz, -Math.PI / 2); panel(band, deep, HI + 0.3, FR, X2 - 1.03, cz, -Math.PI / 2);
  for (const [a, b] of [[X1 + 1, 60], [70, X2 - 1]]) panel(band, b - a, HI + 0.3, FR, (a + b) / 2, Z2 - 1.03, Math.PI);
  const rail = (y1, y2, out) => { trim(X1 + 1, X2 - 1, y1, y2, Z1 + 1, Z1 + 1 + out); trim(X2 - 1 - out, X2 - 1, y1, y2, Z1 + 1, Z2 - 1); trim(X1 + 1, X2 - 1, y1, y2, Z2 - 1 - out, Z2 - 1); };
  rail(HI, HI + 0.3, 0.16); rail(FR, FR + 0.28, 0.24); rail(FR + 0.28, FR + 0.6, 0.42);
  for (const [a, b, z1, z2] of [[X1 + 1, X2 - 1, Z1 + 1, Z1 + 1.14], [X1 + 1, 60, Z2 - 1.14, Z2 - 1], [70, X2 - 1, Z2 - 1.14, Z2 - 1]]) { trim(a, b, FY, FY + 0.45, z1 - (z1 > -120 ? 0.1 : 0), z2 + (z1 < -120 ? 0.1 : 0)); trim(a, b, LO - 0.24, LO, z1, z2); }
  trim(X2 - 1.24, X2 - 1, FY, FY + 0.45, Z1 + 1, Z2 - 1); trim(X2 - 1.14, X2 - 1, LO - 0.24, LO, Z1 + 1, Z2 - 1);
  // piers carry the beams down the walls
  const pier = (x, z, ax) => { const w = 0.5, d = 0.38; const b = ax === 'x' ? [x - w, x + w, z - d, z + d] : [x - d, x + d, z - w, z + w]; solidBox(b[0], b[1], FY, FR, b[2], b[3], M.granite, { occlude: false }); trim(b[0] - 0.1, b[1] + 0.1, FY, FY + 0.7, b[2] - 0.1, b[3] + 0.1); trim(b[0] - 0.14, b[1] + 0.14, FR - 0.5, FR + 0.02, b[2] - 0.14, b[3] + 0.14); };
  const XS = [X1 + 8, X1 + 16, X1 + 24, X1 + 32], ZS = [Z1 + 9, Z1 + 18, Z1 + 27];
  for (const x of XS) { pier(x, Z1 + 1.3, 'x'); if (x < 59 || x > 71) pier(x, Z2 - 1.3, 'x'); }
  for (const z of ZS) pier(X2 - 1.3, z, 'z');

  // ---- ceiling: beams crossing, boards between them, and nothing where the roof came in
  const inHole = (x, z, pad = 0) => holes.some(([hx, hz, r]) => Math.hypot(x - hx, z - hz) < r + pad);
  const CY = TOP - 0.35, nx = 10, nz = 9, sx = (X2 - X1 - 2) / nx, sz = (Z2 - Z1 - 2) / nz;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const x = X1 + 1 + (i + 0.5) * sx, z = Z1 + 1 + (k + 0.5) * sz; if (!inHole(x, z, 1.1)) trim(x - sx / 2, x + sx / 2, CY, CY + 0.12, z - sz / 2, z + sz / 2, M.woodDark); }
  for (let i = 1; i < nx; i++) for (let k = 0; k < nz; k++) { const x = X1 + 1 + i * sx, z = Z1 + 1 + (k + 0.5) * sz; if (!inHole(x, z, 0.4)) trim(x - 0.13, x + 0.13, CY - 0.42, CY, z - sz / 2, z + sz / 2, M.wood); }
  for (let k = 1; k < nz; k++) for (let i = 0; i < nx; i++) { const x = X1 + 1 + (i + 0.5) * sx, z = Z1 + 1 + k * sz; if (!inHole(x, z, 0.4)) trim(x - sx / 2, x + sx / 2, CY - 0.36, CY, z - 0.11, z + 0.11, M.wood); }
}
