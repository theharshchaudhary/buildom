// What staff change in the panel (wording, lists, roles, discounts, gateways) and money paid
// in the app, with stand-ins for eSewa and Khalti. These switch global settings, so they must
// not run beside the other tests:
//   ESEWA_URL=http://localhost:4571/esewa KHALTI_URL=http://localhost:4571/khalti npm run start -w @buildom/api
//   npm run test:dynamic -w @buildom/api
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { API, KTM, PNG, adminToken, call, noonIn, randomPhone, signup, verifiedWorker } from './helpers.mjs';

const SECRET = 'esewa-secret';
/** What the stand-in providers will say, by payment. */
const esewa = new Map();
const khalti = new Map();
const started = [];
let down = false;
const web = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const reply = (status, data) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    const url = new URL(req.url, 'http://x');
    if (down) return reply(503, {});
    if (url.pathname === '/esewa/status/') {
      const id = url.searchParams.get('transaction_uuid');
      const total = Number(url.searchParams.get('total_amount'));
      const status = esewa.get(id) ?? 'NOT_FOUND';
      return reply(200, { product_code: url.searchParams.get('product_code'), transaction_uuid: id, total_amount: status === 'WRONG' ? total + 1 : total, status: status === 'WRONG' ? 'COMPLETE' : status, ref_id: status === 'COMPLETE' ? `ES${id.slice(0, 6)}` : null });
    }
    if (req.headers.authorization !== 'Key khalti-secret') return reply(401, { detail: 'Invalid token.' });
    const b = JSON.parse(body);
    if (url.pathname === '/khalti/epayment/initiate/') {
      const pidx = `px${started.length}${Date.now()}`;
      started.push({ ...b, pidx });
      khalti.set(pidx, { total_amount: b.amount, status: 'Initiated' });
      return reply(200, { pidx, payment_url: `http://localhost:4571/pay?pidx=${pidx}` });
    }
    const k = khalti.get(b.pidx);
    return reply(/Expired|canceled/.test(k.status) ? 400 : 200, { pidx: b.pidx, transaction_id: 'KH1', fee: 0, refunded: false, ...k });
  });
});

let admin, customer, worker, supplier, shop, product, plumbing, original;
const a = (m, p, body) => call(m, p, { token: admin, body });
const c = (m, p, body) => call(m, p, { token: customer.token, body });
const w = (m, p, body) => call(m, p, { token: worker.token, body });
const s = (m, p, body) => call(m, p, { token: supplier.token, body });
const ok = (r, status = 200) => {
  assert.equal(r.status, status, JSON.stringify(r.data));
  return r.data;
};
const code = (r) => r.data.error?.code;
const tag = Date.now().toString(36).toUpperCase();
const gateway = (name, enabled, mode = 'live') =>
  a('PUT', `/admin/gateways/${name}`, { enabled, values: name === 'ESEWA' ? { mode, productCode: 'BUILDOM', secretKey: SECRET } : { mode, secretKey: 'khalti-secret' } });

/** A confirmed booking at an agreed price. */
async function booking(price, { promoCode, as = customer } = {}) {
  const job = ok(await call('POST', '/jobs', { token: as.token, body: { categoryId: plumbing.id, title: 'Fit a new bathroom', description: 'Pipes, taps and tiles in one bathroom.', addressText: 'Baneshwor, Kathmandu', ...KTM } }), 201);
  const q = ok(await w('POST', `/jobs/${job.id}/quotes`, { amount: price }), 201);
  const r = await call('POST', `/quotes/${q.id}/accept`, { token: as.token, body: { amount: price, promoCode } });
  if (r.status !== 201) return r;
  ok(await w('POST', `/bookings/${r.data.id}/actions/ACCEPT`, {}), 201);
  return r.data.id;
}
const finish = async (id) => {
  ok(await w('POST', `/bookings/${id}/actions/START`, {}), 201);
  ok(await w('POST', `/bookings/${id}/actions/COMPLETE`, {}), 201);
};
const account = async () => ok(await a('GET', '/admin/commission')).rows.find((r) => r.workerId === worker.profileId);
const settle = (amount) => a('POST', `/admin/commission/${worker.profileId}/collect`, { amount, reference: 'T1' });
const promo = (extra) => a('POST', '/admin/promos', { nameEn: 'Dashain offer', nameNe: 'दशैं अफर', kind: 'PERCENT', value: 10, appliesTo: 'ALL', automatic: false, firstOnly: false, active: true, perPerson: null, ...extra });
/** Pays through a stand-in and returns the payment. */
async function pay(body, as = customer) {
  const p = ok(await call('POST', '/pay/online', { token: as.token, body: { gateway: 'ESEWA', ...body } }), 201);
  esewa.set(p.id, 'COMPLETE');
  return { ...p, ...ok(await call('GET', `/pay/online/${p.id}`, { token: as.token })) };
}

