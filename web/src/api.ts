// Every request goes to one database function on Supabase, public.api (see supabase/schema.sql),
// as POST /rest/v1/rpc/api. Paths and bodies are the same as the routes it implements.
// In `npm run dev` with no Supabase address set, the dev server answers it from a local database.

import { authToken } from './platform.ts';

const BASE = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '');
const KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? '';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let onSignedOut: (() => void) | null = null;

/** Called whenever the server says the session is gone, so the app can show the sign-in screen. */
export function whenSignedOut(fn: () => void) {
  onSignedOut = fn;
}

type Method = 'GET' | 'POST' | 'PATCH';
type Reply = { data: unknown } | { error: string; status: number };

export async function api<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  const url = new URL(path, 'http://x');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (KEY) {
    headers.apikey = KEY;
    // Older Supabase projects use a JWT "anon" key, which also goes in Authorization.
    if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}/rest/v1/rpc/api`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        p_path: url.pathname,
        p_method: method,
        p_body: body ?? {},
        p_query: Object.fromEntries(url.searchParams),
        p_token: authToken(),
      }),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  let reply: Reply | null = null;
  try {
    reply = (await res.json()) as Reply;
  } catch {
    // Empty or non-JSON body.
  }
  if (!res.ok || !reply) {
    if (res.status >= 500 || res.status === 0) throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
    throw new ApiError(res.status, `Something went wrong (${res.status}).`);
  }
  if ('error' in reply) {
    if (reply.status === 401 && !path.startsWith('/auth/')) onSignedOut?.();
    throw new ApiError(reply.status, reply.error);
  }
  return reply.data as T;
}

export const post = <T>(path: string, body?: unknown) => api<T>(path, 'POST', body);
export const patch = <T>(path: string, body?: unknown) => api<T>(path, 'PATCH', body);

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');
