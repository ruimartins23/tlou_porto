// Procedural canvas textures — no external assets needed.
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16; // sharp at grazing angles — matters most for the streets
  return tex;
}

// Grass/weed tuft — blades on a transparent ground, for cross-billboard instances.
export function grassBladeTexture() {
  let n = 4177; const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };   // the same tuft every time
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  const blades = 11;
  for (let i = 0; i < blades; i++) {
    const bx = 8 + rnd() * 48;
    const h = 26 + rnd() * 34;
    const lean = (rnd() - 0.5) * 20;
    const w = 1.6 + rnd() * 2.2;
    // color: dry-green through straw, desaturated for a ruined city
    const g = 90 + rnd() * 70;
    const r = g * (0.7 + rnd() * 0.35);
    const b = g * 0.45;
    const grd = ctx.createLinearGradient(bx, 64, bx + lean, 64 - h);
    grd.addColorStop(0, `rgba(${r*0.6|0},${g*0.6|0},${b*0.6|0},0.95)`);
    grd.addColorStop(1, `rgba(${r|0},${g|0},${b|0},0.9)`);
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(bx - w / 2, 64);
    ctx.quadraticCurveTo(bx - w / 4 + lean / 2, 64 - h / 2, bx + lean, 64 - h);
    ctx.quadraticCurveTo(bx + w / 4 + lean / 2, 64 - h / 2, bx + w / 2, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

// Deterministic pseudo-random so the world looks the same every run.
let seed = 1234;
export function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
export function resetSeed(s = 1234) { seed = s; }

// Texture generators need their own reproducible randomness, but rand() is the same
// stream world generation draws from — reseeding inside a texture silently reshuffles
// the city. Borrow the stream and hand it back exactly as it was.
export function withSeed(s, fn) {
  const saved = seed;
  seed = s;
  try { return fn(); } finally { seed = saved; }
}

function noiseOverlay(ctx, w, h, alpha, count = 900) {
  for (let i = 0; i < count; i++) {
    const g = Math.floor(rand() * 255);
    ctx.fillStyle = `rgba(${g},${g},${g},${alpha})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
}

// --- Azulejo: blue-on-white Portuguese tile pattern -------------------------
export function azulejoTexture(repeatX = 2, repeatY = 2) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#e8e4d8';
  ctx.fillRect(0, 0, 256, 256);
  const tile = 64;
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const x = tx * tile, y = ty * tile;
      // tile face slightly varied
      ctx.fillStyle = `rgba(240,238,228,${0.5 + rand() * 0.5})`;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      // blue motif: rosette of petals
      const cx = x + tile / 2, cy = y + tile / 2;
      ctx.strokeStyle = '#2b4a8b';
      ctx.fillStyle = '#39599e';
      ctx.lineWidth = 2;
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 9, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#24407e';
      ctx.fill();
      // corner accents
      ctx.fillStyle = '#39599e';
      for (const [ox, oy] of [[8, 8], [tile - 8, 8], [8, tile - 8], [tile - 8, tile - 8]]) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // grout lines
      ctx.strokeStyle = 'rgba(120,120,110,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
    }
  }
  noiseOverlay(ctx, 256, 256, 0.04, 500);
  return toTexture(c, repeatX, repeatY);
}

// --- Plaster facade with windows baked in -----------------------------------
// Ribeira houses: colored plaster, rows of windows with stone frames + iron balconies.
export function facadeTexture(baseColor, floors, cols, azulejo = false) {
  const w = 256, h = 128 * floors;
  const [c, ctx] = makeCanvas(w, h);
  // plaster base with subtle vertical streaking
  ctx.fillStyle = azulejo ? '#dfe4e2' : baseColor;
  ctx.fillRect(0, 0, w, h);
  if (azulejo) {
    // small blue tile grid as the facade skin
    const t = 16;
    for (let ty = 0; ty < h / t; ty++) {
      for (let tx = 0; tx < w / t; tx++) {
        const shade = rand();
        ctx.fillStyle = shade < 0.5 ? '#3a5a9c' : (shade < 0.8 ? '#4b6cae' : '#dfe4e2');
        ctx.fillRect(tx * t + 1, ty * t + 1, t - 2, t - 2);
        if (shade >= 0.8) { // white tile with blue dot motif
          ctx.fillStyle = '#3a5a9c';
          ctx.beginPath();
          ctx.arc(tx * t + t / 2, ty * t + t / 2, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.fillStyle = 'rgba(120,120,110,0.15)';
    ctx.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.02 + rand() * 0.05})`;
    const sx = rand() * w;
    ctx.fillRect(sx, 0, 2 + rand() * 8, h);
  }
  noiseOverlay(ctx, w, h, 0.05, 1400);
  // grime at bottom
  const grad = ctx.createLinearGradient(0, h - 40, 0, h);
  grad.addColorStop(0, 'rgba(40,35,30,0)');
  grad.addColorStop(1, 'rgba(40,35,30,0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - 40, w, 40);

  const floorH = h / floors;
  const colW = w / cols;
  for (let f = 0; f < floors; f++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * colW + colW * 0.24;
      const wy = f * floorH + floorH * 0.18;
      const ww = colW * 0.52;
      const wh = floorH * 0.62;
      // granite frame
      ctx.fillStyle = '#b9b2a4';
      ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      // window: dark glass with warm light sometimes
      const lit = rand() < 0.3;
      const g2 = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      if (lit) {
        g2.addColorStop(0, '#e8b25f');
        g2.addColorStop(1, '#9c6a2e');
      } else {
        g2.addColorStop(0, '#2a3138');
        g2.addColorStop(1, '#151a20');
      }
      ctx.fillStyle = g2;
      ctx.fillRect(wx, wy, ww, wh);
      // glazing bars
      ctx.strokeStyle = lit ? 'rgba(60,40,15,0.8)' : 'rgba(200,200,200,0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
      // iron balcony on upper floors
      if (f < floors - 1) {
        ctx.strokeStyle = '#1d1d20';
        ctx.lineWidth = 2;
        const by = wy + wh + 4;
        ctx.strokeRect(wx - 4, by, ww + 8, 7);
        ctx.beginPath();
        for (let b = 0; b <= 6; b++) {
          const bx = wx - 4 + (b / 6) * (ww + 8);
          ctx.moveTo(bx, by); ctx.lineTo(bx, by + 7);
        }
        ctx.stroke();
      }
    }
  }
  const tex = toTexture(c, 1, 1);
  return tex;
}

// --- Cobblestones -----------------------------------------------------------
export function cobbleTexture(repeatX = 8, repeatY = 8) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4c4a48';
  ctx.fillRect(0, 0, 256, 256);
  const size = 24;
  for (let y = 0; y < 256 / size + 1; y++) {
    for (let x = 0; x < 256 / size + 1; x++) {
      const ox = (y % 2) * (size / 2);
      const g = 92 + Math.floor(rand() * 48);
      const warm = Math.floor(rand() * 12);
      ctx.fillStyle = `rgb(${g + warm},${g},${g - warm / 2})`;
      const px = x * size + ox + 1.5, py = y * size + 1.5;
      const r = 5;
      ctx.beginPath();
      ctx.roundRect(px, py, size - 4, size - 4, r);
      ctx.fill();
      // top-left highlight for depth
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.roundRect(px, py, size - 4, (size - 4) / 2, r);
      ctx.fill();
    }
  }
  noiseOverlay(ctx, 256, 256, 0.06, 1200);
  return toTexture(c, repeatX, repeatY);
}

// --- Granite blocks (bridge, quay wall, monuments) --------------------------
// Granite. Porto is built out of this, so it has to survive being looked at from a
// metre away. The old version drew horizontal courses with no vertical joints at all,
// which is why a big wall read as banding, and used its own diffuse as the bump map —
// so the grime streaks were carved into the stone as grooves. Diffuse and height are
// now painted from one shared block layout, so the joints recess and the dirt does not.
function graniteLayout(W, H) {
  const bw = 64, bh = 32;
  const rows = [];
  for (let y = 0; y < H / bh; y++) {
    const ox = (y % 2) * (bw / 2);
    const blocks = [];
    for (let x = -1; x <= W / bw; x++) {
      blocks.push({
        x: x * bw + ox, y: y * bh,
        w: bw * (0.82 + rand() * 0.36),        // courses are not machine-cut
        tone: rand(), wear: rand(), chip: rand() < 0.22 ? rand() : 0,
      });
    }
    rows.push({ y: y * bh, h: bh, blocks });
  }
  return { bw, bh, rows };
}

function paintGranite(ctx, W, H, L, height) {
  // mortar bed first — everything else sits proud of it
  ctx.fillStyle = height ? '#2e2e2e' : '#5d594f';
  ctx.fillRect(0, 0, W, H);
  const J = 2.4;                                   // joint width
  for (const row of L.rows) {
    for (const b of row.blocks) {
      const bx = b.x + J, by = b.y + J, bw2 = b.w - J * 2, bh2 = L.bh - J * 2;
      if (bw2 <= 2) continue;
      if (height) {
        // stone stands proud of the joint, with a soft crown so it catches light
        const g = ctx.createLinearGradient(0, by, 0, by + bh2);
        const top = 196 + Math.floor(b.tone * 42);
        g.addColorStop(0, `rgb(${top},${top},${top})`);
        g.addColorStop(0.75, `rgb(${top - 26},${top - 26},${top - 26})`);
        g.addColorStop(1, `rgb(${top - 58},${top - 58},${top - 58})`);
        ctx.fillStyle = g;
      } else {
        const v = 118 + Math.floor(b.tone * 46);   // real spread between stones
        ctx.fillStyle = `rgb(${v},${v - 3},${v - 12})`;
      }
      ctx.beginPath();
      ctx.roundRect(bx, by, bw2, bh2, 1.5);
      ctx.fill();

      if (!height) {
        // chisel speckle, then a faint bevel down the left edge so blocks read separately
        ctx.save();
        ctx.beginPath(); ctx.rect(bx, by, bw2, bh2); ctx.clip();
        for (let i = 0; i < 22; i++) {
          const a = 0.05 + rand() * 0.09;
          ctx.fillStyle = rand() < 0.5 ? `rgba(255,255,250,${a})` : `rgba(40,38,32,${a})`;
          ctx.fillRect(bx + rand() * bw2, by + rand() * bh2, 1 + rand() * 2.4, 1 + rand() * 1.6);
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255,252,242,0.10)';
        ctx.fillRect(bx, by, bw2, 1.2);
        ctx.fillStyle = 'rgba(38,34,28,0.20)';
        ctx.fillRect(bx, by + bh2 - 1.2, bw2, 1.2);
      }
      // a corner knocked off — every old wall has them
      if (b.chip > 0) {
        const cs = 3 + b.chip * 7;
        ctx.fillStyle = height ? '#4a4a4a' : 'rgba(92,88,80,0.85)';
        ctx.beginPath();
        ctx.moveTo(bx, by + bh2); ctx.lineTo(bx + cs, by + bh2); ctx.lineTo(bx, by + bh2 - cs);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

export function graniteTexture(repeatX = 4, repeatY = 2) {
  const W = 512, H = 256;
  const s0 = 4400 + repeatX * 31 + repeatY * 7;
  const [c, ctx] = makeCanvas(W, H);
  withSeed(s0, () => {
    const L = graniteLayout(W, H);
    paintGranite(ctx, W, H, L, false);
    // weathering rides on top of the stone and must not reach the height map
    grimeStreaks(ctx, W, H, 18, 0.9);
    mossPatches(ctx, W, H, 22, 0.3, 0.85);
    noiseOverlay(ctx, W, H, 0.025, 2200);
  });
  // damp rises from the base of every wall
  const damp = ctx.createLinearGradient(0, H - 46, 0, H);
  damp.addColorStop(0, 'rgba(38,44,34,0)');
  damp.addColorStop(1, 'rgba(38,44,34,0.34)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, H - 46, W, 46);
  return toTexture(c, repeatX, repeatY);
}

// Height for the wall above. Same layout, same call signature, so the two always line up.
export function graniteBumpTexture(repeatX = 4, repeatY = 2) {
  const W = 512, H = 256;
  const s0 = 4400 + repeatX * 31 + repeatY * 7;
  const [c, ctx] = makeCanvas(W, H);
  // same seed as the diffuse, so the two layouts are identical and the joints line up
  withSeed(s0, () => paintGranite(ctx, W, H, graniteLayout(W, H), true));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  return tex;
}

// --- Terracotta roof tiles --------------------------------------------------
export function roofTexture(repeatX = 4, repeatY = 4) {
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  // Portuguese telha: barrel tiles laid in courses, each course overlapping the one
  // below. The old version was a flat checker grid, which read as a chessboard on a roof.
  ctx.fillStyle = '#4a2418';
  ctx.fillRect(0, 0, S, S);
  const rw = 16, rh = 16;
  for (let row = 0; row < S / rh; row++) {
    const ox = (row % 2) * (rw / 2);
    for (let col = -1; col <= S / rw; col++) {
      const x = col * rw + ox, y = row * rh;
      const r = 138 + Math.floor(rand() * 62);
      const g = Math.floor(r * (0.42 + rand() * 0.1));
      const b = Math.floor(r * (0.26 + rand() * 0.08));
      // the barrel: a lit crown falling away to a shaded flank on each side
      const grad = ctx.createLinearGradient(x, 0, x + rw, 0);
      grad.addColorStop(0, `rgb(${Math.floor(r * 0.62)},${Math.floor(g * 0.62)},${Math.floor(b * 0.62)})`);
      grad.addColorStop(0.42, `rgb(${r},${g},${b})`);
      grad.addColorStop(1, `rgb(${Math.floor(r * 0.55)},${Math.floor(g * 0.55)},${Math.floor(b * 0.55)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y, rw - 1, rh + 3, [1, 1, 7, 7]);
      ctx.fill();
      // the shadow the course above casts across the head of this one
      const sh = ctx.createLinearGradient(0, y, 0, y + 6);
      sh.addColorStop(0, 'rgba(20,8,4,0.55)');
      sh.addColorStop(1, 'rgba(20,8,4,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(x + 0.5, y, rw - 1, 6);
      // a tile slipped or gone, showing the dark batten behind
      if (rand() < 0.05) {
        ctx.fillStyle = 'rgba(26,16,12,0.9)';
        ctx.fillRect(x + 1.5, y + 2, rw - 3, rh - 2);
      }
    }
  }
  mossPatches(ctx, S, S, 26, 0.42, 0.5);   // north-facing pitches go green first
  noiseOverlay(ctx, S, S, 0.05, 500);
  return toTexture(c, repeatX, repeatY);
}

// --- Weathered wood (boats, crates, doors) ----------------------------------
export function woodTexture(base = '#6e4f30', repeatX = 2, repeatY = 2) {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 7; i++) {
    const py = i * 18.3;
    ctx.fillStyle = `rgba(0,0,0,${0.08 + rand() * 0.12})`;
    ctx.fillRect(0, py, 128, 2);
    // grain streaks
    for (let s = 0; s < 8; s++) {
      ctx.strokeStyle = `rgba(${30 + rand() * 40},${20 + rand() * 25},10,${0.15 + rand() * 0.2})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const sy = py + 3 + rand() * 13;
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(40, sy + rand() * 4 - 2, 90, sy + rand() * 4 - 2, 128, sy);
      ctx.stroke();
    }
  }
  noiseOverlay(ctx, 128, 128, 0.05, 400);
  return toTexture(c, repeatX, repeatY);
}

// ============================ CINZA additions ================================
// Post-outbreak surface set: ruin facades, moss, murals, interior floors.

function mossPatches(ctx, w, h, count, alpha = 0.5, scale = 1) {
  for (let i = 0; i < count; i++) {
    const mx = rand() * w, my = rand() * h;
    const r = (4 + rand() * 18) * scale;
    const g = ctx.createRadialGradient(mx, my, 0, mx, my, r);
    const green = `rgba(${40 + rand() * 30},${65 + rand() * 35},${30 + rand() * 15},`;
    g.addColorStop(0, green + (alpha * (0.5 + rand() * 0.5)) + ')');
    g.addColorStop(1, green + '0)');
    ctx.fillStyle = g;
    ctx.fillRect(mx - r, my - r, r * 2, r * 2);
  }
}

// Plaster spall: where render has come off a wall, the coursed granite rubble behind
// shows through. Irregular outline (plaster never falls in an ellipse), stone courses
// inside, and a dust wash running down from the bottom edge.
function plasterSpall(ctx, cx, cy, rx, ry) {
  const pts = [];
  const n = 9 + Math.floor(rand() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.62 + rand() * 0.5;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#9d9587';
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  // granite courses behind the render
  const ch = 5;
  for (let y = cy - ry; y < cy + ry; y += ch) {
    const ox = ((y / ch) | 0) % 2 ? 5 : 0;
    for (let x = cx - rx - 10; x < cx + rx; x += 10) {
      const g = 132 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgb(${g},${g - 4},${g - 12})`;
      ctx.fillRect(x + ox + 0.6, y + 0.6, 8.8, ch - 1.2);
    }
  }
  ctx.restore();
  // a thin lip of broken render around the edge
  ctx.strokeStyle = 'rgba(248,244,236,0.30)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(38,34,28,0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // dust washed down the wall below the scar
  const g2 = ctx.createLinearGradient(0, cy + ry * 0.6, 0, cy + ry * 0.6 + ry * 2.4);
  g2.addColorStop(0, 'rgba(126,119,107,0.30)');
  g2.addColorStop(1, 'rgba(126,119,107,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(cx - rx * 0.75, cy + ry * 0.6, rx * 1.5, ry * 2.4);
}

function grimeStreaks(ctx, w, h, count = 30, scale = 1) {
  for (let i = 0; i < count; i++) {
    const sx = rand() * w, sy = rand() * h * 0.5;
    const len = (20 + rand() * (h - sy)) * scale;
    const grad = ctx.createLinearGradient(0, sy, 0, sy + len);
    grad.addColorStop(0, `rgba(25,22,18,${0.12 + rand() * 0.22})`);
    grad.addColorStop(1, 'rgba(25,22,18,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, (2 + rand() * 6) * scale, len);
  }
}

// Ruined Ribeira facade: faded plaster, boarded/broken windows, moss + grime.
export function ruinFacadeTexture(baseColor, floors, cols, azulejo = false) {
  const w = 256, h = 128 * floors;
  const [c, ctx] = makeCanvas(w, h);
  // faded plaster — Ribeira houses keep their colour even in ruin
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(120,115,105,0.18)'; // light age wash (keep the colour)
  ctx.fillRect(0, 0, w, h);
  // faint horizontal plaster-coursing so big walls aren't flat
  for (let i = 0; i < floors * 2; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.02 + rand() * 0.03})`;
    ctx.fillRect(0, (i / (floors * 2)) * h + rand() * 6, w, 1.5);
  }
  if (azulejo) {
    const t = 16;
    for (let ty = 0; ty < h / t; ty++) {
      for (let tx = 0; tx < w / t; tx++) {
        const shade = rand();
        if (shade < 0.12) continue; // missing tiles show plaster
        ctx.fillStyle = shade < 0.55 ? '#46607f' : (shade < 0.82 ? '#56718f' : '#c8ccc4');
        ctx.fillRect(tx * t + 1, ty * t + 1, t - 2, t - 2);
      }
    }
    ctx.fillStyle = 'rgba(90,88,80,0.25)';
    ctx.fillRect(0, 0, w, h);
  }
  // cracks
  for (let i = 0; i < 10; i++) {
    ctx.strokeStyle = `rgba(30,28,24,${0.25 + rand() * 0.3})`;
    ctx.lineWidth = 1 + rand();
    ctx.beginPath();
    let cx = rand() * w, cy = rand() * h * 0.4;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 30;
      cy += 15 + rand() * 25;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  noiseOverlay(ctx, w, h, 0.06, 1600);

  const floorH = h / floors;
  const colW = w / cols;
  // a painted-shutter colour per house (Porto windows are framed in white/green/blue)
  const shutter = ['#3a4a3a', '#2e3f57', '#6a5030', '#7a2f28', '#8a8478'][Math.floor(rand() * 5)];
  for (let f = 0; f < floors; f++) {
    for (let col = 0; col < cols; col++) {
      // tall narrow windows, Porto proportion
      const ww = colW * 0.42;
      const wh = floorH * 0.66;
      const wx = col * colW + (colW - ww) / 2;
      const wy = f * floorH + floorH * 0.16;
      // Granite surround, lit as a real reveal: the opening is set back into the wall,
      // so the head and the left jamb sit in shadow while the sill catches the sky.
      // Painted rather than modelled — every facade is its own texture and a matching
      // height map for each would double the game's texture memory.
      ctx.fillStyle = '#a49c8e';
      ctx.fillRect(wx - 5, wy - 6, ww + 10, wh + 11);
      ctx.fillStyle = '#b6ae9e';                            // sunlit face of the surround
      ctx.fillRect(wx - 5, wy - 6, ww + 10, 2);
      ctx.fillStyle = '#7d7569';
      ctx.fillRect(wx - 5, wy - 4, ww + 10, 3);             // lintel underside, in shadow
      ctx.fillStyle = '#8a8276';
      ctx.fillRect(wx - 5, wy - 6, 3, wh + 11);             // left jamb, away from the sun
      ctx.fillStyle = '#c2b9a7';
      ctx.fillRect(wx - 6, wy + wh + 2, ww + 12, 3);        // sill, catching the light
      ctx.fillStyle = 'rgba(48,44,38,0.55)';
      ctx.fillRect(wx - 6, wy + wh + 5, ww + 12, 2);        // and the shadow it throws
      const state = rand();
      if (state < 0.34) {
        // boarded up
        ctx.fillStyle = '#191d22';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = '#4d3b26';
        for (let b = 0; b < 3; b++) {
          ctx.save();
          ctx.translate(wx + ww / 2, wy + (b + 0.5) * wh / 3);
          ctx.rotate((rand() - 0.5) * 0.25);
          ctx.fillRect(-ww / 2 - 3, -4, ww + 6, 7);
          ctx.restore();
        }
      } else if (state < 0.76) {
        // dark glass with painted shutters framing it, and glazing bars. The pane is
        // not flat black: it holds a sliver of sky at the top and goes to room-dark
        // below, which is what makes a window read as glass instead of a hole.
        const gl = ctx.createLinearGradient(wx, wy, wx + ww * 0.7, wy + wh);
        gl.addColorStop(0, '#4a5666');
        gl.addColorStop(0.34, '#222b35');
        gl.addColorStop(1, '#0d1116');
        ctx.fillStyle = gl;
        ctx.fillRect(wx, wy, ww, wh);
        // the reflected edge of the building opposite, cutting across the pane
        ctx.save();
        ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
        ctx.fillStyle = 'rgba(150,168,188,0.14)';
        ctx.beginPath();
        ctx.moveTo(wx, wy + wh * 0.52); ctx.lineTo(wx + ww, wy + wh * 0.16);
        ctx.lineTo(wx + ww, wy); ctx.lineTo(wx, wy);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = shutter;                            // open shutters at the sides
        ctx.fillRect(wx - 4, wy, 4, wh);
        ctx.fillRect(wx + ww, wy, 4, wh);
        ctx.strokeStyle = 'rgba(210,214,214,0.5)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);
        ctx.beginPath();
        ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
        ctx.moveTo(wx, wy + wh * 0.5); ctx.lineTo(wx + ww, wy + wh * 0.5);
        ctx.stroke();
        // a few cracked panes
        if (rand() < 0.5) {
          ctx.strokeStyle = 'rgba(200,205,210,0.4)';
          ctx.lineWidth = 0.8;
          for (let s = 0; s < 3; s++) {
            ctx.beginPath();
            const gx = wx + rand() * ww, gy = wy + rand() * wh;
            ctx.moveTo(gx, gy); ctx.lineTo(gx + (rand() - 0.5) * 14, gy + (rand() - 0.5) * 14);
            ctx.stroke();
          }
        }
      } else {
        // hollow black — burned out. Even an empty opening has a floor edge catching
        // light at the bottom, or it reads as a sticker.
        ctx.fillStyle = '#0a0c0f';
        ctx.fillRect(wx, wy, ww, wh);
        const in2 = ctx.createLinearGradient(0, wy + wh * 0.55, 0, wy + wh);
        in2.addColorStop(0, 'rgba(96,88,76,0)');
        in2.addColorStop(1, 'rgba(96,88,76,0.3)');
        ctx.fillStyle = in2;
        ctx.fillRect(wx, wy + wh * 0.55, ww, wh * 0.45);
        ctx.fillStyle = 'rgba(15,12,10,0.8)';
        ctx.fillRect(wx - 6, wy - 12, ww + 12, 10);         // smoke above the opening
      }
      // wrought-iron balcony (guarda-corpo): every window on upper floors gets a
      // little French balcony with vertical balusters — the signature Ribeira detail
      if (f > 0 && rand() < 0.72) {
        const by = wy + wh + 3;
        const bx0 = wx - 6, bx1 = wx + ww + 6, bh = 11;
        ctx.strokeStyle = f % 2 ? '#20242a' : '#2a2620';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx0, by, bx1 - bx0, bh);            // top & bottom rail box
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let bar = bx0 + 2; bar <= bx1 - 2; bar += 3) { // balusters
          ctx.moveTo(bar, by); ctx.lineTo(bar, by + bh);
        }
        ctx.moveTo(bx0, by + bh * 0.5); ctx.lineTo(bx1, by + bh * 0.5); // mid rail
        ctx.stroke();
      }
    }
  }
  grimeStreaks(ctx, w, h, 24);
  mossPatches(ctx, w, h, 30, 0.4, 0.5);
  // heavy moss at street level
  mossPatches(ctx, w, h, 22, 0.55, 0.5);
  // render fallen off in a few places, granite showing through
  for (let i = 0; i < 4 + floors; i++) {
    plasterSpall(ctx, 6 + rand() * (w - 12), 10 + rand() * (h - 20), 3 + rand() * 5, 3 + rand() * 4.5);
  }
  const grad = ctx.createLinearGradient(0, h - 34, 0, h);
  grad.addColorStop(0, 'rgba(35,45,28,0)');
  grad.addColorStop(1, 'rgba(35,45,28,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - 34, w, 34);
  return toTexture(c, 1, 1);
}

// Plain weathered render, for the walls that are just walls: the shelter, the Gaia
// cellar lodge, the building masses framing the Sé alley. These were a flat colour with
// no texture at all — the last untextured surfaces in the game, and they read as
// placeholder boxes next to everything else.
export function renderTexture(repeatX = 2, repeatY = 2) {
  const W = 256, H = 256;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#a89f8e';
  ctx.fillRect(0, 0, W, H);
  // uneven coats of limewash
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(${150 + rand() * 60},${142 + rand() * 55},${125 + rand() * 50},${0.06 + rand() * 0.12})`;
    ctx.fillRect(rand() * W, rand() * H, 10 + rand() * 60, 10 + rand() * 70);
  }
  // A few faint hairline cracks. This tile repeats eight times along a warehouse wall,
  // so anything bold enough to be recognised is recognised again a stride later — the
  // first cut had nine dark cracks and twenty streaks and read as wallpaper.
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(52,48,42,${0.10 + rand() * 0.12})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    let cx = rand() * W, cy = rand() * H * 0.5;
    ctx.moveTo(cx, cy);
    for (let k = 0; k < 5; k++) { cx += (rand() - 0.5) * 18; cy += 8 + rand() * 16; ctx.lineTo(cx, cy); }
    ctx.stroke();
  }
  for (let i = 0; i < 2; i++) plasterSpall(ctx, 10 + rand() * (W - 20), 20 + rand() * (H - 40), 3 + rand() * 4, 2.5 + rand() * 3);
  grimeStreaks(ctx, W, H, 5, 0.5);
  mossPatches(ctx, W, H, 8, 0.18, 0.5);
  // no damp band at the foot: this tiles vertically on tall walls, and a gradient at the
  // bottom of every tile printed a hard seam across the shelter at head height
  noiseOverlay(ctx, W, H, 0.05, 1600);
  return toTexture(c, repeatX, repeatY);
}

// The skyline. Two hundred instanced boxes share one material, so they share one
// texture: a plain storey-and-window grid, tinted per instance. At a hundred metres in
// haze that is all a facade is — but without it they were solid coloured blocks.
export function backdropFacadeTexture() {
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#cfc6b4';
  ctx.fillRect(0, 0, S, S);
  noiseOverlay(ctx, S, S, 0.08, 500);
  const cols = 3, rows = 3, ww = 16, wh = 24;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = (k + 0.5) * (S / cols) - ww / 2, y = (r + 0.5) * (S / rows) - wh / 2;
      ctx.fillStyle = '#b8b0a0';
      ctx.fillRect(x - 3, y - 3, ww + 6, wh + 6);
      ctx.fillStyle = rand() < 0.2 ? '#3a3a3a' : '#1d222a';
      ctx.fillRect(x, y, ww, wh);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y, ww, 4);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, (r + 1) * (S / rows) - 2, S, 2);
  }
  return toTexture(c, 1, 1);
}

// Hillside and embankment: packed earth with stone breaking through. Another surface
// that was a single flat colour and read as a grey slab beside the bridge and the caves.
export function earthTexture(repeatX = 6, repeatY = 6) {
  // One material dresses the 500 m backdrop hills, a 46 m bluff, the 12 m banks beside
  // Rua de São João and the rubble fills, so nothing in it may have a recognisable size.
  // Stones drawn in here came out as boulders on the São João banks; this is tone only.
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#4c4739';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const g = 62 + rand() * 30;
    ctx.fillStyle = `rgba(${g + 8},${g + 2},${g - 10},${0.10 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(rand() * S, rand() * S, 14 + rand() * 40, 8 + rand() * 22, rand() * 3.14, 0, 6.283);
    ctx.fill();
  }
  for (let i = 0; i < 260; i++) {
    const g = 55 + rand() * 40;
    ctx.fillStyle = `rgba(${g + 6},${g},${g - 10},${0.10 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(rand() * S, rand() * S, 2 + rand() * 5, 1.5 + rand() * 3.5, rand() * 3.14, 0, 6.283);
    ctx.fill();
  }
  mossPatches(ctx, S, S, 26, 0.28, 0.8);
  noiseOverlay(ctx, S, S, 0.04, 1800);
  return toTexture(c, repeatX, repeatY);
}

// Bare gable-end wall (empena): weathered plaster, cracks, grime — no windows.
// Rendered near-white so materials can tint it per house.
export function empenaTexture() {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#cfc9bc';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(${90 + rand() * 60},${85 + rand() * 55},${75 + rand() * 50},${0.08 + rand() * 0.14})`;
    ctx.fillRect(rand() * 128, rand() * 256, 8 + rand() * 40, 8 + rand() * 60);
  }
  // the ghost of the house that used to abut this gable — a pitched roofline in
  // paler, protected render. The most recognisable thing about a Porto empena.
  {
    const ridge = 60 + rand() * 60, eave = ridge + 55 + rand() * 40;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, eave); ctx.lineTo(64, ridge); ctx.lineTo(128, eave);
    ctx.lineTo(128, 256); ctx.lineTo(0, 256); ctx.closePath();
    ctx.clip();
    ctx.fillStyle = 'rgba(238,232,218,0.34)';
    ctx.fillRect(0, 0, 128, 256);
    ctx.restore();
    ctx.strokeStyle = 'rgba(58,52,44,0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, eave); ctx.lineTo(64, ridge); ctx.lineTo(128, eave);
    ctx.stroke();
  }
  // windows bricked up when the neighbour came down
  for (let i = 0; i < 2; i++) {
    const bx = 18 + rand() * 70, by = 40 + rand() * 150, bw2 = 18, bh2 = 30;
    ctx.fillStyle = '#a49c8e';
    ctx.fillRect(bx - 3, by - 3, bw2 + 6, bh2 + 6);
    for (let r = 0; r < bh2 / 5; r++) {
      for (let cc = 0; cc < bw2 / 9 + 1; cc++) {
        const g = 128 + Math.floor(rand() * 26);
        ctx.fillStyle = `rgb(${g},${Math.floor(g * 0.82)},${Math.floor(g * 0.7)})`;
        ctx.fillRect(bx + cc * 9 - (r % 2 ? 4 : 0) + 0.5, by + r * 5 + 0.5, 8, 4);
      }
    }
  }
  // exposed granite where the render has come off
  for (let i = 0; i < 7; i++) {
    plasterSpall(ctx, 8 + rand() * 112, 20 + rand() * 220, 3.5 + rand() * 5, 3 + rand() * 4.5);
  }
  // cracks
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = `rgba(50,46,40,${0.3 + rand() * 0.3})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    let cx = rand() * 128, cy = rand() * 100;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 22;
      cy += 12 + rand() * 24;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  grimeStreaks(ctx, 128, 256, 18);
  mossPatches(ctx, 128, 256, 22, 0.4, 0.45);
  const grad = ctx.createLinearGradient(0, 220, 0, 256);
  grad.addColorStop(0, 'rgba(35,45,28,0)');
  grad.addColorStop(1, 'rgba(35,45,28,0.45)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 220, 128, 36);
  noiseOverlay(ctx, 128, 256, 0.06, 900);
  return toTexture(c, 1, 1);
}

// Overgrown cobblestone: v1 cobbles + moss growing in the joints.
export function mossyCobbleTexture(repeatX = 8, repeatY = 8) {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#3f3d3a';
  ctx.fillRect(0, 0, S, S);
  const size = 24;                 // stone size in px sets world scale — do not grow it
  for (let y = 0; y < S / size + 1; y++) {
    for (let x = 0; x < S / size + 1; x++) {
      const ox = (y % 2) * (size / 2);
      const g = 78 + Math.floor(rand() * 40);
      ctx.fillStyle = `rgb(${g},${g - 2},${g - 6})`;
      ctx.beginPath();
      ctx.roundRect(x * size + ox + 1.5, y * size + 1.5, size - 4, size - 4, 5);
      ctx.fill();
    }
  }
  mossPatches(ctx, S, S, 190, 0.5, 1);
  noiseOverlay(ctx, S, S, 0.07, 5600);
  return toTexture(c, repeatX, repeatY);
}

// Bump map matching cobble layout (grayscale height).
export function cobbleBumpTexture(repeatX = 8, repeatY = 8) {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#333';
  ctx.fillRect(0, 0, S, S);
  const size = 24;                 // must match mossyCobbleTexture's cell exactly
  for (let y = 0; y < S / size + 1; y++) {
    for (let x = 0; x < S / size + 1; x++) {
      const ox = (y % 2) * (size / 2);
      const px = x * size + ox + 1.5, py = y * size + 1.5;
      const g = ctx.createRadialGradient(px + size / 2 - 2, py + size / 2 - 2, 2, px + size / 2 - 2, py + size / 2 - 2, size / 2);
      g.addColorStop(0, '#e8e8e8');
      g.addColorStop(1, '#222');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(px, py, size - 4, size - 4, 5);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  return tex;
}

// São Bento hall: monumental blue azulejo mural wall (abstracted scenes).
export function azulejoMuralTexture() {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#dcd8c8';
  ctx.fillRect(0, 0, 512, 256);
  // tile grid
  ctx.strokeStyle = 'rgba(130,130,120,0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y <= 256; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  // painterly blue "scene": rolling hills, figures, horses — abstract strokes
  ctx.strokeStyle = '#31518e';
  ctx.fillStyle = '#31518e';
  ctx.lineWidth = 3;
  // hills
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 190 + i * 12);
    for (let x = 0; x <= 512; x += 32) {
      ctx.quadraticCurveTo(x + 16, 170 + i * 12 + rand() * 20, x + 32, 190 + i * 12);
    }
    ctx.stroke();
  }
  // figure clusters
  for (let i = 0; i < 9; i++) {
    const fx = 30 + rand() * 450, fy = 120 + rand() * 60;
    ctx.beginPath(); ctx.arc(fx, fy - 12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(fx - 4, fy - 8, 8, 20);
    if (rand() < 0.5) { // banner / spear
      ctx.fillRect(fx + 5, fy - 30, 2, 34);
      ctx.fillRect(fx + 7, fy - 30, 12, 8);
    }
  }
  // sky flourishes
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    const sx = rand() * 512, sy = 20 + rand() * 70;
    ctx.arc(sx, sy, 8 + rand() * 14, rand() * Math.PI, rand() * Math.PI + 2);
    ctx.stroke();
  }
  // ornate border
  ctx.fillStyle = '#24407e';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 246, 512, 10);
  for (let x = 8; x < 512; x += 24) {
    ctx.beginPath(); ctx.arc(x, 10, 5, 0, Math.PI); ctx.fill();
    ctx.beginPath(); ctx.arc(x, 246, 5, Math.PI, 0); ctx.fill();
  }
  // age: grime + a few missing tiles
  grimeStreaks(ctx, 512, 256, 20);
  for (let i = 0; i < 14; i++) {
    const tx = Math.floor(rand() * 32) * 16, ty = Math.floor(rand() * 16) * 16;
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(tx, ty, 16, 16);
  }
  mossPatches(ctx, 512, 256, 10, 0.3);
  return toTexture(c, 1, 1);
}

// Interior stone floor (São Bento / caves)
export function stoneFloorTexture(repeatX = 6, repeatY = 6) {
  const S = 512, s = 64;         // slab size sets world scale — keep it, cover the canvas
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#6a655c';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S / s; y++) {
    for (let x = 0; x < S / s; x++) {
      const g = 95 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgb(${g},${g - 3},${g - 10})`;
      ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
    }
  }
  ctx.strokeStyle = 'rgba(40,36,30,0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= S / s; i++) {
    ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(S, i * s); ctx.stroke();
  }
  noiseOverlay(ctx, S, S, 0.06, 4800);
  grimeStreaks(ctx, S, S, 40, 1);
  return toTexture(c, repeatX, repeatY);
}

// Ivy sheet: transparent leafy patch for draping over walls.
export function ivyTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 240; i++) {
    const x = 64 + (rand() - 0.5) * 118;
    const y = 64 + (rand() - 0.5) * 118;
    const d = Math.hypot(x - 64, y - 64);
    if (d > 62) continue;
    const green = 45 + rand() * 45;
    ctx.fillStyle = `rgba(${green * 0.55},${green},${green * 0.4},${0.75 + rand() * 0.25})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + rand() * 4, 2 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

// --- Warehouse corrugated metal --------------------------------------------
export function metalTexture(repeatX = 6, repeatY = 2) {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#5a6068';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 5, 0, 3, 128);
  }
  // rust streaks
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(${120 + rand() * 60},${55 + rand() * 25},20,${0.1 + rand() * 0.22})`;
    const sx = rand() * 128;
    ctx.fillRect(sx, rand() * 60, 2 + rand() * 4, 24 + rand() * 70);
  }
  noiseOverlay(ctx, 128, 128, 0.06, 500);
  return toTexture(c, repeatX, repeatY);
}
