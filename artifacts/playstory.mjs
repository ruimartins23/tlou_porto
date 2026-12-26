// Plays the story by following the game's own marker, with real keys, from one chapter to
// another, and says what happened on the way.
//   node --import ./artifacts/simclock.mjs artifacts/playstory.mjs [from] [to] [walk|fight]
// It walks on while people talk to it, as anybody would; SKIPTALK=1 hurries them along instead.
// walk: nothing can kill you, so it answers "can it be finished on foot, and how far is
// it?"; fight: it aims, reloads, bandages, dies and comes back like anyone else.
import { chromium } from '@playwright/test';
const from = +(process.argv[2] ?? -1), to = +(process.argv[3] ?? 13), mode = process.argv[4] || 'walk', diff = process.env.DIFF || 'normal', cap = +(process.env.CAP || 2400), chat = !process.env.SKIPTALK;
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 640, height: 400 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 300)));
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
await p.addInitScript((d) => localStorage.setItem('cinza.settings', JSON.stringify({ difficulty: d })), diff);
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
const out = await p.evaluate(async ([from, to, mode, cap, chat]) => {
  const g = window.__game, P = g.player, S = g.story, W = g.world, U = g.ui, log = []; const frame = () => new Promise((r) => requestAnimationFrame(r)), key = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })), hold = (c, on) => { P.keys[c] = on; };
  window.__THREE_GAME_TEST_HOOKS__.seed(7); document.getElementById('btn-start').click(); await frame(); g.setTest?.(); if (from > 0) S.skipTo(from); await frame();
  const { voiceId } = await import('/src/barks.js'), { tr } = await import('/src/lang.js'), spoken = await (await fetch('/voice/list.json')).json(), mute = new Set(), show = U.renderDialogueLine; let said = 0;
  U.renderDialogueLine = function () { const l = this.dialogueQueue[this.dialogueIndex], who = typeof l.speaker === 'string' ? l.speaker : l.speaker.en; for (const c of ['en', 'pt']) { const t = typeof l.text === 'string' ? l.text : l.text[c]; if (/\p{L}/u.test(t) && !spoken[voiceId(c, who, t)]) mute.add(`${c} ${who}: ${t.slice(0, 60)}`); } said++; return show.call(this); };
  let dbg = 0, way = null, pathT = -1, T = 0, stage = S.stage, t0 = 0, walked = 0, L = P.position.clone(), still = 0, lastE = 0, dodge = 0, side = 1, worst = 0, deaths = 0, m0 = 0, shots = 0, hot = 0; const say = (m) => log.push(`${T.toFixed(0).padStart(4)}s  ${m}`), at = () => `${P.position.x.toFixed(0)},${(P.position.y - 1.68).toFixed(1)},${P.position.z.toFixed(0)}`; say(`start, chapter ${stage} at ${at()}`);
  // how the fighting went: shots and hits for each weapon, and what it cost
  const C = { shot: {}, hit: {}, hurt: {} }, add = (k, n, v = 1) => { C[k][n] = (C[k][n] || 0) + v; }; { const G = g.weapons, F = G.fire.bind(G), H = G.onHit, D = P.takeDamage.bind(P); G.fire = (...a) => { const w = G.active, r = F(...a); if (r !== false) add('shot', w); return r; }; G.onHit = (...a) => { add('hit', G.active); return H?.(...a); }; P.takeDamage = (n, ...a) => { const h = P.health, r = D(n, ...a); add('hurt', S.stage, Math.round(h - P.health)); return r; }; }
  const there = [], odd = new Set(); let backT = -9, bs = ''; while (S.stage < to && T < cap) {
    if (S.stage === 9 && S.falcao) { const f = S.falcao, k = `falcao active ${f.active} idle ${f.idle} ${f.state} hp ${Math.ceil(f.hp / 40) * 40} down ${!!f.downed} story ${S.s.falcao}/${S.s.page}`; if (k !== bs) { bs = k; say(`${k} | me ${at()} him ${f.group.position.x.toFixed(0)},${f.group.position.y.toFixed(1)},${f.group.position.z.toFixed(0)} frozen ${P.frozen}`); } }
    await frame(); T += 1 / 60; if (window.__stopErr) break;
    // nobody comes out of thin air where you are looking, nor stands in it
    if (S.stage >= 1) g.enemies.forEach((e, i) => { const q = e.group.position, on = e.active, d = Math.hypot(q.x - P.position.x, q.z - P.position.z), was = there[i]; there[i] = on; if (!on || e.dead || d > 25 || T - backT < 1) return;
      if (was === false) { const a = Math.atan2(P.position.x - q.x, P.position.z - q.z) - P.yaw, w = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (d < 8 || w < 0.7 && Math.abs(q.y - P.feet) < 6 && W.physics.clear(P.position.x, P.position.y, P.position.z, q.x, q.y + 1.3, q.z, 2, 0.4)) { odd.add(`enemy ${i}`); say(`OUT OF THIN AIR: enemy ${i}, ${d.toFixed(0)} m away at ${q.x | 0},${q.z | 0}`); } }
      const h = q.y - W.groundAt(q.x, q.z, q.y + 0.6); if (h > 0.6 && !odd.has(i)) { odd.add(i); say(`IN THE AIR: enemy ${i}, ${h.toFixed(1)} m up at ${q.x | 0},${q.z | 0}`); } });
    if (S.stage !== stage) { say(`chapter ${stage} → ${S.stage}: ${(T - t0).toFixed(0)} s, ${(walked - m0).toFixed(0)} m, at ${at()}${deaths ? `, deaths ${deaths}` : ''}`); stage = S.stage; t0 = T; m0 = walked; still = 0; }
    if (U.dialogueActive && (U.holding || !chat || S.stage < 0)) { hold('KeyW', false); if (T - lastE > 0.12) { lastE = T; if (U.choiceMode) { const n = U.dialogueChoices.length; say('choice: ' + U.dialogueChoices.map((c) => c.label.en.slice(0, 28)).join(' | ')); U.pickChoice(S.stage === 6 ? 0 : 0); } else key('Enter'); } L.copy(P.position); continue; }
    if (P.health <= 0 || document.getElementById('death-screen').classList.contains('hidden') === false) { if (!document.getElementById('death-screen').classList.contains('hidden')) { deaths++; backT = T; say(`died at ${at()}`); document.getElementById('btn-respawn').click(); } continue; }
    if (mode === 'walk') { P.health = 100; P.stamina = P.maxStamina; }
    const foes = g.enemies.filter((e) => e.active && !e.dead && !e.idle && (!e.cfg.march || e.state === 'chase') && e.group.position.distanceTo(P.position) < 26 && Math.abs(e.group.position.y - P.feet) < 3).sort((a, b) => a.group.position.distanceTo(P.position) - b.group.position.distanceTo(P.position));
    const foe = foes.find((e) => (mode === 'fight' ? e.state === 'chase' : e.group.position.distanceTo(P.position) < 7) || e.cfg.boss); const boss = S.stage === 9 && S.flags.falcao && !S.s.falcao ? S.falcao : null, tgt = boss && boss.active ? boss : foe; hot = tgt ? hot + 1 / 60 : 0;
    if (tgt && !(S.stage === 9 && S.s.falcao)) {
      const q = tgt.group.position, d = q.distanceTo(P.position) - 0.5; const c = tgt.figure.bones.chest.getWorldPosition(tgt._mid ||= q.clone()); P.aimAt(c.x, c.y, c.z);
      const gun = d < 6 && g.weapons.owned.shotgun && g.weapons.ammoInMag.shotgun + g.weapons.ammoReserve.shotgun > 0 ? 'shotgun' : g.weapons.owned.revolver && g.weapons.ammoInMag.revolver + g.weapons.ammoReserve.revolver > 0 ? 'revolver' : 'plank'; if (g.weapons.active !== gun) g.weapons.switchTo(gun); const melee = gun === 'plank'; if (!melee && g.weapons.ammoInMag[gun] === 0) g.weapons.reload();
      hold('KeyW', melee ? d > 1.5 : d > 18); hold('KeyS', !melee && d < 3.4); hold('ShiftLeft', false); g.weapons.aiming = !melee && d > 5; if ((melee ? d < 2 : W.physics.clear(P.position.x, P.position.y, P.position.z, q.x, q.y + 1.3, q.z, 2, 0.4)) && Math.floor(T * 60) % (melee ? 30 : 34) === 0) { g.weapons.fire(); shots++; } if (mode === 'walk' && hot > 9 && !boss) { tgt.takeHit(999, { x: 0, z: 0 }); hot = 0; }
      if (mode === 'walk' && boss && hot > 14) tgt.takeHit(90, { x: 0, z: 0 }); if (mode === 'fight' && P.health < 45 && P.bandages > 0) key('KeyH'); L.copy(P.position); continue;
    }
    hold('KeyS', false); g.weapons.aiming = false;
    const it = S.currentInteractable(P.position, P.forward()); if (it && !/^note\d/.test(it.id) && T - lastE > 0.5) { lastE = T; if (!/^f\d/.test(it.id)) say(`E: ${it.id} at ${at()}`); key('KeyE'); continue; }
    if (S.turning > 0) { hold('KeyW', false); continue; }
    // walk to the marker, or to whatever the cellar still asks for
    let goal = S.markerTarget(1 / 60); if (S.stage === 0) goal = !S.hasNotebook ? S.props.notebook.anchor : S.props.plank.anchor; if (S.stage === 9 && !S.goal) goal = null; if (!goal) { hold('KeyW', false); continue; }
    // the marker says where; feet find their own way round what is in between, as anybody's do
    if (T - pathT > 0.3 || !way) { pathT = T; { const a = S.guide.want && S.stage > 0 ? S.guide.want : goal; way = W.nav.path(P.position.x, P.feet, P.position.z, a.x, a.y, a.z) || []; } } while (way.length > 1 && Math.hypot(way[0].x - P.position.x, way[0].z - P.position.z) < 0.5) way.shift(); const go = way[0] || goal;
    const dx = go.x - P.position.x, dz = go.z - P.position.z, d = way.length > 1 ? Math.max(1, Math.hypot(dx, dz)) : Math.hypot(dx, dz); let yaw = Math.atan2(-dx, -dz); if (dodge > 0) { dodge -= 1 / 60; yaw += side * 1.15; } if (T - t0 > 110 && S.stage === 6 && dbg < 16 && Math.floor(T * 60) % 6 === 0) { dbg++; say(`  ${P.position.x.toFixed(2)},${P.feet.toFixed(2)},${P.position.z.toFixed(2)} v ${P.vel ? '' : ''} d ${d.toFixed(2)} dodge ${dodge.toFixed(1)} still ${still.toFixed(1)} want ${[S.guide.want.x, S.guide.want.y, S.guide.want.z].map((v) => v.toFixed(1))} way ${way.map((c) => c.x.toFixed(1) + '/' + c.y.toFixed(1) + '/' + c.z.toFixed(1)).join(' > ')}`); }
    // the ones going to the bell: get low, get out of their line, let them by
    hold('KeyA', false); hold('KeyD', false); const m = g.enemies.filter((e) => e.active && !e.dead && e.cfg.march && e.state !== 'chase').map((e) => ({ e, d: e.group.position.distanceTo(P.position) - 0.6 })).sort((a, b) => a.d - b.d)[0]; const low = m && m.d < 8; if (low !== P.crouchToggle && (low || P.crouchToggle)) P.crouchToggle = !!low;
    if (m && m.d < 3.6) { const q = m.e.group.position, rx = Math.cos(yaw), rz = -Math.sin(yaw), side = (q.x - P.position.x) * rx + (q.z - P.position.z) * rz; hold(side > 0 ? 'KeyA' : 'KeyD', true); }
    P.yaw = yaw; P.pitch = 0; hold('KeyW', d > 0.7); hold('ShiftLeft', d > 6 && !low && !(mode === 'fight' && P.health < 40));
    const mv = Math.hypot(P.position.x - L.x, P.position.z - L.z); walked += mv < 3 ? mv : 0; L.copy(P.position); still = mv < 0.012 && d > 0.7 ? still + 1 / 60 : Math.max(0, still - 1 / 20); if (still > 0.7) { side = -side; dodge = 0.7; still = 0.1; worst++; if (worst < 6 || worst % 8 === 0) say(`stuck x${worst} at ${at()} heading ${goal.x.toFixed(0)},${goal.z.toFixed(0)} left ${S.guide.left.toFixed(0)}`); if (worst > 60) { say('gave up'); break; } key('Space'); hold('Space', true); setTimeout(() => hold('Space', false), 60); }
    if (P.position.y < W.land.at(P.position.x, P.position.z) - 4 && S.stage > 0) { say(`fell to ${at()}`); break; }
    if (T - t0 > 100 && Math.floor(T * 60) % 1200 === 0) say(`... ${at()} d ${d.toFixed(1)} marker ${goal.x.toFixed(0)},${goal.y.toFixed(0)},${goal.z.toFixed(0)} goal ${S.goal ? [S.goal.x, S.goal.y, S.goal.z].map((v) => v.toFixed(0)) : '-'} left ${S.guide.left.toFixed(0)} hot ${!!S.combatHot} turning ${S.turning.toFixed(1)}`);
    if (T - t0 > 420) { say(`no progress in chapter ${S.stage} at ${at()}, goal ${S.goal ? [S.goal.x, S.goal.z].map((v) => v.toFixed(0)) : '-'}, left ${S.guide.left.toFixed(0)}`); break; }
  }
  if (mute.size) say(`NOT SPOKEN ${mute.size}: ${[...mute].slice(0, 6).join(' | ')}`);
  say(`fighting ${Object.keys(C.shot).map((w) => `${w} ${C.hit[w] || 0}/${C.shot[w]}`).join(', ')}; health lost by chapter ${JSON.stringify(C.hurt)}`);
  say(`${S.stage >= to ? 'DONE' : 'STOPPED'} chapter ${S.stage}, ${walked.toFixed(0)} m on foot, ${worst} snags, ${deaths} deaths, kills ${S.infectedKilled}+${S.corvosKilled}, health ${P.health | 0}, bandages ${P.bandages}, rounds ${g.weapons.ammoReserve.revolver}+${g.weapons.ammoReserve.shotgun}`); return { ok: S.stage >= to && !mute.size && !odd.size, log };
}, [from, to, mode, cap, chat]).catch((e) => ({ ok: false, log: [String(e).slice(0, 500)] }));
console.log(out.log.join('\n')); if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 3).join('\n')); await b.close(); process.exit(out.ok && !errs.length ? 0 : 1);
