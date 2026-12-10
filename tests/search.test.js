const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');
const { search } = require('../src/search.js');

function data() {
  const d = M.emptyData();
  M.ensureDay(d, '2026-12-03').afternoon.notesHtml = '<p>เปิด R8/ProGuard ในแอป fuelapp</p>';
  M.ensureDay(d, '2026-12-08').morning.notesHtml = '<p>แก้ R8 crash</p>';
  const t = M.createTask(d, { app: 'quizapp', title: 'อัปเดต SDK', receivedDate: '2026-12-05', receivedSlot: 'morning' });
  t.detailHtml = '<ul><li data-check="0">อัปเดต targetSdk</li></ul>';
  return d;
}
test('finds diary text', () => {
  const r = search(data(), 'R8/pro');
  assert.equal(r.length, 1);
  assert.equal(r[0].type, 'day'); assert.equal(r[0].slot, 'afternoon'); assert.equal(r[0].date, '2026-12-03');
  assert.match(r[0].snippet, /R8\/ProGuard/);
});
test('finds a checklist line case-insensitively', () => {
  const r = search(data(), 'targetsdk');
  assert.equal(r.length, 1); assert.equal(r[0].type, 'task'); assert.equal(r[0].date, '2026-12-05');
});
test('sorted desc', () => {
  const r = search(data(), 'r8');
  assert.deepEqual(r.map((x) => x.date), ['2026-12-08', '2026-12-03']);
});
test('short query empty', () => {
  assert.deepEqual(search(data(), ' r '), []);
});
test('snippet trimmed with ellipsis', () => {
  const d = M.emptyData();
  M.ensureDay(d, '2026-12-01').morning.notesHtml = '<p>' + 'ก'.repeat(60) + 'KEY' + 'ข'.repeat(60) + '</p>';
  const r = search(d, 'key');
  assert.ok(r[0].snippet.startsWith('…')); assert.ok(r[0].snippet.endsWith('…'));
  assert.ok(r[0].snippet.includes('KEY'));
  assert.ok(r[0].snippet.length <= 42);
});

test('taskMatches looks in title, assigner, waiting on and details, case-insensitively', () => {
  const { taskMatches } = require('../src/search.js');
  const t = { title: 'shopapp – แก้บัค B9', assignedBy: 'พี่ฝน', waitingOn: 'หลังบ้าน', detailHtml: '<ul><li data-check="0">Fix Login</li></ul>' };
  assert.equal(taskMatches(t, 'b9'), true);
  assert.equal(taskMatches(t, 'ฝน'), true);
  assert.equal(taskMatches(t, 'หลังบ้าน'), true);
  assert.equal(taskMatches(t, 'login'), true);
  assert.equal(taskMatches(t, 'fuelapp'), false);
  assert.equal(taskMatches(t, '  '), true);
});
