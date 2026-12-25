// CINZA engine — loading. Everything the first frame needs, fetched side by side, with one
// progress number for the title screen.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export const BASE = import.meta.env.BASE_URL || '/';
const texCache = new Map();
let total = 0, done = 0, onProgress = null;

export const track = (p) => {
  total++;
  return p.finally(() => { done++; onProgress?.(done / total); });
};
export const setProgress = (fn) => { onProgress = fn; };

const loader = new THREE.TextureLoader();
let anisotropy = 8;
export const setAnisotropy = (n) => { anisotropy = n; };

// A tiling scan map. Returned at once, filled when it arrives.
export function tex(name, srgb = false) {
  const key = name + (srgb ? '|s' : '');
  let t = texCache.get(key);
  if (t) return t.texture;
  let ok, no;
  const ready = new Promise((a, b) => { ok = a; no = b; });
  const texture = loader.load(`${BASE}${name.includes('/') ? '' : 'tex/'}${name}.webp`, ok, undefined, () => no(new Error(`missing ${name}`)));
  if (name.includes('/')) texture.flipY = false;            // an atlas, laid out from its top left
  else texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = anisotropy;
  t = { texture, ready: track(ready) };
  texCache.set(key, t);
  return texture;
}

export const texturesReady = () => Promise.all([...texCache.values()].map((t) => t.ready));

// The sky capture, turned so its sun sits where the city's sun is. The half below the
// horizon becomes the ground the city stands on: it is what walls and eaves are lit by
// from underneath, and a bright sky down there would light every ceiling.
export async function loadSky(sunAzimuth, { cap = 14, ground = [0.105, 0.092, 0.076] } = {}) {
  const src = await track(new HDRLoader().setDataType(THREE.FloatType).loadAsync(`${BASE}sky.hdr`));
  const { data, width: W, height: H } = src.image;
  const SUN_U = 0.6128;
  const u = sunAzimuth / (Math.PI * 2) + 0.5;
  const roll = Math.round((u - SUN_U) * W);
  const make = (withGround) => {
    const out = new Uint16Array(W * H * 4), h = THREE.DataUtils.toHalfFloat, one = h(1);
    for (let y = 0; y < H; y++) {
      const elev = (0.5 - (y + 0.5) / H) * Math.PI;
      const k = withGround ? THREE.MathUtils.smoothstep(-elev, -0.01, 0.09) : 0;
      for (let x = 0; x < W; x++) {
        const i = (y * W + ((x - roll) % W + W) % W) * 4, o = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) out[o + c] = h(Math.min(cap, data[i + c]) * (1 - k) + ground[c] * k);
        out[o + 3] = one;
      }
    }
    const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.LinearSRGBColorSpace;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    t.flipY = src.flipY;
    t.needsUpdate = true;
    return t;
  };
  const r = { sky: make(false), env: make(true) };
  src.dispose();
  return r;
}
