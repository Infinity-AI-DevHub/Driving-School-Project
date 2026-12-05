import type { Metadata } from 'next';
import { FleetWorkspace } from '../../../features/fleet/fleet-workspace';
import '../registration/registration.css';
import './fleet.css';

export const metadata: Metadata = { title: 'Fleet | Ruwansiri Driving School' };

export default function FleetPage() {
  return <FleetWorkspace />;
}
