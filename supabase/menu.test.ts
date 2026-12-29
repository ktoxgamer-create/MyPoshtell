// The mess menu: opening the app → the database → the "menu" Edge Function → My Poshtell's server (faked) → the database.
import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import type { Menu, MenuStatus } from '../shared/types.ts';
import { openFakeCloud, type FakeCloud } from './fake-cloud.ts';

const H = 3_600_000;
// 29 Dec 2026, 12:00 IST: the next month is due as well.
const NOW = Date.UTC(2026, 11, 29, 6, 30);

let cloud: FakeCloud;
let res: string;
let warden: string;
let requests: string[] = [];
let password = 'right';
let months: Record<string, unknown> = {};

const meal = (mealType: string, ...names: string[]) => ({ mealType, items: names.map((name, i) => ({ name, isVeg: i > 0, _id: 'x' })) });
const december = (dish: string) => ({
  success: true,
  mealTimings: { BREAKFAST: { start: '07:00', end: '09:00' }, LUNCH: { start: '12:30', end: '14:30' } },
  data: [
    { date: '2026-12-29', isPublished: true, meals: [meal('BREAKFAST', dish, ' Bread Jam ', ''), meal('LUNCH', 'Dal')] },
    { date: '2026-12-30', isPublished: false, meals: [meal('LUNCH', 'Secret')] },
  ],
});

/** My Poshtell's side, as its app uses it. */
function myPoshtell(url: string, init: RequestInit): Response {
  const { pathname, searchParams, host } = new URL(url);
  assert.equal(host, 'api.xendomo.com');
  requests.push(pathname.replace('/api/v1', '') + (searchParams.get('month') ? ` ${searchParams.get('month')}` : ''));
  if (pathname.endsWith('/auth/hostel-info')) return Response.json({ success: true, data: { hostelId: 'hostel007' } });
  if (pathname.endsWith('/auth/login')) {
    assert.deepEqual(JSON.parse(init.body as string), { email: 'someone', password, hostelId: 'hostel007' });
    if (password !== 'right') return Response.json({ success: false, message: 'Invalid credentials' }, { status: 401 });
    return Response.json({ success: true, data: { token: 'their-token', refreshToken: 'r', user: { name: 'Someone' } } });
  }
  assert.equal((init.headers as any).Authorization, 'Bearer their-token');
  const reply = months[searchParams.get('month')!];
  return reply ? Response.json(reply) : Response.json({ success: true, data: [] });
}

const menu = async () => (await cloud.call('GET', '/menu', {}, res)).body as Menu;
const status = async () => (await cloud.call('GET', '/admin/menu', {}, warden)).body as MenuStatus;
/** Runs the function for the database's latest call. */
const run = async () => cloud.deliver((await cloud.outbox()).at(-1)!.body);
const calls = async () => (await cloud.outbox()).length;

before(async () => {
  cloud = await openFakeCloud(myPoshtell);
  await import('./functions/menu/index.ts');
});

beforeEach(async () => {
  await cloud.setNow(NOW);
  await cloud.db.exec(`delete from net.sent; delete from app.menu_days; delete from app.settings where key = 'menu_timings';
    update app.menu_sync set ticket = null, tried_at = null, answered_at = null, done_at = null, problem = null, refused = false`);
  Object.assign(cloud.env, { MYPOSHTELL_ID: 'someone', MYPOSHTELL_PASSWORD: 'right' });
  password = 'right';
  months = { '2026-12': december('Idli') };
  requests = [];
  res = await cloud.signIn('res');
  warden = await cloud.signIn('warden');
});

