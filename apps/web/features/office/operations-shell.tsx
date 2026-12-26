'use client';

import { SchoolLogo } from '../branding/school-logo';
import { PortalPreloader } from '../loading/portal-preloader';
import { LocalText, useLocale } from '../localization/locale';

import { BookOpen, CalendarDays, KeyRound, Building2, CarFront, ClipboardList, LayoutDashboard, LogOut, MapPin, MessageSquareText, PanelLeftClose, PanelLeftOpen, Radio, ReceiptText, Settings, ShieldCheck, Tags, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { apiRequest } from '../../lib/api';
import { DigitalId } from '../identity/digital-id';
import { instructorTitles, type InstructorTitle } from '../identity/instructor-titles';
import { useSidebarPreference } from '../navigation/sidebar-preference';
import { MobileNav } from '../navigation/mobile-nav';
import { PortalBackButton } from '../navigation/portal-back';
import { AppearancePreferences } from '../settings/appearance';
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

export function OperationsShell({ account, title, description, tools, children, loading = false }: {
  account?: WorkspaceAccount;
  loading?: boolean;
  title: string;
  description: string;
  tools?: ReactNode;
  children: ReactNode;
}) {
  const { t: translateInterface } = useLocale();
  const { t } = useLocale();
  const {collapsed,toggle}=useSidebarPreference('staff');
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const baseLinks = account?.role === 'owner' || account?.role === 'main_office' ? links : account && account.role !== 'instructor' ? links.slice(0, -1) : links.slice(0, 3);
  const canCollect = account && account.role !== 'instructor';
  const roleLinks = baseLinks.flatMap((link) => canCollect && link.href === '/office/registration'
    ? [link, { href: '/office/payments', label: 'Payments', Icon: ReceiptText }] : [link]);
  const allowedLinks = [...roleLinks,
    ...(account ? [{ href: '/staff/tracking', label: account.role === 'instructor' ? 'Lesson routes' : 'GPS tracking', Icon: Radio }] : []),
    ...(account ? [{ href: '/staff/attendance', label: 'Staff attendance', Icon: ClipboardList }] : []),
    ...(account ? [{ href: '/staff/settings', label: 'Settings', Icon: Settings }] : []),
    ...(account?.role === 'owner' ? [{ href: '/staff/contact-reviews', label: 'Contact approvals', Icon: ShieldCheck }] : []),
    ...(account?.role === 'owner' ? [{ href: '/staff/learner-locations', label: 'Learner locations', Icon: MapPin }] : []),
    ...(account && ['owner','main_office','front_desk'].includes(account.role) ? [{ href: '/staff/expenses', label: 'Expenses', Icon: ReceiptText }] : []),
    ...(account?.role === 'owner' ? [{ href: '/staff/finance', label: 'Finance', Icon: ReceiptText }] : []),
    ...(account?.role === 'owner' ? [{ href: '/staff/hr', label: 'HR & payroll', Icon: UsersRound }] : []),
    ...(account?.role === 'owner' ? [{ href: '/staff/learning', label: 'Learning materials', Icon: BookOpen }] : []),
    ...(account?.role === 'owner' ? [{ href:'/staff/feedback',label:'Student feedback',Icon:MessageSquareText }] : []),
    ...(account?.role === 'owner' ? [{ href: '/staff/sms', label: 'SMS centre', Icon: MessageSquareText }] : []),
  ];
  const primary = account?.role === 'front_desk' || account?.role === 'main_office' ? ['/staff', '/office/registration', '/office/payments'] :
    account?.role === 'owner' ? ['/staff', '/office/registration', '/staff/training'] :
    ['/staff', '/staff/training', '/staff/vehicles'];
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

  if (loading || signingOut) return <PortalPreloader />;
  if (!account) return <main className="office-main">{children}</main>;

  const workspace = (
    <div className="office-app operations-shell" data-sidebar-collapsed={collapsed}>
      <a className="skip-link" href="#workspace-content"><LocalText text={"Skip to content"} /></a>
      <aside className="operations-sidebar">
        <Link href="/staff" className="operations-brand">
          <SchoolLogo className="operations-brand-icon" />
          <span><strong>Ruwansiri</strong><small><LocalText text={"DRIVING SCHOOL"} /></small></span>
        </Link>
        <button type="button" className="desktop-sidebar-toggle" aria-label={t(collapsed?'Expand sidebar':'Collapse sidebar')} title={t(collapsed?'Expand sidebar':'Collapse sidebar')} aria-expanded={!collapsed} onClick={toggle}>{collapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}<span>{t(collapsed?'Expand sidebar':'Collapse sidebar')}</span></button>
        <nav className="operations-desktop-nav" aria-label={t("Staff navigation")}>
          {allowedLinks.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} aria-label={t(label)} title={collapsed?t(label):undefined}>
              <Icon size={20} aria-hidden="true" /><span>{t(label)}</span>
            </Link>
          ))}
        </nav>
        <MobileNav destinations={allowedLinks} primary={primary} pathname={pathname} label="Staff mobile navigation"
          extra={account?.role === 'instructor' && <><DigitalId kind="staff" className="operations-signout" />
            <button type="button" disabled={signingOut} onClick={() => void signOut()}><LogOut size={17} aria-hidden="true" /><LocalText text={"Sign out"} /></button></>} />
        {account && <div className="operations-sidebar-account">
          <span className="operations-avatar" aria-hidden="true">{initials}</span>
          <span><strong>{account.displayName}</strong><small>{jobTitle && t(jobTitle)}</small></span>
        </div>}
      </aside>
      <div className="operations-body">
        <header className="operations-topbar">
          <div className="operations-topbar-inner">
            <Link href="/staff" className="operations-mobile-brand"><SchoolLogo className="operations-mobile-logo" /> Ruwansiri</Link>
            <span className="operations-context"><Building2 size={17} aria-hidden="true" /><LocalText text={"Staff workspace"} /></span>
            {account && <div className="operations-session">
              <span className="operations-role">{jobTitle && t(jobTitle)}</span>
              <DigitalId kind="staff" className="operations-signout operations-digital-id" />
              <button type="button" className="operations-signout" disabled={signingOut} onClick={() => void signOut()}>
                <LogOut size={17} aria-hidden="true" /><span><LocalText text={"Sign out"} /></span>
              </button>
            </div>}
          </div>
        </header>
        <main id="workspace-content" className="office-main operations-main">
          <PortalBackButton />
          <header className="operations-page-header">
            <div><h1>{t(title)}</h1><p>{t(description)}</p></div>
            {tools}
          </header>
          {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
          {children}
        </main>
      </div>
    </div>
  );
  return account ? <>
    <AppearancePreferences audience="staff" />
    {workspace}
  </> : workspace;
}

export function AssignedBranch({ name }: { name: string }) {
  return <div className="operations-assigned-branch"><MapPin size={17} aria-hidden="true" />
    <span><small><LocalText text={"Assigned branch"} /></small><strong>{name}</strong></span>
  </div>;
}

export function BranchPicker({ branches, value, onChange, fixed = false }: {
  branches: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  fixed?: boolean;
}) {
  if (fixed) {
    const branch = branches.find(({ id }) => id === value);
    return branch ? <AssignedBranch name={branch.name} /> : null;
  }
  return (
    <label className="office-field operations-branch-picker">
      <span><MapPin size={15} aria-hidden="true" /><LocalText text={"Branch"} /></span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}
