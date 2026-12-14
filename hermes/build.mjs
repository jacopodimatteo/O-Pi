import { rolldown } from 'rolldown';
import { execFileSync } from 'node:child_process';
import { mkdirSync, cpSync, writeFileSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
const folder = resolve(process.argv[2] || 'dist/hermes/tabellen');
mkdirSync(join(folder, 'desktop'), { recursive: true });
for (const file of ['plugin.yaml', '__init__.py', 'dashboard/manifest.json', 'dashboard/plugin_api.py'])
  cpSync(join('hermes', file), join(folder, file));
const worker = await rolldown({
  input: 'hermes/worker.mjs',
  platform: 'node',
  external: ['@ironcalc/nodejs'],
});
const file = join(folder, 'worker.cjs');
await worker.write({ file, format: 'cjs', codeSplitting: false });
const tools = execFileSync(process.execPath, [file], { input: '{}' });
writeFileSync(join(folder, 'tools.json'), tools);
const pane = await rolldown({
  input: 'hermes/pane.jsx',
  external: ['react', 'react/jsx-runtime', '@hermes/plugin-sdk'],
  transform: { jsx: { runtime: 'automatic' } },
  plugins: [
    {
      name: 'sheet-style',
      load(id) {
        if (basename(id) === 'grid.css')
          return { code: 'export default ' + JSON.stringify(readFileSync(id, 'utf8')), moduleType: 'js' };
      },
    },
  ],
});
await pane.write({ file: join(folder, 'desktop/plugin.js'), format: 'es' });
