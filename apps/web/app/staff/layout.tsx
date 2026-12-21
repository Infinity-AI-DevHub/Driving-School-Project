import type { ReactNode } from 'react';
import { StaffProfileGate } from '../../features/identity/staff-profile-gate';

export default function StaffLayout({ children }: { children: ReactNode }) {
  return <StaffProfileGate>{children}</StaffProfileGate>;
}
