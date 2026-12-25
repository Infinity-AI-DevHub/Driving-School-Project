'use client';

import { SchoolLogo } from '../branding/school-logo';
import { LocalText, useLocale } from '../localization/locale';

import { Bell, BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, House, LogOut, MessageSquareText, PanelLeftClose, PanelLeftOpen, Settings, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { useSidebarPreference } from '../navigation/sidebar-preference';
import { MobileNav } from '../navigation/mobile-nav';
import { PortalBackButton } from '../navigation/portal-back';
import { learner, lessons } from './demo';

const navigation = [
  { href: '/', label: 'Home', icon: House },
  { href: '/lessons', label: 'Lessons', icon: CalendarDays },
  { href: '/theory', label: 'Theory', icon: BookOpen },
  { href: '/progress', label: 'Progress', icon: ChartNoAxesColumnIncreasing },
  { href: '/profile', label: 'Profile', icon: UserRound },
];

export function LearnerShell({ children, student }: {
  children: ReactNode;
  student?: { name: string; mode: 'study' | 'awaiting_retest' | 'passed'; signOut: () => void; busy: boolean };
}) {
  const { t: translateInterface } = useLocale();
  const { t } = useLocale();
  const {collapsed,toggle}=useSidebarPreference('student');
  const pathname = usePathname();
  const notifications = useRef<HTMLDialogElement>(null);
  const [unread, setUnread] = useState(true);
  const home = student ? '/student' : '/';
  const profile = student ? '/student/profile' : '/profile';
  const initials = student ? student.name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('') : learner.initials;
  const links = student ? navigation
    .filter(({ href }) => student.mode === 'passed' ? href !== '/theory' : href !== '/lessons')
    .map((item) => ({ ...item, href: item.href === '/' ? home : `/student${item.href}` }))
    .concat([{ href:'/student/feedback',label:'Feedback & support',icon:MessageSquareText },{ href: '/student/settings', label: 'Settings', icon: Settings }]) : navigation;
  const currentPage = links.find(({ href }) => href === pathname)?.label ?? 'Learner portal';

  return (
    <div className="app-shell" data-sidebar-collapsed={collapsed}>
      <a className="skip-link" href="#content"><LocalText text={"Skip to content"} /></a>
      <aside className="sidebar">
        <Link className="brand" href={home}>
          <SchoolLogo className="brand-icon" />
          <span><strong>Ruwansiri</strong><small><LocalText text={"DRIVING SCHOOL"} /></small></span>
        </Link>
        <button type="button" className="desktop-sidebar-toggle" aria-label={t(collapsed?'Expand sidebar':'Collapse sidebar')} title={t(collapsed?'Expand sidebar':'Collapse sidebar')} aria-expanded={!collapsed} onClick={toggle}>{collapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}<span>{t(collapsed?'Expand sidebar':'Collapse sidebar')}</span></button>
        <nav className="primary-nav" aria-label={translateInterface("Learner navigation")}>
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} aria-label={t(label)} title={collapsed?t(label):undefined}>
              <Icon size={20} aria-hidden="true" /><span>{t(label)}</span>
            </Link>
          ))}
        </nav>
        <MobileNav destinations={links.map(({ icon: Icon, ...item }) => ({ ...item, Icon }))}
          primary={[home, student ? student.mode === 'passed' ? '/student/lessons' : '/student/theory' : '/lessons', student ? '/student/progress' : '/progress']}
          pathname={pathname} label="Learner mobile navigation" />
        <Link className="sidebar-account" href={profile}>
          <span className="avatar">{initials}</span>
          <span><strong>{student?.name ?? learner.name}</strong><small><LocalText text={"Learner account"} /></small></span>
        </Link>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="location"><span><LocalText text={"Learner portal"} /></span><span className="breadcrumb-divider">/</span><strong>{currentPage}</strong></div>
            <Link className="brand mobile-brand" href={home}>
              <SchoolLogo className="brand-icon" />
              <span><strong>Ruwansiri</strong><small><LocalText text={"DRIVING SCHOOL"} /></small></span>
            </Link>
            <div className="header-actions">
              {student ? <button type="button" className="icon-button" aria-label={t("Sign out")} disabled={student.busy} onClick={student.signOut}><LogOut size={19} /></button> : <>
              <span className="demo-label"><LocalText text={"Demo"} /></span>
              <button className="icon-button notifications-button" type="button" aria-label={unread ? 'Notifications, 1 unread' : 'Notifications'} onClick={() => {
                notifications.current?.showModal();
                setUnread(false);
              }}>
                <Bell size={20} />{unread && <span className="unread-dot" />}
              </button>
              </>}
              <Link href={profile} className="avatar header-avatar" aria-label={translateInterface("Open profile")}>{initials}</Link>
            </div>
          </div>
        </header>
        <main id="content" className="page-content"><PortalBackButton />{children}</main>
      </div>
      {!student && <dialog ref={notifications} className="learner-dialog" aria-labelledby="notifications-title">
        <div className="dialog-heading">
          <h2 id="notifications-title"><LocalText text={"Notifications"} /></h2>
          <form method="dialog"><button className="icon-button" aria-label={translateInterface("Close notifications")}><X size={20} /></button></form>
        </div>
        <div className="notification">
          <span className="tile-icon purple"><CalendarDays size={20} /></span>
          <div><strong><LocalText text={"Upcoming driving lesson"} /></strong><p>{lessons[0].date} <LocalText text={"at"} /> {lessons[0].time}</p></div>
        </div>
        <Link href="/lessons" className="text-link" onClick={() => notifications.current?.close()}><LocalText text={"Open lesson schedule"} /></Link>
      </dialog>}
    </div>
  );
}
