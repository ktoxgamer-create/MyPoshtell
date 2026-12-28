// A new request → the database → the "notify" Edge Function → Firebase, with the network faked at both ends.
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import { before, beforeEach, test } from 'node:test';
import { openLocalBackend, SCHEMA_FILE, type LocalBackend } from './local.ts';

const H = 3_600_000;
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  project_id: 'demo-project',
  client_email: 'sender@demo-project.iam.gserviceaccount.com',
  private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
};

let backend: LocalBackend;
let handler: (req: Request) => Promise<Response>;
let sent: { token: string; notification: { title: string; body: string }; data: { path: string } }[] = [];
let signIns = 0;
const removed = 'phone-with-app-removed';

const api = async (method: string, path: string, body: unknown, token: string | null) => {
  const r = await backend.api({ method, path, body, token });
  return 'error' in r ? { status: r.status, body: null as any } : { status: 200, body: r.data };
};
const signIn = async (username: string): Promise<string> =>
  (await api('POST', '/auth/login', { username, password: 'password123' }, null)).body.token;
const count = async (table: string) => (await backend.db.query<{ n: number }>(`select count(*)::int as n from app.${table}`)).rows[0]!.n;
const outbox = async () => (await backend.db.query<{ url: string; body: { job: string } }>('select url, body from net.sent')).rows;
const deliver = async (body: unknown) => handler(new Request('https://x/functions/v1/notify', { method: 'POST', body: JSON.stringify(body) }));

let day = 0;
/** Residents may only have one pass at a time, so each request is for another day. */
const ask = (token: string) => {
  const outAt = Date.now() + ++day * 24 * H;
  return api('POST', '/passes', { type: 'medical', destination: 'Apollo Clinic', purpose: 'Check-up', outAt, returnBy: outAt + 3 * H }, token);
};

