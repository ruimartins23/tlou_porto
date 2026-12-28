// CINZA engine — stamps. Two hundred lamps are one lamp and two hundred places to put it: a shape there are many of is
// kept once, and where each of them stands, how it is turned and how big it is goes beside it as three rows of four
// numbers. Any material can be stamped, for the point is put in its place before the material hears of it.
import * as THREE from 'three';
import { Fn, attribute, vec3, vec4, dot, normalize, positionLocal, positionPrevious, normalLocal } from 'three/tsl';

const place = Fn((builder) => {
  const [a, b, c] = ['row0', 'row1', 'row2'].map((k) => attribute(k, 'vec4').toVar()), P = vec4(positionLocal, 1).toVar();
  positionLocal.assign(vec3(dot(a, P), dot(b, P), dot(c, P)));
  // stretched one way, a slope leans the other
  const N = normalLocal.div(a.xyz.mul(a.xyz).add(b.xyz.mul(b.xyz)).add(c.xyz.mul(c.xyz))).toVar();
  normalLocal.assign(normalize(vec3(dot(a.xyz, N), dot(b.xyz, N), dot(c.xyz, N))));
  if (builder.needsPreviousData()) positionPrevious.assign(positionLocal);          // it was there before, too
}, 'void');

const { setupPosition } = THREE.NodeMaterial.prototype;
THREE.NodeMaterial.prototype.setupPosition = function (builder) { if (builder.geometry.attributes.row0) place(); return setupPosition.call(this, builder); };

// Worth it for a shape of some size that is there more than once. What takes its pattern from where a point is on the
// thing itself, and not in the world, has always been told the world: that has to be written out as before.
export const stampable = (o, uses) => {
  const m = o.material, { position: P, color: C } = o.geometry.attributes;
  return uses > 1 && P.count >= 500 && !m.transparent && !m.alphaTest && m.side === THREE.FrontSide && !m.userData.local && !o.children.length && !o.renderOrder && (!C || !!o.geometry.userData.dye);
};

const SQUARE = 48, _v = new THREE.Vector3();

// `list`: meshes to stamp. Gives back the lists they are all drawn from, and what to draw: for each material, and once
// more for all that throws a shadow and all that does not, the stretches of it that lie in one square of streets.
export function stamps(list) {
  const moulds = new Map(), lit = new Map(), plain = [[], []]; let nv = 0, ni = 0;
  for (const o of list) { const g = o.geometry, P = g.attributes.position; if (moulds.has(P)) continue; const n = (g.index || P).count; g.boundingBox || g.computeBoundingBox(); moulds.set(P, { g, base: nv, from: ni, n, id: moulds.size }); nv += P.count; ni += n; }
  const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), ix = new Uint32Array(ni);
  for (const { g, base, from, n: count } of moulds.values()) {
    const { position: P, normal: N, uv: U } = g.attributes, I = g.index;
    for (let i = 0; i < P.count; i++) { const k = base + i; p[k * 3] = P.getX(i); p[k * 3 + 1] = P.getY(i); p[k * 3 + 2] = P.getZ(i); n[k * 3] = N.getX(i); n[k * 3 + 1] = N.getY(i); n[k * 3 + 2] = N.getZ(i); uv[k * 2] = U.getX(i); uv[k * 2 + 1] = U.getY(i); }
    for (let i = 0; i < count; i++) ix[from + i] = I ? I.getX(i) : i;
  }
  const at = list.map((o) => { const M = moulds.get(o.geometry.attributes.position), W = o.matrixWorld, box = M.g.boundingBox.clone().applyMatrix4(W), c = box.getCenter(_v); return { o, M, box, key: `${o.material.uuid}|${o.receiveShadow}|${!!o.geometry.userData.dye}|${M.id}|${o.castShadow}|${Math.floor(c.x / SQUARE)}|${Math.floor(c.z / SQUARE)}` }; }).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const row = [0, 1, 2].map(() => new Float32Array(at.length * 4)), dye = new Float32Array(at.length * 3).fill(1); let run = null;
  at.forEach(({ o, M, box, key }, i) => {
    const e = o.matrixWorld.elements; for (let r = 0; r < 3; r++) row[r].set([e[r], e[4 + r], e[8 + r], e[12 + r]], i * 4); if (o.geometry.userData.dye) dye.set(o.geometry.userData.dye, i * 3);
    if (run?.key !== key) {
      run = { key, box: box.clone(), count: M.n, from: M.from, base: M.base, first: i, many: 0, far: 0 }; plain[o.castShadow ? 0 : 1].push(run);
      const id = `${o.material.uuid}|${o.receiveShadow}|${!!o.geometry.userData.dye}`; let q = lit.get(id); if (!q) lit.set(id, q = { m: o.material, recv: o.receiveShadow, dyed: !!o.geometry.userData.dye, items: [] }); q.items.push(run);
    }
    run.many++; run.box.union(box); run.reach = Math.max(run.reach || 0, o.userData.reach || Infinity);
  });
  for (const q of lit.values()) for (const it of q.items) it.far = it.reach < Infinity ? it.reach + it.box.getSize(_v).length() / 2 : 0;
  const attr = (a, s) => new THREE.BufferAttribute(a, s), each = (a, s) => new THREE.InstancedBufferAttribute(a, s), rows = Object.fromEntries(row.map((a, r) => ['row' + r, each(a, 4)]));
  return { shape: { position: attr(p, 3), normal: attr(n, 3), ...rows }, uv: attr(uv, 2), dye: each(dye, 3), index: attr(ix, 1), lit: [...lit.values()], plain, told: { moulds: moulds.size, points: nv, placed: at.length, draws: plain[0].length + plain[1].length } };
}
