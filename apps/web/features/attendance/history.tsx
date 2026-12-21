'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { LocalText, useLocale } from '../localization/locale';
import { apiRequest } from '../../lib/api';

type Shift = { id:string; name:string; branchName:string; checkedIn:string; checkedOut:string | null };
type Branch = { id:string; name:string };
type Kiosk = { id:string; username:string; branchName:string };
const format = new Intl.DateTimeFormat('en-LK',{ dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Colombo' });
const time = (value:string) => format.format(new Date(value));

export function AttendanceHistory() {
  const { t } = useLocale();
  const [account,setAccount] = useState<WorkspaceAccount>();
  const [rows,setRows] = useState<Shift[]>();
  const [devices,setDevices] = useState<Kiosk[]>([]);
  const [branches,setBranches] = useState<Branch[]>([]);
  const [creating,setCreating] = useState(false);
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
      if (identity.role === 'owner') {
        const [phones,offices] = await Promise.all([apiRequest<Kiosk[]>('/attendance/devices',undefined,controller.signal),apiRequest<Branch[]>('/staff/branches',undefined,controller.signal)]);
        if (!controller.signal.aborted) { setDevices(phones);setBranches(offices); }
      }
    })().catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  async function createDevice(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (String(values.get('password'))!==String(values.get('confirmPassword'))) { setError('Passwords do not match.');return; }
    setError('');setNotice('');setBusy(true);
    try {
      const created = await apiRequest<Kiosk>('/attendance/devices',{body:{username:String(values.get('username')),branchId:String(values.get('branchId')),password:String(values.get('password'))}});
      setDevices(items => [...items,created]);setCreating(false);setNotice('Attendance account created. Sign in on the branch phone using its username and password.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  }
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
      <div className="section-heading"><h2><LocalText text="Attendance phones" /></h2>
        <button className="button-primary" type="button" disabled={busy || !branches.length} onClick={() => setCreating(!creating)}><LocalText text={creating ? 'Cancel' : 'Create attendance account'} /></button>
      </div>
      {creating && <form className="office-form" onSubmit={event => void createDevice(event)}>
        <div className="office-fields">
          <label className="office-field"><span><LocalText text="Branch" /></span><select name="branchId" required disabled={busy} defaultValue="">
            <option value="">{t('Select branch')}</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select></label>
          <label className="office-field"><span><LocalText text="Username" /></span><input name="username" required maxLength={64} defaultValue="attendance" autoComplete="off" disabled={busy}/>
            <small><LocalText text="Use attendance or attendance-branchname." /></small></label>
          <label className="office-field"><span><LocalText text="Password (6–128 characters)" /></span><input name="password" type="password" autoComplete="new-password" required minLength={6} maxLength={128} disabled={busy} /></label>
          <label className="office-field"><span><LocalText text="Confirm password" /></span><input name="confirmPassword" type="password" autoComplete="new-password" required minLength={6} maxLength={128} disabled={busy} /></label>
        </div>
        <button type="submit" className="button-primary" disabled={busy}><LocalText text={busy?'Saving…':'Create attendance account'} /></button>
      </form>}
      {!branches.length && <p><LocalText text="Create a branch before creating an attendance account." /></p>}
      {!devices.length && <p><LocalText text="No attendance phones configured." /></p>}
      <ul className="staff-list">{devices.map((device) => <li key={device.id}>
        <div><strong>{device.username}</strong><span>{device.branchName}</span></div>
        <button className="dmt-secondary" type="button" disabled={busy} onClick={() => void revoke(device.id)}><LocalText text="Sign out phone" /></button>
      </li>)}</ul>
    </section>}
  </OperationsShell>;
}
