'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Camera, Pencil, Printer, Search, UserRound, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { instructorTitles } from '../identity/instructor-titles';
import { BulkIdentities, maxPrintTargets, printTargetKey, type PrintTarget } from '../identity/bulk-identities';
import { DigitalId } from '../identity/digital-id';
import { OperationsShell, staffRoleLabels, type WorkspaceAccount, type StaffRole } from '../office/operations-shell';
import './user-management.css';

type Staff = WorkspaceAccount & { id: string; email: string; mobile?:string|null; mustChangePassword?:boolean|number; capturedPortrait?:boolean|number; branchIds: string[] };
type Branch = { id: string; name: string };
type Student = { id: string; reference: string; fullName: string; initialsName: string; mobile: string; email: string; branchName: string; capturedPortrait?:boolean|number };
type StudentPage = { items: Student[]; nextBefore?: string };
type Directory = { owner: Staff; staff: Staff[]; branches: Branch[]; students: StudentPage };
type Editor = { kind: 'staff'; record: Staff } | { kind: 'students'; record: Student };

const staffTitle = (staff: Staff) => staff.role === 'instructor' ? instructorTitles[staff.instructorTitle ?? 'instructor'] : staffRoleLabels[staff.role];
const mobile = (value: string) => value.startsWith('94') ? '0' + value.slice(2) : value;