test('opening the app copies the menu, then once a day', async () => {
  assert.deepEqual((await menu()).days, []);
  assert.equal(await calls(), 1);
  await menu();
  assert.equal(await calls(), 1, 'one update at a time');
  const [call] = await cloud.outbox();
  assert.match(call!.url, /\/functions\/v1\/menu$/);
  assert.deepEqual(await (await run()).json(), { days: 1 });
  assert.deepEqual(requests, ['/auth/hostel-info', '/auth/login', '/mess/menu 2026-12', '/mess/menu 2027-01']);

  const m = await menu();
  assert.deepEqual(m.timings, { BREAKFAST: { start: '07:00', end: '09:00' }, LUNCH: { start: '12:30', end: '14:30' } });
  assert.deepEqual(m.days, [
    { date: '2026-12-29', meals: [
      { type: 'BREAKFAST', items: [{ name: 'Idli', veg: false }, { name: 'Bread Jam', veg: true }] },
      { type: 'LUNCH', items: [{ name: 'Dal', veg: false }] },
    ] },
  ], 'unpublished days and empty names are left out');
  assert.equal(m.updatedAt, NOW);

  requests = [];
  assert.deepEqual(await (await cloud.deliver(call!.body)).json(), { days: 0 });
  assert.deepEqual(requests, [], 'a ticket works once');

  await cloud.setNow(NOW + 19 * H);
  await menu();
  assert.equal(await calls(), 1);
  await cloud.setNow(NOW + 21 * H);
  months = { '2026-12': december('Dosa'), '2027-01': { data: [{ date: '2027-01-01', isPublished: true, meals: [] }] } };
  await menu();
  assert.equal(await calls(), 2);
  await run();
  const next = await menu();
  assert.equal(next.days[0]!.meals[0]!.items[0]!.name, 'Dosa', 'changes come through');
  assert.deepEqual(next.days.map((d) => d.date), ['2026-12-29', '2027-01-01']);
});

test('a refused sign-in keeps the old menu, is shown to the office and is not repeated all day', async () => {
  await menu();
  await run();
  await cloud.setNow(NOW + 21 * H);
  password = cloud.env.MYPOSHTELL_PASSWORD = 'changed';
  await menu();
  await run();
  assert.equal((await menu()).days.length, 1);
  const s = await status();
  assert.equal(s.problem, 'My Poshtell refused the sign-in: Invalid credentials');
  assert.equal(s.updatedAt, NOW);
  await cloud.setNow(NOW + 30 * H);
  await menu();
  assert.equal(await calls(), 2);
  await cloud.setNow(NOW + 42 * H);
  await menu();
  assert.equal(await calls(), 3);

  password = cloud.env.MYPOSHTELL_PASSWORD = 'right';
  await run();
  assert.equal((await status()).problem, null);
});

test('other problems: explained, and tried again after two hours', async () => {
  cloud.env.MYPOSHTELL_ID = undefined;
  await menu();
  await run();
  assert.equal((await status()).problem, 'The secret MYPOSHTELL_ID is not set in Supabase.');
  assert.deepEqual(requests, []);
  cloud.env.MYPOSHTELL_ID = 'someone';
  await cloud.setNow(NOW + 3 * H);
  months = { '2026-12': { success: true, menus: [] } };
  await menu();
  await run();
  assert.match((await status()).problem!, /didn't send the menu for 2026-12/);
  await cloud.db.exec(`update app.settings set value = 'broken' where key = 'menu_url'`);
  await cloud.setNow(NOW + 6 * H);
  assert.deepEqual((await menu()).days, [], 'the app still answers when the network is down');
  await cloud.db.exec(`update app.settings set value = 'https://x/functions/v1/menu' where key = 'menu_url'`);
});

test('an empty answer does not wipe a saved month', async () => {
  await menu();
  await run();
  months = {};
  await cloud.setNow(NOW + 21 * H);
  await menu();
  await run();
  assert.equal((await menu()).days.length, 1);
});

test('"Update now" is for the office, with a short pause between tries', async () => {
  assert.equal((await cloud.call('POST', '/admin/menu/update', {}, res)).status, 403);
  assert.equal((await cloud.call('GET', '/admin/menu', {}, res)).status, 403);
  assert.equal((await cloud.call('GET', '/menu', {}, null)).status, 401);
  assert.equal((await cloud.call('POST', '/admin/menu/update', {}, warden)).body.started, true);
  assert.equal((await cloud.call('POST', '/admin/menu/update', {}, warden)).body.started, false);
  await cloud.setNow(NOW + 30_000);
  assert.equal((await cloud.call('POST', '/admin/menu/update', {}, warden)).body.started, true);
  await run();
  assert.equal((await status()).lastDay, '2026-12-29');
});

test('strangers cannot start it or write a menu', async () => {
  assert.equal((await cloud.deliver({})).status, 400);
  assert.deepEqual(await (await cloud.deliver({ ticket: crypto.randomUUID() })).json(), { days: 0 });
  assert.deepEqual(requests, []);
  await cloud.refusedToStrangers([
    'select public.menu_take(gen_random_uuid())',
    `select public.menu_save('[]', '{}')`,
    `select public.menu_failed('x', false)`,
    'select * from app.menu_days',
  ]);
});
