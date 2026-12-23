// Push, SMS and email settings, tested against stand-ins for the real providers.
// These switch global settings, so they must not run beside the other tests:
//   AAKASH_SMS_URL=http://localhost:4570/sms GOOGLE_TOKEN_URL=http://localhost:4570/token \
//   FCM_URL=http://localhost:4570/fcm npm run start -w @buildom/api
//   npm run test:channels -w @buildom/api
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { after, before, test } from 'node:test';
import { adminToken, call, randomPhone, signup } from './helpers.mjs';

const sms = [];
const pushes = [];
const mails = [];
let smsAnswer = null;
let deadToken = null;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });

const web = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const reply = (status, data) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    if (req.url === '/sms') {
      const f = Object.fromEntries(new URLSearchParams(body));
      if (smsAnswer) return reply(200, smsAnswer);
      if (f.auth_token !== 'good-token') return reply(200, { error: true, message: 'The provided Auth Token is not valid.', data: [] });
      sms.push(f);
      return reply(200, { error: false, message: '1 messages has been queued for delivery', data: { valid: [{ id: 1, mobile: f.to }], invalid: [] } });
    }
    if (req.url === '/token') {
      const [h, p, s] = new URLSearchParams(body).get('assertion').split('.');
      const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, s, 'base64url');
      const claims = JSON.parse(Buffer.from(p, 'base64url'));
      if (!ok || claims.scope !== 'https://www.googleapis.com/auth/firebase.messaging') return reply(400, { error_description: 'Invalid JWT' });
      return reply(200, { access_token: 'google-token', expires_in: 3600 });
    }
    if (req.url === '/fcm/v1/projects/buildom-test/messages:send' && req.headers.authorization === 'Bearer google-token') {
      const { message } = JSON.parse(body);
      if (message.token === deadToken) return reply(404, { error: { message: 'Requested entity was not found.', details: [{ errorCode: 'UNREGISTERED' }] } });
      pushes.push(message);
      return reply(200, { name: 'x' });
    }
    reply(404, {});
  });
});
const mail = net.createServer((c) => {
  let data = false;
  let buf = '';
  let to = '';
  c.write('220 test\r\n');
  c.on('error', () => {});
  c.on('data', (d) => {
    buf += d;
    for (;;) {
      if (data) {
        const end = buf.indexOf('\r\n.\r\n');
        if (end < 0) return;
        mails.push({ to, raw: buf.slice(0, end) });
        buf = buf.slice(end + 5);
        data = false;
        c.write('250 ok\r\n');
      }
      const nl = buf.indexOf('\r\n');
      if (nl < 0) return;
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 2);
      if (/^RCPT TO:<(.*)>/i.test(line)) to = line.match(/<(.*)>/)[1];
      if (/^DATA/i.test(line)) { data = true; c.write('354 go\r\n'); }
      else if (/^QUIT/i.test(line)) c.end('221 bye\r\n');
      else c.write('250 ok\r\n');
    }
  });
});
/** Decodes both parts of a mail so words can be looked up in it. */
const read = (m) => {
  const raw = m.raw.replace(/=\r\n/g, '').replace(/((?:=[0-9A-F]{2})+)/g, (h) => Buffer.from(h.replace(/=/g, ''), 'hex').toString());
  return raw + (raw.match(/^[A-Za-z0-9+/=\r\n]{60,}$/gm) ?? []).map((b) => Buffer.from(b, 'base64').toString()).join('\n');
};
const until = async (check) => {
  for (let i = 0; i < 60; i++) {
    const v = await check();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail('Nothing arrived in time');
};

const googleServices = (name = 'com.buildom.app', project = 'buildom-test') =>
  JSON.stringify({ project_info: { project_id: project, project_number: '123' }, client: [{ client_info: { mobilesdk_app_id: '1:123:android:abc', android_client_info: { package_name: name } }, api_key: [{ current_key: 'public-key' }] }] });
const serviceAccount = JSON.stringify({ type: 'service_account', project_id: 'buildom-test', client_email: 'push@buildom-test.iam', private_key: privateKey });
const EMAIL_ON = { enabled: true, values: { host: '127.0.0.1', port: '4571', fromEmail: 'hello@buildom.test', fromName: 'Buildom' } };

let admin;
const save = (channel, body) => call('PUT', `/admin/channels/${channel}`, { token: admin, body });
const field = (r) => Object.values(r.data.error?.fields ?? {}).join(' ');

before(async () => {
  await Promise.all([new Promise((r) => web.listen(4570, r)), new Promise((r) => mail.listen(4571, r))]);
  admin = await adminToken();
});
after(async () => {
  for (const c of ['push', 'sms', 'email']) await save(c, { enabled: false, values: {} });
  web.close();
  mail.close();
});

test('only administrators can open or change channels', async () => {
  const c = await signup('CUSTOMER', 'Nosy Person');
  assert.equal((await call('GET', '/admin/channels', { token: c.token })).status, 403);
  assert.equal((await call('PUT', '/admin/channels/sms', { token: c.token, body: { enabled: false, values: {} } })).status, 403);
  assert.equal((await call('GET', '/admin/channels')).status, 401);
});

test('a channel cannot be switched on half filled in', async () => {
  const r = await save('email', { enabled: true, values: { host: 'smtp.example.com' } });
  assert.equal(r.status, 400);
  assert.match(field(r), /Send from/);
  assert.equal((await save('email', { enabled: false, values: { port: 'abc' } })).status, 400);
});

test('SMS: the token stays secret, codes go out by text and are no longer handed to the app', async () => {
  assert.equal((await save('sms', { enabled: true, values: { authToken: 'bad-token', dailyLimit: '0' } })).status, 200);
  const bad = await call('POST', '/admin/channels/sms/test', { token: admin, body: { to: '9841234567' } });
  assert.match(field(bad), /Auth Token is not valid/);

  // A failed text says so, and does not make the person wait before trying again.
  const phone = randomPhone('984');
  const failed = await call('POST', '/auth/signup/start', { body: { phone } });
  assert.equal(failed.status, 503);
  assert.equal(failed.data.error.message, 'errors.smsFailed');

  const saved = await save('sms', { enabled: true, values: { authToken: 'good-token', dailyLimit: '0' } });
  assert.ok(!JSON.stringify(saved.data).includes('good-token'));
  assert.deepEqual(saved.data.channels.sms.fields.authToken, { saved: true });
  assert.ok(!JSON.stringify((await call('GET', '/admin/activity', { token: admin })).data).includes('good-token'));
  // Saving again without retyping the token keeps it.
  assert.equal((await save('sms', { enabled: true, values: { dailyLimit: '0' } })).data.channels.sms.ready, true);

  const start = await call('POST', '/auth/signup/start', { body: { phone } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  assert.equal(start.data.devCode, undefined);
  const text = sms.at(-1);
  assert.equal(text.to, phone);
  const code = text.text.match(/\d{6}/)[0];
  const done = await call('POST', '/auth/signup/complete', { body: { phone, code, fullName: 'Text Person', password: 'buildom123', role: 'CUSTOMER' } });
  assert.equal(done.status, 201);

  const reset = await call('POST', '/auth/password-reset/start', { body: { phone } });
  assert.equal(reset.data.via, 'sms');
  assert.equal(reset.data.devCode, undefined);

  smsAnswer = { error: false, message: '', data: { valid: [], invalid: [{ mobile: phone }] } };
  assert.match(field(await call('POST', '/admin/channels/sms/test', { token: admin, body: { to: phone } })), /does not accept/);
  smsAnswer = null;
  await save('sms', { enabled: true, values: { dailyLimit: '1' } });
  assert.match(field(await call('POST', '/admin/channels/sms/test', { token: admin, body: { to: phone } })), /limit of 1/);

  await save('sms', { enabled: false, values: { dailyLimit: '500' } });
  const off = await call('POST', '/auth/signup/start', { body: { phone: randomPhone('984') } });
  assert.match(off.data.devCode, /^\d{6}$/);
});

let person;
test('email: confirmed with a code, and nobody can take a confirmed address', async () => {
  person = await signup('CUSTOMER', 'Mail Person');
  const email = `mail${Date.now()}@example.com`;
  assert.equal((await call('POST', '/me/email/start', { token: person.token, body: { email } })).status, 409);
  assert.equal((await save('email', EMAIL_ON)).status, 200);
  assert.equal((await call('GET', '/config')).data.email, true);
  assert.equal((await call('POST', '/admin/channels/email/test', { token: admin, body: { to: 'boss@example.com' } })).status, 200);
  assert.equal(mails.at(-1).to, 'boss@example.com');

  // Someone typed this address on their profile without confirming it.
  const squatter = await signup('CUSTOMER', 'Email Squatter');
  assert.equal((await call('PATCH', '/me', { token: squatter.token, body: { email } })).status, 200);

  assert.equal((await call('POST', '/me/email/start', { token: person.token, body: { email: email.toUpperCase() } })).status, 200);
  const sent = mails.at(-1);
  assert.equal(sent.to, email);
  const code = read(sent).match(/code is (\d{6})/)[1];
  assert.equal((await call('POST', '/me/email/confirm', { token: person.token, body: { email, code: code === '000000' ? '111111' : '000000' } })).status, 400);
  const me = await call('POST', '/me/email/confirm', { token: person.token, body: { email, code } });
  assert.equal(me.status, 200, JSON.stringify(me.data));
  assert.equal(me.data.email, email);
  assert.ok(me.data.emailVerifiedAt);
  assert.equal((await call('GET', '/me', { token: squatter.token })).data.email, null);
  const taken = await call('PATCH', '/me', { token: squatter.token, body: { email } });
  assert.equal(taken.status, 409);
  assert.equal(taken.data.error.message, 'errors.emailTaken');
  // Changing the address means confirming again.
  const other = await signup('CUSTOMER', 'Other Person');
  await call('PATCH', '/me', { token: other.token, body: { email: `x${email}` } });
  assert.equal((await call('GET', '/me', { token: other.token })).data.emailVerifiedAt, null);
});

test('push: rejects the wrong files, then reaches the phone of whoever is logged in', async () => {
  assert.match(field(await save('push', { enabled: false, values: { googleServices: '{"a":' } })), /not complete/);
  assert.match(field(await save('push', { enabled: false, values: { googleServices: googleServices('com.other') } })), /no Android app named com.buildom.app/);
  assert.match(field(await save('push', { enabled: false, values: { googleServices: googleServices(), serviceAccount: '{}' } })), /not a service account/);
  assert.match(field(await save('push', { enabled: true, values: { googleServices: googleServices('com.buildom.app', 'another'), serviceAccount } })), /different Firebase projects/);
  assert.equal((await call('GET', '/config')).data.push, null);
  const ok = await save('push', { enabled: true, values: { googleServices: googleServices(), serviceAccount } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.ok(!JSON.stringify(ok.data).includes('PRIVATE KEY'));
  assert.deepEqual((await call('GET', '/config')).data.push, { projectId: 'buildom-test', senderId: '123', appId: '1:123:android:abc', apiKey: 'public-key' });

  const token = `phone-${Date.now()}-abcdefghijklmnop`;
  const noPhone = await call('POST', '/admin/channels/push/test', { token: admin, body: { to: person.phone } });
  assert.match(field(noPhone), /not logged in on a phone/);
  assert.equal((await call('POST', '/me/push-token', { token: person.token, body: { token } })).status, 200);
  assert.equal((await call('POST', '/admin/channels/push/test', { token: admin, body: { to: person.phone } })).status, 200);
  assert.equal(pushes.at(-1).token, token);
  assert.equal(pushes.at(-1).android.notification.channel_id, 'default');

  // Someone else logs in on the same phone: it is theirs now, and logging out ends it.
  const next = await signup('CUSTOMER', 'Next Person');
  await call('POST', '/me/push-token', { token: next.token, body: { token } });
  assert.equal((await call('POST', '/admin/channels/push/test', { token: admin, body: { to: person.phone } })).status, 400);
  await call('POST', '/auth/logout', { body: { refreshToken: next.refreshToken, pushToken: token } });
  assert.equal((await call('POST', '/admin/channels/push/test', { token: admin, body: { to: next.phone } })).status, 400);

  // The app was removed from a phone: Google says so and the phone is forgotten.
  deadToken = `dead-${token}`;
  await call('POST', '/me/push-token', { token: person.token, body: { token: deadToken } });
  assert.match(field(await call('POST', '/admin/channels/push/test', { token: admin, body: { to: person.phone } })), /removed/);
  assert.match(field(await call('POST', '/admin/channels/push/test', { token: admin, body: { to: person.phone } })), /not logged in/);
  await call('POST', '/me/push-token', { token: person.token, body: { token } });
});

test('updates go only where staff sent them, in the language of the person', async () => {
  const { routes } = (await call('GET', '/admin/channels', { token: admin })).data;
  assert.equal(routes.account.sms, false);
  await save('sms', { enabled: true, values: { dailyLimit: '0' } });
  await call('PATCH', '/me', { token: person.token, body: { locale: 'ne' } });
  const report = async () => {
    const c = await call('POST', '/complaints', { token: person.token, body: { type: 'OTHER', subject: 'Channel test', description: 'Checking where updates are sent.' } });
    assert.equal(c.status, 201, JSON.stringify(c.data));
    return call('PATCH', `/admin/complaints/${c.data.id}`, { token: admin, body: { status: 'INVESTIGATING' } });
  };
  const counts = [sms.length, pushes.length, mails.length];
  assert.equal((await report()).status, 200);
  const push = await until(() => pushes[counts[1]]);
  assert.match(push.notification.title, /[\u0900-\u097F]/);
  assert.equal(push.data.entityType, 'Complaint');
  const letter = await until(() => mails[counts[2]]);
  assert.match(read(letter), /[\u0900-\u097F]/);
  assert.equal(sms.length, counts[0]);

  const next = structuredClone(routes);
  next.account = { push: false, sms: true, email: true };
  assert.equal((await call('PUT', '/admin/channels/routes', { token: admin, body: next })).status, 200);
  await call('PATCH', '/me', { token: person.token, body: { emailUpdates: false } });
  await report();
  await until(() => sms[counts[0]]);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(pushes.length, counts[1] + 1);
  assert.equal(mails.length, counts[2] + 1); // the person turned email off
  await call('PUT', '/admin/channels/routes', { token: admin, body: routes });

  const log = await call('GET', '/admin/channels/deliveries', { token: admin });
  assert.ok(log.data.items.some((d) => d.channel === 'SMS' && d.event === 'complaint.updated' && d.ok));
  assert.ok(!JSON.stringify(log.data).includes(person.phone));
  const failed = await call('GET', '/admin/channels/deliveries?failed=1', { token: admin });
  assert.ok(failed.data.items.length && failed.data.items.every((d) => !d.ok && d.error));
});
