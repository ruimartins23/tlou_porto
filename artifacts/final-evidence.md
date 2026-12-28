# CINZA — verification evidence

Everything below was measured against this revision. Commands are runnable from the
project root with the dev server on `:5188` (`npx vite --port 5188`) or the production
preview on `:5199` (`npm run build && npx vite preview --port 5199`).

Test hooks are gated: they exist in dev, and in a production build only under `?qa`.
The player-facing build exposes no `__game`, `__settings`, or `__THREE_GAME_*` globals
(verified — see *Release gating*).

## Tooling added

| Script | What it answers |
| --- | --- |
| `artifacts/probe.mjs` | Reach a named state, optionally run JS in the page, screenshot. For A/B-ing a render question instead of guessing. |
| `artifacts/playtest.mjs` | Bot playtest: 27 assertions driven through real keyboard input. |
| `artifacts/progression.mjs` | Can the story actually be finished, stage by stage. |
| `artifacts/verbcheck.mjs` | Every player verb: takedown, throwables, heal, torch, reload, craft. |
| `artifacts/savecheck.mjs` | Save, reload the page, continue — does every field come back. |
| `artifacts/followercheck.mjs` | Does Beatriz keep up, stay above the floor, stay out of walls. |
| `artifacts/chasecheck.mjs` | Do chases get round corners, or wedge on geometry. |
| `artifacts/stuckcheck.mjs` | Is there anywhere the player cannot walk out of. |
| `artifacts/falltest.mjs` | Walk into every hole in the map; does anyone leave the world. |
| `artifacts/holecheck.mjs` | Where is the walkable surface missing, on a 0.5m grid. |
| `artifacts/floatcheck.mjs` | Any mesh isolated in mid-air with nothing supporting it. |
| `artifacts/audiocheck.mjs` | Does every cue make a sound, and does ambience follow the player. |
| `artifacts/groundcheck.mjs` | A/B the ground and line-of-sight queries against an unmerged scene. |
| `artifacts/perfcompare.mjs` | CPU cost per frame and worst-case draw calls, merged vs unmerged. |
| `artifacts/cellbench.mjs` | Does the merge cell size change anything measurable. |
| `artifacts/pointblank.mjs` | Damage across the whole range, from contact outward. |
| `artifacts/tour.mjs` | Walk 22 vantage points across six districts and photograph each. |
| `artifacts/shots.mjs` | Screen states at chosen viewports. |
| `artifacts/gatecheck.mjs` | Are the QA hooks actually absent from the shipping build. |
| `tests/visual.spec.js` | Pixel baselines plus measured-frame bands for seven states. |

Runnable as `npm run playtest / progression / verbtest / savetest / followertest /
chasetest / stucktest / falltest / audiotest / test:visual / inspect:canvas`.

`window.__THREE_GAME_TEST_HOOKS__` implements the canvas-inspector contract for real:
`setState` (11 states, throws on unknown), `setPausedForScreenshot` (stops simulation on
the next frame boundary, keeps rendering), `seed` (installs mulberry32 over `Math.random`),
`setReducedMotion`, `hideDebugUi`. `window.__THREE_GAME_DIAGNOSTICS__` publishes flat
renderer counters, per-frame CPU cost, and full game state.

## Canvas inspector — production build, real GPU

`ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro)` — not software rendered.

```bash
node tools/inspect-threejs-canvas.mjs \
  --url "http://127.0.0.1:5199/?qa" --state active-play --run-id ship-1 --seed 7 \
  --out artifacts/inspect/ship
```

| state | entropy | edge | lum mean | contrast | dominant | calls | tris | geo | tex |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| active-play | 4.99 | 0.442 | 44.2 | 80.2 | 0.128 | 663 | 82 972 | 790 | 117 |
| bolhao | 4.81 | 0.483 | 76.6 | 95.8 | 0.107 | 1194 | 117 174 | 1045 | 122 |
| bridge | 5.04 | 0.431 | 85.1 | 221.7 | 0.219 | 385 | 55 110 | 871 | 121 |
| combat | 5.58 | 0.517 | 88.8 | 190.2 | 0.087 | 453 | 68 628 | 885 | 120 |
| figures | 5.18 | 0.379 | 54.8 | 191.2 | 0.145 | 1016 | 115 760 | 996 | 121 |

Zero console or page errors in every state.

Thresholds: entropy ≥ 3.0 (worst 4.81), edge ≥ 0.04 (worst 0.379), contrast ≥ 60
(worst 80.2), dominant share ≤ 0.6 (worst 0.219). All clear.

### Before / after (same states, same tool)

| | entropy | edge | lum mean | dominant | draw calls |
| --- | --- | --- | --- | --- | --- |
| Largo, before | 3.64 | 0.200 | 27.8 | 0.354 | 2825 |
| Largo, after | 4.99 | 0.442 | 44.2 | 0.128 | 663 |
| Bolhão, before | 3.11 | 0.220 | 26.1 | 0.506 | 4536 |
| Bolhão, after | 4.81 | 0.483 | 76.6 | 0.107 | 1194 |

Edge density is the detail signal, and it is where the texture pass shows: rebuilding
granite, roof tiles and window reveals took Bolhão from 0.370 to 0.483 with no change
in draw calls.

## Over-budget rows and why

The render budget is a starting contract; these three overruns are deliberate.

**Draw calls (393–1202 vs 300).** This is an open connected city — six districts, no
loading seams — not a single arena. Worst-case calls across a full camera sweep in the
densest district fell 3961 → 1221 (−69%). About 105 of those are the shadow pass
(measured by disabling `shadowMap.enabled`). The remainder is mostly irreducible without
losing the art direction: every facade is its own procedural texture, so those meshes
have nothing to merge with. Measured cost is 2.9 ms of CPU per frame against a 16.7 ms
budget, so the overrun is not currently buying a frame drop.

**Geometries (785–1051 vs 300).** Merging bakes world-space geometry, so merged meshes
are unique; plus five per character. This trades memory for draw calls, which is the
correct direction here — triangles run at 15% of their own budget.

**Textures (121–127 vs 60).** Every house gets its own procedurally generated facade so
the row doesn't read as wallpaper. They are small canvases (256×128·floors), not 2K maps.

## Bot playtest — 19/19

```bash
node artifacts/playtest.mjs --url "http://127.0.0.1:5199/?qa"
```

Passes identically against dev and the production build, and was run three times in a
row to confirm it is stable rather than lucky.

| check | result |
| --- | --- |
| game reaches active play | started, unpaused, alive |
| W moves the player | 6.30 m in 1.6 s |
| player stays on the ground | y 13.68 → 13.68 |
| sprinting drains stamina | 100 → 73 |
| hold-C crouches | crouching, grounded |
| ground query returns sane heights | 0 bad of 129 points |
| torso shot damages | 62 dmg |
| headshot beats torso | 167.4 vs 62 |
| a hit stops time for a beat | sim advanced 0.130 s during a hit vs 0.200 s free, over the same 200 ms |
| a hit shakes the camera | 0.0105 rad of roll, trauma 0.47 |
| camera trauma decays | 0 after 0.9 s |
| enemies punch on contact and recover | scale 1.10 on impact, back to 1 |
| interactables are reachable | 52/52 |
| enemies patrol | 12/12 within the 80 m sim radius moved in 6 s |
| no enemy stuck in geometry | 0 buried |
| frame time holds up | median 16.7 ms, p99 17.6 ms |
| player can die | yes |
| respawn restores the run | hp 100 |
| console / page errors | none |

Locomotion is measured with the roster stood down: the capture hook arms all 37 enemies
and places the player beside two of them, so leaving them live measures an ambush rather
than the controls.

Hitstop and camera trauma are invisible in a screenshot, so they are asserted directly
against the simulation clock rather than inferred from a still.

## Regression: the static merge is behaviour-preserving

`walkables` and `occluders` hold direct mesh references and are raycast as arrays, so
merging the city is exactly the change that could break the ground and line-of-sight
queries silently. `?nobake` disables the merge for an A/B.

```
1485 ground samples across every district — 0 mismatches, worst delta 0.000
occluder ray hits — 392 baked vs 392 unbaked
solids / walkables / occluders counts — identical
```

## Performance

```bash
node artifacts/perfcompare.mjs
```

| | CPU per frame (median) | p95 | worst draw calls in a full camera sweep |
| --- | --- | --- | --- |
| unmerged (`?nobake`) | 3.4 ms | 3.9 ms | 3961 |
| merged (shipping) | 2.9 ms | 3.4 ms | 1221 |

Frame *delta* is vsync-capped at 16.7 ms in every configuration, which is why the game's
own FPS counter cannot show headroom — hence the CPU-cost measurement, now also published
in the diagnostics. The CPU saving here is 15% because this rig already had headroom at
1600×900; draw-call cost is resolution-independent, so the 69% call reduction matters most
where the CPU is the limit.

Merge cell size was A/B'd (40 / 56 / 96 / 160 m): larger cells cut calls but draw more
triangles, and CPU per frame was 2.8–2.9 ms in all cases. Left at 56 m, which culls best.

## Release gating

```
production build, no query string   __game false  hooks false  diag false  settings false
production build, ?qa               __game true   hooks true   diag true   settings true
```

No console errors either way. Build: `dist/index.html` 26.8 kB (6.7 kB gzip),
`dist/assets/index-*.js` 1.03 MB (305 kB gzip) — dominated by three.js. No external
assets, no API keys; every texture is generated procedurally at runtime.

