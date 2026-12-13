const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');
const G = require('../src/merge.js');

const clone = (x) => JSON.parse(JSON.stringify(x));
function base() {
  const d = M.emptyData();
  M.createTask(d, { title: 'A', receivedDate: '2026-12-01' });
  M.createTask(d, { title: 'B', receivedDate: '2026-12-01' });
  M.ensureDay(d, '2026-12-01').morning.notesHtml = '<p>เช้า</p>';
  return d;
}

test('merge keeps work added on both machines', () => {
  const b = base(), local = clone(b), remote = clone(b);
  M.createTask(local, { title: 'from windows' });
  M.createTask(remote, { title: 'from mac' });
  M.ensureDay(local, '2026-12-02').morning.notesHtml = '<p>win</p>';
  M.ensureDay(remote, '2026-12-03').afternoon.notesHtml = '<p>mac</p>';
  const { data } = G.mergeData(local, remote, b);
  const titles = data.tasks.map((t) => t.title).sort();
  assert.deepEqual(titles, ['A', 'B', 'from mac', 'from windows']);
  assert.equal(data.days['2026-12-02'].morning.notesHtml, '<p>win</p>');
  assert.equal(data.days['2026-12-03'].afternoon.notesHtml, '<p>mac</p>');
});

test('merge takes the side that changed a task, and the later edit when both did', () => {
  const b = base(), local = clone(b), remote = clone(b);
  remote.tasks[0].title = 'A on mac'; remote.tasks[0].updatedAt = '2030-01-01T00:00:00.000Z';
  local.tasks[1].title = 'B on win'; local.tasks[1].updatedAt = '2030-01-01T00:00:00.000Z';
  let { data } = G.mergeData(local, remote, b);
  assert.equal(M.findTask(data, b.tasks[0].id).title, 'A on mac');
  assert.equal(M.findTask(data, b.tasks[1].id).title, 'B on win');
  local.tasks[0].title = 'A on win'; local.tasks[0].updatedAt = '2030-02-01T00:00:00.000Z';
  ({ data } = G.mergeData(local, remote, b));
  assert.equal(M.findTask(data, b.tasks[0].id).title, 'A on win');
});

test('a task deleted on one machine stays deleted unless the other changed it', () => {
  const b = base(), local = clone(b), remote = clone(b);
  M.deleteTask(remote, b.tasks[0].id);
  let { data } = G.mergeData(local, remote, b);
  assert.equal(M.findTask(data, b.tasks[0].id), null);
  local.tasks[0].title = 'still needed'; local.tasks[0].updatedAt = '2030-01-01T00:00:00.000Z';
  ({ data } = G.mergeData(local, remote, b));
  assert.equal(M.findTask(data, b.tasks[0].id).title, 'still needed');
});

test('the same note written on both machines keeps both texts and is reported', () => {
  const b = base(), local = clone(b), remote = clone(b);
  local.days['2026-12-01'].morning.notesHtml = '<p>เช้า win</p>';
  remote.days['2026-12-01'].morning.notesHtml = '<p>เช้า mac</p>';
  const { data, clashes } = G.mergeData(local, remote, b);
  const html = data.days['2026-12-01'].morning.notesHtml;
  assert.ok(html.includes('เช้า win') && html.includes('เช้า mac'));
  assert.equal(clashes, 1);
});

test('linked tasks merge as sets: added on either side kept, removed on one side removed', () => {
  const b = base();
  M.linkTask(b, '2026-12-01', 'morning', b.tasks[0].id);
  const local = clone(b), remote = clone(b);
  M.unlinkTask(remote, '2026-12-01', 'morning', b.tasks[0].id);
  M.linkTask(local, '2026-12-01', 'morning', b.tasks[1].id);
  const { data } = G.mergeData(local, remote, b);
  assert.deepEqual(data.days['2026-12-01'].morning.linkedTaskIds, [b.tasks[1].id]);
});

test('with no base, nothing is lost: a union of both sides', () => {
  const b = base(), local = clone(b), remote = clone(b);
  M.createTask(remote, { title: 'only mac' });
  const { data } = G.mergeData(local, remote, null);
  assert.equal(data.tasks.length, 3);
});

test('weekly notes merge per week like day notes', () => {
  const b = base(); b.weeks = { '2026-12-07': { highlight: 'a', next: '' } };
  const local = clone(b), remote = clone(b);
  remote.weeks['2026-12-07'].next = 'plan from mac';
  local.weeks['2026-12-14'] = { highlight: 'win', next: '' };
  const { data } = G.mergeData(local, remote, b);
  assert.equal(data.weeks['2026-12-07'].next, 'plan from mac');
  assert.equal(data.weeks['2026-12-14'].highlight, 'win');
});

test('the day mood set on one machine survives the join', () => {
  const b = base(), local = clone(b), remote = clone(b);
  remote.days['2026-12-01'].mood = 'proud';
  M.ensureDay(local, '2026-12-01').morning.notesHtml = '<p>win</p>';
  const { data } = G.mergeData(local, remote, b);
  assert.equal(data.days['2026-12-01'].mood, 'proud');
  assert.equal('hours' in data.days['2026-12-01'], false);
});