export function UserManagement() {
  const { t: translateInterface } = useLocale();
  const router = useRouter();
  const [account, setAccount] = useState<Staff>();
  const [directory, setDirectory] = useState<Directory>();
  const [section, setSection] = useState<'staff' | 'students'>('staff');
  const [editor, setEditor] = useState<Editor>();
  const [staffQuery, setStaffQuery] = useState('');
  const [studentFilter, setStudentFilter] = useState({ search: '', branch: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<PrintTarget[]>([]);
  const [batch, setBatch] = useState<PrintTarget[]>();

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const identity = await apiRequest<Staff>('/staff/me', undefined, controller.signal);
      if (controller.signal.aborted) return;
      setAccount(identity);
      if (identity.role !== 'owner' && identity.role !== 'main_office') return;
      if (identity.role === 'main_office') setSection('students');
      const [staff, branches, students] = await Promise.all([
        identity.role === 'owner' ? apiRequest<Staff[]>('/staff/accounts', undefined, controller.signal) : Promise.resolve([]),
        apiRequest<Branch[]>('/staff/student-branches', undefined, controller.signal),
        apiRequest<StudentPage>('/staff/students', undefined, controller.signal),
      ]);
      if (!controller.signal.aborted) setDirectory({ owner: identity, staff, branches, students });
    })().catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not complete this action.'); }
    finally { setBusy(false); }
  }

  function browseStudents(filters: typeof studentFilter, before?: string) {
    void run(async () => {
      const query = new URLSearchParams();
      if (filters.search) query.set('search', filters.search);
      if (filters.branch) query.set('branch', filters.branch);
      if (before) query.set('before', before);
      const result = await apiRequest<StudentPage>(`/staff/students?${query}`);
      setDirectory((current) => current && { ...current, students: { ...result, items: before ? [...current.students.items, ...result.items] : result.items } });
      setStudentFilter(filters);
    });
  }

  function switchSection(next: typeof section) {
    setSection(next);
    setEditor(undefined);
    setError('');
    setNotice('');
  }

  function saveStaff(record: Staff, values: FormData, role: StaffRole) {
    void run(async () => {
      const updated = await apiRequest<Staff>(`/staff/accounts/${record.id}`, { body: {
        displayName: values.get('displayName'), email: values.get('email'), mobile:values.get('mobile'), role,
        branchIds: role === 'owner' ? [] : values.getAll('branchIds'),
        ...(role === 'instructor' && { instructorTitle: values.get('instructorTitle') }),
      } });
      if (record.id === account?.id && (account.email !== updated.email || record.mobile !== updated.mobile)) {
        router.replace('/login');
        return;
      }
      if (record.id === account?.id) setAccount(updated);
      setDirectory((current) => current && { ...current, staff: current.staff.map((item) => item.id === updated.id ? { ...item, ...updated } : item) });
      setEditor(undefined);
      setNotice('Staff account updated.');
    });
  }

  function resetStaffPassword(record:Staff,values:FormData) {
    void run(async () => {
      const password = String(values.get('password') ?? '');
      if (password !== values.get('confirmPassword')) throw new Error('The passwords do not match.');
      if (password !== password.trim()) throw new Error('Temporary passwords cannot start or end with a space.');
      const delivery=await apiRequest<{smsStatus:string;emailStatus:string}>(`/staff/accounts/${record.id}/temporary-password`,{body:{password}});
      setNotice(`Temporary password replaced. SMS: ${delivery.smsStatus}. Email: ${delivery.emailStatus}.`);
      setDirectory((current) => current && { ...current, staff: current.staff.map((item) => item.id === record.id ? { ...item, mustChangePassword: true } : item) });
      setEditor(undefined);
      if (record.id === account?.id) router.replace('/login');
    });
  }

  function saveStudent(record: Student, values: FormData) {
    void run(async () => {
      const updated = await apiRequest<(Pick<Student, 'id' | 'fullName' | 'initialsName' | 'mobile' | 'email'> & {status:string})>(`/staff/students/${record.id}`, { body: {
        fullName: values.get('fullName'), initialsName: values.get('initialsName'), email: values.get('email'), mobile: values.get('mobile'),
      } });
      if(updated.status==='pending'){setEditor(undefined);setNotice('Change request submitted for admin approval.');return;}
      setDirectory((current) => current && { ...current, students: {
        ...current.students, items: current.students.items.map((item) => item.id === updated.id ? { ...item, ...updated } : item),
      } });
      setEditor(undefined);
      setNotice('Student account updated.');
    });
  }

  function requestRecapture(kind: 'staff' | 'student', record: Staff | Student) {
    if (busy || !window.confirm(translateInterface('Request a new ID photo? The current photo will be removed and access will be blocked until the user captures a new one.'))) return;
    void run(async () => {
      await apiRequest(`/identity/owner/${kind}/${record.id}/recapture`, { method: 'POST' });
      setDirectory(current => current && (kind === 'staff' ? {
        ...current, staff: current.staff.map(item => item.id === record.id ? { ...item, capturedPortrait: false } : item),
      } : {
        ...current, students: { ...current.students, items: current.students.items.map(item => item.id === record.id ? { ...item, capturedPortrait: false } : item) },
      }));
      setEditor(undefined);
      setSelected(current => current.filter(item => item.kind !== kind || item.id !== record.id));
      setNotice('New ID photo requested. The user must capture a new photo before continuing.');
      if (kind === 'staff' && record.id === account?.id) window.location.reload();
    });
  }

  const staff = directory?.staff.filter((record) => `${record.displayName} ${record.email} ${staffTitle(record)}`.toLowerCase().includes(staffQuery.trim().toLowerCase())) ?? [];

  const selectedKeys = new Set(selected.map(printTargetKey));
  const visible: PrintTarget[] = section === 'staff'
    ? staff.map(({ id }) => ({ id, kind: 'staff' }))
    : (directory?.students.items ?? []).map(({ id }) => ({ id, kind: 'student' }));

  function select(target: PrintTarget, enabled: boolean) {
    setSelected((current) => enabled ? current.length < maxPrintTargets ? [...current, target] : current :
      current.filter((item) => printTargetKey(item) !== printTargetKey(target)));
  }

  return <OperationsShell account={account} loading={!account && !error} title={translateInterface("User Management")} description={account?.role === 'main_office' ? 'Search and edit student accounts across all branches.' : 'Find and edit staff and student accounts.'}>
    {error && <p className="staff-error" role="alert">{translateInterface(error)} {!account && <Link href="/login"><LocalText text={"Sign in"} /></Link>}</p>}
    {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
    {account && account.role !== 'owner' && account.role !== 'main_office' ? <p role="alert"><LocalText text={"Student management requires owner or main office access."} /></p> :
      !directory ? !error && <p role="status"><LocalText text={"Loading accounts…"} /></p> :
      <div className="users-workspace">
        {batch && <BulkIdentities targets={batch} onClose={() => setBatch(undefined)} />}
        <section className="card office-section users-bulk-toolbar" aria-label={translateInterface("Bulk ID selection")}>
          <div><h2><LocalText text={"Bulk ID printing"} /></h2><p role="status">{selected.length} <LocalText text={"of"} /> {maxPrintTargets} <LocalText text={account?.role === 'main_office' ? "selected." : "selected. Selection is shared across both lists."} /></p></div>
          <div className="users-account-actions">
            <button type="button" className="dmt-secondary" disabled={Boolean(editor) || !visible.some((target) => !selectedKeys.has(printTargetKey(target))) || selected.length >= maxPrintTargets}
              onClick={() => setSelected((current) => [...current, ...visible.filter((target) => !selectedKeys.has(printTargetKey(target)))].slice(0, maxPrintTargets))}><LocalText text={"Select loaded results"} /></button>
            <button type="button" className="dmt-secondary" disabled={!selected.length} onClick={() => setSelected([])}><LocalText text={"Clear selection"} /></button>
            <button type="button" className="button-primary" disabled={!selected.length} onClick={() => setBatch(selected)}><Printer size={17} aria-hidden="true" /> <LocalText text={"Set up print sheet"} /></button>
          </div>
        </section>
        {account?.role === 'owner' && <div className="staff-segments users-tabs" role="group" aria-label={translateInterface("Account directory")}>
          <button type="button" aria-pressed={section === 'staff'} disabled={busy} onClick={() => switchSection('staff')}><UsersRound size={18} aria-hidden="true" /><LocalText text={"Staff accounts"} /></button>
          <button type="button" aria-pressed={section === 'students'} disabled={busy} onClick={() => switchSection('students')}><UserRound size={18} aria-hidden="true" /><LocalText text={"Student accounts"} /></button>
        </div>}
        {editor ? <>{editor.kind === 'staff' ?
          <StaffEditor key={editor.record.id} staff={editor.record} branches={directory.branches} own={editor.record.id === directory.owner.id}
            busy={busy} onCancel={() => { setEditor(undefined); setError(''); }} onSave={saveStaff} onReset={resetStaffPassword} /> :
          <StudentEditor key={editor.record.id} student={editor.record} busy={busy} owner={account?.role==='owner'}
            onCancel={() => { setEditor(undefined); setError(''); }} onSave={saveStudent} />}
          <section className="card office-section users-editor">
            <h2><LocalText text="Digital ID photo" /></h2>
            <p><LocalText text={editor.record.capturedPortrait ? 'Current ID photo saved.' : 'ID photo capture required.'} /></p>
            <p><LocalText text="Request a new photo if the current ID photo is unsuitable. The account will be locked until a new photo is captured." /></p>
            <button className="dmt-secondary" type="button" disabled={busy} onClick={() => requestRecapture(editor.kind === 'staff' ? 'staff' : 'student', editor.record)}><Camera size={17} aria-hidden="true" /><LocalText text="Request ID photo recapture" /></button>
          </section></> :
        <section className="card office-section users-directory">
          {section === 'staff' ? <>
            <label className="office-field"><span><LocalText text={"Search staff"} /></span><input type="search" value={staffQuery}
              placeholder={translateInterface("Name, email or job title")} onChange={(event) => setStaffQuery(event.target.value)} /></label>
            {!staff.length && <p><LocalText text={"No staff accounts match your search."} /></p>}
            {staff.map((record) => <AccountRow key={record.id} id={record.id} kind="staff" captured={record.capturedPortrait} title={record.displayName} detail={`${record.email} · ${record.mobile ? mobile(record.mobile) : 'Mobile number required'}`}
              selected={selectedKeys.has(`staff:${record.id}`)} limitReached={selected.length >= maxPrintTargets}
              onSelect={(enabled) => select({ kind: 'staff', id: record.id }, enabled)}
              context={`${staffTitle(record)} · ${record.role === 'owner' ? 'All branches' :
                directory.branches.filter(({ id }) => record.branchIds.includes(id)).map(({ name }) => name).join(', ')}`}
              onEdit={() => { setEditor({ kind: 'staff', record }); setNotice(''); }} />)}
          </> : <>
            <form className="users-filters" onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              browseStudents({ search: String(values.get('search') ?? '').trim(), branch: String(values.get('branch') ?? '') });
            }}>
              <label className="office-field"><span><LocalText text={"Search students"} /></span><input name="search" type="search" maxLength={160}
                placeholder={translateInterface("Name, mobile or registration number")} defaultValue={studentFilter.search} /></label>
              <label className="office-field"><span><LocalText text={"Branch"} /></span><select name="branch" defaultValue={studentFilter.branch}>
                <option value=""><LocalText text={"All branches"} /></option>{directory.branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select></label>
              <button className="button-primary" disabled={busy}><Search size={17} aria-hidden="true" /><LocalText text={"Search"} /></button>
            </form>
            {!directory.students.items.length && <p><LocalText text={"No student accounts match your search."} /></p>}
            {directory.students.items.map((record) => <AccountRow key={record.id} id={record.id} kind="student" captured={record.capturedPortrait} title={record.fullName}
              selected={selectedKeys.has(`student:${record.id}`)} limitReached={selected.length >= maxPrintTargets}
              onSelect={(enabled) => select({ kind: 'student', id: record.id }, enabled)}
              detail={`${record.reference} · ${mobile(record.mobile)}`} context={record.branchName}
              onEdit={() => { setEditor({ kind: 'students', record }); setNotice(''); }} />)}
            {directory.students.nextBefore && <button className="dmt-secondary" type="button" disabled={busy}
              onClick={() => browseStudents(studentFilter, directory.students.nextBefore)}><LocalText text={"Load more students"} /></button>}
          </>}
        </section>}
      </div>}
  </OperationsShell>;
}

