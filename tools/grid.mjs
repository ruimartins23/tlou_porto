// The grid is declared once, in the engine; read it from there.
import fs from 'node:fs';
const m = fs.readFileSync(new URL('../src/engine/skylight.js', import.meta.url), 'utf8').match(/GRID = (\{[^}]*\})/)[1];
export const GRID = JSON.parse(m.replace(/(\w+):/g, '"$1":'));
