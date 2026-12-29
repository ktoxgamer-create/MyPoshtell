// A new request → the database → the "notify" Edge Function → Firebase, with the network faked at both ends.
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { before, beforeEach, test } from 'node:test';
import { openFakeCloud, type FakeCloud } from './fake-cloud.ts';

const H = 3_600_000;
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  project_id: 'demo-project',
  client_email: 'sender@demo-project.iam.gserviceaccount.com',
  private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
};

let cloud: FakeCloud;
let sent: { token: string; notification: { title: string; body: string }; data: { path: string } }[] = [];
let signIns = 0;
const removed = 'phone-with-app-removed';

let day = 0;
/** Residents may only have one pass at a time, so each request is for another day. */
const ask = (token: string) => {
  const outAt = Date.now() + ++day * 24 * H;
  return cloud.call('POST', '/passes', { type: 'medical', destination: 'Apollo Clinic', purpose: 'Check-up', outAt, returnBy: outAt + 3 * H }, token);
};

/** Google's side: the sign-in, and Firebase. */
function google(url: string, init: RequestInit): Response {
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
}

before(async () => {
  cloud = await openFakeCloud(google);
  cloud.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(account);
  await import('./functions/notify/index.ts');
});

beforeEach(async () => {
  await cloud.db.exec('delete from net.sent; delete from app.sessions; delete from app.push_jobs; delete from app.passes');
  sent = [];
});

test('a new request reaches every signed-in office phone, once', async () => {
  const warden = await cloud.signIn('warden');
  const warden2 = await cloud.signIn('warden2');
  for (const [token, session] of [['phone-1', warden], ['phone-1', warden], ['phone-2', warden2], [removed, warden2]]) {
    assert.equal((await cloud.call('POST', '/admin/devices', { token }, session!)).status, 200);
  }
  const pass = (await ask(await cloud.signIn('res'))).body.pass;

  const calls = await cloud.outbox();
  assert.equal(calls.length, 1);
  assert.match(calls[0]!.url, /\/functions\/v1\/notify$/);
  assert.deepEqual(Object.keys(calls[0]!.body), ['job'], 'nothing personal in the call itself');
  assert.deepEqual(await (await cloud.deliver(calls[0]!.body)).json(), { sent: 2, failed: 0 });
  assert.deepEqual(sent.map((m) => m.token).sort(), ['phone-1', 'phone-2']);
  assert.equal(sent[0]!.notification.title, 'New gate pass request');
  assert.match(sent[0]!.notification.body, /^RES \(A-1\): Medical Pass to Apollo Clinic, \d\d \w{3} at /);
  assert.equal(sent[0]!.data.path, `/requests?open=${pass.id}`);
  assert.equal(await cloud.count('devices'), 2, 'the phone without the app is forgotten');

  sent = [];
  assert.deepEqual(await (await cloud.deliver(calls[0]!.body)).json(), { sent: 0 }, 'a repeated call sends nothing');
  assert.equal(sent.length, 0);

  await ask(await cloud.signIn('res'));
  await cloud.deliver((await cloud.outbox())[1]!.body);
  assert.equal(sent.length, 2);
  assert.equal(signIns, 1, 'the Google sign-in is reused');
});

test('only office accounts can register a phone, and signing out removes it', async () => {
  assert.equal((await cloud.call('POST', '/admin/devices', { token: 'x' }, await cloud.signIn('res'))).status, 403);
  assert.equal((await cloud.call('POST', '/admin/devices', { token: 'x' }, await cloud.signIn('gate'))).status, 403);
  assert.equal((await cloud.call('POST', '/admin/devices', { token: 'x' }, null)).status, 401);
  const warden = await cloud.signIn('warden');
  assert.equal((await cloud.call('POST', '/admin/devices', {}, warden)).status, 400);
  await cloud.call('POST', '/admin/devices', { token: 'phone-1' }, warden);
  await cloud.call('POST', '/auth/logout', {}, warden);
  assert.equal(await cloud.count('devices'), 0);
  assert.equal((await ask(await cloud.signIn('res'))).status, 200);
  assert.equal((await cloud.outbox()).length, 0);
});

test('a request is saved even when notifications are broken', async () => {
  await cloud.call('POST', '/admin/devices', { token: 'phone-1' }, await cloud.signIn('warden'));
  await cloud.db.exec(`update app.settings set value = 'broken' where key = 'push_url'`);
  assert.equal((await ask(await cloud.signIn('res'))).status, 200);
  assert.equal(await cloud.count('passes'), 1);
  assert.equal(await cloud.count('push_jobs'), 0);
});

test('strangers learn nothing from the function or the database', async () => {
  assert.equal((await cloud.deliver({})).status, 400);
  assert.equal((await cloud.deliver({ job: "x' or 1=1" })).status, 400);
  assert.deepEqual(await (await cloud.deliver({ job: crypto.randomUUID() })).json(), { sent: 0 });
  await cloud.refusedToStrangers(['select public.push_take(gen_random_uuid())', `select public.push_gone(array['phone-1'])`, 'select * from app.devices']);
});