function AccountRow({ id, kind, captured, title, detail, context, selected, limitReached, onSelect, onEdit }: {
  id: string; kind: 'staff' | 'student'; captured?:boolean|number; title: string; detail: string; context: string; selected: boolean; limitReached: boolean;
  onSelect: (enabled: boolean) => void; onEdit: () => void;
}) {
  return <article className="users-account-row">
    <span className="users-avatar"><UserRound size={19} aria-hidden="true" /></span>
    <div><h2>{title}</h2><p>{detail}</p><small>{context}</small>{!captured && <small><LocalText text="ID photo capture required." /></small>}</div>
    <div className="users-account-actions">
      <label className="users-print-check"><input type="checkbox" checked={selected} disabled={limitReached && !selected}
        aria-label={`Select ${title} for bulk printing`} onChange={(event) => onSelect(event.target.checked)} /> <LocalText text={"Select"} /></label>
      <DigitalId kind={kind} accountId={id} className="dmt-secondary" label="Print ID" />
      <button type="button" className="dmt-secondary" aria-label={`Edit ${title}`} onClick={onEdit}><Pencil size={16} aria-hidden="true" /><LocalText text={"Edit"} /></button>
    </div>
  </article>;
}

function StaffEditor({ staff, branches, own, busy, onCancel, onSave,onReset }: {
  staff: Staff; branches: Branch[]; own: boolean; busy: boolean; onCancel: () => void;
  onSave: (staff: Staff, values: FormData, role: StaffRole) => void;
  onReset:(staff:Staff,values:FormData)=>void;
}) {
  const { t: translateInterface } = useLocale();
  const [role, setRole] = useState(staff.role);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(staff, new FormData(event.currentTarget), role);
  }

  return <><form className="card office-section users-editor" onSubmit={submit}>
    <h2><LocalText text={"Edit staff account"} /></h2>
    <label className="office-field"><span><LocalText text={"Full name"} /></span><input name="displayName" defaultValue={staff.displayName} maxLength={120} required /></label>
    <label className="office-field"><span><LocalText text={"Sign-in email"} /></span><input type="email" name="email" defaultValue={staff.email} maxLength={254} required /></label>
    <label className="office-field"><span><LocalText text="Personal mobile number" /></span><input type="tel" name="mobile" defaultValue={staff.mobile ? mobile(staff.mobile):''} maxLength={28} required /></label>
    <label className="office-field"><span><LocalText text={"Access role"} /></span><select value={role} disabled={own} onChange={(event) => setRole(event.target.value as StaffRole)}>
      {Object.entries(staffRoleLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select></label>
    {role === 'instructor' && <label className="office-field"><span><LocalText text={"Instructor job title"} /></span>
      <select name="instructorTitle" defaultValue={staff.instructorTitle ?? 'instructor'}>
        {Object.entries(instructorTitles).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>}
    {role !== 'owner' && <fieldset key={role} className="staff-branches"><legend>{translateInterface(role !== 'instructor' ? 'Assigned branch' : 'Assigned branches')}</legend>
      {branches.map(({ id, name }) => <label key={id} className="office-check"><input type={role !== 'instructor' ? 'radio' : 'checkbox'} name="branchIds" value={id}
        required={role !== 'instructor'}
        defaultChecked={staff.branchIds.includes(id) && (role === 'instructor' || staff.branchIds.length === 1)} />{name}</label>)}
    </fieldset>}
    <div className="users-editor-actions"><button type="submit" className="button-primary" disabled={busy}><LocalText text={"Save changes"} /></button>
      <button type="button" className="dmt-secondary" disabled={busy} onClick={onCancel}><LocalText text={"Cancel"} /></button></div>
  </form><form className="card office-section users-editor" onSubmit={event=>{event.preventDefault();onReset(staff,new FormData(event.currentTarget));}}>
    <h2><LocalText text="Reset staff password" /></h2>
    <p><LocalText text="Set a temporary password to send to the registered email and mobile. This signs the staff member out and requires a password change after OTP verification." /></p>
    <label className="office-field"><span><LocalText text="Temporary password (6–128 characters)" /></span><input name="password" type="password" minLength={6} maxLength={128} autoComplete="new-password" required /></label>
    <label className="office-field"><span><LocalText text="Confirm temporary password" /></span><input name="confirmPassword" type="password" minLength={6} maxLength={128} autoComplete="new-password" required /></label>
    <button className="button-primary" disabled={busy}><LocalText text="Reset password and send SMS and email" /></button>
  </form></>;
}

function StudentEditor({ student, busy, owner, onCancel, onSave }: {
  student: Student; busy: boolean; owner:boolean; onCancel: () => void; onSave: (student: Student, values: FormData) => void;
}) {
  return <form className="card office-section users-editor" onSubmit={(event) => {
    event.preventDefault();
    onSave(student, new FormData(event.currentTarget));
  }}>
    <h2><LocalText text={"Edit student account"} /></h2>
    <p>{student.reference} · {student.branchName}</p>
    <label className="office-field"><span><LocalText text={"Full name"} /></span><input name="fullName" defaultValue={student.fullName} maxLength={160} required /></label>
    <label className="office-field"><span><LocalText text={"Name with initials"} /></span><input name="initialsName" defaultValue={student.initialsName} maxLength={160} required /></label>
    <label className="office-field"><span><LocalText text={"Email address"} /></span><input type="email" name="email" defaultValue={student.email} maxLength={254} required /></label>
    <label className="office-field"><span><LocalText text={"Sign-in mobile number"} /></span><input type="tel" name="mobile" defaultValue={mobile(student.mobile)} maxLength={28} required /></label>
    <div className="users-editor-actions"><button type="submit" className="button-primary" disabled={busy}><LocalText text={owner?"Save changes":"Submit for admin approval"} /></button>
      <button type="button" className="dmt-secondary" disabled={busy} onClick={onCancel}><LocalText text={"Cancel"} /></button></div>
  </form>;
}
