import { SlError, type Api, type Doc, type ItemStock, type Warehouse } from './types';

const BASE = '/b1s/v2';
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`; // OData string literal
const qs = (p: Record<string, string>) => Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const ITEM_SELECT = 'ItemCode,ItemName,BarCode,ItemWarehouseInfoCollection';

/** SL v2 through the Vite proxy; B1SESSION/ROUTEID cookies ride along. */
export function createLiveApi(fetchFn: typeof fetch = (...a) => fetch(...a)): Api {
  let company = '';

  async function req<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const res = await fetchFn(BASE + path, {
      method, credentials: 'include', headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { if (res.ok) throw new SlError('Respuesta no válida del Service Layer', res.status); }
    if (!res.ok) {
      const m = json?.error?.message;
      const slMsg = typeof m === 'string' ? m : m?.value;
      // no SL error body on a 404 = the Vite proxy has no SL behind it
      if (!slMsg && res.status === 404) throw new SlError('Service Layer no encontrado: revisa SL_URL en .env y reinicia pnpm dev', 404);
      throw new SlError(slMsg || res.statusText || `Error ${res.status}`, res.status);
    }
    return json as T;
  }
  async function list<T>(path: string, extra?: Record<string, string>): Promise<T[]> {
    const out: T[] = [];
    for (let p: string | undefined = path; p;) {
      const r: { value: T[]; '@odata.nextLink'?: string } = await req('GET', p, undefined, extra);
      out.push(...r.value);
      const next = r['@odata.nextLink']; // SL gives it relative to /b1s/v2
      p = next && '/' + next.replace(/^\/?(b1s\/v2\/)?/, '');
    }
    return out;
  }

  return {
    mode: 'live',
    login: async (c) => { await req('POST', '/Login', c); company = c.CompanyDB; },
    companyLabel: () => company,
    warehouses: () => list<Warehouse>('/Warehouses?' + qs({ $select: 'WarehouseCode,WarehouseName' })),
    openDocs: async (kind, whs) => {
      const docs = await list<Doc>(`/${kind}?` + qs({
        $filter: "DocumentStatus eq 'bost_Open'",
        $select: 'DocEntry,DocNum,CardCode,CardName,DocDueDate,DocumentLines',
        $orderby: 'DocDueDate',
      }), { Prefer: 'odata.maxpagesize=50' });
      return docs
        .map((d) => ({ ...d, DocumentLines: d.DocumentLines.filter((l) => l.LineStatus === 'bost_Open' && l.RemainingOpenQuantity > 0 && l.WarehouseCode === whs) }))
        .filter((d) => d.DocumentLines.length);
    },
    getItems: async (codes) => codes.length
      ? list<ItemStock>('/Items?' + qs({ $filter: codes.map((c) => `ItemCode eq ${lit(c)}`).join(' or '), $select: ITEM_SELECT }), { Prefer: `odata.maxpagesize=${codes.length}` })
      : [],
    searchItems: (q) => list<ItemStock>('/Items?' + qs({
      $filter: `contains(ItemCode,${lit(q)}) or contains(ItemName,${lit(q)})`, $select: ITEM_SELECT, $top: '20',
    })),
    post: async (kind, body) => ({ DocNum: (await req<{ DocNum: number }>('POST', `/${kind}`, body)).DocNum }),
  };
}
