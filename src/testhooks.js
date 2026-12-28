// CINZA — deterministic test hooks.
//
// The canvas inspector and the visual-regression harness need three things the game
// does not otherwise expose: a way to reach a named state, a way to stop simulation
// dead while rendering continues, and a way to make randomness repeat. Everything
// here is a real implementation — a no-op hook would silently capture a live,
// animating scene and every rerun would diff.

import * as THREE from 'three';

// mulberry32 — small, fast, seedable. Installed over Math.random only when a test
// asks for a seed, so shipping gameplay keeps the platform RNG.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Where each capture stands, and what it is meant to prove.
// y is a hint only — the player is dropped onto real ground before the shot.
const VIEWS = {
  'active-play': { pos: [-93, 34, -214], yaw: 0.9, pitch: 0.0, stage: 2, weapon: 'plank', kit: ['plank'] },
  combat:        { pos: [101, 76, -238], yaw: 3.6, pitch: 0.0, stage: 8, weapon: 'revolver', kit: ['plank', 'revolver'] },
  bolhao:        { pos: [472, 80, -905], yaw: 0.2, pitch: 0.03, stage: 6, weapon: 'revolver', kit: ['plank', 'revolver'] },
  bridge:        { pos: [262, 62, -60], yaw: 3.37, pitch: 0.0, stage: 9, weapon: 'shotgun', kit: ['plank', 'revolver', 'shotgun'] },
  shelter:       { pos: [-51.4, 10, 34.6], yaw: 2.2, pitch: -0.05, stage: 0, weapon: 'plank', kit: ['plank'] },
  // close on a figure in real gameplay lighting — a body is not judged from 30m
  figures:       { pos: [146, 70, -640], yaw: 3.2, pitch: -0.04, stage: 5, weapon: 'plank', kit: ['plank'] },
};

