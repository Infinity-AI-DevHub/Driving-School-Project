import type { Metadata } from 'next';
import { PaymentDesk } from '../../../features/office/payment-desk';

export const metadata: Metadata = { title: 'Payment desk | Ruwansiri Driving School' };

export default function PaymentsPage() {
  return <PaymentDesk />;
}
