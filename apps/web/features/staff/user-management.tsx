'use client';

import { Pencil, Search, UserRound, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { instructorTitles } from '../identity/instructor-titles';
import { OperationsShell, staffRoleLabels, type WorkspaceAccount, type StaffRole } from '../office/operations-shell';
import './user-management.css';

type Staff = WorkspaceAccount & { id: string; email: string; branchIds: string[] };
type Branch = { id: string; name: string };
type Student = { id: string; reference: string; fullName: string; initialsName: string; mobile: string; email: string; branchName: string };
type StudentPage = { items: Student[]; nextBefore?: string };
type Directory = { owner: Staff; staff: Staff[]; branches: Branch[]; students: StudentPage };
type Editor = { kind: 'staff'; record: Staff } | { kind: 'students'; record: Student };

const staffTitle = (staff: Staff) => staff.role === 'instructor' ? instructorTitles[staff.instructorTitle ?? 'instructor'] : staffRoleLabels[staff.role];
const mobile = (value: string) => value.startsWith('94') ? '0' + value.slice(2) : value;

export function UserManagement() {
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

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const identity = await apiRequest<Staff>('/staff/me', undefined, controller.signal);
      if (controller.signal.aborted) return;
      setAccount(identity);
      if (identity.role !== 'owner') return;
      const [staff, branches, students] = await Promise.all([
        apiRequest<Staff[]>('/staff/accounts', undefined, controller.signal),
        apiRequest<Branch[]>('/staff/branches', undefined, controller.signal),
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
        displayName: values.get('displayName'), email: values.get('email'), role,
        branchIds: role === 'owner' ? [] : values.getAll('branchIds'),
        ...(role === 'instructor' && { instructorTitle: values.get('instructorTitle') }),
      } });
      if (record.id === account?.id && account.email !== updated.email) {
        router.replace('/login');
        return;
      }
      if (record.id === account?.id) setAccount(updated);
      setDirectory((current) => current && { ...current, staff: current.staff.map((item) => item.id === updated.id ? updated : item) });
      setEditor(undefined);
      setNotice('Staff account updated.');
    });
  }

  function saveStudent(record: Student, values: FormData) {
    void run(async () => {
      const updated = await apiRequest<Pick<Student, 'id' | 'fullName' | 'initialsName' | 'mobile' | 'email'>>(`/staff/students/${record.id}`, { body: {
        fullName: values.get('fullName'), initialsName: values.get('initialsName'), email: values.get('email'), mobile: values.get('mobile'),
      } });
      setDirectory((current) => current && { ...current, students: {
        ...current.students, items: current.students.items.map((item) => item.id === updated.id ? { ...item, ...updated } : item),
      } });
      setEditor(undefined);
      setNotice('Student account updated.');
    });
  }

  const staff = directory?.staff.filter((record) => `${record.displayName} ${record.email} ${staffTitle(record)}`.toLowerCase().includes(staffQuery.trim().toLowerCase())) ?? [];

  return <OperationsShell account={account} title="User Management" description="Find and edit staff and student accounts.">
    {error && <p className="staff-error" role="alert">{error} {!account && <Link href="/login">Sign in</Link>}</p>}
    {notice && <p className="office-notice" role="status">{notice}</p>}
    {account && account.role !== 'owner' ? <p role="alert">User Management requires owner access.</p> :
      !directory ? !error && <p role="status">Loading accounts…</p> :
      <div className="users-workspace">
        <div className="staff-segments users-tabs" role="group" aria-label="Account directory">
          <button type="button" aria-pressed={section === 'staff'} disabled={busy} onClick={() => switchSection('staff')}><UsersRound size={18} aria-hidden="true" />Staff accounts</button>
          <button type="button" aria-pressed={section === 'students'} disabled={busy} onClick={() => switchSection('students')}><UserRound size={18} aria-hidden="true" />Student accounts</button>
        </div>
        {editor ? editor.kind === 'staff' ?
          <StaffEditor key={editor.record.id} staff={editor.record} branches={directory.branches} own={editor.record.id === directory.owner.id}
            busy={busy} onCancel={() => { setEditor(undefined); setError(''); }} onSave={saveStaff} /> :
          <StudentEditor key={editor.record.id} student={editor.record} busy={busy}
            onCancel={() => { setEditor(undefined); setError(''); }} onSave={saveStudent} /> :
        <section className="card office-section users-directory">
          {section === 'staff' ? <>
            <label className="office-field"><span>Search staff</span><input type="search" value={staffQuery}
              placeholder="Name, email or job title" onChange={(event) => setStaffQuery(event.target.value)} /></label>
            {!staff.length && <p>No staff accounts match your search.</p>}
            {staff.map((record) => <AccountRow key={record.id} title={record.displayName} detail={record.email}
              context={`${staffTitle(record)} · ${record.role === 'owner' ? 'All branches' :
                directory.branches.filter(({ id }) => record.branchIds.includes(id)).map(({ name }) => name).join(', ')}`}
              onEdit={() => { setEditor({ kind: 'staff', record }); setNotice(''); }} />)}
          </> : <>
            <form className="users-filters" onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              browseStudents({ search: String(values.get('search') ?? '').trim(), branch: String(values.get('branch') ?? '') });
            }}>
              <label className="office-field"><span>Search students</span><input name="search" type="search" maxLength={160}
                placeholder="Name, mobile or registration number" defaultValue={studentFilter.search} /></label>
              <label className="office-field"><span>Branch</span><select name="branch" defaultValue={studentFilter.branch}>
                <option value="">All branches</option>{directory.branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select></label>
              <button className="button-primary" disabled={busy}><Search size={17} aria-hidden="true" />Search</button>
            </form>
            {!directory.students.items.length && <p>No student accounts match your search.</p>}
            {directory.students.items.map((record) => <AccountRow key={record.id} title={record.fullName}
              detail={`${record.reference} · ${mobile(record.mobile)}`} context={record.branchName}
              onEdit={() => { setEditor({ kind: 'students', record }); setNotice(''); }} />)}
            {directory.students.nextBefore && <button className="dmt-secondary" type="button" disabled={busy}
              onClick={() => browseStudents(studentFilter, directory.students.nextBefore)}>Load more students</button>}
          </>}
        </section>}
      </div>}
  </OperationsShell>;
}

