'use client';

import { LocalText, useLocale } from '../localization/locale';

import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { lessonPlan, lkr, type Catalog, type HourlyRate, type TrainingPackage, type VehicleClass } from './catalog';

type Editor =
  | { type: 'packages'; record?: TrainingPackage }
  | { type: 'classes'; record?: VehicleClass }
  | { type: 'hourly'; record?: HourlyRate };

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="office-field"><span><LocalText text={label} /></span>{children}</label>;
}

export function PricingWorkspace() {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<WorkspaceAccount>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [tab, setTab] = useState<Editor['type']>('packages');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal),
      apiRequest<Catalog>('/pricing', undefined, controller.signal),
    ]).then(([account, catalog]) => {
      setAccount(account);
      setCatalog(catalog);
    }).catch((error: Error) => {
      if (controller.signal.aborted) return;
      setNeedsLogin(error instanceof ApiError && error.status === 401);
      setError(error.message);
    });
    return () => controller.abort();
  }, []);

  const canEdit = account?.role === 'owner';
  const tabLabels = { packages: 'Training packages', classes: 'Vehicle classes', hourly: 'Hourly practice' };
  const itemLabels = { packages: 'package', classes: 'class', hourly: 'hourly rate' };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !catalog) return;
    const data = new FormData(event.currentTarget);
    const str = (name: string) => String(data.get(name) ?? '').trim();
    const base = { label: str('label'), active: data.has('active') };
    let id: string;
    let body;
    if (editor.type === 'classes') {
      id = editor.record?.code ?? str('key');
      body = base;
    } else if (editor.type === 'hourly') {
      id = editor.record?.id ?? str('key');
      body = { ...base, hourlyCharge: Number(str('hourlyCharge')) };
    } else {
      id = editor.record?.id ?? crypto.randomUUID();
      const classOrder = new Set([
        ...(editor.record?.lessons.map(({ code }) => code) ?? []),
        ...catalog.vehicleClasses.map(({ code }) => code),
      ]);
      const lessons = Array.from(classOrder).flatMap((code) => {
        const count = str(`class:${code}`);
        return count ? [{ code, lessons: Number(count) }] : [];
      });
      if (!lessons.length) {
        setError('Enter a lesson count for at least one vehicle class.');
        return;
      }
      body = { ...base, lessons, trainingCharge: Number(str('trainingCharge')), governmentCharge: Number(str('governmentCharge')),
        discount: Number(str('discount')), revision: editor.record?.revision ?? 0 };
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setCatalog(await apiRequest<Catalog>(`/pricing/${editor.type}/${encodeURIComponent(id)}`, { body }));
      setEditor(null);
      setNotice('Pricing catalogue updated.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update pricing.');
    } finally {
      setBusy(false);
    }
  }

  function open(next: Editor) {
    setError('');
    setNotice('');
    setEditor(next);
  }

  const packages = catalog?.packages.filter((item) => `${item.label} ${lessonPlan(item)}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <OperationsShell account={account} title={translateInterface("Pricing catalogue")} description="Training packages, vehicle classes and hourly driving practice.">
      {error && <p className="staff-error" role="alert">{translateInterface(error)}{needsLogin && <> <Link href="/login" className="text-link"><LocalText text={"Sign in"} /></Link></>}</p>}
      {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
      {!catalog && !error && <p role="status"><LocalText text={"Loading pricing…"} /></p>}
      {catalog && (editor ? (
        <form className="card office-section office-form" method="post" onSubmit={(event) => void save(event)}>
          <h2>{translateInterface(editor.record ? 'Edit' : 'Add')} {itemLabels[editor.type]}</h2>
          <fieldset className="office-fields pricing-fields" disabled={busy}>
            <Field label="Name"><input name="label" defaultValue={editor.record?.label} required maxLength={editor.type === 'packages' ? 140 : 100} /></Field>
            {editor.type !== 'packages' && !editor.record && <Field label={editor.type === 'classes' ? 'Class code' : 'Rate code'}>
              <input name="key" maxLength={editor.type === 'classes' ? 16 : 24} pattern={editor.type === 'hourly' ? '[a-z0-9\\-]+' : undefined} required />
            </Field>}
            {editor.type === 'packages' && <>
              <Field label="Training charge (LKR)"><input name="trainingCharge" type="number" min={0} max={10000000} required defaultValue={editor.record?.trainingCharge} /></Field>
              <Field label="Government charges (LKR)"><input name="governmentCharge" type="number" min={0} max={10000000} required defaultValue={editor.record?.governmentCharge} /></Field>
              <Field label="Listed discount (LKR)"><input name="discount" type="number" min={0} max={10000000} required defaultValue={editor.record?.discount ?? 0} /></Field>
              <fieldset className="staff-branches office-wide">
                <legend><LocalText text={"Lessons by vehicle class"} /></legend>
                <div className="office-fields">
                  {catalog.vehicleClasses.map(({ code, label, active }) => (
                    <Field key={code} label={`${code} · ${label}${active ? '' : ' (inactive)'}`}>
                      <input name={`class:${code}`} type="number" min={1} max={200} placeholder={translateInterface("Leave blank to exclude")} defaultValue={editor.record?.lessons.find((item) => item.code === code)?.lessons} />
                    </Field>
                  ))}
                </div>
              </fieldset>
            </>}
            {editor.type === 'hourly' && <Field label="Hourly charge (LKR)"><input name="hourlyCharge" type="number" min={1} max={10000000} required defaultValue={editor.record?.hourlyCharge} /></Field>}
            <label className="office-check office-wide"><input name="active" type="checkbox" defaultChecked={editor.record?.active ?? true} /> <LocalText text={"Active"} /></label>
          </fieldset>
          <div className="office-actions">
            <button type="button" className="dmt-secondary" disabled={busy} onClick={() => { setEditor(null); setError(''); }}><LocalText text={"Back to catalogue"} /></button>
            <button type="submit" className="button-primary" disabled={busy}>{translateInterface(busy ? 'Saving…' : 'Save changes')}</button>
          </div>
        </form>
      ) : (
        <section className="card office-section">
          <div className="section-heading pricing-controls">
            <div className="segment-control" aria-label={translateInterface("Catalogue section")}>
              {Object.entries(tabLabels).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setTab(key as Editor['type']); setNotice(''); }}>{translateInterface(label)}</button>
              ))}
            </div>
            {canEdit && <button type="button" className="button-primary" onClick={() => open({ type: tab })}><LocalText text={"Add"} /> {itemLabels[tab]}</button>}
          </div>
          {tab === 'packages' && <>
            <label className="office-field pricing-search"><span><LocalText text={"Find packages"} /></span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <ul className="staff-list pricing-list">
              {packages?.map((item) => <li key={item.id}>
                <div><strong><LocalText text={item.label} /></strong><span>{lessonPlan(item)}</span>{!item.available && <span><LocalText text={"Unavailable for registration"} /></span>}</div>
                <div><strong>{lkr(item.trainingCharge + item.governmentCharge)}</strong>
                  <span>{lkr(item.trainingCharge)} <LocalText text={"training ·"} /> {lkr(item.governmentCharge)} <LocalText text={"government"} /></span>
                  {item.discount > 0 && <span>{lkr(item.trainingCharge + item.governmentCharge - item.discount)} <LocalText text={"with requested discount"} /></span>}
                </div>
                {canEdit && <button type="button" className="dmt-secondary" onClick={() => open({ type: 'packages', record: item })}><LocalText text={"Edit"} /></button>}
              </li>)}
            </ul>
            {!packages?.length && <p><LocalText text={"No packages match your search."} /></p>}
          </>}
          {tab === 'classes' && <ul className="staff-list pricing-list pricing-short-list">
            {catalog.vehicleClasses.map((item) => <li key={item.code}><div><strong>{item.code} · <LocalText text={item.label} /></strong>{!item.active && <span><LocalText text={"Inactive"} /></span>}</div>
              {canEdit && <button type="button" className="dmt-secondary" onClick={() => open({ type: 'classes', record: item })}><LocalText text={"Edit"} /></button>}</li>)}
          </ul>}
          {tab === 'hourly' && <ul className="staff-list pricing-list pricing-short-list">
            {catalog.hourly.map((item) => <li key={item.id}><div><strong><LocalText text={item.label} /></strong><span>{lkr(item.hourlyCharge)} <LocalText text={"per hour"} />{!item.active && ' · Inactive'}</span></div>
              {canEdit && <button type="button" className="dmt-secondary" onClick={() => open({ type: 'hourly', record: item })}><LocalText text={"Edit"} /></button>}</li>)}
          </ul>}
        </section>
      ))}
    </OperationsShell>
  );
}
