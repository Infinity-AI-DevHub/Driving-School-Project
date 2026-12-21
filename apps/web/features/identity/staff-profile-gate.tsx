'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { apiRequest } from '../../lib/api';
import { ProfilePhotoGate } from './profile-photo-gate';

export function StaffProfileGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  return <ProfilePhotoGate kind="staff" signOut={() => {
    void apiRequest('/staff/logout', { method: 'POST' }).finally(() => router.replace('/login'));
  }}>{children}</ProfilePhotoGate>;
}
