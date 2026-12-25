// Runs a check on game time instead of wall time.
//
//   node --import ./artifacts/simclock.mjs artifacts/whatever.mjs
//
// The checks wait by watching the clock and counting frames. On a busy machine frames
// come late, a "two second" wait simulates one second, and a healthy game fails. Here the
// page gets a clock of its own: every animation frame is exactly 1/60s, timers fire on
// that clock, and nothing is drawn, so the answer is the same every run and a minute of
// play takes a couple of seconds. Set DRAW=1 to keep rendering (for checks that look at
// pixels or draw calls).
import { chromium } from '@playwright/test';

function install(draw) {
  let now = 0, id = 1;
  let frames = new Map();
  const timers = new Map();
  const ch = new MessageChannel();
  let armed = false;
  // The clock runs while the page loads, and after that only while the script on the other
  // side is waiting on something. Left running between two steps of a check, a thousand
  // frames would go by in the gap and the infected would use them.
  let users = 0, booted = false;
  const arm = () => { if (!armed && (users > 0 || !booted)) { armed = true; ch.port2.postMessage(0); } };
  window.__clock = {
    run() { users++; booted = !!window.__THREE_GAME_TEST_HOOKS__; arm(); },
    hold() { users = Math.max(0, users - 1); },
  };
  ch.port1.onmessage = () => {
    armed = false;
    if (users === 0 && window.__THREE_GAME_TEST_HOOKS__) { booted = true; return; }
    now += 1000 / 60;
    for (const [k, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (t.at > now || !timers.has(k)) continue;
      if (t.every) t.at = now + t.every; else timers.delete(k);
      try { t.fn(...t.args); } catch (e) { reportError(e); }
    }
    const due = frames; frames = new Map();
    for (const fn of due.values()) { try { fn(now); } catch (e) { reportError(e); } }
    if (frames.size || timers.size) arm();
  };
  const start = performance.timeOrigin;
  performance.now = () => now;
  Date.now = () => Math.round(start + now);
  window.requestAnimationFrame = (fn) => { const k = id++; frames.set(k, fn); arm(); return k; };
  window.cancelAnimationFrame = (k) => { frames.delete(k); };
  const add = (fn, ms, args, every) => {
    const k = id++; timers.set(k, { fn, at: now + Math.max(0, +ms || 0), args, every }); arm(); return k;
  };
  window.setTimeout = (fn, ms, ...a) => add(fn, ms, a, 0);
  window.setInterval = (fn, ms, ...a) => add(fn, ms, a, Math.max(1, +ms || 1));
  window.clearTimeout = window.clearInterval = (k) => { timers.delete(k); };
  window.__simOnly = !draw;
}

const launch = chromium.launch.bind(chromium);
chromium.launch = async (o) => {
  const b = await launch(o);
  const wrap = (owner) => {
    const make = owner.newPage.bind(owner);
    owner.newPage = async (...a) => {
      const p = await make(...a);
      await p.addInitScript(install, !!process.env.DRAW);
      const raw = p.evaluate.bind(p);
      const during = (fn) => async (...args) => {
        await raw(() => window.__clock?.run()).catch(() => {});
        try { return await fn(...args); } finally { await raw(() => window.__clock?.hold()).catch(() => {}); }
      };
      // Started and stopped inside the same call as the work. Two separate calls would let
      // hundreds of frames through before the work began.
      p.evaluate = (fn, arg) => (typeof fn !== 'function' ? raw(fn, arg) : raw(async ([src, a]) => {
        window.__clock?.run();
        try { return await (0, eval)(`(${src})`)(a); } finally { window.__clock?.hold(); }
      }, [fn.toString(), arg]));
      p.waitForFunction = during(p.waitForFunction.bind(p));
      p.waitForTimeout = (ms) => p.evaluate((m) => new Promise((r) => setTimeout(r, m)), ms);
      return p;
    };
  };
  wrap(b);
  const ctx = b.newContext.bind(b);
  b.newContext = async (...a) => { const c = await ctx(...a); wrap(c); return c; };
  return b;
};
