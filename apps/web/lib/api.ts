export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const api = `${process.env.NEXT_PUBLIC_API_ORIGIN ?? ''}/api/v1`;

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
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = result?.message;
    throw new ApiError(response.status, response.status >= 500 ? 'The service is temporarily unavailable.' :
      Array.isArray(message) ? message.join(' ') : message ?? 'The request could not be completed.');
  }
  return response.status === 204 ? undefined as T : response.json();
}

