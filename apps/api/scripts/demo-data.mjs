// Fills a DEV database with realistic demo activity so the apps and the admin
// dashboard have something to show. Goes through the real API, so every rule
// (OTP, verification, provider approval) applies.
//
//   npm run db:start; npm run dev:api; then: npm run demo-data -w @buildom/api
//
// Refuses to run unless the API prints OTP codes (SMS_PROVIDER=console), i.e. never in production.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
const ADMIN = { phone: process.env.SEED_ADMIN_PHONE ?? '9800000000', password: process.env.SEED_ADMIN_PASSWORD ?? 'admin12345' };
const PASSWORD = 'buildom123';
const here = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_ID = readFileSync(path.join(here, 'fixtures', 'sample-id.png'));

async function call(method, p, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + p, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const data = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error(`${method} ${p} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function account(phone, fullName, role) {
  try {
    return (await call('POST', '/auth/login', { body: { phone, password: PASSWORD } })).accessToken;
  } catch {
    const start = await call('POST', '/auth/signup/start', { body: { phone } });
    if (!start.devCode) throw new Error('The API is not in dev SMS mode; refusing to create demo data.');
    const done = await call('POST', '/auth/signup/complete', {
      body: { phone, code: start.devCode, fullName, password: PASSWORD, role },
    });
    return done.accessToken;
  }
}

const cats = Object.fromEntries((await call('GET', '/categories')).map((c) => [c.slug, c.id]));
const admin = (await call('POST', '/auth/login', { body: ADMIN })).accessToken;

// Kathmandu valley locations
const PLACES = {
  baneshwor: { lat: 27.6915, lng: 85.342, city: 'Kathmandu' },
  lazimpat: { lat: 27.7215, lng: 85.3205, city: 'Kathmandu' },
  patan: { lat: 27.6727, lng: 85.3252, city: 'Lalitpur' },
  kirtipur: { lat: 27.6788, lng: 85.2775, city: 'Kirtipur' },
  bhaktapur: { lat: 27.671, lng: 85.4298, city: 'Bhaktapur' },
  budhanilkantha: { lat: 27.7654, lng: 85.3651, city: 'Kathmandu' },
};

const WORKERS = [
  { phone: '9811000001', name: 'Ram Bahadur Thapa', skills: ['plumbing'], spec: ['Leak repair', 'Bathroom fitting'], exp: 12, rate: 700, at: 'patan', approve: 3 },
  { phone: '9811000002', name: 'Suman Rai', skills: ['electrical'], spec: ['House wiring', 'Inverter install'], exp: 8, rate: 650, at: 'baneshwor', approve: 2 },
  { phone: '9811000003', name: 'Bishnu Maharjan', skills: ['carpentry', 'general-maintenance'], spec: ['Kitchen cabinets', 'Door repair'], exp: 15, rate: 800, at: 'kirtipur', approve: 3 },
  { phone: '9811000004', name: 'Dipak Adhikari', skills: ['painting'], spec: ['Interior', 'Waterproof coating'], exp: 6, rate: 500, at: 'bhaktapur', approve: 2 },
  { phone: '9811000005', name: 'Kamala Gurung', skills: ['tile-work', 'masonry'], spec: ['Floor tiles', 'Bathroom tiles'], exp: 9, rate: 750, at: 'lazimpat', approve: null },
  { phone: '9811000006', name: 'Rajesh Shakya', skills: ['welding'], spec: ['Gates', 'Grills'], exp: 4, rate: 600, at: 'budhanilkantha', approve: null },
];
const CUSTOMERS = [
  { phone: '9841000001', name: 'Sita Shrestha', at: 'lazimpat' },
  { phone: '9841000002', name: 'Hari Karki', at: 'baneshwor' },
  { phone: '9841000003', name: 'Gita Tamang', at: 'patan' },
  { phone: '9841000004', name: 'Anita Magar', at: 'bhaktapur' },
];

const workers = {};
for (const w of WORKERS) {
  const token = await account(w.phone, w.name, 'WORKER');
  const p = PLACES[w.at];
  const profile = await call('PUT', '/worker/profile', {
    token,
    body: {
      experienceYears: w.exp,
      categoryIds: w.skills.map((s) => cats[s]),
      specializations: w.spec,
      hourlyRate: w.rate,
      city: p.city,
      baseLat: p.lat,
      baseLng: p.lng,
      serviceRadiusKm: 12,
      bio: `${w.exp} years of ${w.spec[0].toLowerCase()} work around ${p.city}.`,
      dateOfBirth: `19${80 + (w.exp % 15)}-0${(w.exp % 9) + 1}-15`,
    },
  });
  if (profile.documents.length === 0) {
    const form = new FormData();
    form.append('type', 'CITIZENSHIP');
    form.append('file', new Blob([SAMPLE_ID], { type: 'image/png' }), 'citizenship.png');
    await call('POST', '/worker/documents', { token, form });
  }
  if (profile.verificationStatus === 'NOT_SUBMITTED') await call('POST', '/worker/verification/submit', { token });
  if (w.approve && profile.verificationLevel < w.approve) {
    await call('POST', `/admin/workers/${profile.id}/verification`, { token: admin, body: { decision: 'APPROVE', level: w.approve } });
  }
  workers[w.phone] = { token, id: profile.id, ...w };
}

const customers = {};
for (const c of CUSTOMERS) customers[c.phone] = { token: await account(c.phone, c.name, 'CUSTOMER'), ...c };

// Suppliers of building materials. Prices are examples, not market rates.
const SHOPS = [
  {
    phone: '9821000001', owner: 'Mohan Agrawal', at: 'baneshwor',
    shop: { name: 'Himal Hardware', panNo: '301111111', addressText: 'New Baneshwor Chowk', deliveryKm: 20, deliveryFee: 800, freeDeliveryFrom: 50000, about: 'Cement, rods and tools. Same-day delivery inside the Ring Road.' },
    products: [
      ['CEMENT', 'OPC cement, 50 kg', 'bag', 780, 10], ['CEMENT', 'PPC cement, 50 kg', 'bag', 690, 10], ['STEEL', 'TMT rod, 12 mm', 'kg', 105, 50],
      ['STEEL', 'Binding wire', 'kg', 140, 1], ['TOOLS', 'Wheelbarrow', 'piece', 5200, 1], ['ROOFING', 'Colour roofing sheet, 0.41 mm', 'sheet', 1650, 5],
    ],
  },
  {
    phone: '9821000002', owner: 'Sarita Joshi', at: 'patan',
    shop: { name: 'Patan Tiles and Paint', panNo: '302222222', addressText: 'Lagankhel', deliveryKm: 15, deliveryFee: 500, about: 'Tiles, paint and bathroom fittings.' },
    products: [
      ['TILES', 'Floor tile, 2 x 2 ft', 'box', 1450, 5], ['TILES', 'Bathroom wall tile, 12 x 18 in', 'box', 980, 5], ['PAINT', 'Interior emulsion paint, 20 L', 'bucket', 7800, 1],
      ['PAINT', 'Weather coat exterior paint, 20 L', 'bucket', 11500, 1], ['PLUMBING', 'Basin mixer tap', 'piece', 3400, 1], ['BRICKS', 'Machine-made brick', 'piece', 18, 500],
    ],
  },
];
for (const s of SHOPS) {
  const token = await account(s.phone, s.owner, 'SUPPLIER');
  const { city, lat, lng } = PLACES[s.at];
  let mine = await call('GET', '/shop', { token });
  if (mine.status === 'DRAFT') mine = await call('PUT', '/shop', { token, body: { ...s.shop, city, lat, lng } });
  if (mine.status === 'PENDING') await call('POST', `/admin/shops/${mine.id}/decision`, { token: admin, body: { decision: 'APPROVE' } });
  if (!mine.products.length) {
    for (const [category, name, unit, price, minQuantity] of s.products) await call('POST', '/shop/products', { token, body: { category, name, unit, price, minQuantity } });
  }
}

// An offer and two banners, to be changed or removed under Marketing in the admin panel.
const promos = await call('GET', '/admin/promos', { token: admin });
if (!(promos.items ?? promos).some((p) => p.code === 'WELCOME10')) {
  await call('POST', '/admin/promos', { token: admin, body: { code: 'WELCOME10', nameEn: 'Welcome offer', nameNe: 'स्वागत अफर', kind: 'PERCENT', value: 10, maxDiscount: 500, minSpend: 1000, appliesTo: 'ALL', automatic: false, firstOnly: false, active: true } });
}
const banners = await call('GET', '/admin/banners', { token: admin });
if (!(banners.items ?? banners).length) {
  const banner = { startsAt: null, endsAt: null, active: true };
  await call('POST', '/admin/banners', { token: admin, body: { ...banner, titleEn: '10% off with WELCOME10', titleNe: 'WELCOME10 बाट १०% छुट', textEn: 'Up to Rs. 500 off a booking or order over Rs. 1,000.', textNe: 'रु. १,००० माथिको बुकिङ वा अर्डरमा रु. ५०० सम्म छुट।', link: '/post-job', audience: 'CUSTOMER', sortOrder: 0 } });
  await call('POST', '/admin/banners', { token: admin, body: { ...banner, titleEn: 'Building materials to your site', titleNe: 'निर्माण सामग्री तपाईंको साइटमै', textEn: 'Order cement, rods, tiles and more from shops near you.', textNe: 'नजिकका पसलबाट सिमेन्ट, रड, टायल र अरू अर्डर गर्नुहोस्।', link: '/materials', audience: 'ALL', sortOrder: 1 } });
}

const existing = await call('GET', '/bookings', { token: customers['9841000001'].token });
if (existing.length > 0) {
  console.log('Demo bookings already exist; accounts and verifications refreshed.');
  process.exit(0);
}

async function jobFlow({ customer, worker, slug, title, description, amount, until }) {
  const c = customers[customer];
  const w = workers[worker];
  const p = PLACES[c.at];
  const job = await call('POST', '/jobs', {
    token: c.token,
    body: { categoryId: cats[slug], title, description, addressText: `House ${Math.floor(Math.random() * 90) + 10}, ${c.at[0].toUpperCase()}${c.at.slice(1)}, ${p.city}`, lat: p.lat, lng: p.lng, budgetMax: amount + 500 },
  });
  if (until === 'open') return;
  const quote = await call('POST', `/jobs/${job.id}/quotes`, { token: w.token, body: { amount, message: 'I can come tomorrow morning.', estimatedDuration: 'Half a day' } });
  if (until === 'quoted') return;
  const booking = await call('POST', `/quotes/${quote.id}/accept`, { token: c.token });
  if (until === 'requested') return;
  const act = (a, token, reason) => call('POST', `/bookings/${booking.id}/actions/${a}`, { token, body: reason ? { reason } : {} });
  await act('ACCEPT', w.token);
  if (until === 'confirmed') return;
  await act('START', w.token);
  if (until === 'disputed') {
    await act('DISPUTE', c.token, 'Water is still leaking after the repair');
    await call('POST', '/complaints', {
      token: c.token,
      body: { bookingId: booking.id, type: 'POOR_QUALITY', subject: 'Leak not fixed', description: 'The worker replaced the pipe joint but water is still leaking under the sink the next morning.' },
    });
    return;
  }
  await act('COMPLETE', w.token);
  await call('POST', `/bookings/${booking.id}/review`, {
    token: c.token,
    body: { quality: 5, timeliness: 4, professionalism: 5, communication: 5, value: 4, comment: 'Clean work, explained everything clearly.' },
  });
}

await jobFlow({ customer: '9841000001', worker: '9811000001', slug: 'plumbing', title: 'Fix leaking kitchen sink', description: 'Pipe under the kitchen sink leaks when the tap is open.', amount: 1500, until: 'done' });
await jobFlow({ customer: '9841000003', worker: '9811000003', slug: 'carpentry', title: 'Repair bedroom door frame', description: 'Door frame is cracked and the door no longer closes.', amount: 3500, until: 'done' });
await jobFlow({ customer: '9841000002', worker: '9811000002', slug: 'electrical', title: 'Install inverter and wiring', description: 'Need a 1 kVA inverter installed with wiring to 4 rooms.', amount: 6000, until: 'confirmed' });
await jobFlow({ customer: '9841000004', worker: '9811000004', slug: 'painting', title: 'Paint two rooms before Dashain', description: 'Two bedrooms, about 12x14 ft each, walls and ceiling.', amount: 18000, until: 'requested' });
await jobFlow({ customer: '9841000002', worker: '9811000001', slug: 'plumbing', title: 'Replace bathroom pipe joint', description: 'Joint behind the toilet drips constantly.', amount: 2200, until: 'disputed' });
await jobFlow({ customer: '9841000001', worker: '9811000003', slug: 'general-maintenance', title: 'Fix loose stair railing', description: 'Wooden railing on the stairs wobbles.', amount: 1200, until: 'quoted' });
await jobFlow({ customer: '9841000003', worker: '9811000002', slug: 'electrical', title: 'Kitchen socket sparks', description: 'One socket sparks when plugging in the kettle.', amount: 800, until: 'open' });

await call('POST', '/complaints', {
  token: workers['9811000004'].token,
  body: { type: 'PAYMENT', subject: 'Customer has not paid for extra paint', description: 'The customer asked for an extra coat and agreed to pay Rs. 2,000 more but has not paid.' },
});

console.log(`Demo data ready. Customers: ${CUSTOMERS.map((c) => c.phone).join(', ')}; workers: ${WORKERS.map((w) => w.phone).join(', ')}; password ${PASSWORD}.`);
