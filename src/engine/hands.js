// CINZA engine — the player's own hands, close enough to count the knuckles.
//
// Each hand is handed over in one frame whichever side it is: fingers forward (-z), thumb
// up (+y), palm facing in, origin where a held thing touches the palm.
import * as THREE from 'three';
import { texture, normalMap, vec2, vec3, uv, step, float, mix, smoothstep, positionGeometry } from 'three/tsl';
import { NOISE } from './materials.js';
import { tex, track, BASE } from './assets.js';

let DATA = null, MAT = null;

export async function loadHands() {
  const [list, buf] = await Promise.all([track(fetch(`${BASE}people/people.json`).then((r) => r.json())), track(fetch(`${BASE}people/hands.bin`).then((r) => r.arrayBuffer()))]);
  const { verts: n, indices, bones } = list.hands, f = (at, k) => new Float32Array(buf, at * n * 4, n * k);
  DATA = { bones, pos: f(0, 3), nor: f(3, 3), uv: f(6, 2), sw: f(8, 4), ind: new Uint16Array(buf, n * 48, indices), si: new Uint8Array(buf, n * 48 + indices * 2, n * 4) };
}

function material() {
  if (MAT) return MAT;
  const m = MAT = new THREE.MeshStandardNodeMaterial();
  const D = texture(tex('people/hands_d', true)).rgb, sleeve = step(0.5, uv().x);
  const n = texture(NOISE, positionGeometry.xy.div(0.11)), fine = texture(NOISE, positionGeometry.zy.div(0.035));
  // eight years of brick dust and river mud, worst in the creases
  const dirt = smoothstep(0.36, 0.7, n.r.mul(0.6).add(fine.g.mul(0.4)));
  m.colorNode = mix(mix(D.mul(vec3(0.60, 0.50, 0.43)), vec3(0.060, 0.044, 0.032), dirt.mul(0.62).add(0.12)), mix(D.mul(0.95), vec3(0.075, 0.062, 0.046), dirt.mul(0.5)), sleeve);
  m.roughnessNode = mix(float(0.52).add(dirt.mul(0.25)), float(0.93), sleeve);
  m.normalNode = normalMap(texture(tex('people/hands_n')), vec2(1, 1));
  m.side = THREE.DoubleSide;
  return m;
}

