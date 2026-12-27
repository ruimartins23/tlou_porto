// CINZA — the houses of Porto.
//
// Built the way the real ones are: four to six metres wide, granite at street level, tall
// windows in cut-stone frames, iron balconies, tiled or limewashed fronts, a clay roof over
// a stone cornice. On a slope the ground floor stands on a plinth and the doors meet the
// street. Then thirty years of nobody: panes out, boards up, plaster off the wall.
import * as THREE from 'three';
import { Face } from './engine/mesher.js';
import { surface, tiled, glazing, hollow, ironwork, sheeting } from './engine/materials.js';
import { roomBehind } from './engine/interior.js';
import { facade, rng, WALLS, WOODS } from './city/front.js';


function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// Wrought iron: plain bars with a band of scrolls, one repeat every 0.6m.
const railing = () => canvas(256, 384, (x, w, h) => {
  x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
  x.lineWidth = 9;
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo((i + 0.5) * w / 5, 0); x.lineTo((i + 0.5) * w / 5, h); x.stroke(); }
  x.fillRect(0, h * 0.2, w, 11); x.fillRect(0, h * 0.46, w, 11); x.fillRect(0, h - 22, w, 22);
  x.lineWidth = 8;
  for (let i = 0; i < 2; i++) {
    const cx = (i + 0.5) * w / 2, cy = h * 0.335;
    for (const s of [-1, 1]) { x.beginPath(); for (let a = 0; a < 5.2; a += 0.15) { const r = 5 + a * 5.4; x.lineTo(cx + s * (8 + Math.cos(a) * r * 0.62), cy + Math.sin(a) * r * 0.8); } x.stroke(); }
  }
});

// Azulejo patterns, four tiles by four.
const PATTERNS = [
  ['#eef0ee', '#2c4f86', '#7d9cc4', 0], ['#e9e6d8', '#3d6b52', '#c2a24a', 1], ['#e8e4d8', '#274a7c', '#c79a3c', 2], ['#dfe6ea', '#3f6d94', '#9db9cf', 3],
].map(([bg, a, b, kind]) => () => canvas(512, 512, (x) => {
  x.fillStyle = bg; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    x.save(); x.translate(i * 128 + 64, j * 128 + 64);
    if (kind === 0) {
      x.fillStyle = a; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -10); x.bezierCurveTo(26, -34, 22, -58, 0, -62); x.bezierCurveTo(-22, -58, -26, -34, 0, -10); x.fill(); }
      x.fillStyle = b; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.arc(64, 64, 30, 0, 7); x.fill(); }
    } else if (kind === 1) {
      x.fillStyle = a; x.rotate(Math.PI / 4); x.fillRect(-34, -34, 68, 68); x.fillStyle = b; x.fillRect(-18, -18, 36, 36); x.rotate(-Math.PI / 4);
      x.strokeStyle = a; x.lineWidth = 6; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.arc(64, 64, 26, Math.PI, Math.PI * 1.5); x.stroke(); }
    } else if (kind === 2) {
      x.fillStyle = a; for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, 0); x.lineTo(12, -28); x.lineTo(0, -56); x.lineTo(-12, -28); x.fill(); }
      x.fillStyle = b; x.beginPath(); x.arc(0, 0, 12, 0, 7); x.fill();
    } else {
      x.fillStyle = a; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(-64, -64); x.lineTo(0, -64); x.lineTo(-64, 0); x.fill(); }
      x.fillStyle = b; x.beginPath(); x.arc(0, 0, 22, 0, 7); x.fill();
    }
    x.restore();
  }
}));

let M = null;
export function mats(world) {
  if (M) return M;
  const rail = ironwork(railing(), { color: 0x23272a, roughness: 0.55, metalness: 0.5 });
  M = {
    wall: surface({ scan: 'white_plaster_02', name: 'limewash', size: 2.8, mixed: true, painted: true, gain: 1.05, vary: 0.34, grime: 0.95, bump: 1.3, under: { scan: 'stone_wall_04', size: 2.7, tint: '#d8cdbd', amount: 0.34 } }),
    tiles: PATTERNS.map((p, i) => tiled({ map: p(), size: 0.62 + (i % 2) * 0.06 })),
    slabs: surface({ scan: 'medieval_blocks_03', name: 'ground floor', size: 2.9, tint: '#cfc8bb', grime: 0.7, moss: 0.3, bump: 1.1 }),
    stone: world.mats.granite, plinth: world.mats.retaining, roof: world.mats.roof, iron: world.mats.iron, planks: world.mats.wood,
    zinc: sheeting(),
    paint: surface({ scan: 'weathered_planks', name: 'joinery', size: 1.3, painted: true, gray: 1, gain: 2.1, vary: 0.2, bump: 0.7 }),
    glass: glazing(roomBehind()), dark: hollow(roomBehind()),
    rail: rail.bars, railTrace: rail.trace,
  };
  return M;
}

