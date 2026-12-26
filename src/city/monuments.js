// CINZA — the fronts people come to Porto to photograph, cut stone by stone. An `Elevation`
// is a drawing of a front: u runs along it, v goes up, d comes out towards you. What is
// drawn there is merged by material and stood up at the end.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BOX = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3();
const clean = (g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

export class Elevation {
  // o: where u = v = d = 0 is; U: the way u runs, looking at the front (left to right)
  constructor(world, o, U, name = 'front') {
    this.w = world; this.name = name; const u = new THREE.Vector3(U[0], 0, U[1]).normalize(), n = new THREE.Vector3(-u.z, 0, u.x); this.base = new THREE.Matrix4().makeBasis(u, new THREE.Vector3(0, 1, 0), n).setPosition(...o); this.n = n; this.parts = new Map();
  }
  put(mat, g) { if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(clean(g).applyMatrix4(this.base)); return this; }
  // a block between two corners
  rect(mat, u0, u1, v0, v1, d0, d1) { return this.put(mat, BOX.clone().applyMatrix4(M4.compose(V.set((u0 + u1) / 2, (v0 + v1) / 2, (d0 + d1) / 2), Q.identity(), S3.set(u1 - u0, v1 - v0, d1 - d0)))); }
  // a flat outline, cut to a thickness
  cut(mat, pts, d0, d1, holes = []) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p)))); return this.put(mat, new THREE.ExtrudeGeometry(s, { depth: d1 - d0, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, d0)); }
  // something turned on a lathe: outline as [radius, height]
  turned(mat, pts, u, v, d, seg = 14) { return this.put(mat, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg).translate(u, v, d)); }
  // the ring of stones round an arch, with its keystone
  ring(mat, u, v, r0, r1, d0, d1, { key = 0, a0 = 0, a1 = Math.PI, n = 18 } = {}) {
    const o = [], i = []; for (let k = 0; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n; o.push([u + Math.cos(a) * r1, v + Math.sin(a) * r1]); i.unshift([u + Math.cos(a) * r0, v + Math.sin(a) * r0]); } this.cut(mat, [...o, ...i], d0, d1);
    if (key) this.cut(mat, [[u - key * 0.36, v + r0 - 0.08], [u + key * 0.36, v + r0 - 0.08], [u + key * 0.55, v + r1 + key * 0.45], [u - key * 0.55, v + r1 + key * 0.45]], d0, d1 + 0.09); return this;
  }
  // steps of stone, each further out than the last; dentils under the widest if asked
  cornice(mat, u0, u1, v, out = 0.6, h = 0.7, d = 0, { dentils = false, ends = true } = {}) {
    const e = ends ? 1 : 0; [[0, 0.24, 0.32], [0.24, 0.42, 0.5], [0.42, 0.78, 0.86], [0.78, 1, 1]].forEach(([a, b, k]) => this.rect(mat, u0 - out * k * e, u1 + out * k * e, v + a * h, v + b * h, d - 0.1, d + out * k));
    if (dentils) for (let u = u0 + 0.12, n = Math.floor((u1 - u0) / 0.34), s = (u1 - u0) / n, i = 0; i < n; i++, u += s) this.rect(mat, u, u + s * 0.5, v + 0.24 * h, v + 0.42 * h, d + out * 0.5, d + out * 0.74); return this;
  }
  pilaster(mat, u, v0, v1, w = 0.9, out = 0.32, d = 0, cap = true) {
    this.rect(mat, u - w * 0.62, u + w * 0.62, v0, v0 + 0.5, d - 0.05, d + out + 0.1); this.rect(mat, u - w * 0.55, u + w * 0.55, v0 + 0.5, v0 + 0.66, d - 0.05, d + out + 0.05); this.rect(mat, u - w / 2, u + w / 2, v0 + 0.66, v1 - (cap ? 0.6 : 0), d - 0.05, d + out);
    if (cap) { this.rect(mat, u - w * 0.55, u + w * 0.55, v1 - 0.72, v1 - 0.6, d - 0.05, d + out + 0.05); for (const s of [-1, 1]) this.put(mat, new THREE.CylinderGeometry(w * 0.19, w * 0.19, out + 0.14, 12).rotateX(Math.PI / 2).translate(u + s * w * 0.42, v1 - 0.34, d + (out + 0.05) / 2)); this.rect(mat, u - w * 0.42, u + w * 0.42, v1 - 0.6, v1 - 0.16, d - 0.05, d + out + 0.03); this.rect(mat, u - w * 0.66, u + w * 0.66, v1 - 0.16, v1, d - 0.05, d + out + 0.14); } return this;
  }
  column(mat, u, v0, v1, r = 0.42, d = 0) {
    const h = v1 - v0; this.rect(mat, u - r * 1.45, u + r * 1.45, v0, v0 + r * 0.6, d - r * 1.45, d + r * 1.45); this.turned(mat, [[r * 1.32, r * 0.6], [r * 1.36, r * 0.8], [r * 1.12, r], [r, r * 1.3], [r * 1.02, h * 0.35], [r * 0.86, h - r * 1.5], [r * 0.98, h - r * 1.4], [r * 0.9, h - r * 1.2], [r * 1.2, h - r * 0.6]], u, v0, d, 18); this.rect(mat, u - r * 1.35, u + r * 1.35, v1 - r * 0.6, v1, d - r * 1.35, d + r * 1.35);
    for (const s of [-1, 1]) this.put(mat, new THREE.CylinderGeometry(r * 0.4, r * 0.4, r * 2.3, 12).rotateX(Math.PI / 2).translate(u + s * r * 1.05, v1 - r * 0.85, d)); return this;
  }
  balustrade(mat, u0, u1, v, d = 0, h = 1.05) {
    const n = Math.max(1, Math.round((u1 - u0) / 2.6)); this.rect(mat, u0, u1, v, v + 0.16, d - 0.17, d + 0.17); this.rect(mat, u0 - 0.04, u1 + 0.04, v + h - 0.17, v + h, d - 0.2, d + 0.2);
    for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; this.rect(mat, u - 0.2, u + 0.2, v, v + h + 0.06, d - 0.2, d + 0.2); if (i < n) { const w = (u1 - u0) / n - 0.4, k = Math.round(w / 0.3); for (let j = 0; j < k; j++) this.turned(mat, [[0.05, 0], [0.095, 0.18], [0.1, 0.27], [0.045, 0.5], [0.06, 0.68]], u + 0.2 + (w * (j + 0.5)) / k, v + 0.16, d, 7); } } return this;
  }
  urn(mat, u, v, d, k = 1) { return this.turned(mat, [[0.26, 0], [0.26, 0.12], [0.1, 0.2], [0.12, 0.34], [0.33, 0.62], [0.36, 0.86], [0.2, 1.0], [0.26, 1.06], [0.12, 1.2], [0.05, 1.42], [0, 1.44]].map(([r, h]) => [r * k, h * k]), u, v, d, 12); }
  // a window with a round head, dressed and glazed; the wall behind it is left alone
  window(u, v, w, h, { arch = true, trim = this.w.mats.dressed, d = 0, glass = this.w.mats.glassDark, bars = this.w.mats.woodDark, sill = true, key = 0.42, frame = 0.3, cols = 3, hood = null } = {}) {
    const r = w / 2, s = arch ? v + h - r : v + h, top = (x) => (arch ? s + Math.sqrt(Math.max(0, r * r - x * x)) : s);
    if (arch) { const p = [[u - r, v], [u + r, v]]; for (let k = 0; k <= 14; k++) { const a = (Math.PI * k) / 14; p.push([u + Math.cos(a) * r, s + Math.sin(a) * r]); } this.cut(glass, p, d + 0.02, d + 0.05); this.ring(trim, u, s, r, r + frame, d - 0.05, d + 0.2, { key }); this.ring(trim, u, s, r + frame - 0.06, r + frame + 0.08, d - 0.05, d + 0.27); }
    else { this.rect(glass, u - r, u + r, v, s, d + 0.02, d + 0.05); this.rect(trim, u - r - frame, u + r + frame, s, s + frame, d - 0.05, d + 0.2); if (key) this.cut(trim, [[u - key * 0.36, s], [u + key * 0.36, s], [u + key * 0.5, s + frame + 0.16], [u - key * 0.5, s + frame + 0.16]], d, d + 0.3); }
    for (const e of [-1, 1]) this.rect(trim, e < 0 ? u - r - frame : u + r, e < 0 ? u - r : u + r + frame, v, s, d - 0.05, d + 0.2); if (sill) { this.rect(trim, u - r - frame - 0.12, u + r + frame + 0.12, v - 0.24, v, d - 0.05, d + 0.38); for (const e of [-1, 1]) this.rect(trim, u + e * (r + frame * 0.5) - 0.12, u + e * (r + frame * 0.5) + 0.12, v - 0.56, v - 0.24, d - 0.05, d + 0.24); }
    if (cols) for (let i = 0; i <= cols; i++) { const x = -r + (w * i) / cols; this.rect(bars, u + x - 0.045, u + x + 0.045, v, top(Math.min(r - 0.02, Math.max(-r + 0.02, x))), d + 0.04, d + 0.1); } if (cols) for (let y = v + 0.05; y < v + h - 0.3; y += Math.max(0.8, h / 5)) { const q = y > s ? Math.sqrt(Math.max(0, r * r - (y - s) ** 2)) : r; this.rect(bars, u - q, u + q, y - 0.04, y + 0.04, d + 0.04, d + 0.095); }
    if (hood) { const y = v + h + frame + 0.3, a = r + frame + 0.35; this.rect(trim, u - a, u + a, y, y + 0.22, d - 0.05, d + 0.5); if (hood === 'peak') this.cut(trim, [[u - a, y + 0.22], [u + a, y + 0.22], [u, y + 0.22 + a * 0.42]], d - 0.05, d + 0.42); else { const p = [[u - a, y + 0.22], [u + a, y + 0.22]]; for (let k = 1; k < 10; k++) { const t = 1 - k / 5; p.push([u + a * t, y + 0.22 + a * 0.4 * (1 - t * t)]); } this.cut(trim, p, d - 0.05, d + 0.42); } } return this;
  }
  // a roof that leans in on every side and stops at a flat top
  mansard(mat, u0, u1, d0, d1, v, h, lean = 1.1) {
    const a = [[u0, v, d1], [u1, v, d1], [u1, v, d0], [u0, v, d0]], b = [[u0 + lean, v + h, d1 - lean], [u1 - lean, v + h, d1 - lean], [u1 - lean, v + h, d0 + lean], [u0 + lean, v + h, d0 + lean]], P = [], quad = (p, q, r, s) => P.push(...p, ...q, ...r, ...p, ...r, ...s); for (let i = 0; i < 4; i++) quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]); quad(b[0], b[1], b[2], b[3]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.computeVertexNormals(); return this.put(mat, g);
  }
  dome(mat, u, v, d, r, h, seg = 20, lantern = true) { const p = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); p.push([Math.cos(a) * r, Math.sin(a) * h]); } this.turned(mat, p, u, v, d, seg); if (lantern) { this.turned(this.w.mats.dressed, [[r * 0.24, 0], [r * 0.24, r * 0.5], [r * 0.34, r * 0.56], [r * 0.1, r * 0.95], [r * 0.12, r * 1.05], [0, r * 1.25]], u, v + h - 0.06, d, 10); } return this; }
  raise() { for (const [mat, l] of this.parts) { const o = new THREE.Mesh(mergeGeometries(l), mat); o.name = this.name; o.castShadow = mat !== this.w.mats.glassDark; o.receiveShadow = true; this.w.scene.add(o); } this.parts.clear(); }
  // a painted or carved panel lying on the front
  panel(tex, u, v, w, h, d, o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, transparent: !!o.clear, alphaTest: o.clear ? 0.35 : 0, ...o.mat })); m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.base, new THREE.Matrix4().makeTranslation(u, v, d))); m.receiveShadow = true; this.w.scene.add(m); return m; }
}

