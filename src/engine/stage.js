// CINZA engine — sorting the scene for the passes that draw it.
//
// Shadows, occlusion and motion only care about shape, so they never see the city's thirty
// materials: they see one plain copy of it, cut into large blocks. People and props that
// move are drawn as themselves everywhere.
import * as THREE from 'three';
import { LAYER } from './shadows.js';

const CELL = 88;

export function stage(scene) {
  scene.updateMatrixWorld(true);
  const moving = (o) => {
    for (let p = o; p && p !== scene; p = p.parent) {
      if (p.userData.dynamic && !p.userData.baked) return true;
      if (p.parent === scene && !p.userData.city) return true;       // came after the city was built
    }
    return false;
  };
  const blocks = new Map(), still = [], drop = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  scene.traverse((o) => {
    if (o.isSprite || o.isPoints) { o.layers.mask = 1; return; }
    if (!o.isMesh || o.userData.own) return;                     // the streets look after themselves
    if (o.layers.mask & (1 << LAYER.HAND)) return;
    if (o.userData.bakedAway) { drop.push(o); return; }
    if (!o.visible && !moving(o)) return;
    if (moving(o)) { o.layers.enable(LAYER.MOVING); return; }
    const m = o.material;
    still.push(o);
    const plain = !m.transparent && !m.alphaTest && m.side === THREE.FrontSide && !o.isInstancedMesh;
    if (!plain) { if (!m.transparent) o.layers.enable(o.castShadow ? LAYER.CITY : LAYER.FLAT); return; }
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, W = o.matrixWorld;
    nm.getNormalMatrix(W);
    const flip = W.determinant() < 0;
    g.computeBoundingSphere(); v.copy(g.boundingSphere.center).applyMatrix4(W);
    const key = `${o.castShadow ? 1 : 0}|${Math.floor(v.x / CELL)}|${Math.floor(v.z / CELL)}`;
    let b = blocks.get(key);
    if (!b) blocks.set(key, b = { cast: o.castShadow, p: [], n: [], i: [] });
    const base = b.p.length / 3;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(W); b.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z);
    }
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const a = base + (I ? I.getX(i) : i), c = base + (I ? I.getX(i + 1) : i + 1), d = base + (I ? I.getX(i + 2) : i + 2);
      if (flip) b.i.push(a, d, c); else b.i.push(a, c, d);
    }
    o.castShadow = false;
  });

  const city = new THREE.Group();
  const shape = new THREE.MeshBasicNodeMaterial({ fog: false });
  shape.name = 'city shape';
  for (const b of blocks.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setIndex(b.i);
    const m = new THREE.Mesh(g, shape);
    m.castShadow = b.cast;
    m.layers.set(b.cast ? LAYER.CITY : LAYER.FLAT);
    city.add(m);
  }
  // what has been merged into something else has no reason to be walked every pass
  for (const o of drop) o.removeFromParent();
  for (const o of still) { const w = o.matrixWorld.clone(); city.add(o); o.matrixAutoUpdate = false; o.matrix.copy(w); o.matrixWorld.copy(w); }
  city.traverse((o) => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
  city.userData.dynamic = true;
  scene.add(city);
  // empty groups left behind by the bake
  for (let again = true; again;) {
    again = false;
    for (const c of [...scene.children]) if (c.isGroup && c !== city && c.children.length === 0 && !c.userData.dynamic) { scene.remove(c); again = true; }
  }
  // anything thrown, dropped or lit from here on casts and moves
  const add = scene.add.bind(scene);
  scene.add = (...objs) => {
    for (const ob of objs) ob.traverse?.((o) => { if (o.isMesh && !(o.layers.mask & (1 << LAYER.HAND))) o.layers.enable(LAYER.MOVING); });
    return add(...objs);
  };
  return { blocks: blocks.size, still: still.length, dropped: drop.length };
}
