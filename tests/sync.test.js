const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('../src/syncLogic.js');
const D = require('../src/dates.js');

test('decideOnFocus', () => {
  assert.equal(Y.decideOnFocus({ fileModified: 200, lastKnown: 100, dirty: false }), 'reload');
  assert.equal(Y.decideOnFocus({ fileModified: 200, lastKnown: 100, dirty: true }), 'ask');
  assert.equal(Y.decideOnFocus({ fileModified: 100, lastKnown: 100, dirty: true }), 'none');
  assert.equal(Y.decideOnFocus({ fileModified: 100, lastKnown: 100, dirty: false }), 'none');
});
test('decideBeforeWrite', () => {
  assert.equal(Y.decideBeforeWrite({ fileModified: 200, lastKnown: 100 }), 'ask');
  assert.equal(Y.decideBeforeWrite({ fileModified: 100, lastKnown: 100 }), 'write');
  assert.equal(Y.decideBeforeWrite({ fileModified: 100, lastKnown: null }), 'write');
});
test('pruneBackups keeps newest 14', () => {
  const dates = [];
  for (let i = 0; i < 16; i++) dates.push(D.addDays('2026-11-20', i));
  const shuffled = dates.slice().reverse();
  assert.deepEqual(Y.pruneBackups(shuffled), ['2026-11-20', '2026-11-21']);
  assert.deepEqual(Y.pruneBackups(dates.slice(0, 5)), []);
});

test('createSaver: an edit made while a save is in flight is written afterwards', async () => {
  const writes = []; let release;
  const saver = Y.createSaver(async (snap) => { writes.push(snap); if (writes.length === 1) await new Promise((r) => { release = r; }); return { ok: true }; });
  let data = 'A';
  saver.changed();
  const first = saver.flush(() => data);
  data = 'AB'; saver.changed();           // edit during the write
  const second = saver.flush(() => data); // timer fires while saving
  release();
  await first; await second;
  assert.deepEqual(writes, ['A', 'AB']);
  assert.equal(saver.isDirty(), false);
});

test('createSaver: stays dirty when the write fails', async () => {
  const saver = Y.createSaver(async () => ({ ok: false, error: 'x' }));
  saver.changed();
  const r = await saver.flush(() => 'A');
  assert.equal(r.ok, false);
  assert.equal(saver.isDirty(), true);
});

test('shouldSnapshot keeps the first copy of the day and never overwrites it', () => {
  assert.equal(Y.shouldSnapshot(['2026-12-08', '2026-12-09'], '2026-12-10'), true);
  assert.equal(Y.shouldSnapshot(['2026-12-09', '2026-12-10'], '2026-12-10'), false);
  assert.equal(Y.shouldSnapshot([], '2026-12-10'), true);
});

test('rollDay moves the page to the new day only if it was showing the old today', () => {
  assert.equal(Y.rollDay('2026-12-09', '2026-12-09', '2026-12-10'), '2026-12-10');
  assert.equal(Y.rollDay('2026-12-03', '2026-12-09', '2026-12-10'), '2026-12-03');
  assert.equal(Y.rollDay('2026-12-10', '2026-12-10', '2026-12-10'), '2026-12-10');
});
