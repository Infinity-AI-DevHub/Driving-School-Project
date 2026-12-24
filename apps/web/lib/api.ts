export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const api = `${process.env.NEXT_PUBLIC_API_ORIGIN ?? ''}/api/v1`;

let redirectingToLogin = false;
export const profilePhotoRequiredEvent = 'profile-photo-required';

export function handleSessionExpiry(response: Response, signal?: AbortSignal) {
  if (response.status !== 401 || signal?.aborted || typeof window === 'undefined' || redirectingToLogin) return;
  const section = window.location.pathname.split('/')[1];
  if (!['staff', 'office', 'student', 'attendance'].includes(section)) return;
  redirectingToLogin = true;
  window.location.replace('/login?reason=session-ended');
}

export async function apiRequest<T>(path: string, options?: { body: unknown } | { method: 'POST' }, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
    ...(options && { method: 'POST' }),
    ...(options && 'body' in options && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.body),
    }),
  }).catch((error: unknown) => {
    if (signal?.aborted || !(error instanceof TypeError)) throw error;
    throw new Error('Could not connect to the service. Please try again.');
  });

  if (!response.ok) {
    handleSessionExpiry(response, signal);
    const result = await response.json().catch(() => null);
    if (response.status === 403 && result?.code === 'PROFILE_PHOTO_REQUIRED' && typeof window !== 'undefined' && !signal?.aborted) {
      window.dispatchEvent(new Event(profilePhotoRequiredEvent));
    }
    const message = result?.message;
    throw new ApiError(response.status, response.status >= 500 ? 'The service is temporarily unavailable.' :
      Array.isArray(message) ? message.join(' ') : message ?? 'The request could not be completed.');
  }
  return response.status === 204 ? undefined as T : response.json();
}


export const apiDownloadUrl = (path:string) => `${api}${path}`;
