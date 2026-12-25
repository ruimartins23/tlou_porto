// CINZA — the map in Inês's coat: a street plan from before, folded too many times, with
// what she has learned pencilled over it. The streets are the ones you walk; nothing is
// drawn here that is not in the city.
import { L as tx, tr, UI_TEXT } from './lang.js';
import { onDeck, place } from './city/places.js';

const INK = '#4a3b28', PENCIL = '#2f3440', RED = '#a8321f', PAPER = '#dccba4', HAND = "'Bradley Hand','Noteworthy','Segoe Print','Ink Free',cursive", SERIF = "Georgia,'Times New Roman',serif";
const BASE = 1.6;                      // pixels to the metre of the sheet drawn once

// what she writes, where, and from which chapter on she would know it
const NOTES = [
  { at: 'shelterIn', from: 1, sign: 'cross', dx: -10, dy: 26, text: tx('Rui', 'Rui') },
  { at: onDeck(28), from: 0, sign: 'strike', dx: 26, dy: 34, text: tx('low deck: in the river', 'tabuleiro de baixo: no rio') },
  { at: 'stationDoor', from: 1, sign: 'dot', dx: 22, dy: -12, text: tx('Rui\'s radio, behind the ticket windows', 'o rádio do Rui, atrás das bilheteiras') },
  { at: 'cavesDoor', from: 1, sign: 'ring', dx: -20, dy: 34, text: tx('Amélia. Get them there.', 'Amélia. Leva-os lá.') },
  { at: 'lab', from: 6, sign: 'dot', dx: 20, dy: 6, text: tx('Mariana\'s tent', 'a tenda da Mariana') },
  { at: 'amparo', from: 7, sign: 'dot', dx: 30, dy: 52, text: tx('Dona Amparo. Barter only.', 'Dona Amparo. Só troca.') },
  { at: 'tower', from: 8, sign: 'dot', dx: -12, dy: -18, text: tx('the bells', 'os sinos') },
  { at: 'seMid', from: 9, sign: 'cross', dx: 20, dy: 4, text: tx('Corvos', 'Corvos') },
  { at: 'morro', from: 11, sign: 'dot', dx: 18, dy: -6, text: tx('we sat here', 'sentámo-nos aqui') },
];
const QUARTERS = [['RIBEIRA', 20, -40, 0.1], ['VITÓRIA', -210, -470, 0.15], ['SÉ', 150, -300, 0], ['BATALHA', 400, -560, 0], ['BOLHÃO', 520, -840, -0.2], ['ALIADOS', 60, -790, -1.42], ['GAIA', 90, 560, 0.1], ['SERRA DO PILAR', 330, 420, 0]];

// one point every few steps: the pencil line of where you have been
export function walked(T, p) { const n = T.length; if (n && Math.hypot(T[n - 2] - p.x, T[n - 1] - p.z) < 6) return; T.push(Math.round(p.x), Math.round(p.z)); if (T.length > 4000) T.splice(0, T.length - 4000); }

const SE = [82, 114, -77, -43];      // the cathedral itself, without its terrace
const HALL_NAMES = { station: tx('São Bento', 'São Bento'), market: tx('Mercado do Bolhão', 'Mercado do Bolhão'), se: tx('Sé', 'Sé'), caves: tx('Caves do Douro', 'Caves do Douro') };

export class PaperMap {
  constructor({ world, story, player, audio, trail }) {
    Object.assign(this, { world, story, player, audio, trail }); this.land = world.land; this.map = world.land.map; this.box = world.land.box;
    this.el = document.getElementById('paper-map'); this.cv = this.el.querySelector('canvas'); this.open = false; this.x = this.z = 0; this.k = 1; this.age = 0;
    this.el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
    this.el.addEventListener('mousemove', (e) => { if (document.pointerLockElement || e.buttons & 1) this.pan(e.movementX, e.movementY); });
    window.addEventListener('resize', () => { if (this.open) this.draw(); });
  }

