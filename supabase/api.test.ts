import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { before, beforeEach, describe, test } from 'node:test';
import type { Pass } from '../shared/types.ts';
import { openLocalBackend, type LocalBackend } from './local.ts';

const H = 3_600_000;
const PERIOD = 30_000;
// 05 Dec 2026, 12:00 IST
const START = Date.UTC(2026, 11, 5, 6, 30);

let backend: LocalBackend;
let clock = START;
let secret: Buffer;
const ids: Record<string, number> = {};

type Res = { status: number; body: any };

/** Calls the API like the app does; success is status 200 with the data as body. */
async function call(method: string, path: string, body?: unknown, token: string | null = null): Promise<Res> {
  await backend.setNow(clock);
  const [p, qs] = path.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs ?? ''));
  const r = await backend.api({ path: p!, method, body: body ?? {}, query, token });
  return 'error' in r ? { status: r.status, body: { error: r.error } } : { status: 200, body: r.data };
}

function client() {
  let token: string | null = null;
  return {
    get token() {
      return token;
    },
    async req(method: string, path: string, body?: unknown): Promise<Res> {
      const res = await call(method, path, body, token);
      if (path === '/auth/login' && res.status === 200) token = res.body.token;
      return res;
    },
  };
}

async function signedIn(username: string) {
  const c = client();
  const res = await c.req('POST', '/auth/login', { username, password: 'password123' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return c;
}

// The same signature the database makes, computed independently.
function passQr(passId: number, at = clock) {
  const win = Math.floor(at / PERIOD);
  const sig = createHmac('sha256', secret).update(`qr|${passId}|${win}`).digest().subarray(0, 12).toString('base64url');
  return `MPPASS:${passId}:${win}:${sig}`;
}
const scan = async (code: string) => (await signedIn('gate')).req('POST', '/gate/scan', { code });

before(async () => {
  backend = await openLocalBackend(undefined, { testClock: true });
  const add = async (username: string, role: string, mustChange = false, active = true) => {
    const r = await backend.db.query<{ id: number }>(
      `select id from app.create_user($1, $2, $3, 'password123', $4, null, $5)`,
      [username, username.toUpperCase(), role, role === 'resident' ? 'A-1' : null, mustChange],
    );
    ids[username] = Number(r.rows[0]!.id);
    if (!active) await backend.db.query('update app.users set active = false where id = $1', [ids[username]]);
  };
  await backend.db.exec(`delete from app.users`); // the office account the schema made on first run
  await add('res', 'resident');
  await add('res2', 'resident');
  await add('admin', 'admin');
  await add('gate', 'gate');
  await add('fresh', 'resident', true);
  await add('off', 'resident', false, false);
  const s = await backend.db.query<{ value: string }>(`select value from app.settings where key = 'pass_code_secret'`);
  secret = Buffer.from(s.rows[0]!.value, 'hex');
});

beforeEach(async () => {
  clock = START;
  await backend.db.exec('delete from app.movements; delete from app.passes; delete from app.counters; delete from app.attempts;');
});

async function requestAndApprove(resident: Awaited<ReturnType<typeof signedIn>>, outAt = clock + 5 * 60_000, hours = 4): Promise<Pass> {
  const created = await resident.req('POST', '/passes', {
    type: 'day_out',
    destination: 'Harohalli',
    purpose: 'Shopping',
    outAt,
    returnBy: outAt + hours * H,
  });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const admin = await signedIn('admin');
  const approved = await admin.req('POST', `/admin/passes/${created.body.pass.id}/approve`, {});
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  return approved.body.pass;
}

describe('sign in', () => {
  test('rejects a wrong password and accepts the right one', async () => {
    const c = client();
    assert.equal((await c.req('POST', '/auth/login', { username: 'res', password: 'nope-nope' })).status, 401);
    assert.equal((await c.req('GET', '/auth/me')).status, 401);
    const ok = await c.req('POST', '/auth/login', { username: ' RES ', password: 'password123' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.role, 'resident');
    assert.match(ok.body.token, /^[\w-]{43}$/);
    assert.equal((await c.req('GET', '/auth/me')).body.user.username, 'res');
    await c.req('POST', '/auth/logout', {});
    assert.equal((await c.req('GET', '/auth/me')).status, 401);
  });

  test('only the token hash is stored', async () => {
    const c = await signedIn('res');
    const rows = await backend.db.query<{ n: number }>('select count(*)::int as n from app.sessions where token_hash = $1', [c.token]);
    assert.equal(rows.rows[0]!.n, 0);
  });

  test('too many wrong passwords lock the username for a while', async () => {
    const c = client();
    for (let i = 0; i < 10; i++) assert.equal((await c.req('POST', '/auth/login', { username: 'res2', password: 'wrong-pass' })).status, 401);
    assert.equal((await c.req('POST', '/auth/login', { username: 'res2', password: 'password123' })).status, 429);
    clock += 16 * 60_000;
    assert.equal((await c.req('POST', '/auth/login', { username: 'res2', password: 'password123' })).status, 200);
  });

  test('turned-off accounts cannot sign in', async () => {
    const res = await client().req('POST', '/auth/login', { username: 'off', password: 'password123' });
    assert.equal(res.status, 403);
  });

  test('a temporary password must be changed before anything else', async () => {
    const c = await signedIn('fresh');
    assert.equal((await c.req('GET', '/passes')).status, 403);
    assert.equal((await c.req('POST', '/auth/password', { next: 'short' })).status, 400);
    const changed = await c.req('POST', '/auth/password', { next: 'a-better-password' });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.user.mustChangePassword, false);
    assert.equal((await c.req('GET', '/passes')).status, 200);
    assert.equal((await client().req('POST', '/auth/login', { username: 'fresh', password: 'a-better-password' })).status, 200);
  });

  test('roles only reach their own API', async () => {
    const res = await signedIn('res');
    assert.equal((await res.req('GET', '/admin/summary')).status, 403);
    assert.equal((await res.req('POST', '/gate/scan', { code: '123456' })).status, 403);
    const gate = await signedIn('gate');
    assert.equal((await gate.req('GET', '/passes')).status, 403);
    assert.equal((await client().req('GET', '/passes')).status, 401);
    assert.equal((await res.req('GET', '/nope')).status, 404);
  });

  test('the tables are not reachable except through api()', async () => {
    const funcs = await backend.db.query<{ proname: string }>(
      `select proname from pg_proc where pronamespace = 'public'::regnamespace and proname = 'api'`,
    );
    assert.equal(funcs.rows.length, 1);
    const sd = await backend.db.query<{ prosecdef: boolean }>(`select prosecdef from pg_proc where oid = 'public.api'::regproc`);
    assert.equal(sd.rows[0]!.prosecdef, true);
  });
});

describe('passes', () => {
  test('full trip: request, approve, show QR, gate scans out and in', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res);
    assert.equal(pass.status, 'approved');
    assert.equal(pass.passNo, 'GP/26-27/1');
    assert.equal(pass.decidedBy, 'ADMIN');

    assert.equal((await scan('MPPASS:1:2:nope')).status, 400);

    clock += 10 * 60_000;
    const code = await res.req('GET', `/passes/${pass.id}/code`);
    assert.equal(code.status, 200);
    assert.equal(code.body.qr, passQr(pass.id), 'the database signs codes the same way');
    assert.match(code.body.short, /^\d{6}$/);
    const out = await scan(code.body.qr);
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.equal(out.body.direction, 'out');
    assert.equal(out.body.pass.status, 'out');
    assert.equal(out.body.pass.actualOutAt, clock);
    assert.equal(out.body.pass.resident.name, 'RES');

    clock += 2 * H;
    const short = (await res.req('GET', `/passes/${pass.id}/code`)).body.short;
    const back = await scan(short.slice(0, 3) + ' ' + short.slice(3));
    assert.equal(back.body.direction, 'in');
    assert.equal(back.body.pass.status, 'returned');

    assert.equal((await scan(passQr(pass.id))).status, 409);
    assert.equal((await res.req('GET', `/passes/${pass.id}/code`)).status, 409, 'a used pass has no QR');

    const gate = await signedIn('gate');
    const activity = await gate.req('GET', '/gate/activity');
    assert.deepEqual(
      activity.body.movements.map((m: any) => m.direction),
      ['in', 'out'],
    );
    assert.equal(activity.body.movements[0].via, 'GATE');
    assert.equal(activity.body.outNow, 0);
  });

  test('pass numbers count up within the financial year', async () => {
    const a = await requestAndApprove(await signedIn('res'));
    const b = await requestAndApprove(await signedIn('res2'));
    assert.equal(a.passNo, 'GP/26-27/1');
    assert.equal(b.passNo, 'GP/26-27/2');
  });

  test('a day out pass lasts up to 6 hours and may cross midnight', async () => {
    const res = await signedIn('res');
    const outAt = Date.UTC(2026, 11, 5, 16, 30); // 22:00 IST
    const body = { type: 'day_out', destination: 'X', purpose: 'Y', outAt };
    const long = await res.req('POST', '/passes', { ...body, returnBy: outAt + 6 * H + 60_000 });
    assert.equal(long.status, 400);
    assert.equal(long.body.error, 'A day out pass can be valid for a maximum of 6 hours.');
    assert.equal((await res.req('POST', '/passes', { ...body, returnBy: outAt + 6 * H })).status, 200);
  });

  test('new pass types follow their own limits', async () => {
    const res = await signedIn('res');
    const base = { destination: 'X', purpose: 'Y', outAt: clock + H };
    const medical = await res.req('POST', '/passes', { ...base, type: 'medical', returnBy: clock + H + 5 * 24 * H });
    assert.equal(medical.status, 200, JSON.stringify(medical.body));
    await res.req('POST', `/passes/${medical.body.pass.id}/cancel`, {});
    const tooLong = await res.req('POST', '/passes', { ...base, type: 'academic', returnBy: clock + H + 8 * 24 * H });
    assert.equal(tooLong.body.error, 'An Academic Pass can be at most 7d.');
    const outAt = Date.UTC(2026, 11, 5, 16, 30); // 22:00 IST
    const commuter = await res.req('POST', '/passes', { ...base, type: 'commuter', outAt, returnBy: outAt + 3 * H });
    assert.match(commuter.body.error, /Regular Commuter Pass must end the same day/);
  });

  test('emergency contact: entered on the pass, else the parent on file', async () => {
    const admin = await signedIn('admin');
    const patched = await admin.req('PATCH', `/admin/users/${ids.res}`, { parentPhone: ' 98450  00000 ' });
    assert.equal(patched.body.user.parentPhone, '98450 00000');
    const res = await signedIn('res');
    const body = { type: 'day_out', destination: 'X', purpose: 'Y', outAt: clock + H, returnBy: clock + 2 * H };
    const plain = await res.req('POST', '/passes', body);
    assert.equal(plain.body.pass.emergencyContact, null);
    assert.equal(plain.body.pass.resident.parentPhone, '98450 00000');
    await res.req('POST', `/passes/${plain.body.pass.id}/cancel`, {});
    const withContact = await res.req('POST', '/passes', { ...body, emergencyContact: '99000 11111' });
    assert.equal(withContact.body.pass.emergencyContact, '99000 11111');
    await admin.req('PATCH', `/admin/users/${ids.res}`, { parentPhone: null });
  });

  test('bad input is refused with a clear message', async () => {
    const res = await signedIn('res');
    const ok = { type: 'day_out', destination: 'X', purpose: 'Y', outAt: clock + H, returnBy: clock + 2 * H };
    const err = async (body: unknown) => (await res.req('POST', '/passes', body)).body.error;
    assert.equal(await err({ ...ok, type: 'party' }), 'Choose a pass type.');
    assert.equal(await err({ ...ok, destination: '  ' }), 'Destination is required.');
    assert.equal(await err({ ...ok, destination: 'x'.repeat(81) }), 'Destination must be at most 80 characters.');
    assert.equal(await err({ ...ok, outAt: 'soon' }), 'Out time must be a time.');
    assert.equal(await err({ ...ok, returnBy: ok.outAt + 17 * H }), 'A day out pass can be valid for a maximum of 6 hours.');
    assert.equal(await err({ ...ok, outAt: clock - H }), 'The out time has already passed.');
  });

  test('overlapping requests are refused, cancelled ones free the slot', async () => {
    const res = await signedIn('res');
    const body = { type: 'day_out', destination: 'X', purpose: 'Y', outAt: clock + H, returnBy: clock + 3 * H };
    const first = await res.req('POST', '/passes', body);
    assert.equal(first.status, 200);
    assert.equal((await res.req('POST', '/passes', { ...body, outAt: clock + 2 * H, returnBy: clock + 4 * H })).status, 409);
    const cancelled = await res.req('POST', `/passes/${first.body.pass.id}/cancel`, {});
    assert.equal(cancelled.body.pass.status, 'cancelled');
    assert.equal((await res.req('POST', '/passes', body)).status, 200);
  });

  test('a pass lets someone out only on its out date (IST)', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res, clock + 24 * H);
    const early = await scan(passQr(pass.id));
    assert.equal(early.status, 409);
    assert.equal(early.body.error, 'Gate pass is valid for exit only on 06 Dec 2026. Date mismatch — exit not allowed.');
    clock = Date.UTC(2026, 11, 5, 18, 31); // 00:01 IST on the 6th
    assert.equal((await scan(passQr(pass.id))).body.direction, 'out');
    clock += 48 * H; // coming back is allowed on any day
    assert.equal((await scan(passQr(pass.id))).body.direction, 'in');
  });

  test('the scanner can look a pass up before confirming', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res);
    const gate = await signedIn('gate');
    const code = passQr(pass.id);
    const look = await gate.req('POST', '/gate/lookup', { code });
    assert.equal(look.body.direction, 'out');
    assert.equal(look.body.pass.status, 'approved', 'looking changes nothing');
    assert.equal((await gate.req('POST', '/gate/scan', { code, direction: 'in' })).status, 409);
    assert.equal((await gate.req('POST', '/gate/scan', { code, direction: 'out' })).body.pass.status, 'out');
    assert.equal((await gate.req('POST', '/gate/scan', { code, direction: 'out' })).status, 409, 'a double tap does not bring them back in');
    assert.equal((await gate.req('POST', '/gate/lookup', { code })).body.direction, 'in');
    assert.equal((await res.req('POST', '/gate/lookup', { code })).status, 403);
  });

  test('the fixed code of a downloaded pass works once out and once in', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res);
    const code = (await res.req('GET', '/passes')).body.passes[0].passCode;
    assert.match(code, new RegExp(`^MPFIX:${pass.id}:[\\w-]{16}$`));
    assert.equal((await scan(code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'))).status, 400);
    clock += H;
    assert.equal((await scan(code)).body.direction, 'out');
    assert.equal((await scan(code)).body.direction, 'in');
    assert.equal((await scan(code)).status, 409);
  });

  test('residents can scan the QR on the gate screen instead', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res);
    const gate = await signedIn('gate');
    const token = (await gate.req('GET', '/gate/qr')).body.qr;
    const go = (c: typeof res, body: unknown) => c.req('POST', `/passes/${pass.id}/scan-gate`, body);
    assert.equal((await go(res, { token: passQr(pass.id) })).status, 400, 'their own QR is not the gate');
    assert.equal((await go(res, { token: token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A') })).status, 400);
    assert.equal((await go(await signedIn('res2'), { token })).status, 404);
    const out = await go(res, { token, direction: 'out' });
    assert.equal(out.body.direction, 'out', JSON.stringify(out.body));
    assert.equal((await go(res, { token, direction: 'out' })).status, 409);
    clock += 2 * 60_000;
    assert.equal((await go(res, { token, direction: 'in' })).status, 400, 'an old photo of the gate QR does not work');
    const fresh = (await gate.req('GET', '/gate/qr')).body.qr;
    assert.equal((await go(res, { token: fresh, direction: 'in' })).body.pass.status, 'returned');
    assert.equal((await gate.req('GET', '/gate/activity')).body.movements[0].via, 'GATE');
    assert.equal((await res.req('GET', '/gate/qr')).status, 403);
  });

  test('unused passes expire after their return time', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res);
    clock = pass.returnBy + 1;
    const list = await res.req('GET', '/passes');
    assert.equal(list.body.passes[0].status, 'expired');
    assert.equal((await scan(passQr(pass.id))).status, 409);
  });

  test('old pass codes stop working', async () => {
    const pass = await requestAndApprove(await signedIn('res'));
    assert.equal((await scan(passQr(pass.id, clock - 4 * PERIOD))).status, 400);
    assert.equal((await scan(passQr(pass.id, clock - PERIOD))).status, 200);
  });

  test('only the gate can scan', async () => {
    const res = await signedIn('res');
    const pass = await requestAndApprove(res);
    assert.equal((await res.req('POST', '/gate/scan', { code: passQr(pass.id) })).status, 403);
  });

  test("residents cannot touch someone else's pass", async () => {
    const pass = await requestAndApprove(await signedIn('res'));
    const other = await signedIn('res2');
    assert.equal((await other.req('GET', `/passes/${pass.id}/code`)).status, 404);
    assert.equal((await other.req('POST', `/passes/${pass.id}/cancel`, {})).status, 404);
  });
});

