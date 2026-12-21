'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { LearnerLocationMap, type Pin } from './map';

type Row = Pin & { branch:string; month:string };
type Branch = { id:string; name:string };
function exportLocations(rows: Row[]) {
  const safeText = (text:string) => '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" : '') + text.replaceAll('"','""') + '"';
  const csv = ['Branch,Registration month,Latitude,Longitude', ...rows.map((row) =>
    [safeText(row.branch),safeText(row.month),row.lat,row.lng].join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF',csv], { type:'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'confirmed-learner-locations.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url),1000);
}

export function LearnerLocations() {
  const { t } = useLocale();
  const [account,setAccount] = useState<WorkspaceAccount>();
  const [branches,setBranches] = useState<Branch[]>([]);
  const [query,setQuery] = useState('');
  const [rows,setRows] = useState<Row[]>();
  const [error,setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal).then(setAccount)
      .catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (account?.role !== 'owner') return;
    const controller = new AbortController();
    void apiRequest<Branch[]>('/staff/branches',undefined,controller.signal).then(setBranches)
      .catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [account]);
  useEffect(() => {
    if (account?.role !== 'owner') return;
    const controller = new AbortController();
    void apiRequest<Row[]>('/staff/learner-locations'+(query ? '?'+query : ''),undefined,controller.signal)
      .then((items) => { if (!controller.signal.aborted) setRows(items); })
      .catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [account,query]);

  function apply(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value,key) => { if (value) params.set(key,String(value)); });
    const next = params.toString();
    if (next !== query) { setRows(undefined); setError(''); setQuery(next); }
  }

  return <OperationsShell account={account} loading={!account && !error} title="Learner locations" description="See confirmed approximate locations by branch and registration date.">
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
    {account && account.role !== 'owner' && <p role="alert"><LocalText text="Owner access is required." /></p>}
    {account?.role === 'owner' && <section className="card office-section">
      <form className="office-fields" onSubmit={apply}>
        <label className="office-field"><span><LocalText text="Branch" /></span><select name="branch">
          <option value="">{t('All branches')}</option>{branches.map(({id,name}) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="office-field"><span><LocalText text="From" /></span><input type="date" name="from" /></label>
        <label className="office-field"><span><LocalText text="To" /></span><input type="date" name="to" /></label>
        <div className="office-actions">
          <button className="button-primary"><LocalText text="Apply filters" /></button>
          <button type="button" className="dmt-secondary" disabled={!rows?.length} onClick={() => { if (rows) exportLocations(rows); }}>
            <LocalText text="Download CSV" /></button>
        </div>
      </form>
      {rows ? <><p role="status">{rows.length} <LocalText text="confirmed learner pins" /></p><LearnerLocationMap points={rows} /></>
        : !error && <p role="status"><LocalText text="Loading learner locations…" /></p>}
    </section>}
  </OperationsShell>;
}