// The blue of a church front: a carpet of small flowers with painted medallions let into it.
export function blueTiles() {
  const S = 1024, T = S / 40, map = canvas(S, S, (x) => {
    x.fillStyle = '#cfd9e4'; x.fillRect(0, 0, S, S); const tones = ['#24457f', '#3a609c', '#6f92c0', '#a9c0da']; let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { x.save(); x.translate((i + 0.5) * T * 2, (j + 0.5) * T * 2); x.fillStyle = tones[1]; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, -T * 0.46, T * 0.24, T * 0.42, 0, 0, 7); x.fill(); } x.fillStyle = tones[0]; x.beginPath(); x.arc(0, 0, T * 0.15, 0, 7); x.fill(); x.strokeStyle = tones[2]; x.lineWidth = 3; x.beginPath(); x.moveTo(-T, 0); x.quadraticCurveTo(0, 0, 0, -T); x.moveTo(T, 0); x.quadraticCurveTo(0, 0, 0, T); x.stroke(); x.restore(); }
    for (const [cx, cy] of [[S / 4, S / 4], [S * 0.75, S * 0.75]]) {
      const oval = (a, b, c) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, a, b, 0, 0, 7); x.fill(); }; for (let k = 0; k < 18; k++) { const a = k * 0.349; x.fillStyle = tones[k % 2]; x.beginPath(); x.ellipse(cx + Math.cos(a) * 158, cy + Math.sin(a) * 198, 30, 18, a, 0, 7); x.fill(); } oval(156, 196, tones[0]); oval(144, 184, '#eef0ee'); x.save(); x.beginPath(); x.ellipse(cx, cy, 142, 182, 0, 0, 7); x.clip(); const g = x.createLinearGradient(0, cy - 180, 0, cy + 180); g.addColorStop(0, tones[3]); g.addColorStop(0.55, '#eef1f1'); g.addColorStop(1, tones[2]); x.fillStyle = g; x.fillRect(cx - 160, cy - 200, 320, 400);
      for (let k = 0; k < 5; k++) { x.fillStyle = tones[3 - (k >> 1)]; x.beginPath(); x.moveTo(cx - 160, cy + 200); for (let u = -160; u <= 160; u += 8) x.lineTo(cx + u, cy + 52 + k * 26 + Math.sin(u * 0.03 + k * 2) * 14); x.lineTo(cx + 160, cy + 200); x.fill(); }
      // a figure in a long robe with a staff, and light round the head
      x.strokeStyle = tones[2]; x.lineWidth = 3; for (let k = 0; k < 24; k++) { const a = k * 0.2618; x.beginPath(); x.moveTo(cx + Math.cos(a) * 40, cy - 88 + Math.sin(a) * 40); x.lineTo(cx + Math.cos(a) * (58 + (k % 2) * 14), cy - 88 + Math.sin(a) * (58 + (k % 2) * 14)); x.stroke(); }
      x.fillStyle = tones[1]; x.beginPath(); x.moveTo(cx - 20, cy - 62); x.quadraticCurveTo(cx - 62, cy + 20, cx - 58, cy + 118); x.lineTo(cx + 56, cy + 118); x.quadraticCurveTo(cx + 58, cy + 10, cx + 20, cy - 62); x.fill(); x.strokeStyle = tones[0]; x.lineWidth = 5; for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(cx + k * 6, cy - 50); x.quadraticCurveTo(cx + k * 13 + (r() - 0.5) * 16, cy + 30, cx + k * 16, cy + 116); x.stroke(); } x.fillStyle = '#e4e9ec'; x.beginPath(); x.ellipse(cx, cy - 86, 17, 22, 0, 0, 7); x.fill(); x.strokeStyle = tones[0]; x.lineWidth = 4; x.stroke(); x.lineWidth = 7; x.beginPath(); x.moveTo(cx + 66, cy - 110); x.lineTo(cx + 56, cy + 118); x.stroke(); x.restore();
    }
    x.strokeStyle = 'rgba(70,78,92,0.42)'; x.lineWidth = 1.3; for (let k = 0; k <= 40; k++) { x.beginPath(); x.moveTo(k * T, 0); x.lineTo(k * T, S); x.moveTo(0, k * T); x.lineTo(S, k * T); x.stroke(); }
    for (let k = 0; k < 90; k++) { x.fillStyle = r() < 0.5 ? 'rgba(120,112,96,0.75)' : `rgba(255,255,255,${0.15 + r() * 0.25})`; x.fillRect(Math.floor(r() * 40) * T + 1, Math.floor(r() * 40) * T + 1, T - 2, T - 2); }
  });
  const m = tiled({ map, size: 5.6, across: 40, lost: 0.12 }); m.name = 'azul'; return m;
}

