// End-to-end walk through the Phase 1 marketplace against a running API.
// Needs: dev database (npm run db:start), seeded data, API running with SMS_PROVIDER=console.
//   API_URL=http://localhost:4000/api/v1 npm test -w @buildom/api
import { test } from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
const ADMIN_PHONE = process.env.SEED_ADMIN_PHONE ?? '9800000000';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'admin12345';

const randomPhone = (prefix) => prefix + String(Math.floor(Math.random() * 1e7)).padStart(7, '0');

/** Noon in Nepal, some days ahead: always inside default working hours. */
const noonIn = (days) => {
  const d = new Date(Date.now() + days * 86400_000);
  d.setUTCHours(6, 15, 0, 0);
  return d.toISOString();
};

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

async function signup(role, name) {
  const phone = randomPhone(role === 'WORKER' ? '981' : '984');
  const start = await call('POST', '/auth/signup/start', { body: { phone } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  assert.match(start.data.devCode, /^\d{6}$/);
  const done = await call('POST', '/auth/signup/complete', {
    body: { phone, code: start.data.devCode, fullName: name, password: 'buildom123', role },
  });
  assert.equal(done.status, 201, JSON.stringify(done.data));
  return { phone, token: done.data.accessToken, refreshToken: done.data.refreshToken, user: done.data.user };
}

// A 1x1 PNG, enough to exercise uploads.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

// Kathmandu (customer) and Lalitpur (worker), about 4 km apart.
const KTM = { lat: 27.7172, lng: 85.324 };
const LALITPUR = { lat: 27.6644, lng: 85.3188 };

test('Phase 1 marketplace flow', async (t) => {
  const categories = (await call('GET', '/categories')).data;
  assert.equal(categories.length, 8, 'only the 8 MVP categories are active');
  const plumbing = categories.find((c) => c.slug === 'plumbing');
  assert.equal(plumbing.nameNe, 'प्लम्बिङ', 'Nepali text survives the database round trip');

  const customer = await signup('CUSTOMER', 'Sita Shrestha');
  const worker = await signup('WORKER', 'Ram Bahadur Thapa');
  let workerProfileId;

  await t.test('auth guards', async () => {
    assert.equal((await call('POST', '/auth/login', { body: { phone: customer.phone, password: 'wrongpass1' } })).status, 401);
    assert.equal((await call('POST', '/auth/login', { body: { phone: customer.phone, password: 'buildom123' } })).status, 200);
    assert.equal((await call('POST', '/auth/signup/start', { body: { phone: customer.phone } })).status, 409, 'phone taken');
    assert.equal((await call('GET', '/me')).status, 401, 'no token');
    assert.equal((await call('GET', '/admin/stats', { token: customer.token })).status, 403, 'customer cannot reach admin');
    assert.equal((await call('POST', '/jobs', { token: worker.token, body: {} })).status, 403, 'worker cannot post jobs');
  });

  await t.test('refresh tokens rotate; parallel refreshes are tolerated; logout is final', async () => {
    const [a, b] = await Promise.all([
      call('POST', '/auth/refresh', { body: { refreshToken: customer.refreshToken } }),
      call('POST', '/auth/refresh', { body: { refreshToken: customer.refreshToken } }),
    ]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200, 'second parallel refresh is within the grace window');
    assert.notEqual(a.data.refreshToken, customer.refreshToken, 'token rotated');

    const out = await call('POST', '/auth/logout', { body: { refreshToken: a.data.refreshToken } });
    assert.equal(out.status, 200);
    assert.equal(
      (await call('POST', '/auth/refresh', { body: { refreshToken: a.data.refreshToken } })).status,
      401,
      'a logged-out token never works again, grace or not',
    );
  });

  await t.test('worker onboarding and verification', async () => {
    const profile = await call('PUT', '/worker/profile', {
      token: worker.token,
      body: {
        experienceYears: 8,
        categoryIds: [plumbing.id],
        specializations: ['Leak repair'],
        hourlyRate: 600,
        city: 'Lalitpur',
        baseLat: LALITPUR.lat,
        baseLng: LALITPUR.lng,
        serviceRadiusKm: 10,
      },
    });
    assert.equal(profile.status, 200, JSON.stringify(profile.data));
    workerProfileId = profile.data.id;

    const feed = await call('GET', '/worker/jobs/feed', { token: worker.token });
    assert.equal(feed.data.verified, false, 'unverified workers see no jobs');

    assert.equal((await call('POST', '/worker/verification/submit', { token: worker.token })).status, 400, 'ID document required');

    const form = new FormData();
    form.append('type', 'CITIZENSHIP');
    form.append('file', new Blob([PNG], { type: 'image/png' }), 'id.png');
    const doc = await call('POST', '/worker/documents', { token: worker.token, form });
    assert.equal(doc.status, 201, JSON.stringify(doc.data));
    assert.equal((await call('POST', '/worker/verification/submit', { token: worker.token })).data.status, 'PENDING');

    const admin = await call('POST', '/auth/login', { body: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD } });
    assert.equal(admin.status, 200);
    const queue = await call('GET', '/admin/verifications', { token: admin.data.accessToken });
    assert.ok(queue.data.items.some((w) => w.id === workerProfileId), 'worker is in the queue');

    const file = await fetch(`${API}/admin/documents/${doc.data.id}/file`, {
      headers: { Authorization: `Bearer ${admin.data.accessToken}` },
    });
    assert.equal(file.headers.get('content-type'), 'image/png');
    const noAccess = await fetch(`${API}/admin/documents/${doc.data.id}/file`, {
      headers: { Authorization: `Bearer ${worker.token}` },
    });
    assert.equal(noAccess.status, 403, 'workers cannot open documents through the admin route');

    const trusted = await call('POST', `/admin/workers/${workerProfileId}/verification`, {
      token: admin.data.accessToken,
      body: { decision: 'APPROVE', level: 4 },
    });
    assert.equal(trusted.status, 400, 'Buildom Trusted needs a track record');

    const ok = await call('POST', `/admin/workers/${workerProfileId}/verification`, {
      token: admin.data.accessToken,
      body: { decision: 'APPROVE', level: 2 },
    });
    assert.equal(ok.data.verificationLevel, 2);
  });

  await t.test('search finds the verified worker nearby, not far away', async () => {
    const near = await call('GET', `/providers?categoryId=${plumbing.id}&lat=${KTM.lat}&lng=${KTM.lng}&maxDistanceKm=10`);
    const hit = near.data.items.find((w) => w.id === workerProfileId);
    assert.ok(hit, 'worker found');
    assert.ok(hit.distanceKm > 4 && hit.distanceKm < 7, `distance ${hit.distanceKm}`);
    // Pokhara is ~140 km away.
    const far = await call('GET', `/providers?categoryId=${plumbing.id}&lat=28.2096&lng=83.9856&maxDistanceKm=20`);
    assert.ok(!far.data.items.some((w) => w.id === workerProfileId));
  });

  let bookingId;
  await t.test('job → quote → booking needs provider approval → complete → review', async () => {
    const job = await call('POST', '/jobs', {
      token: customer.token,
      body: {
        categoryId: plumbing.id,
        title: 'Fix leaking kitchen tap',
        description: 'The kitchen tap drips constantly, needs a washer or replacement.',
        addressText: 'House 12, Lazimpat, Kathmandu',
        ...KTM,
        budgetMax: 2000,
      },
    });
    assert.equal(job.status, 201, JSON.stringify(job.data));

    const feed = await call('GET', '/worker/jobs/feed', { token: worker.token });
    const seen = feed.data.items.find((j) => j.id === job.data.id);
    assert.ok(seen, 'job appears in worker feed');
    assert.equal(seen.addressText, 'Lazimpat, Kathmandu', 'house number hidden from workers');

    const quote = await call('POST', `/jobs/${job.data.id}/quotes`, {
      token: worker.token,
      body: { amount: 1500, message: 'Can come tomorrow morning' },
    });
    assert.equal(quote.status, 201, JSON.stringify(quote.data));
    assert.equal((await call('POST', `/jobs/${job.data.id}/quotes`, { token: worker.token, body: { amount: 1400 } })).status, 409, 'one quote per worker');

    const quotes = await call('GET', `/jobs/${job.data.id}/quotes`, { token: customer.token });
    assert.equal(quotes.data.length, 1);

    const booking = await call('POST', `/quotes/${quote.data.id}/accept`, { token: customer.token });
    assert.equal(booking.status, 201, JSON.stringify(booking.data));
    assert.equal(booking.data.status, 'REQUESTED');
    assert.deepEqual(booking.data.availableActions, ['CANCEL']);
    assert.equal(booking.data.worker.user.phone, null, 'phone hidden until accepted');
    bookingId = booking.data.id;

    assert.equal((await call('POST', `/bookings/${bookingId}/actions/ACCEPT`, { token: customer.token, body: {} })).status, 409, 'customer cannot approve');
    const accepted = await call('POST', `/bookings/${bookingId}/actions/ACCEPT`, { token: worker.token, body: {} });
    assert.equal(accepted.data.status, 'CONFIRMED');
    assert.equal(accepted.data.customer.phone, `+977${customer.phone}`, 'phone revealed after acceptance');

    assert.equal((await call('POST', `/bookings/${bookingId}/actions/START`, { token: worker.token, body: {} })).data.status, 'IN_PROGRESS');
    assert.equal((await call('POST', `/bookings/${bookingId}/actions/CANCEL`, { token: customer.token, body: {} })).status, 409, 'cannot cancel work in progress');
    assert.equal((await call('POST', `/bookings/${bookingId}/actions/COMPLETE`, { token: worker.token, body: {} })).data.status, 'COMPLETED');

    const review = await call('POST', `/bookings/${bookingId}/review`, {
      token: customer.token,
      body: { quality: 5, timeliness: 4, professionalism: 5, communication: 5, value: 4, comment: 'Quick and tidy' },
    });
    assert.equal(review.status, 201, JSON.stringify(review.data));
    assert.equal(review.data.overall, 4.6);
    assert.equal((await call('POST', `/bookings/${bookingId}/review`, { token: customer.token, body: review.data })).status, 409);

    const pub = await call('GET', `/providers/${workerProfileId}`);
    assert.equal(pub.data.ratingAvg, 4.6);
    assert.equal(pub.data.jobsCompleted, 1);

    const earnings = await call('GET', '/worker/earnings', { token: worker.token });
    assert.equal(earnings.data.totalEarnings, 1500);
  });

  await t.test('direct booking rejected by the provider', async () => {
    const b = await call('POST', '/bookings/direct', {
      token: customer.token,
      body: {
        targetWorkerId: workerProfileId,
        categoryId: plumbing.id,
        title: 'Install new basin',
        description: 'Bathroom basin replacement, basin already bought.',
        addressText: 'Lazimpat, Kathmandu',
        scheduledAt: noonIn(2),
      },
    });
    assert.equal(b.status, 201, JSON.stringify(b.data));
    const rejected = await call('POST', `/bookings/${b.data.id}/actions/REJECT`, { token: worker.token, body: { reason: 'Busy that day' } });
    assert.equal(rejected.data.status, 'REJECTED');
    const job = await call('GET', `/jobs/${b.data.job.id}`, { token: customer.token });
    assert.equal(job.data.status, 'CANCELLED');
  });

  await t.test('staff rules change behaviour, and only administrators can edit them', async () => {
    const admin = (await call('POST', '/auth/login', { body: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD } })).data.accessToken;
    const before = (await call('GET', '/admin/settings', { token: admin })).data;
    assert.equal((await call('PATCH', '/admin/settings', { token: customer.token, body: { signupsOpen: false } })).status, 403);
    assert.equal((await call('PATCH', '/admin/settings', { token: admin, body: { providerResponseHours: 0 } })).status, 400, 'limits enforced');
    assert.equal((await call('PATCH', '/admin/settings', { token: admin, body: { nope: 1 } })).status, 400, 'unknown key refused');
    try {
      const set = await call('PATCH', '/admin/settings', { token: admin, body: { signupsOpen: false, providerResponseHours: 2, customerCancelCutoffHours: 72 } });
      assert.equal(set.status, 200, JSON.stringify(set.data));
      assert.equal((await call('POST', '/auth/signup/start', { body: { phone: randomPhone('984') } })).status, 403, 'sign-ups closed');

      const b = await call('POST', '/bookings/direct', {
        token: customer.token,
        body: {
          targetWorkerId: workerProfileId, categoryId: plumbing.id, title: 'Unblock drain pipe', description: 'Kitchen drain is blocked and smells.',
          addressText: 'Lazimpat, Kathmandu', scheduledAt: noonIn(2),
        },
      });
      const hours = (new Date(b.data.respondBy) - Date.now()) / 3600_000;
      assert.ok(hours > 1.9 && hours <= 2.01, `respondBy uses the rule, got ${hours}`);
      await call('POST', `/bookings/${b.data.id}/actions/ACCEPT`, { token: worker.token, body: {} });
      const late = await call('POST', `/bookings/${b.data.id}/actions/CANCEL`, { token: customer.token, body: {} });
      assert.equal(late.status, 403, 'inside the 72 hour cut-off');
      assert.equal(late.data.error.message, 'errors.cancelTooLate');
      assert.equal((await call('POST', `/bookings/${b.data.id}/actions/CANCEL`, { token: worker.token, body: {} })).status, 201, 'worker rule is separate');
    } finally {
      await call('PATCH', '/admin/settings', { token: admin, body: before });
    }
  });

  await t.test('hourly, day and emergency bookings are priced by the API', async () => {
    const profile = (extra) => call('PUT', '/worker/profile', {
      token: worker.token,
      body: { experienceYears: 8, categoryIds: [plumbing.id], hourlyRate: 600, city: 'Lalitpur', serviceRadiusKm: 10, ...extra },
    });
    const book = (extra) => call('POST', '/bookings/direct', {
      token: customer.token,
      body: { targetWorkerId: workerProfileId, categoryId: plumbing.id, title: 'Fit new water tank', description: 'Rooftop tank needs new pipes and a float valve.', addressText: 'Lazimpat, Kathmandu', scheduledAt: noonIn(2), ...extra },
    });
    assert.equal((await profile({ workStartHour: 18, workEndHour: 9 })).status, 400, 'end before start');
    assert.equal((await profile({ halfDayRate: 2200, workStartHour: 9, workEndHour: 17 })).status, 200);

    const hourly = await book({ pricingModel: 'HOURLY', hours: 3, budgetMax: 1 });
    assert.equal(hourly.data.agreedAmount, 1800, 'rate x hours, the customer cannot name a price');
    assert.equal((await book({ pricingModel: 'HOURLY' })).status, 400, 'hours required');
    assert.equal((await book({ pricingModel: 'HALF_DAY' })).data.agreedAmount, 2200);
    assert.equal((await book({ pricingModel: 'FULL_DAY' })).data.error.code, 'RATE_NOT_SET');

    const evening = new Date(noonIn(2)); evening.setUTCHours(13);
    assert.equal((await book({ scheduledAt: evening.toISOString() })).data.error.code, 'OUTSIDE_WORKING_HOURS');

    assert.equal((await book({ isEmergency: true })).data.error.code, 'NO_EMERGENCY');
    assert.equal((await profile({ acceptsEmergency: true })).status, 200);
    const admin = (await call('POST', '/auth/login', { body: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD } })).data.accessToken;
    await call('PATCH', '/admin/settings', { token: admin, body: { emergencyFeePercent: 25 } });
    try {
      const e = await book({ isEmergency: true, pricingModel: 'HOURLY', hours: 2 });
      assert.equal(e.data.agreedAmount, 1500, JSON.stringify(e.data));
      assert.equal(e.data.emergencyFee, 300);
      const mins = (new Date(e.data.respondBy) - Date.now()) / 60_000;
      assert.ok(mins > 28 && mins <= 30.1, `emergency answer time, got ${mins}`);
    } finally {
      await call('PATCH', '/admin/settings', { token: admin, body: { emergencyFeePercent: 0 } });
    }
  });

  await t.test('chat: only the two parties write, staff can read, closed bookings are read-only', async () => {
    const b = await call('POST', '/bookings/direct', {
      token: customer.token,
      body: { targetWorkerId: workerProfileId, categoryId: plumbing.id, title: 'Check water pump', description: 'Pump runs but no water comes up.', addressText: 'Lazimpat, Kathmandu', scheduledAt: noonIn(3) },
    });
    const path = `/bookings/${b.data.id}/messages`;
    assert.equal((await call('POST', path, { token: customer.token, body: { body: '  ' } })).status, 400);
    assert.equal((await call('POST', path, { token: customer.token, body: { body: 'के तपाईं बिहान आउन सक्नुहुन्छ?' } })).status, 201);
    await call('POST', path, { token: customer.token, body: { body: 'The gate is blue.' } });
    const notes = (await call('GET', '/me/notifications', { token: worker.token })).data.filter((n) => n.event === 'message.new' && n.entityId === b.data.id);
    assert.equal(notes.length, 1, 'a burst sends one notification');

    const unread = async () => (await call('GET', '/bookings', { token: worker.token })).data.find((x) => x.id === b.data.id).unreadMessages;
    assert.equal(await unread(), 2);
    const seen = await call('GET', path, { token: worker.token });
    assert.equal(await unread(), 0, 'reading clears the count');
    assert.equal(seen.data.messages.length, 2);
    assert.equal(seen.data.messages[0].body, 'के तपाईं बिहान आउन सक्नुहुन्छ?');
    assert.ok((await call('GET', path, { token: customer.token })).data.messages.every((m) => m.readAt), 'read receipts');

    const stranger = await signup('CUSTOMER', 'Rita Basnet');
    assert.equal((await call('GET', path, { token: stranger.token })).status, 404);
    assert.equal((await call('POST', path, { token: stranger.token, body: { body: 'hi' } })).status, 404);
    const admin = (await call('POST', '/auth/login', { body: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD } })).data.accessToken;
    assert.equal((await call('GET', path, { token: admin })).data.canSend, false);
    assert.equal((await call('POST', path, { token: admin, body: { body: 'hi' } })).status, 404);

    await call('POST', `/bookings/${b.data.id}/actions/REJECT`, { token: worker.token, body: {} });
    assert.equal((await call('POST', path, { token: customer.token, body: { body: 'Why?' } })).status, 409);
  });

  await t.test('passwords: change, lock-out, and staff cannot reset by code', async () => {
    const p = await signup('CUSTOMER', 'Maya Lama');
    assert.equal((await call('POST', '/me/password', { token: p.token, body: { currentPassword: 'wrong1234', newPassword: 'newpass123' } })).status, 400);
    assert.equal((await call('POST', '/me/password', { token: p.token, body: { currentPassword: 'buildom123', newPassword: 'newpass123' } })).status, 201);
    assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: p.refreshToken } })).status, 401, 'other devices signed out');
    assert.equal((await call('POST', '/auth/login', { body: { phone: p.phone, password: 'newpass123' } })).status, 200);
    for (let i = 0; i < 10; i++) await call('POST', '/auth/login', { body: { phone: p.phone, password: 'wrongpass1' } });
    assert.equal((await call('POST', '/auth/login', { body: { phone: p.phone, password: 'newpass123' } })).status, 429, 'locked even with the right password');

    // 200 without a code in dev, 403 on a server without real SMS. Never a code.
    const staff = await call('POST', '/auth/password-reset/start', { body: { phone: ADMIN_PHONE } });
    assert.ok([200, 403].includes(staff.status));
    assert.equal(staff.data.devCode, undefined, 'no reset code for staff accounts');
  });

  await t.test('staff accounts, restricted accounts, jobs, reviews and reports', async () => {
    const login = async (phone, password) => (await call('POST', '/auth/login', { body: { phone, password } })).data.accessToken;
    const admin = await login(ADMIN_PHONE, ADMIN_PASSWORD);
    const phone = randomPhone('985');
    const added = await call('POST', '/admin/staff', { token: admin, body: { phone, fullName: 'Nisha Ops', role: 'OPS' } });
    assert.equal(added.status, 201, JSON.stringify(added.data));
    assert.equal((await call('POST', '/admin/staff', { token: admin, body: { phone, fullName: 'Again', role: 'OPS' } })).status, 409);
    const ops = await login(phone, added.data.temporaryPassword);
    assert.ok(ops, 'temporary password works');
    assert.equal((await call('GET', '/admin/staff', { token: ops })).status, 200);
    assert.equal((await call('POST', '/admin/staff', { token: ops, body: { phone: randomPhone('985'), fullName: 'Sneaky', role: 'ADMIN' } })).status, 403, 'ops cannot add staff');
    assert.equal((await call('POST', `/admin/users/${customer.user.id}/temporary-password`, { token: ops })).status, 403);
    assert.equal((await call('PATCH', `/admin/staff/${customer.user.id}`, { token: admin, body: { role: 'ADMIN' } })).status, 404, 'a customer cannot be promoted this way');
    const me = (await call('GET', '/me', { token: admin })).data;
    assert.equal((await call('PATCH', `/admin/staff/${me.id}`, { token: admin, body: { role: 'OPS' } })).status, 400, 'no self-demotion');

    const jobBody = { categoryId: plumbing.id, title: 'Leaking roof pipe', description: 'Water drips from the roof pipe.', addressText: 'Patan, Lalitpur' };
    const r = await signup('CUSTOMER', 'Limited Lama');
    const setStatus = (status) => call('POST', `/admin/users/${r.user.id}/status`, { token: admin, body: { status, reason: 'e2e test' } });
    await setStatus('RESTRICTED');
    assert.equal((await call('POST', '/jobs', { token: r.token, body: jobBody })).data.error.code, 'ACCOUNT_RESTRICTED');
    assert.equal((await call('GET', '/jobs/mine', { token: r.token })).status, 200, 'can still look around');
    await setStatus('ACTIVE');
    assert.equal((await call('POST', '/jobs', { token: r.token, body: jobBody })).status, 201);

    const jobs = (await call('GET', '/admin/jobs?q=limited lama', { token: ops })).data;
    assert.equal(jobs.items[0].title, 'Leaking roof pipe');
    assert.equal((await call('GET', `/admin/jobs/${jobs.items[0].id}`, { token: ops })).data.customer.fullName, 'Limited Lama');

    const mine = (await call('GET', `/admin/bookings?userId=${worker.user.id}&pageSize=100`, { token: ops })).data;
    assert.ok(mine.total > 3 && mine.items.every((b) => b.worker.id === workerProfileId));

    const review = (await call('GET', '/admin/reviews', { token: admin })).data.items.find((x) => x.booking.worker.user.id === worker.user.id);
    await call('POST', `/admin/reviews/${review.id}/hide`, { token: admin, body: { reason: 'e2e test' } });
    assert.equal((await call('GET', `/providers/${workerProfileId}`)).data.ratingCount, 0, 'hidden reviews leave the rating');
    await call('POST', `/admin/reviews/${review.id}/show`, { token: admin });
    assert.equal((await call('GET', `/providers/${workerProfileId}`)).data.ratingAvg, 4.6);

    const day = new Date(Date.now() + 5.75 * 3600_000).toISOString().slice(0, 10);
    const report = (await call('GET', `/admin/reports/bookings?from=${day}&to=${day}`, { token: ops })).data;
    assert.equal(report.rows.length, report.totals.bookings);
    assert.equal(report.services.reduce((s, x) => s + x.value, 0), report.totals.value);
    assert.equal((await call('GET', `/admin/reports/bookings?from=${day}&to=2020-01-01`, { token: ops })).status, 400);
  });

  await t.test('complaints reach the admin', async () => {
    const c = await call('POST', '/complaints', {
      token: customer.token,
      body: { bookingId, type: 'POOR_QUALITY', subject: 'Tap leaking again', description: 'It started dripping again two days later.' },
    });
    assert.equal(c.status, 201, JSON.stringify(c.data));
    const stranger = await signup('CUSTOMER', 'Hari Karki');
    assert.equal(
      (await call('POST', '/complaints', { token: stranger.token, body: { bookingId, type: 'OTHER', subject: 'Not mine', description: 'Should not be allowed here.' } })).status,
      404,
      'only booking participants can complain about it',
    );
    const admin = await call('POST', '/auth/login', { body: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD } });
    assert.equal((await call('GET', '/admin/trends', { token: customer.token })).status, 403);
    const trends = (await call('GET', '/admin/trends', { token: admin.data.accessToken })).data;
    assert.equal(trends.days.length, 14);
    const inDays = trends.days.reduce((s, d) => s + d.bookings, 0);
    assert.equal(inDays, trends.week.bookings.now + trends.week.bookings.before, 'every booking lands on one day and in one week');
    assert.ok(trends.days[13].bookings > 0 && trends.week.customers.now > 0 && trends.week.completedValue.now >= 1500);
    const updated = await call('PATCH', `/admin/complaints/${c.data.id}`, {
      token: admin.data.accessToken,
      body: { status: 'INVESTIGATING' },
    });
    assert.equal(updated.data.status, 'INVESTIGATING');
  });
});
