import { appendFileSync, statSync, truncateSync } from 'node:fs';

/** Turns technical errors from Google, goose or the Excel layer into one German sentence he can act on. */

const MESSAGES: [RegExp, string][] = [
  [
    /credits_exhausted|prepayment credits|add more credits|\b402\b/i,
    'Das Guthaben bei Google ist aufgebraucht. Bitte laden Sie es auf oder bitten Sie Ihre Familie darum.',
  ],
  [/PerDay/i, 'Für heute ist das kostenlose Kontingent bei Google aufgebraucht. Morgen geht es weiter.'],
  [
    /rate limit|quota|resource_exhausted|\b429\b/i,
    'Google nimmt im Moment keine weiteren Anfragen an. Bitte warten Sie eine Minute und versuchen Sie es dann erneut.',
  ],
  [
    /api[ _]key|api_key|unauthenticated|permission_denied|authentication|\b40[13]\b/i,
    'Google nimmt den Schlüssel nicht an. Bitte prüfen Sie ihn unter „Einstellungen“.',
  ],
  [
    /could not connect|fetch failed|network|enotfound|econnre|etimedout|eai_again|timed? ?out/i,
    'Es besteht keine Verbindung zum Internet. Bitte prüfen Sie die Verbindung und versuchen Sie es erneut.',
  ],
  [
    /overloaded|unavailable|server error|internal error|\b5\d\d\b/i,
    'Google ist im Moment überlastet. Bitte versuchen Sie es gleich noch einmal.',
  ],
];

/** Problems with a workbook. The Hermes plugin uses these alone, because it has no Google connection. */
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

const MAX_LOG_BYTES = 1024 * 1024;
let logFile: string | null = null;

/** Keeps the technical reports, for whoever helps him from afar. */
export function logErrorsTo(path: string): void {
  logFile = path;
}

function log(text: string): void {
  if (!logFile) return;
  try {
    if ((statSync(logFile, { throwIfNoEntry: false })?.size ?? 0) > MAX_LOG_BYTES) truncateSync(logFile);
    appendFileSync(logFile, `${new Date().toISOString()} ${text.slice(0, 4000)}\n`);
  } catch {
    // A full disk must not turn one problem into two.
  }
}

export function germanError(error: unknown): string {
  const parts: string[] = [];
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    parts.push(
      cause.message,
      (cause as NodeJS.ErrnoException).code ?? '',
      JSON.stringify((cause as { data?: unknown }).data ?? ''),
    );
  }
  const text = parts.join(' ') || String(error);
  log(error instanceof Error && error.stack ? `${text}\n${error.stack}` : text);
  return (
    MESSAGES.find(([pattern]) => pattern.test(text))?.[1] ??
    tableError(text) ??
    'Das hat leider nicht geklappt. Bitte versuchen Sie es erneut.'
  );
}