// A whole house on the rectangle x1..x2, z1..z2, standing at y. `faces` names the sides that
// look onto a street: any of n (-z), s (+z), e (+x), w (-x).
export function house(world, x1, x2, z1, z2, y, floors, { faces = 's', gutted = false, seed = x1 * 3.1 + z1 * 7.7 + y, solid = true, azulejo = null, paint = null } = {}) {
  const m = mats(world), r = rng(seed), mesh = world.mesher;
  const H = gutted ? floors * 3.1 * 0.45 : floors * 3.1 + 0.4 + r() * 0.7;
  const color = [paint, WALLS[Math.floor(r() * WALLS.length)]].find(Boolean), wood = WOODS[Math.floor(r() * WOODS.length)];
  const tiles = !gutted && (azulejo ?? r() < 0.36) ? Math.floor(r() * m.tiles.length) : -1;
  const o = { r, color, wood, tiles, gutted, stone: m.stone, stoneGround: r() < 0.6 };
  const W = x2 - x1, D = z2 - z1;
  const sides = {
    s: [[x1, y, z2], [1, 0, 0], [0, 0, 1], W], n: [[x2, y, z1], [-1, 0, 0], [0, 0, -1], W],
    e: [[x2, y, z2], [0, 0, -1], [1, 0, 0], D], w: [[x1, y, z1], [0, 0, 1], [-1, 0, 0], D],
  };
  for (const k in sides) {
    const [org, u, n, len] = sides[k];
    const F = new Face(mesh, org, u, n);
    if (faces.includes(k)) {
      // where the street runs along this side, highest point first: that is the ground floor
      let g = null, all = true;
      for (let i = 0; i <= 6; i++) {
        const p = F.at((len * i) / 6 * 0.98 + 0.01, 0, 0.7), q = world.groundNear(p[0], p[2], y + 1.5, 2.5, 9);
        if (q === null || q > y + H - 2.2) all = false; else g = g === null ? q : Math.max(g, q);
      }
      facade(m, F, len, H, { ...o, base: g === null ? 0 : Math.max(0, g - y), street: g !== null && all });
    } else if (r() < 0.3 && !gutted) F.rect(m.zinc, 0, -0.6, len, H, 0);
    else F.rect(m.wall, 0, -0.6, len, H, 0, { color: color.map((c) => c * 0.86 + 0.06) });
  }
  if (gutted) {
    // open to the sky: broken wall heads and a black floor a storey down
    mesh.quad(m.dark, [x1, y + H * 0.55, z2], [x2, y + H * 0.55, z2], [x2, y + H * 0.55, z1], [x1, y + H * 0.55, z1]);
    for (const k in sides) {
      const [org, u, n, len] = sides[k], F = new Face(mesh, org, u, n), B = new Face(mesh, F.at(len, 0, -0.45), [-u[0], 0, -u[2]], [-n[0], 0, -n[2]]);
      for (let a = 0; a < len;) { const w = Math.min(len - a, 0.5 + r() * 1.1), h = r() * r() * 2.4; F.block(m.plinth, a, H, a + w, H + h, -0.45, 0); a += w; }
      B.rect(m.plinth, 0, H * 0.5, len, H, 0);
    }
  } else roof(world, x1, x2, z1, z2, y + H, r, W < D * 1.6);
  if (solid) world.solid(x1, x2, y - 0.6, y + H, z1, z2);
  return { H, color };
}

