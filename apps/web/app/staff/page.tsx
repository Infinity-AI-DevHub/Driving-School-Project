import type { Metadata } from 'next';
import { StaffPortal } from '../../features/staff/staff-portal';
import '../office/registration/registration.css';

export const metadata: Metadata = { title: 'Staff portal | Ruwansiri Driving School' };

export default function StaffPage() {
  return <StaffPortal />;
}