export function installTestHooks(ctx) {
  const frames = (n) => new Promise((res) => {
    let left = n;
    const step = () => (left-- <= 0 ? res() : requestAnimationFrame(step));
    step();
  });

  // Put the player on solid ground at a view, then let a few frames settle the
  // camera, the weapon sway and the light rig before anything is captured.
  async function goTo(name) {
    const v = VIEWS[name];
    // the prologue dialogue and the area card are opening flavour, not the state
    // under test — clear them or every capture is a screenshot of the same subtitle
    ctx.ui.endDialogue();
    ctx.ui.hideAreaCard();
    const y = ctx.world.groundAt(v.pos[0], v.pos[2], v.pos[1] + 6);
    ctx.player.teleport(v.pos[0], (y === null ? v.pos[1] : y) + 0.1, v.pos[2], v.yaw);
    ctx.player.pitch = v.pitch;
    const fy = y === null ? v.pos[1] : y;
    { const c = Math.cos(v.yaw), n = Math.sin(v.yaw), x = v.pos[0] - n * 0.1 - c * 1.35, z = v.pos[2] - c * 0.1 + n * 1.35; ctx.follower.teleportTo(new THREE.Vector3(x, ctx.world.groundNear(x, z, fy, 1, 1.5) ?? fy, z)); }
    if (ctx.story.stage < v.stage) ctx.story.setStage(v.stage);
    ctx.weather.setStage(ctx.story.stage, true);
    // a capture at stage N should carry the kit the player would actually have by then
    for (const k of v.kit) ctx.weapons.give(k, 24);
    ctx.weapons.switchTo(v.weapon); ctx.ines.wear();
    ctx.player.bandages = Math.max(ctx.player.bandages, 2);
    ctx.player.bricks = Math.max(ctx.player.bricks, 2);
    ctx.player.molotovs = Math.max(ctx.player.molotovs, 1);
    ctx.ui.setSupplies(ctx.player.bandages, ctx.player.bricks, ctx.player.molotovs);
    ctx.ui.setWeapon(ctx.weapons);
    ctx.setEnemiesActive(true);
    await frames(14);
    // story beats fire on entering a stage; clear their dialogue so the capture shows
    // the state under test rather than whatever line happened to trigger
    ctx.ui.endDialogue();
    ctx.ui.hideAreaCard();
    ctx.ui.prompt(null);
    ctx.player.yaw = v.yaw; ctx.player.pitch = v.pitch; ctx.weapons.down = 0;    // whoever spoke was looked at, with the weapon lowered
    await frames(2);
    // a capture framed into a wall measures the wall, not the game
    const clear = ctx.clearanceAhead();
    if (clear < 3) console.warn(`[capture] ${name}: only ${clear.toFixed(1)}m of clearance ahead`);
    window.__captureClearance = clear;
  }

  // Every clock a figure's pose is made from, set by hand: nothing left over from walking here.
  const still = (f, s) => { f.hush?.(); Object.assign(f.s, { phase: 0, amp: 0, run: 0, lunge: 0, reach: 0, crouch: 0, flinch: 0, fall: 0, look: 0, nod: 0, aim: 0, sit: 0, t: 0 }, s); f.pose(0); };

  const APPLY = {
    async title() {
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
    },
    async 'active-play'() {
      await ctx.start();
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
      await goTo('active-play');
    },
    async combat() {
      await ctx.start();
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
      await goTo('combat');
      ctx.weapons.aiming = true;
      await frames(8);
    },
    async bolhao() {
      await ctx.start();
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
      await goTo('bolhao');
    },
    async bridge() {
      await ctx.start();
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
      await goTo('bridge');
    },
    async shelter() {
      await ctx.start();
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
      await goTo('shelter');
    },
    async pause() {
      await ctx.start();
      await goTo('active-play');
      ctx.setOverlays({ pause: true, settings: false, craft: false, death: false });
      await frames(4);
    },
    async settings() {
      await ctx.start();
      await goTo('active-play');
      ctx.setOverlays({ pause: true, settings: true, craft: false, death: false });
      await frames(4);
    },
    async craft() {
      await ctx.start();
      await goTo('active-play');
      ctx.setOverlays({ pause: false, settings: false, craft: true, death: false });
      await frames(4);
    },
    async figures() {
      await ctx.start();
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: false });
      await goTo('figures');
      // Freeze first, then pose: while the sim runs it walks them straight back to
      // their patrol route and the shot ends up empty.
      ctx.setFrozen(true);
      const p = ctx.player.position;
      
      const pick = (type) => ctx.enemies.find((e) => !e.dead && e.type === type);
      const cast = [pick('errante'), pick('eco'), pick('corvo')].filter(Boolean);
      for (const e of cast) e.setActive(true);      // most of the city's crowd sleeps until its chapter
      // nobody else in the portrait: a passer-by stands somewhere new every time
      for (const e of ctx.enemies) if (!cast.includes(e) && e.group.position.distanceTo(p) < 40) e.group.position.y -= 60;
      cast.forEach((e, i) => {
        const x = p.x - 0.55 - i * 1.1, z = p.z + 3.4;     // to the right of her, where the lens looks past
        e.group.position.set(x, ctx.world.groundAt(x, z, p.y + 1) ?? p.y - 1.68, z);
        e.group.rotation.set(0, Math.PI, 0);   // face the camera
        still(e.figure, { phase: 1.0 + i * 0.8, amp: 0.6, t: 3 + i });
        e.setGhost(false);
      });
      // Beatriz stands for the portrait too: left to herself she is caught mid-breath, turning
      // to look at somebody, and the picture differs by a head's width from one run to the next
      const b = ctx.follower, bx = p.x + 1.15, bz = p.z + 2.3;
      b.teleportTo(new THREE.Vector3(bx, ctx.world.groundAt(bx, bz, p.y + 1) ?? p.y - 1.68, bz));
      b.group.rotation.set(0, Math.PI + 0.45, 0);
      still(b.figure, { phase: 0.4, t: 5 });
      await frames(2);
    },
    async death() {
      await ctx.start();
      await goTo('combat');
      ctx.setOverlays({ pause: false, settings: false, craft: false, death: true });
      await frames(4);
    },
  };

  const hooks = {
    states: Object.keys(APPLY),

    seed(n) {
      const rng = mulberry32((n | 0) || 1);
      Math.random = rng;
      return { seed: n | 0 };
    },

    async setState(name) {
      const apply = APPLY[name];
      if (!apply) throw new Error(`Unknown test state: ${name} (have: ${Object.keys(APPLY).join(', ')})`);
      ctx.setTestMode(true);         // no pointer lock, so no lock-lost auto-pause
      ctx.setFrozen(false);          // a previous capture may have left it frozen
      await apply();
      return { state: name };
    },

    // Stops simulation on the next frame boundary while rendering continues, so a
    // capture cannot drift into a different state while the shot is being set up.
    advance: (sec) => ctx.advance(sec),
    // For a portrait: everybody holds their breath and the lens stops easing, so that the same
    // scene is the same picture every time. Call it once the clock has been stopped.
    compose() {
      const P = ctx.player, I = ctx.ines, F = ctx.follower, W = ctx.weapons, gun = W.activeWeapon?.kind === 'gun'; P.vel.x = P.vel.z = 0; P.stepOff = 0; P.landDip = 0; P.shakeMag = 0; P.trauma = 0;
      ctx.follow.fresh = true; ctx.follow.update(0, P, W.aiming ? 'aim' : 'walk', { baseFov: 72, calm: true });
      Object.assign(I, { front: 0, turnRate: 0, gain: 0, wasV: 0, air: 0, guarding: 0, kick: 0, pitch: P.pitch, fresh: true }); I.acts.length = 0; const B = I.body; Object.assign(B, { v: 0, way: 0, aloft: false }); Object.assign(B.tilt, { x: 0, z: 0 }); B.hush();
      Object.assign(B.s, { phase: 0, amp: 0, run: 0, crouch: 0, flinch: 0, fall: 0, look: 0, nod: 0, aim: W.aiming && gun ? 1 : 0, t: 5 }); I.face = P.yaw + Math.PI; I.update(0);
      if (F.active && F.group.position.distanceTo(P.position) < 6) { F.figure.v = 0; F.figure.way = 0; const q = F.group.position; F.group.rotation.set(0, Math.atan2(P.position.x - q.x, P.position.z - q.z), 0); still(F.figure, { phase: 0.4, t: 5 }); }
    },
    setPausedForScreenshot(on) {
      ctx.setFrozen(!!on);
      return { paused: !!on };
    },

    setReducedMotion(on) {
      ctx.setReducedMotion(!!on);
      return { reducedMotion: !!on };
    },

    hideDebugUi() {
      ctx.hideDebugUi();
      return { hidden: true };
    },
  };

  window.__THREE_GAME_TEST_HOOKS__ = hooks;
  return hooks;
}

// Flat metric names are what the inspector's render-budget table reads; the raw
// nested `info` is kept for anyone profiling by hand.
export function installDiagnostics(ctx) {
  window.__THREE_GAME_DIAGNOSTICS__ = {
    get renderer() {
      const i = ctx.renderer.info;
      return {
        calls: i.render.drawCalls,
        triangles: i.render.triangles,
        lines: i.render.lines,
        points: i.render.points,
        geometries: i.memory.geometries,
        textures: i.memory.textures,
        programs: i.programs ? i.programs.length : null,
        info: i,
      };
    },
    get state() {
      return ctx.debugState();
    },
  };
}