before(async () => {
  backend = await openLocalBackend();
  // What Supabase has and the local database lacks: its roles, and pg_net (this one only writes the calls down).
  await backend.db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema net;
    create table net.sent (url text, body jsonb);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
    returns bigint language plpgsql as $$ begin
      if url = 'broken' then raise exception 'no network'; end if;
      insert into net.sent values (url, body); return 1;
    end $$;
    delete from app.users;`);
  await backend.db.exec(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  for (const [name, role] of [['res', 'resident'], ['warden', 'admin'], ['warden2', 'admin'], ['gate', 'gate']]) {
    await backend.db.query(`select app.create_user($1, $2, $3, 'password123', $4, null, false)`, [name, name!.toUpperCase(), role, role === 'resident' ? 'A-1' : null]);
  }

  const env: Record<string, string> = {
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_test' }),
    FIREBASE_SERVICE_ACCOUNT: JSON.stringify(account),
  };
  (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: typeof handler) => (handler = h) };
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (url.startsWith('https://db.test/rest/v1/rpc/')) {
      assert.equal((init.headers as any).apikey, 'sb_secret_test');
      const fn = url.split('/').at(-1);
      const args = JSON.parse(init.body as string);
      await backend.db.exec('set role service_role');
      try {
        const r = await backend.db.query<{ r: unknown }>(`select public.${fn}($1) as r`, [args.p_job ?? args.p_tokens]);
        return fn === 'push_gone' ? new Response(null, { status: 204 }) : Response.json(r.rows[0]!.r);
      } finally {
        await backend.db.exec('reset role');
      }
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      signIns++;
      const [head, claims, signature] = (init.body as URLSearchParams).get('assertion')!.split('.');
      assert.ok(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(keys.publicKey, signature!, 'base64url'), 'signed with the account key');
      return Response.json({ access_token: 'google-token', expires_in: 3600 });
    }
    assert.equal(url, 'https://fcm.googleapis.com/v1/projects/demo-project/messages:send');
    assert.equal((init.headers as any).Authorization, 'Bearer google-token');
    const { message } = JSON.parse(init.body as string);
    if (message.token === removed) return Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 });
    sent.push(message);
    return Response.json({ name: 'ok' });
  }) as typeof fetch;
  await import('./functions/notify/index.ts');
});

beforeEach(async () => {
  await backend.db.exec('delete from net.sent; delete from app.sessions; delete from app.push_jobs; delete from app.passes');
  sent = [];
});

test('a new request reaches every signed-in office phone, once', async () => {
  const warden = await signIn('warden');
  const warden2 = await signIn('warden2');
  for (const [token, session] of [['phone-1', warden], ['phone-1', warden], ['phone-2', warden2], [removed, warden2]]) {
    assert.equal((await api('POST', '/admin/devices', { token }, session!)).status, 200);
  }
  const pass = (await ask(await signIn('res'))).body.pass;

  const calls = await outbox();
  assert.equal(calls.length, 1);
  assert.match(calls[0]!.url, /\/functions\/v1\/notify$/);
  assert.deepEqual(Object.keys(calls[0]!.body), ['job'], 'nothing personal in the call itself');
  assert.deepEqual(await (await deliver(calls[0]!.body)).json(), { sent: 2, failed: 0 });
  assert.deepEqual(sent.map((m) => m.token).sort(), ['phone-1', 'phone-2']);
  assert.equal(sent[0]!.notification.title, 'New gate pass request');
  assert.match(sent[0]!.notification.body, /^RES \(A-1\): Medical Pass to Apollo Clinic, \d\d \w{3} at /);
  assert.equal(sent[0]!.data.path, `/requests?open=${pass.id}`);
  assert.equal(await count('devices'), 2, 'the phone without the app is forgotten');

  sent = [];
  assert.deepEqual(await (await deliver(calls[0]!.body)).json(), { sent: 0 }, 'a repeated call sends nothing');
  assert.equal(sent.length, 0);

  await ask(await signIn('res'));
  await deliver((await outbox())[1]!.body);
  assert.equal(sent.length, 2);
  assert.equal(signIns, 1, 'the Google sign-in is reused');
});

test('only office accounts can register a phone, and signing out removes it', async () => {
  assert.equal((await api('POST', '/admin/devices', { token: 'x' }, await signIn('res'))).status, 403);
  assert.equal((await api('POST', '/admin/devices', { token: 'x' }, await signIn('gate'))).status, 403);
  assert.equal((await api('POST', '/admin/devices', { token: 'x' }, null)).status, 401);
  const warden = await signIn('warden');
  assert.equal((await api('POST', '/admin/devices', {}, warden)).status, 400);
  await api('POST', '/admin/devices', { token: 'phone-1' }, warden);
  await api('POST', '/auth/logout', {}, warden);
  assert.equal(await count('devices'), 0);
  assert.equal((await ask(await signIn('res'))).status, 200);
  assert.equal((await outbox()).length, 0);
});

test('a request is saved even when notifications are broken', async () => {
  await api('POST', '/admin/devices', { token: 'phone-1' }, await signIn('warden'));
  await backend.db.exec(`update app.settings set value = 'broken' where key = 'push_url'`);
  assert.equal((await ask(await signIn('res'))).status, 200);
  assert.equal(await count('passes'), 1);
  assert.equal(await count('push_jobs'), 0);
});

test('strangers learn nothing from the function or the database', async () => {
  assert.equal((await deliver({})).status, 400);
  assert.equal((await deliver({ job: "x' or 1=1" })).status, 400);
  assert.deepEqual(await (await deliver({ job: crypto.randomUUID() })).json(), { sent: 0 });
  for (const role of ['anon', 'authenticated']) {
    for (const sql of ['select public.push_take(gen_random_uuid())', `select public.push_gone(array['phone-1'])`, 'select * from app.devices']) {
      await backend.db.exec(`set role ${role}`);
      await assert.rejects(backend.db.query(sql), /permission denied/, `${role}: ${sql}`);
      await backend.db.exec('reset role');
    }
  }
});
