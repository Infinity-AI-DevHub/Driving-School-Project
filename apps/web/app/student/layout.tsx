import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { StudentPortal } from '../../features/student/student-portal';
import '../office/registration/registration.css';

export const metadata: Metadata = { title: 'Student portal | Ruwansiri Driving School' };

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <>{children}<StudentPortal /></>;
}
