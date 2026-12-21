'use client';

import { LocalText, useLocale } from '../localization/locale';

import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { lessonPlan, lkr, type Catalog, type HourlyRate, type TrainingPackage, type VehicleClass } from './catalog';

type Branch = { id:string; name:string };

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
  const [branch,setBranch] = useState('');
  const [branches,setBranches] = useState<Branch[]>([]);
  const [discountType,setDiscountType] = useState<'amount'|'percentage'>('amount');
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
      apiRequest<Catalog>(branch ? `/pricing?branch=${encodeURIComponent(branch)}` : '/pricing', undefined, controller.signal),
      apiRequest<Branch[]>('/staff/branches', undefined, controller.signal),
    ]).then(([account, catalog, branches]) => {
      if (controller.signal.aborted) return;
      setBranches(branches);
      setAccount(account);
      if (!branch && account.role !== 'owner' && branches.length === 1) {
        setBranch(branches[0].id);
        return;
      }
      setCatalog(catalog);
    }).catch((error: Error) => {
      if (controller.signal.aborted) return;
      setNeedsLogin(error instanceof ApiError && error.status === 401);
      setError(error.message);
    });
    return () => controller.abort();
  }, [branch]);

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
    const adjustment = {
      discount:discountType === 'amount' ? Number(str('discount')) : 0,
      discountPercent:discountType === 'percentage' ? Number(str('discount')) : null,
    };
    if (editor.type === 'classes') {
      id = editor.record?.code ?? str('key');
      body = base;
    } else if (editor.type === 'hourly') {
      id = editor.record?.id ?? str('key');
      const hourlyCharge = Number(str('hourlyCharge'));
      body = branch ? { hourlyCharge } : { ...base,hourlyCharge };
    } else {
      id = editor.record?.id ?? crypto.randomUUID();
      const price = { trainingCharge:Number(str('trainingCharge')),governmentCharge:Number(str('governmentCharge')),...adjustment };
      const revision = editor.record?.revision ?? 0;
      if (branch) body = { price,revision };
      else {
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
        body = { ...base,lessons,...price,revision };
      }
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await apiRequest<Catalog>(`/pricing${branch && editor.type !== 'classes' ? `/branches/${branch}` : ''}/${editor.type}/${encodeURIComponent(id)}`, { body });
      setCatalog(branch && editor.type === 'classes'
        ? await apiRequest<Catalog>(`/pricing?branch=${encodeURIComponent(branch)}`)
        : updated);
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
    setDiscountType(next.type === 'packages' && next.record?.discountPercent != null ? 'percentage' : 'amount');
    setEditor(next);
  }

  async function restoreDefault() {
    if (!branch || !editor?.record || editor.type==='classes' || busy) return;
    setBusy(true);setError('');setNotice('');
    try {
      const body = editor.type==='packages' ? { price:null,revision:editor.record.revision } : { hourlyCharge:null };
      setCatalog(await apiRequest<Catalog>(`/pricing/branches/${branch}/${editor.type}/${encodeURIComponent(editor.record.id)}`,{ body }));
      setEditor(null);
      setNotice('Branch now uses default pricing.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not restore default pricing.'); }
    finally { setBusy(false); }
  }

  const packages = catalog?.packages.filter((item) => `${item.label} ${lessonPlan(item)}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <OperationsShell account={account} loading={!account && !error} title={translateInterface("Pricing catalogue")} description="Training packages, vehicle classes and hourly driving practice."
      tools={!editor && branches.length > 0 && <Field label="Pricing branch"><select value={branch} disabled={busy} onChange={(event) => {
        setCatalog(undefined);setError('');setNotice('');setBranch(event.target.value);
      }}>
        {(canEdit || branches.length > 1) && <option value="">{translateInterface('Default pricing')}</option>}
        {branches.map(({id,name}) => <option key={id} value={id}>{name}</option>)}
      </select></Field>}>
      {error && <p className="staff-error" role="alert">{translateInterface(error)}{needsLogin && <> <Link href="/login" className="text-link"><LocalText text={"Sign in"} /></Link></>}</p>}
      {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
      {!catalog && !error && <p role="status"><LocalText text={"Loading pricing…"} /></p>}
      {catalog && (editor ? (
        <form className="card office-section office-form" method="post" onSubmit={(event) => void save(event)}>
          <h2>{translateInterface(editor.record ? 'Edit' : 'Add')} {itemLabels[editor.type]}</h2>
          <fieldset className="office-fields pricing-fields" disabled={busy}>
            {branch && editor.type!=='classes' ? <p className="office-wide"><strong>{editor.record?.label}</strong> · {branches.find(({id}) => id===branch)?.name}</p> :
              <Field label="Name"><input name="label" defaultValue={editor.record?.label} required maxLength={editor.type === 'packages' ? 140 : 100} /></Field>}
            {editor.type !== 'packages' && !editor.record && <Field label={editor.type === 'classes' ? 'Class code' : 'Rate code'}>
              <input name="key" maxLength={editor.type === 'classes' ? 16 : 24} pattern={editor.type === 'hourly' ? '[a-z0-9\\-]+' : undefined} required />
            </Field>}
            {editor.type === 'packages' && <>
              <Field label="Training charge (LKR)"><input name="trainingCharge" type="number" min={0} max={10000000} required defaultValue={editor.record?.trainingCharge} /></Field>
              <Field label="Government charges (LKR)"><input name="governmentCharge" type="number" min={0} max={10000000} required defaultValue={editor.record?.governmentCharge} /></Field>
              <Field label="Discount type"><select value={discountType} onChange={(event) => setDiscountType(event.target.value as 'amount'|'percentage')}>
                <option value="amount">{translateInterface('Fixed amount')}</option>
                <option value="percentage">{translateInterface('Percentage of training charge')}</option>
              </select></Field>
              <Field label={discountType==='percentage' ? 'Discount percentage' : 'Listed discount (LKR)'}>
                <input key={discountType} name="discount" type="number" min={0} max={discountType==='percentage' ? 100 : 10000000}
                  step={discountType==='percentage' ? '.01' : 1} required
                  defaultValue={discountType==='percentage' ? editor.record?.discountPercent ?? 0 : editor.record?.discountPercent == null ? editor.record?.discount ?? 0 : 0} />
              </Field>
              {!branch && <fieldset className="staff-branches office-wide">
                <legend><LocalText text={"Lessons by vehicle class"} /></legend>
                <div className="office-fields">
                  {catalog.vehicleClasses.map(({ code, label, active }) => (
                    <Field key={code} label={`${code} · ${label}${active ? '' : ' (inactive)'}`}>
                      <input name={`class:${code}`} type="number" min={1} max={200} placeholder={translateInterface("Leave blank to exclude")} defaultValue={editor.record?.lessons.find((item) => item.code === code)?.lessons} />
                    </Field>
                  ))}
                </div>
              </fieldset>}
            </>}
            {editor.type === 'hourly' && <Field label="Hourly charge (LKR)"><input name="hourlyCharge" type="number" min={1} max={10000000} required defaultValue={editor.record?.hourlyCharge} /></Field>}
            {(!branch || editor.type==='classes') && <label className="office-check office-wide"><input name="active" type="checkbox" defaultChecked={editor.record?.active ?? true} /> <LocalText text={"Active"} /></label>}
          </fieldset>
          <div className="office-actions">
            <button type="button" className="dmt-secondary" disabled={busy} onClick={() => { setEditor(null); setError(''); }}><LocalText text={"Back to catalogue"} /></button>
            {branch && editor.type !== 'classes' && editor.record?.branchOverride && <button type="button" className="dmt-secondary" disabled={busy}
              onClick={() => void restoreDefault()}><LocalText text="Use default pricing" /></button>}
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
            {canEdit && (!branch || tab==='classes') && <button type="button" className="button-primary" onClick={() => open({ type: tab })}><LocalText text={"Add"} /> {itemLabels[tab]}</button>}
          </div>
          {tab === 'packages' && <>
            <label className="office-field pricing-search"><span><LocalText text={"Find packages"} /></span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <ul className="staff-list pricing-list">
              {packages?.map((item) => <li key={item.id}>
                <div><strong><LocalText text={item.label} /></strong><span>{lessonPlan(item)}</span>{branch && <span><LocalText text={item.branchOverride ? "Branch price" : "Default price"} /></span>}{!item.available && <span><LocalText text={"Unavailable for registration"} /></span>}</div>
                <div><strong>{lkr(item.trainingCharge + item.governmentCharge)}</strong>
                  <span>{lkr(item.trainingCharge)} <LocalText text={"training ·"} /> {lkr(item.governmentCharge)} <LocalText text={"government"} /></span>
                  {item.discount > 0 && <span>{item.discountPercent != null && `${item.discountPercent}% · `}{lkr(item.trainingCharge + item.governmentCharge - item.discount)} <LocalText text={"with requested discount"} /></span>}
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
            {catalog.hourly.map((item) => <li key={item.id}><div><strong><LocalText text={item.label} /></strong><span>{lkr(item.hourlyCharge)} <LocalText text={"per hour"} />{!item.active && ' · Inactive'}</span>{branch && <span><LocalText text={item.branchOverride ? 'Branch price' : 'Default price'} /></span>}</div>
              {canEdit && <button type="button" className="dmt-secondary" onClick={() => open({ type: 'hourly', record: item })}><LocalText text={"Edit"} /></button>}</li>)}
          </ul>}
        </section>
      ))}
    </OperationsShell>
  );
}