before(async () => {
  await new Promise((r) => web.listen(4571, r));
  admin = await adminToken();
  const categories = (await call('GET', '/categories')).data;
  plumbing = categories.find((x) => x.slug === 'plumbing');
  customer = await signup('CUSTOMER', 'Dina Customer');
  worker = await verifiedWorker('Dil Worker', [plumbing.id]);
  supplier = await signup('SUPPLIER', 'Deep Supplier');
  shop = ok(await s('PUT', '/shop', { name: `Deep Hardware ${tag}`, panNo: '123456789', city: `Town ${tag}`, addressText: 'Main road', ...KTM, deliveryKm: 20, deliveryFee: 200, isOpen: true }));
  ok(await a('POST', `/admin/shops/${shop.id}/decision`, { decision: 'APPROVE' }), 201);
  product = ok(await s('POST', '/shop/products', { category: 'CEMENT', name: 'Cement', unit: 'bag', price: 1000 }), 201);
  original = ok(await a('GET', '/admin/settings'));
  ok(await a('PATCH', '/admin/settings', { commissionPercent: 0, materialCommissionPercent: 0, holdOnlineUntilDone: true, milestoneMinAmount: 50000 }));
});
after(async () => {
  const { commissionPercent, materialCommissionPercent, holdOnlineUntilDone, milestoneMinAmount } = original;
  await a('PATCH', '/admin/settings', { commissionPercent, materialCommissionPercent, holdOnlineUntilDone, milestoneMinAmount });
  await gateway('ESEWA', false, 'test');
  await gateway('KHALTI', false, 'test');
  web.closeAllConnections();
  web.close();
});

test('staff roles decide what each person can do', async () => {
  const role = ok(await a('POST', '/admin/roles', { name: `Desk ${tag}`, permissions: ['people.view', 'people.manage'] }), 201);
  assert.equal((await a('POST', '/admin/roles', { name: `desk ${tag}`, permissions: [] })).status, 400, 'names are unique');
  assert.equal((await a('POST', '/admin/roles', { name: `Bad ${tag}`, permissions: ['everything'] })).status, 400);
  const phone = randomPhone('985');
  const added = ok(await a('POST', '/admin/staff', { phone, fullName: 'Desk Person', access: role.id }), 201);
  const token = (await call('POST', '/auth/login', { body: { phone, password: added.temporaryPassword } })).data.accessToken;
  const d = (m, p, body) => call(m, p, { token, body });
  assert.deepEqual(ok(await d('GET', '/me')).permissions, ['people.view', 'people.manage']);

  for (const path of ['/admin/users', '/admin/stats', '/admin/roles', '/admin/staff', '/admin/settings', '/admin/categories']) ok(await d('GET', path));
  assert.equal(ok(await d('GET', '/admin/stats')).completedBookingValue, null, 'no money figures');
  for (const path of ['/admin/verifications', '/admin/bookings', '/admin/jobs', '/admin/projects', '/admin/complaints', '/admin/payments', '/admin/commission', '/admin/online-payments', '/admin/referrals', '/admin/shops', '/admin/orders', '/admin/reviews', '/admin/shop-reviews', '/admin/activity', '/admin/channels', '/admin/gateways', '/admin/texts', '/admin/faqs', '/admin/pages', '/admin/banners', '/admin/lists/MATERIAL', '/admin/brand', '/admin/promos', '/admin/announcements', '/admin/reports/bookings?from=2026-01-01&to=2026-01-02']) {
    assert.equal((await d('GET', path)).status, 403, path);
  }
  assert.equal((await d('PATCH', '/admin/settings', { commissionPercent: 1 })).status, 403);
  assert.equal((await d('POST', '/admin/roles', { name: 'Mine', permissions: [] })).status, 403, 'only administrators touch roles');
  assert.equal((await d('PUT', `/admin/roles/${role.id}`, { name: 'Mine', permissions: ['money.manage'] })).status, 403);
  assert.equal((await d('PATCH', `/admin/staff/${added.id}`, { access: 'ADMIN' })).status, 403);

  // people.manage reaches customers, never other staff.
  const boss = ok(await a('GET', '/me')).id;
  assert.equal((await d('POST', `/admin/users/${boss}/temporary-password`)).status, 403, 'cannot take over an administrator');
  assert.equal((await d('POST', `/admin/users/${boss}/status`, { status: 'SUSPENDED', reason: 'Trying it' })).status, 403);
  const someone = await signup('CUSTOMER', 'Some One');
  ok(await d('POST', `/admin/users/${someone.user.id}/temporary-password`), 201);
  assert.equal(ok(await d('GET', `/admin/users/${(await w('GET', '/me')).data.id}`)).workerProfile.documents.length, 0, 'no identity documents');

  // Bookings and private chats need their own permission.
  const id = await booking(1000);
  assert.equal((await d('GET', `/bookings/${id}`)).status, 403);
  assert.equal((await d('GET', `/bookings/${id}/messages`)).status, 403);
  ok(await a('PUT', `/admin/roles/${role.id}`, { name: `Desk ${tag}`, permissions: ['messages.read', 'work.view'] }));
  ok(await d('GET', `/bookings/${id}`)); // at once, without logging in again
  ok(await d('GET', `/bookings/${id}/messages`));
  assert.equal((await d('GET', '/admin/users')).status, 403);
  assert.equal(code(await a('DELETE', `/admin/roles/${role.id}`)), 'ROLE_IN_USE');
  ok(await a('POST', `/admin/users/${added.id}/status`, { status: 'SUSPENDED', reason: 'Test finished' }), 201);
});

