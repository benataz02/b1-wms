import { Bar, Button, Card, CardHeader, Input, Label, MessageStrip } from '@ui5/webcomponents-react';
import { useState, type FormEvent } from 'react';
import { api } from '../api';

export function Login({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ CompanyDB: '', UserName: '', Password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try { await api.login(f); onDone(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
      <Card style={{ width: '22rem' }} header={<CardHeader titleText="Almacén B1" subtitleText="Iniciar sesión en SAP Business One" />}>
        <form onSubmit={submit} style={{ display: 'grid', gap: '.5rem', padding: '1rem' }}>
          <Label for="db" required>Base de datos</Label>
          <Input id="db" style={{ width: '100%' }} value={f.CompanyDB} onInput={set('CompanyDB')} required />
          <Label for="user" required>Usuario</Label>
          <Input id="user" style={{ width: '100%' }} value={f.UserName} onInput={set('UserName')} required />
          <Label for="pwd" required>Contraseña</Label>
          <Input id="pwd" style={{ width: '100%' }} type="Password" value={f.Password} onInput={set('Password')} required onKeyDown={(e) => e.key === 'Enter' && submit()} />
          {error && <MessageStrip design="Negative" hideCloseButton>{error}</MessageStrip>}
          <Bar design="Footer" endContent={<Button design="Emphasized" type="Submit" disabled={busy || !f.CompanyDB || !f.UserName}>Entrar</Button>} />
        </form>
      </Card>
    </div>
  );
}
