'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Clock3 } from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { ProfilePhotoGate } from '../identity/profile-photo-gate';
import { DigitalId } from '../identity/digital-id';
import { LocalText } from '../localization/locale';
import './attendance.css';

export function StaffAttendanceGate({ children }: { children: ReactNode }) {
  const router=useRouter();
  return <ProfilePhotoGate kind="staff" signOut={()=>{void apiRequest('/staff/logout',{method:'POST'}).finally(()=>router.replace('/login'));}}><AttendanceCheck>{children}</AttendanceCheck></ProfilePhotoGate>;
}

function AttendanceCheck({children}:{children:ReactNode}) {
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'working' | 'locked' | 'error'>('loading');
  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    async function refresh() {
      if (checking) return;
      checking = true;
      try {
        const { working } = await apiRequest<{ working: boolean }>('/attendance/status', undefined, controller.signal);
        if (!controller.signal.aborted) setState(working ? 'working' : 'locked');
      } catch (error) {
        if (!controller.signal.aborted) setState(error instanceof ApiError && error.status === 401 ? 'loading' : 'error');
      } finally {
        checking = false;
      }
    }
    void refresh();
    const interval = window.setInterval(() => { if (!document.hidden) void refresh(); },5000);
    window.addEventListener('focus',refresh);
    window.addEventListener('online',refresh);
    return () => { controller.abort(); window.clearInterval(interval); window.removeEventListener('focus',refresh); window.removeEventListener('online',refresh); };
  }, []);

  if (state === 'working') return children;
  return <main className="attendance-screen">
    <section className="card attendance-card">
      <Clock3 size={28} aria-hidden="true" />
      <h1><LocalText text={state === 'locked' ? 'Check in to start work' : 'Staff attendance'} /></h1>
      {state === 'locked' && <>
        <p><LocalText text="Scan your employee ID at the branch attendance phone. This page unlocks automatically once you check in." /></p>
        <DigitalId kind="staff" label="Show employee ID" className="button-primary" />
        <button type="button" className="dmt-secondary" onClick={() => {
          void apiRequest('/staff/logout',{ method:'POST' }).then(() => router.replace('/login')).catch(() => setState('error'));
        }}><LocalText text="Sign out" /></button>
      </>}
      {state === 'loading' && <p role="status"><LocalText text="Checking attendance…" /></p>}
      {state === 'error' && <p role="alert"><LocalText text="Attendance status is unavailable. Retrying…" /></p>}
    </section>
  </main>;
}
