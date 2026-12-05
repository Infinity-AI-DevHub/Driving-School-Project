import type { Metadata } from 'next';
import { HandoverWorkspace } from '../../../features/fleet/handover-workspace';
import '../../office/registration/registration.css';

export const metadata: Metadata = { title: 'Vehicle handover | Ruwansiri Driving School' };

export default function VehicleHandoverPage() {
  return <HandoverWorkspace />;
}
