const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');

function mk(fields = {}) {
  const d = M.emptyData();
  const t = M.createTask(d, Object.assign({ title: 'A', receivedDate: '2026-12-04', receivedSlot: 'morning' }, fields));
  return { d, t };
}

test('emptyData shape', () => {
  const d = M.emptyData();
  assert.equal(d.version, 1); assert.deepEqual(d.tasks, []); assert.deepEqual(d.days, {});
  assert.deepEqual(d.settings.customHolidays, []);
});
test('STATUS_LABEL', () => {
  assert.deepEqual(M.STATUSES, ['not_started', 'in_progress', 'waiting_backend', 'done']);
  assert.equal(M.STATUS_LABEL.waiting_backend, 'รอหลังบ้าน');
});
test('createTask sets history', () => {
  const { d, t } = mk();
  assert.equal(d.tasks.length, 1);
  assert.equal(t.status, 'not_started');
  assert.deepEqual(t.statusHistory[0], { status: 'not_started', date: '2026-12-04', waitingOn: null });
  assert.deepEqual(t.subtasks, []);
  assert.ok(t.id.startsWith('t_'));
});
test('setStatus done sets completedDate and back clears it', () => {
  const { t } = mk();
  M.setStatus(t, 'done', '2026-12-08');
  assert.equal(t.completedDate, '2026-12-08');
  M.setStatus(t, 'in_progress', '2026-12-09');
  assert.equal(t.completedDate, null);
  assert.equal(t.statusHistory.length, 3);
});
test('setStatus waiting sets waitingOn', () => {
  const { t } = mk();
  M.setStatus(t, 'waiting_backend', '2026-12-09', 'พี่เมฆ');
  assert.equal(t.waitingOn, 'พี่เมฆ');
  assert.deepEqual(t.statusHistory.at(-1), { status: 'waiting_backend', date: '2026-12-09', waitingOn: 'พี่เมฆ' });
});
test('lateness', () => {
  const { t } = mk({ dueDate: '2026-12-08' });
  assert.equal(M.lateness(t, '2026-12-08'), null);
  assert.deepEqual(M.lateness(t, '2026-12-09'), { kind: 'overdue', days: 1 });
  M.setStatus(t, 'done', '2026-12-08');
  assert.deepEqual(M.lateness(t, '2026-12-20'), { kind: 'ontime', days: 0 });
  t.completedDate = '2026-12-11';
  assert.deepEqual(M.lateness(t, '2026-12-20'), { kind: 'late', days: 3 });
  const { t: t2 } = mk();
  assert.equal(M.lateness(t2, '2026-12-20'), null);
});
test('statusAsOf', () => {
  const { t } = mk({ receivedDate: '2026-12-01' });
  M.setStatus(t, 'in_progress', '2026-12-03');
  M.setStatus(t, 'waiting_backend', '2026-12-10', 'พี่เมฆ');
  assert.deepEqual(M.statusAsOf(t, '2026-12-06'), { status: 'in_progress', waitingOn: null });
  assert.deepEqual(M.statusAsOf(t, '2026-12-10'), { status: 'waiting_backend', waitingOn: 'พี่เมฆ' });
  assert.equal(M.statusAsOf(t, '2026-11-30'), null);
});
test('progress counts the checklist lines in the details', () => {
  const { t } = mk();
  assert.deepEqual(M.progress(t), { done: 0, total: 0 });
  t.detailHtml = '<p>intro</p><ul><li data-check="1">R8</li><li data-check="0">targetSdk</li></ul><ul><li>plain bullet</li></ul>';
  assert.deepEqual(M.progress(t), { done: 1, total: 2 });
  assert.deepEqual(M.checklist(t), [{ text: 'R8', done: true }, { text: 'targetSdk', done: false }]);
});
test('setDetail auto-starts on the first tick and reports allDone', () => {
  const { t } = mk();
  assert.deepEqual(M.setDetail(t, '<ul><li data-check="0">a</li><li data-check="0">b</li></ul>', '2026-12-05'), { autoStarted: false, allDone: false });
  assert.deepEqual(M.setDetail(t, '<ul><li data-check="1">a</li><li data-check="0">b</li></ul>', '2026-12-05'), { autoStarted: true, allDone: false });
  assert.equal(t.status, 'in_progress');
  assert.deepEqual(M.setDetail(t, '<ul><li data-check="1">a</li><li data-check="1">b</li></ul>', '2026-12-06'), { autoStarted: false, allDone: true });
  assert.equal(t.status, 'in_progress');
});
test('old subtasks move into the details as a checklist', () => {
  const d = M.normalizeData({ tasks: [{ id: 'x', title: 'A', receivedDate: '2026-12-01', receivedSlot: 'morning', detailHtml: '<p>note</p>',
    subtasks: [{ id: 's1', text: 'R8', done: true, doneDate: '2026-12-02' }, { id: 's2', text: 'a<b', done: false }] }] });
  const t = d.tasks[0];
  assert.deepEqual(t.subtasks, []);
  assert.equal(t.detailHtml, '<p>note</p><ul><li data-check="1">R8</li><li data-check="0">a&lt;b</li></ul>');
  assert.deepEqual(M.progress(t), { done: 1, total: 2 });
});
test('deleteTask removes links', () => {
  const { d, t } = mk();
  const day = M.ensureDay(d, '2026-12-09');
  day.morning.notesHtml = '<p>x</p>';
  M.linkTask(d, '2026-12-09', 'morning', t.id);
  M.linkTask(d, '2026-12-09', 'morning', t.id);
  assert.deepEqual(M.getDay(d, '2026-12-09').morning.linkedTaskIds, [t.id]);
  M.deleteTask(d, t.id);
  assert.equal(d.tasks.length, 0);
  assert.deepEqual(M.getDay(d, '2026-12-09').morning.linkedTaskIds, []);
  assert.equal(M.getDay(d, '2026-12-09').morning.notesHtml, '<p>x</p>');
});
test('normalizeData fills defaults', () => {
  const d = M.normalizeData({ tasks: [{ id: 't1', title: 'x' }], days: { '2026-12-09': { morning: { notesHtml: 'a' } } } });
  assert.deepEqual(d.settings.customHolidays, []);
  assert.deepEqual(d.tasks[0].subtasks, []);
  assert.equal(d.tasks[0].statusHistory.length, 1);
  assert.equal(d.tasks[0].status, 'not_started');
  assert.equal(d.days['2026-12-09'].afternoon.notesHtml, '');
  assert.deepEqual(d.days['2026-12-09'].morning.linkedTaskIds, []);
  assert.deepEqual(M.normalizeData(null).tasks, []);
});
test('receivedOn follows receivedDate', () => {
  const { d, t } = mk();
  assert.deepEqual(M.receivedOn(d, '2026-12-04', 'morning').map((x) => x.id), [t.id]);
  assert.deepEqual(M.receivedOn(d, '2026-12-04', 'afternoon'), []);
  M.updateTask(d, t.id, { receivedDate: '2026-12-05' });
  assert.deepEqual(M.receivedOn(d, '2026-12-04', 'morning'), []);
  assert.equal(M.receivedOn(d, '2026-12-05', 'morning').length, 1);
});
test('updateTask status goes through setStatus', () => {
  const { d, t } = mk();
  M.updateTask(d, t.id, { status: 'done', title: 'B' }, '2026-12-09');
  assert.equal(t.title, 'B'); assert.equal(t.completedDate, '2026-12-09');
});
test('dueOn, hasEntry, distinctValues', () => {
  const { d, t } = mk({ dueDate: '2026-12-11', app: 'fuelapp', assignedBy: 'พี่เมฆ' });
  M.createTask(d, { title: 'C', assignedBy: 'พี่ฝน', receivedDate: '2026-12-01', receivedSlot: 'afternoon' });
  assert.deepEqual(M.dueOn(d, '2026-12-11').map((x) => x.id), [t.id]);
  assert.equal(M.hasEntry(d, '2026-12-04'), true);
  assert.equal(M.hasEntry(d, '2026-12-09'), false);
  M.ensureDay(d, '2026-12-09').afternoon.notesHtml = '<p><br></p>';
  assert.equal(M.hasEntry(d, '2026-12-09'), false);
  M.ensureDay(d, '2026-12-09').afternoon.notesHtml = '<p>ok</p>';
  assert.equal(M.hasEntry(d, '2026-12-09'), true);
  assert.deepEqual(M.distinctValues(d, 'assignedBy'), ['พี่ฝน', 'พี่เมฆ']);
});

