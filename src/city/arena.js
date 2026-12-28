// CINZA — room for the detailed squares. They come and go as you walk, but the buffers they
// stand in stay: a square is written into a gap, a piece a frame, and its draws are added to
// the lists of the materials it uses. Nothing is made and nothing thrown away on the way.
import * as THREE from 'three';
import { IndirectStorageBufferAttribute } from 'three/webgpu';
import { shell, wire, plainly } from './batch.js';
import { room, LIST } from '../engine/thrift.js';

// Which stretches of a buffer are free.
class Room {
  constructor(size) { this.free = [[0, size]]; }
  take(n) { const k = this.free.findIndex((f) => f[1] >= n); if (k < 0) return -1; const f = this.free[k], at = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(k, 1); return at; }
  give(at, n) {
    let k = 0; while (k < this.free.length && this.free[k][0] < at) k++; this.free.splice(k, 0, [at, n]);
    for (let i = Math.max(0, k - 1); i < this.free.length - 1 && i <= k;) { const a = this.free[i], b = this.free[i + 1]; if (a[0] + a[1] === b[0]) { a[1] += b[1]; this.free.splice(i + 1, 1); } else i++; }
  }
}

// What is known of a corner: where it is, which way it faces, how it is painted (bytes.js), where on its picture it lies.
export const PLACE = () => new THREE.BufferAttribute(new Float32Array(0), 3), SLOPE = () => new THREE.BufferAttribute(new Int8Array(0), 4, true), DYE = () => new THREE.BufferAttribute(new Uint8Array(0), 4, true), SPOT = () => new THREE.BufferAttribute(new Float32Array(0), 2);

const SLOTS = 1536;
class Page {
  constructor(arena) {
    const { layout, verts, back } = arena, n = Math.floor(verts * arena.per);
    this.arena = arena; this.verts = new Room(verts); this.idx = new Room(n); this.slots = new Room(SLOTS); this.sets = new Map(); this.attr = {};
    // the card's copy is the only one there ever is
    for (const [k, of] of Object.entries(layout)) this.attr[k] = room(back, of(), verts, LIST.vertex);
    this.index = room(back, new THREE.BufferAttribute(new Uint32Array(0), 1), n, LIST.index);
    this.args = new IndirectStorageBufferAttribute(new Uint32Array(SLOTS * 5), 5); back.createIndirectStorageAttribute(this.args); this.args.array = new Uint32Array(0);
    this.numbers = new Uint32Array(SLOTS * 5); plainly(arena.renderer, this.args, this.numbers);
    for (const [kind, k] of Object.entries(arena.kinds)) {
      const set = { cells: [] }, m = wire(shell(Object.fromEntries((k.uses || Object.keys(layout)).map((a) => [a, this.attr[a]])), this.index, this.args, k.mat), set);
      m.name = 'street'; m.userData.own = m.userData.baked = m.userData.city = true; m.castShadow = !!k.cast; m.receiveShadow = true; k.layers(m.layers); arena.root.add(m); this.sets.set(kind, set);
    }
  }
  write(a, at, data) { const { back } = this.arena; back.device.queue.writeBuffer(back.get(a).buffer, at * a.itemSize * data.BYTES_PER_ELEMENT, data.buffer, data.byteOffset, data.byteLength); }
}

export class Arena {
  // layout: { position: PLACE, … }; kinds: { name: { mat, uses, layers(l), cast } }; verts: corners to a page; per: how many
  // times each of them is used
  constructor(renderer, root, { layout, kinds, verts, per = 1.5, pages = 1 }) {
    Object.assign(this, { renderer, back: renderer.backend, root, layout, kinds, verts, per }); this.pages = []; for (let i = 0; i < pages; i++) this.pages.push(new Page(this));
  }

  // data: { position, normal, … }, i: indices from 0, draws: [[kind, from, count]]. Gives back the
  // steps that put it there, to be taken one a frame, and how to show it and clear it away.
  plan(data, i, draws, box) {
    const nv = data.position.length / 3, ni = i.length; let page = null, v = -1, x = -1, s = -1;
    for (const p of this.pages) { v = p.verts.take(nv); if (v < 0) continue; x = p.idx.take(ni); if (x < 0) { p.verts.give(v, nv); continue; } s = p.slots.take(draws.length); if (s < 0) { p.verts.give(v, nv); p.idx.give(x, ni); continue; } page = p; break; }
    if (!page) { if (nv > this.verts) this.verts = nv; page = new Page(this); this.pages.push(page); v = page.verts.take(nv); x = page.idx.take(ni); s = page.slots.take(draws.length); }
    const args = new Uint32Array(draws.length * 5); draws.forEach(([, from, count], k) => args.set([count, 1, x + from, v, 0], k * 5));
    const cells = draws.map(([kind, , count], k) => [page.sets.get(kind), { box, spans: [{ box, n: count, at: (s + k) * 20 }] }]);
    const steps = Object.keys(this.layout).map((k) => () => page.write(page.attr[k], v, data[k])); steps.push(() => { page.write(page.index, x, i); page.numbers.set(args, s * 5); data = i = null; });      // `drop` lives as long as the square does, and all that is within its reach
    return {
      steps, show: () => { for (const [set, c] of cells) set.cells.push(c); },
      drop: () => { for (const [set, c] of cells) { const k = set.cells.indexOf(c); if (k >= 0) set.cells.splice(k, 1); } page.verts.give(v, nv); page.idx.give(x, ni); page.slots.give(s, draws.length); },
    };
  }

  sort(p) { for (const g of this.pages) for (const { cells } of g.sets.values()) if (cells.length > 1) { for (const c of cells) c.d = c.box.distanceToPoint(p); cells.sort((a, b) => a.d - b.d); } }
}
