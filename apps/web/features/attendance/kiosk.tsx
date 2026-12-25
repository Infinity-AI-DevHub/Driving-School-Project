'use client';

import { SchoolLogo } from '../branding/school-logo';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Check, Globe2, IdCard, LogIn, LogOut, MapPin, ScanLine, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { languages, LocalText, useLocale, type Language } from '../localization/locale';
import { AttendanceScanner } from '../training/attendance-scanner';
import './attendance.css';
import { PortalPreloader } from '../loading/portal-preloader';

const timeZone = 'Asia/Colombo';

function KioskClock() {
  const { language } = useLocale();
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    const refresh = () => setNow(new Date());
    refresh();
    const interval = window.setInterval(refresh,1000);
    return () => window.clearInterval(interval);
  }, []);
  const locale = `${language}-LK`;
  const time = now && new Intl.DateTimeFormat(locale,{ hour:'2-digit',minute:'2-digit',timeZone }).formatToParts(now);
  return <div className="kiosk-clock">
    <span>{now ? new Intl.DateTimeFormat(locale,{ weekday:'long',day:'numeric',month:'long',timeZone }).format(now) : ' '}</span>
    <time dateTime={now?.toISOString()}>{time?.filter(({type}) => ['hour','minute'].includes(type)).map(({ value }) => value).join(':') ?? '—:—'}
      <small>{time?.find(({type}) => type==='dayPeriod')?.value}</small>
    </time>
  </div>;
}
type Punch = { name: string; action: 'in' | 'out'; at: string; duplicate: boolean };

