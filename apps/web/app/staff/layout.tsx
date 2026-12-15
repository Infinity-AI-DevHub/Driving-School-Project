import type { ReactNode } from 'react';
import { StaffAttendanceGate } from '../../features/attendance/staff-attendance-gate';

export default function StaffLayout({ children }: { children: ReactNode }) {
  return <StaffAttendanceGate>{children}</StaffAttendanceGate>;
}
