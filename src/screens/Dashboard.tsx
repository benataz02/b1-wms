import { Card, CardHeader, List, ListItemStandard } from '@ui5/webcomponents-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Doc } from '../api/types';
import { dashCounts, ymd } from '../wms';
import type { ScreenProps } from './types';

const byDue = (ds: Doc[]) => [...ds].sort((a, b) => a.DocDueDate.localeCompare(b.DocDueDate));

export function Dashboard({ whs, go, onError }: ScreenProps) {
  const [data, setData] = useState<{ pos: Doc[]; sos: Doc[] } | null>(null);
  useEffect(() => {
    Promise.all([api.openDocs('PurchaseOrders', whs), api.openDocs('Orders', whs)])
      .then(([pos, sos]) => setData({ pos, sos }), onError);
  }, [whs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;
  const today = new Date();
  const c = dashCounts(data.pos, data.sos, today);
  const tiles = [
    { t: 'Pedidos de compra abiertos', v: c.openPO, go: 'receive' as const },
    { t: 'Pedidos de venta abiertos', v: c.openSO, go: 'pick' as const },
    { t: 'Compras atrasadas', v: c.overduePO, cls: 'negative', go: 'receive' as const },
    { t: 'Ventas atrasadas', v: c.overdueSO, cls: 'negative', go: 'pick' as const },
    { t: 'Envíos hoy', v: c.dueToday, cls: 'critical', go: 'pick' as const },
  ];
  const t = ymd(today);
  const item = (d: Doc, to: 'receive' | 'pick') => (
    <ListItemStandard key={d.DocEntry} type="Active" onClick={() => go(to)} text={`${d.DocNum} · ${d.CardName}`}
      description={`${d.DocumentLines.length} ${d.DocumentLines.length === 1 ? 'línea' : 'líneas'}`} additionalText={d.DocDueDate.slice(0, 10)}
      additionalTextState={d.DocDueDate.slice(0, 10) < t ? 'Negative' : d.DocDueDate.slice(0, 10) === t ? 'Critical' : 'None'} />
  );

  return (
    <>
      <div className="tiles">
        {tiles.map((x) => (
          <Card key={x.t} header={<CardHeader titleText={x.t} interactive onClick={() => go(x.go)} />}>
            <div className={'kpi ' + (x.v ? x.cls ?? '' : '')}>{x.v}</div>
          </Card>
        ))}
      </div>
      <div className="cols">
        <Card header={<CardHeader titleText="Próximas recepciones" />}>
          <List noDataText="Nada pendiente de recibir">{byDue(data.pos).slice(0, 5).map((d) => item(d, 'receive'))}</List>
        </Card>
        <Card header={<CardHeader titleText="Próximos envíos" />}>
          <List noDataText="Nada pendiente de enviar">{byDue(data.sos).slice(0, 5).map((d) => item(d, 'pick'))}</List>
        </Card>
      </div>
    </>
  );
}
