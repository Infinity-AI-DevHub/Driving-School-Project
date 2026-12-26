'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { useLocale } from '../localization/locale';

type Challenge = { challenge:string; expiresIn:number; resendAfter:number };

export function PasswordRecovery({ onBack, onComplete }: { onBack:()=>void; onComplete:()=>void }) {
  const { t } = useLocale();
  const [audience,setAudience] = useState<'student'|'staff'>('student');
  const [details,setDetails] = useState({email:'',mobile:'',nic:'',reference:''});
  const [challenge,setChallenge] = useState<Challenge>();
  const [requestedAt,setRequestedAt] = useState(0);
  const [now,setNow] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const elapsed = Math.floor((now-requestedAt)/1000);
  const retry = Math.max(0,(challenge?.resendAfter ?? 0)-elapsed);
  const expired = Boolean(challenge && elapsed >= challenge.expiresIn);

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()),500);
    return () => window.clearInterval(timer);
  },[challenge]);

  async function requestCode() {
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<Challenge>('/password-recovery/request',{body:audience==='staff' ? {audience,email:details.email} : {audience,...details}});
      const sentAt = Date.now();
      setRequestedAt(sentAt);
      setNow(sentAt);
      setChallenge(result);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not request a reset code.');
    } finally { setBusy(false); }
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return requestCode();
    const fields = new FormData(event.currentTarget);
    const password = fields.get('newPassword');
    if (password !== fields.get('confirmPassword')) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiRequest('/password-recovery/complete',{body:{challenge:challenge.challenge,code:fields.get('code'),password}});
      onComplete();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not change your password.');
    } finally { setBusy(false); }
  }

  return <form key={challenge?.challenge} className="login-form" onSubmit={submit} aria-busy={busy}>
    {error && <p className="login-error" role="alert">{t(error)}</p>}
    {challenge ? <>
      <p className="login-help" role="status">{t('If the account can be recovered, a six-digit code will arrive by email and SMS. Use the same code from either message.')}</p>
      {expired && <p className="login-help">{t('Code expired. Request a new code.')}</p>}
      <label className="login-field"><span>{t('Verification code')}</span><span className="login-input"><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></span></label>
      {(['newPassword','confirmPassword'] as const).map(name => <label key={name} className="login-field">
        <span>{t(name === 'newPassword' ? 'New password' : 'Confirm new password')}</span>
        <span className="login-input"><input name={name} type="password" autoComplete="new-password" minLength={6} maxLength={128} required /></span>
      </label>)}
      <p className="login-help">{t('Use 6–128 characters.')}</p>
      <button type="submit" className="button-primary login-submit" disabled={busy || expired}>{t('Save new password')}</button>
      <button type="button" className="dmt-secondary" disabled={busy || retry > 0} onClick={() => void requestCode()}>
        {retry > 0 ? t('Resend code in {seconds}s').replace('{seconds}',String(retry)) : t('Resend verification code')}
      </button>
    </> : <>
      <label className="login-field"><span>{t('Account type')}</span>
        <span className="login-input"><select value={audience} onChange={event=>setAudience(event.target.value as 'student'|'staff')} disabled={busy}>
          <option value="student">{t('Student')}</option>
          <option value="staff">{t('Staff')}</option>
        </select></span>
      </label>
      <label className="login-field"><span>{t('Registered email')}</span><span className="login-input">
        <input type="email" name="email" value={details.email} onChange={event=>setDetails({...details,email:event.target.value})}
          autoComplete="email" autoCapitalize="none" maxLength={254} required />
      </span></label>
      {audience==='student' && ([
        {key:'mobile',label:'Registered mobile number',type:'tel',max:28,placeholder:undefined},
        {key:'nic',label:'NIC number',type:'text',max:32,placeholder:undefined},
        {key:'reference',label:'Registration number',type:'text',max:24,placeholder:'RS-000123'},
      ] as const).map(({key,label,type,max,placeholder})=><label key={key} className="login-field"><span>{t(label)}</span>
        <span className="login-input"><input type={type} name={key} value={details[key]} autoComplete={key==='mobile' ? 'tel' : 'off'}
          onChange={event=>setDetails({...details,[key]:event.target.value})} maxLength={max} placeholder={placeholder} required /></span>
      </label>)}
      <button type="submit" className="button-primary login-submit" disabled={busy}>{t('Request reset code')}</button>
    </>}
    <button type="button" className="dmt-secondary" disabled={busy} onClick={onBack}>{t('Back to sign in')}</button>
  </form>;
}
