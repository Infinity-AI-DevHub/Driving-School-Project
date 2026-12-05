'use client';

import { CalendarDays, KeyRound, Building2, CarFront, ClipboardList, LayoutDashboard, LogOut, MapPin, Tags, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { apiRequest } from '../../lib/api';
import { ProfilePhotoGate } from '../identity/profile-photo-gate';
import { DigitalId } from '../identity/digital-id';
import { instructorTitles, type InstructorTitle } from '../identity/instructor-titles';
import './operations.css';

export const staffRoleLabels = {
  owner: 'Owner',
  front_desk: 'Front-desk officer',
  main_office: 'Main office employee',
  instructor: 'Instructor',
};

export type StaffRole = keyof typeof staffRoleLabels;
export type WorkspaceAccount = { role: StaffRole; displayName: string; instructorTitle?: InstructorTitle | null };

const links = [
  { href: '/staff', label: 'Overview', Icon: LayoutDashboard },
  { href: '/staff/training', label: 'Training', Icon: CalendarDays },
  { href: '/staff/vehicles', label: 'Vehicle handover', Icon: KeyRound },
  { href: '/office/registration', label: 'Learners', Icon: ClipboardList },
  { href: '/office/fleet', label: 'Fleet', Icon: CarFront },
  { href: '/office/pricing', label: 'Pricing', Icon: Tags },
  { href: '/staff/users', label: 'Users', Icon: UsersRound },
];

export function OperationsShell({ account, title, description, tools, children }: {
  account?: WorkspaceAccount;
  title: string;
  description: string;
  tools?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const allowedLinks = account?.role === 'owner' ? links : account && account.role !== 'instructor' ? links.slice(0, -1) : links.slice(0, 3);
  const initials = account?.displayName.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('');

  const jobTitle = account?.role === 'instructor' ? instructorTitles[account.instructorTitle ?? 'instructor'] :
    account ? staffRoleLabels[account.role] : undefined;

  async function signOut() {
    setSigningOut(true);
    setError('');
    try {
      await apiRequest('/staff/logout', { method: 'POST' });
      router.replace('/login');
    } catch {
      setError('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  const workspace = (
    <div className="office-app operations-shell">
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <aside className="operations-sidebar">
        <Link href="/staff" className="operations-brand">
          <span className="operations-brand-icon"><CarFront size={23} aria-hidden="true" /></span>
          <span><strong>Ruwansiri</strong><small>DRIVING SCHOOL</small></span>
        </Link>
        <nav aria-label="Staff navigation">
          {allowedLinks.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
        {account && <div className="operations-sidebar-account">
          <span className="operations-avatar" aria-hidden="true">{initials}</span>
          <span><strong>{account.displayName}</strong><small>{jobTitle}</small></span>
        </div>}
      </aside>
      <div className="operations-body">
        <header className="operations-topbar">
          <div className="operations-topbar-inner">
            <Link href="/staff" className="operations-mobile-brand"><CarFront size={21} aria-hidden="true" /> Ruwansiri</Link>
            <span className="operations-context"><Building2 size={17} aria-hidden="true" /> Staff workspace</span>
            {account && <div className="operations-session">
              <span className="operations-role">{jobTitle}</span>
              <DigitalId kind="staff" className="operations-signout operations-digital-id" />
              <button type="button" className="operations-signout" disabled={signingOut} onClick={() => void signOut()}>
                <LogOut size={17} aria-hidden="true" /><span>Sign out</span>
              </button>
            </div>}
          </div>
        </header>
        <main id="workspace-content" className="office-main operations-main">
          <header className="operations-page-header">
            <div><h1>{title}</h1><p>{description}</p></div>
            {tools}
          </header>
          {error && <p className="staff-error" role="alert">{error}</p>}
          {children}
        </main>
      </div>
    </div>
  );
  return account ? <ProfilePhotoGate kind="staff" signOut={() => void signOut()}>{workspace}</ProfilePhotoGate> : workspace;
}

export function BranchPicker({ branches, value, onChange }: {
  branches: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="office-field operations-branch-picker">
      <span><MapPin size={15} aria-hidden="true" /> Branch</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}
