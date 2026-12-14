// Run from the extracted Windows kit with the included Node executable.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

function install(home, user) {
  const base = path.join(home, 'plugins');
  const dest = path.join(base, 'tabellen');
  const data = path.join(home, 'plugin-data', 'tabellen');
  const books = path.join(user, 'O-Pi Tabellen');
  if (!fs.existsSync(path.join(home, 'config.yaml')))
    throw Error('Bitte richten Sie zuerst Hermes ein und beenden Sie es danach.');
  if (fs.existsSync(dest) && !fs.existsSync(path.join(dest, 'opi-version.txt')))
    throw Error('Der Name „tabellen“ ist bereits belegt. Es wurde nichts ersetzt.');
  fs.mkdirSync(base, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  fs.mkdirSync(books, { recursive: true });
  const stage = fs.mkdtempSync(path.join(data, 'Paket-'));
  fs.cpSync(path.join(__dirname, 'tabellen'), stage, { recursive: true });
  // Exercise the native calculation engine on a private example before changing the active plugin.
  const sample = fs.mkdtempSync(path.join(data, 'Pruefung-'));
  const args = {
    name: 'table_write',
    folder: sample,
    backups: sample,
    args: { path: 'Beispiel.xlsx', cells: [{ at: 'A1', rows: [[21, '=A1*2']] }] },
  };
  const check = JSON.parse(
    execFileSync(path.join(stage, 'node.exe'), [path.join(stage, 'worker.cjs')], {
      input: JSON.stringify(args),
      windowsHide: true,
    }),
  );
  if (check.view?.sheet.cells.find((c) => c.col === 2)?.shown !== '42')
    throw Error('Die Probeberechnung ist fehlgeschlagen.');
  const previous = path.join(data, 'Version-' + Date.now());
  if (fs.existsSync(dest)) fs.renameSync(dest, previous);
  try {
    fs.renameSync(stage, dest);
  } catch (error) {
    if (fs.existsSync(previous)) fs.renameSync(previous, dest);
    throw error;
  }
  console.log(
    'Die Tabellenfunktion ist eingerichtet.\nIhre Dateien finden Sie hier\n' +
      books +
      '\n\nBitte aktivieren Sie O-Pi Tabellen in Hermes.',
  );
}
if (require.main === module) {
  try {
    install(process.env.HERMES_HOME || path.join(process.env.LOCALAPPDATA, 'hermes'), os.homedir());
  } catch (error) {
    console.error(
      error.code || error.status !== undefined
        ? 'Die Einrichtung konnte nicht abgeschlossen werden. Bitte schließen Sie Hermes und prüfen Sie den Speicherplatz.'
        : error.message,
    );
    process.exitCode = 1;
  }
}
module.exports = install;