const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// a face that stopped: the hands say when
export const dial = (hour, min) => paint(512, 512, (x) => {
  x.translate(256, 256); x.fillStyle = '#d9d2bd'; x.beginPath(); x.arc(0, 0, 256, 0, 7); x.fill(); const g = x.createRadialGradient(-60, -70, 30, 0, 0, 256); g.addColorStop(0, 'rgba(255,250,235,0.5)'); g.addColorStop(1, 'rgba(70,52,30,0.42)'); x.fillStyle = g; x.fill();
  x.strokeStyle = '#1b1916'; x.lineWidth = 7; for (const r of [246, 196]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.fillStyle = '#1b1916'; x.font = 'bold 50px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => { x.save(); x.rotate((i * Math.PI) / 6); x.fillText(s, 0, -160); x.restore(); });
  for (let i = 0; i < 60; i++) { x.save(); x.rotate((i * Math.PI) / 30); x.fillRect(-2, -240, i % 5 ? 3 : 8, 36); x.restore(); } const hand = (a, l, w) => { x.save(); x.rotate(a); x.beginPath(); x.moveTo(-w, 34); x.lineTo(w, 34); x.lineTo(w * 0.55, -l * 0.8); x.lineTo(0, -l); x.lineTo(-w * 0.55, -l * 0.8); x.closePath(); x.fill(); x.restore(); }; hand(((hour % 12) + min / 60) * (Math.PI / 6), 120, 12); hand((min * Math.PI) / 30, 190, 8); x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill();
  x.globalAlpha = 0.35; x.fillStyle = '#5a3a1e'; for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 90 + ((i * 53) % 140); x.fillRect(Math.cos(a) * r, Math.sin(a) * r, 3 + (i % 3) * 2, 20 + ((i * 31) % 70)); }
});
// letters let into stone, or painted on a wall
export const carved = (text, { w = 1024, h = 128, ink = '#2a251e', spacing = 14, font = 'Georgia, serif', weight = 'bold', gold = false } = {}) => paint(w, h, (x) => { x.font = `${weight} ${Math.round(h * 0.72)}px ${font}`; x.letterSpacing = spacing + 'px'; x.textAlign = 'center'; x.textBaseline = 'middle'; const k = Math.min(1, (w * 0.95) / x.measureText(text).width); x.translate(w / 2 + spacing / 2, h / 2); x.scale(k, 1); if (gold) { x.fillStyle = 'rgba(20,14,6,0.7)'; x.fillText(text, 3, 4); } x.fillStyle = ink; x.fillText(text, 0, 0); });