describe('parent approval', () => {
  test('is a placeholder that the office approval completes', async () => {
    const res = await signedIn('res');
    const admin = await signedIn('admin');
    const ask = async (type: string) =>
      (await res.req('POST', '/passes', { type, destination: 'Home', purpose: 'Festival', outAt: clock + H, returnBy: clock + 5 * H })).body.pass as Pass;
    const leave = await ask('leave');
    assert.equal(leave.parentApproval, 'PENDING');
    assert.equal(leave.parentApprovalOn, null);
    const ok = (await admin.req('POST', `/admin/passes/${leave.id}/approve`, {})).body.pass;
    assert.equal(ok.parentApproval, 'APPROVED');
    assert.equal(ok.parentApprovalOn, clock);
    await res.req('POST', `/passes/${leave.id}/cancel`, {});

    const dayOut = await ask('day_out');
    assert.equal(dayOut.parentApproval, 'NA', 'day out passes only need the warden');
    assert.equal((await admin.req('POST', `/admin/passes/${dayOut.id}/approve`, {})).body.pass.parentApproval, 'NA');
    await res.req('POST', `/passes/${dayOut.id}/cancel`, {});

    const medical = await ask('medical');
    assert.equal((await admin.req('POST', `/admin/passes/${medical.id}/reject`, {})).body.pass.parentApproval, 'PENDING');
  });
});

