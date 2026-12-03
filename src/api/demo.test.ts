import { describe, expect, test } from 'vitest';
import { createDemoApi, type Fixtures } from './demo';
import { SlError } from './types';

const today = new Date('2026-12-03T10:00:00');
const fx = (): Fixtures => ({
  warehouses: [{ WarehouseCode: '01', WarehouseName: 'General' }, { WarehouseCode: 'EXT', WarehouseName: 'Externo' }],
  purchaseOrders: [
    { DocEntry: 1, DocNum: 101, CardCode: 'P1', CardName: 'Prov', DocDueDate: '2022-01-01', DocumentLines: [
      { LineNum: 0, ItemCode: 'A', ItemDescription: 'Alfa', RemainingOpenQuantity: 5, WarehouseCode: '01', LineStatus: 'bost_Open' },
      { LineNum: 1, ItemCode: 'B', ItemDescription: 'Beta', RemainingOpenQuantity: 0, WarehouseCode: '01', LineStatus: 'bost_Close' },
      { LineNum: 2, ItemCode: 'B', ItemDescription: 'Beta', RemainingOpenQuantity: 4, WarehouseCode: '03', LineStatus: 'bost_Open' },
    ] },
    { DocEntry: 2, DocNum: 102, CardCode: 'P1', CardName: 'Prov', DocDueDate: '2030-01-01', DocumentLines: [
      { LineNum: 0, ItemCode: 'B', ItemDescription: 'Beta', RemainingOpenQuantity: 4, WarehouseCode: '03', LineStatus: 'bost_Open' },
    ] },
  ],
  orders: [
    { DocEntry: 9, DocNum: 909, CardCode: 'C1', CardName: 'Cliente', DocDueDate: '2025-01-01', DocumentLines: [
      { LineNum: 0, ItemCode: 'A', ItemDescription: 'Alfa', RemainingOpenQuantity: 3, WarehouseCode: '01', LineStatus: 'bost_Open' },
    ] },
  ],
  items: [
    { ItemCode: 'A', ItemName: 'Alfa tornillo', BarCode: null, ItemWarehouseInfoCollection: [{ WarehouseCode: '01', InStock: 10, Committed: 3, Ordered: 5 }] },
    { ItemCode: 'B', ItemName: 'Beta tuerca', BarCode: null, ItemWarehouseInfoCollection: [{ WarehouseCode: '03', InStock: 0, Committed: 0, Ordered: 8 }] },
  ],
});
const whsA = async (api: ReturnType<typeof createDemoApi>) => (await api.getItems(['A']))[0].ItemWarehouseInfoCollection[0];

describe('demo api', () => {
  test('openDocs filters by warehouse and open lines', async () => {
    const docs = await createDemoApi(fx(), today).openDocs('PurchaseOrders', '01');
    expect(docs.map((d) => d.DocEntry)).toEqual([1]);
    expect(docs[0].DocumentLines.map((l) => l.LineNum)).toEqual([0]);
  });

  test('openDocs empty warehouse', async () => {
    expect(await createDemoApi(fx(), today).openDocs('Orders', 'EXT')).toEqual([]);
  });

  test('due dates are shifted', async () => {
    const docs = await createDemoApi(fx(), today).openDocs('PurchaseOrders', '03');
    expect(docs.some((d) => d.DocDueDate < '2026-12-03')).toBe(true);
    expect(docs.every((d) => d.DocDueDate >= '2026-11-01' && d.DocDueDate <= '2027-01-31')).toBe(true);
  });

  test('receipt updates state', async () => {
    const api = createDemoApi(fx(), today);
    const r = await api.post('PurchaseDeliveryNotes', { CardCode: 'P1', DocumentLines: [{ BaseType: 22, BaseEntry: 1, BaseLine: 0, Quantity: 2, WarehouseCode: '01' }] });
    expect(r.DocNum).toBeGreaterThanOrEqual(900001);
    expect((await api.openDocs('PurchaseOrders', '01'))[0].DocumentLines[0].RemainingOpenQuantity).toBe(3);
    expect(await whsA(api)).toMatchObject({ InStock: 12, Ordered: 3 });
    const r2 = await api.post('PurchaseDeliveryNotes', { CardCode: 'P1', DocumentLines: [{ BaseType: 22, BaseEntry: 1, BaseLine: 0, Quantity: 3, WarehouseCode: '01' }] });
    expect(r2.DocNum).toBe(r.DocNum + 1);
    expect(await api.openDocs('PurchaseOrders', '01')).toEqual([]);
  });

  test('delivery updates state', async () => {
    const api = createDemoApi(fx(), today);
    await api.post('DeliveryNotes', { CardCode: 'C1', DocumentLines: [{ BaseType: 17, BaseEntry: 9, BaseLine: 0, Quantity: 2, WarehouseCode: '01' }] });
    expect(await whsA(api)).toMatchObject({ InStock: 8, Committed: 1 });
  });

  test('delivery above stock is rejected like SL', async () => {
    const api = createDemoApi(fx(), today);
    const f2 = fx();
    f2.orders[0].DocumentLines[0].RemainingOpenQuantity = 50;
    const api2 = createDemoApi(f2, today);
    await expect(api2.post('DeliveryNotes', { CardCode: 'C1', DocumentLines: [{ BaseType: 17, BaseEntry: 9, BaseLine: 0, Quantity: 11, WarehouseCode: '01' }] }))
      .rejects.toThrow(/inventario negativo/);
    expect(await whsA(api2)).toMatchObject({ InStock: 10 });
    await expect(api.post('DeliveryNotes', { CardCode: 'C1', DocumentLines: [{ BaseType: 17, BaseEntry: 9, BaseLine: 0, Quantity: 3, WarehouseCode: '01' }] })).resolves.toBeTruthy();
  });

  test('invalid post does not mutate', async () => {
    const api = createDemoApi(fx(), today);
    const bad = api.post('PurchaseDeliveryNotes', { CardCode: 'P1', DocumentLines: [
      { BaseType: 22, BaseEntry: 1, BaseLine: 0, Quantity: 1, WarehouseCode: '01' },
      { BaseType: 22, BaseEntry: 1, BaseLine: 2, Quantity: 9, WarehouseCode: '03' },
    ] });
    await expect(bad).rejects.toBeInstanceOf(SlError);
    expect((await api.openDocs('PurchaseOrders', '01'))[0].DocumentLines[0].RemainingOpenQuantity).toBe(5);
    expect(await whsA(api)).toMatchObject({ InStock: 10, Ordered: 5 });
  });

  test('searchItems', async () => {
    const api = createDemoApi(fx(), today);
    expect((await api.searchItems('TUERCA')).map((i) => i.ItemCode)).toEqual(['B']);
    expect((await api.searchItems('a')).length).toBe(2);
  });

  test('searchItems tolerates items without a name', async () => {
    const f = fx();
    f.items.push({ ItemCode: 'NONAME', ItemName: null, BarCode: null, ItemWarehouseInfoCollection: [] });
    expect((await createDemoApi(f, today).searchItems('tornillo')).map((i) => i.ItemCode)).toEqual(['A']);
  });

  test('returned data is a copy', async () => {
    const api = createDemoApi(fx(), today);
    (await api.openDocs('PurchaseOrders', '01'))[0].DocumentLines[0].RemainingOpenQuantity = 0;
    expect((await api.openDocs('PurchaseOrders', '01'))[0].DocumentLines[0].RemainingOpenQuantity).toBe(5);
  });
});
