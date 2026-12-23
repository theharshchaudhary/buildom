// Contractors, engineers and architects, and customers' building projects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminToken, call, signup, verifiedWorker } from './helpers.mjs';

test('Professionals and projects', async (t) => {
  const categories = (await call('GET', '/categories')).data;
  const engineering = categories.find((c) => c.slug === 'engineering');
  const admin = await adminToken();
  const [customer, other, engineer] = await Promise.all([
    signup('CUSTOMER', 'Asha Gurung'),
    signup('CUSTOMER', 'Not Asha'),
    verifiedWorker('Dipak Joshi', [engineering.id], { providerType: 'ENGINEER', companyName: `Joshi Structures ${Date.now()}`, licenseNo: 'NEC-1234' }),
  ]);
  const c = (m, p, body) => call(m, p, { token: customer.token, body });

  await t.test('professionals are found by type and company, and a changed licence is checked again', async () => {
    const profile = (await call('GET', '/worker/profile', { token: engineer.token })).data;
    const found = await call('GET', `/providers?type=ENGINEER&q=${encodeURIComponent(profile.companyName)}`);
    assert.deepEqual(found.data.items.map((p) => p.id), [engineer.profileId]);
    assert.equal((await call('GET', `/providers?type=ARCHITECT&q=${encodeURIComponent(profile.companyName)}`)).data.total, 0);
    const shown = async () => (await call('GET', `/providers/${engineer.profileId}`)).data.licenseNo;
    assert.equal(await shown(), null, 'not shown until staff check it');
    await call('POST', `/admin/workers/${engineer.profileId}/verification`, { token: admin, body: { decision: 'APPROVE', level: 3 } });
    assert.equal(await shown(), 'NEC-1234');
    const put = (extra) => call('PUT', '/worker/profile', { token: engineer.token, body: { experienceYears: 6, categoryIds: [engineering.id], city: 'Lalitpur', ...extra } });
    assert.equal((await put({})).data.verificationLevel, 3, 'other edits, and older apps, change nothing');
    const changed = (await put({ licenseNo: 'NEC-9999' })).data;
    assert.deepEqual([changed.verificationLevel, changed.verificationStatus], [2, 'PENDING']);
    assert.equal(await shown(), null);
  });

  await t.test('a project adds up its estimate, spending and payments, and is private', async () => {
    const p = (await c('POST', '/projects', { name: 'House in Bhaisepati', type: 'NEW_BUILD', areaSqft: 1200, budget: 4000000 })).data;
    assert.equal(p.stages.length, 8);
    const at = `/projects/${p.id}`;
    await c('POST', `${at}/items`, { kind: 'MATERIAL', name: 'Cement', unit: 'bags', quantity: 400, rate: 750 });
    await c('POST', `${at}/items`, { kind: 'MATERIAL', name: 'Sand', unit: 'cu m', quantity: 12.5, rate: 3000 });
    assert.equal((await c('POST', `${at}/items`, { kind: 'MATERIAL', name: 'Gold', unit: 'kg', quantity: 10000000, rate: 100000000 })).status, 400);
    await c('POST', `${at}/expenses`, { kind: 'OTHER', title: 'Soil test', amount: 15000 });
    const now = (await c('PATCH', `${at}/stages/${p.stages[0].id}`, { done: true })).data;
    assert.deepEqual([now.estimate, now.spent, now.stages.filter((s) => s.done).length], [337500, 15000, 1]);

    const job = { categoryId: engineering.id, title: 'Structural drawings', description: 'Drawings for a 2.5 storey house.', addressText: 'Bhaisepati, Lalitpur', projectId: p.id };
    assert.equal((await call('POST', '/jobs', { token: other.token, body: job })).status, 404, "not someone else's project");
    const j = (await c('POST', '/jobs', job)).data;
    const q = (await call('POST', `/jobs/${j.id}/quotes`, { token: engineer.token, body: { amount: 40000 } })).data;
    const b = (await c('POST', `/quotes/${q.id}/accept`, { amount: 40000 })).data;
    await call('POST', `/bookings/${b.id}/actions/ACCEPT`, { token: engineer.token, body: {} });
    await c('POST', `/bookings/${b.id}/payments`, { amount: 10000, method: 'BANK' });
    assert.equal((await c('GET', at)).data.spent, 15000, 'unconfirmed payments do not count');
    await call('POST', `/bookings/${b.id}/payments`, { token: engineer.token, body: { amount: 25000, method: 'CASH' } });
    assert.equal((await c('GET', at)).data.spent, 40000);
    const seen = (await call('GET', `/worker/jobs/feed`, { token: engineer.token })).data.items;
    assert.ok(seen.every((x) => x.project === undefined), 'workers do not see project money');

    for (const [m, path, body] of [['GET', at], ['PATCH', at, { name: 'Mine now' }], ['DELETE', at], ['POST', `${at}/expenses`, { kind: 'OTHER', title: 'Hack', amount: 1 }]]) {
      assert.equal((await call(m, path, { token: other.token, body })).status, 404, `${m} ${path}`);
    }
    assert.equal((await call('GET', '/admin/projects', { token: customer.token })).status, 403);
    const row = (await call('GET', '/admin/projects?q=Bhaisepati', { token: admin })).data.items.find((x) => x.id === p.id);
    assert.deepEqual([row.spent, row.jobs.length], [40000, 1]);
    assert.equal((await c('DELETE', at)).status, 200);
    assert.equal((await c('GET', `/jobs/${j.id}`)).status, 200, 'the job stays');
  });
});
