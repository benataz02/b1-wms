import navBackIcon from '@ui5/webcomponents-icons/dist/nav-back.js';
import barCodeIcon from '@ui5/webcomponents-icons/dist/bar-code.js';
import {
  AnalyticalTable, type AnalyticalTableCellInstance, type AnalyticalTableColumnDefinition, Bar, Button, Dialog, Input, List, ListItemStandard, MessageStrip, StepInput, Title, Toast,
} from '@ui5/webcomponents-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { SlError, type Doc, type DocLine, type ItemStock } from '../api/types';
import { buildTarget, matchScan, ymd } from '../wms';
import type { ScreenProps } from './types';

const FLOWS = {
  receive: { kind: 'PurchaseOrders', target: 'PurchaseDeliveryNotes', baseType: 22, title: 'Recepción', docName: 'entrada de mercancía', action: 'Contabilizar entrada', partner: 'Proveedor' },
  pick: { kind: 'Orders', target: 'DeliveryNotes', baseType: 17, title: 'Picking y envío', docName: 'entrega', action: 'Contabilizar entrega', partner: 'Cliente' },
} as const;

type Msg = { design: 'Negative' | 'Critical'; text: string } | null;

export function DocFlow({ flow, whs, onError }: ScreenProps & { flow: keyof typeof FLOWS }) {
  const f = FLOWS[flow];
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState('');
  const [sel, setSel] = useState<Doc | null>(null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [items, setItems] = useState<ItemStock[]>([]);
  const [scan, setScan] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const posting = useRef(false); // state lags a render; a fast double-click must not post twice
  const [toast, setToast] = useState('');

  useEffect(() => { api.openDocs(f.kind, whs).then(setDocs, onError); }, [f.kind, whs, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (d: Doc) => {
    setSel(d);
    setMsg(null);
    setQty(Object.fromEntries(d.DocumentLines.map((l) => [l.LineNum, flow === 'receive' ? l.RemainingOpenQuantity : 0])));
    api.getItems([...new Set(d.DocumentLines.map((l) => l.ItemCode))]).then(setItems, onError);
  };
  const stock = (l: DocLine) => items.find((i) => i.ItemCode === l.ItemCode)?.ItemWarehouseInfoCollection.find((w) => w.WarehouseCode === l.WarehouseCode)?.InStock ?? 0;

  // takes the raw value: scanners type + Enter faster than React commits onInput
  const onScan = (raw: string) => {
    setScan('');
    if (!sel || !raw.trim()) return;
    const line = sel.DocumentLines.find((l) => l.LineNum === matchScan(sel.DocumentLines, raw, items));
    if (!line) return setMsg({ design: 'Critical', text: `No encontrado en el pedido: ${raw.trim()}` });
    if ((qty[line.LineNum] ?? 0) >= line.RemainingOpenQuantity) return setMsg({ design: 'Critical', text: `${line.ItemCode} ya está completo` });
    setQty((q) => ({ ...q, [line.LineNum]: Math.min(line.RemainingOpenQuantity, (q[line.LineNum] ?? 0) + 1) }));
    setMsg(null);
  };

  const askPost = () => {
    try { buildTarget(sel!, qty, f.baseType); setMsg(null); setConfirm(true); }
    catch (e) { setMsg({ design: 'Negative', text: (e as Error).message }); }
  };
  const doPost = async () => {
    if (posting.current) return;
    posting.current = true;
    setBusy(true);
    try {
      const r = await api.post(f.target, buildTarget(sel!, qty, f.baseType));
      setToast(`Documento ${r.DocNum} creado`);
      setSel(null);
      setReload((n) => n + 1);
    } catch (e) {
      if (e instanceof SlError && e.status === 401) onError(e);
      else setMsg({ design: 'Negative', text: (e as Error).message });
    } finally {
      posting.current = false;
      setBusy(false);
      setConfirm(false);
    }
  };

  const t = ymd(new Date());
  const due = (d: Doc) => d.DocDueDate.slice(0, 10);

  if (!sel) {
    const n = filter.trim().toLowerCase();
    const shown = [...(docs ?? [])].sort((a, b) => a.DocDueDate.localeCompare(b.DocDueDate)).filter((d) => !n || String(d.DocNum).includes(n) || d.CardName.toLowerCase().includes(n));
    return (
      <>
        <Title level="H3">{f.title}</Title>
        <div className="toolbar">
          <Input type="Search" showClearIcon placeholder={`Buscar por número o ${f.partner.toLowerCase()}`} style={{ width: '24rem' }}
            value={filter} onInput={(e) => setFilter(e.target.value)} />
        </div>
        <List loading={!docs} noDataText={shown.length ? undefined : n ? 'Sin resultados' : 'No hay pedidos abiertos en este almacén'} separators="Inner">
          {shown.map((d) => (
            <ListItemStandard key={d.DocEntry} type="Navigation" onClick={() => open(d)}
              text={`${d.DocNum} · ${d.CardName}`}
              description={`${d.DocumentLines.length} ${d.DocumentLines.length === 1 ? 'línea' : 'líneas'}`}
              additionalText={due(d) < t ? `Atrasado · ${due(d)}` : due(d) === t ? 'Hoy' : due(d)}
              additionalTextState={due(d) < t ? 'Negative' : due(d) === t ? 'Critical' : 'None'} />
          ))}
        </List>
        <Toast open={!!toast} onClose={() => setToast('')}>{toast}</Toast>
      </>
    );
  }

  const columns: AnalyticalTableColumnDefinition[] = [
    { Header: 'Artículo', accessor: 'ItemCode', width: 200 },
    { Header: 'Descripción', accessor: 'ItemDescription' },
    { Header: 'Pendiente', accessor: 'RemainingOpenQuantity', hAlign: 'End', width: 110 },
    { Header: 'Stock', id: 'stock', hAlign: 'End', width: 100, Cell: ({ row }: AnalyticalTableCellInstance) => stock(row.original as DocLine) },
    {
      Header: flow === 'receive' ? 'Recibido' : 'Preparado', id: 'qty', width: 170,
      Cell: ({ row }: AnalyticalTableCellInstance) => {
        const l = row.original as DocLine;
        return (
          <StepInput accessibleName={`Cantidad ${l.ItemCode}`} min={0} max={l.RemainingOpenQuantity} value={qty[l.LineNum] ?? 0}
            valueState={(qty[l.LineNum] ?? 0) === l.RemainingOpenQuantity ? 'Positive' : 'None'}
            onChange={(e) => setQty((q) => ({ ...q, [l.LineNum]: Number(e.target.value) }))} />
        );
      },
    },
  ];

  return (
    <>
      <Bar
        startContent={<><Button icon={navBackIcon} design="Transparent" accessibleName="Volver" onClick={() => setSel(null)} />
          <Title level="H4">{f.title} · Pedido {sel.DocNum} · {sel.CardName}</Title></>}
        endContent={<span>Entrega prevista {due(sel)}</span>}
      />
      <div className="toolbar">
        {flow === 'pick' && (
          <Input type="Text" placeholder="Escanear o teclear código de artículo" style={{ width: '22rem' }} value={scan}
            onInput={(e) => setScan(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onScan((e.currentTarget as unknown as { value: string }).value)} accessibleName="Escanear artículo" />
        )}
        {flow === 'pick' && <Button icon={barCodeIcon} onClick={() => onScan(scan)}>Añadir</Button>}
        <Button onClick={() => setQty(Object.fromEntries(sel.DocumentLines.map((l) => [l.LineNum, flow === 'pick' ? Math.max(0, Math.min(l.RemainingOpenQuantity, stock(l))) : l.RemainingOpenQuantity])))}>Marcar todo</Button>
        <Button onClick={() => setQty({})}>Poner a cero</Button>
      </div>
      {msg && <MessageStrip design={msg.design} onClose={() => setMsg(null)}>{msg.text}</MessageStrip>}
      <AnalyticalTable columns={columns} data={sel.DocumentLines} rowHeight={48} visibleRows={Math.min(12, sel.DocumentLines.length)} />
      <Bar design="FloatingFooter" style={{ marginTop: '1rem' }}
        endContent={<Button design="Emphasized" disabled={busy} onClick={askPost}>{f.action}</Button>} />
      <Dialog open={confirm} headerText="Confirmar" onClose={() => setConfirm(false)}
        footer={<Bar design="Footer" endContent={<>
          <Button design="Emphasized" disabled={busy} onClick={doPost}>Contabilizar</Button>
          <Button design="Transparent" disabled={busy} onClick={() => setConfirm(false)}>Cancelar</Button></>} />}>
        ¿Contabilizar {f.docName} del pedido {sel.DocNum} en {api.companyLabel()}?
      </Dialog>
    </>
  );
}
