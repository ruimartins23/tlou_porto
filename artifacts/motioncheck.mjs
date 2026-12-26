// The picture while you move, against the same picture once you have stopped. Every other
// picture check looks at a view that is standing still, which is the one thing a player
// never does. For each place and each kind of movement: how far the moving frame is from the
// settled one, and how much of its fine detail is left. The camera and the body in front of it
// are carried along as one piece: the lag of the real one would only put the two frames in
// different places, and what she uncovers as she goes is the hardest part of the picture.
//   node artifacts/motioncheck.mjs [folder for the pictures]
import { chromium } from '@playwright/test'; import fs from 'node:fs';
const S = process.argv[2], dpr = +(process.env.DPR || 2), T = []; setTimeout(() => { console.log('FAIL  time is up'); process.exit(1); }, 115000).unref();
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
await p.addInitScript(() => { window.__cold = true; window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/' + (process.env.Q || ''), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 80000 });
await p.evaluate(async (js) => {
  await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false); const g = window.__game; g.enemies.forEach((e) => e.setActive(false)); g.follower.setActive(false); g.ui.endDialogue(); g.story.update = () => {}; g.engine.handCamera.layers.disableAll(); g.engine.u.grain.value = 0; g.player.update = () => {}; g.follow.update = () => {}; g.ines.update = () => {}; if (js) new Function('g', js)(g);
}, process.env.JS || '');
// walking, a step to the side, a slow look round, and both at once
const MOVES = { walk: [0.057, 0, 0], strafe: [0, 0.05, 0], look: [0, 0, 0.012], both: [0.057, 0, 0.012] }, PLACES = { joao: [-16, -8, 0.35], flores: [28, -416, 2.2], quay: [-30, 8, 1.4] };
for (const [id, [x, z, yaw]] of Object.entries(PLACES)) for (const [mv, [f, s, r]] of Object.entries(MOVES)) {
  const o = await p.evaluate(async ([x, z, yaw, f, s, r, want]) => {
    const g = window.__game, W = g.world, C = g.camera, cv = g.engine.renderer.domElement, w = cv.width, h = cv.height, fr = () => new Promise((r) => requestAnimationFrame(r)), N = 45;
    const put = (k) => { const a = yaw + r * k, X = x - Math.sin(yaw) * f * k + Math.cos(yaw) * s * k, Z = z - Math.cos(yaw) * f * k - Math.sin(yaw) * s * k; g.player.position.set(X, W.groundAt(X, Z, 200) + 1.68, Z); g.player.yaw = a; const G = g.ines.group; G.position.set(X, g.player.position.y - 1.68, Z); G.rotation.y = a + Math.PI; G.visible = true; C.position.set(X + Math.sin(a) * 2.35 + Math.cos(a) * 0.46, g.player.position.y - 0.02, Z + Math.cos(a) * 2.35 - Math.sin(a) * 0.46); C.rotation.set(0, a, 0, 'YXZ'); };
    const shot = () => { const o = new OffscreenCanvas(w, h), c = o.getContext('2d', { willReadFrequently: true }); c.drawImage(cv, 0, 0); return o; }, grey = (o) => { const d = o.getContext('2d').getImageData(0, 0, w, h).data, q = new Float32Array(w * h); for (let i = 0; i < q.length; i++) q[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; return q; };
    put(-N); for (let i = 0; i < 260; i++) { await fr(); if (i > 40 && !W.city.queue.length && !W.city.jobs.size && !W.city.ready.length) break; }
    for (let k = -N; k <= 0; k++) { put(k); await fr(); } const a = shot(); for (let i = 0; i < 70; i++) { put(0); await fr(); } const b = shot(), A = grey(a), B = grey(b);
    // off: average difference. rough: share of pixels that are plainly wrong. fine: detail left.
    let off = 0, bad = 0, ea = 0, eb = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, d = Math.abs(A[i] - B[i]); off += d; if (d > 18) bad++; ea += Math.abs(4 * A[i] - A[i - 1] - A[i + 1] - A[i - w] - A[i + w]); eb += Math.abs(4 * B[i] - B[i - 1] - B[i + 1] - B[i - w] - B[i + w]); }
    const out = { off: off / (w * h), bad: bad / (w * h) * 100, fine: ea / eb }; if (want) for (const [n, o] of [['moving', a], ['still', b]]) { const u = new Uint8Array(await (await o.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); out[n] = btoa(t); } return out;
  }, [x, z, yaw, f, s, r, !!S]);
  if (S) for (const n of ['moving', 'still']) fs.writeFileSync(`${S}/${id}_${mv}_${n}.jpg`, Buffer.from(o[n], 'base64'));
  T.push([id, mv, o]); console.log(`${id.padEnd(7)} ${mv.padEnd(7)} off by ${o.off.toFixed(2)}  plainly wrong ${o.bad.toFixed(2)} %  detail left ${(o.fine * 100).toFixed(0)} %`);
}
// And standing still: the camera is shifted a fraction of a pixel every frame, and none of it may show.
const calm = await p.evaluate(async () => { const g = window.__game, cv = g.engine.renderer.domElement, w = cv.width, h = cv.height, fr = () => new Promise((r) => requestAnimationFrame(r)), o = new OffscreenCanvas(w, h), c = o.getContext('2d', { willReadFrequently: true }), lo = new Uint8Array(w * h).fill(255), hi = new Uint8Array(w * h); window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true); for (let i = 0; i < 40; i++) await fr();
  for (let k = 0; k < 8; k++) { for (let i = 0; i < 5; i++) await fr(); c.drawImage(cv, 0, 0); const d = c.getImageData(0, 0, w, h).data; for (let i = 0; i < w * h; i++) { const l = d[i * 4 + 1]; if (l < lo[i]) lo[i] = l; if (l > hi[i]) hi[i] = l; } } let n = 0; for (let i = 0; i < w * h; i++) if (hi[i] - lo[i] > 12) n++; return n / (w * h) * 100; });
console.log(`at rest ${calm.toFixed(2)} % of the picture trembles`);
if (errs.length) console.log([...new Set(errs)].slice(0, 3).join('\n')); const mean = (k) => T.reduce((n, t) => n + t[2][k], 0) / T.length; console.log(`mean: off ${mean('off').toFixed(2)}, wrong ${mean('bad').toFixed(2)} %, detail ${(mean('fine') * 100).toFixed(0)} %`); await b.close();
const ok = !errs.length && calm < 1 && mean('bad') < 0.9 && T.every((t) => t[2].bad < 2.2) && mean('fine') < 1.25; console.log(ok ? 'PASS  walking looks like standing still' : 'FAIL  the picture falls apart when you move'); process.exit(ok ? 0 : 1);
