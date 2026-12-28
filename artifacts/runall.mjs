// Every check at once, a few at a time. `node artifacts/runall.mjs [names...]`
// Prints one line per check, and the tail of the output for anything that failed.
import { spawn } from 'node:child_process';

const ALL = {
  engine: 'enginecheck', ways: 'waycheck', play: 'playtest', verbs: 'verbcheck',
  save: 'savecheck', follower: 'followercheck', chase: 'chasecheck', stuck: 'stuckcheck',
  fall: 'falltest', audio: 'audiocheck', input: 'inputcheck', mech: 'mechcheck',
  integrity: 'integritycheck', raised: 'floatcheck2', kill: 'killcheck',
  zfight: 'zfightscan', story: 'playstory', weather: 'weathercheck', map: 'mapcheck', boat: 'boatcheck',
  voice: 'voicecheck', pad: 'padcheck', body: 'bodycheck', start: 'startcheck', motion: 'motioncheck', ground: 'groundcheck', talk: 'talkcheck', third: 'thirdcheck', front: 'frontcheck', hang: 'hangcheck', stairs: 'staircheck', quality: 'qualitycheck', crowd: 'crowdcheck', open: 'opencheck', pass: 'passcheck', slip: 'slipcheck', litter: 'littercheck', tight: 'tightcheck', arm: 'armcheck',
};
// these are about the browser itself, so they keep the real clock
const REAL = new Set(['audio', 'input', 'engine', 'ways', 'zfight', 'boat', 'voice', 'pad', 'start', 'motion', 'ground', 'third', 'hang', 'stairs', 'quality', 'open', 'pass']);
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALL);
// Every browser holds the whole city in memory, so it is memory that sets the limit and not the processor: with one for every
// three cores a machine of 24 GB ran out. LANES=1 while somebody is using the computer.
const LANES = Math.max(1, Math.min(2, +(process.env.LANES || 2)));
const queue = [...names], failed = [];
const t0 = Date.now();

function run(name) {
  return new Promise((done) => {
    const t = Date.now(), c = spawn(process.execPath, [...(REAL.has(name) ? [] : ['--import', './artifacts/simclock.mjs']), `artifacts/${ALL[name]}.mjs`]);
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { out += d; });
    const kill = setTimeout(() => { out += '\n[timed out after 150s]'; c.kill(); }, 150000);
    c.on('close', (code) => {
      clearTimeout(kill);
      const last = out.trim().split('\n').slice(-1)[0] || '';
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name.padEnd(12)} ${((Date.now() - t) / 1000).toFixed(0).padStart(4)}s  ${last.slice(0, 130)}`);
      if (code !== 0) failed.push([name, out]);
      done();
    });
  });
}
await Promise.all(Array.from({ length: LANES }, async () => { while (queue.length) await run(queue.shift()); }));
for (const [n, out] of failed) console.log(`\n---- ${n}\n${out.trim().split('\n').slice(-22).join('\n')}`);
console.log(`\n${names.length - failed.length}/${names.length} green in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(failed.length ? 1 : 0);
