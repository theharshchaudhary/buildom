// Invitations, shop ratings, order chat and commission on materials.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { KTM, adminToken, call, randomPhone, signup } from './helpers.mjs';

let admin, supplier, shop, product;
const rules = (body) => call('PATCH', '/admin/settings', { token: admin, body });

async function signupWith(code, name) {
  const phone = randomPhone('984');
  let start = await call('POST', '/auth/signup/start', { body: { phone, referralCode: code } });
  for (let i = 0; i < 20 && start.data.error?.code === 'SIGNUPS_CLOSED'; i++) {
    await new Promise((r) => setTimeout(r, 250));
    start = await call('POST', '/auth/signup/start', { body: { phone, referralCode: code } });
  }
  assert.equal(start.status, 200, JSON.stringify(start.data));
  const done = await call('POST', '/auth/signup/complete', { body: { phone, code: start.data.devCode, fullName: name, password: 'buildom123', role: 'CUSTOMER', referralCode: code } });
  assert.equal(done.status, 201, JSON.stringify(done.data));
  return { phone, token: done.data.accessToken };
}
const order = (buyer) =>
  call('POST', '/orders', { token: buyer.token, body: { shopId: shop.id, items: [{ productId: product.id, quantity: 10 }], addressText: 'Lazimpat', ...KTM, expectedTotal: 8200 } });
const act = (id, action, who) => call('POST', `/orders/${id}/actions/${action}`, { token: who.token, body: {} });
async function delivered(buyer) {
  const o = await order(buyer);
  assert.equal(o.status, 201, JSON.stringify(o.data));
  await act(o.data.id, 'ACCEPT', supplier);
  assert.equal((await act(o.data.id, 'DELIVER', supplier)).status, 201);
  return o.data;
}

before(async () => {
  admin = await adminToken();
  supplier = await signup('SUPPLIER', 'Growth Supplier');
  await call('PUT', '/shop', {
    token: supplier.token,
    body: { name: `Growth Shop ${Date.now()}`, panNo: '123456789', city: 'Kathmandu', addressText: 'Teku', ...KTM, deliveryKm: 20, deliveryFee: 200, isOpen: true },
  });
  shop = (await call('GET', '/shop', { token: supplier.token })).data;
  assert.equal((await call('POST', `/admin/shops/${shop.id}/decision`, { token: admin, body: { decision: 'APPROVE' } })).status, 201);
  product = (await call('POST', '/shop/products', { token: supplier.token, body: { category: 'CEMENT', name: 'Test cement', unit: 'bag', price: 800 } })).data;
});

test('an invited friend earns the inviter a reward once, and staff pay it', async () => {
  const inviter = await signup('CUSTOMER', 'Inviting Person');
  const { code } = (await call('GET', '/me/referrals', { token: inviter.token })).data;
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal((await call('GET', '/me/referrals', { token: inviter.token })).data.code, code);
  const wrong = await call('POST', '/auth/signup/start', { body: { phone: randomPhone('984'), referralCode: 'NOSUCH00' } });
  assert.equal(wrong.data.error?.fields?.referralCode ?? wrong.data.error?.code, 'errors.referralInvalid');

  const friend = await signupWith(code.toLowerCase(), 'Friendly Person');
  let mine = (await call('GET', '/me/referrals', { token: inviter.token })).data;
  assert.deepEqual(mine.friends.map((f) => [f.name, f.status]), [['Friendly', 'JOINED']]);

  await rules({ referralReward: 250 });
  await delivered(friend);
  await rules({ referralReward: 0 });
  await delivered(friend); // a second order changes nothing
  mine = (await call('GET', '/me/referrals', { token: inviter.token })).data;
  assert.equal(mine.due, 250);
  assert.equal(mine.friends[0].status, 'EARNED');
  const notes = (await call('GET', '/me/notifications', { token: inviter.token })).data;
  assert.equal(notes.filter((n) => n.event === 'referral.earned').length, 1);

  const id = mine.friends[0].id;
  assert.equal((await call('POST', `/admin/referrals/${id}/pay`, { token: friend.token, body: {} })).status, 403);
  assert.equal((await call('POST', `/admin/referrals/${id}/pay`, { token: admin, body: { reference: 'eSewa 1' } })).status, 200);
  assert.equal((await call('POST', `/admin/referrals/${id}/pay`, { token: admin, body: {} })).status, 409);
  assert.equal((await call('POST', `/admin/referrals/${id}/reject`, { token: admin, body: { reason: 'too late' } })).status, 409);
  assert.equal((await call('GET', '/me/referrals', { token: inviter.token })).data.due, 0);
});

test('an order between the inviter and the friend does not count', async () => {
  const { code } = (await call('GET', '/me/referrals', { token: supplier.token })).data;
  const friend = await signupWith(code, 'Made Up');
  await delivered(friend);
  const mine = (await call('GET', '/me/referrals', { token: supplier.token })).data;
  assert.equal(mine.friends[0].status, 'JOINED');
});

