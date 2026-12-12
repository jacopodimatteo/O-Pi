import { expect, test } from 'vitest';
import {
  columnName,
  columnNumber,
  parseCell,
  parseRange,
  rangeName,
  shiftFormula,
} from '../../src/main/tables/refs';

test('column names and numbers match Excel', () => {
  expect([1, 26, 27, 702, 703, 16384].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA', 'XFD']);
  expect(['A', 'Z', 'AA', 'ZZ', 'AAA', 'XFD'].map(columnNumber)).toEqual([1, 26, 27, 702, 703, 16384]);
});

test('ranges are normalised and bad addresses are refused', () => {
  expect(rangeName(parseRange('c9:$A$1'))).toBe('A1:C9');
  expect(rangeName(parseRange('B4'))).toBe('B4');
  for (const bad of ['', '4B', 'A0', 'XFE1', 'A1048577', 'A1:B2:C3', 'A:B']) {
    expect(() => parseRange(bad)).toThrow();
  }
  expect(parseCell('$AB$12')).toEqual({ row: 12, col: 28 });
});

test.each([
  ['=A1+B2', 1, 0, '=A2+B3'],
  ['=$A1+A$1+$A$1', 2, 3, '=$A3+D$1+$A$1'],
  ['=SUM(A1:B3)*LOG10(A1)', 1, 1, '=SUM(B2:C4)*LOG10(B2)'],
  ['="A1"&A1', 1, 0, '="A1"&A2'],
  ["='Blatt A1'!A1+Tabelle1!B2", 1, 0, "='Blatt A1'!A2+Tabelle1!B3"],
  ['=SUM(A:A)+SUM(3:3)', 1, 1, '=SUM(B:B)+SUM(4:4)'],
  ['=A1', -1, 0, '=#REF!'],
  ['=_xlfn.STDEV.S(A1:A9)', 1, 0, '=_xlfn.STDEV.S(A2:A10)'],
  ['=Umsatz2024+Tab1[Preis]', 1, 0, '=Umsatz2024+Tab1[Preis]'],
])('%s moved by %i rows and %i columns', (formula, rows, cols, expected) => {
  expect(shiftFormula(formula, rows, cols)).toBe(expected);
});
