const configuredUrl = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:8080/api';
export const apiBaseUrl = configuredUrl.replace(/\/$/, '');

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
    path: string,
    token?: string,
    body?: unknown,
    method: HttpMethod = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  if (!response.ok) {
    const responseText = await response.text();
    let message = `Request failed (${response.status}).`;

    if (responseText) {
      try {
        const error = JSON.parse(responseText) as { message?: string };
        message = error.message || message;
      } catch {
        // Keep the status-based message when the server didn't return JSON.
      }
    }

    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}