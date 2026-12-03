import { shiftDueDates } from '../wms';
import { SlError, type Api, type Doc, type ItemStock, type TargetDoc, type TargetKind, type Warehouse } from './types';

export interface Fixtures { warehouses: Warehouse[]; purchaseOrders: Doc[]; orders: Doc[]; items: ItemStock[] }

/** In-memory SL stand-in for the demo; never touches the network. */
export function createDemoApi(fx: Fixtures, today = new Date()): Api {
  const s = structuredClone(fx);
  const docs = { PurchaseOrders: shiftDueDates(s.purchaseOrders, today), Orders: shiftDueDates(s.orders, today) };
  let nextDocNum = 900001;
  const copy = <T,>(v: T): Promise<T> => Promise.resolve(structuredClone(v));

  const resolve = (kind: TargetKind, body: TargetDoc) =>
    body.DocumentLines.map((t) => {
      const base = (kind === 'PurchaseDeliveryNotes' ? docs.PurchaseOrders : docs.Orders).find((d) => d.DocEntry === t.BaseEntry);
      const line = base?.DocumentLines.find((l) => l.LineNum === t.BaseLine && l.LineStatus === 'bost_Open');
      if (!line) throw new SlError(`Línea base ${t.BaseEntry}/${t.BaseLine} no encontrada o cerrada`, 400);
      if (!(t.Quantity > 0) || t.Quantity > line.RemainingOpenQuantity)
        throw new SlError(`Cantidad ${t.Quantity} no válida para la línea ${t.BaseLine + 1} (pendiente ${line.RemainingOpenQuantity})`, 400);
      const w = s.items.find((i) => i.ItemCode === line.ItemCode)?.ItemWarehouseInfoCollection.find((x) => x.WarehouseCode === t.WarehouseCode);
      if (kind === 'DeliveryNotes' && t.Quantity > (w?.InStock ?? 0)) // SL default: no negative stock
        throw new SlError(`${line.ItemCode}: la cantidad cae en inventario negativo en el almacén ${t.WarehouseCode} (stock ${w?.InStock ?? 0})`, 400);
      return { t, line, w };
    });

  return {
    mode: 'demo',
    login: async () => {},
    companyLabel: () => 'DEMO',
    warehouses: () => copy(s.warehouses),
    openDocs: (kind, whs) =>
      copy(docs[kind]
        .map((d) => ({ ...d, DocumentLines: d.DocumentLines.filter((l) => l.LineStatus === 'bost_Open' && l.RemainingOpenQuantity > 0 && l.WarehouseCode === whs) }))
        .filter((d) => d.DocumentLines.length)),
    getItems: (codes) => copy(s.items.filter((i) => codes.includes(i.ItemCode))),
    searchItems: (q) => {
      const n = q.trim().toLowerCase();
      return copy(s.items.filter((i) => i.ItemCode.toLowerCase().includes(n) || (i.ItemName ?? '').toLowerCase().includes(n)).slice(0, 20));
    },
    post: async (kind, body) => {
      const resolved = resolve(kind, body); // validate everything before mutating anything
      for (const { t, line, w } of resolved) {
        line.RemainingOpenQuantity -= t.Quantity;
        if (line.RemainingOpenQuantity === 0) line.LineStatus = 'bost_Close';
        if (!w) continue;
        if (kind === 'PurchaseDeliveryNotes') { w.InStock += t.Quantity; w.Ordered = Math.max(0, w.Ordered - t.Quantity); }
        else { w.InStock -= t.Quantity; w.Committed = Math.max(0, w.Committed - t.Quantity); }
      }
      return { DocNum: nextDocNum++ };
    },
  };
}
