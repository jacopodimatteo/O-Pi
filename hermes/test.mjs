import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  cpSync,
  existsSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const root = mkdtempSync(join(tmpdir(), 'opi-hermes-'));
const folder = join(root, 'O-Pi Tabellen');
const backups = join(root, 'backups');
const path = 'Zahlen.xlsx';
const file = join(folder, path);
const plugin = resolve('dist/hermes/tabellen');
execFileSync(process.execPath, ['hermes/build.mjs', plugin]);
mkdirSync(folder);
function call(name, args = {}) {
  return JSON.parse(
    execFileSync(process.execPath, [join(plugin, 'worker.cjs')], {
      input: JSON.stringify({ name, args: { path, ...args }, folder, backups }),
    }),
  );
}
const created = call('table_write', { cells: [{ at: 'A1', rows: [[21, '=A1*2']] }] });
assert.equal(created.view.sheet.cells[1].shown, '42');
const before = readFileSync(file);
assert.equal(call('table_show', { range: 'B1' }).selection.range, 'B1');
const read = JSON.parse(call('table_read', { range: 'B1' }).message);
assert.equal(read.file, path);
assert.equal(read.rows[1].B, 42);
for (const other of [
  '../test.xlsx',
  'C:\\bad.xlsx',
  '~test.xlsx',
  ' foo.xlsx',
  'NUL.xlsx',
  'a.xlsx:abc.xlsx',
  'bad.xls',
])
  assert.ok(call('table_write', { path: other }).error);
writeFileSync(join(folder, '~$' + path), '');
assert.ok(call('table_write', { cells: [{ at: 'A1', rows: [[17]] }] }).error);
assert.deepEqual(readFileSync(file), before);
const other = 'Änderung.xlsx';
const copy = join(folder, other);
copyFileSync(file, copy);
assert.equal(
  call('table_format', { path: other, ranges: ['B1'], bold: true }).view.sheet.cells[1].bold,
  true,
);
call('table_undo', { path: other });
assert.deepEqual(readFileSync(copy), before);
call('table_write', { path: other, cells: [{ at: 'A1', rows: [[17]] }] });
writeFileSync(copy, before);
assert.ok(call('table_undo', { path: other }).error);
assert.deepEqual(readFileSync(copy), before);
console.log('Workbook checks passed.');
// Exercise staging and upgrades using the local Node and calculation library.
const kit = mkdtempSync(join(root, 'installer-'));
cpSync(plugin, join(kit, 'tabellen'), { recursive: true });
copyFileSync('hermes/install.cjs', join(kit, 'install.cjs'));
const local = join(kit, 'tabellen');
copyFileSync(process.execPath, join(local, 'node.exe'));
cpSync('node_modules/@ironcalc', join(local, 'node_modules/@ironcalc'), { recursive: true });
writeFileSync(join(local, 'opi-version.txt'), 'test');
const home = join(root, 'hermes');
mkdirSync(home);
writeFileSync(join(home, 'config.yaml'), 'unchanged');
const setup = (await import('node:url')).pathToFileURL(join(kit, 'install.cjs'));
const run = (await import(setup.href)).default;
run(home, root);
run(home, root);
assert.equal(readFileSync(join(home, 'config.yaml'), 'utf8'), 'unchanged');
assert.deepEqual(readFileSync(file), before);
assert.ok(existsSync(join(home, 'plugins/tabellen/desktop/plugin.js')));
console.log('Installation and upgrade checks passed.');