## Determinism

Texture generators draw from the same seeded stream as world layout, so reseeding inside
one silently reshuffled the city — editing the granite texture moved buildings. All
texture generation now borrows the stream through `withSeed` and hands it back untouched,
so a texture edit cannot move the world. Checkpoint positions are authored constants, not
generated, so saves were never at risk either way.

## City tour

`node artifacts/tour.mjs` walks 22 vantage points across every district — shelter, both
quays, the praça, Rua de São João, the Largo, both ends of Rua das Flores, Praça de
Almeida Garrett, two angles inside São Bento, the Bolhão gate, hall and upper gallery,
the Sé approach and its west front, the Escadas do Codeçal, three points along the
bridge, the Gaia bank and the caves. Each stop records whether ground was found, how far
the player drifted from the asked position, whether they ended up inside a solid, and
the clearance ahead.

22 stops, 0 console or page errors, 0 stops inside geometry, worst drift 0.42m.

## Floating geometry

`node artifacts/floatcheck.mjs` runs against the unmerged scene and flags any mesh that
is isolated — no neighbouring geometry within 2.2m in any of six directions, and no
solid or floor plane supporting it within 2.5m below.

3690 meshes checked, 15 flagged, all 15 explained and none a defect: the stepped
underfill beneath the Rua de São João ramp (below the street by design), the bridge's
upper-deck approach spans (carried by the arch), wall-mounted pieces in São Bento and
the Sé, and the stacked segments of Torre dos Clérigos, whose boxes touch exactly so the
downward probe starts on the boundary.

Getting there took three wrong probes, which is worth recording: a plain downward ray
flags every window sill and balcony; `groundAt` only sees authored floor planes, so most
of the city reads as unsupported; and `world.solids` alone misses anything standing on a
floor plane. Support has to be the union of both.

## Audio

`npm run audiotest` — 9/9. Every sound is synthesised at runtime, so a missing switch
case fails silently: the call returns, nothing plays, nothing throws. The check taps an
analyser into the master gain with the ambience beds unplugged, so the only thing that
can move the meter is the cue under test.

All 41 cues produce output (quietest is the crouched footstep at 0.0055, which is the
point of it). The context unlocks on the start gesture. The volume slider reaches the
master gain. Per-district ambience follows the player: the quay mixes river at 0.30 with
no room tone, São Bento reverses it, the bridge brings the herd in, and the crossfade
eases over about a second and a half rather than cutting.

## Visual baselines

`npm run test:visual` — seven states, stable across repeated runs.

The first version of this suite was worthless: it passed with the ambient fill
deliberately cut from 1.25 to 0.4. A uniform lighting change moves every pixel a little
and no pixel a lot, so a loose per-pixel threshold sees nothing.

Tightening it made the suite fail its own baselines, reproducibly — which was the more
useful finding. The frames were not deterministic: states settle by running live frames,
so the ash, crows, boats and the sky's clock landed differently every run. Freezing for
a capture now pins the simulation clock and re-poses everything that drifts. With that
fixed the suite is stable at a threshold roughly four times tighter, and it catches both
regressions it was tested against — the lighting cut, and granite painting only a
quarter of its canvas.

Each gameplay state also asserts its measured character (mean luminance, edge density,
dominant-colour share), because those move when lighting or materials regress even where
a pixel diff is ambiguous, and they do not care about antialiasing.

## Combat feel, measured

Attacks used to land on the frame the range check passed — snarl and damage together.
They now telegraph: first hit 384ms after the enemy commits, behind a 360ms wind-up,
and stepping out of reach during it makes the swing miss.

Walking into two chasers at the Largo, from full health: survived 1.8s before, 2.2s now.
Running: 2.6s before, 3.0s now. This is still the ambush the capture hook creates — it
teleports the player beside two already-chasing enemies — so it is a worst case, not
normal play. The simultaneous double hit still exists when two commit together; the
damage numbers were left alone deliberately.

## Gameplay checks

| check | result |
| --- | --- |
| progression | prologue, stages 1–7, finale, `ended` true |
| player verbs | 11/11 — takedown, shiv, brick, molotov, bandage, torch, switch, reload, auto-reload, all three recipes |
| save / load | 19/19 fields restore, Continue offered, resumes on solid ground |
| follower | 21 stops across every district: never buried, never sunk, worst gap 4.2m |
| chases | 8/8 routes reach the player, none wedged |
| stuck | 62 tight spots beside walls, none inescapable |
| falling | 137 walk-ins to every hole in the map, worst drop 1.5m (was 23m) |
| contact range | revolver 167 dmg at 0.15m–16m; shotgun 549 → 419 with distance |

Enemy avoidance costs nothing measurable: with all 37 enemies active in the densest
district at 1600×900, chasing runs at 4.1ms of CPU per frame against 4.2ms patrolling.

## Input and interface

Driven with real key and mouse events (`npm run inputtest`, 8 checks), plus captures in
Portuguese and at 1024×600 (`artifacts/ui/`).

| found | fix |
| --- | --- |
| HUD stayed hidden after closing the notebook or the kit | overlay state now read from the DOM, not a flag assigned after the toggle ran |
| number keys, F and J worked behind the pause screen | only Escape reaches the game while paused or in settings |
| a click with the kit sheet open fired the gun | mouse ignores clicks when the player has no control |
| Settings' Close button sat below a 720-tall screen | sheet compacted, short-viewport media query; Close bottom 654/720 and 595/600 |
| a "Progress saved" toast landed on the dialogue choices | toast lifts while talking |
| pause-row primary button sat 5px above its neighbours | stacked-button margin no longer applies inside a row |
| a dialogue took the controls away while runners kept closing | infected hold while a line plays or the player is frozen |
| an enemy's wound-up swing survived a checkpoint reset | reset clears the attack |
| the gun barrel vanished into any wall closer than half a metre | the weapon draws in its own pass after a depth clear (`artifacts/ui/wall-shotgun.png`) |
| every shot whited out the whole frame for four frames | muzzle light 26 → 8 (13 shotgun), flash sprite sized to the muzzle (`artifacts/ui/fire-frame.png`) |

## Second player report: a floating attacker, a laggy feel, visual glitches

**Floating enemy.** Enemies and the follower snapped to the *first* floor a ray from
eight metres up could find. Under the Bolhão gallery that is the gallery, so an infected
on the hall floor snapped 3.6m up onto the walkway and attacked with horizontal range
checks only. `world.groundNear` now takes the floor nearest the feet (a floor overhead
counts only within 1.6m, which is the sunk-into-the-ramp case), and a strike requires
the bodies to be on the same level. `npm run raisedtest` places bodies under every raised
floor and requires them to stay down and a raised body to deal nothing.

**Frame time.** Measured with vsync off (`npm run perfprobe`), all enemies active:

| window | ratio | render size | frame |
| --- | --- | --- | --- |
| 1440×900 @2x | 1.88 | 2712×1695 | 7.4ms |
| 1440×900 @2x | 1.0 | 1440×900 | 7.2ms |

The game itself is not the cost on this machine; a 5K-class surface is (headless
Chromium spends ~17ms compositing a 5120×2880 backing regardless of what is drawn, so
that size cannot be measured here). Two defences shipped anyway: the presets now cap the
*rendered pixel count* (a 5K display renders at ~1.1x, a laptop keeps full sharpness),
and the loop scales resolution dynamically — down a notch when a second averages worse
than 17.5ms, back up under 10ms, never below 60% of the preset. `resScale` is in the
diagnostics state.

**Visual glitches.** Two systematic causes found and fixed:

- *Shadow shimmer.* The shadow camera followed the player by fractional texels, so every
  shadow edge re-rasterised on a new grid each frame and crawled as you walked. The rig
  now moves in whole texels along the fixed sun basis.
- *Z-fighting.* `npm run zfighttest` casts a ray down every 2m of the city and reports
  two faces within 4mm on the same plane. Found and fixed: the entire Bolhão north
  gallery (floor plane laid exactly on the underside boxes), the Flores kerb tops
  overlapping the hill masses, the bridge abutment top level with the deck, and any two
  neighbouring houses with the same floor count sharing an exact roof height.

## Third player report: pop-in, a sealed route, and geometry that made no sense

Nine defects, found from six player reports in one session. `npm run integritytest`
covers all of them.

**Every enemy carried a NaN transform for the whole run.** `windT` was never
initialised, and `updateWindup`'s guard `windT <= 0` does not reject `undefined`
(`undefined <= 0` is false), so the first frame computed `undefined - dt = NaN` and the
enemy's `rotation.x` stayed NaN for the rest of the session. A NaN world matrix does not
disappear — the GPU rasterises it as stray shards, which is the "random vertical pole"
the player photographed crossing the Largo de São Domingos, where six NaN errantes were
patrolling. Nothing in the suite could see this; the integrity check now scans every
node in the scene graph for a non-finite position, rotation, scale or world matrix,
after combat has exercised the code that writes them.

**The route to the Sé was sealed.** The alley ramp was still climbing when it met the Sé
terrace at y=28, leaving a 0.43m lip. The player can climb 0.25m and the game has no
jump, so the objective was unreachable. The ramp now finishes its climb at z=-86 with a
flat landing over the join; worst step on the whole alley is 0.17m.

