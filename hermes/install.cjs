// Run from the extracted Windows kit with the included Node executable.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');

// The hermes command is a Store app alias. Node cannot follow it, so only its entry is checked.
function present(file) {
  try {
    fs.lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Windows Defender scans the new node.exe after the test run and blocks renaming the folder for a few seconds.
function move(from, to) {
  for (let attempt = 1; ; attempt++) {
    try {
      return fs.renameSync(from, to);
    } catch (error) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt === 60) throw error;
      sleep(500);
    }
  }
}

function remove(folder) {
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
}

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
  let first;
  const stage = fs.mkdtempSync(path.join(data, 'Paket-'));
  const sample = fs.mkdtempSync(path.join(data, 'Pruefung-'));
  try {
    fs.cpSync(path.join(__dirname, 'tabellen'), stage, { recursive: true });
    // Exercise the native calculation engine on a private example before changing the active plugin.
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
    first = !fs.existsSync(dest);
    if (!first) move(dest, previous);
    try {
      move(stage, dest);
    } catch (error) {
      if (fs.existsSync(previous)) move(previous, dest);
      throw error;
    }
  } finally {
    for (const folder of [stage, sample]) {
      try {
        remove(folder);
      } catch {
        // A leftover temporary folder must not hide the result of the installation.
      }
    }
  }
  // Keep only the newest earlier version for a return, and nothing an interrupted installation left behind.
  const names = fs.readdirSync(data);
  const versions = names.filter((name) => /^Version-\d+$/.test(name)).sort();
  const leftovers = names.filter((name) => /^(Paket|Pruefung)-/.test(name));
  for (const name of [...versions.slice(0, -1), ...leftovers]) {
    try {
      remove(path.join(data, name));
    } catch {
      // It stays until the next installation.
    }
  }
  return { books, first };
}

const STORE_ID = '9PMXK8CZC7KR';
const APP = 'shell:AppsFolder\\NousResearchInc.HermesAgent_sznbd6dv1j3v4!HermesBundled';
const INSTRUCTIONS =
  'Antworten Sie kurz auf Deutsch und sprechen Sie mich mit Sie an. Verwenden Sie für Excel ausschließlich die Werkzeuge aus O-Pi Tabellen. Wenn der Dateiname fehlt, sehen Sie mit table_list nach. Fragen Sie bei mehreren Möglichkeiten nach. Zeigen Sie die besprochenen Zellen mit table_show. Wiederholen Sie die Tabelle nicht im Gespräch. Ändern Sie Dateien nur auf ausdrücklichen Wunsch. Lesen Sie nur auf Wunsch vor.';
const BEGIN = '<!-- O-Pi Tabellen: Anfang -->';
const END = '<!-- O-Pi Tabellen: Ende -->';
// Tools that change files, run programs or act elsewhere could get around the backups.
const RISKY = [
  'terminal',
  'file',
  'code_execution',
  'delegation',
  'computer_use',
  'browser',
  'cronjob',
  'mobile_device',
];
const SETTINGS = [
  ['plugins', 'enable', 'tabellen'],
  ['config', 'set', 'display.language', 'de'],
  ['config', 'set', 'display.show_reasoning', 'false'],
  ['config', 'set', '--force', 'agent.reasoning_effort', 'low'],
  ['config', 'set', 'auxiliary.background_review.enabled', 'false'],
  ['tools', 'disable', ...RISKY],
];

// A provider in config.yaml means that someone finished the first start of Hermes.
function configured(home) {
  try {
    const text = fs.readFileSync(path.join(home, 'config.yaml'), 'utf8');
    return /^model:[^\S\n]*\r?\n(?:[ \t].*\r?\n)*?[ \t]+provider:[ \t]*['"]?\w/m.test(text);
  } catch {
    return false;
  }
}

// Puts the instructions for the model into SOUL.md and leaves everything else in the file as it is.
function soul(home) {
  const file = path.join(home, 'SOUL.md');
  const block = BEGIN + '\n' + INSTRUCTIONS + '\n' + END;
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const start = text.indexOf(BEGIN);
  const end = text.indexOf(END);
  let next;
  if (start >= 0 && end > start) next = text.slice(0, start) + block + text.slice(end + END.length);
  else if (text.includes(INSTRUCTIONS)) return;
  else next = text + (!text ? '' : text.endsWith('\n') ? '\n' : '\n\n') + block + '\n';
  if (next !== text) fs.writeFileSync(file, next);
}

// Hermes keeps the switches of its settings window in ui-preferences.json.
function preference(home, key, value) {
  const file = path.join(home, 'ui-preferences.json');
  let prefs;
  try {
    prefs = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return;
  }
  if (!prefs.values || prefs.values[key] === value) return;
  prefs.values[key] = value;
  prefs.revision = (prefs.revision ?? 0) + 1;
  fs.writeFileSync(file, JSON.stringify(prefs, null, 2) + '\n');
}

function configure(home, hermes) {
  for (const args of SETTINGS) hermes(args);
  soul(home);
  // Grey suggestions in the input field could be sent along without him noticing.
  preference(home, 'hermes.desktop.composerAutopredict.v1', 'false');
}

function say(text) {
  console.log(text + '\n');
}

function pause() {
  execFileSync('cmd.exe', ['/d', '/c', 'pause >nul'], { stdio: 'inherit' });
}

// Opens an app or a Store page the way a double-click would.
function open(target = APP) {
  spawn('cmd.exe', ['/d', '/c', 'start', '""', '"' + target + '"'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    windowsVerbatimArguments: true,
  }).unref();
}

// Closes Hermes like its close button does, so it shows no crash notice next time.
// Its background service and anything that does not end within 15 seconds are stopped after that.
function close() {
  const script = [
    'taskkill /im "Hermes Agent.exe" *> $null',
    "$hermes = { Get-Process | Where-Object { $_.Path -like '*\\WindowsApps\\NousResearchInc.HermesAgent*' } }",
    "for ($i = 0; $i -lt 15 -and (& $hermes | Where-Object Name -eq 'Hermes Agent'); $i++) { Start-Sleep 1 }",
    '& $hermes | Stop-Process -Force',
  ].join('; ');
  execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { stdio: 'ignore', windowsHide: true });
  sleep(2000);
}

