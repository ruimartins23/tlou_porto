// CINZA — numbers no longer than they have to be.
//
// Which way a corner faces is told well enough by a byte for each of its three numbers. So is how it is painted, if it is
// the root that is kept: dark paint is then told as finely as pale. WHITE stands for 1, with room over it for what comes
// out brighter. The fourth byte only makes up the word the card wants. Millions of corners are kept this way, and read
// again by `dye` in src/engine/materials.js. (No three in here: the builders use it too.)
export const WHITE = 180;

// `k`: what a length of 1 is written as; less than 127 where some are longer
export function slopes(from, to = new Int8Array((from.length / 3) * 4), at = 0, k = 127) {
  for (let i = 0; i < from.length; i += 3, at += 4) { to[at] = Math.round(from[i] * k); to[at + 1] = Math.round(from[i + 1] * k); to[at + 2] = Math.round(from[i + 2] * k); }
  return to;
}

export function dyes(from, to = new Uint8Array((from.length / 3) * 4), at = 0) {
  for (let i = 0; i < from.length; i += 3, at += 4) for (let c = 0; c < 3; c++) to[at + c] = Math.min(255, Math.round(Math.sqrt(from[i + c]) * WHITE));
  return to;
}
