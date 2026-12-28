// The "notify" Supabase Edge Function: sends push notifications to phones with the admin app.
//
// The database (app.notify_admins in schema.sql) calls it with the id of a waiting notification. It fetches the
// text and the phones from the database and passes them on to Firebase Cloud Messaging. Calls with an unknown
// id do nothing, so the function needs no password of its own: deploy it with "Verify JWT" turned off.
//
// Needs one secret, FIREBASE_SERVICE_ACCOUNT: the whole JSON key file from the Firebase project.

// Deno is the runtime on Supabase. Declared here so the project's own type check can read this file.
export {};
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

interface Job {
  title: string;
  body: string;
  path: string;
  tokens: string[];
}

const need = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

/** Calls a database function that only the service role may use. */
async function rpc(name: string, args: unknown): Promise<unknown> {
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  const key = (secretKeys && (JSON.parse(secretKeys) as Record<string, string>).default) || need('SUPABASE_SERVICE_ROLE_KEY');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: key };
  // The older service_role key is a JWT and also goes in Authorization; the newer secret keys must not.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${need('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const base64url = (data: string | ArrayBuffer) =>
  btoa(typeof data === 'string' ? data : String.fromCharCode(...new Uint8Array(data)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

let cached: { token: string; until: number } | null = null;

/** Signs in to Google as the service account. The result lasts an hour. */
async function accessToken(account: ServiceAccount): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${base64url(signature)}` }),
  });
  if (!res.ok) throw new Error(`Google sign-in: ${res.status} ${await res.text()}`);
  const reply = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: reply.access_token, until: Date.now() + (reply.expires_in - 300) * 1000 };
  return cached.token;
}

/** Sends to one phone. "gone" means the app is no longer installed there. */
async function send(account: ServiceAccount, auth: string, job: Job, token: string): Promise<'sent' | 'gone' | 'failed'> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: job.title, body: job.body },
        data: { path: job.path },
        android: { priority: 'HIGH', notification: { channel_id: 'requests' } },
      },
    }),
  });
  if (res.ok) return 'sent';
  const text = await res.text();
  if (text.includes('"UNREGISTERED"')) return 'gone';
  console.error(`Firebase: ${res.status} ${text}`);
  return 'failed';
}

Deno.serve(async (req) => {
  try {
    const { job: id } = (await req.json().catch(() => ({}))) as { job?: unknown };
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: 'No job' }, { status: 400 });
    const account = JSON.parse(need('FIREBASE_SERVICE_ACCOUNT')) as ServiceAccount;
    const job = (await rpc('push_take', { p_job: id })) as Job | null;
    if (!job || job.tokens.length === 0) return Response.json({ sent: 0 });

    const auth = await accessToken(account);
    const results = await Promise.all(job.tokens.map((token) => send(account, auth, job, token)));
    const gone = job.tokens.filter((_, i) => results[i] === 'gone');
    if (gone.length) await rpc('push_gone', { p_tokens: gone });
    const count = (what: string) => results.filter((r) => r === what).length;
    console.log(`Sent ${count('sent')}, failed ${count('failed')}, removed ${gone.length}`);
    return Response.json({ sent: count('sent'), failed: count('failed') });
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Not sent. See the function logs.' }, { status: 500 });
  }
});
