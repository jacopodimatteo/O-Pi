import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  cpSync,
  existsSync,
  readdirSync,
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
function call(name, args = {}, shown) {
  return JSON.parse(
    execFileSync(process.execPath, [join(plugin, 'worker.cjs')], {
      input: JSON.stringify({ name, args: { path, ...args }, folder, backups, shown }),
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
// A read of the whole sheet keeps the cells the panel shows. A second sheet appears as a tab.
const shown = call('table_write', { sheet: 'Zwei', cells: [{ at: 'A1', rows: [[1]] }] }).selection;
assert.deepEqual(call('table_show', { range: 'A1' }, shown).view.sheetNames, ['Tabelle1', 'Zwei']);
const marked = call('table_show', { sheet: 'Zwei', range: 'A1' }).selection;
assert.deepEqual(call('table_read', {}, marked).selection, marked);
assert.equal(call('table_undo', {}, marked).selection.sheet, 'Tabelle1');
assert.equal(call('table_show', { sheet: 'Fehlt' }).error, 'Dieses Blatt gibt es in der Datei nicht.');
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
assert.match(call('table_undo', { path: other }).error, /außerhalb/);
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
const { install, configure } = (await import(setup.href)).default;
assert.equal(install(home, root).first, true);
assert.equal(install(home, root).first, false);
assert.equal(readFileSync(join(home, 'config.yaml'), 'utf8'), 'unchanged');
assert.deepEqual(readFileSync(file), before);
mkdirSync(join(home, 'plugin-data/tabellen/Paket-alt'));
install(home, root);
assert.ok(existsSync(join(home, 'plugins/tabellen/desktop/plugin.js')));
// Only the newest earlier version stays. No temporary folder is left behind.
assert.deepEqual(
  readdirSync(join(home, 'plugin-data/tabellen')).filter((name) => !/^Version-/.test(name)),
  [],
);
assert.equal(readdirSync(join(home, 'plugin-data/tabellen')).length, 1);
// The settings go through the Hermes command line. SOUL.md and the preferences keep what was there.
const calls = [];
writeFileSync(join(home, 'SOUL.md'), 'Eigene Zeile');
const prefs = { version: 1, generation: 'g', revision: 4, values: { other: '1' } };
writeFileSync(join(home, 'ui-preferences.json'), JSON.stringify(prefs));
configure(home, (args) => calls.push(args.join(' ')));
assert.ok(calls.includes('plugins enable tabellen'));
assert.ok(calls.some((call) => call.startsWith('tools disable') && call.includes('terminal')));
const soul = readFileSync(join(home, 'SOUL.md'), 'utf8');
assert.match(soul, /^Eigene Zeile\n\n<!-- O-Pi Tabellen: Anfang -->\nAntworten Sie kurz/);
const changed = JSON.parse(readFileSync(join(home, 'ui-preferences.json'), 'utf8'));
assert.equal(changed.revision, 5);
assert.deepEqual(changed.values, { other: '1', 'hermes.desktop.composerAutopredict.v1': 'false' });
configure(home, () => {});
assert.equal(readFileSync(join(home, 'SOUL.md'), 'utf8'), soul);
assert.equal(JSON.parse(readFileSync(join(home, 'ui-preferences.json'), 'utf8')).revision, 5);
writeFileSync(join(home, 'SOUL.md'), soul.replace('Antworten Sie kurz', 'Alt') + 'Danach\n');
configure(home, () => {});
assert.equal(readFileSync(join(home, 'SOUL.md'), 'utf8'), soul + 'Danach\n');
console.log('Installation and upgrade checks passed.');
