import type { Metadata } from 'next';
import { StaffTraining } from '../../../features/training/staff-training';
import '../../office/registration/registration.css';

export const metadata: Metadata = { title: 'Practical training | Ruwansiri Driving School' };

export default function TrainingPage() {
  return <StaffTraining />;
}
