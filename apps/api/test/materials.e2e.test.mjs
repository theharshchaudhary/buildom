// Shops, products and orders for building materials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KTM, PNG, adminToken, call, signup } from './helpers.mjs';

test('Building materials', async (t) => {
  const admin = await adminToken();
  const [supplier, rival, customer, other] = await Promise.all([
    signup('SUPPLIER', 'Mohan Agrawal'),
    signup('SUPPLIER', 'Rival Shop'),
    signup('CUSTOMER', 'Asha Gurung'),
    signup('CUSTOMER', 'Not Asha'),
  ]);
  const s = (m, p, body) => call(m, p, { token: supplier.token, body });
  const c = (m, p, body) => call(m, p, { token: customer.token, body });
  const name = `Agrawal Traders ${Date.now()}`;
  const details = { name, panNo: '301234567', city: 'Kathmandu', addressText: 'Kalimati', ...KTM, deliveryKm: 15, deliveryFee: 500, freeDeliveryFrom: 50000 };
  const cement = { category: 'CEMENT', name: 'OPC cement 50 kg', unit: 'bag', price: 780, minQuantity: 10 };
  let shopId, bag, rod;

  await t.test('products are public only after staff approve the shop', async () => {
    const draft = (await s('GET', '/shop')).data;
    shopId = draft.id;
    assert.equal(draft.status, 'DRAFT');
    assert.equal((await call('POST', `/admin/shops/${shopId}/decision`, { token: admin, body: { decision: 'APPROVE' } })).status, 400);
    assert.equal((await s('PUT', '/shop', { ...details, panNo: '12' })).status, 400);
    assert.equal((await s('PUT', '/shop', details)).data.status, 'PENDING');
    bag = (await s('POST', '/shop/products', cement)).data;
    rod = (await s('POST', '/shop/products', { category: 'STEEL', name: 'TMT rod 12 mm', unit: 'kg', price: 105 })).data;
    const form = new FormData();
    form.append('file', new Blob([PNG], { type: 'image/png' }), 'a.png');
    assert.match((await call('POST', `/shop/products/${bag.id}/photo`, { token: supplier.token, form })).data.imageUrl, /^\/media\/products\//);
    const find = async () => (await call('GET', `/materials?q=${encodeURIComponent(name)}`)).data.items.map((p) => p.id);
    assert.deepEqual(await find(), []);
    assert.equal((await call('GET', `/shops/${shopId}`)).status, 404);

    assert.equal((await call('POST', `/admin/shops/${shopId}/decision`, { token: customer.token, body: { decision: 'APPROVE' } })).status, 403);
    assert.equal((await call('POST', `/admin/shops/${shopId}/decision`, { token: admin, body: { decision: 'REJECT' } })).status, 400, 'a reason is needed');
    await call('POST', `/admin/shops/${shopId}/decision`, { token: admin, body: { decision: 'APPROVE' } });
    assert.deepEqual((await find()).sort(), [bag.id, rod.id].sort());
    const seen = (await call('GET', `/shops/${shopId}`)).data;
    assert.equal(seen.products.length, 2);
    assert.ok(!('panNo' in seen));

    await call('POST', `/admin/products/${rod.id}/hidden`, { token: admin, body: { hidden: true } });
    assert.deepEqual(await find(), [bag.id]);
    await call('POST', `/admin/products/${rod.id}/hidden`, { token: admin, body: { hidden: false } });
    for (const [m, body] of [['PATCH', cement], ['DELETE', undefined]]) {
      assert.equal((await call(m, `/shop/products/${bag.id}`, { token: rival.token, body })).status, 404);
    }
    assert.equal((await s('PUT', '/shop', { ...details, deliveryKm: 20 })).data.status, 'APPROVED');
    assert.equal((await s('PUT', '/shop', { ...details, panNo: '309999999' })).data.status, 'PENDING', 'a new PAN is checked again');
    await call('POST', `/admin/shops/${shopId}/decision`, { token: admin, body: { decision: 'APPROVE' } });
  });

  const base = () => ({ shopId, addressText: 'Bhaisepati, Lalitpur' });

  await t.test('an order is priced by the server and checked', async () => {
    const place = (extra) => c('POST', '/orders', { ...base(), items: [{ productId: bag.id, quantity: 20 }], expectedTotal: 16100, ...extra });
    assert.equal((await place({ expectedTotal: 100 })).data.error.code, 'PRICE_CHANGED');
    assert.equal((await place({ items: [{ productId: bag.id, quantity: 2 }], expectedTotal: 2060 })).data.error.code, 'BELOW_MINIMUM');
    assert.equal((await place({ lat: 28.2096, lng: 83.9856 })).data.error.code, 'TOO_FAR', 'Pokhara is out of range');
    assert.equal((await call('POST', '/orders', { token: supplier.token, body: base() })).status, 403);
    await s('PATCH', `/shop/products/${bag.id}`, { ...cement, inStock: false });
    assert.equal((await place()).data.error.code, 'OUT_OF_STOCK');
    await s('PATCH', `/shop/products/${bag.id}`, cement);
    const big = await place({ items: [{ productId: bag.id, quantity: 100 }], expectedTotal: 78000 });
    assert.deepEqual([big.status, big.data.deliveryFee], [201, 0], 'large orders are delivered free');
    assert.equal((await c('POST', `/orders/${big.data.id}/actions/CANCEL`, {})).data.status, 'CANCELLED');
    assert.equal((await s('POST', `/orders/${big.data.id}/actions/ACCEPT`, {})).status, 409);
  });

  await t.test('accept, deliver and pay; the project counts it once paid', async () => {
    const project = (await c('POST', '/projects', { name: 'House', type: 'NEW_BUILD' })).data;
    const body = { ...base(), items: [{ productId: bag.id, quantity: 20 }], projectId: project.id, expectedTotal: 16100 };
    assert.equal((await call('POST', '/orders', { token: other.token, body })).status, 404, "not someone else's project");
    const o = (await c('POST', '/orders', body)).data;
    assert.equal(o.shop.phone, null);
    assert.equal((await call('GET', `/orders/${o.id}`, { token: other.token })).status, 404);
    assert.equal((await call('GET', `/orders/${o.id}`, { token: rival.token })).status, 404);
    assert.equal((await c('POST', `/orders/${o.id}/actions/ACCEPT`, {})).status, 409, 'buyers cannot accept');
    const taken = await Promise.all([s('POST', `/orders/${o.id}/actions/ACCEPT`, {}), s('POST', `/orders/${o.id}/actions/ACCEPT`, {})]);
    assert.deepEqual(taken.map((r) => r.status).sort(), [201, 409]);
    const seen = (await s('GET', `/orders/${o.id}`)).data;
    assert.ok(seen.buyer.phone);
    assert.equal(seen.project, null);

    await s('PATCH', `/shop/products/${bag.id}`, { ...cement, price: 900 });
    assert.equal((await c('GET', `/orders/${o.id}`)).data.total, 16100, 'price stays as ordered');
    await s('POST', `/orders/${o.id}/actions/SEND`, {});
    assert.equal((await c('POST', `/orders/${o.id}/actions/CANCEL`, {})).status, 409);
    await s('POST', `/orders/${o.id}/actions/DELIVER`, {});
    assert.equal((await c('GET', `/projects/${project.id}`)).data.spent, 0);
    assert.equal((await c('POST', `/orders/${o.id}/paid`, { method: 'CASH' })).status, 403);
    assert.equal((await s('POST', `/orders/${o.id}/paid`, { method: 'CASH' })).status, 201);
    assert.equal((await s('POST', `/orders/${o.id}/paid`, { method: 'CASH' })).status, 409);
    const p = (await c('GET', `/projects/${project.id}`)).data;
    assert.deepEqual([p.spent, p.paidForMaterials, p.orders.length], [16100, 16100, 1]);

    await s('DELETE', `/shop/products/${bag.id}`);
    assert.equal((await c('GET', `/orders/${o.id}`)).data.items[0].name, cement.name);
    assert.ok((await call('GET', `/admin/orders?shopId=${shopId}`, { token: admin })).data.total >= 2);
    assert.equal((await call('GET', '/admin/orders', { token: supplier.token })).status, 403);
  });
});