  toggle(force) {
    const on = force ?? !this.open; if (on === this.open) return on; this.open = on; this.el.classList.toggle('open', on); this.el.setAttribute('aria-hidden', String(!on));
    if (on) { this.base ||= this.print(); const g = this.story.goal, p = this.player.position; this.k = 1.15; this.x = p.x; this.z = p.z; if (g) { const d = Math.hypot(g.x - p.x, g.z - p.z); this.x += (g.x - p.x) * 0.5; this.z += (g.z - p.z) * 0.5; this.k = Math.min(1.9, Math.max(0.55, Math.min(innerWidth * 0.62, innerHeight * 0.62) / Math.max(d, 1))); } this.words(); this.draw(); this.audio?.play('paper'); }
    return on;
  }
  pan(dx, dy) { if (!this.open) return; const b = this.box; this.x = Math.max(b.x1, Math.min(b.x2, this.x + (document.pointerLockElement ? dx : -dx) / this.k)); this.z = Math.max(b.z1, Math.min(b.z2, this.z + (document.pointerLockElement ? dy : -dy) / this.k)); this.draw(); }
  // the sheet stays in the middle of the hands when all of it is in view
  _settle() { const b = this.box, hw = innerWidth / 2 / this.k, hh = innerHeight / 2 / this.k, fit = (v, a, z, r) => (z - a <= r * 2 ? (a + z) / 2 : Math.max(a + r * 0.55, Math.min(z - r * 0.55, v))); this.x = fit(this.x, b.x1, b.x2, hw); this.z = fit(this.z, b.z1, b.z2, hh); }
  zoom(f) { if (!this.open) return; this.k = Math.max(0.38, Math.min(4.5, this.k * f)); this.draw(); }
  key(code) {
    const step = 90; const go = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step], KeyA: [-step, 0], KeyD: [step, 0], KeyW: [0, -step], KeyS: [0, step] }[code];
    if (go) { this.x += go[0] / this.k; this.z += go[1] / this.k; this.pan(0, 0); return true; } if (code === 'Equal' || code === 'NumpadAdd') { this.zoom(1.3); return true; } if (code === 'Minus' || code === 'NumpadSubtract') { this.zoom(1 / 1.3); return true; } return false;
  }

  words() {
    const o = this.story.objective, left = this.story.guide.left, g = this.story.goal; this.el.querySelector('.goal').textContent = o ? tr(o) : ''; this.el.querySelector('.far').textContent = g && isFinite(left) && left > 0 ? `${Math.round(left / 10) * 10} m` : '';
    this.el.querySelector('.keys').innerHTML = tr(UI_TEXT.mapKeys);
  }

  halls() { return this._halls ||= Object.fromEntries(Object.keys(HALL_NAMES).map((id) => [id, id === 'se' ? SE : this.map.sites[id].rect])); }

  // ------------------------------------------------------------- the printed sheet
  print() {
    const { land, box, map } = this, W = Math.round(box.x2 - box.x1), D = Math.round(box.z2 - box.z1), small = document.createElement('canvas'); small.width = W; small.height = D;
    const s = small.getContext('2d'), im = s.createImageData(W, D), px = im.data, C = [[241, 231, 203], [237, 226, 196], [241, 231, 203], [214, 199, 160], [193, 197, 148], [163, 184, 178]];
    for (let j = 0, o = 0; j < D; j++) for (let i = 0; i < W; i++, o += 4) {
      const x = box.x1 + i + 0.5, z = box.z1 + j + 0.5, k = land.kindAt(x, z); let [r, g, b] = C[k] || C[3];
      if (k === 5) { const d = -land.shore(x, z), l = d < 1 ? 0.62 : Math.abs(d - 3.2) < 0.5 || Math.abs(d - 6.4) < 0.45 ? 0.86 : 1; r *= l; g *= l; b *= l; }
      else { const u = 1 + Math.max(-0.17, Math.min(0.09, ((land.at(x + 3, z) - land.at(x - 3, z)) + (land.at(x, z + 3) - land.at(x, z - 3))) * -0.05)); r *= u; g *= u; b *= u; }
      const n = ((Math.imul(i * 374761393 + j * 668265263, 1274126177) >>> 24) - 128) * 0.045; px[o] = r + n; px[o + 1] = g + n; px[o + 2] = b + n; px[o + 3] = 255;
    }
    s.putImageData(im, 0, 0);
    const c = document.createElement('canvas'); c.width = Math.round(W * BASE); c.height = Math.round(D * BASE); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(small, 0, 0, c.width, c.height);
    this.ground = small; x.setTransform(BASE, 0, 0, BASE, -box.x1 * BASE, -box.z1 * BASE); this.shapes(x, 1 / BASE, null); return c;
  }

  // everything with an edge to it, in metres. `view` leaves out what is off the paper.
  shapes(x, px, view) {
    const m = this.map, off = (p) => { if (!view) return false; const a = p[0] / 20, b = p[1] / 20; return a < view[0] - 60 || a > view[2] + 60 || b < view[1] - 60 || b > view[3] + 60; };
    const path = (p, close) => { x.moveTo(p[0] / 20, p[1] / 20); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i] / 20, p[i + 1] / 20); if (close) x.closePath(); };
    x.lineJoin = 'round';
    // stairs, as rungs
    x.strokeStyle = INK; x.globalAlpha = 0.5; x.lineWidth = Math.max(0.25, px * 0.7); x.beginPath();
    for (const [p, kind, w10, , up] of m.streets) { if (kind !== 'steps' || up || off(p)) continue; const h = Math.max(0.8, w10 / 20); for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i] / 20, az = p[i + 1] / 20, dx = p[i + 2] / 20 - ax, dz = p[i + 3] / 20 - az, L = Math.hypot(dx, dz), nx = -dz / L * h, nz = dx / L * h; for (let d = 0.6; d < L; d += Math.max(1.3, px * 2)) { const X = ax + dx * d / L, Z = az + dz * d / L; x.moveTo(X - nx, Z - nz); x.lineTo(X + nx, Z + nz); } } }
    x.stroke(); x.beginPath(); for (const [p] of m.walls) if (!off(p)) path(p); x.stroke(); x.globalAlpha = 1;
    x.fillStyle = 'rgba(120,132,74,0.6)'; x.beginPath(); for (let i = 0; i < m.trees.length; i += 2) { if (off([m.trees[i], m.trees[i + 1]])) continue; const X = m.trees[i] / 20, Z = m.trees[i + 1] / 20; x.moveTo(X + 1.7, Z); x.arc(X, Z, 1.7, 0, 7); } x.fill();
    for (const pass of [0, 1, 2]) {
      x.beginPath(); for (const [p, , , ruin, kind, name] of m.buildings) { const great = /church|chapel|cathedral|tower|monastery|train_station|public|palace|theatre/.test(kind || '') || /^(Igreja|Capela|Torre|Sé|Palácio|Teatro|Mosteiro)/.test(name || ''); if ((ruin ? 2 : great ? 1 : 0) !== pass || off(p)) continue; path(p, true); }
      x.fillStyle = ['#c8a985', '#a5644a', '#cdb793'][pass]; x.fill(); x.strokeStyle = INK; x.globalAlpha = 0.75; x.lineWidth = Math.max(0.18, px * 0.75); x.stroke(); x.globalAlpha = 1;
    }
    // the halls the story goes into were taken off the map to be built by hand: put them back
    x.beginPath(); for (const [id, [x1, x2, z1, z2]] of Object.entries(this.halls())) { const c = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([a, b]) => this.world.spot(id, a, 0, b)); c.forEach((v, i) => x[i ? 'lineTo' : 'moveTo'](v.x, v.z)); x.closePath(); }
    x.fillStyle = '#a5644a'; x.fill(); x.strokeStyle = INK; x.lineWidth = Math.max(0.25, px); x.stroke();
    // the bridge: two girders and what runs between them
    x.beginPath(); for (const s of [-4, 4]) { x.moveTo(...onDeck(-150, s)); x.lineTo(...onDeck(238, s)); } for (let z = -150; z < 238; z += 6) { x.moveTo(...onDeck(z, -4)); x.lineTo(...onDeck(z + 6, 4)); } x.lineWidth = Math.max(0.35, px); x.stroke();
  }

  // ------------------------------------------------------------- the sheet in her hands
  draw() {
    this._settle();
    const cv = this.cv, q = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight; if (cv.width !== Math.round(w * q) || cv.height !== Math.round(h * q)) { cv.width = Math.round(w * q); cv.height = Math.round(h * q); }
    const x = cv.getContext('2d'), k = this.k, b = this.box, X = (v) => (v - this.x) * k + w / 2, Z = (v) => (v - this.z) * k + h / 2, view = [this.x - w / 2 / k, this.z - h / 2 / k, this.x + w / 2 / k, this.z + h / 2 / k];
    x.setTransform(q, 0, 0, q, 0, 0); x.fillStyle = '#17130f'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
    const bx = X(b.x1), bz = Z(b.z1), bw = (b.x2 - b.x1) * k, bh = (b.z2 - b.z1) * k, m = 26; x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 34; x.fillStyle = PAPER; x.fillRect(bx - m, bz - m, bw + m * 2, bh + m * 2); x.shadowBlur = 0;
    x.save(); x.beginPath(); x.rect(bx, bz, bw, bh); x.clip();
    if (k * q > BASE * 1.15) { x.drawImage(this.ground, bx, bz, bw, bh); x.save(); x.translate(w / 2 - this.x * k, h / 2 - this.z * k); x.scale(k, k); this.shapes(x, 1 / k, view); x.restore(); } else x.drawImage(this.base, bx, bz, bw, bh);
    this.names(x, X, Z, w, h); x.restore(); this.pencil(x, X, Z);
    x.strokeStyle = INK; x.lineWidth = 1.2; x.strokeRect(bx, bz, bw, bh);
    // the folds, and the light that falls differently either side of each
    for (let i = 1; i < 6; i++) { const f = bx + bw * i / 6, g = x.createLinearGradient(f - 26, 0, f + 26, 0); g.addColorStop(0, 'rgba(60,40,15,0)'); g.addColorStop(0.48, `rgba(60,40,15,${i % 2 ? 0.2 : 0.07})`); g.addColorStop(0.5, 'rgba(255,248,225,0.42)'); g.addColorStop(0.56, 'rgba(255,248,225,0.10)'); g.addColorStop(1, 'rgba(60,40,15,0)'); x.fillStyle = g; x.fillRect(f - 26, bz - m, 52, bh + m * 2); }
    for (let i = 1; i < 6; i++) { const f = bz + bh * i / 6, g = x.createLinearGradient(0, f - 22, 0, f + 22); g.addColorStop(0, 'rgba(60,40,15,0)'); g.addColorStop(0.48, `rgba(60,40,15,${i % 2 ? 0.15 : 0.05})`); g.addColorStop(0.5, 'rgba(255,248,225,0.34)'); g.addColorStop(1, 'rgba(60,40,15,0)'); x.fillStyle = g; x.fillRect(bx - m, f - 22, bw + m * 2, 44); }
    const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.56); v.addColorStop(0, 'rgba(20,12,4,0)'); v.addColorStop(1, 'rgba(20,12,4,0.62)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
    this.scale(x, w, h);
  }

  names(x, X, Z, w, h) {
    const k = this.k, taken = [], free = (cx, cy, L, H, a) => { const r = [cx, cy, Math.abs(Math.cos(a)) * L / 2 + Math.abs(Math.sin(a)) * H / 2, Math.abs(Math.sin(a)) * L / 2 + Math.abs(Math.cos(a)) * H / 2]; if (r[0] + r[2] < 0 || r[0] - r[2] > w || r[1] + r[3] < 0 || r[1] - r[3] > h) return false; for (const t of taken) if (Math.abs(t[0] - r[0]) < t[2] + r[2] && Math.abs(t[1] - r[1]) < t[3] + r[3]) return false; taken.push(r); return true; };
    const write = (s, cx, cy, a, font, color, halo = 2.6, gap = 0) => { x.save(); x.translate(cx, cy); x.rotate(a); x.font = font; if ('letterSpacing' in x) x.letterSpacing = gap + 'px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = halo; x.strokeStyle = 'rgba(238,226,194,0.85)'; x.lineJoin = 'round'; if (halo) x.strokeText(s, 0, 0); x.fillStyle = color; x.fillText(s, 0, 0); x.restore(); };
    for (const [n, a, b, t] of QUARTERS) { const s = Math.max(15, Math.min(38, 17 * k + 6)); if (free(X(a), Z(b), n.length * s * 0.9, s, t)) write(n, X(a), Z(b), t, `${s}px ${SERIF}`, 'rgba(74,59,40,0.34)', 0, s * 0.28); }
    { const s = Math.max(20, Math.min(54, 26 * k)); write('Rio Douro', X(-40), Z(170), 0.02, `italic ${s}px ${SERIF}`, 'rgba(50,84,92,0.8)', 0, s * 0.3); }
    if (k > 0.75) for (const [id, n] of Object.entries(HALL_NAMES)) { const q = this.halls()[id], v = this.world.spot(id, (q[0] + q[1]) / 2, 0, (q[2] + q[3]) / 2), s = Math.min(16, 9 + k * 2.4); x.font = `italic ${s}px ${SERIF}`; const t = tr(n); if (free(X(v.x), Z(v.z), x.measureText(t).width + 8, s + 4, 0)) write(t, X(v.x), Z(v.z), 0, `italic ${s}px ${SERIF}`, '#3a1a10'); }
    if (k > 1.5) for (const [p, , , , kind, name] of this.map.buildings) { if (!name || !/^(Igreja|Capela|Torre|Palácio|Teatro|Mosteiro|Livraria|Café|Casa d)/.test(name) || name.length > 34) continue; let cx = 0, cz = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } cx /= p.length * 10; cz /= p.length * 10; const s = 11; x.font = `italic ${s}px ${SERIF}`; if (free(X(cx), Z(cz), x.measureText(name).width + 6, s + 4, 0)) write(name, X(cx), Z(cz), 0, `italic ${s}px ${SERIF}`, '#3a1a10', 2); }
    // each street's name once, along the longest straight run it has
    this.runs ||= (() => { const best = new Map(); for (const [p, , w10, name] of this.map.streets) { if (!name) continue; for (let i = 0; i + 3 < p.length; i += 2) { let j = i + 2; const ax = p[i] / 20, az = p[i + 1] / 20; let a0 = Math.atan2(p[i + 3] / 20 - az, p[i + 2] / 20 - ax); while (j + 3 < p.length && Math.abs(Math.atan2(Math.sin(Math.atan2(p[j + 3] - p[j + 1], p[j + 2] - p[j]) - a0), Math.cos(Math.atan2(p[j + 3] - p[j + 1], p[j + 2] - p[j]) - a0))) < 0.16) j += 2; const bx = p[j] / 20, bz = p[j + 1] / 20, L = Math.hypot(bx - ax, bz - az), was = best.get(name); if (!was || L > was.L) best.set(name, { name, L, x: (ax + bx) / 2, z: (az + bz) / 2, a: Math.atan2(bz - az, bx - ax), w: w10 / 10 }); } } return [...best.values()].sort((a, b) => b.L * b.w - a.L * a.w); })();
    const size = Math.max(9.5, Math.min(15, 7.5 + k * 2.6)); x.font = `${size}px ${SERIF}`;
    for (const r of this.runs) { const L = x.measureText(r.name).width; if (L > r.L * k * 1.45 + 26) continue; let a = r.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; if (free(X(r.x), Z(r.z), L + 8, size + 3, a)) write(r.name, X(r.x), Z(r.z), a, `${size}px ${SERIF}`, INK); }
  }

  // a line drawn by hand never goes quite where it was sent
  _ring(x, cx, cy, r, seed) { x.beginPath(); for (let i = 0; i <= 34; i++) { const a = i / 34 * 6.9 + seed, q = r * (1 + Math.sin(a * 2.3 + seed) * 0.06 + i * 0.0016); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q * 1.12, cy + Math.sin(a) * q); } x.stroke(); }

  pencil(x, X, Z) {
    const { story, player, world } = this, p = player.position, T = this.trail; x.lineCap = x.lineJoin = 'round';
    if (T.length > 3) { x.strokeStyle = 'rgba(47,52,64,0.62)'; x.lineWidth = 1.7; x.setLineDash([]); x.beginPath(); for (let i = 0; i < T.length; i += 2) { const far = i && Math.hypot(T[i] - T[i - 2], T[i + 1] - T[i - 1]) > 40; x[i && !far ? 'lineTo' : 'moveTo'](X(T[i]) + Math.sin(i * 1.7) * 0.8, Z(T[i + 1]) + Math.cos(i * 1.3) * 0.8); } x.stroke(); }
    const said = [];
    for (const [i, n] of NOTES.entries()) {
      if (story.stage < n.from) continue; const v = n.w ||= Array.isArray(n.at) ? { x: n.at[0], z: n.at[1] } : place(world, n.at), a = X(v.x), b = Z(v.z); x.strokeStyle = x.fillStyle = PENCIL; x.lineWidth = 1.9;
      if (n.sign === 'cross') { x.beginPath(); x.moveTo(a - 6, b - 6); x.lineTo(a + 6, b + 7); x.moveTo(a + 7, b - 6); x.lineTo(a - 6, b + 6); x.stroke(); } else if (n.sign === 'ring') this._ring(x, a, b, 15, i); else if (n.sign === 'strike') { x.beginPath(); for (const s of [-1, 1]) { x.moveTo(a - 15, b + s * 4 - 3); x.lineTo(a + 15, b + s * 4 + 4); } x.stroke(); } else { x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); }
      const s = 17; x.font = `${s}px ${HAND}`; const right = n.dx < 0 || (a + n.dx + 230 > X(this.box.x2) && a > X(this.box.x1) + 260) ? 'right' : 'left', word = tr(n.text);       const wide = x.measureText(word).width, tx0 = a + (right === 'right' ? -Math.abs(n.dx) : n.dx), cx = tx0 + (right === 'right' ? -wide : wide) / 2; let ty = b + n.dy;
      for (let t = 0; t < 6 && said.some(([q, r, l]) => Math.abs(q - cx) < (l + wide) / 2 + 6 && Math.abs(r - ty) < 19); t++) ty += 20 * (n.dy < 0 ? -1 : 1);      // nothing written over anything else
      said.push([cx, ty, wide]); x.save(); x.translate(tx0, ty); x.rotate(-0.045 + (i % 3) * 0.02); x.font = `${s}px ${HAND}`; x.textAlign = right; x.textBaseline = 'middle'; x.lineWidth = 4; x.strokeStyle = 'rgba(232,218,184,0.86)'; x.strokeText(word, 0, 0); x.fillText(word, 0, 0); x.restore();
    }
    const g = story.goal; if (g) {
      const way = story.guide.ways.aim(g.x, g.z).path(p.x, p.z), far = Math.hypot(g.x - p.x, g.z - p.z); x.strokeStyle = RED; x.lineWidth = 2.6; x.globalAlpha = 0.85; if (way.length > 1 && far > 30) { x.setLineDash([9, 7]); x.beginPath(); x.moveTo(X(p.x), Z(p.z)); way.forEach(([a, b], i) => x.lineTo(X(a) + Math.sin(i * 2.1), Z(b) + Math.cos(i * 1.9))); x.lineTo(X(g.x), Z(g.z)); x.stroke(); x.setLineDash([]); }
      x.globalAlpha = 1; this._ring(x, X(g.x), Z(g.z), 19, 2.4); this._ring(x, X(g.x), Z(g.z), 21, 4.1);
    }
    // you are here
    x.save(); x.translate(X(p.x), Z(p.z)); x.rotate(-player.yaw); x.fillStyle = RED; x.strokeStyle = 'rgba(244,234,208,0.95)'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 5.5); x.lineTo(-10, 11); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  scale(x, w, h) {
    const k = this.k, step = [25, 50, 100, 200, 400].find((v) => v * k > 70) || 400, L = step * k, X0 = 46, Y0 = h - 92;
    x.save(); x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = 5; x.fillStyle = x.strokeStyle = '#e6ddc8'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(X0, Y0 - 5); x.lineTo(X0, Y0); x.lineTo(X0 + L, Y0); x.lineTo(X0 + L, Y0 - 5); x.stroke(); x.font = `12px ${SERIF}`; x.textBaseline = 'bottom'; x.fillText(`${step} m`, X0, Y0 - 8);
    const cx = w - 62, cy = h - 98; x.translate(cx, cy); x.beginPath(); x.moveTo(0, -24); x.lineTo(6, 0); x.lineTo(-6, 0); x.closePath(); x.fill(); x.beginPath(); x.moveTo(0, 24); x.lineTo(6, 0); x.lineTo(-6, 0); x.closePath(); x.stroke(); x.textAlign = 'center'; x.font = `italic 15px ${SERIF}`; x.fillText('N', 0, -28); x.restore();
  }
}