test('wording, name, lists, help, pages and banners reach the app', async () => {
  const find = async () => ok(await call('GET', '/content'));
  const texts = ok(await a('GET', '/admin/texts'));
  const t = texts.texts.find((x) => x.key === 'auth.login');
  const put = (key, en, ne = null) => a('PUT', '/admin/texts', { changes: [{ key, en, ne }] });
  ok(await put('auth.login', 'Sign in now'));
  assert.equal((await find()).texts.en['auth.login'], 'Sign in now');
  ok(await put('auth.login', t.en));
  assert.equal((await find()).texts.en['auth.login'], undefined, 'the original wording is not stored as a change');
  assert.equal((await put('notifications.payment.received.body', 'You were paid')).status, 400, 'placeholders must stay');
  assert.equal((await put('notifications.payment.received.body', 'Paid {{amount}} {{wrong}}')).status, 400);
  assert.equal((await put('no.such.key', 'x')).status, 400);

  const brand = ok(await a('GET', '/admin/brand'));
  const { logoUrl, ...fields } = brand;
  assert.equal((await a('PUT', '/admin/brand', { ...fields, primary: '#FFFFFF' })).status, 400, 'white buttons would hide their text');
  ok(await a('PUT', '/admin/brand', { ...fields, appName: 'Nirman', phone: '01-5551234' }));
  assert.equal((await find()).brand.phone, '01-5551234');
  assert.ok(ok(await a('GET', '/admin/texts')).texts.every((x) => !x.en.includes('Buildom')), 'the new name is everywhere');
  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'logo.png');
  assert.match(ok(await call('POST', '/admin/brand/logo', { token: admin, form })).logoUrl, /^\/media\/brand\//);
  ok(await a('DELETE', '/admin/brand/logo'));
  ok(await a('PUT', '/admin/brand', fields));

  const item = { nameEn: `Glass ${tag}`, nameNe: 'सिसा', icon: 'grid-outline', active: true, sortOrder: 99, stages: [] };
  const made = ok(await a('POST', '/admin/lists/MATERIAL', item), 201);
  assert.equal(code(await a('POST', '/admin/lists/MATERIAL', item)), 'LIST_ITEM_EXISTS');
  const pane = ok(await s('POST', '/shop/products', { category: made.key, name: 'Window pane', unit: 'piece', price: 500 }), 201);
  assert.equal(code(await a('DELETE', `/admin/lists/MATERIAL/${made.id}`)), 'LIST_ITEM_USED');
  ok(await a('PATCH', `/admin/lists/MATERIAL/${made.id}`, { ...item, active: false }));
  assert.equal((await s('POST', '/shop/products', { category: made.key, name: 'Another pane', unit: 'piece', price: 500 })).status, 400, 'hidden items cannot be picked');
  ok(await s('PATCH', `/shop/products/${pane.id}`, { category: made.key, name: 'Window pane', unit: 'piece', price: 550 }));
  ok(await s('DELETE', `/shop/products/${pane.id}`));
  ok(await a('DELETE', `/admin/lists/MATERIAL/${made.id}`));
  assert.equal((await s('POST', '/shop/products', { category: 'NO_SUCH', name: 'Thing', unit: 'piece', price: 5 })).status, 400);

  const type = ok(await a('POST', '/admin/lists/PROJECT_TYPE', { ...item, nameEn: `Temple ${tag}`, stages: [{ en: 'Blessing', ne: 'पूजा' }, { en: 'Stone work', ne: 'ढुङ्गाको काम' }] }), 201);
  const project = ok(await c('POST', '/projects', { name: 'Village temple', type: type.key }), 201);
  assert.deepEqual(project.stages.map((x) => [x.name, x.nameNe]), [['Blessing', 'पूजा'], ['Stone work', 'ढुङ्गाको काम']]);
  ok(await c('DELETE', `/projects/${project.id}`));
  ok(await a('DELETE', `/admin/lists/PROJECT_TYPE/${type.id}`));

  const slug = `test-${tag.toLowerCase()}`;
  ok(await a('POST', '/admin/pages', { slug, titleEn: 'Refunds', titleNe: 'फिर्ता' }), 201);
  assert.equal((await call('GET', `/pages/${slug}`)).status, 404, 'drafts are private');
  const page = { titleEn: 'Refunds', titleNe: 'फिर्ता', bodyEn: 'How refunds work', bodyNe: '', published: true };
  assert.equal((await a('PUT', `/admin/pages/${slug}`, page)).status, 400, 'needs both languages');
  ok(await a('PUT', `/admin/pages/${slug}`, { ...page, bodyNe: 'फिर्ता कसरी हुन्छ' }));
  assert.equal(ok(await call('GET', `/pages/${slug}`)).bodyEn, 'How refunds work');
  assert.equal((await a('DELETE', '/admin/pages/terms')).status, 400);
  ok(await a('DELETE', `/admin/pages/${slug}`));

  const b = { titleEn: 'Festival', titleNe: 'चाड', textEn: '', textNe: '', link: '/materials', audience: 'CUSTOMER', active: true, sortOrder: 0 };
  assert.equal((await a('POST', '/admin/banners', { ...b, link: 'javascript:alert(1)' })).status, 400);
  const { id } = ok(await a('POST', '/admin/banners', b), 201);
  const later = ok(await a('POST', '/admin/banners', { ...b, startsAt: noonIn(3) }), 201);
  const shown = (await find()).banners.map((x) => x.id);
  assert.ok(shown.includes(id) && !shown.includes(later.id), 'a banner waits for its start date');
  for (const x of [id, later.id]) ok(await a('DELETE', `/admin/banners/${x}`));

  const faq = ok(await a('POST', '/admin/faqs', { questionEn: 'Why?', questionNe: 'किन?', answerEn: 'Because.', answerNe: 'किनभने।', audience: 'ALL', active: true, sortOrder: 9 }), 201);
  assert.ok((await find()).faqs.some((f) => f.id === faq.id));
  ok(await a('DELETE', `/admin/faqs/${faq.id}`));
});