| defect | cause | fix |
| --- | --- | --- |
| monsters appear out of nowhere | arming the city switched every enemy's mesh visible in one frame, some of them in the player's sightline | enemies in view are held frozen and hidden, revealed the frame they are out of sight; a 12m valve stops an invisible body being walkable-into, and is counted in diagnostics |
| bodies vanish on death | the death fall pushed the corpse 0.42m *down* while it rotated flat, burying it | the fall lifts by what the rotation costs; measured to rest on the floor |
| no way to tell which bodies are unsearched | nothing marked them | unsearched bodies carry the same faint glow as every other pickup, put out on searching |
| a cutscene opened mid-fight | story triggers only checked dialogue and freeze state | a beat waits while a hunter is committed or a hit landed in the last half second |
| roofs upside down | the slab tilt sign was inverted, lifting both eaves and dropping the ridge — a valley, not a gable | sign flipped; the eaves now land exactly on the wall top, which is what the existing height offset was written for |
| floating stones in São Bento | fungal growths were scattered up to 2.6m above the floor with nothing under them | they sit on the floor |
| a flickering line along the river | the quay edge top was exactly level with the cobbles | raised 3cm |
| crouch had to be held | — | crouch toggles, Shift stands you up, and the pose holds through a takedown instead of standing and dropping mid-kill |

## Playing the game instead of teleporting through it

Every test until now moved the player by teleport, so none of them could see whether the
city is actually walkable. `npm run playtest`-style harnesses proved the story *fires*;
they could not prove a player can *get there*. Two harnesses now walk it with the same
keys a player has, and collision decides what is reachable:

- `npm run walkthrough` walks a fixed route through all 22 landmarks in story order.
- `npm run playstory` presses Begin on the title screen and then follows the game's own
  objective marker, taking what it is offered, answering dialogue and fighting, until
  the game reports it has ended.

The first run found what teleporting had hidden for the whole project:

**The Mercado do Bolhão could not be reached on foot.** The market's only approach is a
corridor at x 7..15 running north to the gate at x=11. The plaza's north side is built by
`ruinRow`, which takes gap ranges for streets — and was called with none, so an unbroken
row of houses sealed the corridor's mouth. A walkability map of the approach showed the
row solid across the full width at z=-151.5 and no floor at all to either side of the
corridor. Stage 3 was unreachable by walking. The row now carries a gap at x 5..18,
aligned with the corridor walls at x=6 and x=16, so nothing new can be fallen into.

**The floating attacker had a second, deeper cause.** Snapping to the nearest floor
fixed enemies climbing *onto* a gallery. This run found the other half: the enemy ground
snap had a branch for a step up and a branch for a small drop, and a drop of more than
2.2m matched neither, so the position was simply left alone. An infected that walked off
the Bolhão gallery hung 3.6m over the courtyard indefinitely and fought from up there —
exactly the report. It now falls. `integritytest` places one over the drop and requires
it to reach the floor.

The same run exposed two harness faults worth recording, because both looked like game
bugs: firing every frame empties a six-round cylinder in a tenth of a second and then dry
fires forever (the bot appeared "stuck" in the Sé alley, which a walkability trace showed
was clear), and a single standoff position for the kill sweep can have no line of sight.

## Is the city connected? A walkability graph says yes

`npm run reachtest` stops guessing. Every square metre of floor in Porto becomes a node,
two nodes join when a body can actually get between them, and a flood fill from the
shelter reports what a player can reach on foot. Slopes are distinguished from ledges by
walking each metre in quarters — the Escadas do Codeçal fall 0.83m per metre, which is a
staircase to a player and a wall to a naive check.

The fill went from 33% of the city to 98.2% as two real barriers were found and removed:

| barrier | cause |
| --- | --- |
| Mercado do Bolhão sealed | the plaza's north house row was generated with no street gap, closing the market's only corridor |
| everything south of the station sealed | the praça parapet — added earlier in this project to stop a 22m fall — ran unbroken across the Sé alley mouth, standing 0.41m over the ramp against a 0.35m step limit |

The second one is worth naming plainly: it was introduced by an earlier fix in this same
project, and no test caught it, because every test until now teleported.

Seven names still come back unreachable and all seven were then checked by hand and are
fine: the player walks the Bolhão stair from the courtyard onto the gallery (22 → 25.6),
and neither `cBlade2` nor `note7` is inside a solid or missing a floor. The per-prop
window is conservative; the fill's job is finding sealed *regions*, and at that it found
what the earlier teleporting tests could not.

## Playing it end to end

`npm run walkthrough` now walks all 24 landmarks from the shelter to the Caves do Douro
on foot, fighting what it meets: **24/24 reached, 0 deaths, 32 enemies killed on the
way.** `npm run killtest` stands off from each of the 37 enemies in turn and shoots until
it drops: **37/37**, so nothing in the city is unreachable or unkillable.

Two things that looked like game bugs in earlier runs were faults in the harness, and are
recorded here so they are not mistaken for fixes: firing every frame empties a six-round
cylinder and then dry-fires forever, and aiming at a close target's chest from standing
height points the shot twenty degrees into the floor. Both made healthy enemies look
invulnerable. The route also needs the two waypoints along the Gaia ramp that a player
would use, because cutting the corner walks into the ramp's own parapet.

## The game finished, start to end, by playing it

`npm run playstory` presses Begin on the title screen and then plays: it walks to the
objective marker along an A* path through the same walkability graph `reachtest` builds,
takes what it is offered, answers dialogue, fights, bandages and respawns — until the
game says it has ended.

**Title screen to the ending in 181 seconds**, all eight stages, one death, 18 enemies
killed on the way. That had never been demonstrated before: the progression test proved
the story *fires* when you teleport onto each trigger, not that a player can get there.

Five progression defects came out of doing it, one of them able to kill a save outright:

| defect | why it mattered |
| --- | --- |
| the praça card is the only beat that ends stage 3, at radius 8 in a very large square | walking the natural line from Rua das Flores to the station door misses it, and stage 3 then never ends — the run is unfinishable. Now covers the approach, radius 16 |
| a beat crossed during a fight was discarded, not deferred | introduced by this project's own "no cutscenes mid-fight" fix. If the lost beat was the one advancing the stage, the game could not be completed. Beats are now postponed and played when the fight clears |
| combat suppressed beats at any chase within 46m, indefinitely | a corvo across the terrace could hold a stage closed forever. Now 14m, with a 12s release so a fight that never ends cannot stop the game |
| five stages pointed the marker at a routing waypoint short of the beat that ends them | you arrive at the marker with the objective unmet and nowhere to go. The marker now hands over on arrival, latched so it cannot flicker between the two |
| a mid-stage waypoint stayed the marker after you reached it | it hid the stage's real goal; it is cleared once reached |

Full suite after the changes: playtest 27/27, progression 5/5, verbs 11/11, save, follower
5/5, chases, stuck, falls, audio 9/9, input 8/8, mechanics, integrity 10/10, raised floors
4/4, z-fighting, kill sweep 37/37, visual 7/7, tour, and the walkthrough at 24/24 stops on
foot with no deaths.

## A new engine underneath

The renderer, physics, navigation, materials and people were replaced. **Numbers in earlier
sections describe the old renderer**; these describe this revision.

| What | Now |
| --- | --- |
| Renderer | WebGPU, with a WebGL2 fallback (`?webgl`): both boot with no console errors |
| Collisions | own solver: true slopes, sliding, vaulting; shelter to caves is 528m on foot |
| Light | baked sky visibility for every 2m cell (`tools/skylight.mjs`), eye adaptation |
| Surfaces | CC0 photo scans from Poly Haven; puddles mirror the houses around them |
| People | CC0 MakeHuman bodies on a full skeleton, hands that hold the weapon |

`npm run checks`: **18/18 green** on the final revision. `npm run test:visual`: **7/7**, twice in
a row, against pictures taken by an earlier run.

Frame cost at 2712x1695, headless, M4 Pro, graphics queue drained every frame (`npm run perfprobe`):

| Quality | Worst district |
| --- | --- |
| High | 15.7 to 16.2 ms over two runs (praca); 9.8 to 15.4 ms elsewhere |
| Medium | 13.6 ms |
| Low | 9.7 ms |

**The flicker scan was not doing its job.** It only understood boxes, and it always exited 0,
so it reported hundreds of pairs and passed. It now compares every opaque triangle in the city on a
25cm grid and fails when more than 0.25 m2 of two materials share a visible plane. The first run
found 96 places, 291 m2: a duplicated row of houses at the praca, hillsides level with the walls
in front of them, door sills level with the paving. All fixed; it reports 0.

**The picture test was not repeatable.** Grass was painted with unseeded randomness at every
launch, and fire ran on the wall clock (so it also kept burning behind the pause menu). Both fixed.
The brightness and detail bands for three states were set again for the new renderer, after
looking at the pictures.

## The real city, everybody's voice, and the first minute

**Everything above this line describes earlier revisions**: a squeezed 260 by 350 m city, a story of
eight stages and a set of checks since replaced. This is the current one.

| What | Measured |
| --- | --- |
| City | 6,063 real buildings at true size; 610 places on the way, all reachable on foot (`waytest`) |
| Story | thirteen stages played from the title to the ending by a bot on foot: about 4.4 km, on all three difficulties. It never died on normal, and died 12 times on the hardest |
| Checks | `npm run checks`: 24/24. `npm run test:visual`: 7/7 |
| Frame cost | 8.7 to 13.6 ms in the five places measured, 2712x1694, headless, M4 Pro (`npm run frames`) |
| First visit | curtain up after 15.1 s with every shader new to the machine (WebGPU, release build); WebGL measured earlier at 45.9 s |
| Voices | 844 recordings. Listened back to by a speech recogniser: about 5% of letters misheard in English, 7% in Portuguese |