test('editing completedDate moves the done history entry (backdating keeps it in that week)', () => {
  const { d, t } = mk({ dueDate: '2026-12-04' });
  M.updateTask(d, t.id, { status: 'done' }, '2026-12-07');
  M.updateTask(d, t.id, { completedDate: '2026-12-04' }, '2026-12-07');
  assert.equal(t.completedDate, '2026-12-04');
  assert.equal(M.statusAsOf(t, '2026-12-06').status, 'done');
});

test('parseData rejects an empty file instead of treating it as new data', () => {
  assert.throws(() => M.parseData(''), /ว่าง/);
  assert.throws(() => M.parseData('   '), /ว่าง/);
  assert.throws(() => M.parseData('{oops'), /เสียหาย/);
  assert.equal(M.parseData('{"tasks":[]}').tasks.length, 0);
});

test('daySnapshot sums up one day for the week box', () => {
  const { d, t } = mk({ dueDate: '2026-12-08' });
  M.ensureDay(d, '2026-12-04').morning.notesHtml = '<p>ประชุม</p>';
  M.createTask(d, { title: 'B', receivedDate: '2026-12-04', receivedSlot: 'afternoon' });
  const s = M.daySnapshot(d, '2026-12-04');
  assert.deepEqual(s, { morning: true, afternoon: false, received: 2, due: 0 });
  assert.equal(M.daySnapshot(d, '2026-12-08').due, 1);
  assert.deepEqual(M.daySnapshot(d, '2026-12-20'), { morning: false, afternoon: false, received: 0, due: 0 });
});

