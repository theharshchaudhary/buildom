import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  availableActions,
  nextStatus,
  normalizePhone,
  signupCompleteSchema,
  createJobSchema,
  formatNpr,
  isWithinWorkingHours,
  nepalDayAndHour,
  priceBooking,
  translate,
} from './index';

test('phone numbers normalise to +977', () => {
  assert.equal(normalizePhone('9841234567'), '+9779841234567');
  assert.equal(normalizePhone('+977 984-123-4567'), '+9779841234567');
  assert.equal(normalizePhone('9512345678'), null); // 95 is not a mobile prefix
  assert.equal(normalizePhone('12345'), null);
});

test('only the provider can approve a booking request', () => {
  assert.equal(nextStatus('REQUESTED', 'ACCEPT', 'WORKER'), 'CONFIRMED');
  assert.equal(nextStatus('REQUESTED', 'ACCEPT', 'CUSTOMER'), null);
  assert.equal(nextStatus('REQUESTED', 'START', 'WORKER'), null);
  assert.deepEqual(availableActions('REQUESTED', 'CUSTOMER'), ['CANCEL']);
  assert.deepEqual(availableActions('REQUESTED', 'WORKER'), ['ACCEPT', 'REJECT', 'CANCEL']);
});

test('in-progress work cannot be cancelled, only disputed', () => {
  assert.equal(nextStatus('IN_PROGRESS', 'CANCEL', 'CUSTOMER'), null);
  assert.equal(nextStatus('IN_PROGRESS', 'DISPUTE', 'CUSTOMER'), 'DISPUTED');
});

test('signup validation', () => {
  const ok = signupCompleteSchema.safeParse({
    phone: '9841234567',
    code: '123456',
    fullName: 'Sita Shrestha',
    password: 'secret123',
    role: 'CUSTOMER',
  });
  assert.ok(ok.success);
  const bad = signupCompleteSchema.safeParse({
    phone: '9841234567',
    code: '123456',
    fullName: 'Sita',
    password: 'onlyletters',
    role: 'ADMIN',
  });
  assert.ok(!bad.success);
});

test('a job needs a location', () => {
  const r = createJobSchema.safeParse({
    categoryId: 'c1',
    title: 'Fix leaking tap',
    description: 'Kitchen tap drips all night long',
  });
  assert.ok(!r.success);
  assert.equal(r.error.issues[0].message, 'errors.locationRequired');
});

test('NPR formatting uses Nepali grouping and digits', () => {
  assert.equal(formatNpr(150000, 'en'), 'Rs. 1,50,000');
  assert.equal(formatNpr(1500, 'ne'), 'रु. १,५००');
  assert.equal(translate('ne', 'missing.key'), 'missing.key');
  assert.equal(translate('en', 'job.quoteCount', { count: 1 }), '1 quote');
  assert.equal(translate('en', 'job.quoteCount', { count: 2 }), '2 quotes');
});

test('booking prices by model, with emergency surcharge', () => {
  const rates = { hourlyRate: 700, halfDayRate: 2500, fullDayRate: null };
  assert.deepEqual(priceBooking(rates, { model: 'HOURLY', hours: 3 }), { base: 2100, emergencyFee: 0, total: 2100 });
  assert.deepEqual(priceBooking(rates, { model: 'HALF_DAY', emergencyPercent: 25 }), { base: 2500, emergencyFee: 625, total: 3125 });
  assert.equal(priceBooking(rates, { model: 'FULL_DAY' }), null, 'no full-day rate set');
  assert.equal(priceBooking(rates, { model: 'HOURLY' }), null, 'hours missing');
  assert.equal(priceBooking(rates, { model: 'FIXED' })?.total, null, 'fixed job may have no price yet');
});

test('working hours are checked in Nepal time', () => {
  // Saturday 20:00 UTC is Sunday 01:45 in Nepal.
  const at = new Date('2026-12-26T20:00:00Z');
  assert.deepEqual(nepalDayAndHour(at), { day: 0, hour: 1.75 });
  const w = { workDays: [0], workStartHour: 7, workEndHour: 19 };
  assert.equal(isWithinWorkingHours(w, at), false);
  assert.equal(isWithinWorkingHours(w, new Date('2026-12-27T06:15:00Z')), true, 'Sunday noon');
  assert.equal(isWithinWorkingHours(w, new Date('2026-12-28T06:15:00Z')), false, 'Monday is off');
});
