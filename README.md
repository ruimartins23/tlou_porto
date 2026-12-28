# CINZA — uma história do Porto

**A The Last of Us–style third-person survival narrative set in a post-outbreak, ruined Porto.**
Runs purely in the browser, on its own small engine over **Three.js + WebGPU**. The historic centre is the real one, street for street and at full size: 6,063 buildings, the stairs, the hills and the river gorge, on both banks. The stone, the props and the people's bodies start from public-domain scans; everybody speaks, in English and in European Portuguese.

> Eight years since the spores came up the river and the bridges closed. Porto is a walled ruin of moss and ash — and you, **Inês Moura**, know every stone of it. Tonight your oldest friend is dying in a cellar on the Cais da Ribeira, and what he asks of you weighs more than the city: his daughter, **Beatriz**, and a notebook that could end the plague.

---

## The game

You play Inês, a smuggler escorting a girl and a cure across the corpse of the city, from Rui's cellar on the Ribeira to the wine caves of Gaia. It is a stealth-survival journey of about four and a half kilometres on foot, with a branching ending: what you carry, who you spare, what you promise, and what you decide about the girl and the notebook all change how it ends.

Twelve chapters, along streets you can find on a map of Porto:

**The Quay** (Cais da Ribeira) → **The Climb** (Rua de São João, Largo de São Domingos) → **Street of Flowers** (Rua das Flores) → **The Last Train** (São Bento) → **Field Hospital Three** (Avenida dos Aliados) → **Barter Only** (Mercado do Bolhão) → **The Bells** (Cordoaria, Clérigos) → **Corvos** (the Sé) → **Page Twelve** (the upper deck of the Ponte Luís I) → **The Hill** (Morro, Serra do Pilar) → **The Far Bank** (Gaia) → **What Crosses** (the caves).

There is more off the road than on it: an old woman in the market, a boat, a wall of letters, and twenty-one written things left behind by people who are not coming back for them.

### Three things hunt you
- **Errantes** (runners) — fast, they see and swarm you. Loud, and they bring friends.
- **Ecos** (clickers) — blind but lethal; two hits and you're gone. They hunt by sound alone. Crouch, or die.
- **Corvos** (scavengers) — a coordinated human gang holding the Sé. They take cover, peek to shoot, flank, shout to each other, and rally the moment one of them spots you. Leave one of their dead in plain view and whoever finds him calls it out, and they search in earnest.

## Features

- **Stealth that thinks** — enemies patrol, hear your footsteps, investigate noises, and **search the area** where they lost you before giving up. Spot one Corvo and the whole gang converges.
- **Listen Mode** (hold `V`) — TLOU-style focus: the world drains to cold monochrome and enemies glow through walls, colour-coded by how alert they are.
- **Stealth takedowns** — approach an unaware enemy from behind and take them silently.
- **Sprint stamina** — you can outrun a chaser in a burst, but not forever; sprinting is loud and drains fast.
- **Improvised arsenal** — a nail-studded plank (with real hit feedback), a revolver, a sawn-off shotgun, distraction **bricks**, **molotovs** that pool into fire and clear a whole pack, and **shivs** that kill anything up close even when it has already seen you.
- **Crafting** (`X`) — scavenge rags, alcohol, blades and scrap, then build bandages, molotovs or shivs. Components are shared between recipes, so every craft is a real choice.
- **Scavenging** — search the bodies you put down for parts, ammo and bandages. Scavengers came equipped; the infected only carry what they died holding.
- **Survival economy** — scarce bandages, ammo, and throwables scattered across the ruins.
- **21 hidden notes** — the city's last writings, telling the story of how Porto fell, for you to find.
- **A paper map** (`M`) — the real street plan, where you have walked, the way on, and what Inês has pencilled over it.
- **Voices** — every line is spoken, in both languages. The Corvos talk among themselves; the infected still mutter the last thing they were saying; Beatriz warns you about what is behind you. Everything shouted is captioned.
- **Nobody stops the game to talk** — conversations go on while you walk, search and swing. They break off when a fight starts and pick up after it. Only a question that needs your answer holds the world still.
- **Weather** — a storm comes in over the course of the evening. Rain hides your footsteps. The wind rises with it: grass, vines and trees lean, the rain slants, and leaves blow down the streets.
- **Over her shoulder** — the camera walks behind Inês, comes in close when she aims, slips past walls instead of through them, and looks down over her head when she is backed into a corner. You see what she carries and where she keeps it: the plank in two loops down the side of her pack, the revolver in a holster across her chest, the sawn-off in a scabbard on her right thigh. Changing from one to another is the whole of it, put away, taken and brought up, and a trigger pulled on the way goes off when the gun is up.
- **Bodies with weight** — recorded human movement for everyone, with each foot planted where it lands. She leans into a turn and needs a moment to start and stop. Nobody dies the same way twice: they fall from the pose they were in, the way the blow sends them, onto whatever is really there.
- **Sound you can place** — guns, reloads, blows, steps and falls are recordings, and each comes from where it happens: late from far away, dull behind a wall, and different on stone, earth, iron, boards and water.
- **Readable combat** — a directional arc shows which way a hit came from, the crosshair tells you when a melee swing will connect, and shots land exactly where you aim.
- **Light** — sun that bounces off the house across the street, eyes that adjust when you go indoors, haze with shafts in it, puddles and a river that mirror the real city.
- **Ambience that changes with the ground under you** — the river on the quays, wind across the terraces, room tone and dripping in the station and the cellars, the herd rumbling under the bridge. Every place has its own echo, and a guitarra portuguesa keeps you company when nothing is hunting you.
- **Taught by playing** — the opening lessons wait for you to actually crouch, listen and craft rather than flashing a message you can miss, and step aside on their own if you already know the game.
- **Saves and settings** — checkpoint saves, about every 75 metres when nobody is near, with Continue on the title screen; three difficulties; sensitivity, field of view, brightness, separate volumes for voices and music, reduced motion, and a graphics-quality preset.
- **Controllers** — Xbox and PlayStation pads, with their own button labels.
- **Fully bilingual** — English / European Portuguese, switchable live, and remembered.