// ------------------------------------------------------------------ São Bento
// José Marques da Silva's front of 1916: two pavilions under slate, three great arches, and
// the clock that stopped with everything else.
export function saoBento(world, { X, Z1, Z2, FY, door }) {
  const M = world.mats, L = Z2 - Z1, E = new Elevation(world, [X, FY, Z1], [0, 1], 'São Bento'), mid = -130 - Z1, W = 11.8, G = M.dressed, A = M.ashlar;
  for (const [a, b] of [[0, W], [L - W, L]]) {
    const c = (a + b) / 2, out = 1.0;
    // the pavilion comes forward of the rest; its lower storey is rough, its upper one smooth
    for (const [p, q] of [[a - 0.6, c - 2.75], [c + 2.75, b + 0.6]]) { E.rect(M.rustic, p, q, -0.6, 5.6, -0.4, out); E.rect(A, p, q, 5.6, 13, -0.4, out); } E.rect(M.rustic, c - 2.75, c + 2.75, -0.6, 3.2, -0.4, out - 0.06); E.rect(A, c - 2.75, c + 2.75, 11.5, 13, -0.4, out);
    { const p = [[c - 2.75, 8.6], [c - 2.75, 11.55], [c + 2.75, 11.55], [c + 2.75, 8.6]]; for (let k = 0; k <= 16; k++) { const t = (Math.PI * k) / 16; p.push([c + Math.cos(t) * 2.7, 8.6 + Math.sin(t) * 2.7]); } E.cut(A, p, 0, out); }
    E.ring(G, c, 8.6, 2.7, 3.12, 0, out + 0.16, { key: 0.8 }); E.ring(G, c, 8.6, 3.05, 3.22, 0, out + 0.26); for (const s of [-1, 1]) { E.rect(G, c + s * 2.93 - 0.24, c + s * 2.93 + 0.24, 3.4, 8.6, 0, out + 0.16); E.rect(G, c + s * 2.93 - 0.32, c + s * 2.93 + 0.32, 8.36, 8.66, 0, out + 0.3); }
    E.rect(G, c - 3.5, c + 3.5, 3.1, 3.42, 0, out + 0.45); E.balustrade(G, c - 2.6, c + 2.6, 3.42, out + 0.2, 0.95);
    for (const u of [a + 0.35, a + 1.75, b - 1.75, b - 0.35]) E.pilaster(G, u, 5.7, 12.4, 0.82, 0.34, out); E.rect(G, a - 0.7, b + 0.7, 5.35, 5.72, 0, out + 0.3);
    for (const u of [a + 1.05, b - 1.05]) { E.window(u, 6.6, 0.6, 2.6, { d: out, arch: false, frame: 0.16, cols: 1, key: 0.3 }); E.ring(G, u, 10.6, 0.3, 0.52, out - 0.05, out + 0.16, { a1: Math.PI * 2 }); E.cut(M.glassDark, Array.from({ length: 14 }, (_, i) => [u + Math.cos(i * 0.449) * 0.31, 10.6 + Math.sin(i * 0.449) * 0.31]), out, out + 0.03); }
    E.cornice(G, a - 0.6, b + 0.6, 12.4, 0.85, 1.0, out, { dentils: true });
    // slate over it, a round-headed dormer, iron along the crest
    E.mansard(M.slate, a - 0.2, b + 0.2, -9, out + 0.1, 13.4, 5.0, 1.7); E.rect(M.iron, a + 1.5, b - 1.5, 18.4, 18.5, -7.3, out - 1.6); for (let u = a + 1.6; u < b - 1.5; u += 0.5) { E.rect(M.iron, u - 0.02, u + 0.02, 18.5, 19.1, out - 1.7, out - 1.66); E.put(M.iron, new THREE.OctahedronGeometry(0.07).translate(u, 19.15, out - 1.68)); } E.rect(M.iron, a + 1.6, b - 1.5, 18.72, 18.76, out - 1.7, out - 1.66);
    E.rect(G, c - 1.35, c + 1.35, 13.4, 15.2, out - 2.2, out - 0.1); E.window(c, 13.9, 1.3, 2.0, { d: out - 0.1, cols: 2, sill: true, key: 0.4 }); { const p = [[c - 1.7, 16.0], [c + 1.7, 16.0]]; for (let k = 1; k < 12; k++) { const t = 1 - k / 6; p.push([c + 1.7 * t, 16.0 + 1.1 * (1 - t * t)]); } E.rect(G, c - 1.35, c + 1.35, 15.2, 16.02, out - 2.2, out - 0.12); E.cut(G, p, out - 2.2, out + 0.12); }
    for (const u of [a + 0.4, b - 0.4]) E.urn(G, u, 13.4, out + 0.15, 1.15);
  }
  // ---- the middle: three doors, three tall lights over them, and a row of stone over all
  const a = W + 0.6, b = L - W - 0.6, D = 0.35;
  E.rect(M.rustic, a - 0.1, door[0], -0.6, 5.2, -0.2, D); E.rect(M.rustic, door[1], b + 0.1, -0.6, 5.2, -0.2, D); E.rect(A, a - 0.1, b + 0.1, 5.2, 12.4, -0.2, D);
  for (const u of [door[0] + 2.62, door[1] - 2.62]) { E.column(G, u, 0, 4.4, 0.3, -0.45); world.physics.addCylinder(X + 0.45, Z1 + u, 0.34, FY, FY + 5); } E.rect(G, door[0] - 0.2, door[1] + 0.2, 4.4, 5.2, -1.05, D + 0.2); for (const u of [door[0], door[1]]) E.rect(G, u - 0.22, u + 0.22, 0, 4.4, -1.02, D + 0.14);
  E.rect(G, a, b, 5.35, 5.72, 0, D + 0.3); for (const k of [-1, 0, 1]) E.window(mid + k * 3.3, 6.55, 1.9, 4.6, { d: D, cols: 2, frame: 0.28, key: 0.46 }); for (const k of [-1.5, -0.5, 0.5, 1.5]) E.pilaster(G, mid + k * 3.3, 5.72, 11.6, 0.62, 0.26, D);
  E.cornice(G, a, b, 11.6, 0.6, 0.9, D, { dentils: true, ends: false }); E.balustrade(G, a, mid - 3.2, 12.5, D + 0.1); E.balustrade(G, mid + 3.2, b, 12.5, D + 0.1);
  // the clock, held up by two scrolls under a broken arch
  E.rect(A, mid - 2.7, mid + 2.7, 12.4, 17.2, -1.2, D); E.ring(G, mid, 14.9, 1.42, 1.86, 0, D + 0.32, { a1: Math.PI * 2, n: 36 }); E.panel(dial(8, 17), mid, 14.9, 2.86, 2.86, D + 0.06, { clear: true }); for (const s of [-1, 1]) { E.pilaster(G, mid + s * 2.35, 12.5, 16.9, 0.6, 0.24, D); E.put(G, new THREE.TorusGeometry(0.62, 0.24, 8, 18, Math.PI * 1.5).rotateZ(s > 0 ? -0.8 : 2.4).translate(mid + s * 3.25, 13.35, D * 0.4)); E.urn(G, mid + s * 2.35, 17.55, D * 0.3, 1.0); }
  E.cornice(G, mid - 2.7, mid + 2.7, 16.9, 0.5, 0.66, D); { const p = [[mid - 2.9, 17.55], [mid + 2.9, 17.55]]; for (let k = 1; k < 14; k++) { const t = 1 - k / 7; p.push([mid + 2.9 * t, 17.55 + 1.25 * (1 - t * t)]); } E.cut(G, p, -0.9, D + 0.3); } E.turned(G, [[0.3, 0], [0.42, 0.3], [0.16, 0.7], [0.34, 1.1], [0.05, 1.9], [0, 2]], mid, 18.75, -0.2, 12);
  E.panel(carved('S. BENTO', { ink: '#c9a24a', gold: true, spacing: 26 }), mid, 4.8, 5.4, 0.62, D + 0.215, { clear: true, mat: { roughness: 0.45, metalness: 0.4 } }); for (const [u, s] of [[W / 2, 'MINHO'], [L - W / 2, 'DOURO']]) E.panel(carved(s, { ink: '#3a3328', w: 512, h: 96, spacing: 20 }), u, 12.08, 3.0, 0.5, 1.012, { clear: true });
  E.raise();
}

