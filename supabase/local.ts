// The backend without Supabase: the same schema.sql in PGlite (Postgres compiled to WebAssembly,
// running inside Node). Used by the tests and by `npm run dev`, so no cloud project is needed to
// try changes locally.

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';

export const SCHEMA_FILE = path.join(import.meta.dirname, 'schema.sql');

export interface ApiCall {
  path: string;
  method?: string;
  body?: unknown;
  query?: Record<string, string>;
  token?: string | null;
}

export type ApiResult = { data: any } | { error: string; status: number };

export interface LocalBackend {
  db: PGlite;
  /** Same as POST /rest/v1/rpc/api on Supabase. */
  api(call: ApiCall): Promise<ApiResult>;
  /** Freezes the clock (tests only). Pass null to use the real time again. */
  setNow(ms: number | null): Promise<void>;
  /** The office password, if this run created the office account. */
  adminCreated: { username: string; password: string } | null;
}

/** Opens (or creates) a local database. dataDir undefined means in memory. */
export async function openLocalBackend(dataDir?: string, opts: { testClock?: boolean } = {}): Promise<LocalBackend> {
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const db = new PGlite({ dataDir, extensions: { pgcrypto } });
  // Re-running the schema is safe; it replaces the functions with the current ones.
  const results = await db.exec(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  const last = results.at(-1)?.rows[0] as { username: string; password: string } | undefined;
  const adminCreated = last && last.password ? last : null;
  if (opts.testClock) await db.exec(`insert into app.settings values ('test_clock', 'on') on conflict do nothing`);

  return {
    db,
    adminCreated,
    async api({ path, method = 'GET', body = {}, query = {}, token = null }) {
      const res = await db.query<{ api: ApiResult }>('select public.api($1, $2, $3, $4, $5) as api', [
        path,
        method,
        JSON.stringify(body),
        JSON.stringify(query),
        token,
      ]);
      return res.rows[0]!.api;
    },
    async setNow(ms) {
      await db.query(`select set_config('mp.now', $1, false)`, [ms === null ? '' : String(ms)]);
    },
  };
}
