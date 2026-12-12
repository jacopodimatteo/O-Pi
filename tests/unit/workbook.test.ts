import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { beforeEach, expect, test } from 'vitest';
import { parseRange } from '../../src/main/tables/refs';
import { Workbook } from '../../src/main/tables/workbook';

let path: string;
beforeEach(async () => {
  path = join(await mkdtemp(join(tmpdir(), 'o-pi-test-')), 'Mappe.xlsx');
});

async function part(name: string): Promise<string> {
  return strFromU8(unzipSync(await readFile(path))[name]!);
}

async function patchPart(name: string, change: (xml: string) => string): Promise<void> {
  const parts = unzipSync(await readFile(path));
  parts[name] = strToU8(change(strFromU8(parts[name]!)));
  await writeFile(path, zipSync(parts));
}

function cellsOf(workbook: Workbook, sheet?: string): Record<string, string> {
  const view = workbook.view(workbook.sheet(sheet));
  return Object.fromEntries(view.cells.map((c) => [`${String.fromCharCode(64 + c.col)}${c.row}`, c.shown]));
}

test('a filled formula shows values, not formulas, and survives reopening', async () => {
  const workbook = await Workbook.create(path, 'Fibonacci');
  const result = await workbook.write(
    workbook.sheet(),
    [
      {
        at: 'A1',
        rows: [
          ['n', 'F(n)'],
          [0, 0],
          [1, 1],
        ],
      },
    ],
    [
      { range: 'A4:A12', formula: '=A3+1' },
      { range: 'B4:B12', formula: '=B2+B3' },
    ],
  );
  expect(result.errors).toEqual([]);
  const reopened = await Workbook.open(path);
  expect(cellsOf(reopened)).toMatchObject({ A1: 'n', A12: '10', B12: '55' });
  expect(reopened.read(reopened.sheet(), parseRange('B12'))).toEqual([
    { cell: 'B12', value: 55, formula: '=B10+B11' },
  ]);
  // Programs that do not calculate read the stored result.
  expect(await part('xl/worksheets/sheet1.xml')).toContain('<f>B10+B11</f><v>55</v>');
  expect(await part('xl/workbook.xml')).toContain('fullCalcOnLoad="1"');
});

test('numbers, dates and formulas are shown in German', async () => {
  const workbook = await Workbook.create(path, 'Tabelle1');
  const sheet = workbook.sheet();
  await workbook.write(
    sheet,
    [
      {
        at: 'A1',
        rows: [[1234.5], ['2026-12-24'], ['=SUM(A1,1.5)'], [true], ['=1/0'], ['=STDEV.S(A1,A3)'], ['007']],
      },
    ],
    [],
  );
  await workbook.applyFormat(sheet, [parseRange('A1')], {
    numberFormat: '#,##0.00 "€"',
    bold: true,
    fillColor: 'FFF2CC',
  });
  expect(cellsOf(workbook)).toMatchObject({
    A1: '1.234,50 €',
    A2: '24.12.2026',
    A3: '1236',
    A4: 'WAHR',
    A5: '#DIV/0!',
    A7: '007',
  });
  const cells = workbook.view(workbook.sheet()).cells;
  expect(cells[0]).toMatchObject({ bold: true, fillColor: '#FFF2CC', kind: 'number' });
  expect(cells[2]).toMatchObject({ source: '=SUMME(A1;1,5)', isFormula: true });
  expect(await part('xl/worksheets/sheet1.xml')).toContain('<f>_xlfn.STDEV.S(A1,A3)</f>');
});

test('he can type in German notation', async () => {
  const workbook = await Workbook.create(path, 'Tabelle1');
  const typed: [string, string][] = [
    ['A1', '1.234,56'],
    ['A2', '24.12.2026'],
    ['A3', '50%'],
    ['A4', 'wahr'],
    ['A5', '=SUMME(A1;1,5)'],
    ['A6', '=WENN(A1>5;"ja";"nein")'],
    ['A7', 'Hallo'],
  ];
  for (const [cell, text] of typed) {
    const { row, col } = { row: parseRange(cell).top, col: 1 };
    await workbook.writeTyped(workbook.sheet(), { row, col }, text);
  }
  const reopened = await Workbook.open(path);
  expect(cellsOf(reopened)).toMatchObject({
    A2: '24.12.2026',
    A3: '50%',
    A4: 'WAHR',
    A5: '1236,06',
    A6: 'ja',
    A7: 'Hallo',
  });
  expect(reopened.read(reopened.sheet(), parseRange('A5:A6'))).toEqual([
    { cell: 'A5', value: 1236.06, formula: '=SUM(A1,1.5)' },
    { cell: 'A6', value: 'ja', formula: '=IF(A1>5,"ja","nein")' },
  ]);
  await reopened.writeTyped(reopened.sheet(), { row: 7, col: 1 }, '');
  expect(cellsOf(reopened)).not.toHaveProperty('A7');
});

