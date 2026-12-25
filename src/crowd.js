// CINZA — everyone who wants you dead, and where they are waiting. A body belongs to a
// stretch of the story: it is only in the city between those chapters, and only out of its
// box while you are close enough to meet it.
import * as THREE from 'three';
import { Enemy } from './characters.js';
import { place, onDeck, DECK } from './city/places.js';

const deg = (a) => Math.cos(THREE.MathUtils.degToRad(a));
// near-blind and slow to rouse, but roused they surge
const HERD = { sightRange: 9, fovCos: deg(48), hearWalk: 3.2, hearRun: 16, chaseSpeed: 5.5, speed: 0.7 };
const MARCH = { sightRange: 2.1, fovCos: deg(48), hearWalk: 1.25, hearCrouch: 0.1, hearRun: 5.5, speed: 1.55, chaseSpeed: 5.6, march: true };
const SURGE = { relentless: true, chaseSpeed: 6.05, hp: 70, damage: 15, speed: 1.6 };
const WAVE = { relentless: true, chaseSpeed: 5.5, damage: 15 };
const FALCAO = { hp: 330, boss: true, damage: 24, shootDamage: 13, shootCooldown: 1.35, shootRange: 40, sightRange: 40, fovCos: -1, chaseSpeed: 5.2 };

const st = (...l) => l.map(([x, z]) => ({ site: 'station', at: [x, 22, z] })), mk = (y, ...l) => l.map(([x, z]) => ({ site: 'market', at: [x, y, z] })), se = (...l) => l.map(([x, z]) => ({ site: 'se', at: [x, 28, z] })), cv = (...l) => l.map(([x, z]) => ({ site: 'caves', at: [x, 0, z] })), dk = (...l) => l.map(([z, x]) => ({ xz: onDeck(z, x), y: DECK }));

