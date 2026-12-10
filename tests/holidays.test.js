const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../src/holidays.js');

test('built-in holidays 2569', () => {
  assert.match(H.BUILT_IN['2026-12-10'], /รัฐธรรมนูญ/);
  assert.match(H.BUILT_IN['2026-12-31'], /สิ้นปี/);
  assert.match(H.BUILT_IN['2026-12-16'], /พิเศษ/);
});
test('built-in holidays 2570', () => {
  assert.match(H.BUILT_IN['2027-01-01'], /ขึ้นปีใหม่/);
  assert.match(H.BUILT_IN['2027-05-20'], /วิสาขบูชา/);
});
test('forRange merges custom and removed', () => {
  const r = H.forRange('2026-12-01', '2026-12-31', [
    { date: '2026-12-10', removed: true },
    { date: '2026-12-24', name: 'หยุดบริษัท' },
  ]);
  assert.equal('2026-12-10' in r, false);
  assert.equal(r['2026-12-24'], 'หยุดบริษัท');
  assert.match(r['2026-12-31'], /สิ้นปี/);
  assert.equal('2027-01-01' in r, false);
});