test('announcements reach the chosen people once, in their language', async () => {
  const city = `Town ${tag}`; // only this shop is there
  assert.equal(ok(await a('GET', `/admin/announcements/audience?audience=ALL&city=${encodeURIComponent(city.toLowerCase())}`)).people, 1);
  assert.equal(ok(await a('GET', `/admin/announcements/audience?audience=WORKER&city=${encodeURIComponent(city)}`)).people, 0);
  ok(await s('PATCH', '/me', { locale: 'ne' }));
  const body = { titleEn: `Hello ${tag}`, titleNe: `नमस्ते ${tag}`, bodyEn: 'Holiday tomorrow', bodyNe: 'भोलि बिदा', audience: 'SUPPLIER', city, push: false, sms: false, email: false };
  assert.equal((await a('POST', '/admin/announcements', { ...body, sms: true })).status, 400, 'SMS is off');
  ok(await a('POST', '/admin/announcements', body), 201);
  assert.equal(code(await a('POST', '/admin/announcements', body)), 'ANNOUNCEMENT_REPEATED');
  await new Promise((r) => setTimeout(r, 500));
  const got = ok(await s('GET', '/me/notifications')).filter((n) => n.event === 'announcement');
  assert.deepEqual(got.map((n) => n.params), [{ title: body.titleNe, body: body.bodyNe }]);
  const row = ok(await a('GET', '/admin/announcements')).items.find((x) => x.titleEn === body.titleEn);
  assert.ok(row.sent === 1 && row.recipients === 1 && row.finishedAt);
});

