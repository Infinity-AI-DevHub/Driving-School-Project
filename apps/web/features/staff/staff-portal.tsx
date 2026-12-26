'use client';

import { InstructorClasses, type InstructorVehicleClass } from './instructor-classes';

import { LocalText, useLocale } from '../localization/locale';

import { ArrowUpRight, CalendarDays, CarFront, ClipboardList, KeyRound, ReceiptText, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { ApiError, apiRequest } from '../../lib/api';
import { useEffect, useState, type FormEvent } from 'react';

import { StaffOverview } from './staff-overview';
import { instructorTitles, type InstructorTitle } from '../identity/instructor-titles';
import { OperationsShell, staffRoleLabels as labels, type StaffRole as Role } from '../office/operations-shell';

const workspaceTitle = {
  owner: 'Owner overview',
  front_desk: 'Front desk overview',
  main_office: 'Main office overview',
  instructor: 'Instructor overview',
};

type Staff = { id: string; email: string; mobile?:string|null; displayName: string; role: Role; branchIds: string[]; instructorTitle?: InstructorTitle | null };
type Branch = { id: string; name: string };
type Session = { account: Staff; branches: Branch[]; studentBranches: Branch[]; staff: Staff[]; classes:InstructorVehicleClass[] };

async function loadSession(signal?: AbortSignal) {
  const account = await apiRequest<Staff>('/staff/me', undefined, signal);
  const [branches, staff, studentBranches, classes] = await Promise.all([
    apiRequest<Branch[]>('/staff/branches', undefined, signal),
    account.role === 'owner' ? apiRequest<Staff[]>('/staff/accounts', undefined, signal) : [],
    account.role === 'main_office' ? apiRequest<Branch[]>('/staff/student-branches', undefined, signal) : [],
    account.role === 'owner' ? apiRequest<InstructorVehicleClass[]>('/staff/instructor-vehicle-classes', undefined, signal) : [],
  ]);
  return { account, branches, staff, classes, studentBranches: account.role === 'main_office' ? studentBranches : branches };
}

export function StaffPortal() {
  const { t: translateInterface } = useLocale();
  const { t } = useLocale();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [role, setRole] = useState<Role>('instructor');

  useEffect(() => {
    const controller = new AbortController();
    loadSession(controller.signal).then(setSession).catch((error: Error) => {
      if (controller.signal.aborted) return;
      if (!(error instanceof ApiError && error.status === 401)) setError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  async function perform(work: () => Promise<void>) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await work();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  function createBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('name');
    void perform(async () => {
      const branch = await apiRequest<Branch>('/staff/branches', { body: { name } });
      setSession((current) => current && { ...current, branches: [...current.branches, branch] });
      form.reset();
      setNotice('Branch created.');
    });
  }

  function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const branchIds = data.getAll('branchIds');
    void perform(async () => {
      const password = String(data.get('password') ?? '');
      if (password !== data.get('confirmPassword')) throw new Error('The passwords do not match.');
      if (password !== password.trim()) throw new Error('Temporary passwords cannot start or end with a space.');
      if (role !== 'owner' && !branchIds.length) throw new Error('Select at least one branch.');
      const classCodes = data.getAll('classCodes');
      if (role === 'instructor' && !classCodes.length) throw new Error('Select at least one vehicle class.');
      const staff = await apiRequest<Staff & {delivery:{smsStatus:string;emailStatus:string}}>('/staff/accounts', {
        body: { mobile:data.get('mobile'), email: data.get('email'), displayName: data.get('displayName'), password, role, branchIds,
          ...(role === 'instructor' && { instructorTitle: data.get('instructorTitle'), classCodes }) },
      });
      setSession((current) => current && { ...current, staff: [...current.staff, staff] });
      form.reset();
      setRole('instructor');
      setNotice(`Staff account created. SMS: ${staff.delivery.smsStatus}. Email: ${staff.delivery.emailStatus}.`);
    });
  }

  function saveInstructorTitle(event: FormEvent<HTMLFormElement>, member: Staff) {
    event.preventDefault();
    const selected = new FormData(event.currentTarget).get('instructorTitle');
    void perform(async () => {
      const { instructorTitle } = await apiRequest<{ instructorTitle: InstructorTitle }>(`/staff/accounts/${member.id}/instructor-title`,
        { body: { instructorTitle: selected } });
      setSession((current) => current && { ...current, staff: current.staff.map((row) => row.id === member.id ? { ...row, instructorTitle } : row) });
      setNotice('Instructor title saved.');
    });
  }

  return (
    <OperationsShell account={session?.account} loading={loading} title={session?.account.role === 'instructor' ? instructorTitles[session.account.instructorTitle ?? 'instructor'] :
      session ? workspaceTitle[session.account.role] : 'Staff portal'}
      description={session ? t('Signed in as {name}').replace('{name}', () => session.account.displayName) : 'Manage your driving school operations.'}>
      {loading ? <p role="status"><LocalText text={"Checking your session…"} /></p> : (
        <>
          {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
          {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
          {!session ? <Link href="/login" className="text-link"><LocalText text={"Go to sign in"} /></Link> : (
            <div className="office-form">
              <StaffOverview role={session.account.role} name={session.account.displayName} branches={session.account.role === 'main_office' ? session.studentBranches : session.branches} />
              <h2 className="operations-admin-heading"><LocalText text={"Workspaces"} /></h2>
              <div className="operations-quick-links">
                <Link className="operations-quick-link staff-primary-link" href="/staff/training">
                  <div className="operations-quick-title"><span className="tile-icon purple"><CalendarDays size={21} /></span><strong><LocalText text={"Practical training"} /></strong><ArrowUpRight size={17} aria-hidden="true" /></div>
                  <p><LocalText text={"Check bookings, publish availability and record lesson attendance."} /></p>
                </Link>
                <Link className="operations-quick-link staff-primary-link" href="/staff/vehicles">
                  <div className="operations-quick-title"><span className="tile-icon blue"><KeyRound size={21} /></span><strong><LocalText text={"Vehicle handover"} /></strong><ArrowUpRight size={17} aria-hidden="true" /></div>
                  <p>{t(session.account.role === 'instructor' ? 'Request an eligible vehicle and show your digital employee ID.' : 'Scan employee IDs, release keys and record returns.')}</p>
                </Link>
              </div>
              {(session.account.role === 'owner' || session.account.role === 'main_office') && <Link className="operations-quick-link staff-primary-link" href="/staff/users">
                <div className="operations-quick-title"><span className="tile-icon purple"><UsersRound size={21} /></span><strong><LocalText text={"User Management"} /></strong><ArrowUpRight size={17} aria-hidden="true" /></div>
                <p><LocalText text={session.account.role === 'owner' ? "Search and edit staff and student accounts." : "Search and edit student accounts across all branches."} /></p>
              </Link>}
              {session.account.role !== 'instructor' && <div className="operations-quick-links">
                <Link className="operations-quick-link" href="/office/registration">
                  <div className="operations-quick-title"><span className="tile-icon purple"><ClipboardList size={19} /></span><strong>{translateInterface(session.account.role === 'main_office' ? 'Learners and exams' : 'Learner registrations')}</strong><ArrowUpRight size={17} aria-hidden="true" /></div>
                  <p>{t(session.account.role === 'main_office' ? 'Review branch records and manage DMT exams.' : 'Open branch applications and student cards.')}</p>
                </Link>
                <Link className="operations-quick-link" href="/office/payments">
                  <div className="operations-quick-title"><span className="tile-icon purple"><ReceiptText size={19} /></span><strong><LocalText text={"Payment desk"} /></strong><ArrowUpRight size={17} aria-hidden="true" /></div>
                  <p><LocalText text={"Collect student payments and print receipts."} /></p>
                </Link>
                <Link className="operations-quick-link" href="/office/fleet">
                  <div className="operations-quick-title"><span className="tile-icon blue"><CarFront size={19} /></span><strong><LocalText text={"Fleet"} /></strong><ArrowUpRight size={17} aria-hidden="true" /></div>
                  <p><LocalText text={"View vehicles, upcoming service and fuel history."} /></p>
                </Link>
              </div>}
              {session.account.role === 'owner' && <details className="card office-section owner-administration">
                <summary><LocalText text={"Branch and staff administration"} /></summary>
                <div className="staff-admin-grid">
                  <form className="card office-section staff-form" onSubmit={createBranch} method="post">
                    <h2><LocalText text={"Create branch"} /></h2>
                    <label className="office-field"><span><LocalText text={"Branch name"} /></span><input name="name" required maxLength={120} /></label>
                    <button type="submit" className="button-primary" disabled={busy}><LocalText text={"Create branch"} /></button>
                    {!!session.branches.length && <ul className="staff-list">{session.branches.map(({ id, name }) => <li key={id}>{name}</li>)}</ul>}
                  </form>
                  <form className="card office-section staff-form" onSubmit={createAccount} method="post">
                    <h2><LocalText text={"Create staff account"} /></h2>
                    <label className="office-field"><span><LocalText text={"Full name"} /></span><input name="displayName" maxLength={120} required /></label>
                    <label className="office-field"><span><LocalText text={"Email"} /></span><input name="email" type="email" maxLength={254} required /></label>
                    <label className="office-field"><span><LocalText text="Personal mobile number" /></span><input name="mobile" type="tel" maxLength={28} required /></label>
                    <label className="office-field"><span><LocalText text="Temporary password (6–128 characters)" /></span><input name="password" type="password" autoComplete="new-password" minLength={6} maxLength={128} required /></label>
                    <label className="office-field"><span><LocalText text="Confirm temporary password" /></span><input name="confirmPassword" type="password" autoComplete="new-password" minLength={6} maxLength={128} required /></label>
                    <label className="office-field"><span><LocalText text={"Role"} /></span><select value={role} onChange={(event) => setRole(event.target.value as Role)}>
                      {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select></label>
                    {role === 'instructor' && <label className="office-field"><span><LocalText text={"Instructor job title"} /></span>
                      <select name="instructorTitle" defaultValue="instructor">
                        {Object.entries(instructorTitles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>}
                    {role === 'instructor' && <InstructorClasses classes={session.classes} />}
                    {role !== 'owner' && <fieldset key={role} className="staff-branches">
                      <legend>{translateInterface(role !== 'instructor' ? 'Assigned branch' : 'Assigned branches')}</legend>
                      {session.branches.length ? session.branches.map(({ id, name }) => (
                        <label key={id} className="office-check"><input type={role !== 'instructor' ? 'radio' : 'checkbox'} name="branchIds" value={id}
                          required={role !== 'instructor'} defaultChecked={role !== 'instructor' && session.branches.length === 1} />{name}</label>
                      )) : <p><LocalText text={"Create a branch first."} /></p>}
                    </fieldset>}
                    <button type="submit" className="button-primary" disabled={busy || (role !== 'owner' && !session.branches.length)}><LocalText text={"Create account"} /></button>
                  </form>
                </div>
                <section className="card office-section">
                  <h2><span className="tile-icon purple"><UsersRound size={19} /></span><LocalText text={"Staff accounts"} /></h2>
                  <div className="operations-directory-scroll">
                    <table className="operations-directory">
                      <thead><tr><th scope="col"><LocalText text={"Name"} /></th><th scope="col"><LocalText text={"Role"} /></th><th scope="col"><LocalText text={"Branch"} /></th></tr></thead>
                      <tbody>
                        {session.staff.map((member) => <tr key={member.id}>
                          <td><strong>{member.displayName}</strong><small>{member.email}</small></td>
                          <td data-label="Role">{member.role === 'instructor' ?
                            <form className="staff-title-editor" onSubmit={(event) => saveInstructorTitle(event, member)}>
                              <select name="instructorTitle" defaultValue={member.instructorTitle ?? 'instructor'}
                                aria-label={`Job title for ${member.displayName}`} disabled={busy}>
                                {Object.entries(instructorTitles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                              </select>
                              <button type="submit" className="dmt-secondary" disabled={busy}><LocalText text={"Save title"} /></button>
                            </form> : labels[member.role]}</td>
                          <td data-label="Branch">{translateInterface(member.role === 'owner' ? 'All branches' : session.branches.filter(({ id }) => member.branchIds.includes(id)).map(({ name }) => name).join(', '))}</td>
                        </tr>)}
                      </tbody>
                    </table>
                  </div>
                </section>
              </details>}
            </div>
          )}
        </>
      )}
    </OperationsShell>
  );
}
