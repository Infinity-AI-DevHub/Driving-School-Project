import type { Metadata } from 'next';
import { UserManagement } from '../../../features/staff/user-management';
import '../../office/registration/registration.css';

export const metadata: Metadata = { title: 'User Management | Ruwansiri Driving School' };

export default function UsersPage() {
  return <UserManagement />;
}