**What playing the release build with a mouse found, and the checks had not:**

- The first line of the game was silent for anybody whose first click was Begin. The list of recordings was
  only fetched after a click. `voicetest` now begins cold, with the list held back, and fails on the old code.
- Nothing could be paused while somebody was speaking, although lines had begun to follow each other by
  themselves. The game also forgot which language had been chosen. `starttest` covers both.
- 631 stretches of wall, 4.5 km in all, were blank because a neighbour touched some other part of the same wall.

**What playing at normal speed found.** The story bot was slowed to real time, with sound, and photographed
every nine seconds. Nothing in the suite looked at a picture that was moving, and that was where the worst
flaw was:

- Motion between frames was kept in an 8-bit texture that cannot hold a negative number, so whatever moved
  left or up was taken to be standing still. While walking, 3.4% of the picture was plainly wrong: streaked
  paving, torn edges, balconies without railings. It is now about 0.2%. `motioncheck` measures it.
- The first frame measured motion against the shifted camera, for good. The bug above had been hiding it.
- During conversations the camera stayed wherever it had been left, often on a wall. It now turns to whoever
  is speaking, unless reduced motion is on.
- Streets tilted sideways, one point in ten by a quarter or more, because paths over the same open ground were
  settled at different heights. The map tool now joins them and levels each street from kerb to kerb.

**What the next player report found.** Slabs in the squares, a sound that grated, and a game that stopped
whenever anybody spoke:

- 220 flights of stairs had treads longer than a stride, up to several metres: a map marks a gentle ramp as
  steps, and the game built each "step" as a slab. Those stretches are paved as slopes now.
- Pavements were settled apart from their street, as much as 4 m lower beside Praça da Liberdade. 317 of them
  now belong to the street they run along, and each street is levelled from house front to house front.
- Cobbles were stretched down 7,500 m² of bank. Anything too steep to be a street is grass or earth.
  `groundtest` measures all three, and fails on both earlier versions of the map.
- Sunlight leaked along the joints of stone walls that face away from the sun, because the relief in their
  texture leans towards it: bright dashes in every dark room. A wall with its back to the sun now gets none.
- Puddles drew the outline of each step their reflection was searched in. Stairs ran on into the middle of the
  street. Market signs read backwards from behind. The top deck of the bridge was labelled as the bottom one.
- The hit sound was two square-wave beeps over a thud. It is now one of fourteen recorded blows, heard when
  the plank arrives, about a tenth of a second after the click, together with the damage and the jolt.
- Conversations took the controls away and froze the enemies. They no longer do, and every beat of the story
  survives being walked out of, fought through or died in: `talkcheck`.

**What opening it in the player's own browser found.** At 2556 by 1406, on a 144 Hz screen, a paused game was
drawing 92 frames a second, and had been for half an hour in a tab nobody was looking at. Beside it a second
copy of the game sat on its loading screen for minutes: the browser never got round to telling it that its
shaders were done. A paused game, or a title screen left in the background, now draws a few frames a second;
the loading screen keeps asking, and stops waiting after 15 seconds without news.

Walking up Rua de São João there also showed a strip of paving slabs a metre wide lying up the middle of the
road. The map had 70 of them, left over where two carriageways nearly touch. The builder now gives them to the
road (3 short ones remain), no height or shape in the map changed, and `groundtest` counts them.

## Third person, weight, and recorded sound

The game was first person until this revision. Now the camera follows Inês, and everything about bodies was
redone with it. `npm run thirdtest` measures it:

| What | Measured |
| --- | --- |
| Pace | walking 3.9 m/s in 2.8 steps a second of 1.4 m; running 7.0 m/s in 3.6 of 1.9 m; crouched 2.5 m/s in 2.4 of 1.0 m. The first version ran in two giant leaps a second |
| Feet | the planted foot slides 0 to 1 cm/s in all three. Crouched, it slid 5.5 m/s before |
| Weight | 0.45 s to a full run, 1.2 m to stop from one |
| Camera | 312 views in 13 places, most of them cramped: never behind a wall or under a floor, and she is in 96% of them |
| Aim | at 2, 2.5, 6, 12 and 22 m the bullet hits what the reticle is on |
| Falls | eight deaths on a square, a steep street, steps and against a wall: nothing under the ground, limbs keep their length, still within 2 s |
| Recordings | 86 files for guns, reloads, steps, falls and breakages, all present, none silent or clipped |

**Found on the way:**

- A brick that hit somebody stopped dead and hung in the air for eight seconds. Bricks also froze the instant they
  touched the ground. They bounce, tumble and settle now.
- Enemies' footsteps were counted by distance, not by their feet. They sound when a foot lands.
- The infected swung after the damage had already been done. The hand now arrives when the blow does.
- A footstep with no position on wet ground stopped the frame it was heard in. The bot on the hardest setting met it.
- Beatriz walked where the lens now hangs and filled a corner of the picture. She keeps to the left, and steps round
  if the view is turned onto her: 3 of 960 moments within 75 cm of the lens.
- `motioncheck` put the camera down by hand while the real one eased towards it, and called the result smeared. It
  now carries camera and body along as one piece: 0.2 % of the picture plainly wrong while moving.
- A controller's aim help measured from her eyes. The lens is behind her shoulder, so it pulled to one side.

**Is it harder this way?** The same bot played the whole story on the easiest setting in the last first-person version
and in this one: one death in each, 372 health lost against 520, plank 84 of 84 against 102 of 103, revolver 43 of 43
against 39 of 46. The misses were the bot's, aiming at a fixed height over infected who now stoop. An earlier run of the
new version died four times, so one run says little. On the hardest setting it finished with 13 deaths, and 15 in a later run (12 before).

Frames cost 9.5 to 11.9 ms in five places (84 to 106 a second), 2712x1694, headless, M4 Pro.

## Shopfronts, railings, trees and stone

Reported from play: barriers floating in Aliados, and shopfronts glitching in most streets.

**The shopfronts.** `zfightscan` only ever looked at what the main thread builds. The houses are built by workers, so
no check had ever seen them. `frontcheck` builds all 625 squares and looks for faces lying on one another: 136,509
overlaps before, 393 scraps (28 m2 in the whole city) after. The large ones were shut arches on public buildings,
drawn as pane, door and sill on one plane; neighbours sharing a wall plane, now 1 to 13 cm apart; and drainpipes,
balcony ends, eaves and church fronts lined up exactly with the wall behind.

**The barriers.** A railing took its height from the highest ground within 70 cm on either side, so on a slope it hung:
654 of 770 lengths had air under them, by up to 4.5 m. They are now cut every 1.2 m and follow the ground: 0 of 2,315.
Fifteen scraps under four metres long, left over in the map data and standing in the road alone, are gone.

**Thin bars.** A bar thinner than a pixel was drawn whole or not at all, and the railing blinked as you walked. Near by
it is still cut out hard; further off it is laid over the background by how much it covers. Share of the picture that
flickers in a one-step walk: Garrett 0.54 to 0.15 %, Aliados 0.96 to 0.39 %, Flores 1.63 to 1.45 %, Formosa 0.39 to 0.26 %.

**Glare on tiles.** Glazed tiles and panes mirrored the open sky even at the bottom of a narrow street, and white-tiled
fronts shone like lamps. They now look along the reflected ray for the house across the way, as the puddles do.

**Trees and stone.** Leaves were ovals drawn on a canvas; they are scanned leaves laid out on twigs, lit as one crown,
with sun coming through. The "granite" of every door and window frame was a plaster scan with noise on it; it now has
the grain of a scanned granite.

**Detail distance.** Detailed houses appear at 105 m, not 66. Frame time in Flores, Aliados and Dom Joao: 10.0, 12.6
and 9.5 ms before, 10.2, 12.8 and 10.2 at 106 m. Final version, five places: 10.3 to 13.0 ms (77 to 97 a second).

**Her back to the enemy.** Seen while playing in a real browser window: her body followed whichever way she moved, so
an infected that shoved her backwards made her turn away from it. With something hunting her within four metres she now
faces it, walking backwards or sideways, and turns only to run. `thirdcheck` has 16 parts.

Played in Ardia at 2556x1406, 42 s in chapter 2: 80 frames a second on average, 1 in 100 slower than 17.3 ms, three
kills, no errors, loaded in 13 s.

**Railings, measured on a walk.** The old measure stood almost still. The new one takes eleven frames of a walk,
then the settled picture from each of those places, and counts the railing pixels whose error jumps from frame to
frame: Flores 69%, Garrett 40%, Formosa 25%. The bars were cut out of a sheet, and past a certain size blended,
which left no depth or motion behind, so the smoothing lined them up on the wall behind. Now they are always
blended, and a stand-in that is never seen writes their depth and motion. After: 15%, 6%, 6%.

**A net over the distance.** Hills and far houses had a fine grid on them. It was ambient occlusion: its reach is
0.75 m, a pixel or two at that range, so it drew its own sampling pattern. It now fades out between 12 and 38 m.

**Plain walls.** Most of the blank walls in earlier photographs of Gaia were seen from inside houses, where nobody
can stand. Judged from the streets, three things were wrong: side walls had the colour of the front with a gable of
another colour, stains repeated every 2.1 m, and three sides of the wine lodge were bare. Side walls are now
weathered render or iron sheets, stains are irregular, and the lodge has buttresses, barred windows and a cart door.
`fronttest`: 442 scraps of overlap (393 before), limit unchanged.

