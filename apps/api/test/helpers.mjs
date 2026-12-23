// Helpers shared by the end-to-end tests.
import assert from 'node:assert/strict';

export const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
export const ADMIN_PHONE = process.env.SEED_ADMIN_PHONE ?? '9800000000';
export const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'admin12345';

export const randomPhone = (prefix) => prefix + String(Math.floor(Math.random() * 1e7)).padStart(7, '0');

/** Noon in Nepal, some days ahead: always inside default working hours. */
export const noonIn = (days) => {
  const d = new Date(Date.now() + days * 86400_000);
  d.setUTCHours(6, 15, 0, 0);
  return d.toISOString();
};

export async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

export async function signup(role, name) {
  const phone = randomPhone(role === 'WORKER' ? '981' : '984');
  let start = await call('POST', '/auth/signup/start', { body: { phone } });
  // Another test file switches sign-ups off for a moment to check that rule.
  for (let i = 0; i < 20 && start.data.error?.code === 'SIGNUPS_CLOSED'; i++) {
    await new Promise((r) => setTimeout(r, 250));
    start = await call('POST', '/auth/signup/start', { body: { phone } });
  }
  assert.equal(start.status, 200, JSON.stringify(start.data));
  assert.match(start.data.devCode, /^\d{6}$/);
  const done = await call('POST', '/auth/signup/complete', {
    body: { phone, code: start.data.devCode, fullName: name, password: 'buildom123', role },
  });
  assert.equal(done.status, 201, JSON.stringify(done.data));
  return { phone, token: done.data.accessToken, refreshToken: done.data.refreshToken, user: done.data.user };
}

// A 1x1 PNG, enough to exercise uploads.
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

// Kathmandu (customer) and Lalitpur (worker), about 4 km apart.
export const KTM = { lat: 27.7172, lng: 85.324 };
export const LALITPUR = { lat: 27.6644, lng: 85.3188 };

/** A worker who can take jobs in the given services. */
export async function verifiedWorker(name, categoryIds, profile = {}) {
  const w = await signup('WORKER', name);
  const p = await call('PUT', '/worker/profile', {
    token: w.token,
    body: { experienceYears: 5, categoryIds, hourlyRate: 500, city: 'Lalitpur', baseLat: LALITPUR.lat, baseLng: LALITPUR.lng, serviceRadiusKm: 20, ...profile },
  });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const form = new FormData();
  form.append('type', 'CITIZENSHIP');
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'id.png');
  assert.equal((await call('POST', '/worker/documents', { token: w.token, form })).status, 201);
  await call('POST', '/worker/verification/submit', { token: w.token });
  const admin = await adminToken();
  const ok = await call('POST', `/admin/workers/${p.data.id}/verification`, { token: admin, body: { decision: 'APPROVE', level: 2 } });
  assert.equal(ok.data.verificationLevel, 2, JSON.stringify(ok.data));
  return { ...w, profileId: p.data.id };
}

export const adminToken = async () => (await call('POST', '/auth/login', { body: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD } })).data.accessToken;
