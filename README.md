# CINZA — uma história do Porto

**A The Last of Us–style first-person survival narrative set in a post-outbreak, ruined Porto.**
Runs purely in the browser, on its own small engine over **Three.js + WebGPU**. The city, its physics, its sound and its story are built in code; the stone, the props and the people's bodies start from public-domain scans.

> Eight years since the spores came up the river and the bridges closed. Porto is a walled ruin of moss and ash — and you, **Inês Moura**, know every stone of it. Tonight your oldest friend is dying in a cellar on the Cais da Ribeira, and what he asks of you weighs more than the city: his daughter, **Beatriz**, and a notebook that could end the plague.

---

## The game

You play Inês, a smuggler escorting a girl and a cure across the corpse of the city — from Rui's Ribeira shelter, up through the real streets of Porto, over the lower deck of the **Ponte Luís I**, to the wine caves of Gaia. It's a stealth-survival journey with a branching ending: what you carry, who you spare, and whether you **stay or leave** changes how it ends.

The route follows the actual city:
**Cais da Ribeira → Rua de São João → Largo de São Domingos → Rua das Flores → São Bento station → Terreiro da Sé → Escadas do Codeçal → Ponte Luís I → the Gaia caves.**

Off the Praça de Almeida Garrett, **Rua de Sá da Bandeira** climbs north to the **Mercado do Bolhão** — an optional detour into the old market quarter. Survivors ran a barter post there for two years before it fell. It holds the richest scavenging in the city, a maze of stalls to sneak through, and walkable upper galleries you can work above the infected.

### Three things hunt you
- **Errantes** (runners) — fast, they see and swarm you. Loud, and they bring friends.
- **Ecos** (clickers) — blind but lethal; two hits and you're gone. They hunt by sound alone. Crouch, or die.
- **Corvos** (scavengers) — a coordinated human gang holding the Sé. They take cover, peek to shoot, flank, and rally the moment one of them spots you.

## Features

- **Stealth that thinks** — enemies patrol, hear your footsteps, investigate noises, and **search the area** where they lost you before giving up. Spot one Corvo and the whole gang converges.
- **Listen Mode** (hold `V`) — TLOU-style focus: the world drains to cold monochrome and enemies glow through walls, colour-coded by how alert they are.
- **Stealth takedowns** — approach an unaware enemy from behind and take them silently.
- **Sprint stamina** — you can outrun a chaser in a burst, but not forever; sprinting is loud and drains fast.
- **Improvised arsenal** — a nail-studded plank (with real hit feedback), a revolver, a sawn-off shotgun, distraction **bricks**, **molotovs** that pool into fire and clear a whole pack, and **shivs** that kill anything up close even when it has already seen you.
- **Crafting** (`X`) — scavenge rags, alcohol, blades and scrap, then build bandages, molotovs or shivs. Components are shared between recipes, so every craft is a real choice.
- **Scavenging** — search the bodies you put down for parts, ammo and bandages. Scavengers came equipped; the infected only carry what they died holding.
- **Survival economy** — scarce bandages, ammo, and throwables scattered across the ruins.
- **15 hidden notes** — the city's last writings, telling the story of how Porto fell, for you to find.
- **Readable combat** — a directional arc shows which way a hit came from, the crosshair tells you when a melee swing will connect, and shots land exactly where you aim.
- **Cinematic presentation** — HDR bloom, a custom colour-grade shader, and procedurally-built landmarks (twin-towered Sé, the crescent iron bridge, azulejo-tiled São Bento).
- **Ambience that changes with the ground under you** — the river on the quays, wind across the terraces, room tone and dripping in the station and the cellars, the herd rumbling under the bridge. Every district mixes its own beds and its own stray sounds, crossfading as you move.
- **Taught by playing** — the opening lessons wait for you to actually crouch, listen and craft rather than flashing a message you can miss, and step aside on their own if you already know the game.
- **Saves and settings** — checkpoint saves with Continue on the title screen, plus mouse sensitivity, brightness, volume and a graphics-quality preset.
- **Fully bilingual** — English / European Portuguese, switchable live.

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
| **Space** | Vault / hop |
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
| **Esc** | Pause |

**Tips:** Aim for the head. Take them silently from behind. Runners are loud; walkers live longer. The ecos can't see you — but they hear everything.

## Tech

- **[Three.js](https://threejs.org/)** — WebGPU rendering, falling back to WebGL2 by itself (`?webgl` forces it)
- **[Vite](https://vitejs.dev/)** — dev server & bundler
- **WebAudio** — all sound is synthesized at runtime (no audio files)

The engine lives in [`src/engine/`](src/engine/): `physics.js` (solids, slopes, sliding, vaulting), `nav.js` (the map enemies and Beatriz walk by), `render.js` (the frame: shadows, contact shading, temporal anti-aliasing, bloom, grade), `shadows.js`, `materials.js` (scanned surfaces that weather, run with damp and mirror the street in puddles), `skylight.js` (how much sky every corner sees), `people.js` and `hands.js` (skinned bodies), `props.js`, `water.js`.

The game is the rest of [`src/`](src/): `world.js` (terrain, bridge), `districts.js`, `houses.js` and `station.js` (buildings & interiors), `characters.js` (enemy AI & companion), `player.js`, `weapons.js`, `story.js`, `audio.js`, `ui.js`, and `main.js` (the loop).

**After moving a wall, a roof or the ground**, bake the light again with the dev server running: `node tools/skylight.mjs`. `npm run checks` runs every gameplay check at once; `npm run test:visual` compares seven pictures.

## Credits

Scanned materials, sky and props from [Poly Haven](https://polyhaven.com/), human bodies from [MakeHuman](http://www.makehumancommunity.org/). Both are released under CC0.

The streets, buildings, stairs, walls and trees of Porto and Gaia are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. The hills come from the Copernicus DEM: © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.

---

*A fan-made, non-commercial project inspired by the tone of Naughty Dog's* The Last of Us*, set in the real geography of Porto, Portugal.*