describe('sign-in details', () => {
  test('residents get their application for the home page, others do not', async () => {
    const me = (await (await signedIn('res')).req('GET', '/auth/me')).body.user;
    assert.match(me.application.no, /^Myposh\/\d\d-\d\d\/\d{4,}$/);
    assert.equal(me.application.fees.hostel, 109000);
    assert.equal('application' in (await (await signedIn('gate')).req('GET', '/auth/me')).body.user, false);
  });
});

describe('profile picture', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  test('set, shown to the gate on a scan, and removed', async () => {
    const res = await signedIn('res');
    assert.equal((await res.req('GET', '/auth/me')).body.user.avatar, null);

    const set = await res.req('POST', '/auth/avatar', { image: PNG });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    assert.equal(set.body.user.avatar, PNG);
    assert.equal((await res.req('GET', '/auth/me')).body.user.avatar, PNG);

    const pass = await requestAndApprove(res);
    assert.equal('avatar' in pass.resident, false, 'pass lists do not carry the picture');
    clock += 10 * 60_000;
    const out = await scan((await res.req('GET', `/passes/${pass.id}/code`)).body.qr);
    assert.equal(out.body.avatar, PNG);

    const removed = await res.req('POST', '/auth/avatar', { image: null });
    assert.equal(removed.body.user.avatar, null);
    assert.equal((await res.req('GET', '/auth/me')).body.user.avatar, null);
  });

  test('only small images are accepted', async () => {
    const res = await signedIn('res2');
    for (const image of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://example.com/a.png', 'data:image/png;base64,<script>', 42]) {
      const r = await res.req('POST', '/auth/avatar', { image });
      assert.equal(r.status, 400, String(image));
    }
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(300_000);
    assert.match((await res.req('POST', '/auth/avatar', { image: big })).body.error, /too large/);
    assert.equal((await call('POST', '/auth/avatar', { image: PNG })).status, 401);
  });
});

