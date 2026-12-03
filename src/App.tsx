import homeIcon from '@ui5/webcomponents-icons/dist/home.js';
import arriveIcon from '@ui5/webcomponents-icons/dist/journey-arrive.js';
import departIcon from '@ui5/webcomponents-icons/dist/journey-depart.js';
import productIcon from '@ui5/webcomponents-icons/dist/product.js';
import { MessageStrip, Option, Select, ShellBar, SideNavigation, SideNavigationItem, Tag } from '@ui5/webcomponents-react';
import { useEffect, useState } from 'react';
import { api } from './api';
import { SlError, type Warehouse } from './api/types';
import { Dashboard } from './screens/Dashboard';
import { DocFlow } from './screens/DocFlow';
import { Login } from './screens/Login';
import { Stock } from './screens/Stock';
import type { Screen } from './screens/types';

const NAV: { key: Screen; text: string; icon: string }[] = [
  { key: 'dash', text: 'Panel', icon: homeIcon },
  { key: 'receive', text: 'Recepción', icon: arriveIcon },
  { key: 'pick', text: 'Picking y envío', icon: departIcon },
  { key: 'stock', text: 'Stock', icon: productIcon },
];

export default function App() {
  // screen lives in the URL hash so a refresh keeps it
  const [screen, setScreenState] = useState<Screen>(() => (NAV.some((n) => '#' + n.key === location.hash) ? location.hash.slice(1) : 'dash') as Screen);
  const setScreen = (s: Screen) => { location.hash = s; setScreenState(s); };
  const [whs, setWhs] = useState('01');
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [error, setError] = useState('');
  const [authed, setAuthed] = useState(api.mode === 'demo');
  const onError = (e: unknown) => {
    if (e instanceof SlError && e.status === 401) { setAuthed(false); setError('La sesión ha caducado. Vuelve a iniciar sesión.'); return; }
    setError(e instanceof Error ? e.message : String(e));
  };

  useEffect(() => { if (authed) api.warehouses().then(setWarehouses, onError); }, [authed]);
  if (!authed) return (
    <>
      {error && <MessageStrip design="Critical" onClose={() => setError('')}>{error}</MessageStrip>}
      <Login onDone={() => { setError(''); setAuthed(true); }} />
    </>
  );
  const props = { whs, go: setScreen, onError };

  return (
    <>
      <ShellBar
        primaryTitle="Almacén B1"
        secondaryTitle={warehouses.find((w) => w.WarehouseCode === whs)?.WarehouseName}
        content={<Tag design={api.mode === 'demo' ? 'Critical' : 'Information'}>{api.companyLabel()}</Tag>}
      />
      <div className="layout">
        <SideNavigation onSelectionChange={(e) => setScreen(e.detail.item.dataset.key as Screen)}>
          {NAV.map((n) => (
            <SideNavigationItem key={n.key} data-key={n.key} text={n.text} icon={n.icon} selected={screen === n.key} />
          ))}
        </SideNavigation>
        <main className="main">
          <div className="toolbar">
            <Select accessibleName="Almacén de trabajo" style={{ width: '20rem' }} onChange={(e) => setWhs(e.detail.selectedOption.dataset.code!)}>
              {warehouses.map((w) => (
                <Option key={w.WarehouseCode} data-code={w.WarehouseCode} selected={w.WarehouseCode === whs}>
                  {w.WarehouseCode} · {w.WarehouseName}
                </Option>
              ))}
            </Select>
          </div>
          {error && <MessageStrip design="Negative" onClose={() => setError('')}>{error}</MessageStrip>}
          {screen === 'dash' && <Dashboard {...props} />}
          {(screen === 'receive' || screen === 'pick') && <DocFlow key={screen + whs} flow={screen} {...props} />}
          {screen === 'stock' && <Stock {...props} />}
        </main>
      </div>
    </>
  );
}
