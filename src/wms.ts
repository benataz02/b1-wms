import type { Doc, DocLine, ItemStock, TargetDoc, WhsInfo } from './api/types';

/** Local calendar date as SL's YYYY-MM-DD */
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function buildTarget(doc: Doc, qty: Record<number, number>, baseType: 22 | 17): TargetDoc {
  const DocumentLines = doc.DocumentLines.flatMap((l) => {
    const q = qty[l.LineNum] ?? 0;
    if (!(q >= 0)) throw new Error(`Cantidad no válida en la línea ${l.LineNum + 1}`);
    if (q > l.RemainingOpenQuantity) throw new Error(`La cantidad de la línea ${l.LineNum + 1} supera la pendiente`);
    return q > 0 ? [{ BaseType: baseType, BaseEntry: doc.DocEntry, BaseLine: l.LineNum, Quantity: q, WarehouseCode: l.WarehouseCode }] : [];
  });
  if (!DocumentLines.length) throw new Error('No hay ninguna línea con cantidad');
  return { CardCode: doc.CardCode, DocumentLines };
}

export const available = (w: WhsInfo) => w.InStock - w.Committed + w.Ordered;

export function matchScan(lines: DocLine[], code: string, items: ItemStock[]): number | undefined {
  const c = code.trim().toUpperCase();
  const byBar = items.find((i) => i.BarCode && i.BarCode.toUpperCase() === c)?.ItemCode.toUpperCase();
  return lines.find((l) => l.ItemCode.toUpperCase() === c || l.ItemCode.toUpperCase() === byBar)?.LineNum;
}

/** Re-dates demo docs around today: oldest 20% overdue, next 15% due today, rest upcoming; order kept. */
export function shiftDueDates(docs: Doc[], today: Date): Doc[] {
  const n = docs.length, k = Math.ceil(n * 0.2), t = Math.ceil(n * 0.15);
  const rank = new Map([...docs].sort((a, b) => a.DocDueDate.localeCompare(b.DocDueDate)).map((d, i) => [d, i]));
  return docs.map((d) => {
    const i = rank.get(d)!;
    const off = i < k ? -(k - i) : i < k + t ? 0 : i - (k + t) + 1;
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + off);
    return { ...d, DocDueDate: ymd(day) };
  });
}

export function dashCounts(pos: Doc[], sos: Doc[], today: Date) {
  const t = ymd(today);
  const overdue = (ds: Doc[]) => ds.filter((d) => d.DocDueDate.slice(0, 10) < t).length;
  return {
    openPO: pos.length,
    openSO: sos.length,
    overduePO: overdue(pos),
    overdueSO: overdue(sos),
    dueToday: sos.filter((d) => d.DocDueDate.slice(0, 10) === t).length,
  };
}
