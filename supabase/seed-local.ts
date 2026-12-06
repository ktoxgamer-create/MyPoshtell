// Demo accounts and a few passes for the local dev database. Never run against Supabase.
import type { LocalBackend } from './local.ts';

const H = 3_600_000;
const roundTo5 = (ms: number) => Math.ceil(ms / 300_000) * 300_000;

export const DEMO_ACCOUNTS = `  Resident: demo / demo1234   (also riya / riya1234)
  Gate:     gate / gate1234
  Office:   office / office1234`;

export async function seedLocal({ db }: LocalBackend): Promise<void> {
  const has = await db.query(`select 1 from app.users where username = 'demo'`);
  if (has.rows.length) return;

  const people = [
    ['demo', 'demo1234', 'Aarav Mehta', 'resident', 'A-304', '98450 12345'],
    ['riya', 'riya1234', 'Riya Sharma', 'resident', 'B-112', '98860 54321'],
    ['gate', 'gate1234', 'Main Gate', 'gate', null, null],
  ] as const;
  const ids: Record<string, number> = {};
  for (const [username, password, name, role, unit, phone] of people) {
    const r = await db.query<{ id: number }>(`select id from app.create_user($1, $2, $3, $4, $5, $6, false)`, [
      username, name, role, password, unit, phone,
    ]);
    ids[username] = Number(r.rows[0]!.id);
  }
  await db.query(`update app.users set password_hash = app.hash_password('office1234'), must_change_password = false where username = 'office'`);
  const office = Number((await db.query<{ id: number }>(`select id from app.users where username = 'office'`)).rows[0]!.id);

  const now = Date.now();
  const insert = (v: unknown[]) =>
    db.query<{ id: number }>(
      `insert into app.passes (user_id, type, destination, purpose, out_at, return_by, status, pass_no, decided_by, decided_at,
                               actual_out_at, actual_in_at, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, case when $8 then app.next_pass_no($9) end, $10, $11, $12, $13, $14) returning id`,
      v,
    );

  // Yesterday's trip, already completed.
  const yOut = roundTo5(now - 26 * H);
  const done = await insert([ids.demo, 'day_out', 'Bengaluru', 'Family visit', yOut, yOut + 6 * H, 'returned', true, now, office,
    yOut - 2 * H, yOut + 10 * 60_000, yOut + 5.5 * H, yOut - 3 * H]);
  const doneId = done.rows[0]!.id;
  await db.query(`insert into app.movements (pass_id, user_id, direction, gate_id, at) values ($1, $2, 'out', $3, $4), ($1, $2, 'in', $3, $5)`, [
    doneId, ids.demo, ids.gate, yOut + 10 * 60_000, yOut + 5.5 * H,
  ]);

  // Approved and ready to use now. Late in the evening a 4-hour trip crosses midnight, so it needs a Night Out Pass.
  const out = roundTo5(now + 10 * 60_000);
  const sameDay = await db.query<{ same: boolean }>(`select app.local_ts($1)::date = app.local_ts($2)::date as same`, [out, out + 4 * H]);
  await insert([ids.demo, sameDay.rows[0]!.same ? 'day_out' : 'night_out', 'Harohalli', 'Shopping', out, out + 4 * H, 'approved', true, now,
    office, now - 20 * 60_000, null, null, now - H]);

  // Waiting for the office.
  const rOut = roundTo5(now + 3 * H);
  await insert([ids.riya, 'night_out', 'Mysuru', 'Family visit', rOut, rOut + 30 * H, 'pending', false, now, null, null, null, null,
    now - 15 * 60_000]);
}