function roof(world, x1, x2, z1, z2, y, r, alongX = true) {
  const m = mats(world), q = (mat, ...p) => world.mesher.quad(mat, ...p), over = 0.5, th = 0.16;
  // stone cornice all round
  const c = 0.2, C = 0.34;
  for (const [a, b, u, n, len] of [[x1, z2, [1, 0, 0], [0, 0, 1], x2 - x1], [x2, z1, [-1, 0, 0], [0, 0, -1], x2 - x1]]) {
    new Face(world.mesher, [a, y, b], u, n).block(m.stone, 0, -C, len, 0, 0, c + 0.12);
  }
  const zc = (z1 + z2) / 2, half = (z2 - z1) / 2, rise = half * 0.48, k = rise / half, yo = y - over * k + 0.04;
  const X1 = x1 - 0.06, X2 = x2 + 0.06;
  const lost = r() < 0.2 ? (r() < 0.5 ? 1 : -1) : 0;
  for (const s of [1, -1]) {
    const ze = zc + s * (half + over), Z = (t) => ze + (zc - ze) * t, Y = (t) => yo + (rise + over * k) * t;
    const strip = (a, b, t0, t1) => {
      const p = [[a, Y(t0) + th, Z(t0)], [b, Y(t0) + th, Z(t0)], [b, Y(t1) + th, Z(t1)], [a, Y(t1) + th, Z(t1)]];
      if (s < 0) p.reverse();
      q(m.roof, ...p);
      const f = p.map((v) => [v[0], v[1] - th, v[2]]).reverse(); q(m.planks, ...f);
    };
    if (lost === s) {
      // the tiles have gone in and the rafters show
      const a = X1 + (X2 - X1) * (0.15 + r() * 0.2), b = X1 + (X2 - X1) * (0.65 + r() * 0.2);
      strip(X1, a, 0, 1); strip(b, X2, 0, 1); strip(a, b, 0, 0.18);
      for (let x = a + 0.2; x < b; x += 0.62) {
        if (r() < 0.25) continue;
        const L = 0.55 + r() * 0.45;
        const p = [[x, Y(0.15) + 0.1, Z(0.15)], [x + 0.11, Y(0.15) + 0.1, Z(0.15)], [x + 0.11, Y(L) + 0.1, Z(L)], [x, Y(L) + 0.1, Z(L)]];
        q(m.planks, ...(s < 0 ? [...p].reverse() : p)); const d = p.map((v) => [v[0], v[1] - 0.16, v[2]]);
        q(m.planks, d[0], p[0], p[3], d[3]); q(m.planks, p[1], d[1], d[2], p[2]);
      }
      q(m.dark, [a, y - 0.5, s > 0 ? zc + half : zc], [b, y - 0.5, s > 0 ? zc + half : zc], [b, y - 0.5, s > 0 ? zc : zc - half], [a, y - 0.5, s > 0 ? zc : zc - half]);
    } else strip(X1, X2, 0, 1);
    // the edge of the tiles
    const e = [[X1, Y(0), ze], [X2, Y(0), ze], [X2, Y(0) + th, ze], [X1, Y(0) + th, ze]];
    q(m.roof, ...(s > 0 ? e : [e[1], e[0], e[3], e[2]]));
  }
  // gable ends
  for (const [x, s] of [[x2, 1], [x1, -1]]) {
    const a = [x, y, z1], b = [x, y, z2], t = [x, y + rise + 0.05, zc];
    if (s > 0) world.mesher.quad(m.wall, b, a, t, t, { color: [0.5, 0.46, 0.4] }); else world.mesher.quad(m.wall, a, b, t, t, { color: [0.5, 0.46, 0.4] });
  }
  if (r() < 0.75) {                                             // a chimney with its cowl
    const cx = x1 + (x2 - x1) * (0.2 + r() * 0.6), cz = zc + (r() - 0.5) * half * 0.9, w = 0.32 + r() * 0.3, b = y + rise * 0.45, t = y + rise + 0.9 + r() * 0.6;
    const F = [[[cx - w, b, cz + 0.3], [1, 0, 0], [0, 0, 1], w * 2], [[cx + w, b, cz - 0.3], [-1, 0, 0], [0, 0, -1], w * 2], [[cx + w, b, cz + 0.3], [0, 0, -1], [1, 0, 0], 0.6], [[cx - w, b, cz - 0.3], [0, 0, 1], [-1, 0, 0], 0.6]];
    for (const [o, u, n, len] of F) { const f = new Face(world.mesher, o, u, n); f.rect(m.wall, 0, 0, len, t - b, 0, { color: [0.62, 0.57, 0.49] }); f.block(m.stone, -0.06, t - b, len + 0.06, t - b + 0.1, -0.3, 0.07); }
    q(m.dark, [cx - w, t + 0.02, cz + 0.3], [cx + w, t + 0.02, cz + 0.3], [cx + w, t + 0.02, cz - 0.3], [cx - w, t + 0.02, cz - 0.3]);
  }
}
