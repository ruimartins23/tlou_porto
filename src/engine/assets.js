// CINZA engine — loading. Everything the first frame needs, fetched side by side, with one
// progress number for the title screen.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { pressed } from './press.js';
import { once } from './thrift.js';

export const BASE = import.meta.env.BASE_URL || '/';
const texCache = new Map();
let total = 0, done = 0, onProgress = null;

export const track = (p) => {
  total++;
  return p.finally(() => { done++; onProgress?.(done / total); });
};
export const setProgress = (fn) => { onProgress = fn; };

let anisotropy = 8, press = null;
export const setAnisotropy = (n) => { anisotropy = n; };
export const usePress = (p) => { press = p.able ? p : null; pressed.on = !!press; };

// Unpacked, a picture is thirty times the size of its file, so no more than four lie open at a time. Each goes to the
// card, is made smaller there, and is let go. One after the other: what one was carried over in will carry the next.
const waiting = []; let open = 0, hand = Promise.resolve();
const next = () => { while (open < 4 && waiting.length) { open++; waiting.shift()().finally(() => { open--; next(); }); } if (!open && press) setTimeout(() => { if (!open) press?.rest(); }, 500); };
const unpack = (url, how, use) => new Promise((ok, no) => {
  const file = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`missing ${url}`)))); file.catch(() => {});
  waiting.push(async () => { try { const b = await createImageBitmap(await file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...how }), big = b.width * b.height > 1e6, mine = hand.then(() => use(b)); hand = mine.then(() => (big ? press?.settled() : null), () => {}); ok(await mine); } catch (e) { no(e); } }); next();
});

// One drawn here, a sign or a painted wall: the same, if it is of any size. And when everything has come in, no more.
export const drawn = (t) => { const c = t.image, srgb = t.colorSpace === THREE.SRGBColorSpace; return press && (srgb || t.userData.ink) && c.width * c.height >= 1 << 17 && !(c.width % 4 || c.height % 4) ? press.take(c, { srgb, flip: t.flipY }) : null; };
export const putAway = () => { press?.rest(); press = null; };

// How each is made smaller (src/engine/press.js). Woven cloth and the wheels of cars are left as they are: they hold
// three things that have nothing to do with one another, and they are small. A relief goes as two numbers and the third
// is worked out from them, but for people, whose sheet also says which way the hair runs, and for rocks, where a grain
// can face away from the stone it is on: those go as a colour.
const kindOf = (name, srgb) => (srgb || /_d$|^(people|crags)\/.*_n$|^props\/.*_a$/.test(name) ? 'colour' : /^cars\//.test(name) ? null : /_n$/.test(name) ? 'relief' : /_a$/.test(name) ? 'pair' : null);

// A tiling scan map, or an atlas (its name has a slash in it). Returned at once, filled when it arrives.
export function tex(name, srgb = false) {
  const key = name + (srgb ? '|s' : '');
  let t = texCache.get(key);
  if (t) return t.texture;
  const texture = new THREE.Texture(), atlas = name.includes('/'), kind = kindOf(name, srgb);
  texture.flipY = false; if (!atlas) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = anisotropy;
  const ready = unpack(`${BASE}${atlas ? '' : 'tex/'}${name}.webp`, { imageOrientation: atlas ? 'none' : 'flipY' }, (bitmap) => {      // an atlas is laid out from its top left
    const size = { width: bitmap.width, height: bitmap.height };
    if (press && kind && !(size.width % 4 || size.height % 4)) { texture.userData.card = press.take(bitmap, { kind, srgb }); texture.image = size; bitmap.close(); }
    else { texture.image = bitmap; texture.onUpdate = () => { texture.onUpdate = null; texture.image = size; bitmap.close(); }; }
    texture.needsUpdate = true;
  });
  texCache.set(key, { texture, ready: track(ready) });
  return texture;
}

// Several scans in one texture, so one material can choose between them pixel by pixel.
// `fine`: the size of the colour and relief; how rough and how shaded a thing is needs less.
export function stackOf(names, fine = 1024) {
  return Promise.all([['d', 'colour', true], ['n', 'relief', false], ['a', 'pair', false]].map(async ([k, kind, srgb]) => {
    const size = k === 'a' ? 1024 : fine, many = names.length, t = new THREE.DataArrayTexture(press ? null : new Uint8Array(size * size * 4 * many), size, size, many), into = press?.sheet(size, size, many, kind, srgb);
    t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.generateMipmaps = true;
    await Promise.all(names.map((n, layer) => track(unpack(`${BASE}tex/${n}_${k}.webp`, { imageOrientation: 'flipY', resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' }, (bitmap) => {
      if (press) press.take(bitmap, { kind, srgb, into, layer });
      else { const x = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true }); x.drawImage(bitmap, 0, 0); t.image.data.set(x.getImageData(0, 0, size, size).data, size * size * 4 * layer); }
      bitmap.close();
    }))));
    if (into) t.userData.card = into; t.needsUpdate = true; return t;
  }));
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
  const r = { sky: once(make(false)), env: once(make(true)) };
  src.dispose();
  return r;
}
