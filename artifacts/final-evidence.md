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

`window.__THREE_GAME_TEST_HOOKS__` implements the canvas-inspector contract for real:
`setState` (11 states, throws on unknown), `setPausedForScreenshot` (stops simulation on
the next frame boundary, keeps rendering), `seed` (installs mulberry32 over `Math.random`),
`setReducedMotion`, `hideDebugUi`. `window.__THREE_GAME_DIAGNOSTICS__` publishes flat
renderer counters, per-frame CPU cost, and full game state.

## Canvas inspector — production build, real GPU

`ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro)` — not software rendered.

```bash
node ~/.claude/skills/threejs-qa-release/scripts/inspect-threejs-canvas.mjs \
  --url "http://127.0.0.1:5199/?qa" --state active-play --run-id final-1 --seed 7 \
  --out artifacts/inspect/final
```

| state | entropy | edge | lum mean | contrast | dominant | calls | tris | geo | tex |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| active-play | 5.17 | 0.469 | 50.4 | 86.7 | 0.131 | 656 | 81 392 | 785 | 121 |
| bolhao | 4.99 | 0.370 | 83.6 | 99.7 | 0.098 | 1202 | 118 602 | 1051 | 127 |
| bridge | 5.09 | 0.379 | 90.1 | 221.8 | 0.211 | 393 | 55 324 | 872 | 126 |
| combat | 5.47 | 0.519 | 94.5 | 186.7 | 0.092 | 457 | 68 580 | 884 | 126 |
| figures | 5.28 | 0.420 | 54.4 | 185.4 | 0.159 | 1023 | 114 406 | 1000 | 127 |

Zero console or page errors in every state.

Against the scorecard's "evidence against" thresholds: entropy ≥ 3.0 (worst 4.99),
edge ≥ 0.04 (worst 0.370), contrast ≥ 60 (worst 86.7), dominant share ≤ 0.6 (worst 0.211).
All clear.

### Before / after (same states, same tool)

| | entropy | edge | lum mean | dominant | draw calls |
| --- | --- | --- | --- | --- | --- |
| Largo, before | 3.64 | 0.200 | 27.8 | 0.354 | 2825 |
| Largo, after | 5.17 | 0.469 | 50.4 | 0.131 | 656 |
| Bolhão, before | 3.11 | 0.220 | 26.1 | 0.506 | 4536 |
| Bolhão, after | 4.99 | 0.370 | 83.6 | 0.098 | 1202 |

## Over-budget rows and why

The budget table is a starting contract; these three overruns are deliberate.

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

## Bot playtest — 15/15

```bash
node artifacts/playtest.mjs --url "http://127.0.0.1:5199/?qa"
```

Passes identically against dev and the production build.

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
| interactables are reachable | 52/52 |
| enemies patrol | 12/12 within the 80 m sim radius moved in 6 s |
| no enemy stuck in geometry | 0 buried |
| frame time holds up | median 16.7 ms, p99 20.2 ms, 402 calls |
| player can die | yes |
| respawn restores the run | hp 100 |
| console / page errors | none |

Locomotion is measured with the roster stood down: the capture hook arms all 37 enemies
and places the player beside two of them, so leaving them live measures an ambush rather
than the controls.

## Regression: the static merge is behaviour-preserving

`walkables` and `occluders` hold direct mesh references and are raycast as arrays, so
merging the city is exactly the change that could break the ground and line-of-sight
queries silently. `?nobake` disables the merge for an A/B.

```
1485 ground samples across every district — 0 mismatches, worst delta 0.000
occluder ray hits — 395 baked vs 395 unbaked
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

## Not covered

- **Mobile.** The game is pointer-lock + WASD and has no touch controls; it is a
  desktop target, so mobile viewports were not captured.
- **Difficulty tuning.** The bot found that two errantes landing simultaneously deal
  52 damage in one frame with no grace window (100 → 48 → dead in under two seconds).
  The lethality looks deliberate — `characters.js` carries an explicit balance note that
  fleeing should rarely work — so this was left alone and is flagged rather than changed.
- **Visual regression baselines.** The capture set exists and is deterministic
  (seeded + frozen), but no Playwright snapshot suite was committed.
