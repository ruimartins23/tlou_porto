// CINZA — the plane trees of the Jardim da Cordoaria. A hundred and fifty years of being cut back to the same place have
// made barrels of their trunks, no two alike. Nowhere else in the city do they look like that.
export const gnarled = (x, z) => (x > -341 && x < -273 && z > -683 && z < -521 ? 0.35 + 0.65 * (Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) : 0);
export const girth = (x, z) => 0.26 + 0.17 * gnarled(x, z);          // how wide they are to somebody walking
