import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

// Programs and files that load something relative to themselves stay outside the bundle.
const external = ['electron', '@ironcalc/nodejs', 'speech-rule-engine', /^@aaif\/goose-binary-/];

export default defineConfig({
  main: {
    build: { externalizeDeps: false, rollupOptions: { input: 'src/main/index.ts', external } },
  },
  preload: {
    build: {
      externalizeDeps: false,
      rollupOptions: {
        input: 'src/preload/index.ts',
        external,
        output: { format: 'cjs', entryFileNames: 'index.cjs' },
      },
    },
  },
  renderer: {
    root: 'src/renderer',
    plugins: [react()],
    build: { rollupOptions: { input: 'src/renderer/index.html' } },
  },
});
