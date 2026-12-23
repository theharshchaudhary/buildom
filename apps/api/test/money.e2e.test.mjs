// Agreeing on a price, recording payments and commission. Same setup as marketplace.e2e.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KTM, adminToken, call, signup, verifiedWorker } from './helpers.mjs';

test('Prices, payments and commission', async (t) => {
  const plumbing = (await call('GET', '/categories')).data.find((c) => c.slug === 'plumbing');
  const admin = await adminToken();
  const [customer, stranger, worker] = await Promise.all([signup('CUSTOMER', 'Maya Rai'), signup('CUSTOMER', 'Someone Else'), verifiedWorker('Kiran Magar', [plumbing.id])]);
  const c = (m, p, body) => call(m, p, { token: customer.token, body });
  const w = (m, p, body) => call(m, p, { token: worker.token, body });
  let bookingId;

  await t.test('a quote price can be negotiated, and a stale price is never accepted', async () => {
    const job = (await c('POST', '/jobs', { categoryId: plumbing.id, title: 'Replace water tank valve', description: 'The valve on the roof tank is stuck.', addressText: 'House 3, Baneshwor, Kathmandu', ...KTM })).data;
    const quote = (await w('POST', `/jobs/${job.id}/quotes`, { amount: 3000 })).data;
    assert.equal((await call('POST', `/quotes/${quote.id}/counter`, { token: stranger.token, body: { amount: 1 } })).status, 404, 'only the job owner');
    assert.equal((await c('POST', `/quotes/${quote.id}/counter`, { amount: 2000 })).status, 201);
    assert.equal((await w('GET', '/worker/quotes')).data[0].counterAmount, 2000);
    assert.equal((await w('POST', `/quotes/${quote.id}/counter/decline`)).status, 201);
    const kept = (await c('GET', `/jobs/${job.id}/quotes`)).data[0];
    assert.deepEqual([kept.amount, kept.counterAmount, kept.counterDeclined], [3000, null, true]);
    await c('POST', `/quotes/${quote.id}/counter`, { amount: 2400 });
    assert.equal((await w('POST', `/quotes/${quote.id}/price`, { amount: 2500 })).status, 201);
    assert.equal((await c('POST', `/quotes/${quote.id}/accept`, { amount: 3000 })).data.error.code, 'PRICE_CHANGED');
    const b = await c('POST', `/quotes/${quote.id}/accept`, { amount: 2500 });
    assert.equal(b.status, 201, JSON.stringify(b.data));
    assert.equal(b.data.agreedAmount, 2500);
    bookingId = b.data.id;
    assert.equal((await w('POST', `/quotes/${quote.id}/price`, { amount: 9000 })).status, 404, 'locked once accepted');
  });

  await t.test('the worker can ask for a new price; the customer decides', async () => {
    assert.equal((await w('POST', `/bookings/${bookingId}/price`, { amount: 3000 })).data.error.code, 'PRICE_LOCKED', 'not before accepting');
    await w('POST', `/bookings/${bookingId}/actions/ACCEPT`, {});
    assert.equal((await w('POST', `/bookings/${bookingId}/price`, { amount: 3000, reason: 'Pipe is broken too' })).status, 201);
    assert.equal((await c('POST', `/bookings/${bookingId}/price/accept`, { amount: 2900 })).data.error.code, 'PRICE_CHANGED');
    assert.equal((await w('POST', `/bookings/${bookingId}/price/accept`, { amount: 3000 })).status, 403, 'workers cannot accept their own price');
    assert.equal((await c('POST', `/bookings/${bookingId}/price/accept`, { amount: 3000 })).data.agreedAmount, 3000);
  });

  await t.test('payments are confirmed by the worker and never exceed the price', async () => {
    const pay = (amount) => c('POST', `/bookings/${bookingId}/payments`, { amount, method: 'ESEWA', reference: 'TX1' });
    const [a, b] = await Promise.all([pay(2000), pay(2000)]);
    assert.deepEqual([a.status, b.status].sort(), [201, 400], 'two payments at once cannot both pass the limit');
    const first = (await c('GET', `/bookings/${bookingId}`)).data.payments[0];
    assert.deepEqual([first.status, first.recordedByRole], ['PENDING', 'CUSTOMER']);
    assert.equal((await c('POST', `/payments/${first.id}/confirm`)).status, 403, 'customers cannot confirm');
    assert.equal((await w('POST', `/payments/${first.id}/reject`)).status, 201);
    assert.equal((await w('POST', `/payments/${first.id}/confirm`)).status, 409, 'answered once');
    await pay(1000);
    const second = (await w('GET', `/bookings/${bookingId}`)).data.payments[1];
    assert.equal((await w('POST', `/payments/${second.id}/confirm`)).status, 201);
    assert.equal((await w('POST', `/bookings/${bookingId}/price`, { amount: 500 })).data.error.code, 'BELOW_PAID');
    assert.equal((await w('POST', `/bookings/${bookingId}/payments`, { amount: 2000, method: 'CASH' })).data.payments[2].status, 'CONFIRMED');
    assert.equal((await call('GET', `/bookings/${bookingId}`, { token: stranger.token })).status, 404);
  });

  await t.test('commission is fixed when the job completes and staff can collect it', async () => {
    const before = (await call('GET', '/admin/settings', { token: admin })).data;
    const set = (v) => call('PATCH', '/admin/settings', { token: admin, body: { commissionPercent: v } });
    assert.equal((await set(10)).status, 200);
    try {
      await w('POST', `/bookings/${bookingId}/actions/START`, {});
      await w('POST', `/bookings/${bookingId}/actions/COMPLETE`, {});
    } finally {
      await set(before.commissionPercent);
    }
    const e = (await w('GET', '/worker/earnings')).data;
    assert.deepEqual([e.totalEarnings, e.received, e.commissionDue], [3000, 3000, 300]);
    assert.equal((await c('GET', `/bookings/${bookingId}`)).data.commissionAmount, undefined, 'customers do not see it');
    const row = (await call('GET', '/admin/commission', { token: admin })).data.rows.find((r) => r.workerId === worker.profileId);
    assert.equal(row.amount, 300);
    const collect = (amount) => call('POST', `/admin/commission/${worker.profileId}/collect`, { token: admin, body: { amount, reference: 'Test' } });
    assert.equal((await collect(200)).status, 409);
    assert.equal((await collect(300)).status, 201);
    assert.equal((await w('GET', '/worker/earnings')).data.commissionDue, 0);
    assert.equal((await call('GET', '/admin/payments', { token: customer.token })).status, 403);
    assert.ok((await call('GET', '/admin/payments?status=CONFIRMED', { token: admin })).data.total >= 2);
  });
});
