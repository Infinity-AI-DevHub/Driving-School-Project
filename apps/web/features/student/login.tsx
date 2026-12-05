'use client';

import { ArrowRight, CarFront, CircleAlert, Eye, EyeOff, KeyRound, UserRound } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';

export function Login() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    const identifier = String(data.get('identifier') ?? '').trim();
    const password = data.get('password');
    const staff = identifier.includes('@');
    try {
      await apiRequest(staff ? '/staff/login' : '/student/login', {
        body: staff ? { email: identifier, password } : { mobile: identifier, password },
      });
      router.replace(staff ? '/staff' : '/student/theory');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign-in failed.');
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <div className="login-panel">
        <div className="login-art">
          <Link href="/" className="login-brand" aria-label="Ruwansiri Driving School home">
            <span className="login-brand-icon"><CarFront size={23} aria-hidden="true" /></span>
            <span><strong>Ruwansiri</strong><small>Driving School</small></span>
          </Link>
          <Image className="login-car" src="/learner-car.webp" alt="" width={900} height={467}
            sizes="(max-width: 740px) 205px, 500px" preload />
          <p className="login-art-caption">Student &amp; staff portal</p>
        </div>

        <div className="login-content">
          <div className="login-heading">
            <h1>Sign in</h1>
            <p>Use your staff email or registered student mobile number.</p>
          </div>
          <form className="login-form" method="post" onSubmit={signIn} aria-busy={busy}>
            {error && <p className="login-error" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
            <div className="login-field">
              <label htmlFor="login-identifier">Email or mobile number</label>
              <div className="login-input">
                <UserRound size={19} aria-hidden="true" />
                <input id="login-identifier" name="identifier" autoComplete="username" autoCapitalize="none"
                  spellCheck={false} placeholder="Enter email or mobile number" required maxLength={254} />
              </div>
            </div>
            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <div className="login-input">
                <KeyRound size={19} aria-hidden="true" />
                <input id="login-password" name="password" type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password" placeholder="Enter password" required maxLength={128} />
                <button type="button" className="login-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button type="submit" className="button-primary login-submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={19} aria-hidden="true" />
            </button>
          </form>
          <p className="login-help">Need help signing in? Contact your branch.</p>
        </div>
      </div>
    </main>
  );
}
