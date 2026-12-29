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

  await db.query(`update app.users set parent_phone = '90000 00001', tower = 'Tower - 1', bed = 'B', move_in = '2026-08-03', move_out = '2027-05-28' where id = $1`, [ids.demo]);
  await db.query(`update app.users set parent_phone = '90000 00002' where id = $1`, [ids.riya]);

  // Two weeks of made-up menus. The daily copy only runs on Supabase.
  const dishes = {
    BREAKFAST: [['Idli', 'Sambar', 'Coconut Chutney', 'Boiled Egg'], ['Masala Dosa', 'Potato Palya', 'Tea / Coffee', 'Fruit']],
    LUNCH: [['Chapati', 'Paneer Butter Masala', 'Dal Tadka', 'Steamed Rice', 'Curd'], ['Chapati', 'Chicken Curry', 'Rasam', 'Jeera Rice', 'Salad']],
    DINNER: [['Veg Pulao', 'Raita', 'Papad', 'Gulab Jamun'], ['Chapati', 'Egg Curry', 'Dal Fry', 'Steamed Rice']],
  };
  const today = Math.floor((now + 5.5 * H) / (24 * H));
  for (let i = -7; i < 7; i++) {
    const meals = Object.entries(dishes).map(([type, menus]) => ({
      type,
      items: menus[(i + 8) % 2]!.map((name) => ({ name, veg: !/Egg|Chicken/.test(name) })),
    }));
    await db.query('insert into app.menu_days (day, meals) values ($1, $2) on conflict do nothing', [
      new Date((today + i) * 24 * H).toISOString().slice(0, 10), JSON.stringify(meals),
    ]);
  }
  await db.query('update app.menu_sync set tried_at = $1, answered_at = $1, done_at = $1', [now - 3 * H]);

  // Yesterday's trip, already completed.
  const yOut = roundTo5(now - 26 * H);
  const done = await insert([ids.demo, 'day_out', 'Bengaluru', 'Family visit', yOut, yOut + 6 * H, 'returned', true, now, office,
    yOut - 2 * H, yOut + 10 * 60_000, yOut + 5.5 * H, yOut - 3 * H]);
  const doneId = done.rows[0]!.id;
  await db.query(`insert into app.movements (pass_id, user_id, direction, gate_id, at) values ($1, $2, 'out', $3, $4), ($1, $2, 'in', $3, $5)`, [
    doneId, ids.demo, ids.gate, yOut + 10 * 60_000, yOut + 5.5 * H,
  ]);

  // Approved and ready to use now.
  const out = roundTo5(now + 10 * 60_000);
  await insert([ids.demo, 'day_out', 'Harohalli', 'Shopping', out, out + 4 * H, 'approved', true, now, office, now - 20 * 60_000, null, null, now - H]);

  // Turned down last week.
  const lOut = roundTo5(now - 8 * 24 * H);
  const no = await insert([ids.demo, 'medical', 'Apollo Clinic', 'Check-up', lOut, lOut + 3 * H, 'rejected', false, now, office, lOut - H, null, null, lOut - 5 * H]);
  await db.query(`update app.passes set remarks = 'Please visit the campus clinic first.' where id = $1`, [no.rows[0]!.id]);

  // Waiting for the office.
  const rOut = roundTo5(now + 3 * H);
  const asked = now - 15 * 60_000;
  await insert([ids.riya, 'night_out', 'Mysuru', 'Family visit', rOut, rOut + 20 * H, 'pending', false, now, null, null, null, null, asked]);
  await insert([ids.demo, 'leave', 'Chennai', "Sister's wedding", rOut + 72 * H, rOut + 140 * H, 'pending', false, now, null, null, null, null, asked]);
  await db.query(`update app.passes set parent_approval = 'PENDING' where type <> 'day_out' and status in ('pending', 'rejected')`);
}
