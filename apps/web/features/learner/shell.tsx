'use client';

import { Bell, BookOpen, CalendarDays, CarFront, ChartNoAxesColumnIncreasing, House, LogOut, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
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
  const pathname = usePathname();
  const notifications = useRef<HTMLDialogElement>(null);
  const [unread, setUnread] = useState(true);
  const home = student ? '/student' : '/';
  const profile = student ? '/student/profile' : '/profile';
  const initials = student ? student.name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('') : learner.initials;
  const links = student ? navigation
    .filter(({ href }) => student.mode === 'passed' ? href !== '/theory' : href !== '/lessons')
    .map((item) => ({ ...item, href: item.href === '/' ? home : `/student${item.href}` })) : navigation;
  const currentPage = links.find(({ href }) => href === pathname)?.label ?? 'Learner portal';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#content">Skip to content</a>
      <aside className="sidebar">
        <Link className="brand" href={home}>
          <span className="brand-icon"><CarFront size={22} /></span>
          <span><strong>Ruwansiri</strong><small>DRIVING SCHOOL</small></span>
        </Link>
        <nav className="primary-nav" aria-label="Learner navigation">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <Link className="sidebar-account" href={profile}>
          <span className="avatar">{initials}</span>
          <span><strong>{student?.name ?? learner.name}</strong><small>Learner account</small></span>
        </Link>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="location"><span>Learner portal</span><span className="breadcrumb-divider">/</span><strong>{currentPage}</strong></div>
            <Link className="brand mobile-brand" href={home}>
              <span className="brand-icon"><CarFront size={19} /></span>
              <span><strong>Ruwansiri</strong><small>DRIVING SCHOOL</small></span>
            </Link>
            <div className="header-actions">
              {student ? <button type="button" className="icon-button" aria-label="Sign out" disabled={student.busy} onClick={student.signOut}><LogOut size={19} /></button> : <>
              <span className="demo-label">Demo</span>
              <button className="icon-button notifications-button" type="button" aria-label={unread ? 'Notifications, 1 unread' : 'Notifications'} onClick={() => {
                notifications.current?.showModal();
                setUnread(false);
              }}>
                <Bell size={20} />{unread && <span className="unread-dot" />}
              </button>
              </>}
              <Link href={profile} className="avatar header-avatar" aria-label="Open profile">{initials}</Link>
            </div>
          </div>
        </header>
        <main id="content" className="page-content">{children}</main>
      </div>
      {!student && <dialog ref={notifications} className="learner-dialog" aria-labelledby="notifications-title">
        <div className="dialog-heading">
          <h2 id="notifications-title">Notifications</h2>
          <form method="dialog"><button className="icon-button" aria-label="Close notifications"><X size={20} /></button></form>
        </div>
        <div className="notification">
          <span className="tile-icon purple"><CalendarDays size={20} /></span>
          <div><strong>Upcoming driving lesson</strong><p>{lessons[0].date} at {lessons[0].time}</p></div>
        </div>
        <Link href="/lessons" className="text-link" onClick={() => notifications.current?.close()}>Open lesson schedule</Link>
      </dialog>}
    </div>
  );
}
