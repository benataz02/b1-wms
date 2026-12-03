import { AnalyticalTable, Input } from '@ui5/webcomponents-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ItemStock } from '../api/types';
import { available } from '../wms';
import type { ScreenProps } from './types';

const num = { hAlign: 'End' as const, width: 120 };
const columns = [
  { Header: 'Artículo', accessor: 'ItemCode', width: 180 },
  { Header: 'Descripción', accessor: 'ItemName' },
  { Header: 'Almacén', accessor: 'WarehouseCode', width: 100 },
  { Header: 'En stock', accessor: 'InStock', ...num },
  { Header: 'Comprometido', accessor: 'Committed', ...num },
  { Header: 'Pedido', accessor: 'Ordered', ...num },
  { Header: 'Disponible', accessor: 'Available', ...num },
];

export function Stock({ onError }: ScreenProps) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<ItemStock[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = setTimeout(() => {
      setLoading(true);
      api.searchItems(q).then(setItems, onError).finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = (q.trim().length < 2 ? [] : items).flatMap((i) => i.ItemWarehouseInfoCollection.map((w) => ({ ItemCode: i.ItemCode, ItemName: i.ItemName, ...w, Available: available(w) })));
  return (
    <>
      <div className="toolbar">
        <Input type="Search" showClearIcon placeholder="Buscar artículo por código o descripción" style={{ width: '24rem' }}
          value={q} onInput={(e) => setQ(e.target.value)} />
      </div>
      <AnalyticalTable columns={columns} data={rows} loading={loading} visibleRows={15}
        noDataText={q.trim().length < 2 ? 'Escribe al menos 2 caracteres' : 'Sin resultados'} />
    </>
  );
}
