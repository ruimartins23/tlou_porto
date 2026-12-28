// CINZA engine — sorting the scene for the passes that draw it.
//
// Shadows, occlusion and motion only care about shape, so they never see the city's thirty
// materials: they see one plain copy of it, cut into large blocks. People and props that
// move are drawn as themselves everywhere.
//
// Where the graphics card can take a list of draws, everything that stands still goes into
// one set of buffers: a draw for each material, one for the plain copy, and each camera's own
// list of what it sees. Two thousand pieces cost more to go through, seven times a frame,
// than they did to draw.
import * as THREE from 'three';
import { LAYER } from './shadows.js';
import { Batch } from '../city/batch.js';
import { stamps } from './stamp.js';

const CELL = 88;

export function stage(scene, { batched = false } = {}) {
  scene.updateMatrixWorld(true);
  const moving = (o) => {
    for (let p = o; p && p !== scene; p = p.parent) {
      if (p.userData.dynamic && !p.userData.baked) return true;
      if (p.parent === scene && !p.userData.city) return true;       // came after the city was built
    }
    return false;
  };
  const blocks = new Map(), still = [], drop = [], pool = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  scene.traverse((o) => {
    if (o.isSprite || o.isPoints) { o.layers.mask = 1; return; }
    if (!o.isMesh || o.userData.own) return;                     // the streets look after themselves
    if (o.layers.mask & (1 << LAYER.HAND)) return;
    if (o.userData.bakedAway) { drop.push(o); return; }
    if (!o.visible && !moving(o)) return;
    if (moving(o)) { o.layers.enable(LAYER.MOVING); return; }
    const m = o.material;
    const plain = !m.transparent && !m.alphaTest && m.side === THREE.FrontSide && !o.isInstancedMesh;
    if (batched && plain && !Array.isArray(m) && !o.children.length && o.geometry.attributes.uv && !o.renderOrder) { pool.push(o); return; }
    still.push(o);
    if (!plain) { if (!m.transparent) o.layers.enable(o.castShadow ? LAYER.CITY : LAYER.FLAT); return; }
    const g = o.geometry, W = o.matrixWorld;
    g.computeBoundingSphere(); v.copy(g.boundingSphere.center).applyMatrix4(W);
    const key = `${o.castShadow ? 1 : 0}|${Math.floor(v.x / CELL)}|${Math.floor(v.z / CELL)}`;
    let b = blocks.get(key);
    if (!b) blocks.set(key, b = { cast: o.castShadow, of: [], nv: 0, ni: 0 });
    b.of.push(o); b.nv += g.attributes.position.count; b.ni += (g.index || g.attributes.position).count;
    o.castShadow = false;
  });

  const city = new THREE.Group();
  const shape = new THREE.MeshBasicNodeMaterial({ fog: false });
  shape.name = 'city shape';
  for (const b of blocks.values()) {
    const p = new Float32Array(b.nv * 3), n = new Float32Array(b.nv * 3), ix = new Uint32Array(b.ni); let at = 0, k = 0;
    for (const o of b.of) {
      const { position: P, normal: N } = o.geometry.attributes, I = o.geometry.index, W = o.matrixWorld, flip = W.determinant() < 0, base = at;
      nm.getNormalMatrix(W);
      for (let i = 0; i < P.count; i++, at++) { v.fromBufferAttribute(P, i).applyMatrix4(W).toArray(p, at * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(n, at * 3); }
      for (let i = 0, c = (I || P).count; i < c; i += 3) for (const j of flip ? [0, 2, 1] : [0, 1, 2]) ix[k++] = base + (I ? I.getX(i + j) : i + j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    const m = new THREE.Mesh(g, shape);
    m.castShadow = b.cast;
    m.layers.set(b.cast ? LAYER.CITY : LAYER.FLAT);
    city.add(m);
  }
  const batch = pool.length ? gather(pool, shape, city) : null; if (batch) drop.push(...pool);
  // what has been merged into something else has no reason to be walked every pass
  for (const o of drop) o.removeFromParent();
  for (const o of still) { const w = o.matrixWorld.clone(); city.add(o); o.matrixAutoUpdate = false; o.matrix.copy(w); o.matrixWorld.copy(w); }
  city.traverse((o) => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
  city.userData.dynamic = city.userData.standing = true;
  scene.add(city);
  // empty groups left behind by the bake
  for (let again = true; again;) {
    again = false;
    for (const c of [...scene.children]) if (c.isGroup && c !== city && c.children.length === 0 && !c.userData.dynamic) { scene.remove(c); again = true; }
  }
  // anything thrown, dropped or lit from here on casts and moves
  const told = { batch, blocks: blocks.size, still: still.length, dropped: drop.length }; blocks.clear(); still.length = drop.length = pool.length = 0;      // whatever is added later remembers this place, and all that is left in it
  const add = scene.add.bind(scene);
  scene.add = (...objs) => {
    for (const ob of objs) ob.traverse?.((o) => { if (o.isMesh && !(o.layers.mask & (1 << LAYER.HAND))) o.layers.enable(LAYER.MOVING); });
    return add(...objs);
  };
  return told;
}

// All of `pool`, drawn by material and, once more, plain. What there are many of is kept once and stamped; the rest is
// written out in one set of buffers, in world space.
function gather(all, shape, city) {
  const batch = new Batch(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), pool = all.filter((o) => !o.userData.stamp), many = all.filter((o) => o.userData.stamp);
  const put = (o, name) => { o.name = name; o.userData.own = o.userData.baked = true; city.add(o); return o; }, bare = (o, flat) => { o.castShadow = !flat; o.layers.set(flat ? LAYER.FLAT : LAYER.CITY); };
  if (many.length) {
    const S = batch.stamps = stamps(many);
    for (const q of S.lit) put(batch.ranges({ ...S.shape, uv: S.uv, color: q.dyed ? S.dye : null }, S.index, q.items, q.m), 'stamps').receiveShadow = q.recv;
    S.plain.forEach((items, flat) => { if (items.length) bare(put(batch.ranges(S.shape, S.index, items, shape), 'stamps, plain'), flat); }); batch.stamps = S.told;
  }
  // the painted ones first, so that only they need room for colours
  pool.sort((a, b) => !!b.geometry.attributes.color - !!a.geometry.attributes.color);
  let nv = 0, nc = 0, ni = 0; for (const { geometry: g } of pool) { nv += g.attributes.position.count; if (g.attributes.color) nc += g.attributes.position.count; ni += (g.index || g.attributes.position).count; }
  const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nc * 3), ix = new Uint32Array(ni), kinds = new Map(), plain = [[], []]; let i = 0, k = 0;
  for (const o of pool) {
    const g = o.geometry, { position: P, normal: N, uv: U, color: C } = g.attributes, I = g.index, W = o.matrixWorld, flip = W.determinant() < 0, base = i, from = k; nm.getNormalMatrix(W);
    if (!g.boundingSphere) g.computeBoundingSphere();
    for (let j = 0; j < P.count; j++, i++) {
      v.fromBufferAttribute(P, j).applyMatrix4(W).toArray(p, i * 3); v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize().toArray(n, i * 3);
      uv[i * 2] = U.getX(j); uv[i * 2 + 1] = U.getY(j); if (C) { col[i * 3] = C.getX(j); col[i * 3 + 1] = C.getY(j); col[i * 3 + 2] = C.getZ(j); }
    }
    for (let j = 0, c = (I || P).count; j + 2 < c; j += 3) for (const q of flip ? [0, 2, 1] : [0, 1, 2]) ix[k++] = base + (I ? I.getX(j + q) : j + q);
    // how far off it is still worth drawing: what the bake says of its small things, or its own size
    const size = g.boundingSphere.radius * W.getMaxScaleOnAxis(), far = o.userData.reach ? o.userData.reach + size : !o.userData.baked && size < 1.6 ? Math.min(95, 26 + size * 55) : 0;
    const it = { box: Batch.box(p, base * 3, i * 3), from, count: k - from, far }, id = `${o.material.uuid}|${o.receiveShadow}|${!!C}`;
    let q = kinds.get(id); if (!q) kinds.set(id, q = { m: o.material, recv: o.receiveShadow, painted: !!C, items: [] }); q.items.push(it); plain[o.castShadow ? 0 : 1].push(it);
  }
  const attr = (a, s) => new THREE.BufferAttribute(a, s), position = attr(p, 3), normal = attr(n, 3), uvs = attr(uv, 2), color = nc ? attr(col, 3) : null, index = attr(ix, 1);
  for (const q of kinds.values()) put(batch.ranges({ position, normal, uv: uvs, color: q.painted ? color : null }, index, q.items, q.m), 'scenery').receiveShadow = q.recv;
  plain.forEach((items, flat) => { if (!items.length) return; bare(put(batch.ranges({ position, normal }, index, items, shape), 'scenery, plain'), flat); });
  return batch;
}
