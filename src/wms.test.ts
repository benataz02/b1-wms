import { describe, expect, test } from 'vitest';
import type { Doc, DocLine, ItemStock } from './api/types';
import { available, buildTarget, dashCounts, matchScan, shiftDueDates } from './wms';

const line = (LineNum: number, open: number, extra: Partial<DocLine> = {}): DocLine => ({
  LineNum, ItemCode: 'A' + LineNum, ItemDescription: 'Item ' + LineNum, RemainingOpenQuantity: open, WarehouseCode: '01', LineStatus: 'bost_Open', ...extra,
});
const doc = (DocEntry: number, DocDueDate: string, lines: DocLine[] = [line(0, 5)]): Doc => ({
  DocEntry, DocNum: 1000 + DocEntry, CardCode: 'C1', CardName: 'Cliente', DocDueDate, DocumentLines: lines,
});

describe('buildTarget', () => {
  const d = doc(7, '2026-12-01', [line(0, 5), line(1, 3)]);
  test('buildTarget maps base refs', () => {
    expect(buildTarget(d, { 0: 2, 1: 0 }, 22)).toEqual({
      CardCode: 'C1',
      DocumentLines: [{ BaseType: 22, BaseEntry: 7, BaseLine: 0, Quantity: 2, WarehouseCode: '01' }],
    });
  });
  test('buildTarget rejects', () => {
    expect(() => buildTarget(d, { 0: 6 }, 22)).toThrow(/supera/);
    expect(() => buildTarget(d, { 0: 0, 1: 0 }, 22)).toThrow(/ninguna/);
    expect(() => buildTarget(d, {}, 17)).toThrow(/ninguna/);
    expect(() => buildTarget(d, { 0: -1, 1: 2 }, 17)).toThrow();
  });
});

test('available', () => {
  expect(available({ WarehouseCode: '01', InStock: 10, Committed: 4, Ordered: 3 })).toBe(9);
});

describe('matchScan', () => {
  const lines = [line(0, 1, { ItemCode: 'ABC-1' }), line(1, 1, { ItemCode: 'XYZ' })];
  const items: ItemStock[] = [{ ItemCode: 'XYZ', ItemName: 'x', BarCode: '8412345', ItemWarehouseInfoCollection: [] }];
  test('matches ItemCode case-insensitively and trimmed', () => expect(matchScan(lines, '  abc-1 ', items)).toBe(0));
  test('matches BarCode', () => expect(matchScan(lines, '8412345', items)).toBe(1));
  test('unknown -> undefined', () => expect(matchScan(lines, 'nope', items)).toBeUndefined());
});

test('shiftDueDates', () => {
  const dates = ['2022-04-30', '2025-01-10', '2030-01-01', '2024-06-01', '2025-11-03', '2023-03-03', '2028-12-31', '2025-05-05', '2025-02-02', '2026-01-01'];
  const docs = dates.map((d, i) => doc(i, d));
  const before = JSON.stringify(docs);
  const out = shiftDueDates(docs, new Date('2026-12-03T10:00:00'));
  expect(JSON.stringify(docs)).toBe(before);
  const byOrig = [...docs].sort((a, b) => a.DocDueDate.localeCompare(b.DocDueDate)).map(d => d.DocEntry);
  const shifted = byOrig.map(e => out.find(d => d.DocEntry === e)!.DocDueDate);
  expect(shifted.slice(0, 2).every(d => d < '2026-12-03')).toBe(true);
  expect(shifted.slice(2, 4)).toEqual(['2026-12-03', '2026-12-03']);
  expect(shifted.slice(4).every(d => d > '2026-12-03')).toBe(true);
  expect([...shifted].sort()).toEqual(shifted);
});

test('dashCounts', () => {
  const today = new Date('2026-12-03T10:00:00');
  const pos = [doc(1, '2026-12-01'), doc(2, '2026-12-03'), doc(3, '2026-12-09')];
  const sos = [doc(4, '2026-11-30'), doc(5, '2026-12-03'), doc(6, '2026-12-03')];
  expect(dashCounts(pos, sos, today)).toEqual({ openPO: 3, openSO: 3, overduePO: 1, overdueSO: 1, dueToday: 2 });
});
