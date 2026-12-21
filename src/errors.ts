/** Turns a technical problem with a workbook into one German sentence he can act on. */
const TABLE_MESSAGES: [RegExp, string][] = [
  [
    /open in Excel and therefore locked/i,
    'Die Datei ist gerade in Excel geöffnet. Bitte schließen Sie sie dort und versuchen Sie es erneut.',
  ],
  [
    /changed outside O-Pi/i,
    'Die Datei wurde inzwischen außerhalb von O-Pi geändert. Die letzte Änderung lässt sich hier nicht mehr zurücknehmen.',
  ],
  [/Only \.xlsx/i, 'O-Pi kann nur Excel-Dateien mit der Endung .xlsx oder .xlsm öffnen.'],
  [
    /not a readable \.xlsx|not an Excel workbook|workbook is damaged/i,
    'Diese Datei lässt sich nicht öffnen. Vielleicht ist sie beschädigt oder mit einem Kennwort geschützt.',
  ],
  [/too large to open/i, 'Diese Datei ist zu groß, um sie hier anzuzeigen.'],
  [/array formula/i, 'Diese Zelle gehört zu einer Matrixformel und lässt sich nicht einzeln ändern.'],
  [/column heading/i, 'Diese Zelle ist eine Spaltenüberschrift und braucht einen Text.'],
  [/no change to take back/i, 'Es gibt keine Änderung, die sich zurücknehmen lässt.'],
  [/There is no sheet/i, 'Dieses Blatt gibt es in der Datei nicht.'],
  [/ENOENT|does not exist/i, 'Die Datei wurde nicht gefunden.'],
];

export function tableError(text: string): string | undefined {
  return TABLE_MESSAGES.find(([pattern]) => pattern.test(text))?.[1];
}
