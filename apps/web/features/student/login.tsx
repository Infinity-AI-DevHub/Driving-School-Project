'use client';

import { PasswordRecovery } from './password-recovery';
import { SchoolLogo } from '../branding/school-logo';
import { LocalText, useLocale, languages, type Language } from '../localization/locale';

import { ArrowRight, CircleAlert, Eye, EyeOff, KeyRound, UserRound } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { PortalPreloader } from '../loading/portal-preloader';
import { apiRequest } from '../../lib/api';

const demoLogin = process.env.NEXT_PUBLIC_DEMO_LOGIN_ENABLED === 'true';

export function Login({ sessionEnded = false }: { sessionEnded?: boolean }) {
  const { t: translateInterface } = useLocale();
  const { t, language, setLanguage } = useLocale();
  const router = useRouter();
  const [recovering,setRecovering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [firstPassword,setFirstPassword] = useState<"student"|"staff"|false>(false);
  const [otp,setOtp] = useState<{challenge:string;expiresIn:number;resendAfter:number}>();
  const [resendAt,setResendAt] = useState(0);
  const [seconds,setSeconds] = useState(0);
  const [expiresAt,setExpiresAt] = useState(0);
  const [codeSeconds,setCodeSeconds] = useState(0);
  const [navigating,setNavigating] = useState(false);

  useEffect(() => {
    if (!otp) return;
    const update = () => {
      setSeconds(Math.max(0,Math.ceil((resendAt-Date.now())/1000)));
      setCodeSeconds(Math.max(0,Math.ceil((expiresAt-Date.now())/1000)));
    };
    const interval = window.setInterval(update,250);
    return () => window.clearInterval(interval);
  }, [otp,resendAt,expiresAt]);

  function acceptChallenge(challenge:NonNullable<typeof otp>) {
    setOtp(challenge);
    const wait = challenge.resendAfter ?? 60;
    setResendAt(Date.now()+wait*1000);
    setSeconds(wait);
    setExpiresAt(Date.now()+challenge.expiresIn*1000);
    setCodeSeconds(challenge.expiresIn);
  }
  const [notice,setNotice] = useState(sessionEnded ? 'Please sign in to continue. Your session may have ended.' : '');
  const [showPassword, setShowPassword] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const data = new FormData(event.currentTarget);
    const identifier = String(data.get('identifier') ?? '').trim();
    const password = data.get('password');
    const kiosk = identifier.toLowerCase() === 'attendance' || identifier.toLowerCase().startsWith('attendance-');
    const staff = identifier.includes('@') || (demoLogin && ['admin', 'front_desk', 'main_office', 'instructor'].includes(identifier.toLowerCase()));
    try {
      if (staff) {
        acceptChallenge(await apiRequest<NonNullable<typeof otp>>('/staff/login',{body:{email:identifier,password}}));
        setBusy(false);
        return;
      }
      await apiRequest(kiosk ? '/attendance/login' : '/student/login', {
        body: kiosk ? { username: identifier, password } : { mobile: identifier, password },
      });
      if (!kiosk && !staff && (await apiRequest<{ mustChangePassword:boolean }>('/student/password-status')).mustChangePassword) {
        setFirstPassword("student");
        setBusy(false);
        return;
      }
      setNavigating(true);
      router.replace(kiosk ? '/attendance' : staff ? '/staff' : '/student/theory');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign-in failed.');
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!otp) return;
    setBusy(true); setError('');
    try {
      await apiRequest('/staff/login/verify',{body:{challenge:otp.challenge,code:new FormData(event.currentTarget).get('code')}});
      if ((await apiRequest<{mustChangePassword:boolean}>('/staff/password-status')).mustChangePassword) {
        setFirstPassword('staff'); setOtp(undefined);
      } else { setNavigating(true); router.replace('/staff'); }
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Verification failed.'); }
    finally { setBusy(false); }
  }

  async function resendOtp() {
    if (!otp || busy || seconds > 0) return;
    setBusy(true); setError(''); setNotice('');
    try {
      acceptChallenge(await apiRequest<NonNullable<typeof otp>>('/staff/login/resend',{body:{challenge:otp.challenge}}));
      setNotice('A new verification code was sent.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not send a new code.'); }
    finally { setBusy(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = data.get('newPassword');
    if (password !== data.get('confirmPassword')) { setError('The passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      await apiRequest(`/${firstPassword}/first-password`,{ body:{ password } });
      setFirstPassword(false);
      setNotice('Password changed. Sign in again with your new password.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not change your password.'); }
    finally { setBusy(false); }
  }

  if (navigating) return <PortalPreloader />;
  return (
    <main className="login-screen">
      <div className="login-panel">
        <div className="login-art">
          <Link href="/" className="login-brand" aria-label={translateInterface("Ruwansiri Driving School home")}>
            <SchoolLogo className="login-brand-icon" />
            <span><strong>Ruwansiri</strong><small><LocalText text={"Driving School"} /></small></span>
          </Link>
          <Image className="login-car" src="/learner-car.webp" alt="" width={900} height={467}
            sizes="(max-width: 740px) 205px, 500px" preload />
          <p className="login-art-caption"><LocalText text={"Student & staff portal"} /></p>
        </div>

        <div className="login-content">
          <div className="login-heading">
            <label className="login-language">
              <span>{t('Interface language')}</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
                {(Object.keys(languages) as Language[]).map((choice) =>
                  <option key={choice} value={choice} lang={choice}>{languages[choice]}</option>)}
              </select>
            </label>
            <h1><LocalText text={recovering ? "Reset password" : firstPassword ? "Change temporary password" : otp ? "Verify staff sign-in" : "Sign in"} /></h1>
            <p>{t(demoLogin ? 'Use your staff email, registered mobile number or demo username.' : 'Use your staff email or registered student mobile number.')}</p>
          </div>
          {!recovering && !firstPassword && !otp && <p className="login-help"><LocalText text="Staff sign in with their registered email and temporary password on first sign-in. Students use their registered mobile number. Enter the password exactly as received. Change your temporary password when prompted, then sign in again." /></p>}
          {notice && <p className="login-help" role="status">{t(notice)}</p>}
          {recovering ? <PasswordRecovery onBack={() => setRecovering(false)} onComplete={() => {
            setRecovering(false);
            setNotice('Password changed. Sign in again with your new password.');
          }} /> : firstPassword ? <form className="login-form" onSubmit={changePassword} aria-busy={busy}>
            {error && <p className="login-error" role="alert">{t(error)}</p>}
            <p><LocalText text="Choose a new password with 6–128 characters, different from your temporary password." /></p>
            {(['newPassword','confirmPassword'] as const).map((name) => <label key={name} className="login-field">
              <span><LocalText text={name === 'newPassword' ? "New password" : "Confirm new password"} /></span>
              <span className="login-input"><input name={name} type="password" autoComplete="new-password" minLength={6} maxLength={128} required /></span>
            </label>)}
            <button type="submit" className="button-primary login-submit" disabled={busy}><LocalText text="Save new password" /></button>
            <button type="button" className="dmt-secondary" disabled={busy} onClick={() => { setFirstPassword(false); setError(''); }}><LocalText text="Back to sign in" /></button>
          </form> : otp ? <form key={otp.challenge} className="login-form" onSubmit={verifyOtp} aria-busy={busy}>
            {error && <p className="login-error" role="alert">{t(error)}</p>}
            <p><LocalText text="Enter the six-digit code sent to your email and mobile phone." /></p>
            <p className="login-help">{codeSeconds>0 ? t('Code expires in {time}').replace('{time}',`${Math.floor(codeSeconds/60)}:${String(codeSeconds%60).padStart(2,'0')}`) : t('Code expired. Request a new code.')}</p>
            <label className="login-field"><span><LocalText text="Verification code" /></span><span className="login-input"><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></span></label>
            <button type="submit" className="button-primary login-submit" disabled={busy || codeSeconds===0}><LocalText text="Verify and continue" /></button>
            <button type="button" className="dmt-secondary" disabled={busy || seconds>0} onClick={() => void resendOtp()}>
              {seconds>0 ? t('Resend code in {seconds}s').replace('{seconds}',String(seconds)) : t('Resend verification code')}
            </button>
            <button type="button" className="dmt-secondary" disabled={busy} onClick={() => {setOtp(undefined);setError('');setNotice('');}}><LocalText text="Back to sign in" /></button>
          </form> : <form className="login-form" method="post" onSubmit={signIn} aria-busy={busy}>
            {error && <p className="login-error" role="alert"><CircleAlert size={18} aria-hidden="true" />{t(error)}</p>}
            <div className="login-field">
              <label htmlFor="login-identifier"><LocalText text={"Email, mobile number or kiosk username"} /></label>
              <div className="login-input">
                <UserRound size={19} aria-hidden="true" />
                <input id="login-identifier" name="identifier" autoComplete="username" autoCapitalize="none"
                  spellCheck={false} placeholder={t(demoLogin ? 'Email, mobile number or demo username' : 'Enter email or mobile number')} required maxLength={254} />
              </div>
            </div>
            <div className="login-field">
              <label htmlFor="login-password"><LocalText text={"Password"} /></label>
              <div className="login-input">
                <KeyRound size={19} aria-hidden="true" />
                <input id="login-password" name="password" type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password" placeholder={t("Enter password")} required maxLength={128} />
                <button type="button" className="login-password-toggle" aria-label={t(showPassword ? 'Hide password' : 'Show password')}
                  onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button type="submit" className="button-primary login-submit" disabled={busy}>
              {t(busy ? 'Signing in…' : 'Sign in')} <ArrowRight size={19} aria-hidden="true" />
            </button>
            <button type="button" className="dmt-secondary" disabled={busy} onClick={() => {
              setRecovering(true);
              setError('');
              setNotice('');
            }}>{t('Forgot password?')}</button>
          </form>}
          <p className="login-help"><LocalText text={"Need help signing in? Contact your branch."} /></p>
        </div>
      </div>
    </main>
  );
}