function setup() {
  const local = process.env.LOCALAPPDATA;
  const home = process.env.HERMES_HOME || path.join(local, 'hermes');
  const cli = path.join(local, 'Microsoft', 'WindowsApps', 'hermes.exe');
  const hermes = (args) => {
    try {
      execFileSync(cli, args, {
        stdio: 'ignore',
        windowsHide: true,
        timeout: 120000,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
    } catch {
      throw Error(
        'Hermes hat eine Einstellung nicht angenommen. Bitte öffnen Sie Einrichten.cmd noch einmal.',
      );
    }
  };
  if (!present(cli)) {
    say('Hermes wird aus dem Microsoft Store installiert. Das dauert einige Minuten. Bitte warten Sie.');
    try {
      execFileSync(
        'winget',
        [
          'install',
          '--id',
          STORE_ID,
          '--source',
          'msstore',
          '--accept-package-agreements',
          '--accept-source-agreements',
          '--disable-interactivity',
        ],
        { stdio: 'ignore', windowsHide: true, timeout: 3600000 },
      );
    } catch {
      // The check below tells whether Hermes arrived anyway.
    }
    // Windows registers the hermes command a little after the Store installation ends.
    for (let wait = 0; wait < 60 && !present(cli); wait++) sleep(2000);
    if (!present(cli)) {
      open('ms-windows-store://pdp/?ProductId=' + STORE_ID);
      throw Error(
        'Hermes ließ sich nicht automatisch installieren. Der Microsoft Store ist jetzt geöffnet. ' +
          'Bitte installieren Sie dort „Hermes Agent“ und öffnen Sie danach Einrichten.cmd noch einmal.',
      );
    }
  }
  if (!configured(home)) {
    open();
    say(
      'Hermes öffnet sich jetzt. Bitte richten Sie dort den Anbieter ein und geben Sie den Zugangsschlüssel ein. ' +
        'Kommen Sie danach in dieses Fenster zurück und drücken Sie eine Taste.',
    );
    pause();
    if (!configured(home))
      throw Error(
        'In Hermes ist noch kein Anbieter eingerichtet. Bitte holen Sie das nach und öffnen Sie Einrichten.cmd noch einmal.',
      );
  }
  say('Hermes wird für die Einrichtung kurz geschlossen.');
  close();
  let result;
  try {
    result = install(home, os.homedir());
    configure(home, hermes);
  } finally {
    open();
  }
  const { books, first } = result;
  say('Die Tabellenfunktion ist eingerichtet, und Hermes ist wieder geöffnet.');
  // Hermes asks once before it shows a pane from a local plugin. Only a click in Hermes can allow it.
  if (first)
    say(
      'Bitte schalten Sie das Tabellenfenster einmalig ein: Klicken Sie in Hermes links auf „Hermes Market“, ' +
        'oben auf „Installed“ und dann auf den Schalter bei „O-Pi Tabellen“.',
    );
  say('Legen Sie Ihre Excel-Dateien in diesen Ordner:\n' + books);
}

if (require.main === module) {
  try {
    setup();
  } catch (error) {
    console.error(
      error.code || error.status !== undefined
        ? 'Die Einrichtung konnte nicht abgeschlossen werden. Bitte prüfen Sie den Speicherplatz und öffnen Sie Einrichten.cmd noch einmal.'
        : error.message,
    );
    process.exitCode = 1;
  }
}
module.exports = { install, configure };
