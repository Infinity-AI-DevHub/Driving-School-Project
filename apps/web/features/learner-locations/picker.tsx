'use client';

import { useState } from 'react';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';
import { LearnerLocationMap, type Pin } from './map';

type Candidate = Pin & { label: string };
export function LocationPicker({ branch, address, confirmed, confirm }: {
  branch:string; address:() => string; confirmed:Pin | undefined; confirm:(pin?:Pin)=>void;
}) {
  const { t } = useLocale();
  const [open,setOpen] = useState(false);
  const [pin,setPin] = useState<Pin>();
  const [focus,setFocus] = useState<Pin>();
  const [candidates,setCandidates] = useState<Candidate[]>([]);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function suggest() {
    const value = address().trim();
    if (value.length < 3) { setMessage('Enter the address before looking for a pin.'); return; }
    setBusy(true); setMessage(''); setCandidates([]);
    try {
      const result = await apiRequest<{ enabled:boolean; candidates:Candidate[] }>('/staff/learner-locations/suggest', { body:{ branch,address:value } });
      if (address().trim() !== value) return;
      setCandidates(result.candidates);
      setMessage(!result.enabled ? 'Automatic lookup is unavailable. Place the pin on the map.' :
        !result.candidates.length ? 'No street-level match. Place the pin on the map if you know the location.' : '');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Location lookup is unavailable.');
    } finally { setBusy(false); }
  }
  return <div className="office-wide office-section">
    <div className="office-actions">
      <button type="button" className="dmt-secondary" aria-expanded={open} onClick={() => {
        setPin(confirmed); setFocus(confirmed); setCandidates([]); setMessage(''); setOpen(!open);
      }}><LocalText text={open ? 'Close location map' : 'Set learner location'} /></button>
      {confirmed && <><span role="status"><LocalText text="Location confirmed" /></span>
        <button type="button" className="dmt-secondary" onClick={() => { confirm(); setPin(undefined); }}><LocalText text="Clear confirmed pin" /></button></>}
    </div>
    {open && <>
      <p><LocalText text="Choose a street-level location or leave the pin unconfirmed." /></p>
      <button type="button" className="dmt-secondary" disabled={busy} onClick={() => void suggest()}><LocalText text="Find address on map" /></button>
      {message && <p role="status">{t(message)}</p>}
      {candidates.length > 0 && <ul>{candidates.map((candidate,index) => <li key={index}>
        <button type="button" className="dmt-secondary" onClick={() => { setPin(candidate); setFocus(candidate); }}>{candidate.label}</button>
      </li>)}</ul>}
      <LearnerLocationMap points={pin ? [pin] : []} focus={focus} onPick={setPin} />
      <div className="office-actions">
        {pin && <output>{pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}</output>}
        <button type="button" className="button-primary" disabled={!pin} onClick={() => { if (pin) { confirm(pin); setOpen(false); } }}>
          <LocalText text="Confirm learner pin" />
        </button>
      </div>
    </>}
  </div>;
}
