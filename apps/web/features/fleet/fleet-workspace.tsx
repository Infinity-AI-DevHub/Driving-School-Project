'use client';

import { Fuel, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { dateToday, FleetForm, type FormKind } from './fleet-forms';

type Branch = { id: string; name: string };
type Vehicle = { id: string; plate: string; make: string; model: string; vehicleClass: string; fuelType: string; currentOdometer: number; inService: 0 | 1; nextServiceOn: string | null };
type Maintenance = { id: string; kind: string; description: string; dueDate: string; status: string; completedOn: string | null; odometer: number | null; cost: string | null; receiptReference: string | null };
type FuelEntry = { id: string; filledOn: string; odometer: number; litres: string; totalCost: string; notes: string | null; receiptReference: string | null };
type History = { maintenance: Maintenance[]; fuel: FuelEntry[]; totals: { litres: string; fuelCost: string } };
type Editor = { kind: FormKind; id: string };

const currency = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' });

export function FleetWorkspace() {
  const [access, setAccess] = useState<(WorkspaceAccount & { branches: Branch[] }) | null>(null);
  const [branch, setBranch] = useState('');
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const account = await apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal);
        if (account.role === 'instructor') {
          setAccess({ ...account, branches: [] });
          setError('Fleet administration is available to authorized office staff.');
          return;
        }
        const branches = await apiRequest<Branch[]>('/staff/branches', undefined, controller.signal);
        setAccess({ ...account, branches });
        setBranch(branches[0]?.id ?? '');
      } catch (error) {
        if (controller.signal.aborted) return;
        setNeedsLogin(error instanceof ApiError && error.status === 401);
        setError(error instanceof Error ? error.message : 'Could not open the fleet workspace.');
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return (
    <OperationsShell account={access ?? undefined} title="Fleet"
      description="Manage vehicles, maintenance, repairs and fuel records."
      tools={access?.branches.length ? <BranchPicker branches={access.branches} value={branch} onChange={setBranch} /> : undefined}>
      {error && <p role="alert" className="staff-error">{error}{needsLogin && <> <Link className="text-link" href="/login">Sign in</Link></>}</p>}
      {!access && !error && <p role="status">Checking staff access…</p>}
      {access && access.role !== 'instructor' && (branch ?
        <BranchFleet key={branch} branch={branch} canWrite={access.role !== 'main_office'} />
      : <p>No branches are available to this account.</p>)}
    </OperationsShell>
  );
}