test('dayDigest gives the lines a day holds, for cell cards and previews', () => {
  const { d, t } = mk({ app: 'shopapp', title: 'แก้บัค', dueDate: '2026-12-04' });
  M.ensureDay(d, '2026-12-04').morning.notesHtml = '<h3>แก้บัค gs</h3><ul><li>แก้หน้า login</li><li>logout</li></ul>';
  M.ensureDay(d, '2026-12-04').afternoon.notesHtml = '<p></p>';
  const g = M.dayDigest(d, '2026-12-04');
  assert.deepEqual(g.notes, [{ slot: 'morning', lines: ['แก้บัค gs', '• แก้หน้า login', '• logout'] }]);
  assert.deepEqual(g.received, ['shopapp – แก้บัค']);
  assert.deepEqual(g.due, ['shopapp – แก้บัค']);
  assert.deepEqual(M.dayDigest(d, '2026-12-20'), { notes: [], received: [], due: [] });
});

test('the app name folds into the task title', () => {
  const d = M.normalizeData({ tasks: [
    { id: 'a', app: 'shopapp', title: 'แก้บัค B9', receivedDate: '2026-12-01', receivedSlot: 'morning' },
    { id: 'b', app: 'fuelapp', title: 'fuelapp – SDK', receivedDate: '2026-12-01', receivedSlot: 'morning' },
    { id: 'c', app: 'stockapp', title: '', receivedDate: '2026-12-01', receivedSlot: 'morning' }] });
  assert.deepEqual(d.tasks.map((t) => [t.app, t.title]), [['', 'shopapp – แก้บัค B9'], ['', 'fuelapp – SDK'], ['', 'stockapp']]);
  assert.equal(M.taskLabel(d.tasks[0]), 'shopapp – แก้บัค B9');
});

test('folding the app into the title skips a repeat and a leading dash, and repairs earlier folds', () => {
  const d = M.normalizeData({ tasks: [
    { id: 'a', app: 'exam', title: 'examapp', receivedDate: '2026-12-01', receivedSlot: 'morning' },
    { id: 'b', app: 'เว็ปstockapp', title: '- เพิ่มกราฟ ตลาดหุ้น', receivedDate: '2026-12-01', receivedSlot: 'morning' },
    { id: 'c', title: 'exam – examapp', receivedDate: '2026-12-01', receivedSlot: 'morning' },
    { id: 'd', title: 'เว็ปstockapp – - เพิ่มกราฟ', receivedDate: '2026-12-01', receivedSlot: 'morning' },
    { id: 'e', title: 'shopapp – แก้บัค B9', receivedDate: '2026-12-01', receivedSlot: 'morning' }] });
  assert.deepEqual(d.tasks.map((t) => t.title), ['examapp', 'เว็ปstockapp – เพิ่มกราฟ ตลาดหุ้น', 'examapp', 'เว็ปstockapp – เพิ่มกราฟ', 'shopapp – แก้บัค B9']);
});

test('dateIndex groups tasks by received and due date in one pass, and digests read from it', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { title: 'A', receivedDate: '2026-12-01', receivedSlot: 'morning', dueDate: '2026-12-03' });
  const b = M.createTask(d, { title: 'B', receivedDate: '2026-12-01', receivedSlot: 'afternoon' });
  const idx = M.dateIndex(d);
  assert.deepEqual(idx.received.get('2026-12-01').map((t) => t.id), [a.id, b.id]);
  assert.deepEqual(idx.due.get('2026-12-03').map((t) => t.id), [a.id]);
  assert.equal(idx.due.get('2026-12-01'), undefined);
  assert.deepEqual(M.dayDigest(d, '2026-12-01', idx), M.dayDigest(d, '2026-12-01'));
  assert.deepEqual(M.daySnapshot(d, '2026-12-03', idx), M.daySnapshot(d, '2026-12-03'));
  assert.equal(M.hasEntry(d, '2026-12-01', idx), true);
});