export function AttendanceKiosk() {
  const { t, language, setLanguage } = useLocale();
  const router = useRouter();
  const [branch, setBranch] = useState<string>();
  const [attempt,setAttempt] = useState(0);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [action, setAction] = useState<'in' | 'out'>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Punch>();
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    let loaded = false;
    async function refresh() {
      if (checking || controller.signal.aborted) return;
      checking = true;
      try {
        const { branchName } = await apiRequest<{ branchName: string }>('/attendance/kiosk', undefined, controller.signal);
        if (controller.signal.aborted) return;
        setBranch(branchName);
        if (!loaded) setError('');
        loaded = true;
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401) setUnauthenticated(true);
        if (!loaded) setError(failure instanceof Error ? failure.message : 'The service is temporarily unavailable.');
      } finally {
        checking = false;
      }
    }
    void refresh();
    const interval = window.setInterval(() => { if (!document.hidden) void refresh(); }, 10_000);
    window.addEventListener('focus',refresh);
    window.addEventListener('online',refresh);
    return () => { controller.abort(); window.clearInterval(interval); window.removeEventListener('focus',refresh); window.removeEventListener('online',refresh); };
  }, [attempt]);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(undefined),4500);
    return () => window.clearTimeout(timer);
  }, [result]);

  const receive = useCallback((qr: string) => {
    if (!action || inFlight.current) return;
    setAction(undefined);
    if (!/^ruwansiri:employee:[a-f0-9]{48}$/.test(qr)) {
      setError('Use your employee ID on this phone.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    void apiRequest<Punch>('/attendance/punch', { body:{ qr, action } }).then(setResult)
      .catch((failure: Error) => {
        setUnauthenticated(failure instanceof ApiError && failure.status === 401);
        setError(failure.message);
      }).finally(() => { inFlight.current = false; setBusy(false); });
  }, [action]);

  async function signOut() {
    try {
      await apiRequest('/attendance/logout', { method:'POST' });
      router.replace('/login');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not sign out. Please try again.');
    }
  }

  const time = new Intl.DateTimeFormat(`${language}-LK`, { timeZone, hour:'numeric',minute:'2-digit' });

  if (!branch && !error && !unauthenticated) return <PortalPreloader />;
  return <main className="kiosk-shell">
    <div className="kiosk-container">
      <header className="kiosk-header">
        <div className="kiosk-brand">
          <SchoolLogo className="kiosk-logo" />
          <div><strong>Ruwansiri</strong><span><LocalText text="Driving School" /></span></div>
        </div>
        <label className="kiosk-language">
          <Globe2 size={17} aria-hidden="true" />
          <select aria-label={t('Interface language')} value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
            {Object.entries(languages).map(([code,label]) => <option key={code} value={code} lang={code}>{label}</option>)}
          </select>
        </label>
      </header>

      <section className="kiosk-hero">
        <div className="kiosk-hero-copy">
          {branch && <p className="kiosk-branch"><MapPin size={15} aria-hidden="true" />{branch}</p>}
          <h1><LocalText text="Staff attendance" /></h1>
        </div>
        <KioskClock />
      </section>

      <section className="kiosk-workspace" aria-busy={busy}>
        {error && <div role="alert" className="kiosk-alert"><TriangleAlert size={20} aria-hidden="true" /><p>{t(error)}</p></div>}
        {unauthenticated ? <Link className="kiosk-primary" href="/login"><LogIn size={19} aria-hidden="true" /><LocalText text="Sign in" /></Link> :
          !branch ? error ?
            <button type="button" className="kiosk-secondary" onClick={() => { setError(''); setAttempt(attempt+1); }}><LocalText text="Try again" /></button> :
            <p className="kiosk-saving" role="status"><i aria-hidden="true" /><LocalText text="Checking attendance…" /></p> :
          result ? <div className="kiosk-result kiosk-enter" data-action={result.action}>
            <div className="kiosk-result-copy" role="status">
              <span className="kiosk-result-icon"><Check size={36} strokeWidth={2.6} aria-hidden="true" /></span>
              <h2>{t(result.duplicate ? 'Already checked in' : result.action === 'in' ? 'Checked in' : 'Checked out')} · {time.format(new Date(result.at))}</h2>
              <p>{result.name}</p>
            </div>
            <button type="button" className="kiosk-secondary" onClick={() => setResult(undefined)}><LocalText text="Done" /></button>
            <div className="kiosk-result-timer" aria-hidden="true" />
          </div> : action ? <div className="kiosk-scanner kiosk-enter" data-action={action}>
            <h2><ScanLine size={24} aria-hidden="true" /> <LocalText text={action === 'in' ? 'Scan to check in' : 'Scan to check out'} /></h2>
            <AttendanceScanner framed onCode={receive} prompt="Hold your employee ID QR in front of the camera." />
            <button type="button" className="kiosk-secondary" onClick={() => setAction(undefined)}>
              <ArrowLeft size={18} aria-hidden="true" /><LocalText text="Cancel" />
            </button>
          </div> : busy ? <p className="kiosk-saving kiosk-enter" role="status"><i aria-hidden="true" /><LocalText text="Recording attendance…" /></p> :
            <div className="kiosk-choices kiosk-enter">
              <div className="kiosk-choice-grid">
                {([{ mode:'in', name:'Check in', detail:'Start your shift', Icon:LogIn },
                  { mode:'out', name:'Check out', detail:'End your shift', Icon:LogOut }] as const)
                  .map(({ mode,name,detail,Icon }) => <button key={mode} type="button" className="kiosk-choice" data-action={mode}
                    aria-label={t(name)} onClick={() => { setError(''); setAction(mode); }}>
                    <span className="kiosk-choice-top"><span className="kiosk-choice-icon"><Icon size={25} aria-hidden="true" /></span>
                      <ArrowUpRight size={19} aria-hidden="true" /></span>
                    <strong>{t(name)}</strong>
                    <span className="kiosk-choice-detail">{t(detail)}</span>
                  </button>)}
              </div>
              <p className="kiosk-id-tip"><IdCard size={19} aria-hidden="true" /><LocalText text="Use your digital or printed employee ID." /></p>
            </div>}
      </section>
      {branch && !unauthenticated && !action && !busy && !result && <footer className="kiosk-footer">
        <button type="button" onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" /><LocalText text="Sign out" /></button>
      </footer>}
    </div>
  </main>;
}