export class Hand {
  constructor(side) {
    const { bones, pos, nor, uv: u, sw, ind, si } = DATA, first = side === 'L' ? 0 : 17;
    const at = Object.fromEntries(bones.slice(first, first + 17).map((b) => [b.name.split('.')[0], new THREE.Vector3(...b.at)]));
    const F = at.f31.clone().sub(at.hand).normalize();
    let S = at.f21.clone().sub(at.f51); S.addScaledVector(F, -S.dot(F)).normalize();
    const N = new THREE.Vector3().crossVectors(F, S);
    const bend = at.f33.clone().sub(at.f32).normalize().sub(at.f32.clone().sub(at.f31).normalize());
    if (N.dot(bend) < 0) N.negate();
    const x = N.clone().multiplyScalar(side === 'R' ? -1 : 1);
    const basis = new THREE.Matrix4().makeBasis(x, S, F.clone().negate());
    const origin = at.hand.clone().addScaledVector(F, 0.078).addScaledVector(N, 0.016);

    const keep = []; for (let i = 0; i < ind.length; i += 3) if ((si[ind[i] * 4] < 17) === (side === 'L')) keep.push(ind[i], ind[i + 1], ind[i + 2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si.map((v) => Math.max(0, v - first) % 17), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(keep);
    const list = bones.slice(first, first + 17).map((b) => { const o = new THREE.Bone(); o.name = b.name.split('.')[0]; return o; });
    list.forEach((o, i) => { const b = bones[first + i], p = b.parent >= 0 ? bones[b.parent].at : [0, 0, 0]; o.position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]); if (b.parent >= 0) list[b.parent - first].add(o); });
    const mesh = new THREE.SkinnedMesh(g, material());
    mesh.add(list[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list)); mesh.frustumCulled = false;
    // The scan stops short of the elbow. The rest of the sleeve, for when a swing brings it round.
    { const A = at.fore.clone().sub(at.hand).normalize(), v = new THREE.Vector3(), t = (i) => v.fromArray(pos, i * 3).sub(at.hand).dot(A); let end = 0; for (const i of keep) end = Math.max(end, t(i));
      const rim = [...new Set(keep)].filter((i) => t(i) > end - 0.025), mid = new THREE.Vector3(); for (const i of rim) mid.add(v.fromArray(pos, i * 3)); mid.divideScalar(rim.length); let r = 0; for (const i of rim) r += v.fromArray(pos, i * 3).sub(mid).cross(A).length() / rim.length;
      const tube = new THREE.CylinderGeometry(r * 1.25, r * 0.98, 0.42, 26, 8, true), P = tube.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + 0.035 * Math.sin(P.getY(i) * 70 + P.getX(i) * 30) + 0.02 * Math.sin(P.getZ(i) * 90 + P.getY(i) * 31); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } tube.computeVertexNormals();
      const edge = rim[0], U = tube.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, u[edge * 2] + (U.getX(i) % 0.5) * 0.02, u[edge * 2 + 1]);
      const more = new THREE.Mesh(tube, material()); more.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), A); more.position.copy(mid).addScaledVector(A, 0.21 - 0.012); more.frustumCulled = false; mesh.add(more); }
    // model space -> the common frame
    const inv = basis.clone().transpose(); mesh.quaternion.setFromRotationMatrix(inv); mesh.position.copy(origin).applyMatrix4(inv).negate();
    this.group = new THREE.Group(); this.group.add(mesh);
    this.bones = Object.fromEntries(list.map((o) => [o.name, o]));
    this.axis = {};
    for (let f = 2; f <= 5; f++) this.axis[f] = at[`f${f}2`].clone().sub(at[`f${f}1`]).normalize().cross(N).normalize();
    const T = at.f12.clone().sub(at.f11).normalize();
    this.axis[1] = T.clone().cross(N.clone().multiplyScalar(0.75).addScaledVector(S, -0.66)).normalize();
    this.wrist = { F, S, N };
  }

  // curl: for the thumb and each finger, how far each of its three joints is folded
  hold(thumb, index, middle, ring, little) {
    [thumb, index, middle, ring, little].forEach((c, i) => c.forEach((a, j) => this.bones[`f${i + 1}${j + 1}`].quaternion.setFromAxisAngle(this.axis[i + 1], a)));
    return this;
  }
  // Point the forearm: the way from wrist to elbow, in the frame of whatever is being held.
  // The hand stays where it grips and the wrist takes up the difference.
  elbow(x, y, z) {
    const m = this.group.children[0], r = (this.rest ||= { q: m.quaternion.clone(), p: m.position.clone(), h: this.bones.hand.quaternion.clone() });
    m.quaternion.copy(r.q); m.position.copy(r.p); this.bones.hand.quaternion.copy(r.h);
    const want = new THREE.Vector3(x, y, z).applyQuaternion(this.group.quaternion.clone().invert()).normalize();
    const now = this.bones.hand.position.clone().negate().applyQuaternion(m.quaternion).normalize();
    const un = new THREE.Quaternion().setFromUnitVectors(now, want);
    const pivot = this.bones.hand.position.clone().add(this.bones.fore.position).applyQuaternion(m.quaternion).add(m.position);
    this.bones.hand.quaternion.copy(m.quaternion).invert().multiply(un.clone().invert()).multiply(m.quaternion);
    m.quaternion.premultiply(un); m.position.sub(pivot).applyQuaternion(un).add(pivot);
    return this;
  }
  at(x, y, z, rx = 0, ry = 0, rz = 0) { this.group.position.set(x, y, z); this.group.rotation.set(rx, ry, rz); return this; }
}