**A picture test that nearly lied.** `--update-snapshots` keeps the old picture when the difference happens to
fall under the limit, so a change of 1.09% against a limit of 1% was "updated" without being written and
failed on the next run. Use `--update-snapshots=all`.

## The Sé, the edge of the map, and the last of the shimmer

**Railings.** Softening only the thinnest bars took the worst spot in Rua das Flores from 15 % of railing pixels to
6 %, level with Garrett and Formosa. Four other settings were tried and measured first; none of them helped.

**The edge of the map.** Streets used to run out into bare hills. The army's quarantine wall now stands just inside
the edge, from house to house and down to the water, solid to walk into, with a warning board where each street meets
it. Behind it rows of houses and trees climb the outer hills on both banks. All 610 places the story uses can still
be walked to.

**The front of the Sé.** Uneven hand-squared granite in place of small regular courses; quoins, arcaded string
courses, shafts and mouldings round the great arch; and a carved portal with paired columns, a broken pediment and a
figure in the niche. The wall no longer shows through the panels of the door.

**Played in a real browser window** at 2560 x 1410: 46 s in chapters 2 and 8, no errors, no frame over 27 ms, 65 to
68 frames a second. That was below the last version, and switching the new skyline on and off showed why: it was drawn
whole even behind the player. Cut into slices it costs 0.1 to 0.3 ms instead of up to 1.3, and the same street runs at
about 79.

**A check that measured the wind.** "The caves ring longer than the street" had failed now and then, and was put down
to a busy machine. It was recording everything that went through the echo, not only its own click. Each room is now
measured by itself: the caves ring a hundred times longer, and the check fails if the two rooms are swapped.

## The open ground in Gaia

Only 10 of the city's 2,145 mapped trees stood south of the river, and the yards behind the lodges were 8,000 to
10,000 m2 of bare earth each. They are now what eight years would have made of them: vineyards on granite posts in
rows along the slope, orchards, brambles, long grass, and earth going over to grass in ragged patches. Vines have
nothing solid in them, so they block nobody; only tree trunks do. Nothing tall was planted between the Morro and the
river, where the view of Porto is part of the story. Leaves hanging between the camera and the player are left out, so
she stays in sight among the vines. Frame time in the planted places: 8.3 to 9.9 ms.
Played in a real browser window at 2556 x 1406, 26 s of the Gaia chapter: 81 frames a second, no frame over 24 ms.

## Not covered

- **The sound, by ear.** Voices, music and echoes were checked by measurement and by a speech recogniser.
  Nobody has yet sat down and listened.

- **Mobile.** The game is pointer-lock + WASD and has no touch controls; it is a
  desktop target, so mobile viewports were not captured.
- **Difficulty tuning.** The bot found that two errantes landing simultaneously deal
  52 damage in one frame with no grace window (100 → 48 → dead in under two seconds).
  The lethality looks deliberate — `characters.js` carries an explicit balance note that
  fleeing should rarely work — so this was left alone and is flagged rather than changed.
- **The player's own display.** Every frame time here is headless. In game, P shows the real one.
- **Difficulty tuning** is still a judgement call left to the designer.

## The Corvos chapter, and what was really holding the speed back

Chapter 8 was the slowest measured. The time went on the processor handing the graphics card
about 900 separate orders a frame, not on the drawing itself.

| Played in a real browser, 2556x1406, same script | Before | After |
| --- | --- | --- |
| Chapter 8, 30 s, average frames a second | 67 | 100 |
| Chapter 8, slowest 1 % of frames | 20.6 ms | 15.8 ms |
| Chapter 11 (Gaia), average | 81 | 110 |

- **Shared buffers.** Streets (`src/city/arena.js`) and standing scenery (`src/city/batch.js`) are drawn
  from a few large buffers, with a list per camera of the pieces it can see.
- **The river's mirror rests** when no river is in the picture.
- **Values shared by everything** (clock, rain, sun) are sent once a pass instead of once per object.
- **Plain draws.** The browser checks every indirect draw with a program of its own; these are now
  issued directly.
- **Time comes from the screen.** Each step used the moment the code ran, which wandered by 0.70 ms;
  it now uses the frame's own time stamp (0.05 ms).

The old drawing is still there with `?loose`, which is how the two were compared: 0.01 to 0.26 % of
pixels differ, all of them where a character breathes. The WebGL fallback keeps the old path.

## Wind

`src/engine/wind.js` is one wind for everything: gusts that travel in from the sea, stronger as the
clouds close and the rain starts. Grass bends by its height, leaves sway and tremble, the rain slants
with it, the sound of it follows, and `src/engine/strays.js` lets leaves go from the trees near you.
"Reduced motion" cuts it to less than a third. It runs on the game's clock, so a pause holds it still.

- **No smearing.** The picture is steadied from frame to frame, so every moving leaf also says where it
  was a frame ago. Without that a gale turned the vines to blocks.
- **No added flicker** on a walk through the vineyard: 2.2 % of the picture with no wind, 2.2 % in a
  breeze, 2.5 % in a gale. The reference has to be taken with the wind held at the same moment,
  otherwise plain movement counts as flicker.
- **No cost worth measuring.** At 2556 x 1406: chapter 8 at 103 frames a second (103 before), chapter 11
  at 108 (109 before).
- **Puddles in the storm** still held a tenth of the sunset, which read as patches of sun on the road.

## Hair, and props that had lost their shape

The patches on Beatriz's head were studio lights photographed into the scanned hair, brightened until
they went flat. `tools/hair.py` keeps only the direction of the strands from the scan and paints them
again from root to tip, for Beatriz, Ines, Amparo and Amelia, with eyebrows to match.

- **Soft edges.** Strands thinner than a pixel are scattered and the smoothing turns that into softness
  (`src/engine/thread.js`). In low quality there is no smoothing, so the edge is cut clean instead.
- **Skin under clothes** is removed (`tools/tuck.py`), so it cannot poke through a shoulder.
- **Props.** The basket had been cut to so few triangles that only threads of it were left, and the
  manhole cover was no longer round. All 43 were checked on one sheet; three were made again.
- **Speed,** old and new run one after the other: chapter 8 at 102 and 100 frames a second, chapter 11
  at 108 and 109.

## A new run

The old one was a stylised clip, bent at the waist, with its stride squeezed to two thirds to fit the
speed. `tools/runs.mjs` now takes one good step from a recording of a real person (CMU Graphics Lab
Motion Capture Database, 09_09 for a jog and 78_12 for a fast run) and joins it to its own mirror image,
so the stride has no seam and no limp. Everybody runs on it: Ines, Beatriz, the soldiers, and the
infected, who keep a broken upper body on top.

| At full speed, 7 m/s | Before | After |
| --- | --- | --- |
| Steps a second | 3.4 | 3.7 |
| Length of a step | 2.1 m | 1.9 m |
| Stride stretched from the recording | 0.66 | 1.19 |
| Feet sliding on the ground | 0 cm/s | 0 cm/s |

## Things that hung over the hills

`artifacts/hangcheck.mjs` builds all 637 squares of the city in full and measures the foot of every
upright face against the ground under it. It is now one of the checks.

| Hanging in the air | Before | After |
| --- | --- | --- |
| Stairs | 504 m | 0 |
| Walls and foundations | 774 m | 0 |

- **Stairs** took the height of the uphill side for their whole width. Each tread now lies on the ground
  under its middle, reaches only as far as the slope allows, and is solid down to the earth.
- **Houses** were founded on the ground at their corners, and the hill can dip between two corners.
- **Chimneys** of L-shaped houses could stand over the yard, and roof ends could poke past a sharp corner.

## Slopes, and the stairs that climb them

What was wrong, and what was done:

- **Saw-toothed paving.** What is too steep to pave was decided from the ground as it is stored, in flat
  facets two metres wide, so the edge of the paving followed every facet. `tools/banks.mjs` reads the
  slope as a smooth surface and draws the line along it: 3,082 m2 of paving went back to the hill,
  5,854 m2 of grass scraps in the middle of streets went back to paving. Level ground was not touched.
- **Edges made of squares.** Each half metre now also carries how much of its surroundings is paved,
  so a path across a field has an edge that is a line at any angle. Grass thins into bare earth over a few
  metres instead of stopping.
- **Stairs without steps.** Cutting yesterday's hanging treads back to what the hill allowed left some
  flights on the steepest banks with no steps at all. A stairway is now one steady climb from foot to
  head with equal risers and landings, whole treads, a rough stone wall down to the ground on the low
  side and a kerb on the high side. Where it doubles back the two flights share the corner.
- **Feet on the treads.** The player, Beatriz and the infected walk on the stairs themselves; before, they
  walked on the hill underneath.
- **Dark triangles on banks.** Ground steeper than about fifty degrees was painted by the rules for walls,
  one facet at a time. Now a hillside stays ground, and near a cliff it changes grain by grain.
- **Capping stones** on walls had no underside, and from below you saw the sky through them.

`artifacts/staircheck.mjs` walks 185 flights, up and down, in the middle and along both edges, and again
as if there were only the hill. It fails if a stair is worse than no stair. Result: none worse, three
that could not be climbed before now can. 33 of the 841 walks are pinched by houses that all but touch,
the same number as without any stairs.

## Dots in the grass, gaps in the stair walls

- **Dots.** Grass thins into earth through a grain of dots that was the same in every frame, so it stayed
  visible. The grain now changes every frame, and the step that joins frames together turns it into a
  smooth blend.
