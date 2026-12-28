// CINZA engine — thrift.
//
// What three keeps for as long as the page is open, and nobody needs once the curtain is up. A player has other
// things running, and a computer that has to put memory away on its disk is a slow one, however fast the game.
import * as THREE from 'three';

export function thrift(back, drawn) {
  const dev = back.device;

  // A program is a page of text until it is made into a module, and a module keeps the whole of what the browser
  // understood of it: two megabytes, eight hundred times over. The pipelines have no use for it once they stand. So
  // each is made when somebody asks, and lives for as long as they hold on to it.
  back.createProgram = function (program) {
    const label = program.stage + (program.name ? `_${program.name}` : ''); let last = null;
    this.get(program).module = { entryPoint: 'main', get module() { let m = last?.deref(); if (!m) last = new WeakRef(m = dev.createShaderModule({ label, code: program.code })); return m; } };
  };

  // A long list used to be handed over by borrowing as much memory again, shared between two programs, and what has
  // once been borrowed that way is never given back. In slices this small it goes through the door that is there anyway,
  // and no slower.
  const lists = back.attributeUtils, make = lists.createAttribute, SLICE = 1 << 16;
  lists.createAttribute = function (attribute, usage) {
    const a = this._getBufferAttribute(attribute), d = back.get(a), v = a.array, whole = v instanceof Float32Array || v instanceof Uint32Array || a.normalized && a.itemSize === 4;
    if (d.buffer || !whole || v.byteLength < 65536 || (a.isStorageBufferAttribute || a.isStorageInstancedBufferAttribute) && a.itemSize === 3) return make.call(this, attribute, usage);
    d.buffer = dev.createBuffer({ label: a.name, size: v.byteLength, usage });
    for (let at = 0; at < v.byteLength; at += SLICE) dev.queue.writeBuffer(d.buffer, at, v.buffer, v.byteOffset + at, Math.min(SLICE, v.byteLength - at));
  };

  const { queue } = dev, write = queue.writeTexture;
  queue.writeTexture = function (to, data, how, size) {
    const { bytesPerRow: row, rowsPerImage: tall } = how, [w, h, deep] = Array.isArray(size) ? [size[0], size[1] ?? 1, size[2] ?? 1] : [size.width, size.height ?? 1, size.depthOrArrayLayers ?? 1], rows = Math.floor(SLICE / row);
    if (!row || !ArrayBuffer.isView(data) || row * h * deep < SLICE * 4 || rows < 1 || to.texture.format.startsWith('bc')) return write.call(this, to, data, how, size);
    const { x = 0, y = 0, z = 0 } = to.origin || {}, from = data.byteOffset + (how.offset || 0);
    for (let k = 0; k < deep; k++) for (let j = 0; j < h; j += rows) write.call(this, { texture: to.texture, mipLevel: to.mipLevel, aspect: to.aspect, origin: { x, y: y + j, z: z + k } }, data.buffer, { offset: from + (k * (tall || h) + j) * row, bytesPerRow: row }, [w, Math.min(rows, h - j)]);
  };

  // A picture that is on the card already (src/engine/press.js): three only has to be told where. And one that was drawn
  // here keeps its paper, on the card too, for as long as anybody holds on to it: so nobody does.
  const { createTexture, updateTexture, generateMipmaps } = back;
  back.createTexture = function (t, o) { if (t.isCanvasTexture) t.userData.card ||= drawn(t); const card = t.userData.card; if (!card) return createTexture.call(this, t, o); const d = this.get(t); d.texture = card; d.initialized = true; };
  back.updateTexture = function (t, o) { if (!t.userData.card) updateTexture.call(this, t, o); if (t.isCanvasTexture) t.source = new THREE.Source({ width: t.image.width, height: t.image.height }); };
  back.generateMipmaps = function (t) { if (!t.userData.card) generateMipmaps.call(this, t); };
}

// A picture made of numbers that nobody here reads again: once the card has it, ours is let go.
export const once = (t) => { t.onUpdate = () => { const { width, height, depth } = t.image; t.onUpdate = null; t.image = { data: null, width, height, depth }; }; return t; };

// The browser clears up after the page when it thinks memory is short, and what it goes by is how much the page has asked
// for. Room asked for, never touched and handed straight back costs nothing, and is a word in its ear.
export const clearUp = () => { void new ArrayBuffer(1 << 27); };

// Room on the card for `n` things of `size` numbers, with no copy of it here to begin with.
export function room(back, a, n, usage) { a.count = n; back.get(a).buffer = back.device.createBuffer({ size: n * a.itemSize * a.array.BYTES_PER_ELEMENT, usage }); return a; }
export const LIST = { vertex: 44, index: 28 };          // what three asks for: read as that, and written or copied

// Everything that stands still goes over to the card now, and what we had of it is let go: several hundred megabytes
// that nobody reads again, for once the city stands only the physics knows where it is. What moves, bends or is
// written again keeps its own.
export function handOver(back, scene) {
  const done = new Set(); let n = 0;
  const still = (o) => { if (o.isInstancedMesh || o.isSkinnedMesh) return false; for (let p = o; p; p = p.parent) if (p.userData.standing || p.userData.own && p.userData.baked) return true; return false; };
  scene.traverse((o) => {
    if (!o.isMesh || !still(o)) return; const g = o.geometry; if (!g.boundingSphere && o.frustumCulled) g.computeBoundingSphere();
    for (const a of [...Object.values(g.attributes), g.index]) {
      if (!a?.isBufferAttribute || done.has(a) || a.array.length <= 3000 || a.usage !== THREE.StaticDrawUsage) continue;
      if (a === g.index) back.createIndexAttribute(a); else back.createAttribute(a); done.add(a); n += a.array.byteLength; a.array = new a.array.constructor(0);
    }
  });
  return n;
}
