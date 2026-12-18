/**
 * Thin fetch wrapper centralizing:
 *  - base URL + JSON handling
 *  - attaching the bearer access token
 *  - a single 401 interceptor hook that AuthContext registers into, so any
 *    authenticated call anywhere in the app triggers the same session-expiry
 *    handling (open Session-Expired modal vs. redirect to /login) instead of
 *    each call site having to handle it individually.
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

type UnauthorizedHandler = () => void;

// Registered by AuthProvider on mount. Kept outside React so plain fetch
// callers (not just hooks) also get uniform 401 handling.
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler;
}

// In-memory only (not localStorage) to reduce XSS exposure, per the design
// doc's "httpOnly cookie or secure storage" guidance.
// TODO (future): if the backend is changed to set an httpOnly cookie on
// /api/auth/login|signup directly, delete this in-memory token entirely and
// rely on `credentials: "include"` below — the frontend would never need to
// touch the raw token string at all.
let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Skip the global 401 interceptor (e.g. for the login call itself). */
  skipAuthInterceptor?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, skipAuthInterceptor, ...rest } = options;

  const finalHeaders: HeadersInit = {
    "Content-Type": "application/json",
    ...headers,
  };

  if (accessToken) {
    (finalHeaders as Record<string, string>).Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      credentials: "include",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // Network failure — distinct from a 401/4xx so the UI can show a
    // "Something went wrong" alert instead of an auth-specific one.
    throw new ApiError(0, "Network error — please check your connection and try again.");
  }

  if (response.status === 401) {
    if (!skipAuthInterceptor && onUnauthorized) {
      onUnauthorized();
    }
  }

  let data: unknown = undefined;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const detail =
      (data && typeof data === "object" && "detail" in (data as Record<string, unknown>)
        ? String((data as Record<string, unknown>).detail)
        : undefined) ?? "Request failed";
    throw new ApiError(response.status, detail, data);
  }

  return data as T;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>(path, { ...options, method: "DELETE" }),
};
