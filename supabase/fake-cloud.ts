// For the tests of the Edge Functions: the parts of Supabase the local database lacks, and a fake network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openLocalBackend, SCHEMA_FILE } from './local.ts';

type Handler = (req: Request) => Promise<Response>;

/** `outside` answers every request that isn't for our own database. */
export async function openFakeCloud(outside: (url: string, init: RequestInit) => Promise<Response> | Response) {
  const backend = await openLocalBackend(undefined, { testClock: true });
  // Supabase's roles, and pg_net (this one only writes the calls down).
  await backend.db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema net;
    create table net.sent (id bigint generated always as identity, url text, body jsonb);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
    returns bigint language plpgsql as $$ begin
      if url = 'broken' then raise exception 'no network'; end if;
      insert into net.sent (url, body) values (url, body); return 1;
    end $$;
    delete from app.users;`);
  await backend.db.exec(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  await backend.db.exec('delete from app.users');
  for (const [name, role] of [['res', 'resident'], ['warden', 'admin'], ['warden2', 'admin'], ['gate', 'gate']]) {
    await backend.db.query(`select app.create_user($1, $2, $3, 'password123', $4, null, false)`, [name, name!.toUpperCase(), role, role === 'resident' ? 'A-1' : null]);
  }

  const env: Record<string, string | undefined> = {
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_test' }),
  };
  let handler!: Handler;
  (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: Handler) => (handler = h) };
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    if (!url.startsWith('https://db.test/')) return outside(url, init);
    assert.equal((init.headers as any).apikey, 'sb_secret_test');
    const args = JSON.parse(init.body as string) as Record<string, unknown>;
    const names = Object.keys(args);
    await backend.db.exec('set role service_role');
    try {
      const sql = `select public.${url.split('/').at(-1)}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`;
      const r = await backend.db.query<{ r: unknown }>(sql, names.map((n) => (n === 'p_days' || n === 'p_timings' ? JSON.stringify(args[n]) : args[n])));
      const reply = r.rows[0]!.r;
      return reply === '' ? new Response(null, { status: 204 }) : Response.json(reply ?? null);
    } finally {
      await backend.db.exec('reset role');
    }
  }) as typeof fetch;

  const api = async (method: string, path: string, body: unknown, token: string | null) => {
    const r = await backend.api({ method, path, body, token });
    return 'error' in r ? { status: r.status, body: null as any } : { status: 200, body: r.data };
  };
  return {
    ...backend,
    env,
    call: api,
    signIn: async (username: string): Promise<string> => (await api('POST', '/auth/login', { username, password: 'password123' }, null)).body.token,
    count: async (table: string) => (await backend.db.query<{ n: number }>(`select count(*)::int as n from app.${table}`)).rows[0]!.n,
    /** The database's calls to Edge Functions so far. */
    outbox: async () => (await backend.db.query<{ url: string; body: any }>('select url, body from net.sent order by id')).rows,
    /** Runs the function that was imported last. */
    deliver: async (body: unknown) => handler(new Request('https://x/functions/v1/x', { method: 'POST', body: JSON.stringify(body) })),
    async refusedToStrangers(statements: string[]) {
      for (const role of ['anon', 'authenticated']) {
        for (const sql of statements) {
          await backend.db.exec(`set role ${role}`);
          await assert.rejects(backend.db.query(sql), /permission denied/, `${role}: ${sql}`);
          await backend.db.exec('reset role');
        }
      }
    },
  };
}

export type FakeCloud = Awaited<ReturnType<typeof openFakeCloud>>;
