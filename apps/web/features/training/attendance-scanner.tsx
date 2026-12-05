'use client';

import { useEffect, useRef, useState } from 'react';

export function AttendanceScanner({ onCode, prompt = 'Point your camera at the student’s digital ID.' }: { onCode: (code: string) => void; prompt?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');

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
  }, [onCode]);

  return <div className="training-stack">
    {error ? <p role="alert">{error}</p> : <p>{prompt}</p>}
    <video ref={video} className="training-camera" muted playsInline />
  </div>;
}
