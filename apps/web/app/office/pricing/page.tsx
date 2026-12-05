import type { Metadata } from 'next';
import { PricingWorkspace } from '../../../features/pricing/pricing-workspace';
import '../registration/registration.css';
import './pricing.css';

export const metadata: Metadata = { title: 'Pricing catalogue | Ruwansiri Driving School' };

export default function PricingPage() {
  return <PricingWorkspace />;
}
