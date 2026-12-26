'use client';

import { LocalText, useLocale } from '../localization/locale';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ReceiptEvidence } from '../finance/receipt-evidence';
import { apiRequest } from '../../lib/api';
import type { Catalog, VehicleClass } from '../pricing/catalog';

export type FormKind = 'vehicle' | 'maintenance' | 'fuel' | 'completion';
const titles = { vehicle: 'Register vehicle', maintenance: 'Schedule maintenance or repair', fuel: 'Log fuel', completion: 'Complete maintenance' };
export const dateToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', dateStyle: 'short' }).format(new Date());

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="office-field"><span><LocalText text={label} /></span>{children}</label>;
}

export function FleetForm({ kind, busy, onSave, onClose, initialPlate, submitLabel, existing }: {
  kind: FormKind;
  initialPlate?: string;
  existing?: { plate: string; make: string | null; model: string | null; vehicleClass: string | null; fuelType: string | null; startingOdometer: number | null };
  submitLabel?: string;
  busy: boolean;
  onSave: (input: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const { t: translateInterface } = useLocale();
  const [receipt,setReceipt]=useState('');
  const [preparing,setPreparing]=useState(false);
  const [cost,setCost]=useState('');
  const evidenceRequired=kind==='fuel' || (kind==='completion' && Number(cost)>0);
  const [classes, setClasses] = useState<VehicleClass[]>([]);
  const [classError, setClassError] = useState('');
  useEffect(() => {
    if (kind !== 'vehicle') return;
    const controller = new AbortController();
    apiRequest<Catalog>('/pricing', undefined, controller.signal)
      .then(({ vehicleClasses }) => setClasses(vehicleClasses.filter(({ active }) => active)))
      .catch((error: Error) => { if (!controller.signal.aborted) setClassError(error.message); });
    return () => controller.abort();
  }, [kind]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget);
    const result: Record<string, unknown> = {};
    raw.forEach((value, field) => {
      if (typeof value !== 'string' || !value.trim()) return;
      result[field] = ['startingOdometer', 'odometer'].includes(field) ? Number(value) : value.trim();
    });
    if (preparing || (evidenceRequired && !receipt)) return;
    if (receipt) result.receipt=receipt;
    onSave(result);
  }

  return (
    <form className="card office-section office-form" method="post" onSubmit={submit}>
      <h2>{titles[kind]}</h2>
      <fieldset className="office-fields" disabled={busy}>
        {kind === 'vehicle' && <>
          <Field label="Registration plate"><input name="plate" defaultValue={existing?.plate ?? initialPlate} maxLength={24} required /></Field>
          <Field label="Vehicle class"><select name="vehicleClass" defaultValue={existing?.vehicleClass ?? ""} required>
            <option value=""><LocalText text={"Select a class"} /></option>
            {classes.map(({ code, label }) => <option key={code} value={code}>{code} · {label}</option>)}
          </select></Field>
          {classError && <p className="staff-error office-wide" role="alert">{classError}</p>}
          <Field label="Make"><input name="make" defaultValue={existing?.make ?? ""} maxLength={60} required /></Field>
          <Field label="Model"><input name="model" defaultValue={existing?.model ?? ""} maxLength={60} required /></Field>
          <Field label="Fuel type"><select name="fuelType" defaultValue={existing ? existing.fuelType ?? "" : "Petrol"} required>
            <option value=""><LocalText text="Select an option" /></option>
            {['Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other'].map((type) => <option key={type}>{type}</option>)}
          </select></Field>
          <Field label="Opening odometer (km)"><input type="number" name="startingOdometer" defaultValue={existing?.startingOdometer ?? undefined} min={0} max={9999999} required /></Field>
        </>}
        {kind === 'maintenance' && <>
          <Field label="Work type"><select name="kind"><option value={"Maintenance"}><LocalText text={"Maintenance"} /></option><option value={"Repair"}><LocalText text={"Repair"} /></option></select></Field>
          <Field label="Due date"><input type="date" name="dueDate" required /></Field>
          <Field label="Description"><textarea name="description" maxLength={500} rows={3} required /></Field>
        </>}
        {kind === 'fuel' && <>
          <Field label="Fuel date"><input type="date" name="filledOn" defaultValue={dateToday()} required /></Field>
          <Field label="Odometer (km)"><input type="number" name="odometer" min={0} max={9999999} required /></Field>
          <Field label="Litres"><input type="number" name="litres" step={0.001} min={0.001} max={99999.999} required /></Field>
          <Field label="Total cost (LKR)"><input type="number" name="totalCost" step={0.01} min={0.01} max={9999999999.99} required /></Field>
          <Field label="Notes"><textarea name="notes" maxLength={500} rows={2} /></Field>
        </>}
        {kind === 'completion' && <>
          <Field label="Completion date"><input type="date" name="completedOn" defaultValue={dateToday()} required /></Field>
          <Field label="Odometer (km)"><input type="number" name="odometer" min={0} max={9999999} /></Field>
          <Field label="Total cost (LKR)"><input type="number" name="cost" value={cost} onChange={event=>setCost(event.target.value)} min={0} step={0.01} max={9999999999.99} /></Field>
        </>}
        {(kind === 'completion' || kind === 'fuel') && <Field label="Receipt reference"><input name="receiptReference" maxLength={100} /></Field>}
      </fieldset>
      {(kind==='fuel' || kind==='completion') && <ReceiptEvidence jpeg={receipt} onChange={setReceipt}
        onPreparing={setPreparing} disabled={busy || preparing} />}
      <div className="office-actions">
        <button type="button" className="dmt-secondary" disabled={busy} onClick={onClose}><LocalText text={"Back"} /></button>
        <button className="button-primary" type="submit" disabled={busy || preparing || (evidenceRequired && !receipt)}>{translateInterface(busy ? 'Saving…' : submitLabel ?? titles[kind])}</button>
      </div>
    </form>
  );
}
