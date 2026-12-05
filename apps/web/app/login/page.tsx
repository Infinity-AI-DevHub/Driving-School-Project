import type { Metadata } from 'next';
import { Login } from '../../features/student/login';
import './login.css';

export const metadata: Metadata = { title: 'Sign in | Ruwansiri Driving School' };

export default function LoginPage() {
  return <Login />;
}