## Run it

Requires [Node.js](https://nodejs.org/) (v18+).

```bash
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser and press **Begin**.

To build a static production bundle:

```bash
npm run build     # outputs to dist/
npm run preview   # serve the built bundle locally
```

## Controls

| | |
|---|---|
| **W A S D** | Move |
| **Shift** | Sprint (uses stamina) |
| **Space** | Vault what is in front of you. With somebody on you: step aside from the blow, the way you are moving, or back. Whoever struck is left open for a second, and the next blow with the plank does more than half as much again |
| **C** | Crouch (sneak) |
| **V** | Listen / focus |
| **Mouse** | Look |
| **Left click** | Attack / fire |
| **Right click** | Aim |
| **1 2 3** | Switch weapon |
| **E** | Interact / stealth takedown / shiv kill / search a body |
| **R** | Reload |
| **Q** | Throw brick (distraction) |
| **G** | Throw molotov |
| **H** | Bandage (heal) |
| **F** | Flashlight |
| **X** | Crafting kit |
| **J** | Notebook (collected notes) |
| **M** | Map |
| **P** | Frame counter |
| **Esc** | Pause |

**Tips:** Aim for the head. Take them silently from behind. Runners are loud; walkers live longer. The ecos can't see you — but they hear everything.

## Tech

- **[Three.js](https://threejs.org/)** — WebGPU rendering, falling back to WebGL2 by itself (`?webgl` forces it)
- **[Vite](https://vitejs.dev/)** — dev server & bundler
- **WebAudio** — guns, steps, blows, voices and music are recordings made ready by the tools below; rain, wind and the river are synthesised as you play

The engine lives in [`src/engine/`](src/engine/): `physics.js` (solids, slopes, sliding, vaulting), `nav.js` (the map enemies and Beatriz walk by), `render.js` (the frame: shadows, contact shading, bloom, grade), `temporal.js` (one clean picture out of many small ones, standing or moving), `glance.js` (the last picture kept small, for puddles to mirror), `shadows.js`, `materials.js` (scanned surfaces that weather and run with damp, car paint, tree bark, grass), `bounce.js` and `skylight.js` (light off the houses, and how much sky every corner sees), `air.js` and `rain.js`, `people.js` (skinned bodies), `eyes.js` (where they look, and blinking), `interior.js` (the rooms behind the windows), `birds.js`, `meadow.js` (blades of grass round the player), `litter.js` (cans and bottles that a foot sends rolling), `press.js` (pictures made small on the card itself), `thrift.js` (nothing kept twice), `stamp.js` (a lamp, a cask or a crate kept once, however many there are), `motion.js` (recorded movement, blended by speed), `limb.js` (an arm that bends only as an arm bends), `ragdoll.js` (falling), `follow.js` (the camera behind her), `rehearse.js` (everything drawn once behind the loading screen, so nothing is drawn for the first time in play), `water.js`.

The city is built by [`src/city/`](src/city/), square by square, in workers: `shape.js` (where walls stand), `front.js` and `build.js` (houses, roofs, trees), `land.js`, `crag.js` and `relief.js` (scanned rock on the banks), `wild.js` and `creep.js` (what has grown over it all), `bodywork.js` and `cars.js` (parked cars, taxis, wrecks), `herd.js` (one thing drawn many times, at the level of detail its distance asks for), `arena.js` (the room the nearest squares are written into) and `bytes.js` (how small a corner can be written). The game is the rest of [`src/`](src/): `script.js` (every word of the story) and `story.js` (what makes it happen), `characters.js` (enemy AI and Beatriz), `crowd.js`, `company.js`, `player.js`, `ines.js` (what her body does about it), `draw.js` (putting one weapon away and taking the next), `hands.js` (throwing, bandaging), `gear.js` (what the weapons sit in), `pack.js`, `weapons.js`, `sounds.js`, `weather.js`, `voice.js`, `barks.js`, `music.js`, `echo.js`, `audio.js`, `pad.js`, `paper.js` (the map), `ui.js`, and `main.js` (the loop).

### Making the parts that are made ahead of time

| | |
|---|---|
| `node tools/porto.mjs <osm.json> <dem.tif>` then `node tools/bounce.mjs` | the city, its ground and its light, from an OpenStreetMap extract and a Copernicus elevation tile. Run both after changing how the map is read. `public/skylight.bin` holds the light of the four halls, which do not move |
| `node tools/banks.mjs` | the line where paving gives way to the hillside, drawn smooth. Run it after `tools/porto.mjs` |
| `node tools/passages.mjs` | run before `humps.mjs`: cuts an archway through every house that a street of the map goes through, sets house fronts back along the lanes where two outlines left less than a person's width, and turns the climbs too steep for a path into stairs |
| `node tools/humps.mjs <folder with the ground.bin and light.bin that banks.mjs left>` | takes the humps out of the streets, lays the big squares as one even slope, evens every path in Gaia along its length, builds the walls where a path runs beside a drop, and opens the street under the end of the bridge. It also writes `public/porto.bin`. Run it after the line above, then `node tools/lanes.mjs` |
| `node tools/lanes.mjs` | the streets and stairs of both banks as one net, drawn as smooth as the hill allows, corners included, with the ground fitted to it. Run it once after every run of `humps.mjs`, then `node tools/shade.mjs` and `node tools/bounce.mjs`. With `WHY=1` it prints what holds each bend that is left. The corners of the squares and the roads laid by hand, which both tools go by, are in `tools/places.mjs` |
| `node tools/shade.mjs` | where the sun gets to, over the whole city, roofs in the distance included |
| `node artifacts/netcheck.mjs old.bin new.bin` | after any change to `public/porto.bin`: which streets have come loose from the network the arrow follows, and where the way has grown long |
| `node artifacts/reroute.mjs x1,z1,x2,z2 [write]` | finds every street in a rectangle that runs into a house, a pier or a hall, and the shortest open way round it; `write` adds it to `tools/detours.json`, which `humps.mjs` reads. Houses that stand over a street are listed in `ARCH` there |
| `node tools/people.mjs <makehuman> [who…]` | the people. Run the next two after it, in this order |
| `python tools/tuck.py public/people [who…]` | takes away the skin that clothes hide, so none of it shows through |
| `python tools/hair.py <folder of MakeHuman hair> public/people [who…]` | paints the hair and eyebrows strand by strand, following the scans |
| `python tools/plants.py <folder of scans> public/tex/leaves.webp public/tex` | the long grass, the vines and the scrub, laid out from scanned blades and leaves |
| `node tools/crags.mjs <folder of scanned rocks>` | the rock of the steep banks: scanned cliffs, boulders and slabs, each at three or four levels of detail. With `cars` at the end, the steel wheel of the cars |
| `node tools/wild.mjs <scans> <leaf sets> <empty folder>` then `python tools/wild.py <that folder> public/tex/wild` | ivy, ferns, nettles, broom and what else grows over the banks and the ruins |
| `python tools/washing.py public/tex/washing.webp` | the washing left hanging under the windows |
| `node tools/props.mjs <folder of glTF props>` | the props |
| `tools/voices/` | the voices: `lines.mjs` lists every line in the script, `make.py` speaks the new ones and listens back to check them. A line that is rewritten has to be recorded again, or it is read in silence |
| `node tools/motion.mjs <folder of the animation packs>` | the way people move: takes the clips the game uses out of the animation packs and fits them to our skeleton |
| `node tools/runs.mjs <folder of BVH files> [jog=09_09] [sprint=78_12]` | the run, from recordings of people running. Run it after the line above |
| `tools/voices/hits.py <punches> <wood> public/voice/hit` | the blows, cut and layered from recordings |
| `python tools/sounds.py <recordings> public/sound` | guns, reloads, steps on every kind of ground, falls and what breaks |
| `python tools/birdsong.py <recordings> public/sound` | gulls, crows and wings. Run it after the line above, which writes the list it adds to |
| `node tools/marks.mjs` then `python tools/marks.py` | what is written and pasted on the walls: `public/tex/marks.webp` |
| `python tools/music/make.py` | the music |

### Checking it

With the dev server on port 5188 (`npx vite --port 5188`):

| | |
|---|---|
| `npm run checks` | thirty-nine checks, two at a time, in about ten minutes (`LANES=1` for one at a time, while you are using the computer). One of them plays the whole story on foot, and one compares the picture while you move with the same view at rest |
| `npm run groundtest` | stairs, slopes, streets, pavements and stray strips of paving, read from the map files in a second. Run it after rebuilding the map |
| `npm run thirdtest` | the pace and planting of her steps, the camera in tight rooms, bullets against the reticle, falling bodies, bricks, and every recording |
| `npm run fronttest` | the whole city as the workers build it: no two faces on one plane, no railing with air under it |
| `npm run test:visual` | seven pictures compared with the last accepted ones |
| `npm run frames -- id,x,0,z,yaw,pitch` | what a real frame costs, standing there |
| `node artifacts/firstvisit.mjs` | how long the loading screen lasts on a machine that has never seen the game |

## Credits

Scanned materials, sky and props from [Poly Haven](https://polyhaven.com/), leaves and granite grain from [ambientCG](https://ambientcg.com/) (LeafSet010, LeafSet017, LeafSet024, LeafSet027, LeafSet029, Foliage001, Foliage002, Granite002A), the canvas, leather and wool from Poly Haven's [hessian_230](https://polyhaven.com/a/hessian_230), [fabric_leather_02](https://polyhaven.com/a/fabric_leather_02) and [caban](https://polyhaven.com/a/caban), human bodies from [MakeHuman](http://www.makehumancommunity.org/). All are released under CC0.

The movement comes from the [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), parts 1 and 2, by Quaternius (CC0). Running is a real person's: the data used for it was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu/) (recordings 09_09 and 78_12). The database was created with funding from NSF EIA-0196217. The birds are cut from CC0 recordings: [a crow](https://opengameart.org/content/crow-caw), [gulls](https://opengameart.org/content/solo-seagull-sound-effects) and [large wings](https://opengameart.org/content/large-wings-flap). Guns, reloads, steps, falls and breakages are cut from CC0 recordings on [OpenGameArt](https://opengameart.org/): the [Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library), [Fantozzi's footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone), [75 breaking, falling and hit sounds](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) by Kenney, and several smaller reload and swing packs.

The voices were synthesised with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) and its [European Portuguese fine-tune by logus2k](https://huggingface.co/logus2k/kokoro_tts_eu_pt), both under the Apache License 2.0. The infected are made from CC0 recordings by [artisticdude](https://opengameart.org/content/zombies-sound-pack) and [Darsycho](https://opengameart.org/content/zombie-moans). The blows are cut from [37 hits/punches](https://opengameart.org/content/37-hitspunches) and [35 wooden cracks/hits/destructions](https://opengameart.org/content/35-wooden-crackshitsdestructions) by Independent.nu, also CC0.

The streets, buildings, stairs, walls and trees of Porto and Gaia are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. The hills come from the Copernicus DEM: © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.

---

*A fan-made, non-commercial project inspired by the tone of Naughty Dog's* The Last of Us*, set in the real geography of Porto, Portugal.*
