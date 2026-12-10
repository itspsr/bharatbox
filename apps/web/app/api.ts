export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
  }
}

export type Account = {
  email: string;
  used_bytes: string;
  quota_bytes: string;
  totp_enabled: boolean;
  is_admin: boolean;
};

export async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.message ?? 'Request failed', response.status, data.code);
  }
  return response.status === 204 ? undefined as T : response.json();
}
