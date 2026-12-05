import type { Metadata } from 'next';
import { RegistrationWorkspace } from '../../../features/office/registration-workspace';
import './registration.css';

export const metadata: Metadata = { title: 'Trainee registration | Ruwansiri Driving School' };

export default function RegistrationPage() {
  return <RegistrationWorkspace />;
}
