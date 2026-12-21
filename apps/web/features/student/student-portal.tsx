'use client';

import { LocalText, useLocale } from '../localization/locale';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { Dashboard } from '../learner/dashboard';
import { PortalPreloader } from '../loading/portal-preloader';
import { ProfilePhotoGate } from '../identity/profile-photo-gate';
import { LearnerShell } from '../learner/shell';
import { StudentFeedback } from '../feedback/feedback-workspace';
import { LearningUi } from './learning/learning-ui';
import { AppearancePreferences } from '../settings/appearance';
import { SettingsPanel } from '../settings/settings-panel';
import { StudentAccount, StudentLessons, StudentProgress } from './sections';
import type { StudentProfile } from './student-data';

export function StudentPortal() {
  const router = useRouter();
  return <ProfilePhotoGate kind="student" signOut={() => {
    void apiRequest('/student/logout', { method: 'POST' }).finally(() => router.replace('/login'));
  }}><StudentWorkspace /></ProfilePhotoGate>;
}

function StudentWorkspace() {
  const { t: translateInterface } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback((signal?: AbortSignal) => {
    void apiRequest<StudentProfile>('/student/me', undefined, signal)
      .then((record) => { if (!signal?.aborted) { setProfile(record); setError(''); } })
      .catch((error: Error) => {
        if (signal?.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          setProfile(null);
        } else setError(error.message);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh(controller.signal);
    }, 10000);
    const refreshOnReturn = () => refresh(controller.signal);
    window.addEventListener('focus',refreshOnReturn);
    window.addEventListener('online',refreshOnReturn);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener('focus',refreshOnReturn); window.removeEventListener('online',refreshOnReturn); };
  }, [refresh, pathname]);

  const refreshAccess = useCallback(() => refresh(), [refresh]);

  useEffect(() => {
    if (profile?.learning.mode === 'passed' && pathname === '/student/theory') router.replace('/student/lessons');
  }, [profile?.learning.mode, pathname, router]);

  async function signOut() {
    setBusy(true);
    setError('');
    try {
      await apiRequest('/student/logout', { method: 'POST' });
      setProfile(null);
      router.replace('/login');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign-out failed.');
      setBusy(false);
    }
  }

  if (busy || (!profile && !error) || (profile?.learning.mode === 'passed' && pathname === '/student/theory')) return <PortalPreloader />;
  if (!profile) return (
    <main className="office-main">
      {error ? <p className="staff-error" role="alert">{translateInterface(error)} <Link href="/login"><LocalText text={"Return to sign in"} /></Link></p> : null}
    </main>
  );

  const section = pathname.split('/')[2];
  return <>
    <AppearancePreferences audience="student" />
    <LearnerShell student={{ name: profile.name, busy, mode: profile.learning.mode, signOut: () => void signOut() }}>
        {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
        {section === 'settings' ? <><div className="operations-page-header"><h1><LocalText text={"Settings"} /></h1></div>
          <SettingsPanel audience="student" onName={(name) => setProfile({ ...profile, name })} /></> :
          section === 'lessons' ? <StudentLessons student={profile} /> :
          section === 'theory' ? (profile.learning.mode === 'passed' ? <StudentLessons student={profile} /> :
            <LearningUi student={profile} refreshAccess={refreshAccess} />) :
          section === 'feedback' ? <StudentFeedback /> :
          section === 'progress' ? <StudentProgress student={profile} /> :
          section === 'profile' ? <StudentAccount student={profile} /> : <Dashboard student={profile} />}
    </LearnerShell>
  </>;
}
