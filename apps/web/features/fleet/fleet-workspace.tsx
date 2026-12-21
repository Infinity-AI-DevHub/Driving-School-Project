'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Fuel, Plus, Trash2, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { dateToday, FleetForm, type FormKind } from './fleet-forms';
import { VehicleBranchSelection } from './vehicle-branch-selection';

type Branch = { id: string; name: string };
type Vehicle = { id: string; branchIds:string[]; plate: string; make: string; model: string; vehicleClass: string; fuelType: string; startingOdometer: number; currentOdometer: number; odometerSource?: string; inService: 0 | 1; nextServiceOn: string | null };
type PendingVehicle = { id:string; branchIds:string[]; plate:string; make:string|null; model:string|null; vehicleClass:string|null; fuelType:string|null; startingOdometer:number|null };
type Maintenance = { id: string; kind: string; description: string; dueDate: string; status: string; completedOn: string | null; odometer: number | null; cost: string | null; receiptReference: string | null };
type FuelEntry = { id: string; filledOn: string; odometer: number; litres: string; totalCost: string; notes: string | null; receiptReference: string | null };
type History = { maintenance: Maintenance[]; fuel: FuelEntry[]; totals: { litres: string; fuelCost: string } };
type Editor = { kind: FormKind; id: string; editing?: boolean };

const currency = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' });

function DeleteVehicleButton({ plate, busy, onDelete }: { plate: string; busy: boolean; onDelete: () => void }) {
  const { t } = useLocale();
  return <button type="button" className="dmt-secondary fleet-delete" disabled={busy} onClick={() => {
    if (window.confirm(`${t('Delete this vehicle from the active fleet?')} ${plate}\n\n${t('Historical lesson and expense records will be retained.')}`)) onDelete();
  }}><Trash2 size={16} aria-hidden="true" /><LocalText text="Delete vehicle" /></button>;
}

export function FleetWorkspace() {
  const { t: translateInterface } = useLocale();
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
        if (account.role === 'owner') {
          const pending = await apiRequest<PendingVehicle[]>('/branches/unassigned/fleet', undefined, controller.signal);
          setBranch(pending.length ? 'unassigned' : branches[0]?.id ?? 'unassigned');
        } else setBranch(branches[0]?.id ?? '');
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
    <OperationsShell account={access ?? undefined} loading={!access && !error} title={translateInterface("Fleet")}
      description="Manage vehicles, maintenance, repairs and fuel records."
      tools={access?.branches.length ? <BranchPicker fixed={access.role === 'front_desk'} branches={access.role === 'owner' ? [{ id:'unassigned',name:translateInterface('Shared and unassigned vehicles') },...access.branches] : access.branches} value={branch} onChange={setBranch} /> : undefined}>
      {access && access.role !== 'instructor' && <p><Link href="/staff/tracking" className="dmt-secondary"><LocalText text={"Open GPS tracking"} /></Link></p>}
      {error && <p role="alert" className="staff-error">{translateInterface(error)}{needsLogin && <> <Link className="text-link" href="/login"><LocalText text={"Sign in"} /></Link></>}</p>}
      {!access && !error && <p role="status"><LocalText text={"Checking staff access…"} /></p>}
      {access && access.role !== 'instructor' && (branch ?
        branch === 'unassigned' && access.role === 'owner' ? <PendingFleet branches={access.branches} onSaved={setBranch} /> :
        <BranchFleet key={branch} branch={branch} branches={access.branches} onBranchChange={setBranch} canWrite={access.role !== 'main_office'} canRegister={access.role === 'owner'} />
      : <p><LocalText text={"No branches are available to this account."} /></p>)}
    </OperationsShell>
  );
}

