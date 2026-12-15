'use client';

import { LocalText } from '../localization/locale';

import { ALargeSmall, KeyRound, Mail, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { applyAppearance, type Appearance } from './appearance';
import { languages, useLocale, type Language } from '../localization/locale';
import './settings.css';

type Field = 'email' | 'mobile';
type Settings = Appearance & { displayName: string; email: string | null; mobile: string | null;
  requests: { field: Field; status: string; requestedAt: string }[] };
const labels = { email: 'Email address', mobile: 'Mobile number' };

export function SettingsPanel({ audience, onName }: { audience: 'staff' | 'student'; onName?: (name: string) => void }) {
  const { language, setLanguage, t } = useLocale();
  const router = useRouter();
  const [settings, setSettings] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [field, setField] = useState<Field>('email');
  const [value, setValue] = useState('');
  const [confirmPrevious, setConfirmPrevious] = useState(false);
  const base = `/settings/${audience}`;
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Settings>(base, undefined, controller.signal).then(setSettings).catch((failure: Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [base]);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The change could not be saved.'); }
    finally { setBusy(false); }
  }

  function requestContact(confirmed: boolean) {
    void run(async () => {
      const result = await apiRequest<{ status: 'pending' | 'confirm_previous' }>(`${base}/contact`,
        { body: { field, value, confirmPrevious: confirmed } });
      if (result.status === 'confirm_previous') {
        setConfirmPrevious(true);
        return;
      }
      setConfirmPrevious(false);
      setValue('');
      setNote('Request submitted for owner review.');
      setSettings(await apiRequest<Settings>(base));
    });
  }

  return <div className="account-settings">
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
    {note && <p role="status" className="office-notice">{t(note)}</p>}
    {!settings ? !error && <p role="status"><LocalText text={"Loading settings…"} /></p> : <>
      <section className="card settings-card">
        <h2>{t('Interface language')}</h2>
        <p>{t('Choose the language used in your portal.')}</p>
        <div className="settings-options" role="group" aria-label={t('Interface language')}>
          {(Object.keys(languages) as Language[]).map((choice) =>
            <button key={choice} type="button" lang={choice} aria-pressed={language === choice} disabled={busy}
              onClick={() => {
                if (choice === language) return;
                void run(async () => {
                  await apiRequest(`${base}/language`, { body: { language: choice } });
                  setLanguage(choice);
                  setNote('Language saved.');
                });
              }}>{languages[choice]}</button>)}
        </div>
      </section>
      <form className="card settings-card" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const displayName = String(data.get('displayName') ?? '').trim();
        const textSize = settings.textSize;
        const reduceMotion = settings.reduceMotion;
        void run(async () => {
          await apiRequest(`${base}/preferences`, { body: { displayName, textSize, reduceMotion } });
          applyAppearance({ textSize, reduceMotion });
          setSettings({ ...settings, displayName });
          onName?.(displayName);
          setNote('Display and appearance settings saved.');
        });
      }}>
        <h2><UserRound size={20} aria-hidden="true" /><LocalText text={"Display name"} /></h2>
        <label className="office-field"><span><LocalText text={"Name shown in your portal"} /></span>
          <input name="displayName" defaultValue={settings.displayName} autoComplete="nickname" required maxLength={120} /></label>
        <h2><ALargeSmall size={20} aria-hidden="true" /><LocalText text={"Appearance"} /></h2>
        <fieldset disabled={busy}>
          <legend><LocalText text={"Text size"} /></legend>
          <div className="settings-options">
            {([[null,'Device default'],['compact','Compact'],['standard','Standard'],['large','Large']] as const).map(([size,label]) =>
              <button key={label} type="button" aria-pressed={settings.textSize === size} onClick={() => setSettings({ ...settings, textSize: size })}>{t(label)}</button>)}
          </div>
          <label className="office-check"><input type="checkbox" checked={settings.reduceMotion}
            onChange={(event) => setSettings({ ...settings, reduceMotion: event.target.checked })} /><LocalText text={"Reduce motion"} /></label>
        </fieldset>
        <button type="submit" className="button-primary" disabled={busy}><LocalText text={"Save display settings"} /></button>
      </form>

      <form className="card settings-card" onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const current = fields.get('current');
        const next = fields.get('next');
        void run(async () => {
          if (next !== fields.get('repeat')) throw new Error('The new passwords do not match.');
          await apiRequest(`${base}/password`, { body: { current, next } });
          router.replace('/login');
        });
      }}>
        <h2><KeyRound size={20} aria-hidden="true" /><LocalText text={"Change password"} /></h2>
        <p><LocalText text={"Use at least 15 characters. You’ll sign in again after saving."} /></p>
        <label className="office-field"><span><LocalText text={"Current password"} /></span><input type="password" name="current" required autoComplete="current-password" maxLength={128} /></label>
        <label className="office-field"><span><LocalText text={"New password"} /></span><input type="password" name="next" required autoComplete="new-password" minLength={15} maxLength={128} /></label>
        <label className="office-field"><span><LocalText text={"Confirm new password"} /></span><input type="password" name="repeat" required autoComplete="new-password" minLength={15} maxLength={128} /></label>
        <button type="submit" className="button-primary" disabled={busy}><LocalText text={"Change password"} /></button>
      </form>

      <form className="card settings-card settings-contact" onSubmit={(event) => { event.preventDefault(); requestContact(confirmPrevious); }}>
        <h2><Mail size={20} aria-hidden="true" /><LocalText text={"Email and mobile"} /></h2>
        <p><LocalText text={"Your current contact stays active until an owner verifies and approves the request."} /></p>
        <dl><div><dt><LocalText text={"Email address"} /></dt><dd>{settings.email ?? t('Not set')}</dd></div>
          <div><dt><LocalText text={"Mobile number"} /></dt><dd>{settings.mobile ? `+${settings.mobile}` : t('Not set')}</dd></div></dl>
        <div className="settings-contact-fields">
          <label className="office-field"><span><LocalText text={"Contact to change"} /></span><select value={field} onChange={(event) => {
            setField(event.target.value as Field); setValue(''); setConfirmPrevious(false);
          }}><option value="email"><LocalText text={"Email address"} /></option><option value="mobile"><LocalText text={"Mobile number"} /></option></select></label>
          <label className="office-field"><span>{t(field === 'email' ? 'New email address' : 'New mobile number')}</span><input value={value} type={field === 'email' ? 'email' : 'tel'}
            required maxLength={field === 'email' ? 254 : 28} autoComplete="off" onChange={(event) => { setValue(event.target.value); setConfirmPrevious(false); }} /></label>
        </div>
        {confirmPrevious && <p role="status" className="settings-warning">{t('You used this contact before. Submit it again for owner approval?')}</p>}
        <button type="submit" className="button-primary" disabled={busy}>{t(confirmPrevious ? 'Confirm and submit request' : 'Submit for review')}</button>
        {!!settings.requests.length && <div className="settings-request-list"><h3><LocalText text={"Recent request status"} /></h3>
          <ul>{settings.requests.map((request, index) => <li key={`${request.field}-${request.requestedAt}-${index}`}>
            <span>{t(labels[request.field])}</span><strong>{t(request.status === 'pending' ? 'Awaiting review' : request.status === 'approved' ? 'Approved' : 'Rejected')}</strong>
          </li>)}</ul>
        </div>}
      </form>
    </>}
  </div>;
}
