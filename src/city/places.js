// CINZA — where things are, in metres east (x) and south (z) of the Praça da Ribeira.
// Rooms with an inside were drawn on boards of their own; `site` turns a point on one of
// those boards into a point in the city.
const O = [278, 7], YAW = 0.2325;
export const onDeck = (z, x = 0) => [O[0] + z * Math.sin(YAW) + x * Math.cos(YAW), O[1] + z * Math.cos(YAW) - x * Math.sin(YAW)];
export const DECK = 61.24, DECK_YAW = YAW;
// the tram deck is not a street the map knows
export const WAYS_EXTRA = [[...onDeck(-150), ...onDeck(-100), ...onDeck(0), ...onDeck(100), ...onDeck(200), ...onDeck(238), 336, 267, 335, 283]];

const site = (id, x, y, z) => ({ site: id, at: [x, y, z] }), deck = (z, x = 0) => ({ xz: onDeck(z, x), y: DECK });
export const PLACES = {
  mattress: site('shelter', -54.62, 0.74, 6.2), shelterIn: site('shelter', -52, 0, 10), shelterDoor: site('shelter', -50.5, 0, 12.4), crateTop: site('shelter', -50, 1.05, 5.2),
  quay: [-24, 41], praca: [2, 22], saoJoao: [-16, -22], saoJoaoTop: [-90, -204], largo: [-128, -234], floresFoot: [-142, -278], floresMid: [-37, -371], floresTop: [123, -477], garrett: [172, -556],
  stationDoor: site('station', 48, 22, -130), stationHall: site('station', 68, 22, -130), radio: site('station', 83, 22, -140.5),
  liberdade: [143, -650], hospital: [139, -746], lab: [139, -838], aliadosTop: [150, -915], formosa: [330, -931],
  bolhaoGate: site('market', 11, 22, -166), bolhaoHall: site('market', 14, 22, -181), amparo: site('market', -8, 25.6, -190),
  batalhaSlope: [306, -673], dJoao: [381, -783], clerigosFoot: [24, -581], tower: [-131.6, -543], clerigosTower: [-138.6, -549], caldeireiros: [20, -512], souto: [134, -362], escura: [130, -281],
  seNorth: site('se', 65, 28, -80), seMid: site('se', 74, 28, -62), wounded: site('se', 79.6, 28, -70.6), seSouth: [136, -250], vimara: [228, -247], bridgeGate: deck(-128), deckNorth: deck(-104), deckFalcao: deck(12), deckMid: deck(36), deckTorn: deck(120), deckSouth: deck(226),
  morro: [316.4, 327.6], bench: [315, 325.4], morroGate: [340, 262], serraFoot: [246, 360], pilar: [218, 405], torres: [128, 466], gaiaQuay: [30, 352], cavesDoor: site('caves', 60, 0, 120), amelia: site('caves', 63, 0, 141),
};
export function place(world, p, dy = 0) {
  if (typeof p === 'string') p = PLACES[p] ?? (() => { throw new Error('no such place: ' + p); })();
  if (p.isVector3) return p;
  if (p.site) { const v = world.spot(p.site, ...p.at); v.y += dy; return v; }
  if (p.xz) return world.vec(p.xz[0], p.y + dy, p.xz[1]);
  const [x, z] = p; return world.vec(x, (world.groundAt(x, z, world.land.at(x, z) + 1.6) ?? world.land.at(x, z)) + dy, z);
}

// which air belongs where: room tone, river, wind over the deck
export function zoneAt(world, p) {
  for (const [id, z, r] of [['shelter', 'ribeira', 9], ['station', 'station', 27], ['market', 'market', 34], ['caves', 'caves', 30]]) { const c = ZC[id] ||= centre(world, id); if (Math.hypot(p.x - c.x, p.z - c.z) < r && Math.abs(p.y - c.y) < 14) return z; }
  const b = world.offBridge?.(p.x, p.z); if (b && Math.abs(b.x) < 5 && b.z > -150 && b.z < 238 && p.y > 55) return 'bridge';
  if (p.y < 14 && p.z > -60 && p.z < 420) return 'ribeira';
  if (Math.hypot(p.x - 108, p.z + 228) < 48) return 'se';
  return 'city';
}
// the rooms with a door you must go through, whichever street runs along the back
const DOORS = { shelter: ['shelterDoor', 9], station: ['stationDoor', 30], market: ['bolhaoGate', 36], caves: ['cavesDoor', 32] };
export const doorOf = (world, id) => DC[id] ||= place(world, DOORS[id][0]); const DC = {};
export function roomAt(world, p, feet = p.y) {
  for (const id in DOORS) { const c = ZC[id] ||= centre(world, id), d = doorOf(world, id); if (Math.hypot(p.x - c.x, p.z - c.z) < DOORS[id][1] && Math.abs(feet - c.y) < 9 && (p.x - d.x) * (c.x - d.x) + (p.z - d.z) * (c.z - d.z) > 0.5) return id; }
  return null;
}
const ZC = {}; const centre = (w, id) => ({ shelter: () => w.spot('shelter', -52, 0, 8), station: () => w.spot('station', 70, 22, -130), market: () => w.spot('market', 13, 22, -182), caves: () => w.spot('caves', 70, 0, 142) })[id]();
