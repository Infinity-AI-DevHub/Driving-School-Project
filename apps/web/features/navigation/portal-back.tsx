'use client';

import { ArrowLeft } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LocalText } from '../localization/locale';

type NavigationEntry = { index: number; url: string | null };
type BrowserNavigation = { currentEntry: NavigationEntry | null; entries: () => NavigationEntry[] };

function portal(path: string) {
  if (path === '/staff' || path.startsWith('/staff/') || path.startsWith('/office/')) return '/staff';
  if (path === '/student' || path.startsWith('/student/')) return '/student';
  if (['/', '/lessons', '/theory', '/progress', '/profile'].includes(path)) return '/';
}

const portalPaths: string[] = [];

export function PortalHistory() {
  const pathname = usePathname();
  useEffect(() => {
    const home = portal(pathname);
    const current = pathname + window.location.search;
    const last = portalPaths.at(-1);
    if (!home || (last && portal(new URL(last, window.location.origin).pathname) !== home)) portalPaths.length = 0;
    if (!home) return;
    const existing = portalPaths.lastIndexOf(current);
    if (existing !== -1) portalPaths.splice(existing + 1);
    else portalPaths.push(current);
  }, [pathname]);
  return null;
}

export function PortalBackButton() {
  const pathname = usePathname();
  const router = useRouter();
  const home = portal(pathname);
  if (!home || pathname === home) return null;

  function goBack() {
    const navigation = (window as Window & { navigation?: BrowserNavigation }).navigation;
    const index = navigation?.currentEntry?.index;
    const previous = index === undefined ? null : navigation?.entries().find(entry => entry.index === index - 1)?.url;
    const referrer = previous ?? (!navigation && window.history.length > 1 ? document.referrer : '');
    if (referrer) {
      const url = new URL(referrer, window.location.origin);
      if (url.origin === window.location.origin && portal(url.pathname) === home && url.href !== window.location.href) {
        router.back();
        return;
      }
    }
    if (!navigation && portalPaths.length > 1) {
      portalPaths.pop();
      router.replace(portalPaths.at(-1) ?? home ?? '/');
      return;
    }
    const parent = pathname === '/staff/training/curriculum' ? '/staff/training' : home;
    router.replace(parent ?? '/');
  }

  return <button type="button" className="portal-back-button" onClick={goBack}>
    <ArrowLeft size={18} aria-hidden="true" /><LocalText text="Back" />
  </button>;
}
