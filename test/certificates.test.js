import test from 'node:test';
import assert from 'node:assert/strict';
import { createCertificatePdf } from '../src/certificates.js';

test('certificates render one A4 landscape page each with shared defaults', () => {
  const pdf = createCertificatePdf({
    theme: 'kids',
    signedBy: 'Mum',
    certificates: [
      { title: 'Certificate of Bravery', name: 'Mia', achievement: 'For riding her bike — no training wheels.' },
      { name: 'Leo', achievement: 'For reading a whole chapter book.', signedBy: 'Dad' }
    ]
  }).toString('latin1');
  assert.match(pdf, /\/MediaBox \[0 0 841\.89 595\.28\]/);
  assert.match(pdf, /\/Count 2/);
  assert.match(pdf, /\(Bravery\) Tj/);
  assert.match(pdf, /\(Achievement\) Tj/);
  assert.match(pdf, /\(Mum\) Tj/);
  assert.match(pdf, /\(Dad\) Tj/);
  assert.match(pdf, /bike - no training/);
  const portrait = createCertificatePdf({ orientation: 'portrait', badge: 'heart', name: 'Mia', achievement: 'x' }).toString('latin1');
  assert.match(portrait, /\/MediaBox \[0 0 595\.28 841\.89\]/);
});

test('certificates reject bad input', () => {
  assert.throws(() => createCertificatePdf({ certificates: [] }), /non-empty/);
  assert.throws(() => createCertificatePdf({ name: 'Mia' }), /needs an "achievement"/);
  assert.throws(() => createCertificatePdf({ name: 'Mia', achievement: 'x' }, { theme: 'neon' }), /Unknown certificate theme/);
  assert.throws(() => createCertificatePdf({ name: 'Mia', achievement: 'x' }, { orientation: 'sideways' }), /Unknown certificate orientation/);
  assert.throws(() => createCertificatePdf({ name: 'Mia', achievement: 'x', badge: 'trophy' }), /Unknown certificate badge/);
});