test('shop ratings: buyer of a delivered order only, once, and staff can hide one', async () => {
  const buyer = await signup('CUSTOMER', 'Rating Person');
  const open = (await order(buyer)).data;
  assert.equal((await call('POST', `/orders/${open.id}/review`, { token: buyer.token, body: { rating: 5 } })).status, 409);
  const o = await delivered(buyer);
  assert.equal((await call('GET', `/orders/${o.id}`, { token: buyer.token })).data.canReview, true);
  const other = await signup('CUSTOMER', 'Other Person');
  assert.equal((await call('POST', `/orders/${o.id}/review`, { token: other.token, body: { rating: 1 } })).status, 404);
  assert.equal((await call('POST', `/orders/${o.id}/review`, { token: supplier.token, body: { rating: 5 } })).status, 403);
  assert.equal((await call('POST', `/orders/${o.id}/review`, { token: buyer.token, body: { rating: 6 } })).status, 400);
  assert.equal((await call('POST', `/orders/${o.id}/review`, { token: buyer.token, body: { rating: 4, comment: 'Fresh cement' } })).status, 201);
  assert.equal((await call('POST', `/orders/${o.id}/review`, { token: buyer.token, body: { rating: 1 } })).status, 409);
  const page = (await call('GET', `/shops/${shop.id}`)).data;
  assert.deepEqual([page.ratingAvg, page.ratingCount], [4, 1]);
  const list = (await call('GET', `/shops/${shop.id}/reviews`)).data;
  assert.equal(list.items[0].authorName, 'Rating');
  const id = list.items[0].id;
  assert.equal((await call('POST', `/admin/shop-reviews/${id}/hide`, { token: admin, body: { reason: 'Test' } })).status, 200);
  assert.equal((await call('GET', `/shops/${shop.id}`)).data.ratingCount, 0);
  assert.equal((await call('POST', `/admin/shop-reviews/${id}/show`, { token: admin })).status, 200);
  assert.equal((await call('GET', `/shops/${shop.id}`)).data.ratingAvg, 4);
});

test('order chat: the two sides only, closed after a cancellation, staff visits are logged', async () => {
  const buyer = await signup('CUSTOMER', 'Chatty Person');
  const o = (await order(buyer)).data;
  const path = `/orders/${o.id}/messages`;
  assert.equal((await call('POST', path, { token: buyer.token, body: { body: 'Can a truck reach Lazimpat?' } })).status, 201);
  await call('POST', path, { token: buyer.token, body: { body: 'It is a narrow road.' } });
  const note = (await call('GET', '/me/notifications', { token: supplier.token })).data.filter((n) => n.entityId === o.id && n.event === 'message.new');
  assert.equal(note.length, 1);
  assert.equal(note[0].entityType, 'OrderChat');
  const row = (await call('GET', '/orders', { token: supplier.token })).data.find((x) => x.id === o.id);
  assert.equal(row.unreadMessages, 2);
  const seen = (await call('GET', path, { token: supplier.token })).data;
  assert.equal(seen.messages.length, 2);
  assert.equal((await call('GET', `/orders/${o.id}`, { token: supplier.token })).data.unreadMessages, 0);
  const stranger = await signup('SUPPLIER', 'Stranger Shop');
  assert.equal((await call('GET', path, { token: stranger.token })).status, 404);
  assert.equal((await call('POST', path, { token: stranger.token, body: { body: 'hi' } })).status, 404);
  assert.equal((await call('GET', path, { token: admin })).data.canSend, false);
  assert.equal((await call('POST', path, { token: admin, body: { body: 'hi' } })).status, 404);
  await act(o.id, 'CANCEL', buyer);
  const closed = await call('POST', path, { token: buyer.token, body: { body: 'Sorry' } });
  assert.equal(closed.status, 409);
  assert.equal(closed.data.error.message, 'chat.closedOrder');
});

test('commission on materials leaves out delivery, stays fixed, and is collected once', async () => {
  const buyer = await signup('CUSTOMER', 'Commission Person');
  const before = (await call('GET', '/shop', { token: supplier.token })).data.commissionDue;
  await rules({ materialCommissionPercent: 3 });
  const o = await delivered(buyer);
  await rules({ materialCommissionPercent: 0 });
  const forShop = (await call('GET', `/orders/${o.id}`, { token: supplier.token })).data;
  assert.equal(forShop.commissionAmount, 240); // 3% of 8000, not of 8200
  assert.equal((await call('GET', `/orders/${o.id}`, { token: buyer.token })).data.commissionAmount, undefined);
  const due = (await call('GET', '/shop', { token: supplier.token })).data.commissionDue;
  assert.equal(due, before + 240);
  const row = (await call('GET', '/admin/commission', { token: admin })).data.shops.find((s) => s.shopId === shop.id);
  assert.equal(row.amount, due);
  const collect = (amount) => call('POST', `/admin/commission/shops/${shop.id}/collect`, { token: admin, body: { amount } });
  assert.equal((await collect(due - 1)).status, 409);
  assert.equal((await collect(due)).status, 201);
  assert.equal((await collect(due)).status, 409);
  assert.equal((await call('GET', '/shop', { token: supplier.token })).data.commissionDue, 0);
});
