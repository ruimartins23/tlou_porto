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
| `artifacts/playtest.mjs` | Bot playtest: 15 assertions driven through real keyboard input. |
| `artifacts/reachcheck.mjs` | Can the player stand inside every interactable's prompt radius? |
| `artifacts/groundcheck.mjs` | A/B the ground and line-of-sight queries against an unmerged scene. |
| `artifacts/perfcompare.mjs` | CPU cost per frame and worst-case draw calls, merged vs unmerged. |
| `artifacts/cellbench.mjs` | Does the merge cell size change anything measurable? |
| `artifacts/shots.mjs` | Screen states (title, pause, settings) at chosen viewports. |
| `artifacts/gatecheck.mjs` | Are the QA hooks actually absent from the shipping build? |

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

## Not covered

- **Mobile.** The game is pointer-lock + WASD and has no touch controls; it is a
  desktop target, so mobile viewports were not captured.
- **Difficulty tuning.** The bot found that two errantes landing simultaneously deal
  52 damage in one frame with no grace window (100 → 48 → dead in under two seconds).
  The lethality looks deliberate — `characters.js` carries an explicit balance note that
  fleeing should rarely work — so this was left alone and is flagged rather than changed.
- **Visual regression baselines.** The capture set exists and is deterministic
  (seeded + frozen), but no Playwright snapshot suite was committed.
