import type { Metadata } from 'next';
import { Login } from '../../features/student/login';
import './login.css';

export const metadata: Metadata = { title: 'Sign in | Ruwansiri Driving School' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams;
  return <Login sessionEnded={reason === 'session-ended'} />;
}
