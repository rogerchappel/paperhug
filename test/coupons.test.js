import test from 'node:test';
import assert from 'node:assert/strict';
import { createCouponPdf } from '../src/coupons.js';

const coupon = (title) => ({ for: 'For Her', title, description: 'Candles, a face mask — and a long bath.', when: '', where: 'Home' });

test('coupon sheet paginates by layout on A4 portrait', () => {
  const nine = Array.from({ length: 9 }, (_, i) => coupon(`Spa Day ${i + 1}`));
  const pdf = createCouponPdf({ title: 'Date Night Coupons', coupons: nine }).toString('latin1');
  assert.match(pdf, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(pdf, /\/Count 2/);
  assert.match(pdf, /\(Spa Day 9\) Tj/);
  assert.match(pdf, /\(Date Night Coupons\) Tj/);
  assert.match(pdf, /a face mask - and/);
  assert.match(createCouponPdf({ layout: '3x4', coupons: nine }).toString('latin1'), /\/Count 1/);
  const cinema = createCouponPdf({ layout: '1x4', theme: 'cinema', coupons: nine }).toString('latin1');
  assert.match(cinema, /\/Count 3/);
  assert.match(cinema, /\(No\. 00009\) Tj/);
});

test('coupon sheet rejects bad input', () => {
  assert.throws(() => createCouponPdf({ coupons: [] }), /non-empty/);
  assert.throws(() => createCouponPdf({ coupons: [{ title: '' }] }), /needs a "title"/);
  assert.throws(() => createCouponPdf({ layout: '5x5', coupons: [coupon('x')] }), /Unknown coupon layout/);
  assert.throws(() => createCouponPdf({ theme: 'neon', coupons: [coupon('x')] }), /Unknown coupon theme/);
});