describe('admin', () => {
  test('reject, manual out/in and summary', async () => {
    const res = await signedIn('res');
    const admin = await signedIn('admin');
    const created = await res.req('POST', '/passes', {
      type: 'day_out', destination: 'X', purpose: 'Y', outAt: clock, returnBy: clock + H,
    });
    assert.equal((await admin.req('GET', '/admin/summary')).body.pending, 1);
    const rejected = await admin.req('POST', `/admin/passes/${created.body.pass.id}/reject`, { remarks: 'Exams tomorrow' });
    assert.equal(rejected.body.pass.status, 'rejected');
    assert.equal(rejected.body.pass.remarks, 'Exams tomorrow');
    assert.equal((await admin.req('POST', `/admin/passes/${created.body.pass.id}/approve`, {})).status, 409);

    const pass = await requestAndApprove(res);
    const out = await admin.req('POST', `/admin/passes/${pass.id}/mark-out`, {});
    assert.equal(out.body.pass.status, 'out');
    clock = pass.returnBy + 30 * 60_000;
    const summary = (await admin.req('GET', '/admin/summary')).body;
    assert.equal(summary.out, 1);
    assert.equal(summary.overdue, 1);
    const back = await admin.req('POST', `/admin/passes/${pass.id}/mark-in`, {});
    assert.equal(back.body.pass.status, 'returned');

    const history = await admin.req('GET', '/admin/passes?view=history&q=harohalli');
    assert.equal(history.body.passes.length, 1);
    assert.equal((await admin.req('GET', '/admin/passes?view=history&q=50%')).body.passes.length, 0);
    assert.equal((await admin.req('GET', `/admin/passes?view=history&q=%23${pass.id}`)).body.passes[0].id, pass.id);
    assert.equal((await admin.req('GET', '/admin/passes?view=pending')).body.passes.length, 0);
  });

  test('add people, reset passwords, turn accounts off', async () => {
    const admin = await signedIn('admin');
    const created = await admin.req('POST', '/admin/users', {
      name: 'New Person', username: 'newbie', role: 'resident', unit: 'C-9', password: 'temporary1',
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.equal(created.body.user.mustChangePassword, true);
    assert.equal((await admin.req('POST', '/admin/users', { name: 'X', username: 'NEWBIE', role: 'resident', password: 'temporary1' })).status, 409);
    assert.equal((await admin.req('POST', '/admin/users', { name: 'X', username: 'a b', role: 'resident', password: 'temporary1' })).status, 400);

    const newbie = client();
    assert.equal((await newbie.req('POST', '/auth/login', { username: 'newbie', password: 'temporary1' })).status, 200);
    const reset = await admin.req('PATCH', `/admin/users/${created.body.user.id}`, { password: 'another-temp1', unit: 'C-10' });
    assert.equal(reset.body.user.unit, 'C-10');
    assert.equal((await newbie.req('GET', '/auth/me')).status, 401, 'a reset signs them out');
    assert.equal((await newbie.req('POST', '/auth/login', { username: 'newbie', password: 'another-temp1' })).status, 200);
    await admin.req('PATCH', `/admin/users/${created.body.user.id}`, { active: false });
    assert.equal((await newbie.req('GET', '/auth/me')).status, 401, 'turning off signs them out');

    assert.equal((await admin.req('PATCH', `/admin/users/${ids.admin}`, { active: false })).status, 400);
    const people = (await admin.req('GET', '/admin/users')).body.users;
    assert.deepEqual(
      people.slice(-2).map((u: any) => u.username),
      ['newbie', 'off'],
      'turned-off people are listed last',
    );
  });

  test('personal details: the office and the person can set them, one at a time or together', async () => {
    const admin = await signedIn('admin');
    const res = await signedIn('res');
    const stay = { tower: 'Tower - 5', unit: '312', bed: ' C ', moveIn: '2026-08-03', moveOut: '2027-05-28' };
    const set = await admin.req('PATCH', `/admin/users/${ids.res}`, stay);
    assert.equal(set.status, 200, JSON.stringify(set.body));
    const me = (await res.req('GET', '/auth/me')).body.user;
    assert.deepEqual([me.tower, me.unit, me.bed, me.moveIn, me.moveOut], ['Tower - 5', '312', 'C', '2026-08-03', '2027-05-28']);

    const own = await res.req('POST', '/auth/profile', { name: 'New Name', bed: 'A', moveOut: '', username: 'hacker', role: 'admin', active: false });
    assert.equal(own.status, 200, JSON.stringify(own.body));
    const u = own.body.user;
    assert.deepEqual([u.name, u.username, u.role, u.tower, u.bed, u.moveIn, u.moveOut], ['New Name', 'res', 'resident', 'Tower - 5', 'A', '2026-08-03', null]);
    assert.equal((await res.req('GET', '/auth/me')).status, 200, 'still active');

    for (const bad of [{ moveIn: '2026-02-31' }, { moveIn: 'soon' }, { moveOut: '2026-08-02' }, { name: ' ' }, { tower: 'x'.repeat(25) }]) {
      assert.equal((await res.req('POST', '/auth/profile', bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await client().req('POST', '/auth/profile', { name: 'X' })).status, 401);
    assert.equal((await (await signedIn('gate')).req('POST', '/auth/profile', { name: 'X' })).status, 403);

    const added = await admin.req('POST', '/admin/users', { name: 'Second', username: 'second', role: 'resident', password: 'temporary1', parentPhone: '900', ...stay });
    assert.equal(added.body.user.bed, 'C');
    assert.equal(added.body.user.parentPhone, '900');
    assert.equal(added.body.user.moveOut, '2027-05-28');
    const second = client();
    await second.req('POST', '/auth/login', { username: 'second', password: 'temporary1' });
    assert.equal((await second.req('POST', '/auth/profile', { name: 'X' })).status, 403, 'a new password comes first');
    await admin.req('PATCH', `/admin/users/${ids.res}`, { name: 'RES', tower: null, unit: 'A-1', bed: null, moveIn: null, moveOut: null });
  });

  test('residents delete finished passes from their own history; the office keeps them', async () => {
    const res = await signedIn('res');
    const admin = await signedIn('admin');
    const pass = await requestAndApprove(res);
    const list = async () => (await res.req('GET', '/passes')).body.passes.map((p: Pass) => p.id);
    assert.equal((await res.req('POST', `/passes/${pass.id}/delete`)).status, 409, 'approved passes stay');
    assert.deepEqual((await res.req('POST', '/passes/delete-history')).body, { deleted: 0 });
    await admin.req('POST', `/admin/passes/${pass.id}/mark-out`, {});
    assert.equal((await res.req('POST', `/passes/${pass.id}/delete`)).status, 409, 'so do passes in use');
    await admin.req('POST', `/admin/passes/${pass.id}/mark-in`, {});

    assert.equal((await (await signedIn('res2')).req('POST', `/passes/${pass.id}/delete`)).status, 404, "not someone else's");
    assert.deepEqual((await (await signedIn('res2')).req('POST', '/passes/delete-history')).body, { deleted: 0 });
    assert.deepEqual(await list(), [pass.id]);
    assert.deepEqual((await res.req('POST', `/passes/${pass.id}/delete`)).body, { deleted: 1 });
    assert.deepEqual(await list(), []);
    assert.equal((await res.req('POST', `/passes/${pass.id}/delete`)).status, 404);

    const second = await requestAndApprove(res, clock + 24 * H);
    const third = await requestAndApprove(res, clock + 48 * H);
    await res.req('POST', `/passes/${second.id}/cancel`);
    assert.deepEqual((await res.req('POST', '/passes/delete-history')).body, { deleted: 1 });
    assert.deepEqual(await list(), [third.id]);
    const history = (await admin.req('GET', '/admin/passes?view=history')).body.passes.map((p: Pass) => p.id);
    assert.deepEqual(history.sort(), [pass.id, second.id, third.id].sort());
  });
});
