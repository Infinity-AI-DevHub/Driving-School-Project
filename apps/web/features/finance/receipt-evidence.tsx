'use client';

import Image from 'next/image';
import { useState } from 'react';
import { documentImage } from '../../lib/document-image';
import { LocalText, useLocale } from '../localization/locale';

export function ReceiptEvidence({ jpeg,onChange,onPreparing,disabled }: {
  jpeg:string; onChange:(jpeg:string)=>void; onPreparing:(busy:boolean)=>void; disabled:boolean;
}) {
  const { t } = useLocale();
  const [error,setError] = useState('');
  async function prepare(file:File) {
    setError('');
    onChange('');
    onPreparing(true);
    try {
      if (file.size>15_000_000) throw new Error('Choose an image smaller than 15 MB.');
      onChange(await documentImage(file));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Attach a clear receipt image and try again.');
    } finally { onPreparing(false); }
  }

  return <fieldset className="office-fields office-wide" disabled={disabled}>
    <legend><LocalText text="Receipt evidence" /></legend>
    {([['Take receipt photo','environment'],['Choose receipt image',undefined]] as const).map(([label,capture])=>
      <label className="office-field" key={label}><span>{t(label)}</span>
        <input type="file" accept="image/*" capture={capture} onChange={event=>{
          const file=event.currentTarget.files?.[0];
          event.currentTarget.value='';
          if (file) void prepare(file);
        }} />
      </label>)}
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {jpeg && <Image src={`data:image/jpeg;base64,${jpeg}`} width={120} height={120}
      style={{objectFit:'contain'}} alt={t('Receipt ready to attach')} unoptimized />}
  </fieldset>;
}
