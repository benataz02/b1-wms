import { describe, expect, test } from 'vitest';
import { createLiveApi } from './live';
import { SlError } from './types';

type Call = { url: string; init: RequestInit };
function fake(respond: (c: Call) => { status?: number; body?: unknown }) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: RequestInit = {}) => {
    const c = { url: decodeURIComponent(url), init };
    calls.push(c);
    const { status = 200, body } = respond(c);
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('live api', () => {
  test('login posts credentials', async () => {
    const f = fake(() => ({ body: { SessionId: 'x' } }));
    const api = createLiveApi(f.fn);
    const creds = { CompanyDB: 'SBO_TEST', UserName: 'manager', Password: 'p' };
    await api.login(creds);
    expect(f.calls[0].url).toBe('/b1s/v2/Login');
    expect(f.calls[0].init.method).toBe('POST');
    expect(f.calls[0].init.credentials).toBe('include');
    expect(JSON.parse(f.calls[0].init.body as string)).toEqual(creds);
    expect(api.companyLabel()).toBe('SBO_TEST');
  });

  test('openDocs query', async () => {
    const f = fake(() => ({ body: { value: [
      { DocEntry: 1, DocNum: 10, CardCode: 'C', CardName: 'N', DocDueDate: '2026-12-03', DocumentLines: [
        { LineNum: 0, ItemCode: 'A', ItemDescription: 'a', RemainingOpenQuantity: 2, WarehouseCode: '01', LineStatus: 'bost_Open' },
        { LineNum: 1, ItemCode: 'B', ItemDescription: 'b', RemainingOpenQuantity: 2, WarehouseCode: '03', LineStatus: 'bost_Open' },
        { LineNum: 2, ItemCode: 'C', ItemDescription: 'c', RemainingOpenQuantity: 0, WarehouseCode: '01', LineStatus: 'bost_Close' },
      ] },
      { DocEntry: 2, DocNum: 11, CardCode: 'C', CardName: 'N', DocDueDate: '2026-12-03', DocumentLines: [
        { LineNum: 0, ItemCode: 'B', ItemDescription: 'b', RemainingOpenQuantity: 2, WarehouseCode: '03', LineStatus: 'bost_Open' },
      ] },
    ] } }));
    const docs = await createLiveApi(f.fn).openDocs('Orders', '01');
    expect(f.calls[0].url.startsWith('/b1s/v2/Orders?')).toBe(true);
    expect(f.calls[0].url).toContain("DocumentStatus eq 'bost_Open'");
    expect(f.calls[0].url).toContain('$select=DocEntry,DocNum,CardCode,CardName,DocDueDate,DocumentLines');
    expect(docs.map((d) => d.DocEntry)).toEqual([1]);
    expect(docs[0].DocumentLines.map((l) => l.LineNum)).toEqual([0]);
  });

  test('openDocs follows @odata.nextLink', async () => {
    const doc = (DocEntry: number) => ({ DocEntry, DocNum: DocEntry, CardCode: 'C', CardName: 'N', DocDueDate: '2026-12-03', DocumentLines: [
      { LineNum: 0, ItemCode: 'A', ItemDescription: 'a', RemainingOpenQuantity: 1, WarehouseCode: '01', LineStatus: 'bost_Open' }] });
    const f = fake((c) => ({ body: c.url.includes('$skip=50')
      ? { value: [doc(2)] }
      : { value: [doc(1)], '@odata.nextLink': "Orders?$filter=DocumentStatus eq 'bost_Open'&$skip=50" } }));
    const docs = await createLiveApi(f.fn).openDocs('Orders', '01');
    expect(docs.map((d) => d.DocEntry)).toEqual([1, 2]);
    expect(f.calls[1].url.startsWith('/b1s/v2/Orders?')).toBe(true);
    expect(f.calls[1].init.headers).toMatchObject({ Prefer: 'odata.maxpagesize=50' });
  });

  test('escapes quotes', async () => {
    const f = fake(() => ({ body: { value: [] } }));
    await createLiveApi(f.fn).searchItems("1/2'");
    expect(f.calls[0].url).toContain("'1/2'''");
  });

  test('maps SL error body', async () => {
    for (const message of [{ value: 'Stock negativo' }, 'Stock negativo']) {
      const f = fake(() => ({ status: 400, body: { error: { code: -10, message } } }));
      const err = await createLiveApi(f.fn).post('DeliveryNotes', { CardCode: 'C', DocumentLines: [] }).catch((e) => e);
      expect(err).toBeInstanceOf(SlError);
      expect(err).toMatchObject({ message: 'Stock negativo', status: 400 });
    }
  });

  test('non-JSON error body (proxy down) -> SlError', async () => {
    const fn = (async () => new Response('<html>Bad Gateway</html>', { status: 502, statusText: 'Bad Gateway' })) as unknown as typeof fetch;
    await expect(createLiveApi(fn).warehouses()).rejects.toMatchObject({ status: 502, message: 'Bad Gateway' });
  });

  test('404 without SL body hints at SL_URL', async () => {
    const fn = (async () => new Response('', { status: 404, statusText: 'Not Found' })) as unknown as typeof fetch;
    await expect(createLiveApi(fn).warehouses()).rejects.toMatchObject({ status: 404, message: expect.stringMatching(/SL_URL/) });
  });

  test('401 -> SlError status 401', async () => {
    const f = fake(() => ({ status: 401, body: { error: { code: 301, message: 'Invalid session' } } }));
    await expect(createLiveApi(f.fn).warehouses()).rejects.toMatchObject({ status: 401 });
  });

  test('post returns DocNum', async () => {
    const f = fake(() => ({ status: 201, body: { DocEntry: 5, DocNum: 777 } }));
    const r = await createLiveApi(f.fn).post('DeliveryNotes', { CardCode: 'C', DocumentLines: [] });
    expect(f.calls[0].url).toBe('/b1s/v2/DeliveryNotes');
    expect(f.calls[0].init.method).toBe('POST');
    expect(r).toEqual({ DocNum: 777 });
  });
});
