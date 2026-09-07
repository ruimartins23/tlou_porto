// WebGL suites need the full chromium channel (the default headless shell has no GPU
// backend and silently falls back to SwiftShader) and a single worker, because parallel
// contexts contend for the GPU and the frame-time collapse makes game time drift away
// from wall time — which flakes every timed phase and every baseline.
export default {
  testDir: './tests',
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    baseURL: process.env.CINZA_URL || 'http://127.0.0.1:5188',
  },
};
