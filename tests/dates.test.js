const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/dates.js');

test('toISO uses local date components', () => {
  assert.equal(D.toISO(new Date(2026, 11, 9, 0, 30)), '2026-12-09');
});
test('parseISO is local midnight', () => {
  const d = D.parseISO('2026-12-09');
  assert.equal(d.getFullYear(), 2026); assert.equal(d.getMonth(), 11); assert.equal(d.getDate(), 9); assert.equal(d.getHours(), 0);
});
test('addDays crosses month', () => {
  assert.equal(D.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(D.addDays('2027-01-01', -1), '2026-12-31');
});
test('diffDays', () => {
  assert.equal(D.diffDays('2026-12-08', '2026-12-11'), 3);
  assert.equal(D.diffDays('2026-12-11', '2026-12-08'), -3);
  assert.equal(D.diffDays('2026-12-30', '2027-01-02'), 3);
});
test('monthGrid rows run Sunday to Saturday', () => {
  assert.equal(D.monthGrid(2026, 11)[0], '2026-11-29');
  assert.equal(D.monthGrid(2026, 10)[0], '2026-11-01'); // the 1st is itself a Sunday
  assert.equal(D.monthGrid(2026, 7)[6], '2026-08-01'); // the 1st is a Saturday: end of the first row
});
test('calendarWeek runs Sunday to Saturday', () => {
  const w = D.calendarWeek('2026-12-16');
  assert.equal(w.start, '2026-12-13'); assert.equal(w.end, '2026-12-19'); assert.equal(w.days.length, 7);
  assert.equal(D.calendarWeek('2026-12-13').start, '2026-12-13');
  assert.equal(D.calendarWeek('2026-12-19').start, '2026-12-13');
});
test('weekStart', () => {
  assert.equal(D.weekStart('2026-12-09'), '2026-12-07');
  assert.equal(D.weekStart('2026-12-13'), '2026-12-07');
  assert.equal(D.weekStart('2026-12-07'), '2026-12-07');
});
test('weekRange crosses year', () => {
  const r = D.weekRange('2027-01-01');
  assert.equal(r.start, '2026-12-28'); assert.equal(r.end, '2027-01-03'); assert.equal(r.days.length, 7);
});
test('monthGrid', () => {
  const g = D.monthGrid(2026, 11);
  assert.equal(g[0], '2026-11-29'); assert.equal(g.length, 42); assert.ok(g.includes('2026-12-31'));
});
test('formatThai', () => {
  assert.equal(D.formatThai('2026-12-09', { weekday: true }), 'พ. 9 ธ.ค. 2569');
  assert.equal(D.formatThai('2026-12-09', { long: true, weekday: true }), 'วันพุธที่ 9 ธันวาคม 2569');
  assert.equal(D.formatThai('2026-12-09'), '9 ธ.ค. 2569');
});
test('formatThaiRange', () => {
  assert.equal(D.formatThaiRange('2026-12-28', '2027-01-03'), '28 ธ.ค. 2569 – 3 ม.ค. 2570');
  assert.equal(D.formatThaiRange('2026-11-30', '2026-12-06'), '30 พ.ย. – 6 ธ.ค. 2569');
  assert.equal(D.formatThaiRange('2026-12-07', '2026-12-13'), '7 – 13 ธ.ค. 2569');
});
test('isWeekend and thaiDayShort', () => {
  assert.equal(D.isWeekend('2026-12-12'), true);
  assert.equal(D.isWeekend('2026-12-09'), false);
  assert.equal(D.thaiDayShort('2026-12-10'), 'พฤ');
});
