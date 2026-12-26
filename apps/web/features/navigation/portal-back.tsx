'use client';

import { ArrowLeft } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LocalText } from '../localization/locale';

type NavigationEntry = { index: number; url: string | null };
type BrowserNavigation = { currentEntry: NavigationEntry | null; entries: () => NavigationEntry[] };
const previousKey = '__ruwansiriPortalPrevious';
const scrollKey = '__ruwansiriPortalScroll';

function portal(path: string) {
  if (path === '/staff' || path.startsWith('/staff/') || path.startsWith('/office/')) return '/staff';
  if (path === '/student' || path.startsWith('/student/')) return '/student';
  if (['/', '/lessons', '/theory', '/progress', '/profile'].includes(path)) return '/';
}

function samePortal(candidate:string|null|undefined,current:URL) {
  if (!candidate) return false;
  const url = new URL(candidate,current);
  return url.origin===current.origin && portal(url.pathname)===portal(current.pathname) && url.href!==current.href;
}

export function PortalHistory() {
  useEffect(() => {
    const history = window.history;
    const push = history.pushState;
    const replace = history.replaceState;
    const nativeRestoration = history.scrollRestoration;
    history.scrollRestoration='manual';
    let timer=0;
    let restoreFrame=0;
    let restoring=false;

    const rememberScroll = () => {
      if (restoring || !portal(window.location.pathname)) return;
      replace.call(history,{...history.state,[scrollKey]:window.scrollY},'');
    };
    const scroll = () => {
      if (restoring) return;
      window.clearTimeout(timer);
      timer=window.setTimeout(rememberScroll,100);
    };
    const cancelRestore = () => {
      window.cancelAnimationFrame(restoreFrame);
      restoring=false;
    };
    const restore = () => {
      window.clearTimeout(timer);
      cancelRestore();
      const target=history.state?.[scrollKey];
      if (!portal(window.location.pathname) || typeof target!=='number') return;
      restoring=true;
      const deadline=performance.now()+3000;
      const started=performance.now();
      function apply() {
        window.scrollTo({top:target,behavior:'instant'});
        if (performance.now()>deadline || (performance.now()-started>350 && Math.abs(window.scrollY-target)<2)) cancelRestore();
        else restoreFrame=window.requestAnimationFrame(apply);
      }
      restoreFrame=window.requestAnimationFrame(apply);
    };

    // Store the immediate predecessor on the real browser entry so it survives refresh and popstate.
    const pushState:History['pushState'] = function(data,title,destination) {
      const current = new URL(window.location.href);
      const next = new URL(destination ?? current.href,current);
      window.clearTimeout(timer);
      cancelRestore();
      rememberScroll();
      const previous = portal(current.pathname) && samePortal(next.href,current) ? current.href : null;
      return push.call(history,{...data,[previousKey]:previous,[scrollKey]:null},title,destination);
    };
    const replaceState:History['replaceState'] = function(data,title,destination) {
      const current = new URL(window.location.href);
      const next = new URL(destination ?? current.href,current);
      const previous = history.state?.[previousKey];
      const keep = next.origin===current.origin && portal(next.pathname)===portal(current.pathname);
      return replace.call(history,{...data,[previousKey]:keep && samePortal(previous,next) ? previous : null,[scrollKey]:next.href===current.href ? data?.[scrollKey] ?? history.state?.[scrollKey] ?? null : null},title,destination);
    };
    history.pushState = pushState;
    history.replaceState = replaceState;
    window.addEventListener('scroll',scroll,{passive:true});
    window.addEventListener('popstate',restore);
    window.addEventListener('wheel',cancelRestore,{passive:true});
    window.addEventListener('touchstart',cancelRestore,{passive:true});
    return () => {
      window.clearTimeout(timer);
      cancelRestore();
      window.removeEventListener('scroll',scroll);
      window.removeEventListener('popstate',restore);
      window.removeEventListener('wheel',cancelRestore);
      window.removeEventListener('touchstart',cancelRestore);
      history.scrollRestoration=nativeRestoration;
      if (history.pushState===pushState) history.pushState=push;
      if (history.replaceState===replaceState) history.replaceState=replace;
    };
  }, []);
  return null;
}

export function PortalBackButton() {
  const pathname = usePathname();
  const router = useRouter();
  const home = portal(pathname);
  if (!home || pathname === home) return null;

  function goBack() {
    if (!window.dispatchEvent(new Event('ruwansiri:portal-back',{cancelable:true}))) return;
    const navigation = (window as Window & { navigation?: BrowserNavigation }).navigation;
    const index = navigation?.currentEntry?.index;
    const previous = index !== undefined && index >= 0
      ? navigation?.entries().find(entry => entry.index===index-1)?.url
      : window.history.state?.[previousKey];
    if (samePortal(previous,new URL(window.location.href))) {
      window.history.replaceState({...window.history.state,[scrollKey]:window.scrollY},'');
      router.back();
      return;
    }
    router.replace(pathname === '/staff/training/curriculum' ? '/staff/training' : home ?? '/');
  }

  return <button type="button" className="portal-back-button" onClick={goBack}>
    <ArrowLeft size={18} aria-hidden="true" /><LocalText text="Back" />
  </button>;
}
