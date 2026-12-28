// CINZA — the cars nobody came back for. Three bodies (bodywork.js), each drawn wherever one of them stands. What the
// saloon was in this city, as often as not, was a taxi: black, with a green roof.
import * as THREE from 'three';
import { track, BASE } from '../engine/assets.js';
import { coachwork, windscreen } from '../engine/materials.js';
import { LAYER } from '../engine/shadows.js';
import { bodywork, STYLES } from './bodywork.js';
import { Herd } from './herd.js';

let RIM = null;
export async function loadCars() {
  const [list, b] = await Promise.all([track(fetch(`${BASE}cars/cars.json`).then((r) => r.json())), track(fetch(`${BASE}cars/rim.bin`).then((r) => r.arrayBuffer()))]);
  RIM = list.rim.lods.map((l) => ({ pos: new Float32Array(b, l.from, l.verts * 3), nor: new Float32Array(b, l.from + l.verts * 12, l.verts * 3), uv: new Float32Array(b, l.from + l.verts * 24, l.verts * 2), ind: new Uint32Array(b, l.from + l.verts * 32, l.indices) }));
}

// Until 1992 a Portuguese plate was silver letters on black, the letters first; after that black on white, letters last.
function plates() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 9 * 64; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
  ['PT-41-07', 'NS-88-16', 'EM-23-90', 'RQ-05-52', 'UL-67-34', '14-82-AX', '73-19-CF', '50-36-BJ'].forEach((t, i) => { const old = i < 5; x.fillStyle = old ? '#17171a' : '#d9d7cc'; x.fillRect(0, i * 64, 256, 64); if (!old) { x.fillStyle = '#25458c'; x.fillRect(0, i * 64, 24, 64); } x.strokeStyle = old ? '#8d8c86' : '#33332f'; x.lineWidth = 3; x.strokeRect(3, i * 64 + 3, 250, 58); x.fillStyle = old ? '#c9c8c0' : '#1c1c1c'; x.font = '700 46px "Arial Narrow", Arial, sans-serif'; x.fillText(t, old ? 128 : 138, i * 64 + 35, 220); });
  x.fillStyle = '#d8cf9e'; x.fillRect(0, 512, 256, 64); x.fillStyle = '#1b1b1a'; x.font = '700 50px Arial, sans-serif'; x.fillText('TÁXI', 128, 547, 200); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const roll = (x, z, k) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, _e = new THREE.Euler(), _c = new THREE.Color();
export class Fleet {
  constructor() { this.list = []; this.herd = new Herd(); }

  park(x, y, z, yaw, { color, burnt = false, pitch = 0, roll: tip = 0 } = {}) {
    const k = roll(x, z, 1), style = k < 0.42 ? 'hatch' : k < 0.66 ? 'tall' : 'saloon', taxi = !burnt && style === 'saloon' && roll(x, z, 2) < 0.42; _c.set(taxi ? '#1b1b1d' : color || '#8a8f86');
    // one that burned stands on its rims
    this.list.push({ style, burnt, p: new THREE.Vector3(x, y - (burnt ? 0.10 : 0.004), z), q: new THREE.Quaternion().setFromEuler(_e.set(tip, yaw, pitch, 'YZX')), s: 1, r: 2.1, mid: new THREE.Vector3(x, y + 0.7, z), dye: [_c.r, _c.g, _c.b, (burnt ? 1 : taxi ? 2 : 0) + roll(x, z, 3) * 0.98] });
  }

  build(scene, batched) {
    if (!this.list.length) return; const paint = coachwork(plates()), glass = windscreen(), shape = { position: ['pos', 3], normal: ['nor', 3], look: ['look', 4], uv: ['uv', 2] };
    for (const style of Object.keys(STYLES)) {
      const all = this.list.filter((o) => o.style === style), lods = [0, 1, 2].map((l) => bodywork(style, l, RIM)); if (!all.length) continue;
      for (const [part, list, mat, reach] of [['body', all, paint, [15, 46, 460]], ['glass', all.filter((o) => !o.burnt), glass, [15, 46, 190]]]) {
        if (!list.length) continue; const m = this.herd.mesh(lods.map((l) => l[part]), shape, list, { dye: [new Float32Array(list.flatMap((o) => o.dye)), 4] }, reach, mat, batched, 1); m.name = `${style}, ${part}`; m.userData.own = m.userData.city = m.userData.baked = true; m.receiveShadow = true;
        if (part === 'body') { m.castShadow = true; m.layers.enable(LAYER.CITY); } m.renderOrder = part === 'body' ? 3 : 6; scene.add(m);
      }
    }
  }

  sort(p) { this.herd.sort(p); }
}