test('promo codes: limits, minimum, release, and who pays', async () => {
  const one = `ONE${tag}`;
  ok(await promo({ code: one, maxDiscount: 500, minSpend: 2000, totalLimit: 1 }), 201);
  assert.equal((await promo({ code: one })).status, 400, 'codes are unique');
  assert.equal((await promo({ code: `P${tag}`, value: 101 })).status, 400);
  const check = (amount, codeText = one) => c('POST', '/promos/check', { code: codeText, for: 'BOOKINGS', amount });
  assert.equal(ok(await check(3000)).promo.discount, 300);
  assert.equal(ok(await check(90000)).promo.discount, 500, 'never above the most');
  assert.equal((await check(1999)).data.error.message, 'errors.promoMinimum');
  assert.equal((await check(3000, 'NOPE1')).data.error.message, 'errors.promoInvalid');

  // Two people want the last use at the same moment.
  const rival = await signup('CUSTOMER', 'Rita Rival');
  const both = await Promise.all([booking(4000, { promoCode: one }), booking(4000, { promoCode: one, as: rival })]);
  const won = both.filter((x) => typeof x === 'string');
  assert.equal(won.length, 1, 'only one of them gets it');
  const mine = typeof both[0] === 'string';
  const as = mine ? customer : rival;
  const get = async (id, token = as.token) => ok(await call('GET', `/bookings/${id}`, { token }));
  assert.deepEqual([(await get(won[0])).agreedAmount, (await get(won[0])).discount], [4000, 400]);
  ok(await call('POST', `/bookings/${won[0]}/actions/CANCEL`, { token: as.token, body: {} }), 201);
  assert.equal(ok(await check(3000)).promo.discount, 300, 'cancelling gives the use back');

  const id = await booking(4000, { promoCode: one });
  assert.equal(code(await c('POST', `/bookings/${id}/payments`, { amount: 3601, method: 'CASH' })), 'OVERPAID');
  // Lowering the price under the minimum takes the discount away, or two people could split it.
  ok(await w('POST', `/bookings/${id}/price`, { amount: 1000 }), 201);
  ok(await c('POST', `/bookings/${id}/price/accept`, { amount: 1000 }), 201);
  assert.equal((await get(id, customer.token)).discount, 0);
  ok(await c('POST', `/bookings/${id}/actions/CANCEL`, {}), 201);

  // First booking only.
  const first = `NEW${tag}`;
  ok(await promo({ code: first, kind: 'FIXED', value: 100, firstOnly: true }), 201);
  const fresh = await signup('CUSTOMER', 'Fresh Face');
  ok(await call('POST', '/promos/check', { token: fresh.token, body: { code: first, for: 'BOOKINGS', amount: 900 } }));
  await booking(900, { as: fresh });
  assert.equal((await call('POST', '/promos/check', { token: fresh.token, body: { code: first, for: 'ORDERS', amount: 900 } })).data.error.message, 'errors.promoFirst');

  // The worker still gets the full price: Buildom owes them the discount.
  const last = await booking(5000, { promoCode: one });
  await finish(last);
  const acc = await account();
  assert.deepEqual([acc.promos, acc.amount], [500, -500]);
  assert.equal(ok(await w('GET', '/worker/earnings')).payoutDue, 500);
  assert.equal(code(await settle(-400)), 'AMOUNT_CHANGED');
  ok(await settle(-500), 201);
  assert.equal(await account(), undefined, 'all settled');
});

test('a festival discount needs no code, and older apps still work', async () => {
  const p = ok(await promo({ code: `TIHAR${tag}`, automatic: true, appliesTo: 'ORDERS', perPerson: 1 }), 201);
  const order = (expectedTotal) => c('POST', '/orders', { shopId: shop.id, items: [{ productId: product.id, quantity: 2 }], addressText: 'Baneshwor, Kathmandu', ...KTM, expectedTotal });
  assert.equal(ok(await c('POST', '/promos/check', { for: 'ORDERS', amount: 2000 })).promo.discount, 200);
  assert.equal(ok(await c('POST', '/promos/check', { for: 'BOOKINGS', amount: 2000 })).promo, null);
  assert.equal(ok(await order(2200), 201).discount, 0, 'an app that showed the full price');
  const o = ok(await order(2000), 201);
  assert.deepEqual([o.itemsTotal, o.deliveryFee, o.discount, o.total], [2000, 200, 200, 2000]);
  assert.equal(code(await order(2000)), 'PRICE_CHANGED', 'one use each');
  ok(await a('PATCH', `/admin/promos/${p.id}`, { ...p, active: false }));
  assert.equal(code(await a('DELETE', `/admin/promos/${p.id}`)), 'PROMO_USED');
});