function PendingFleet({ branches, onSaved }: { branches:Branch[]; onSaved: (branch: string) => void }) {
  const { t } = useLocale();
  const [vehicles,setVehicles] = useState<PendingVehicle[]>();
  const [editor,setEditor] = useState<{ id:string; vehicle?:PendingVehicle }>();
  const [branchIds,setBranchIds] = useState<string[]>([]);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<PendingVehicle[]>('/branches/unassigned/fleet',undefined,controller.signal).then(setVehicles)
      .catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[]);
  return <section className="card office-section office-form">
    <div className="section-heading"><h2><LocalText text="Shared and unassigned vehicles" /></h2>
      {!editor && <button className="button-primary" type="button" onClick={() => { setEditor({id:crypto.randomUUID()}); setBranchIds([]); setError(''); setNotice(''); }}><Plus size={18}/><LocalText text="Register vehicle" /></button>}
    </div>
    <p><LocalText text="Shared vehicles can be assigned to all branches or only selected branches." /></p>
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
    {notice && <p role="status" className="office-notice">{t(notice)}</p>}
    {!vehicles && !error && <p role="status"><LocalText text="Loading vehicles…" /></p>}
    {editor ? <>
      <VehicleBranchSelection branches={branches} value={branchIds} onChange={setBranchIds} disabled={busy} />
      <FleetForm key={editor.id} kind="vehicle" existing={editor.vehicle} busy={busy} submitLabel={editor.vehicle ? 'Save vehicle details' : 'Register vehicle'}
        onClose={() => { setEditor(undefined); setError(''); }}
        onSave={(input) => {
          setBusy(true); setError('');
          const vehicle = { ...input,id:editor.id,branchIds };
          const branch = branchIds.length===1 ? branchIds[0] : null;
          const path = editor.vehicle ? `/branches/unassigned/fleet/${editor.id}/details` : `/branches/${branch ?? 'unassigned'}/fleet`;
          const body = editor.vehicle ? {branch,vehicle} : vehicle;
          void apiRequest(path,{body}).then(async () => {
            if (branch) { onSaved(branch); return; }
            setVehicles(await apiRequest<PendingVehicle[]>('/branches/unassigned/fleet'));
            setEditor(undefined); setNotice('Saved.');
          }).catch((failure:Error) => setError(failure.message)).finally(() => setBusy(false));
        }} />
    </> : <>
      {vehicles?.length === 0 && <p><LocalText text="No shared or unassigned vehicles." /></p>}
      <ul className="staff-list fleet-pending-list">{vehicles?.map((item) => <li key={item.id}>
        <div><strong>{item.plate}</strong><span>{item.make && item.model && item.vehicleClass && item.fuelType && item.startingOdometer !== null ? (item.branchIds?.length ? branches.filter(branch=>item.branchIds.includes(branch.id)).map(branch=>branch.name).join(', ') : t('Available to all branches')) : t('Vehicle details pending')}</span></div>
        <div className="fleet-actions">
          <button className="dmt-secondary" type="button" disabled={busy} onClick={() => { setEditor({id:item.id,vehicle:item}); setBranchIds(item.branchIds ?? []); setNotice(''); }}><LocalText text="Edit vehicle details" /></button>
          <DeleteVehicleButton plate={item.plate} busy={busy} onDelete={() => {
            setBusy(true); setError(''); setNotice('');
            void apiRequest(`/branches/unassigned/fleet/${item.id}/delete`,{method:'POST'}).then(() => {
              setVehicles(current => current?.filter(({id}) => id !== item.id)); setNotice('Vehicle deleted.');
            }).catch((failure:Error) => setError(failure.message)).finally(() => setBusy(false));
          }} />
        </div>
      </li>)}</ul>
    </>}
  </section>;
}

