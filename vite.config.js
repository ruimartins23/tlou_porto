import { defineConfig } from 'vite';

// One copy of three for everything, including its add-ons: the WebGPU build. It carries a
// WebGL2 backend of its own for browsers that have no WebGPU.
export default defineConfig({
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  optimizeDeps: { include: ['three/webgpu', 'three/tsl'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 },
});
