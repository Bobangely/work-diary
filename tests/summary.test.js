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

test('weekTimeline: a bar per task, from the day it came in (or Monday) to the day it finished (or Sunday)', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { title: 'A', receivedDate: '2026-12-01' }); // came before the week
  M.setStatus(a, 'done', '2026-12-08');
  const b = M.createTask(d, { title: 'B', receivedDate: '2026-12-09', dueDate: '2026-12-10' });
  M.setStatus(b, 'in_progress', '2026-12-09');
  const c = M.createTask(d, { title: 'C', receivedDate: '2026-12-15' }); // after the week
  const old = M.createTask(d, { title: 'old', receivedDate: '2026-11-01' });
  M.setStatus(old, 'done', '2026-11-05');
  const rows = W.weekTimeline(d, '2026-12-10');
  assert.deepEqual(rows.map((r) => r.task.title), ['A', 'B']);
  assert.deepEqual([rows[0].from, rows[0].to, rows[0].state, rows[0].continues], [0, 1, 'done', true]);
  assert.deepEqual([rows[1].from, rows[1].to, rows[1].state], [2, 6, 'over']);
  assert.ok(!rows.some((r) => r.task === c));
});
test('toMessage: a short chat message for the mentor, with highlight and next week', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { title: 'fuelapp – SDK', receivedDate: '2026-12-07' });
  M.setStatus(a, 'done', '2026-12-08');
  const b = M.createTask(d, { title: 'quizapp – SDK', receivedDate: '2026-12-07' });
  b.detailHtml = '<ul><li data-check="1">x</li><li data-check="0">y</li></ul>';
  M.setStatus(b, 'in_progress', '2026-12-08');
  const sum = W.buildWeek(d, '2026-12-10');
  const short = W.toMessage(sum, { highlight: 'แก้ปุ่ม login ได้', next: 'ต่อ API' }, 'short');
  assert.ok(short.startsWith('สรุปงานสัปดาห์ 7 – 13 ธ.ค. 2569'));
  assert.ok(short.includes('เสร็จ: fuelapp – SDK'));
  assert.ok(short.includes('กำลังทำ: quizapp – SDK (1/2)'));
  assert.ok(short.includes('ไฮไลต์: แก้ปุ่ม login ได้'));
  assert.ok(short.includes('สัปดาห์หน้า: ต่อ API'));
  const plain = W.toMessage(sum, {}, 'short');
  assert.ok(!plain.includes('ไฮไลต์'));
  M.ensureDay(d, '2026-12-08').morning.notesHtml = '<ul><li>ลงโค้ดหน้า login</li></ul>';
  M.linkTask(d, '2026-12-08', 'morning', a.id);
  const long = W.toMessage(W.buildWeek(d, '2026-12-10'), { highlight: 'h' }, 'long');
  // the long message is the diary itself: dates, slots and what was written, no task lists
  assert.ok(long.startsWith('บันทึกการทำงาน 7 – 13 ธ.ค. 2569'));
  assert.ok(long.includes('อ. 8 ธ.ค. 2569'));
  assert.ok(long.includes('เช้า'));
  assert.ok(long.includes('ลงโค้ดหน้า login'));
  assert.ok(!long.includes('งานใหม่') && !long.includes('fuelapp') && !long.includes('🔗'));
  assert.ok(long.includes('ไฮไลต์: h'));
});