function BranchFleet({ branch, branches, onBranchChange, canWrite, canRegister }: { branch: string; branches:Branch[]; onBranchChange:(branch:string)=>void; canWrite: boolean; canRegister: boolean }) {
  const { t: translateInterface } = useLocale();
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [history, setHistory] = useState<History | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [targetBranches,setTargetBranches] = useState<string[]>([branch]);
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
    if (kind==='vehicle') setTargetBranches([branch]);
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
      const { kind, id, editing } = editor;
      const base = `${endpoint}/${vehicleId}`;
      if (editing) {
        await apiRequest(`${base}/details`, { body: { branch:targetBranches.length===1 ? targetBranches[0] : null, vehicle: { ...input,id:vehicleId,branchIds:targetBranches } } });
        if (targetBranches.length && !targetBranches.includes(branch)) { onBranchChange(targetBranches[0]); return; }
        setEditor(null); setNotice('Saved.'); await refresh(vehicleId);
        return;
      }
      const path = kind === 'vehicle' ? endpoint : kind === 'completion' ? `${base}/maintenance/${id}` : `${base}/${kind}`;
      await apiRequest(path, { body: kind === 'completion' ? { ...input, status: 'Completed' } : kind === 'vehicle' ? { ...input,id,branchIds:targetBranches } : { ...input, id } });
      if (kind==='vehicle' && targetBranches.length && !targetBranches.includes(branch)) { onBranchChange(targetBranches[0]); return; }
      setEditor(null);
      setNotice('Saved.');
      await refresh(kind === 'vehicle' ? id : vehicleId);
    });
  }

  function remove(id: string) {
    void run(async () => {
      await apiRequest(`${endpoint}/${id}/delete`, {method:'POST'});
      setVehicles(current => current?.filter(item => item.id !== id) ?? []);
      setVehicleId('');
      setHistory(null);
      setNotice('Vehicle deleted.');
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
      {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
      {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
      {!vehicles && !error && <p role="status"><LocalText text={"Loading vehicles…"} /></p>}
      {editor ? <>{editor.kind==='vehicle' && <VehicleBranchSelection branches={branches} value={targetBranches} onChange={setTargetBranches} disabled={busy} />}<FleetForm key={editor.id} kind={editor.kind} existing={editor.editing ? vehicle : undefined} submitLabel={editor.editing ? "Save vehicle details" : undefined} busy={busy} onSave={save} onClose={() => { setEditor(null); setError(''); }} /></> :
        vehicle && history ? <>
          <section className="card office-section">
            <div className="section-heading">
              <h2>{vehicle.plate}</h2>
              {canRegister && <div className="fleet-actions">
                <button className="dmt-secondary" type="button" disabled={busy} onClick={() => { setTargetBranches(vehicle.branchIds ?? [branch]); setEditor({ kind:"vehicle",id:vehicle.id,editing:true }); }}><LocalText text="Edit vehicle details" /></button>
                <DeleteVehicleButton plate={vehicle.plate} busy={busy} onDelete={() => remove(vehicle.id)} />
              </div>}
              <button type="button" className="dmt-secondary" disabled={busy} onClick={() => { setVehicleId(''); setNotice(''); setError(''); }}><LocalText text={"All vehicles"} /></button>
            </div>
            <p>{vehicle.make} {vehicle.model} <LocalText text={"· Class"} /> {vehicle.vehicleClass} · {vehicle.fuelType}</p>
            <div className="fleet-metrics">
              <div><small>{vehicle.odometerSource === 'WegaGPS' ? 'WegaGPS odometer' : 'Recorded odometer'}</small><strong>{Number(vehicle.currentOdometer).toLocaleString()} km</strong></div>
              <div><small>{vehicle.nextServiceOn && vehicle.nextServiceOn < dateToday() ? 'Service overdue' : 'Next service due'}</small><strong>{vehicle.nextServiceOn ?? 'None scheduled'}</strong></div>
              {vehicle.fuelType !== 'Electric' && <div><small><LocalText text={"Total logged fuel"} /></small><strong>{Number(history.totals.litres).toLocaleString()} L · {currency.format(Number(history.totals.fuelCost))}</strong></div>}
            </div>
          </section>
          <section className="card office-section">
            <div className="section-heading"><h2><Wrench size={19} /> <LocalText text={"Maintenance and repairs"} /></h2>
              {canWrite && <button className="button-primary" disabled={busy} onClick={() => start('maintenance')}><LocalText text={"Schedule work"} /></button>}
            </div>
            {history.maintenance.length ? <ul className="staff-list fleet-history">
              {history.maintenance.map((entry) => <li key={entry.id}>
                <div className="section-heading"><strong><LocalText text={entry.kind} /></strong><span className="operations-status" data-tone={entry.status === 'Completed' ? 'success' : entry.status === 'In service' ? 'pending' : 'neutral'}><LocalText text={entry.status} /></span></div>
                <p>{entry.description}</p>
                <span><LocalText text={"Due"} /> {entry.dueDate}{entry.completedOn && ` · Completed ${entry.completedOn}`}</span>
                {entry.odometer !== null && <span><LocalText text={"Odometer"} /> {entry.odometer.toLocaleString()} km</span>}
                {entry.cost !== null && <span>{currency.format(Number(entry.cost))}</span>}
                {entry.receiptReference && <span><LocalText text={"Receipt"} /> {entry.receiptReference}</span>}
                {canWrite && ['Scheduled', 'In service'].includes(entry.status) && <div className="fleet-actions">
                  {entry.status === 'Scheduled' && <button className="dmt-secondary" disabled={busy} onClick={() => move(entry, 'In service')}><LocalText text={"Mark in service"} /></button>}
                  <button className="dmt-secondary" disabled={busy} onClick={() => start('completion', entry.id)}><LocalText text={"Complete"} /></button>
                  <button className="dmt-secondary" disabled={busy} onClick={() => move(entry, 'Cancelled')}><LocalText text={"Cancel job"} /></button>
                </div>}
              </li>)}
            </ul> : <p><LocalText text={"No maintenance or repair records."} /></p>}
          </section>
          {vehicle.fuelType !== 'Electric' && <section className="card office-section">
            <div className="section-heading"><h2><Fuel size={19} /> <LocalText text={"Fuel history"} /></h2>
              {canWrite && <button className="button-primary" disabled={busy} onClick={() => start('fuel')}><LocalText text={"Log fuel"} /></button>}
            </div>
            {history.fuel.length ? <ul className="staff-list fleet-history">
              {history.fuel.map((entry) => <li key={entry.id}>
                <div className="section-heading"><strong>{Number(entry.litres).toLocaleString()} L · {currency.format(Number(entry.totalCost))}</strong><span>{entry.filledOn}</span></div>
                <span><LocalText text={"Odometer"} /> {entry.odometer.toLocaleString()} km{entry.receiptReference && ` · Receipt ${entry.receiptReference}`}</span>
                {entry.notes && <p>{entry.notes}</p>}
              </li>)}
            </ul> : <p><LocalText text={"No fuel records."} /></p>}
          </section>}
        </> : vehicles && (
          <section className="card office-section">
            <div className="section-heading"><h2><LocalText text={"Branch vehicles"} /></h2>
              {canRegister && <button className="button-primary" type="button" disabled={busy} onClick={() => start('vehicle')}><LocalText text={"Register vehicle"} /></button>}
            </div>
            {vehicles.length ? <ul className="staff-list fleet-history">
              {vehicles.map((item) => <li key={item.id}>
                <div className="section-heading"><strong>{item.plate} · {item.make} {item.model}</strong><div className="fleet-actions">
                  <button className="dmt-secondary" disabled={busy} onClick={() => open(item.id)}><LocalText text={"View vehicle"} /></button>
                  {canRegister && <DeleteVehicleButton plate={item.plate} busy={busy} onDelete={() => remove(item.id)} />}
                </div></div>
                <span>{item.branchIds?.length ? branches.filter(branch=>item.branchIds.includes(branch.id)).map(branch=>branch.name).join(', ') : translateInterface('Available to all branches')}</span>
                <span>{item.fuelType} · {Number(item.currentOdometer).toLocaleString()} km{item.inService ? ' · In service' : ''}</span>
                {item.nextServiceOn && <span>{item.nextServiceOn < dateToday() ? 'Service overdue since' : 'Next service due'} {item.nextServiceOn}</span>}
              </li>)}
            </ul> : <p><LocalText text={"No vehicles are registered in this branch."} /></p>}
          </section>
        )}
    </div>
  );
}