// [type, first chapter, last chapter, waypoints, { over, wave }]
const E = 'errante', C = 'eco', V = 'corvo';
const ROSTER = [
  // 1 — the quay and the foot of the hill
  [E, 1, 3, [[-12, 24], [6, 6]]], [E, 1, 4, [[-22, -40], [-32, -66]]],
  // 2 — the climb, and the merchants' square
  [E, 2, 4, [[-56, -122], [-70, -156]]], [E, 2, 4, [[-84, -188], [-76, -170]]],
  [E, 2, 4, [[-107, -230], [-126, -238]]], [E, 2, 4, [[-140, -236], [-118, -228]]], [E, 2, 4, [[-152, -240], [-146, -256]]], [E, 2, 4, [[-132, -244], [-150, -232]]], [E, 2, 4, [[-160, -232], [-136, -230]]],
  // 3 — Rua das Flores, all three hundred metres of it
  [E, 3, 5, [[-136, -292], [-110, -316]]], [E, 3, 5, [[-88, -333], [-58, -356]]], [E, 3, 5, [[-64, -350], [-92, -331]]], [C, 3, 5, [[-20, -383], [4, -398]]], [E, 3, 5, [[22, -409], [46, -426]]], [E, 3, 5, [[84, -451], [112, -469]]], [E, 3, 5, [[124, -478], [100, -462]]], [E, 3, 6, [[166, -520], [186, -548]]], [E, 3, 6, [[176, -574], [172, -588]]],
  // 4 — the hall: blind, and listening
  [C, 4, 4, st([60, -140], [80, -122], [68, -134])], [C, 4, 4, st([72, -118], [56, -128])], [C, 4, 4, st([84, -136], [64, -144])], [C, 4, 4, st([54, -121], [88, -128])], [C, 4, 4, st([76, -143], [62, -124])],
  // 5 — the avenue of tents
  [E, 5, 7, [[112, -592], [140, -606]]], [E, 5, 7, [[150, -640], [136, -664]]], [E, 5, 6, [[132, -724], [146, -740]]], [E, 5, 6, [[146, -764], [134, -780]]], [C, 5, 6, [[133, -774], [140, -756]]], [E, 5, 6, [[128, -800], [142, -812]]], [E, 5, 6, [[148, -826], [138, -846]]], [C, 5, 6, [[146, -858], [134, -872]]], [E, 5, 6, [[140, -884], [150, -902]]],
  [V, 5, 6, [[166, -938], [196, -944]]], [V, 5, 6, [[150, -926], [172, -946]]], [V, 5, 6, [[204, -942], [182, -940]]],
  [E, 5, 7, [[292, -935], [322, -932]]], [E, 5, 7, [[352, -921], [326, -932]]], [E, 5, 7, [[396, -905], [418, -897]]],
  // 6 — the market
  [E, 6, 7, mk(22, [4, -172], [24, -186])], [E, 6, 7, mk(22, [28, -176], [8, -190])], [E, 6, 7, mk(22, [16, -193], [2, -181])], [C, 6, 7, mk(22, [20, -181], [10, -176])],
  // 7 — down to the tower
  [E, 7, 8, [[414, -858], [402, -830]]], [E, 7, 8, [[384, -790], [366, -752]]], [C, 7, 8, [[372, -764], [382, -784]]], [E, 7, 8, [[344, -702], [334, -680]]], [E, 7, 8, [[300, -671], [268, -651]]], [E, 7, 8, [[262, -646], [288, -666]]], [E, 7, 8, [[218, -610], [240, -628]]], [E, 7, 7, [[92, -588], [68, -586]]], [C, 7, 7, [[30, -582], [4, -578]]], [E, 7, 7, [[-10, -577], [-34, -575]]], [E, 7, 7, [[-70, -558], [-94, -549]]],
  // they come up at the noise of the winding
  [E, 7, 7, [[-52, -562], [-90, -550]], { over: WAVE, wave: 'wind1' }], [E, 7, 7, [[-46, -556], [-88, -552]], { over: WAVE, wave: 'wind1' }], [E, 7, 7, [[-40, -536], [-92, -549]], { over: WAVE, wave: 'wind2' }], [E, 7, 7, [[-44, -548], [-90, -548]], { over: WAVE, wave: 'wind2' }], [E, 7, 7, [[-56, -565], [-94, -550]], { over: WAVE, wave: 'wind2' }], [E, 7, 7, [[-38, -528], [-88, -550]], { over: WAVE, wave: 'wind3' }], [E, 7, 7, [[-52, -570], [-92, -551]], { over: WAVE, wave: 'wind3' }], [E, 7, 7, [[-34, -518], [-90, -549]], { over: { ...WAVE, chaseSpeed: 6 }, wave: 'wind3' }],
  // 8 — Escura, and the terrace
  [V, 8, 8, [[139, -336], [150, -310]]], [V, 8, 8, [[131, -281], [150, -294]]],
  [V, 8, 8, se([64, -52], [80, -68])], [V, 8, 8, se([88, -40], [72, -40])], [V, 8, 8, se([66, -74], [75, -63])], [V, 8, 8, se([76, -78], [62, -44])], [V, 8, 8, se([92, -40])], [V, 8, 8, se([84, -78], [68, -50])], [V, 8, 8, se([60, -64], [78, -76])],
  // 9 — the tram deck
  [V, 9, 9, dk([-96, -2], [-84, 2])], [V, 9, 9, dk([-74, 2], [-90, -1])], [V, 9, 9, dk([-52, -2.4], [-64, 2])], [V, 9, 9, dk([44, 1.4], [30, 1.6]), { over: FALCAO, id: 'falcao' }],
  ...[[-34, -1], [-38, 1], [-42, -2.4], [-44, 0], [-48, 2.2], [-52, -1], [-56, 1.4], [-60, -2], [-64, 0.6]].map(([z, x], i) => [E, 9, 9, dk([z, x], [60, x]), { over: { ...SURGE, chaseSpeed: 5.5 + (i % 4) * 0.18 }, wave: i % 3 ? 'surge' : 'surgeMore' }]),
  // 11 — down through Gaia
  [E, 11, 12, [[232, 384], [214, 410]]], [E, 11, 12, [[202, 428], [190, 450]]], [C, 11, 12, [[178, 472], [150, 467]]], [E, 11, 12, [[128, 466], [110, 474]]], [E, 11, 12, [[48, 341], [34, 344]]], [E, 11, 12, [[10, 350], [30, 356]]], [E, 11, 12, [[-30, 373], [-52, 381]]],
];
// the dead going to the bell: up from the river side, past you, not caring
const CLIMB = [[134, -376], [147, -386], [149, -415], [155, -433], [168, -472], [151, -471], [134, -455], [118, -439], [108, -448], [101, -462], [82, -450], [72, -443], [52, -431], [47, -439], [45, -461], [43, -485], [27, -506], [10, -519], [-7, -518], [-31, -510], [-35, -520], [-42, -542], [-49, -565], [-58, -562], [-80, -554], [-102, -546], [-118, -542]];
for (let i = 0; i < 16; i++) { const k = Math.floor(i * 1.18), a = CLIMB[k], j = ((i * 7) % 5 - 2) * 0.55; ROSTER.push([E, 8, 8, CLIMB.slice(k).map(([x, z], n) => [x + (n < 25 - k ? j : j * 3), z + ((i * 3) % 4 - 1.5) * 0.5]), { over: { ...MARCH, speed: 1.35 + (i % 5) * 0.09 }, wave: 'march' }]); }
// and the ones you can see through the gate until then, shoulder to shoulder on the deck
for (let i = 0; i < 12; i++) { const z = -108 + (i % 4) * 5.5 + ((i * 5) % 3) * 1.1, x = -2.6 + Math.floor(i / 4) * 2.4; ROSTER.push([E, 1, 8, dk([z, x], [z + 7, -x * 0.8], [z - 4, x * 0.5]), { over: HERD, wave: '-bells' }]); }

export function muster(scene, world, audio) {
  return ROSTER.map(([type, from, to, pts, o = {}]) => {
    const e = new Enemy(scene, world, type, pts.map((p) => { const v = place(world, p); return [v.x, v.y, v.z]; }), audio, o.over || null);
    Object.assign(e, { from, to, wave: o.wave || null, id: o.id || null, idle: o.id === 'falcao' }); e.setActive(false); return e;
  });
}
// is this body's moment now?
export const due = (e, story) => story.stage >= e.from && story.stage <= e.to && (!e.wave || (e.wave[0] === '-' ? !story.s.waves[e.wave.slice(1)] : !!story.s.waves[e.wave]));