test('eSewa: signed form, and only their server decides what is paid', async () => {
  assert.equal(code(await c('POST', '/pay/online', { gateway: 'ESEWA', bookingId: 'x', amount: 100 })), 'GATEWAY_OFF');
  assert.equal((await a('PUT', '/admin/gateways/ESEWA', { enabled: true, values: { mode: 'live' } })).status, 400, 'cannot be on without a key');
  ok(await gateway('ESEWA', true));
  assert.ok(!JSON.stringify(ok(await a('GET', '/admin/gateways'))).includes(SECRET), 'the key never comes back');
  assert.ok(ok(await call('GET', '/content')).gateways.some((g) => g.key === 'ESEWA' && !g.test));

  const id = await booking(3000);
  assert.equal(code(await c('POST', '/pay/online', { gateway: 'ESEWA', bookingId: id, amount: 3001 })), 'OVERPAID');
  assert.equal(code(await c('POST', '/pay/online', { gateway: 'ESEWA', bookingId: id, amount: 5 })), 'AMOUNT_TOO_SMALL');
  const other = await signup('CUSTOMER', 'Nosy Person');
  assert.equal((await call('POST', '/pay/online', { token: other.token, body: { gateway: 'ESEWA', bookingId: id, amount: 100 } })).status, 404);

  const p = ok(await c('POST', '/pay/online', { gateway: 'ESEWA', bookingId: id, amount: 1000 }), 201);
  assert.equal(p.url, `${API}/pay/online/${p.id}/open`);
  const page = await fetch(p.url);
  const html = await page.text();
  const field = (n) => html.match(new RegExp(`name="${n}" value="([^"]*)"`))[1].replace(/&#(\d+);/g, (_, d) => String.fromCharCode(d));
  const signed = `total_amount=1000,transaction_uuid=${p.id},product_code=BUILDOM`;
  assert.equal(field('signature'), createHmac('sha256', SECRET).update(signed).digest('base64'));
  assert.equal(field('success_url'), `${API}/pay/online/${p.id}/return`);
  assert.ok(!html.includes(SECRET));
  const csp = page.headers.get('content-security-policy');
  assert.match(csp, /script-src 'nonce-/);
  assert.ok(html.includes(`nonce="${csp.match(/nonce-([^']+)/)[1]}"`));

  // Arriving on the return page proves nothing.
  const forged = Buffer.from(JSON.stringify({ status: 'COMPLETE', transaction_uuid: p.id })).toString('base64');
  await fetch(`${API}/pay/online/${p.id}/return?data=${forged}`);
  assert.equal(ok(await c('GET', `/bookings/${id}`)).payments.length, 0, 'a made-up answer is ignored');
  esewa.set(p.id, 'WRONG');
  assert.equal(ok(await c('GET', `/pay/online/${p.id}`)).status, 'STARTED', 'a different amount is not accepted');
  down = true;
  assert.equal(ok(await c('GET', `/pay/online/${p.id}`)).status, 'STARTED');
  down = false;

  // Page, app and timer all at once: recorded once.
  esewa.set(p.id, 'COMPLETE');
  await Promise.all([fetch(`${API}/pay/online/${p.id}/return`), ...Array.from({ length: 4 }, () => c('GET', `/pay/online/${p.id}`))]);
  const b = ok(await c('GET', `/bookings/${id}`));
  assert.deepEqual(b.payments.map((x) => [x.amount, x.method, x.status, x.online]), [[1000, 'ESEWA', 'CONFIRMED', true]]);
  assert.equal((await call('GET', `/pay/online/${p.id}`, { token: other.token })).status, 404);

  // Not due to the worker until the job is done.
  assert.equal(await account(), undefined);
  assert.equal(ok(await w('GET', '/worker/earnings')).onHold, 1000);

  // Paying twice for the same thing: the second one goes back.
  const [x, y] = [ok(await c('POST', '/pay/online', { gateway: 'ESEWA', bookingId: id, amount: 2000 }), 201), ok(await c('POST', '/pay/online', { gateway: 'ESEWA', bookingId: id, amount: 2000 }), 201)];
  for (const z of [x, y]) {
    esewa.set(z.id, 'COMPLETE');
    assert.equal(ok(await c('GET', `/pay/online/${z.id}`)).status, 'PAID');
  }
  const twice = ok(await c('GET', `/bookings/${id}`));
  assert.equal(twice.payments.reduce((t, q) => t + q.amount, 0), 3000);
  assert.deepEqual(twice.surplus.map((q) => [q.amount, q.refund]), [[2000, 'DUE']]);
  assert.equal(ok(await w('GET', `/bookings/${id}`)).surplus.length, 0, 'not the worker\'s business');
  const refunds = ok(await a('GET', '/admin/online-payments?show=refunds')).items;
  assert.ok(refunds.some((r) => r.id === y.id) && !refunds.some((r) => r.id === x.id));
  assert.equal(code(await a('POST', `/admin/online-payments/${x.id}/refunded`, {})), 'PAYMENT_CHANGED', 'cannot refund money that is owed to the worker');
  ok(await a('POST', `/admin/online-payments/${y.id}/refunded`, { reference: 'R1' }));
  assert.equal(code(await a('POST', `/admin/online-payments/${y.id}/refunded`, {})), 'PAYMENT_CHANGED');

  // Commission comes off what Buildom passes on.
  ok(await a('PATCH', '/admin/settings', { commissionPercent: 10 }));
  await finish(id);
  ok(await a('PATCH', '/admin/settings', { commissionPercent: 0 }));
  const acc = await account();
  assert.deepEqual([acc.commission, acc.held, acc.amount], [300, 3000, -2700]);
  const results = await Promise.all([settle(-2700), settle(-2700)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409], 'paid out once');
  assert.equal(await account(), undefined);
});

test('Khalti: a cancelled booking is refunded, a cancelled payment is not counted', async () => {
  ok(await gateway('KHALTI', true));
  const id = await booking(1500);
  const p = ok(await c('POST', '/pay/online', { gateway: 'KHALTI', bookingId: id, amount: 1500 }), 201);
  const sent = started.at(-1);
  assert.deepEqual([sent.amount, sent.purchase_order_id, sent.return_url], [150000, p.id, `${API}/pay/online/${p.id}/return`]);
  assert.equal(sent.customer_info, undefined, 'nothing personal is sent');
  khalti.set(sent.pidx, { status: 'User canceled', total_amount: 150000 });
  assert.equal(ok(await c('GET', `/pay/online/${p.id}`)).status, 'FAILED');
  // Khalti can still finish it later.
  khalti.set(sent.pidx, { status: 'Completed', total_amount: 150000 });
  assert.equal(ok(await c('GET', `/pay/online/${p.id}`)).status, 'PAID');

  ok(await c('POST', `/bookings/${id}/actions/CANCEL`, {}), 201);
  assert.equal(ok(await c('GET', `/bookings/${id}`)).payments[0].refund, 'DUE');
  assert.equal(await account(), undefined, 'the worker is not owed for a cancelled job');
  ok(await a('POST', `/admin/online-payments/${p.id}/refunded`, {}));
  assert.equal(ok(await c('GET', `/bookings/${id}`)).payments[0].refund, 'DONE');

  down = true;
  const next = await booking(1500);
  assert.equal((await c('POST', '/pay/online', { gateway: 'KHALTI', bookingId: next, amount: 1500 })).status, 503);
  down = false;
});

test('test mode never counts as real money', async () => {
  ok(await gateway('ESEWA', true, 'test'));
  const id = await booking(1200);
  assert.equal((await pay({ bookingId: id, amount: 1200 })).status, 'PAID');
  await finish(id);
  assert.equal(await account(), undefined, 'Buildom does not owe play money');
  ok(await gateway('ESEWA', true));
});

test('big jobs are paid stage by stage', async () => {
  const small = await booking(40000);
  assert.equal(code(await w('POST', `/bookings/${small}/plan`, { stages: [{ title: 'One', amount: 20000 }, { title: 'Two', amount: 20000 }] })), 'PLAN_OFF');
  const id = await booking(100000);
  const plan = (stages) => w('POST', `/bookings/${id}/plan`, { stages });
  assert.equal(code(await plan([{ title: 'Pipes', amount: 40000 }, { title: 'Tiles', amount: 50000 }])), 'PLAN_TOTAL');
  const first = ok(await plan([{ title: 'Pipes', amount: 50000 }, { title: 'Tiles', amount: 50000 }])).milestones.map((m) => m.id);
  const now = ok(await plan([{ title: 'Pipes', amount: 40000 }, { title: 'Tiles', amount: 60000 }]));
  assert.equal((await c('POST', `/bookings/${id}/plan/accept`, { stages: first })).status, 409, 'not the stages the customer saw');
  const [pipes, tiles] = now.milestones.map((m) => m.id);
  assert.equal((await w('POST', `/bookings/${id}/plan/accept`, { stages: [pipes, tiles] })).status, 403);
  ok(await c('POST', `/bookings/${id}/plan/accept`, { stages: [pipes, tiles] }));

  assert.equal(code(await c('POST', `/bookings/${id}/payments`, { amount: 100, method: 'CASH' })), 'PICK_STAGE');
  assert.equal(code(await c('POST', `/bookings/${id}/payments`, { amount: 40001, method: 'CASH', milestoneId: pipes })), 'OVERPAID');
  assert.equal((await pay({ bookingId: id, amount: 40000, milestoneId: pipes })).status, 'PAID');
  assert.equal(await account(), undefined);
  assert.equal((await c('POST', `/milestones/${pipes}/done`)).status, 403);
  ok(await w('POST', `/milestones/${pipes}/done`));
  assert.equal((await w('POST', `/milestones/${pipes}/done`)).status, 409);
  assert.equal((await account()).held, 40000, 'a finished stage is due before the job ends');

  // The price goes up: the difference is a stage of its own. Then down: it comes off the end.
  ok(await w('POST', `/bookings/${id}/price`, { amount: 110000, reason: 'Second basin' }), 201);
  const more = ok(await c('POST', `/bookings/${id}/price/accept`, { amount: 110000 }), 201);
  assert.deepEqual(more.milestones.map((m) => [m.title, m.amount, m.paid]), [['Pipes', 40000, 40000], ['Tiles', 60000, 0], ['Second basin', 10000, 0]]);
  ok(await w('POST', `/bookings/${id}/price`, { amount: 90000 }), 201);
  const less = ok(await c('POST', `/bookings/${id}/price/accept`, { amount: 90000 }), 201);
  assert.deepEqual(less.milestones.map((m) => [m.title, m.amount]), [['Pipes', 40000], ['Tiles', 50000]]);
  ok(await settle(-40000), 201);

  // It falls through after the stage was finished: staff can pass money to the worker instead of refunding.
  const p = await pay({ bookingId: id, amount: 50000, milestoneId: tiles });
  ok(await a('POST', `/admin/bookings/${id}/actions/CANCEL`, {}), 201);
  ok(await a('POST', `/admin/online-payments/${p.id}/released`, { reference: 'Agreed' }));
  assert.equal(code(await a('POST', `/admin/online-payments/${p.id}/refunded`, {})), 'PAYMENT_CHANGED');
});

test('orders paid in the app: cancel and refund, or deliver and pay the shop', async () => {
  const order = async () => ok(await c('POST', '/orders', { shopId: shop.id, items: [{ productId: product.id, quantity: 1 }], addressText: 'Baneshwor, Kathmandu', ...KTM, expectedTotal: 1200 }), 201).id;
  const one = await order();
  assert.equal((await c('POST', '/pay/online', { gateway: 'ESEWA', orderId: one })).status, 409, 'not before the shop accepts');
  ok(await s('POST', `/orders/${one}/actions/ACCEPT`, {}), 201);
  const paid = await pay({ orderId: one });
  const seen = ok(await s('GET', `/orders/${one}`));
  assert.ok(seen.paidAt && seen.paidOnline && !seen.canMarkPaid && seen.availableActions.includes('REJECT'));
  ok(await s('POST', `/orders/${one}/actions/REJECT`, { reason: 'Out of stock' }), 201);
  assert.deepEqual(ok(await c('GET', `/orders/${one}`)).refunds.map((r) => [r.amount, r.done]), [[1200, false]]);
  assert.ok(ok(await a('GET', `/admin/orders/${one}`)).refundDue);
  ok(await a('POST', `/admin/online-payments/${paid.id}/refunded`, {}));

  const two = await order();
  ok(await s('POST', `/orders/${two}/actions/ACCEPT`, {}), 201);
  await pay({ orderId: two });
  const shopRow = async () => ok(await a('GET', '/admin/commission')).shops.find((r) => r.shopId === shop.id);
  assert.equal(await shopRow(), undefined);
  assert.equal(ok(await s('GET', '/shop')).onHold, 1200);
  ok(await s('POST', `/orders/${two}/actions/DELIVER`, {}), 201);
  assert.equal((await shopRow()).amount, -1200);
  ok(await a('POST', `/admin/commission/shops/${shop.id}/collect`, { amount: -1200 }), 201);
  assert.equal(ok(await s('GET', '/shop')).payoutDue, 0);
  assert.ok(ok(await s('GET', '/me/notifications')).some((n) => n.event === 'payout.sent' && n.params.amount === '1,200'));
});

test('saved workers and shops', async () => {
  for (let i = 0; i < 2; i++) ok(await c('POST', `/favourites/workers/${worker.profileId}`)); // twice is fine
  ok(await c('POST', `/favourites/shops/${shop.id}`));
  assert.equal((await c('POST', '/favourites/shops/nope')).status, 404);
  const f = ok(await c('GET', '/favourites'));
  assert.deepEqual([f.workers.map((x) => x.id), f.shops.map((x) => x.id)], [[worker.profileId], [shop.id]]);
  assert.equal(JSON.stringify(f).includes('phone'), false);
  ok(await c('DELETE', `/favourites/workers/${worker.profileId}`));
  assert.equal(ok(await c('GET', '/favourites')).workers.length, 0);
});
