const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');
const I = require('../src/insights.js');

const work = (iso) => ![0, 6].includes(new Date(iso + 'T00:00:00').getDay());

test('internship progress counts working days and places milestones on the rail', () => {
  // Mon 7 Dec to Fri 18 Dec 2026: 10 working days
  const p = I.internship({ start: '2026-12-07', end: '2026-12-18', milestones: [{ date: '2026-12-11', label: 'ครึ่งทาง' }] }, '2026-12-10', work);
  assert.equal(p.total, 10);
  assert.equal(p.done, 3); // Mon, Tue, Wed are behind; today is not done yet
  assert.equal(p.left, 7);
  assert.equal(Math.round(p.pct), 30);
  assert.equal(p.milestones[0].label, 'ครึ่งทาง');
  assert.equal(Math.round(p.milestones[0].pct), 40);
  assert.equal(p.state, 'during');
});
test('internship progress before the start, after the end, and unset', () => {
  const s = { start: '2026-12-07', end: '2026-12-18', milestones: [] };
  assert.equal(I.internship(s, '2026-12-01', work).state, 'before');
  const after = I.internship(s, '2026-12-25', work);
  assert.equal(after.state, 'after');
  assert.equal(after.left, 0);
  assert.equal(after.pct, 100);
  assert.equal(I.internship({}, '2026-12-10', work), null);
  assert.equal(I.internship({ start: '2026-12-18', end: '2026-12-07' }, '2026-12-10', work), null);
});

test('dueTone: how near a due date is, for the colour of its tag', () => {
  const t = (dueDate, status = 'in_progress') => ({ dueDate, status });
  assert.equal(I.dueTone(t(null), '2026-12-10'), null);
  assert.equal(I.dueTone(t('2026-12-20'), '2026-12-10'), 'far');
  assert.equal(I.dueTone(t('2026-12-13'), '2026-12-10'), 'soon');
  assert.equal(I.dueTone(t('2026-12-11'), '2026-12-10'), 'tomorrow');
  assert.equal(I.dueTone(t('2026-12-10'), '2026-12-10'), 'today');
  assert.equal(I.dueTone(t('2026-12-08'), '2026-12-10'), 'over');
  assert.equal(I.dueTone(t('2026-12-08', 'done'), '2026-12-10'), null);
});

test('dayLevel grades how much a day holds, 0 to 4, and marks days a task was finished', () => {
  const d = M.emptyData();
  assert.deepEqual(I.dayLevel(d, '2026-12-10'), { level: 0, finished: 0 });
  M.ensureDay(d, '2026-12-10').morning.notesHtml = '<p>a</p>';
  assert.equal(I.dayLevel(d, '2026-12-10').level, 1);
  M.ensureDay(d, '2026-12-10').afternoon.notesHtml = '<ul><li>a</li><li>b</li><li>c</li><li>d</li><li>e</li><li>f</li><li>g</li><li>h</li></ul>';
  assert.equal(I.dayLevel(d, '2026-12-10').level, 4);
  const t = M.createTask(d, { title: 'x', receivedDate: '2026-12-01' });
  M.setStatus(t, 'done', '2026-12-10');
  assert.equal(I.dayLevel(d, '2026-12-10').finished, 1);
});

test('wrapped sums up the internship so far', () => {
  const d = M.emptyData();
  const a = M.createTask(d, { title: 'shopapp – แก้บัค login', receivedDate: '2026-12-01', dueDate: '2026-12-05' });
  a.detailHtml = '<ul><li data-check="1">x</li><li data-check="1">y</li><li data-check="0">z</li></ul>';
  M.setStatus(a, 'done', '2026-12-04');
  const b = M.createTask(d, { title: 'shopapp – เพิ่มปุ่ม', receivedDate: '2026-12-02', dueDate: '2026-12-03' });
  M.setStatus(b, 'done', '2026-12-06');
  M.createTask(d, { title: 'quizapp – SDK', receivedDate: '2026-12-02' });
  M.ensureDay(d, '2026-12-02').morning.notesHtml = '<ul><li>1</li><li>2</li><li>3</li></ul>';
  M.ensureDay(d, '2026-12-03').morning.notesHtml = '<p>1</p>';
  const w = I.wrapped(d, '2026-12-01', '2026-12-31');
  assert.equal(w.daysWritten, 2);
  assert.equal(w.tasksReceived, 3);
  assert.equal(w.tasksDone, 2);
  assert.equal(w.onTime, 1);
  assert.equal(w.ticked, 2);
  assert.equal(w.topApp.name, 'shopapp');
  assert.equal(w.topApp.count, 2);
  assert.equal(w.busiest.date, '2026-12-02');
  assert.equal(w.lines, 4);
});

test('idleDays: whole days since a task was last touched; finished work is never idle', () => {
  const t = { status: 'in_progress', updatedAt: '2026-12-04T09:00:00.000Z' };
  assert.equal(I.idleDays(t, '2026-12-10'), 6);
  assert.equal(I.idleDays(Object.assign({}, t, { status: 'done' }), '2026-12-10'), 0);
  assert.equal(I.idleDays({ status: 'not_started' }, '2026-12-10'), 0);
});
test('dueGroup sorts work into over / this week / later / no date / done', () => {
  const g = (dueDate, status = 'in_progress') => I.dueGroup({ dueDate, status }, '2026-12-10');
  assert.equal(g('2026-12-08'), 'over');
  assert.equal(g('2026-12-10'), 'week');
  assert.equal(g('2026-12-17'), 'week');
  assert.equal(g('2026-12-18'), 'later');
  assert.equal(g(null), 'none');
  assert.equal(g('2026-12-08', 'done'), 'done');
});

test('workload: how many tasks sit in each status and where each piece of the bar starts', () => {
  const w = I.workload([
    { status: 'not_started', dueDate: '2026-12-01' }, { status: 'in_progress', starred: true },
    { status: 'done', dueDate: '2026-12-01', starred: true }, { status: 'done' },
  ], '2026-12-10');
  assert.equal(w.total, 4);
  assert.deepEqual(w.parts.map((p) => [p.status, p.n, p.from, p.share]), [
    ['not_started', 1, 0, 0.25], ['in_progress', 1, 0.25, 0.25], ['waiting_backend', 0, 0.5, 0], ['done', 2, 0.5, 0.5]]);
  assert.equal(w.starred, 2);
  assert.equal(w.over, 1); // late but finished does not count
  assert.deepEqual(I.workload([], '2026-12-10').parts.map((p) => p.share), [0, 0, 0, 0]);
});

test('train: the picked one, or steam when nothing valid is picked', () => {
  const T = require('../src/ui/train.js');
  assert.equal(T.kindOf({ train: 'wood' }), 'wood');
  for (const s of [{}, null, { train: 'rocket' }, { train: 'constructor' }]) assert.equal(T.kindOf(s), 'steam');
  for (const k of Object.values(T.KINDS)) assert.equal((k.svg().match(/class="tr-car"/g) || []).length, 3);
});
