import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { readFileSync, existsSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { TableDesk } from '../src/main/tables/desk';
import { Backups } from '../src/main/tables/backups';
import { tableTools } from '../src/main/tables/tools';
import { tableError } from '../src/main/errors';

async function run() {
  const { folder, backups, name, args, shown } = JSON.parse(readFileSync(0, 'utf8'));
  let view;
  const desk = new TableDesk(
    folder,
    new Backups(backups),
    (v) => {
      view = v;
    },
    () => {},
  );
  const server = tableTools(desk, 'current');
  const client = new Client({ name: 'tabellen', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(a);
    await client.connect(b);
    if (!name) return (await client.listTools()).tools;
    const file = args.path;
    if (
      typeof file !== 'string' ||
      file !== file.trim() ||
      !/^[^<>:"/\\|?*\x00-\x1f]+\.xls[xm]$/i.test(file) ||
      /^(con|prn|aux|nul|com\d|lpt\d)\./i.test(file) ||
      file.startsWith('~')
    )
      return { error: 'Bitte nennen Sie nur den Dateinamen mit der Endung .xlsx oder .xlsm.' };
    const path = join(folder, file);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() || lstatSync(folder).isSymbolicLink())
      return { error: 'Bitte verwenden Sie eine Datei direkt im Tabellenordner.' };
    if (!existsSync(path) && (name !== 'table_write' || /\.xlsm$/i.test(file)))
      return { error: 'Diese Datei ist nicht im Tabellenordner.' };
    if (['table_write', 'table_format', 'table_undo'].includes(name) && existsSync(join(folder, '~$' + file)))
      return { error: 'Bitte schließen Sie die Datei zuerst in Excel.' };
    // Each call starts afresh. What the panel showed before stays unless this call changes it.
    if (shown?.path)
      await desk.showChat('current', join(folder, shown.path), shown.sheet, shown.range ?? null);
    else await desk.showChat('current');
    const result = await client.callTool({ name, arguments: args });
    if (result.isError)
      return {
        error:
          tableError(result.content[0].text) ??
          'Das hat nicht geklappt. Bitte prüfen Sie Datei, Blatt und Zellbereich. Schließen Sie die Datei vor Änderungen in Excel.',
      };
    if (name === 'table_read' && args.range) await desk.show('current', file, args.sheet, args.range);
    let message = result.content[0].text;
    if (name === 'table_write' || name === 'table_read') {
      const data = JSON.parse(message);
      data.file = file;
      message = JSON.stringify(data);
    }
    return {
      message,
      selection: view && { path: file, sheet: view.sheet.name, range: view.highlight || undefined },
      view: view && {
        fileName: file,
        sheetNames: view.sheetNames,
        sheet: view.sheet,
        highlight: view.highlight,
      },
    };
  } finally {
    desk.dispose();
    await client.close();
    await server.close();
  }
}
run()
  .then((value) => process.stdout.write(JSON.stringify(value)))
  .catch(() => {
    process.exitCode = 1;
  });