test('streak counts working days in a row with a diary note, ending today or the last working day', () => {
  const d = M.emptyData();
  const note = (iso) => { M.ensureDay(d, iso).morning.notesHtml = '<p>x</p>'; };
  const workday = (iso) => { const g = new Date(iso + 'T00:00:00').getDay(); return g !== 0 && g !== 6 && iso !== '2026-12-07'; };
  // Wed 9, Tue 8 noted; Mon 7 is a holiday; Fri 4 noted; Thu 3 empty
  note('2026-12-09'); note('2026-12-08'); note('2026-12-04');
  assert.equal(M.streak(d, '2026-12-09', workday), 3);
  // Thu 10 not written yet: the streak still stands until the day is over
  assert.equal(M.streak(d, '2026-12-10', workday), 3);
  // a weekend today does not break it either
  note('2026-12-10'); note('2026-12-11');
  assert.equal(M.streak(d, '2026-12-13', workday), 5);
  assert.equal(M.streak(M.emptyData(), '2026-12-09', workday), 0);
});

test('sortTasks puts starred tasks first, then by due date (no due date last)', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { title: 'A', receivedDate: '2026-12-01', receivedSlot: 'morning', dueDate: '2026-12-20' });
  const b = M.createTask(d, { title: 'B', receivedDate: '2026-12-01', receivedSlot: 'morning', dueDate: '2026-12-05' });
  const c = M.createTask(d, { title: 'C', receivedDate: '2026-12-01', receivedSlot: 'morning' });
  M.updateTask(d, c.id, { starred: true });
  assert.deepEqual(M.sortTasks(d.tasks).map((t) => t.title), ['C', 'B', 'A']);
  assert.equal(M.normalizeData({ tasks: [{ id: 'x', title: 'X', receivedDate: '2026-12-01', receivedSlot: 'morning', starred: 'yes' }] }).tasks[0].starred, true);
  assert.equal(M.normalizeData({ tasks: [{ id: 'y', title: 'Y', receivedDate: '2026-12-01', receivedSlot: 'morning' }] }).tasks[0].starred, false);
});

test('weekWritten: this week\'s working days, which have notes, nothing carried from last week', () => {
  const d = M.emptyData();
  const work = (iso) => ![0, 6].includes(new Date(iso + 'T00:00:00').getDay());
  M.ensureDay(d, '2026-12-07').morning.notesHtml = '<p>mon</p>';   // Monday
  M.ensureDay(d, '2026-12-09').afternoon.notesHtml = '<p>wed</p>'; // Wednesday
  M.ensureDay(d, '2026-12-13').morning.notesHtml = '<p>sun</p>';   // Sunday: written, not a working day
  M.ensureDay(d, '2026-12-04').morning.notesHtml = '<p>last fri</p>';
  const w = M.weekWritten(d, '2026-12-10', work);
  assert.equal(w.total, 5);
  assert.equal(w.done, 2);
  assert.deepEqual(w.days.filter((x) => x.workday).map((x) => x.written), [true, false, true, false, false]);
});
test('totalWritten counts every day with notes and never drops for a gap', () => {
  const d = M.emptyData();
  M.ensureDay(d, '2026-11-02').morning.notesHtml = '<p>a</p>';
  M.ensureDay(d, '2026-12-01').afternoon.notesHtml = '<p>b</p>';
  M.ensureDay(d, '2026-12-02');
  assert.equal(M.totalWritten(d), 2);
});

test('weeks: per-week highlight and plan are kept through normalize', () => {
  const d = M.normalizeData({ weeks: { '2026-12-07': { highlight: 'h', next: 'n', junk: 1 }, bad: {} } });
  assert.deepEqual(d.weeks, { '2026-12-07': { highlight: 'h', next: 'n' } });
  assert.deepEqual(M.emptyData().weeks, {});
});

test('work hours and custom templates from the version that had them are dropped; notes and mood stay', () => {
  const d = M.normalizeData({
    days: { '2026-12-10': { morning: { notesHtml: '<p>a</p>' }, hours: { checkIn: '09:00', checkOut: '18:00', breakMins: 60 }, mood: 'flow' } },
    settings: { templates: [{ name: 'x', html: '<p>y</p>' }], internship: { start: '2026-11-01', end: '2027-01-01', targetHours: 480, defaultBreakMins: 60, milestones: [] } },
  });
  assert.deepEqual(Object.keys(d.days['2026-12-10']).sort(), ['afternoon', 'mood', 'morning']);
  assert.equal(d.days['2026-12-10'].mood, 'flow');
  assert.equal('templates' in d.settings, false);
  assert.deepEqual(d.settings.internship, { start: '2026-11-01', end: '2027-01-01', milestones: [] });
});
