'use client';

import { useLocale } from '../localization/locale';

import { useEffect, useRef, useState } from 'react';

export function AttendanceScanner({ onCode, prompt = 'Point your camera at the student’s digital ID.', framed = false }: { onCode: (code: string) => void; prompt?: string; framed?: boolean }) {
  const { t: translateInterface } = useLocale();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let closed = false;
    let stop: (() => void) | undefined;
    const preview = video.current;
    if (!preview) return;
    void import('@zxing/browser').then(async ({ BrowserQRCodeReader }) => {
      if (closed) return;
      const controls = await new BrowserQRCodeReader().decodeFromVideoDevice(undefined, preview, (result, scanError, scanner) => {
        if (closed) return;
        if (result) {
          scanner.stop();
          closed = true;
          onCode(result.getText());
        } else if (scanError && !['NotFoundException', 'ChecksumException', 'FormatException'].includes(scanError.constructor.name)) {
          setError('Could not read the QR code.');
        }
      });
      stop = () => controls.stop();
      if (closed) stop();
    }).catch(() => {
      if (!closed) setError('Camera unavailable. Allow camera access and reopen the scanner.');
    });
    return () => { closed = true; stop?.(); };
  }, [onCode, attempt]);

  return <div className="training-stack">
    {error ? <p role="alert">{translateInterface(error)}</p> : <p>{translateInterface(prompt)}</p>}
    {error && <button type="button" className="dmt-secondary" onClick={() => { setError(''); setAttempt(attempt+1); }}>{translateInterface('Try again')}</button>}
    {framed ? <div className="kiosk-viewfinder" data-error={Boolean(error)}>
      <video ref={video} className="training-camera" muted playsInline />
      {!error && <div className="kiosk-scan-frame" aria-hidden="true"><span /><span /><span /><span /><i /></div>}
    </div> : <video ref={video} className="training-camera" muted playsInline />}
  </div>;
}