function BranchFleet({ branch, canWrite }: { branch: string; canWrite: boolean }) {
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [history, setHistory] = useState<History | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const endpoint = `/branches/${branch}/fleet`;
  const vehicle = vehicles?.find(({ id }) => id === vehicleId);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Vehicle[]>(endpoint, undefined, controller.signal).then(setVehicles).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [endpoint]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  function open(id: string) {
    void run(async () => {
      const detail = await apiRequest<History>(`${endpoint}/${id}`);
      setVehicleId(id);
      setHistory(detail);
    });
  }

  function start(kind: FormKind, id = crypto.randomUUID()) {
    setError('');
    setNotice('');
    setEditor({ kind, id });
  }

  async function refresh(id: string) {
    const [list, detail] = await Promise.all([
      apiRequest<Vehicle[]>(endpoint), apiRequest<History>(`${endpoint}/${id}`),
    ]);
    setVehicles(list);
    setHistory(detail);
    setVehicleId(id);
  }

  function save(input: Record<string, unknown>) {
    if (!editor) return;
    void run(async () => {
      const { kind, id } = editor;
      const base = `${endpoint}/${vehicleId}`;
      const path = kind === 'vehicle' ? endpoint : kind === 'completion' ? `${base}/maintenance/${id}` : `${base}/${kind}`;
      await apiRequest(path, { body: kind === 'completion' ? { ...input, status: 'Completed' } : { ...input, id } });
      setEditor(null);
      setNotice('Saved.');
      await refresh(kind === 'vehicle' ? id : vehicleId);
    });
  }

  function move(entry: Maintenance, status: 'In service' | 'Cancelled') {
    if (status === 'Cancelled' && !window.confirm('Cancel this maintenance or repair job?')) return;
    void run(async () => {
      await apiRequest(`${endpoint}/${vehicleId}/maintenance/${entry.id}`, { body: { status } });
      setNotice('Maintenance status updated.');
      await refresh(vehicleId);
    });
  }

  return (
    <div className="office-form">
      {error && <p className="staff-error" role="alert">{error}</p>}
      {notice && <p className="office-notice" role="status">{notice}</p>}
      {!vehicles && !error && <p role="status">Loading vehicles…</p>}
      {editor ? <FleetForm key={editor.id} kind={editor.kind} busy={busy} onSave={save} onClose={() => { setEditor(null); setError(''); }} /> :
        vehicle && history ? <>
          <section className="card office-section">
            <div className="section-heading">
              <h2>{vehicle.plate}</h2>
              <button type="button" className="dmt-secondary" disabled={busy} onClick={() => { setVehicleId(''); setNotice(''); setError(''); }}>All vehicles</button>
            </div>
            <p>{vehicle.make} {vehicle.model} · Class {vehicle.vehicleClass} · {vehicle.fuelType}</p>
            <div className="fleet-metrics">
              <div><small>Recorded odometer</small><strong>{Number(vehicle.currentOdometer).toLocaleString()} km</strong></div>
              <div><small>{vehicle.nextServiceOn && vehicle.nextServiceOn < dateToday() ? 'Service overdue' : 'Next service due'}</small><strong>{vehicle.nextServiceOn ?? 'None scheduled'}</strong></div>
              {vehicle.fuelType !== 'Electric' && <div><small>Total logged fuel</small><strong>{Number(history.totals.litres).toLocaleString()} L · {currency.format(Number(history.totals.fuelCost))}</strong></div>}
            </div>
          </section>
          <section className="card office-section">
            <div className="section-heading"><h2><Wrench size={19} /> Maintenance and repairs</h2>
              {canWrite && <button className="button-primary" disabled={busy} onClick={() => start('maintenance')}>Schedule work</button>}
            </div>
            {history.maintenance.length ? <ul className="staff-list fleet-history">
              {history.maintenance.map((entry) => <li key={entry.id}>
                <div className="section-heading"><strong>{entry.kind}</strong><span className="operations-status" data-tone={entry.status === 'Completed' ? 'success' : entry.status === 'In service' ? 'pending' : 'neutral'}>{entry.status}</span></div>
                <p>{entry.description}</p>
                <span>Due {entry.dueDate}{entry.completedOn && ` · Completed ${entry.completedOn}`}</span>
                {entry.odometer !== null && <span>Odometer {entry.odometer.toLocaleString()} km</span>}
                {entry.cost !== null && <span>{currency.format(Number(entry.cost))}</span>}
                {entry.receiptReference && <span>Receipt {entry.receiptReference}</span>}
                {canWrite && ['Scheduled', 'In service'].includes(entry.status) && <div className="fleet-actions">
                  {entry.status === 'Scheduled' && <button className="dmt-secondary" disabled={busy} onClick={() => move(entry, 'In service')}>Mark in service</button>}
                  <button className="dmt-secondary" disabled={busy} onClick={() => start('completion', entry.id)}>Complete</button>
                  <button className="dmt-secondary" disabled={busy} onClick={() => move(entry, 'Cancelled')}>Cancel job</button>
                </div>}
              </li>)}
            </ul> : <p>No maintenance or repair records.</p>}
          </section>
          {vehicle.fuelType !== 'Electric' && <section className="card office-section">
            <div className="section-heading"><h2><Fuel size={19} /> Fuel history</h2>
              {canWrite && <button className="button-primary" disabled={busy} onClick={() => start('fuel')}>Log fuel</button>}
            </div>
            {history.fuel.length ? <ul className="staff-list fleet-history">
              {history.fuel.map((entry) => <li key={entry.id}>
                <div className="section-heading"><strong>{Number(entry.litres).toLocaleString()} L · {currency.format(Number(entry.totalCost))}</strong><span>{entry.filledOn}</span></div>
                <span>Odometer {entry.odometer.toLocaleString()} km{entry.receiptReference && ` · Receipt ${entry.receiptReference}`}</span>
                {entry.notes && <p>{entry.notes}</p>}
              </li>)}
            </ul> : <p>No fuel records.</p>}
          </section>}
        </> : vehicles && (
          <section className="card office-section">
            <div className="section-heading"><h2>Branch vehicles</h2>
              {canWrite && <button className="button-primary" type="button" disabled={busy} onClick={() => start('vehicle')}>Register vehicle</button>}
            </div>
            {vehicles.length ? <ul className="staff-list fleet-history">
              {vehicles.map((item) => <li key={item.id}>
                <div className="section-heading"><strong>{item.plate} · {item.make} {item.model}</strong><button className="dmt-secondary" disabled={busy} onClick={() => open(item.id)}>View vehicle</button></div>
                <span>{item.fuelType} · {Number(item.currentOdometer).toLocaleString()} km{item.inService ? ' · In service' : ''}</span>
                {item.nextServiceOn && <span>{item.nextServiceOn < dateToday() ? 'Service overdue since' : 'Next service due'} {item.nextServiceOn}</span>}
              </li>)}
            </ul> : <p>No vehicles are registered in this branch.</p>}
          </section>
        )}
    </div>
  );
}
