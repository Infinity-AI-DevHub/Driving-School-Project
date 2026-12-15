'use client';

import { useEffect, useState } from 'react';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { LocalText, useLocale } from '../localization/locale';
import { apiRequest } from '../../lib/api';

type Shift = { id:string; name:string; branchName:string; checkedIn:string; checkedOut:string | null };
type Kiosk = { id:string; username:string; branchName:string };
const format = new Intl.DateTimeFormat('en-LK',{ dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Colombo' });
const time = (value:string) => format.format(new Date(value));

export function AttendanceHistory() {
  const { t } = useLocale();
  const [account,setAccount] = useState<WorkspaceAccount>();
  const [rows,setRows] = useState<Shift[]>();
  const [devices,setDevices] = useState<Kiosk[]>([]);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const [identity,shifts] = await Promise.all([
        apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal),
        apiRequest<Shift[]>('/attendance/history',undefined,controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setAccount(identity);
      setRows(shifts);
      if (identity.role === 'owner') setDevices(await apiRequest<Kiosk[]>('/attendance/devices',undefined,controller.signal));
    })().catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  async function revoke(id:string) {
    setError(''); setNotice(''); setBusy(true);
    try {
      await apiRequest(`/attendance/devices/${id}/revoke`,{ method:'POST' });
      setNotice('Attendance phone signed out.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The request could not be completed.');
    } finally { setBusy(false); }
  }
  return <OperationsShell title="Staff attendance" description="View staff check-ins and check-outs." account={account}>
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
    {notice && <p role="status" className="office-notice">{t(notice)}</p>}
    <section className="card office-section">
      <h2><LocalText text="Recent shifts" /></h2>
      {!rows ? <p role="status"><LocalText text="Checking attendance…" /></p> : !rows.length ?
        <p><LocalText text="No shifts recorded." /></p> : <ul className="staff-list">
        {rows.map((row) => <li key={row.id}><div><strong>{row.name}</strong><span>{row.branchName}</span>
          <span>{t('Checked in')} · {time(row.checkedIn)}</span>
          <span>{row.checkedOut ? `${t('Checked out')} · ${time(row.checkedOut)}` : t('Shift open')}</span></div></li>)}
      </ul>}
    </section>
    {account?.role === 'owner' && <section className="card office-section">
      <h2><LocalText text="Attendance phones" /></h2>
      {!devices.length && <p><LocalText text="No attendance phones configured." /></p>}
      <ul className="staff-list">{devices.map((device) => <li key={device.id}>
        <div><strong>{device.username}</strong><span>{device.branchName}</span></div>
        <button className="dmt-secondary" type="button" disabled={busy} onClick={() => void revoke(device.id)}><LocalText text="Sign out phone" /></button>
      </li>)}</ul>
    </section>}
  </OperationsShell>;
}
