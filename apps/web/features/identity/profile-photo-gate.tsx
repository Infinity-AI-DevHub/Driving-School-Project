'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Camera, Check, LogOut, RotateCcw } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiRequest, profilePhotoRequiredEvent } from '../../lib/api';
import './profile-photo.css';
import { PortalPreloader } from '../loading/portal-preloader';

export function ProfilePhotoGate({ kind, signOut, children }: {
  kind: 'staff' | 'student'; signOut: () => void; children: ReactNode;
}) {
  const [status, setStatus] = useState<'loading' | 'required' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const endpoint = `/${kind}/profile-photo`;

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ captured: boolean }>(endpoint, undefined, controller.signal)
      .then(({ captured }) => { if (!controller.signal.aborted) setStatus(captured ? 'ready' : 'required'); })
      .catch((failure:unknown) => { if (!controller.signal.aborted && !(failure instanceof ApiError && failure.status===401)) setStatus('error'); });
    return () => controller.abort();
  }, [endpoint, attempt]);

  useEffect(() => {
    const lock = () => setStatus('required');
    window.addEventListener(profilePhotoRequiredEvent, lock);
    return () => window.removeEventListener(profilePhotoRequiredEvent, lock);
  }, []);

  useEffect(() => {
    if (status !== 'ready') return;
    const controller = new AbortController();
    let checking = false;
    async function check() {
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      try {
        const { captured } = await apiRequest<{ captured: boolean }>(endpoint, undefined, controller.signal);
        if (!controller.signal.aborted && !captured) setStatus('required');
      } catch { /* Protected requests still enforce the photo requirement. */ }
      finally { checking = false; }
    }
    const timer = window.setInterval(() => void check(), 5000);
    const refresh = () => void check();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [endpoint, status]);

  if (status === 'loading') return <PortalPreloader />;
  if (status === 'ready') return children;
  return <main className="portrait-setup">
    <section className="portrait-panel">
      <span className="portrait-mark"><Camera size={25} aria-hidden="true" /></span>
      <h1><LocalText text={"Set up your digital ID"} /></h1>
      {status === 'required' && <p><LocalText text="A current ID photo is required before you can use the portal." /></p>}
      {status === 'required' && <PortraitCapture endpoint={endpoint} onSaved={() => { setStatus('loading'); setAttempt(current => current + 1); }} />}
      {status === 'error' && <>
        <p role="alert"><LocalText text={"We couldn’t check your profile photo."} /></p>
        <button className="button-primary" type="button" onClick={() => { setStatus('loading'); setAttempt(attempt + 1); }}><LocalText text={"Try again"} /></button>
      </>}
      <button className="portrait-secondary" type="button" onClick={signOut}><LogOut size={16} aria-hidden="true" /><LocalText text={"Sign out"} /></button>
    </section>
  </main>;
}

function PortraitCapture({ endpoint, onSaved }: { endpoint: string; onSaved: () => void }) {
  const { t: translateInterface } = useLocale();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(false);
  const [camera, setCamera] = useState<'idle' | 'opening' | 'live'>('idle');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function stopCamera() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }

  async function startCamera() {
    setError('');
    setPreview('');
    setCamera('opening');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 640 } }, audio: false,
      });
      if (!mounted.current || !video.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      const facing = media.getVideoTracks()[0]?.getSettings().facingMode;
      if (facing && facing !== 'user') {
        media.getTracks().forEach((track) => track.stop());
        throw new Error('Front camera unavailable');
      }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play();
      if (mounted.current) setCamera('live');
    } catch (failure) {
      stopCamera();
      if (!mounted.current) return;
      setCamera('idle');
      const name = failure instanceof Error ? failure.name : '';
      setError(name === 'NotAllowedError' ? 'Allow camera access in your browser, then try again.' :
        'The front camera couldn’t open. Use a device with a front camera and try again.');
    }
  }

  function takePhoto() {
    const frame = video.current;
    if (!frame?.videoWidth || !frame.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const context = canvas.getContext('2d');
    if (!context) return;
    const side = Math.min(frame.videoWidth, frame.videoHeight);
    context.drawImage(frame, (frame.videoWidth - side) / 2, (frame.videoHeight - side) / 2, side, side, 0, 0, 320, 320);
    const jpeg = canvas.toDataURL('image/jpeg', 0.8);
    setPreview(jpeg.length > 80_000 ? canvas.toDataURL('image/jpeg', 0.6) : jpeg);
    setError('');
    stopCamera();
    setCamera('idle');
  }

  async function save() {
    if (!preview) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(endpoint, { body: { jpeg: preview.slice('data:image/jpeg;base64,'.length) } });
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save your photo.');
      setSaving(false);
    }
  }

  return <>
    <p><LocalText text={"Take a clear photo of your face with your front camera. This photo appears on your digital ID."} /></p>
    <div className="portrait-preview">
      <video ref={video} playsInline muted hidden={camera === 'idle'} aria-label={translateInterface("Front camera preview")} />
      {preview ? <Image src={preview} width={320} height={320} alt={translateInterface("Your captured profile photo")} unoptimized /> :
        camera !== 'live' && <Camera size={38} aria-hidden="true" />}
    </div>
    {error && <p role="alert" className="portrait-error">{translateInterface(error)}</p>}
    <div className="portrait-actions">
      {preview ? <>
        <button type="button" className="portrait-secondary" disabled={saving} onClick={() => void startCamera()}><RotateCcw size={17} aria-hidden="true" /><LocalText text={"Retake"} /></button>
        <button type="button" className="button-primary" disabled={saving} onClick={() => void save()}><Check size={18} aria-hidden="true" />{translateInterface(saving ? 'Saving…' : 'Use this photo')}</button>
      </> : camera === 'live' ?
        <button type="button" className="button-primary" onClick={takePhoto}><Camera size={18} aria-hidden="true" /><LocalText text={"Take photo"} /></button> :
        <button type="button" className="button-primary" disabled={camera === 'opening'} onClick={() => void startCamera()}>
          <Camera size={18} aria-hidden="true" />{translateInterface(camera === 'opening' ? 'Opening camera…' : 'Open front camera')}
        </button>}
    </div>
  </>;
}
