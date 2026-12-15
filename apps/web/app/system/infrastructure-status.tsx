'use client';

import { LocalText } from '../../features/localization/locale';

import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN;

export function InfrastructureStatus() {
  const [apiStatus, setApiStatus] = useState('Checking');
  const [realtimeStatus, setRealtimeStatus] = useState('Connecting');

  useEffect(() => {
    if (!apiOrigin) return;

    const controller = new AbortController();
    const socket = io(`${apiOrigin}/infrastructure`, { transports: ['websocket'], autoConnect: false });
    socket.on('infrastructure:ready', () => setRealtimeStatus('Connected'));
    socket.on('disconnect', () => setRealtimeStatus('Disconnected'));
    socket.on('connect_error', () => setRealtimeStatus('Unavailable'));
    socket.connect();

    async function checkReadiness() {
      try {
        const response = await fetch(`${apiOrigin}/api/v1/health/ready`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
          cache: 'no-store',
        });
        if (!controller.signal.aborted) setApiStatus(response.ok ? 'Ready' : 'Unavailable');
      } catch {
        if (!controller.signal.aborted) setApiStatus('Unavailable');
      }
    }

    void checkReadiness();
    const interval = window.setInterval(checkReadiness, 10_000);

    return () => {
      window.clearInterval(interval);
      controller.abort();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  return (
    <section aria-labelledby="infrastructure" aria-live="polite">
      <h2 id="infrastructure"><LocalText text={"Infrastructure status"} /></h2>
      {apiOrigin ? (
        <dl>
          <div><dt><LocalText text={"API and data services"} /></dt><dd>{apiStatus}</dd></div>
          <div><dt><LocalText text={"Realtime connection"} /></dt><dd>{realtimeStatus}</dd></div>
        </dl>
      ) : <p><LocalText text={"Set the API origin to monitor infrastructure."} /></p>}
    </section>
  );
}