test('changing one cell of a shared formula leaves the others intact', async () => {
  const workbook = await Workbook.create(path, 'S');
  await workbook.write(workbook.sheet(), [{ at: 'A1', rows: [[1], [2], [3]] }], []);
  await patchPart('xl/worksheets/sheet1.xml', (xml) =>
    xml
      .replace(
        '<c r="A1"><v>1</v></c>',
        '<c r="A1"><v>1</v></c><c r="B1"><f t="shared" ref="B1:B3" si="0">A1*2</f><v>2</v></c>',
      )
      .replace('<c r="A2"><v>2</v></c>', '<c r="A2"><v>2</v></c><c r="B2"><f t="shared" si="0"/><v>4</v></c>')
      .replace(
        '<c r="A3"><v>3</v></c>',
        '<c r="A3"><v>3</v></c><c r="B3"><f t="shared" si="0"/><v>6</v></c>',
      ),
  );
  const reopened = await Workbook.open(path);
  await reopened.write(reopened.sheet(), [{ at: 'B1', rows: [['Kopf']] }], []);
  expect(cellsOf(await Workbook.open(path))).toMatchObject({ B1: 'Kopf', B2: '4', B3: '6' });
});

test('a value only Excel can calculate stays visible and is reported', async () => {
  const workbook = await Workbook.create(path, 'S');
  await workbook.write(workbook.sheet(), [{ at: 'A1', rows: [['=FOOBAR(1)']] }], []);
  await patchPart('xl/worksheets/sheet1.xml', (xml) =>
    xml.replace(/<c r="A1"[^>]*>.*?<\/c>/, '<c r="A1"><f>FOOBAR(1)</f><v>7.5</v></c>'),
  );
  const reopened = await Workbook.open(path);
  expect(cellsOf(reopened)).toEqual({ A1: '7,5' });
  const result = await reopened.write(reopened.sheet(), [{ at: 'A2', rows: [[1]] }], []);
  expect(result.onlyExcel).toEqual(['S!A1']);
  expect(await part('xl/worksheets/sheet1.xml')).toContain('<v>7.5</v>');
});

test('wrong formulas are reported with their cell', async () => {
  const workbook = await Workbook.create(path, 'S');
  const result = await workbook.write(
    workbook.sheet(),
    [{ at: 'A1', rows: [['=SUMME(1,2)', '=1/0', 3]] }],
    [],
  );
  expect(result.errors).toEqual([
    { cell: 'A1', error: '#NAME?' },
    { cell: 'B1', error: '#DIV/0!' },
  ]);
});

test('a refused change leaves the file untouched and no temporary file behind', async () => {
  const workbook = await Workbook.create(path, 'S');
  await workbook.write(workbook.sheet(), [{ at: 'A1', rows: [[1]] }], []);
  const before = await readFile(path);
  const reopened = await Workbook.open(path);
  await expect(reopened.write(reopened.sheet(), [{ at: 'XFD1', rows: [[1, 2]] }], [])).rejects.toThrow();
  await expect(
    reopened.write(reopened.sheet(), [], [{ range: 'A1:A9999999', formula: '=1' }]),
  ).rejects.toThrow();
  expect(await readFile(path)).toEqual(before);
  expect(await readdir(join(path, '..'))).toEqual(['Mappe.xlsx']);
});

test('text with special characters and several sheets', async () => {
  const workbook = await Workbook.create(path, 'Größen & Maße');
  const text = ' <b>"Öl" & \'Wasser\'</b>\nzweite Zeile ';
  await workbook.write(workbook.sheet(), [{ at: 'B2', rows: [[text]] }], []);
  workbook.addSheet('Zwei');
  await workbook.write(workbook.sheet('Zwei'), [{ at: 'A1', rows: [["='Größen & Maße'!B2"]] }], []);
  const reopened = await Workbook.open(path);
  expect(reopened.sheets().map((sheet) => sheet.name)).toEqual(['Größen & Maße', 'Zwei']);
  expect(cellsOf(reopened, 'Zwei')).toEqual({ A1: text });
  expect(() => reopened.sheet('Drei')).toThrow(/Größen & Maße, Zwei/);
  expect(() => reopened.addSheet('a/b')).toThrow();
});

test('files that are not workbooks are refused with a clear message', async () => {
  await writeFile(path, 'kein Excel');
  await expect(Workbook.open(path)).rejects.toThrow(/not a readable .xlsx/);
  await expect(Workbook.open(path.replace('.xlsx', '.xls'))).rejects.toThrow(/Only .xlsx/);
});