- **Gaps.** Where a stairway turns, the outer corner was only filled for sharp turns. Now it is filled for
  any turn, and the dark lines in the walls are gone.

## A sharper picture

- **Size.** Quality is now set in points instead of a share of the window. At high quality the picture is up
  to 7.4 million points instead of 4.6, and 3.3 million of them are lit each frame instead of 2.4. On a 5K
  screen the old picture was stretched by the browser to fill the window, which made everything soft.
- **Sharpening.** `crisp` in `src/engine/render.js` brings back the edges that joining frames softens. It
  works before the glow and the film grain. It is at full strength when the view rests and at a tenth while it
  moves: at full strength all the time, a walk down Rua das Flores twinkled twice as much as before (2.66
  against 1.24, measured by comparing every frame with the settled picture from the same spot).
- **Scans.** Ten materials went from 1024 to 2048 points: paving, asphalt, earth, grass, roof tiles, boards,
  rust, bark and mossy plaster. Drawing and loading take as long as before (9.2 ms and 11 s with both).

- **Speed,** played on a 5K screen: chapter 8 at 81 frames a second and chapter 11 at 73, against 102 and 109
  with the smaller picture.

## Hair

- **Strands.** `tools/hair.py` now writes down which way every strand runs. The light uses it: the shine is a
  ring round the head that moves as she turns, not a smooth patch.
- **Movement.** `src/engine/hair.js` finds the part that hangs free, a ponytail or a braid, and
  `src/engine/people.js` treats it as a weight on a string: it lags behind a turn, streams in a run, leans in
  a gust, and never goes through the back.
- **Loose hairs.** A few single hairs stand off the head. They are never drawn thinner than one point of the
  picture, or they would come and go as dots, and they are left out from more than 4.5 m away.

## More that moves in the wind

- **Trees** lean as a whole, trunk, branch and leaf together: hardly at the foot, up to 45 cm at the crown.
- **Washing** hangs under some of the windows. It lifts away from the wall in a gust, waves run down it, and
  the sun comes through it.

## Quality settings and the sun

Changing the quality in the middle of a game used to put out the sun until the page was loaded again. Every
material had been built around the old shadow maps, and those were thrown away. The maps are now resized
where they are. `artifacts/qualitycheck.mjs` measures the sunny and the shaded side of a street on every
setting; the version before fails it.

## The whole game, played from start to finish at normal speed

25 minutes and 5.4 km on foot in a real browser window on a 5K screen, with the fights fought. It reached the
end with no errors. What it found that the short tests had missed:

- **Somebody out of thin air.** An enemy whose chapter began while you were looking at its spot was held back
  until you were twelve metres away, and then simply appeared. Now whoever belongs to the next stretch of
  street is already there before it comes into sight, and anybody who is late comes round the nearest corner,
  out of view and at least fifteen metres away (`roundTheCorner` in `src/main.js`). The story bot fails if
  anybody appears in plain sight or stands in the air, and it fails on the version before.
- **Sound that slowed the game.** If the sound card stalls, no voice ever reports that it has ended. Each one
  was kept and moved about on every frame, until that took nine tenths of the time and 78 frames a second had
  become 13. A voice now ends when its time is up, and nothing is moved unless it has to be. `audiocheck.mjs`
  stalls the sound on purpose.
- **Checkpoints.** A death at the top of Aliados cost 250 metres. A new one is made every 75 metres or so, as
  long as nobody is near, everywhere but on the bridge.
- **Things that looked wrong.** Pale discs that stood for fungus in the station are now brackets like the ones
  on the infected; the curtain in the shelter has a weave and torn edges and moves in the wind; the grass comes
  up to the side of the steps; and tram wires on the bridge no longer end in mid-air.

- **Bodies inside bodies.** The infected walked on until they were 40 cm from her, which is inside her, and for
  a third of a crowded fight one of them stood in her or in the pack. They now stop at arm's length, and
  whoever is too near is moved off (`keepApart` in `src/characters.js`): the infected from her, from her pack
  and from each other, and Beatriz from all of them. The player is never pushed, and as many blows land as
  before (17 in the same fight). `crowdcheck.mjs` watches it.

Played again with all of this in place: the end again, no errors, nobody out of thin air, 9 deaths against 11.
Frames a second, by chapter, on the 5K screen: 78 to 82 in the first four, 84 in the station, 82 in Aliados, 80
at the market, 76 at Clérigos, 76 on the way to the cathedral, 87 on the bridge, 86 on the hill, 80 in Gaia, 70 in the last cave.
(The first run had other browsers working beside it, so the two are not a fair comparison.) The fix for bodies
came after this run.

## The bench on the hill

Inês used to name the towers of Porto with her back to them. Now the two of them sit down, side by side, with
her pack on the grass and the Clérigos and the Sé on the skyline in front (`sit` in `src/story.js`, `sat` in
`src/engine/people.js`, `sitting` in `src/engine/follow.js`). Everything else on the screen goes away until they
get up.

## A sprint that runs

The recording was fine; what the game did with it was not. Her hips were hung from whichever foot was lowest, so
they dropped and sprang back at every step. When she moves they now keep the path they were recorded on, and the
legs make up the difference with the ground. A foot is let go when its leg has no length left, instead of dragging
the body down after it. The pelvis turns with the thigh in front, the steps are a little quicker, the pack and the
gun on it lag and settle, and a gun or a plank is carried low.

| at a sprint | before | after |
|---|---|---|
| sharpest change in the path of the hips, in a thirtieth of a second | 11.6 cm | 3.1 cm |
| rise and fall of the body | 9.1 cm, in jerks | 6.5 cm, a smooth wave |
| steps a second | 3.7 | 4.0 |
| turn of the hips | 2 degrees | 7 degrees |

`thirdcheck.mjs` measures the hips, and fails the version before. Everybody who runs shares this: Beatriz, the
soldiers and the infected.

## Streets without humps

The elevation data is one height every thirty metres, taken from above, so it has roofs and trees in it. Beside a
tall building that left banks across streets that are flat: a ridge four metres high down the middle of the Avenida
dos Aliados, humps beside the market, a dip before the bridge.

`tools/humps.mjs` treats a street as a stiff strip and the big squares as one sheet, and lets them settle between
the things that may not move: stairs, bridge ends, the floors of the halls, the river bank. Real slopes stay. It
then measures every street again, and wherever one came out worse it is put back as it was.

- Aliados, Liberdade, the square in front of the station and Dom João I are each one even slope, and so is the way
  down to the bridge. In the squares and avenues the worst ridge was 1.95 m and is 0.20 m.
- Over all 89 km of street, the length more than 15 cm out of line with itself went from 5.0 km to 3.6 km. Most of
  what is left is in back lanes and on real drops, such as the Calçada da Serra under the bridge.
- A save made on the old ground wakes on the new (`footing` in `src/save.js`); `savecheck.mjs` tries one three
  metres too low and one three metres too high.
- `groundcheck.mjs` measures ridges, and fails the ground before.

## Footpaths in Gaia

On the Gaia side the survey saw cliffs, houses and the bridge as one lumpy hill, and the paths went up and down with
it. Three things were done, all in `tools/humps.mjs`:

- **Every path is even along its own length** (`EVEN`). Where two ways pass close by at different heights, the ground
  belongs to the one whose edge is nearer. A few roads the survey has no idea of are laid by hand (`LAID`): the two
  that leave the avenue by the monastery, the path at the edge above Calçada da Serra, and Rua da Barroca with the
  pavement that runs a storey above it. Where such a road has a drop beside it, a wall holds it up.
- **The terrace of the Serra do Pilar** is one gentle slope, where it was a trough up to twelve metres deep.
- **Calçada da Serra runs under the bridge.** The mound the survey made of the bridge's end is cut back to a stone
  abutment, and the street and the footpath go through beneath the deck, as they do in Porto.

| Gaia, 18.6 km of street and path | before | after |
|---|---|---|
| more than 15 cm out of line with itself | 979 m | 663 m |
| more than 30 cm out of line | 322 m | 89 m |
| the worst place | 14 m | 0.6 m |
| jolts over 12 cm, every path walked both ways | 285 | 6 |
| walks that stop short, of 802 | 136 | 128 |

The 128 are where the map ends and where houses stand on a mapped line; none is new.

**Blank patches on steep banks.** A steep bank was painted from above or from the side, whichever a pixel fell to, and
where neighbours differed the graphics card took the jump for a huge distance and used the smallest, one-colour copy of
the picture. The size is now worked out from the ground itself.

## Streets in Gaia that ran into houses

34 walks stopped short inside the town, at 18 places. Now 11 do, and none of those is a shut street: they are parked
cars in the open that can be walked round, and paths that end at the edge of the quay.

- **Two houses stand over a street**, in Rua da Barroca and in the lane behind Rua Primeiro de Maio. Their ground
  floor is an archway now: a pier each side, an arch of cut stone at both ends, boards and beams overhead, and the
  street paved through (`lift` in `building()`, `archway()` in `src/city/shape.js`).
- **Thirteen lines of the map** clipped a corner, a bridge pier or the port lodge. `artifacts/reroute.mjs` finds the
  shortest open way round and `tools/detours.json` keeps it. Seven more ran wholly inside a building and are left out.
- **The lower road of the bridge** hung two metres over both squares, so nobody could step on it, and walkers in Gaia
  met its underside. Each end lies level with its own square now, starts at the water's edge, and the quay wall and
  the low bracing of the arch stop on either side of it. Both stumps can be walked to the break and back.
