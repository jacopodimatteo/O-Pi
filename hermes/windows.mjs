import { CPP_RUNTIME } from './windows-runtime.mjs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, cpSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { zipSync, unzipSync } from 'fflate';
mkdirSync('build/stage', { recursive: true });
const root = mkdtempSync(resolve('build/stage/hermes-'));
const kit = join(root, 'O-Pi');
const plugin = join(kit, 'tabellen');
execFileSync(process.execPath, ['hermes/build.mjs', plugin], { stdio: 'inherit' });
const lock = JSON.parse(readFileSync('package-lock.json')).packages;
function unpack(name, version, integrity, target) {
  const [pack] = JSON.parse(
    execFileSync('npm', ['pack', name + '@' + version, '--json', '--pack-destination', root], {
      shell: process.platform === 'win32',
    }),
  );
  const file = join(root, pack.filename);
  if ('sha512-' + createHash('sha512').update(readFileSync(file)).digest('base64') !== integrity)
    throw Error(name);
  mkdirSync(target, { recursive: true });
  execFileSync('tar', ['-xzf', file, '-C', target, '--strip-components', '1']);
}
const node = '24.24.0';
unpack(
  'node-win-x64',
  node,
  'sha512-3ZX45wc1m2tT3N/wBIqR2WlsmrdjJXJmjx99iR8PeYEdf0ZnYdSGPXITCanxm9fWG9fGSvi7YePeBhoiM4lqvw==',
  join(root, 'node'),
);
cpSync(join(root, 'node/bin/node.exe'), join(plugin, 'node.exe'));
for (const name of ['@ironcalc/nodejs', '@ironcalc/nodejs-win32-x64-msvc']) {
  const key = 'node_modules/' + name;
  unpack(name, lock[key].version, lock[key].integrity, join(plugin, key));
}
const bytes = new Uint8Array(await (await fetch(CPP_RUNTIME.url)).arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== CPP_RUNTIME.sha256) throw Error('runtime');
const dlls = unzipSync(bytes);
for (const name of CPP_RUNTIME.files) {
  const entry = Object.keys(dlls).find((key) => key.toLowerCase().endsWith('.crt/' + name));
  writeFileSync(join(plugin, name), dlls[entry]);
}
const license = await fetch('https://raw.githubusercontent.com/nodejs/node/v' + node + '/LICENSE');
if (!license.ok) throw Error('Node license');
writeFileSync(join(kit, 'NODE-LICENSE.txt'), await license.text());
writeFileSync(
  join(kit, 'Einrichten.cmd'),
  readFileSync('hermes/Einrichten.cmd', 'utf8').replace(/\r?\n/g, '\r\n'),
);
for (const name of ['install.cjs', 'README.md']) cpSync(join('hermes', name), join(kit, name));
cpSync('LICENSE', join(kit, 'LICENSE'));
cpSync('NOTICE', join(kit, 'NOTICE'));
writeFileSync(join(plugin, 'opi-version.txt'), JSON.parse(readFileSync('package.json')).version);
const files = {};
for (const item of readdirSync(kit, { recursive: true, withFileTypes: true })) {
  if (!item.isFile()) continue;
  const file = join(item.parentPath, item.name);
  files[file.slice(root.length + 1).replaceAll('\\', '/')] = readFileSync(file);
}
mkdirSync('dist', { recursive: true });
writeFileSync('dist/O-Pi-Hermes-Windows-x64.zip', zipSync(files, { level: 6 }));
console.log(kit);