function AccountRow({ title, detail, context, onEdit }: { title: string; detail: string; context: string; onEdit: () => void }) {
  return <article className="users-account-row">
    <span className="users-avatar"><UserRound size={19} aria-hidden="true" /></span>
    <div><h2>{title}</h2><p>{detail}</p><small>{context}</small></div>
    <button type="button" className="dmt-secondary" aria-label={`Edit ${title}`} onClick={onEdit}><Pencil size={16} aria-hidden="true" />Edit</button>
  </article>;
}

function StaffEditor({ staff, branches, own, busy, onCancel, onSave }: {
  staff: Staff; branches: Branch[]; own: boolean; busy: boolean; onCancel: () => void;
  onSave: (staff: Staff, values: FormData, role: StaffRole) => void;
}) {
  const [role, setRole] = useState(staff.role);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(staff, new FormData(event.currentTarget), role);
  }

  return <form className="card office-section users-editor" onSubmit={submit}>
    <h2>Edit staff account</h2>
    <label className="office-field"><span>Full name</span><input name="displayName" defaultValue={staff.displayName} maxLength={120} required /></label>
    <label className="office-field"><span>Sign-in email</span><input type="email" name="email" defaultValue={staff.email} maxLength={254} required /></label>
    <label className="office-field"><span>Access role</span><select value={role} disabled={own} onChange={(event) => setRole(event.target.value as StaffRole)}>
      {Object.entries(staffRoleLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select></label>
    {role === 'instructor' && <label className="office-field"><span>Instructor job title</span>
      <select name="instructorTitle" defaultValue={staff.instructorTitle ?? 'instructor'}>
        {Object.entries(instructorTitles).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>}
    {role !== 'owner' && <fieldset className="staff-branches"><legend>Assigned branches</legend>
      {branches.map(({ id, name }) => <label key={id} className="office-check"><input type="checkbox" name="branchIds" value={id}
        defaultChecked={staff.branchIds.includes(id)} />{name}</label>)}
    </fieldset>}
    <div className="users-editor-actions"><button type="submit" className="button-primary" disabled={busy}>Save changes</button>
      <button type="button" className="dmt-secondary" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}

function StudentEditor({ student, busy, onCancel, onSave }: {
  student: Student; busy: boolean; onCancel: () => void; onSave: (student: Student, values: FormData) => void;
}) {
  return <form className="card office-section users-editor" onSubmit={(event) => {
    event.preventDefault();
    onSave(student, new FormData(event.currentTarget));
  }}>
    <h2>Edit student account</h2>
    <p>{student.reference} · {student.branchName}</p>
    <label className="office-field"><span>Full name</span><input name="fullName" defaultValue={student.fullName} maxLength={160} required /></label>
    <label className="office-field"><span>Name with initials</span><input name="initialsName" defaultValue={student.initialsName} maxLength={160} required /></label>
    <label className="office-field"><span>Email address</span><input type="email" name="email" defaultValue={student.email} maxLength={254} required /></label>
    <label className="office-field"><span>Sign-in mobile number</span><input type="tel" name="mobile" defaultValue={mobile(student.mobile)} maxLength={28} required /></label>
    <div className="users-editor-actions"><button type="submit" className="button-primary" disabled={busy}>Save changes</button>
      <button type="button" className="dmt-secondary" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}