- A floor that goes out over the water level with the bank is no longer taken for the river (`_bank` in `physics.js`).
- Nobody parks a car where it would leave less than a metre to get by.

`artifacts/opencheck.mjs` walks the nine places both ways, then every street and stair in Gaia.

## Streets in Porto that nobody could get along

A walk that stops is not a street that is shut: most of the 295 stops on this bank were a car or a bench in the open.
`artifacts/passcheck.mjs` asks the real question. It follows every line of the map against everything solid in the
game, and where something stands on it, looks for a way past over ground a person can walk. Thirty stretches had none.
Now none of the 2,200 streets on either bank is shut.

- **Passages.** OpenStreetMap marks where a street goes through a house. `tools/passages.mjs` cuts those houses in
  three along the line and stands the middle part on an arch: Rua da Arménia, Pátio do Bolhão, the way down to the
  Barredo, the garage on the hill, the long passage into the courts, one off Rua dos Mártires. The hospital's gatehouse
  is on arches all round, and a path goes straight through a ruin.
- **Lanes.** Along ten lanes of the old town the surveyed outlines left less than a person's width. The line goes to the
  middle of the gap and the fronts step back from it, by 0.8 m at most.
- **What was left lying about.** Rubbish, crates and bins shut seventeen lanes. Nothing solid is put against a wall now
  unless there is a clear metre beside it (`by()` in `src/city/dress.js`).
- **Lines.** Fifty-three go round what stood on them now, and sixty-four that lay inside halls, stations and shopping
  centres are off the map. The first cut took ninety-six, and with them the only link round the cathedral: the arrow
  then led the player to the foot of a wall, and the story bot walked up and down there until it gave up. `artifacts/netcheck.mjs`
  compares the network of two maps; run it whenever a line comes off.
- **Loose ends.** A piece of street that comes within six metres of the rest is tied to it (`Ways`), so the arrow can use it.
- **Stairs.** Three climbs too steep to walk are stairs, and a flight in the Barredo leaves its lane a landing.
- **The bridge.** The iron legs stop whoever walks into them where the arch comes down to the quays.

## The bumpy lanes of Porto

Levelled one street at a time, the old town stayed bumpy: a lane there is thirty metres long, begins on a stair and
ends at a corner, and all three were held where they were. `tools/lanes.mjs` takes every street and stair on this bank
as one net joined at its corners, 2,206 lines, and settles them together. A street bends as little as it can; a stair
keeps its shape and leans with what it stands on; two ways over the same paving are level; and where a street would
come out steeper than it went in, the net gives way. Then the ground is fitted to it, and what lies beside follows.

| Porto side | before | now |
|---|---|---|
| street that bends by more than 15 cm in 12 m | 2,456 m of 69,612 | 290 m |
| by more than 30 cm | 514 m | 51 m |
| steeper than 20 / 30 / 40 / 60 % | 183 / 37 / 17 / 4 m | 97 / 17 / 6 / 0 m |
| jolts over 12 cm in 141 km walked both ways | 1,104 | 74 |

- **Rua dos Caldeireiros** sagged by two metres in the middle and rose again; it runs down evenly now. **Santa Catarina**
  had a mound as high as a person where the survey saw awnings and trees.
- The first try was too stiff: a line that ends beside a square ran on past the mark and left a pit at the corner. The
  second was too timid and left four times as many bumps. How far a street may be stretched straight is 17 m.
- What is left lies against something that does not move: the shelter's door, the river wall, the foot of a stair.
- Gaia, the squares, the halls and the bridge are as they were, to the centimetre.

`groundcheck.mjs` measures the lanes, and fails the ground before.

## Eight years empty

- **Rooms.** Every open door and broken window has a room behind it: floor, back wall, a bit of furniture, light that
  falls off with depth. It is worked out for each pixel from where the eye is, so it costs no geometry (`interior.js`).
- **The camera** changes shoulders in a lane too narrow for it, and somebody who stands in front of the lens fades.
- **Cloth.** The rucksack is scanned canvas with folds, piping and stitches, and everybody's clothes have a thread.
- **Badly hurt**, the colour goes out of the picture from the edges in. The middle stays clear, so a fight can be read.
- **Walls** carry notices, missing people, search marks, paint, rain and soot. All of it is in Portuguese.
- **Eyes.** They look at whoever they are dealing with, rest, dart and blink. The infected do not blink. The slit
  between the lids is measured on each face, so a shut eye shuts.
- **Birds.** Gulls circle over the river; pigeons, gulls or crows come down on open ground and go up when somebody
  walks at them, runs, or fires. A flock that goes up on its own means that something else walked there.

| ms a frame, 1280 x 720 | Flores | the quay | Aliados | Santa Catarina | Gaia |
|---|---|---|---|---|---|
| before all of it | 9.7 | 8.4 | 10.6 | 9.3 | 8.8 |
| after | 10.1 | 9.2 | 10.8 | 9.8 | 9.2 |

**A shared value replaced by accident.** Every surface asks how much sky reaches it, and a pass over the scene gives
that to any material that has set no shade of its own. The new canvas set one, for its folds, so indoors the rucksack
shone as if it hung in the open. The reference picture of the market caught it. Anything with an `aoNode` of its own
must multiply it by `skySeen`.

**What "no deaths" meant.** The story bot walks with its health held at full, so that it tests the way and not the
fights; in that mode it cannot die. Run with `fight` it takes its wounds: it finishes the story, and dies about eight
times on the way.

## Stepping aside

An enemy has always drawn back before it struck, and there was nothing to do about it but trade blows or run. Now
Space, with somebody within reach, is one quick step of two metres: the way she is moving, or straight back. The blow
goes past, whoever threw it stumbles after it and stands open for a second, and a plank in that second does 77 instead
of 48. It costs breath, and cannot be done out of breath. The view turns by as much as the step takes the enemy round
her, so it stays in the picture. It is taught once, the first time somebody comes close, whatever chapter that is in.
`npm run checks` has it as `slip`: every direction, all three kinds, in lanes and on the edge of the quay.

## What lies in the street

Cans, bottles and now and then a football lie about the city, always the same ones in the same places until somebody
moves them. A foot sends them off: they bounce, ring, turn across the way they roll, go down the hill and stop against
what stops them. Running into one is heard up to fifteen metres away; creeping only nudges it. The dead and the Corvos
kick them too, so a can that rattles behind you is somebody. `npm run checks` has it as `litter`: 201 kicks in twelve
places, all of which must come to rest on the ground and outside the walls.

## Standing still

The recording of somebody standing was made braced for a fight: fists shut, arms out, feet apart, and nothing moved for
as long as you stood there. Now the weight goes from one leg to the other every five to ten seconds, the arms hang, an
empty hand is open, and the chest rises. After a sprint the breath comes fast and from the shoulders, with the mouth
open, and takes several seconds to go. Beatriz and the Corvos stand the same way; the dead do not.

## The last bumps in the streets

The figures given before for bumps were too kind. They were taken along each street but left out its first and last six
metres, so a hump at a corner was never counted, and the worst of all, 1.8 m at the Vitória lookout, was one. Measured
again as somebody walks, straight on through every corner and on both banks:

| metres of street, of 76 km, out of line with six metres either side | by more than 15 cm | by more than 30 cm |
|---|---|---|
| before | 1,141 | 198 |
| after | 620 | 52 |

`tools/lanes.mjs` now takes both banks and every corner as one net. What is left is some fifteen places held by
something that cannot move: the foot of a hall, the river's edge, the top of a cliff.

**Steps nobody should have to climb.** Walking all 182 km in the game found the other kind of bump. The decks of the
bridge stood 20 to 40 cm above the squares they come out on, and now lie level with them. A stair that a path joins, or
crosses, now starts at that path's edge and at its height. Jolts of more than 12 cm went from 78 to 35.

**A cliff is two places at once.** Levelling a street from edge to edge took in the ground beside it, and beside
Calçada da Serra that was the top of a cliff ten metres up, so the street rose to meet it. Points on another level no
longer count.

## The camera in tight passages

Walking down a lane was never the trouble; looking round in one was. Measured by turning the real camera right round in
211 places narrower than two metres (`npm run checks` has it as `tight`):

| in a lane | before | after |
|---|---|---|
| sudden jumps in one full turn | 10.9 | 3.2 |
| time she is out of the picture altogether | 62% | 45% |

- **It feels ahead.** The lens used to learn of a wall by meeting it. Now it looks a little further round, the way you
  are turning, and starts to come in as early as it needs to in order to arrive gently.
- **It picks its side by depth.** It used to choose a shoulder by the room beside her. Round a corner one side has the
  street behind it and the other a wall, so five places are tried a moment ahead and the roomiest one wins.
- **It stays at her shoulder.** Close to, it used to rise over her head, which put her below the picture even with room
  beside her. It rises now only when there is none, and takes in a little more to either side.
- **She fades.** Within half a metre she was switched off, shadow and all. Now she and the rucksack are let through grain
  by grain, only where the lens would be inside them, and the shadow stays.

`thirdcheck` asked whether she was switched on; it asks now whether she can be seen.


## The steep banks, and what it takes for a city to look real

The banks above the river were one stretched picture of grass. They are now made of what is there: scanned granite
cliffs, boulders and slabs, set into the slope by its own steepness, with ivy, ferns, nettles and broom growing where
there is soil, more of it the longer nobody has walked by. The Porto side had bare lawns between its paths; it has
465 trees, 2,263 shrubs and 9,570 clumps of grass it did not have before, none of them on a path or in front of a lookout.