// ------------------------------------------------------------------ the four faces of a tower
function around(world, cx, y, cz, w, draw, name) { for (const [ux, uz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const nx = -uz, nz = ux, E = new Elevation(world, [cx - (ux * w) / 2 + (nx * w) / 2, y, cz - (uz * w) / 2 + (nz * w) / 2], [ux, uz], name); draw(E, ux === 0 && uz === 1); E.raise(); } }

// ------------------------------------------------------------------ Sé
// Eight hundred years of building: a Romanesque fortress with a baroque door let into it.
export function se(world, { WF, Y, zs, zn }) {
  const M = world.mats, R = M.romanesque, G = M.dressed, T = 9.5;
  for (const cz of [zn, zs]) {
    around(world, 85.5, Y, cz, T, (E, front) => {
      const c = T / 2; for (const u of [0.55, T - 0.55]) { E.rect(R, u - 0.85, u + 0.85, -0.5, 13.6, -0.2, 0.95); E.cut(R, [[u - 0.85, 13.6], [u + 0.85, 13.6], [u + 0.7, 14.5], [u - 0.7, 14.5]], 0, 0.8); E.rect(R, u - 0.7, u + 0.7, 13.6, 22, -0.2, 0.55); }
      // long and short stones up the corners of the buttresses, a row of little arches under each string course
      for (const u of [0.55, T - 0.55]) for (let k = 0; k < 14; k++) for (const e of [-1, 1]) { const w = (k + (e > 0 ? 1 : 0)) % 2 ? 0.62 : 0.36, v = 0.92 + k * 0.905; E.rect(G, e < 0 ? u - 0.87 : u + 0.87 - w, e < 0 ? u - 0.87 + w : u + 0.87, v, v + 0.88, 0.7, 0.972); }
      for (const [v, a, b] of [[8.95, 1.5, T - 1.5], [18.75, 1.35, T - 1.35]]) { const n = 9, w = (b - a) / n; for (let k = 0; k < n; k++) E.ring(G, a + w * (k + 0.5), v, w * 0.3, w * 0.5, 0, 0.2, { n: 8 }); for (let k = 0; k <= n; k++) E.cut(G, [[a + w * k - 0.11, v], [a + w * k + 0.11, v], [a + w * k + 0.06, v - 0.3], [a + w * k - 0.06, v - 0.3]], 0, 0.2); E.rect(G, a - 0.1, b + 0.1, v + w * 0.46, v + 0.68, 0, 0.21); }
      for (const [u, v] of [[2.2, 3.1], [T - 2.3, 3.2], [2.3, 7.7], [T - 2.2, 7.6], [2.25, 16.9], [T - 2.25, 17.0], [c - 1.9, 11.2], [c + 1.95, 11.3]]) E.rect(M.dark, u - 0.07, u + 0.07, v - 0.07, v + 0.07, 0, 0.012);      // where the scaffold poles went in
      E.rect(G, 0, T, -0.5, 0.9, -0.1, 0.3); for (const v of [9.6, 19.4]) { E.rect(G, -0.1, T + 0.1, v, v + 0.22, 0, 0.34); E.rect(G, -0.1, T + 0.1, v + 0.22, v + 0.42, 0, 0.2); }
      if (front) E.window(c, 4.6, 0.62, 2.7, { frame: 0.34, cols: 1, key: 0, trim: R }); E.window(c, 12.2, 1.5, 3.9, { frame: 0.42, cols: 2, trim: G, key: 0.4 }); E.ring(R, c, 12.2 + 3.15, 1.2, 1.55, 0, 0.32);
      for (const u of [c - 1.62, c + 1.62]) { E.window(u, 21.6, 1.7, 5.4, { frame: 0.36, cols: 0, glass: M.dark, trim: G, key: 0.4 }); if (front) E.turned(M.copper, [[0.62, 0], [0.56, 0.1], [0.42, 0.5], [0.36, 0.9], [0.18, 1.08], [0, 1.1]], u, 24.3, 0.16, 12); }
      E.pilaster(G, c, 21.2, 28.6, 0.5, 0.26, 0); for (const u of [0.5, T - 0.5]) E.pilaster(G, u, 19.9, 28.6, 0.8, 0.3, 0); E.cornice(G, 0, T, 28.5, 0.8, 1.1, 0, { dentils: true }); E.balustrade(G, 0.3, T - 0.3, 29.6, 0.3, 1.15);
      E.turned(G, [[0.42, 0], [0.42, 0.5], [0.2, 0.7], [0.36, 1.1], [0.1, 2.3], [0.16, 2.45], [0, 2.8]], 0.1, 30.8, 0.2, 10);
    }, 'Sé');
    const D = new Elevation(world, [85.5, Y, cz], [0, 1], 'Sé cupola'); D.turned(G, [[3.3, 0], [3.3, 1.5], [3.55, 1.6], [3.55, 1.9], [3.2, 2.0]], 0, 29.6, 0, 16); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + Math.PI / 8; D.put(G, new THREE.BoxGeometry(0.42, 1.6, 0.42).rotateY(-a).translate(Math.cos(a) * 3.3, 30.4, Math.sin(a) * 3.3)); } D.dome(R, 0, 31.5, 0, 3.15, 3.5, 18); D.rect(M.iron, -0.04, 0.04, 38.6, 40.2, -0.04, 0.04); D.rect(M.iron, -0.4, 0.4, 39.4, 39.48, -0.04, 0.04); D.raise();
  }
  // ---- between them: one great arch, the rose under it, the door under that
  const z0 = zn + T / 2, L = zs - zn - T, E = new Elevation(world, [WF, Y, z0], [0, 1], 'Sé'), c = L / 2, big = L / 2 - 1.15, spring = 12.4; E.rect(G, 0, L, -0.4, 0.8, -0.1, 0.2);
  { const p = [[0, spring], [0, 19.6], [L, 19.6], [L, spring]]; for (let k = 0; k <= 24; k++) { const a = (Math.PI * k) / 24; p.push([c + Math.cos(a) * big, spring + Math.sin(a) * big]); } E.cut(R, p, 0, 1.15); } for (const [a, b] of [[0, c - big], [c + big, L]]) { E.rect(R, a, b, 0, spring, 0, 1.15); E.rect(G, a, b + 0.1, spring - 0.3, spring, 0, 1.32); }
  E.ring(G, c, spring, big - 0.02, big + 0.42, 0.9, 1.3, { key: 0.9, n: 30 }); E.ring(R, c, spring, big - 0.5, big, 0.3, 0.8, { n: 30 }); E.rect(G, 0, L, 19.3, 19.62, 0, 1.4); for (let u = 0.5; u < L - 0.4; u += 1.5) { E.rect(R, u, u + 0.95, 19.6, 21.0, 0.35, 1.1); E.cut(G, [[u - 0.05, 21.0], [u + 1.0, 21.0], [u + 0.475, 21.45]], 0.3, 1.15); }
  // the rose: a wheel of twelve small columns and twelve round lights
  { const v = 12.7, r = 2.75, disc = (a, q) => Array.from({ length: 32 }, (_, i) => [c + Math.cos((i / 32) * 6.2832) * q + a[0], v + Math.sin((i / 32) * 6.2832) * q + a[1]]); E.cut(M.glassDark, disc([0, 0], r), 0.02, 0.06); for (const [a, b, d] of [[r, r + 0.26, 0.42], [r + 0.26, r + 0.5, 0.3], [r + 0.5, r + 0.66, 0.46], [r - 0.18, r, 0.24]]) E.ring(G, c, v, a, b, 0, d, { a1: Math.PI * 2, n: 40 });
    E.ring(G, c, v, 0.34, 0.62, 0, 0.3, { a1: Math.PI * 2, n: 20 }); for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6, x = Math.cos(a), y = Math.sin(a), g = new THREE.CylinderGeometry(0.07, 0.085, 1.25, 8).rotateZ(a - Math.PI / 2).translate(c + x * 1.22, v + y * 1.22, 0.14); E.put(G, g); const b = a + Math.PI / 12; E.ring(G, c + Math.cos(b) * 2.16, v + Math.sin(b) * 2.16, 0.3, 0.46, 0.02, 0.22, { a1: Math.PI * 2, n: 14 }); } }
  // the great arch stands on slender shafts, one order inside the other
  for (const e of [-1, 1]) for (const [k, d] of [[0.16, 0.62], [0.62, 0.3]]) { const u = c + e * (big - k); E.turned(G, [[0.24, 0], [0.24, 0.16], [0.17, 0.26], [0.15, 0.34], [0.145, 11.0], [0.18, 11.05], [0.16, 11.12], [0.28, 11.45], [0.3, 11.62], [0, 11.62]], u, 0.78, d, 14); }
  for (const [k, d] of [[0.16, 0.62], [0.62, 0.3]]) E.put(G, new THREE.TorusGeometry(big - k, 0.15, 8, 44, Math.PI).translate(c, spring, d));
  for (let k = 1; k < 30; k++) { const a = (k * Math.PI) / 30; E.put(G, new THREE.SphereGeometry(0.13, 8, 6).translate(c + Math.cos(a) * (big + 0.2), spring + Math.sin(a) * (big + 0.2), 1.3)); }      // ball-flowers along its edge
  // the door of 1722: columns two and two on carved plinths, a broken arch, Our Lady between its halves
  for (const s of [-1, 1]) {
    const m = c + s * 2.85, a = m - 1.05, b = m + 1.05; world.solid(WF - 1.4, WF, Y, Y + 6.5, z0 + a - 0.1, z0 + b + 0.1);
    E.rect(G, a - 0.1, b + 0.1, 0, 0.72, -0.05, 1.36); E.rect(G, a, b, 0.72, 1.72, -0.05, 1.22); E.rect(G, a - 0.1, b + 0.1, 1.72, 1.92, -0.05, 1.38);
    for (const u of [m - 0.5, m + 0.5]) { E.rect(G, u - 0.36, u + 0.36, 0.84, 0.9, 1.2, 1.27); E.rect(G, u - 0.36, u + 0.36, 1.54, 1.6, 1.2, 1.27); for (const e of [-1, 1]) E.rect(G, u + e * 0.33 - 0.03, u + e * 0.33 + 0.03, 0.84, 1.6, 1.2, 1.27); E.put(G, new THREE.SphereGeometry(0.16, 10, 8).scale(1, 1.3, 0.5).translate(u, 1.22, 1.22));
      E.column(G, u, 1.92, 6.1, 0.27, 0.78); E.turned(G, [[0.27, 0], [0.33, 0.05], [0.33, 0.13], [0.27, 0.18]], u, 3.36, 0.78, 16);
      for (let k = 0; k < 10; k++) { const t = (k * Math.PI) / 5; E.put(G, new THREE.CylinderGeometry(0.03, 0.03, 0.98, 5).translate(u + Math.cos(t) * 0.275, 2.86, 0.78 + Math.sin(t) * 0.275)); } }
    E.rect(G, a, b, 6.1, 6.42, -0.05, 1.12); E.rect(G, a + 0.04, b - 0.04, 6.42, 6.86, -0.05, 1.06); for (let k = 0; k < 5; k++) E.rect(G, a + 0.16 + k * 0.4, a + 0.34 + k * 0.4, 6.46, 6.84, 1.0, 1.13); E.cornice(G, a, b, 6.86, 0.36, 0.5, 1.06, { dentils: true });
    // half of a curved pediment, rolled up where it breaks
    const A0 = 0.73, A1 = 1.235, V0 = 3.72; for (const [r0, r1, d] of [[5.02, 5.2, 1.1], [5.2, 5.46, 1.36], [5.46, 5.56, 1.5]]) E.ring(G, c, V0, r0, r1, -0.05, d, s > 0 ? { a0: A0, a1: A1, n: 10 } : { a0: Math.PI - A1, a1: Math.PI - A0, n: 10 });
    { const x = c + s * Math.cos(A1) * 5.28, y = V0 + Math.sin(A1) * 5.28 - 0.1; for (const [q, d] of [[0.4, 1.36], [0.27, 1.46], [0.12, 1.56]]) E.put(G, new THREE.CylinderGeometry(q, q, d, 18).rotateX(Math.PI / 2).translate(x, y, d / 2)); }
    E.pilaster(G, c + s * 4.55, 0, 7.3, 0.72, 0.42, 0); E.urn(G, c + s * 4.55, 7.3, 0.3, 1.0);
    E.rect(G, s < 0 ? c - 1.66 : c + 1.46, s < 0 ? c - 1.46 : c + 1.66, 0.6, 5.0, -0.05, 0.36); E.rect(G, s < 0 ? c - 1.88 : c + 1.66, s < 0 ? c - 1.66 : c + 1.88, 0.6, 5.0, -0.05, 0.54);
  }
  E.rect(G, c - 1.9, c + 1.9, 5.0, 6.9, -0.05, 0.62); E.ring(G, c, 5.0, 1.45, 1.85, 0, 0.75, { key: 0.5 }); E.cornice(G, c - 1.85, c + 1.85, 6.8, 0.22, 0.36, 0.6, { ends: false });
  E.put(G, new THREE.SphereGeometry(0.42, 16, 12).scale(1, 1.25, 0.4).translate(c, 6.1, 0.82)); E.put(G, new THREE.TorusGeometry(0.5, 0.09, 8, 24).scale(1, 1.22, 1).translate(c, 6.1, 0.8)); for (const s of [-1, 1]) for (const [x, y, q] of [[0.72, 0.42, 0.2], [0.8, -0.3, 0.24], [1.2, 0.05, 0.16]]) E.put(G, new THREE.TorusGeometry(q, 0.06, 6, 14, 4.6).rotateZ(s > 0 ? 0.6 : 2.2).translate(c + s * x, 6.1 + y, 0.68));
  // the niche, and who stands in it
  E.rect(G, c - 1.12, c + 1.12, 7.1, 8.86, -0.05, 0.3); E.cut(M.dark, [[c - 0.56, 7.2], [c + 0.56, 7.2], ...Array.from({ length: 11 }, (_, i) => [c + Math.cos((i * Math.PI) / 10) * 0.56, 8.22 + Math.sin((i * Math.PI) / 10) * 0.56])], 0.31, 0.32); E.ring(G, c, 8.22, 0.56, 0.8, 0, 0.56); for (const s of [-1, 1]) { E.rect(G, c + s * 0.68 - 0.12, c + s * 0.68 + 0.12, 7.1, 8.22, 0, 0.56); E.rect(G, c + s * 0.98 - 0.12, c + s * 0.98 + 0.12, 7.1, 8.7, 0, 0.44); }
  E.rect(G, c - 0.62, c + 0.62, 7.02, 7.22, 0, 1.0); E.cut(G, [[c - 0.42, 7.02], [c + 0.42, 7.02], [c + 0.16, 6.62], [c - 0.16, 6.62]], 0.5, 0.92); E.cornice(G, c - 1.0, c + 1.0, 8.8, 0.2, 0.26, 0.36); E.cut(G, [[c - 1.16, 9.06], [c + 1.16, 9.06], [c, 9.5]], 0, 0.5);
  E.turned(G, [[0.29, 0], [0.3, 0.06], [0.25, 0.4], [0.2, 0.72], [0.215, 0.86], [0.15, 0.98], [0.06, 1.02], [0.06, 1.06]], c, 7.22, 0.62, 12); E.put(G, new THREE.SphereGeometry(0.105, 12, 10).scale(0.9, 1.15, 1).translate(c, 8.38, 0.63)); E.turned(G, [[0.08, 0], [0.12, 0.1], [0.05, 0.12], [0, 0.18]], c, 8.47, 0.62, 8); for (const s of [-1, 1]) E.put(G, new THREE.CylinderGeometry(0.055, 0.075, 0.42, 8).rotateZ(s * 0.95).rotateY(s * -0.6).translate(c + s * 0.1, 7.98, 0.8));
  E.raise();
  // ---- the long sides: buttresses between narrow lights, and the battlements
  for (const [z, U, x0] of [[-77, [-1, 0], 114], [-43, [1, 0], 90.6]]) { const F = new Elevation(world, [x0, Y, z], U, 'Sé nave'), N = 23; for (let i = 0; i <= 4; i++) { const u = 0.8 + (i * (N - 1.6)) / 4; F.rect(R, u - 0.65, u + 0.65, -0.5, 13, -0.1, 1.2); F.cut(R, [[u - 0.65, 13], [u + 0.65, 13], [u + 0.5, 14.6], [u - 0.5, 14.6]], 0, 0.9); if (i < 4) F.window(u + (N - 1.6) / 8, 7.4, 1.0, 4.6, { frame: 0.4, cols: 2, trim: G, key: 0 }); } F.rect(G, 0, N, 16.8, 17.1, 0, 0.35); F.rect(G, 0, N, -0.5, 0.8, 0, 0.25); F.raise(); }
}

