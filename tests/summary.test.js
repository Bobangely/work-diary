const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');
const W = require('../src/summary.js');

test('summary uses status as of week end', () => {
  const d = M.emptyData();
  const t = M.createTask(d, { title: 'A', receivedDate: '2026-12-01', receivedSlot: 'morning' });
  M.setStatus(t, 'in_progress', '2026-12-03');
  M.setStatus(t, 'done', '2026-12-09');
  const s = W.buildWeek(d, '2026-12-01');
  assert.equal(s.start, '2026-11-30'); assert.equal(s.end, '2026-12-06');
  assert.deepEqual(s.inProgress.map((x) => x.task.id), [t.id]);
  assert.equal(s.done.length, 0);
  assert.deepEqual(s.received.map((x) => x.id), [t.id]);
});
test('done with lateness', () => {
  const d = M.emptyData();
  const t = M.createTask(d, { title: 'A', receivedDate: '2026-12-01', receivedSlot: 'morning', dueDate: '2026-12-02' });
  M.setStatus(t, 'done', '2026-12-04');
  const s = W.buildWeek(d, '2026-12-04');
  assert.deepEqual(s.done[0].lateness, { kind: 'late', days: 2 });
});
test('inProgress lists the ticked checklist lines', () => {
  const d = M.emptyData();
  const t = M.createTask(d, { title: 'A', receivedDate: '2026-11-20', receivedSlot: 'morning' });
  M.setStatus(t, 'in_progress', '2026-11-21');
  t.detailHtml = '<ul><li data-check="1">old</li><li data-check="1">new</li><li data-check="0">todo</li></ul>';
  const s = W.buildWeek(d, '2026-12-02');
  assert.deepEqual(s.inProgress[0].ticked, ['old', 'new']);
});
test('summary across year boundary', () => {
  const d = M.emptyData();
  M.createTask(d, { title: 'X', receivedDate: '2026-12-29', receivedSlot: 'morning' });
  M.createTask(d, { title: 'Y', receivedDate: '2027-01-02', receivedSlot: 'afternoon' });
  const s = W.buildWeek(d, '2027-01-01');
  assert.deepEqual(s.received.map((t) => t.title), ['X', 'Y']);
});
test('days only with entries', () => {
  const d = M.emptyData();
  M.ensureDay(d, '2026-12-08').morning.notesHtml = '<p>a</p>';
  M.ensureDay(d, '2026-12-09').morning.notesHtml = '<p><br></p>';
  const s = W.buildWeek(d, '2026-12-08');
  assert.deepEqual(s.days.map((x) => x.date), ['2026-12-08']);
});
test('toText exact format', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { app: 'fuelapp', title: 'อัปเดต SDK', receivedDate: '2026-11-30', receivedSlot: 'morning', dueDate: '2026-12-08' });
  M.setStatus(a, 'done', '2026-12-08');
  const b = M.createTask(d, { title: 'ต่อพารามนอกแอป', receivedDate: '2026-11-30', receivedSlot: 'morning' });
  M.setStatus(b, 'waiting_backend', '2026-12-01', 'หลังบ้านพี่เมฆ');
  M.ensureDay(d, '2026-12-08').morning.notesHtml = '<ul><li>แก้บั๊ก</li></ul>';
  const s = W.buildWeek(d, '2026-12-09');
  assert.equal(W.toText(s, d), [
    'สรุปงานสัปดาห์ 7 – 13 ธ.ค. 2569',
    '',
    '✅ งานที่เสร็จ (1)',
    '• fuelapp – อัปเดต SDK (ทันกำหนด)',
    '',
    '🕓 รอหลังบ้าน (1)',
    '• ต่อพารามนอกแอป — รอ: หลังบ้านพี่เมฆ',
    '',
    '📅 บันทึกรายวัน',
    'อ. 8 ธ.ค. 2569',
    '  เช้า:',
    '  • แก้บั๊ก',
  ].join('\n'));
});
test('toText in-progress and late', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { title: 'A', receivedDate: '2026-12-07', receivedSlot: 'morning', dueDate: '2026-12-07' });
  M.setStatus(a, 'done', '2026-12-09');
  const b = M.createTask(d, { app: 'prayapp', title: 'SDK', receivedDate: '2026-12-01', receivedSlot: 'morning' });
  M.setStatus(b, 'in_progress', '2026-12-08');
  b.detailHtml = '<ul><li data-check="1">x</li><li data-check="0">y</li></ul>';
  const txt = W.toText(W.buildWeek(d, '2026-12-09'), d);
  assert.match(txt, /• A \(เลท 2 วัน\)/);
  assert.match(txt, /⏳ กำลังทำ \(1\)\n• prayapp – SDK \(1\/2\)\n  ✓ x/);
  assert.match(txt, /📥 งานใหม่ที่ได้รับ \(1\)\n• A/);
});