- **Houses on a slope have level floors.** Windows used to climb the hill with the street. Now the floors hang from the
  eaves and the ground floor takes up the difference, as in the real city.
- **Roofs are lit.** Seen from across the river, every roof read as standing in the shade of its own house. Where the sun
  gets to is worked out apart for them (`tools/shade.mjs`).
- **Puddles show the street.** They mirrored the sky and nothing else. Now they look the reflected ray up in the last
  finished picture, and only what is not in it falls back to the sky.
- **Grass is blades**, round the player, bending in the same wind as everything else.
- **Cars.** Three bodies, whole, burnt, and as the black taxis with the green roof, 248 of them, in place of one shape
  made of boxes. None is parked through a railing any more.

**It had to be paid for.** All this took the two heaviest places from 83 and 87 frames a second to 62 and 66. The card's own
clock showed why: the main picture lit every leaf, and then the leaf in front of it. A first pass already
works out what stands nearest at every point, so now the picture begins with that, and nothing hidden is lit.

| frames a second, 2712 x 1694, no limit | before | with everything in | nothing hidden is lit |
|---|---|---|---|
| Guindais, the steep gardens | 83 | 62 | 77 |
| Gustave Eiffel, under the cliff | 87 | 66 | 72 |
| Cordoaria, under the plane trees | 94 | 74 | 90 |
| Rua das Flores | 96 | 89 | 93 |
| Aliados | 92 | 83 | 84 |
| Jardim do Morro | 114 | 93 | 105 |

**Two traps.** Things you see through, railings above all, leave the mark of a solid sheet in that first pass on purpose, so
the picture turned black between their bars until it learnt to leave them out. And in the shader language used here, a
value first worked out inside one branch does not exist in the other: with it, everything outside a puddle went black.

**What the checks found.** `front` counted 32,856 places where two walls lay on one plane: each of the new gables began two
centimetres below the top of the wall it stands on. `hang` took the stone over a tall shop window for a wall in the air; it now
looks for the wall to the left and the right of it first.

## Ten gigabytes

One copy of the game took ten gigabytes. Measured as macOS counts it, over every process the browser starts:

| megabytes | before | after |
|---|---|---|
| most, while loading | 9,459 | 4,128 |
| walking about | 10,125 | 4,103 |
| the page itself | 3,484 | 1,358 |
| the graphics process | 6,444 | 2,543 |
| what the card was asked to hold | 3,293 | 1,198 |
| walking about in a window of 5112 x 2812 | 10,257 | 3,723 |

The first five are at 2712 x 1694. It starts as fast as it did: in about 13 seconds, or 20 on the first visit, while the
computer makes the shaders.

Next to none of it was the city. It was the same things kept twice, or kept in the size they were easiest to write in.

- **Pictures are pressed on the card.** The 64 pictures the city is covered with are 46 megabytes as files and 962 opened
  up. The card can read pictures packed four to one without opening them, but the packing is slow to work out, so the
  game now has the card do it (`press.js`) as each picture arrives, four at a time.
- **Nothing is kept twice.** Every shape and picture was held once by the page and once by the card, for ever. Now the page
  lets go as soon as the card has it (`thrift.js`).
- **A lamp is one lamp.** Every single lamp, cask, crate, covered car and rubbish bag was written out in full. Each kind
  is kept once now, and stamped wherever one stands (`stamp.js`).
- **Small numbers are written small** (`city/bytes.js`). Which way a wall faces and what colour it is took 24 bytes a
  corner. They take eight, and no picture changed by it.
- **One echo at a time.** Eight kinds of place had their echo running from the start, ten megabytes for every second each lasts.
  Now there is one for where you are, and two in a doorway.
- **No glass over the picture.** The dark corners, the red when she is struck, the pulse when she is nearly dead, and the
  pause and death screens even while hidden were each a sheet the size of the window that the browser kept two or three
  times over. In a window of 5112 x 2812 that came to between 550 and 1,500 megabytes, up and down with every blow. The
  engine paints the first three now, at no cost, a hidden screen is really gone, and it stays at 290.
- **Programs are made in a queue.** The first picture asks for four hundred at once, and the card's side holds two
  megabytes for each until it next clears up: a gigabyte and a half, for half a second. Now 32 are made at a time.

**Three traps.** Whoever waits in a queue has to be written down as they were when they asked: one material casts every
shadow and is turned inside out for some of them, and by the time its turn came it was somebody else's. Every shadow in
the city came out 20 centimetres wider, which no check noticed and the reference pictures did. A tidy-up set for half a
second later has to ask whether there is still anything to tidy. And giving lists back by hand, instead of waiting for
the browser to clear up, made the page 300 megabytes larger, so that was taken out again.

**It does not grow.** The whole city twice over, 120 places: 3,671 MB after the first round and 3,664 after the second.
Reloading the page gives the graphics memory back within two seconds, so there are never two games at once.

**The picture is the same to the eye.** 32 views, indoors, in the rain and by torchlight, old against new: 0.6 of 255
apart on average and 1.4 at most, where two runs of the same version differ by 0.3. As fast as before, too: within three
frames a second at all six places.

## Arms that bend as arms bend

"When switching weapons the animation is horrible. The player's arms basically bend inside and backwards." They did. A
weapon used to change place in a single frame, from the pack to the hand, while a recording made for something else ran
over the arms and was blended with whatever they were doing. A blend of two poses is not a pose: half way between an arm
held out and an arm behind the back is an arm nobody has.

- **The whole of it is made now** (`draw.js`): what she has goes to where she keeps it, the hand goes on to the next, and
  the next comes up. About 0.8 of a second, 0.6 with somebody after her. The plank has two loops down the side of the
  pack, the revolver a holster across the chest, and the sawn-off a scabbard on the right thigh (`gear.js`).
- **An arm can only be put where an arm goes** (`limb.js`). Shoulder, elbow and wrist are worked out from where the hand
  has to be. The elbow is a hinge and folds one way, and the forearm takes half of every turn of the hand.
- **Her hand is on it when she takes it.** Within a centimetre and a half at a run, and the weapon settles into it rather
  than appear there.
- **It costs what it takes, and that is not held against her.** A change was 0.28 of a second and is twice that now with
  somebody after her. The bot that fights its way through the whole story died 9 times before and 10 to 13 times after. So
  the clock that spaces out the enemies' blows waits while her hands are full, for 0.4 of a second, and that has to be
  earned again over the next three: 9 and 7 times. Changing to and fro is no shield, six blows in seven seconds.
- **She can change her mind** half way, be struck, climb, bind a wound or throw something, and it carries on from where
  her arm is. A trigger pulled, or a reload asked for, on the way is done when the gun is up.

Looking at every frame of that showed the same kind of thing elsewhere, and it is mended too:

- **The blow with the plank** showed her standing idle for one frame in the middle, and the recording stepped a metre
  forward and a metre back. It lands where the damage does now, with a step of 36 centimetres.
- **The same blow on the run** turned her chest 159 degrees over legs that ran straight on, because it was recorded with
  both feet in it. A back follows fifty degrees freely now, and never more than eighty.
- **Climbing** went over twice: the recording has two metres of its own, on top of hers, and took them back in a tenth of
  a second at the end.
- **Bandaging and making things** was a recording of somebody pressing a button. She winds it round her forearm now.
- **Throwing** was done with the hand that had the weapon in it. It is the free hand now, and what is thrown leaves that
  hand, 0.28 of a second after the key, for the middle of the picture.
- **The hand under the sawn-off's barrels** was turned 100 degrees at the wrist. The forearm takes its half now: 60.
- **Raising a gun** began at full speed, a quarter of the way in the first frame. It has a start and an end.
- **Being struck**, anybody's whole body was in the pose of it one frame later, the head up to 60 centimetres away. It
  takes three frames to go through them, and an arm that was about to strike sinks instead of vanishing.

| from frame to frame, all 42 changes | |
|---|---|
| elbow, off the one way it goes | 0 degrees |
| elbow, folded | 133 degrees at most (a person manages 145) |
| wrist, bent | 52 degrees at most (a person manages 70) |
| anything, hand or weapon | 11 metres a second at most (a blow with the plank: 28) |

**The trap, three times over.** Two turns that are half a circle apart are as near one way round as the other. Asked
afresh on every frame, "the shorter way" can be the one and then the other, and the arm is somewhere else a sixtieth of
a second later. It was there in 11 of the 42, at 30 to 40 metres a second, and on a sheet of films it looked perfectly
well. So which way round is settled when a movement sets out, and kept. That is a trap as well: settled while she was
still turned from the blow, it sent a collar bone the long way about, nearly the whole circle, and the shoulder flew off
for a frame. It may be asked again now whenever only one of the two is to be seen. The third was the blow on the run,
one time in three: a chest that far round is half a circle from the one that runs, and no way of asking helps. It had to
be a pose a person can be in first. And bones mixed each for itself are not a limb: a forearm is mixed as it sits on the
upper arm, a collar bone as it sits on the chest (`lay` in `motion.js`).

**And one about measuring.** The check "aimed" without a gun ever going up, twice over: once because a conversation was
running, and she is at ease then, and once because somebody had killed her while the streets were being loaded. A check of
something has to ask whether the thing took place.
`artifacts/armcheck.mjs` measures all of this.