// the pillory in front of it: a rope of stone with a crown on top
export function pillory(world, x, y, z) {
  const G = world.mats.dressed, E = new Elevation(world, [x, y, z], [0, 1], 'pelourinho'); [[1.9, 0, 0.26], [1.45, 0.26, 0.52], [1.02, 0.52, 0.78]].forEach(([r, a, b]) => E.turned(G, [[0, b], [r, b], [r, a], [0, a]].reverse(), 0, 0, 0, 8)); const g = new THREE.CylinderGeometry(0.25, 0.32, 4.6, 40, 60), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const h = P.getY(i), a = Math.atan2(P.getZ(i), P.getX(i)), r = Math.hypot(P.getX(i), P.getZ(i)); if (r < 0.01) continue; const k = r * (1 + 0.2 * Math.cos(3 * a + h * 5.2)); P.setX(i, Math.cos(a) * k); P.setZ(i, Math.sin(a) * k); } g.computeVertexNormals(); E.put(G, g.translate(0, 3.3, 0)); E.rect(G, -0.4, 0.4, 0.78, 1.1, -0.4, 0.4); E.turned(G, [[0.3, 0], [0.5, 0.2], [0.56, 0.4], [0.34, 0.6], [0.5, 1.0], [0.42, 1.3], [0.12, 1.7], [0.18, 1.85], [0, 2.05]], 0, 5.55, 0, 12);
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; E.put(world.mats.iron, new THREE.TorusGeometry(0.22, 0.03, 6, 12, Math.PI * 1.2).rotateY(a).translate(Math.cos(a) * 0.6, 6.0, -Math.sin(a) * 0.6)); } E.raise(); world.physics.addCylinder(x, z, 1.02, y, y + 0.5); world.physics.addCylinder(x, z, 0.4, y, y + 6);
}
