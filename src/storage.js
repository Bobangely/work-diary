// WDStorage — File System Access + IndexedDB (browser only).
// #demo in the URL switches to an in-memory adapter with sample data.
const WDStorage = (() => {
  if (typeof module !== 'undefined') return {};
  const M = WDModel, D = WDDates, Y = WDSync;
  const DB_NAME = 'work-diary';
  const FILE_TYPES = [{ description: 'ไฟล์ข้อมูลบันทึกฝึกงาน (JSON)', accept: { 'application/json': ['.json'] } }];
  const demo = /^#demo(&|$)/.test(location.hash);

  let handle = null;
  let lastKnown = null;
  let base = null; // the data as this page last read or wrote the file: what both machines agreed on
  let demoData = null;

  // ---- IndexedDB helpers
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('handles');
        req.result.createObjectStore('backups');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idb(store, mode, fn) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
    });
  }
  const idbGet = (store, key) => idb(store, 'readonly', (s) => s.get(key));
  const idbPut = (store, key, val) => idb(store, 'readwrite', (s) => s.put(val, key));
  const idbDel = (store, key) => idb(store, 'readwrite', (s) => s.delete(key));
  const idbKeys = (store) => idb(store, 'readonly', (s) => s.getAllKeys());

  // ---- file helpers
  async function writeFile(data) {
    const w = await handle.createWritable();
    const text = JSON.stringify(data, null, 1);
    await w.write(text);
    await w.close();
    lastKnown = (await handle.getFile()).lastModified;
    base = JSON.parse(text);
  }
  const parse = (text) => M.parseData(text);
  async function snapshot(data) {
    try {
      const keys = (await idbKeys('backups')) || [];
      if (!Y.shouldSnapshot(keys, D.today())) return;
      await idbPut('backups', D.today(), JSON.stringify(data));
      const old = Y.pruneBackups(await idbKeys('backups'));
      for (const k of old) await idbDel('backups', k);
    } catch (e) { /* backups are best-effort */ }
  }

  // ---- public API
  async function init() {
    if (demo) return { state: 'ready', fileName: 'โหมดตัวอย่าง (ไม่บันทึกลงไฟล์)' };
    if (typeof window.showSaveFilePicker !== 'function' || !window.indexedDB) return { state: 'unsupported' };
    handle = await idbGet('handles', 'data').catch(() => null);
    if (!handle) return { state: 'needs-setup' };
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    return { state: perm === 'granted' ? 'ready' : 'needs-permission', fileName: handle.name };
  }
  async function createFile() {
    handle = await window.showSaveFilePicker({ suggestedName: 'work-diary-data.json', types: FILE_TYPES });
    await writeFile(M.emptyData());
    await idbPut('handles', 'data', handle);
  }
  async function openFile() {
    const [h] = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false });
    handle = h;
    await idbPut('handles', 'data', handle);
  }
  async function grantPermission() {
    if (!handle) return false;
    return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
  }
  async function load() {
    if (demo) {
      if (!demoData) demoData = sampleData();
      return M.normalizeData(JSON.parse(JSON.stringify(demoData)));
    }
    const file = await handle.getFile();
    const data = parse(await file.text());
    lastKnown = file.lastModified;
    base = JSON.parse(JSON.stringify(data));
    snapshot(data);
    return data;
  }
  async function save(data) {
    if (demo) { demoData = JSON.parse(JSON.stringify(data)); return { ok: true }; }
    try {
      const file = await handle.getFile();
      if (Y.decideBeforeWrite({ fileModified: file.lastModified, lastKnown }) === 'ask') return { ok: false, conflict: true };
      await writeFile(data);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }
  async function forceSave(data) {
    if (demo) { demoData = JSON.parse(JSON.stringify(data)); return { ok: true }; }
    try { await writeFile(data); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
  }
  // the file changed on the other machine: join both sides' work and write the result back
  async function mergeAndSave(local) {
    if (demo) return { ok: true, data: local, clashes: 0 };
    try {
      const file = await handle.getFile();
      const remote = parse(await file.text());
      const { data, clashes } = WDMerge.mergeData(M.normalizeData(local), remote, base);
      const merged = M.normalizeData(data);
      await writeFile(merged);
      return { ok: true, data: merged, clashes };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }
  async function checkExternalChange(dirty) {
    if (demo || !handle) return 'none';
    try {
      const file = await handle.getFile();
      return Y.decideOnFocus({ fileModified: file.lastModified, lastKnown, dirty });
    } catch (e) { return 'none'; }
  }
  async function listBackups() {
    if (demo) return [];
    return ((await idbKeys('backups')) || []).slice().sort().reverse();
  }
  async function readBackup(date) {
    return parse(await idbGet('backups', date));
  }
  function downloadCopy(data) {
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'work-diary-backup-' + D.today() + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function importFile() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return reject(new Error('ไม่ได้เลือกไฟล์'));
        try { resolve(parse(await f.text())); } catch (e) { reject(e); }
      };
      input.click();
    });
  }
  const fileName = () => (demo ? 'โหมดตัวอย่าง' : handle ? handle.name : '');
  const isDemo = () => demo;

  // ---- demo data (based on the intern's real task list)
  function sampleData() {
    const d = M.emptyData();
    const today = D.today();
    const day = (n) => D.addDays(today, n);
    d.settings.internship = { start: day(-40), end: day(50), targetHours: 480, defaultBreakMins: 60, milestones: [{ date: day(-12), label: 'ปรับตัวครบเดือน' }, { date: day(8), label: 'นำเสนอกลางภาค' }] };
    const sdk = ['เพิ่ม topic push', 'อัปเดต targetSdk', 'อัปเดต SDK center', 'เพิ่มและอัปเดต mediation ads', 'เพิ่มการเข้ารหัสแอป R8/ProGuard'];
    // a task's checklist lives in its details; the first `ticked` lines start ticked
    const mk = (f, subs, ticked = 0) => {
      const t = M.createTask(d, Object.assign({}, f, { app: '', title: f.app ? f.app + ' – ' + f.title : f.title }));
      if (subs && subs.length) t.detailHtml = '<ul>' + subs.map((s, i) => '<li data-check="' + (i < ticked ? 1 : 0) + '">' + s + '</li>').join('') + '</ul>';
      return t;
    };
    const exam = mk({ app: 'examapp', title: 'อัปเดตชุด SDK + แก้ปุ่ม login', assignedBy: 'พี่เมฆ', receivedDate: day(-9), receivedSlot: 'morning', dueDate: day(-8) }, sdk.concat(['แก้ปุ่ม login และการเปิดข่าวจาก push']), 6);
    M.setStatus(exam, 'done', day(-8));
    const oil = mk({ app: 'fuelapp', title: 'อัปเดตชุด SDK', assignedBy: 'พี่เมฆ', receivedDate: day(-8), receivedSlot: 'afternoon', dueDate: day(-4) }, sdk, 5);
    M.setStatus(oil, 'done', day(-3));
    const param = mk({ title: 'ต่อพารามนอกแอป', assignedBy: 'หัวหน้าแผนก', receivedDate: day(-6), receivedSlot: 'morning' });
    M.setStatus(param, 'in_progress', day(-6));
    M.setStatus(param, 'waiting_backend', day(-5), 'หลังบ้านพี่เมฆ');
    param.updatedAt = new Date(Date.now() - 6 * 864e5).toISOString(); // untouched for a while: shows the idle tag
    const driver = mk({ app: 'quizapp', title: 'อัปเดตชุด SDK', assignedBy: 'พี่เมฆ', receivedDate: day(-2), receivedSlot: 'morning', dueDate: day(3) }, sdk, 2);
    M.setStatus(driver, 'in_progress', day(-1));
    const gold = mk({ app: 'stockapp', title: 'เพิ่มกราฟคำนวณจาก ตลาดหุ้น', assignedBy: 'พี่เมฆ', receivedDate: day(-1), receivedSlot: 'afternoon', dueDate: day(-1) }, ['เพิ่มกราฟ คำนวณจาก ตลาดหุ้น', 'ปรับ ui หน้าเว็บ'], 1);
    M.setStatus(gold, 'in_progress', day(0));
    mk({ title: 'ออกแบบ UI และฟีเจอร์ EV', assignedBy: 'หัวหน้าแผนก', receivedDate: day(0), receivedSlot: 'morning', dueDate: day(6) });
    const note = (n, slot, html, links) => {
      const s = M.ensureDay(d, day(n))[slot];
      s.notesHtml = html;
      (links || []).forEach((t) => M.linkTask(d, day(n), slot, t.id));
    };
    note(-9, 'afternoon', '<h3>แอปติวสอบ</h3><ul><li>อัปเดต <code>targetSdk</code> เป็น <code>35</code></li><li>เพิ่ม mediation ads</li></ul>', [exam]);
    note(-8, 'morning', '<p>แก้ปุ่ม <strong>login</strong> ที่กดแล้วค้าง ส่งให้พี่เมฆตรวจ</p>', [exam]);
    note(-5, 'morning', '<ul><li>fuelapp: เปิด <code>R8/ProGuard</code> แล้วแอปเปิดได้ปกติ</li><li>ทดสอบบนเครื่องจริง 2 รุ่น</li></ul>', [oil]);
    note(-5, 'afternoon', '<p>ส่ง param ให้หลังบ้าน รอพี่เมฆทำ API</p>', [param]);
    note(-1, 'morning', '<p>quizapp: เพิ่ม topic push</p>', [driver]);
    note(0, 'morning', '<p>ประชุมทีมตอนเช้า รับงาน EV</p>', [driver]);
    const setHrs = (n, checkIn, checkOut, mood) => {
      const dd = M.ensureDay(d, day(n));
      dd.hours = { checkIn, checkOut, breakMins: 60 };
      if (mood) dd.mood = mood;
    };
    setHrs(-9, '09:00', '18:00', 'focus');
    setHrs(-8, '08:55', '18:10', 'proud');
    setHrs(-5, '09:05', '18:00', 'flow');
    setHrs(-1, '09:00', '18:30', 'fire');
    setHrs(0, '09:00', '', 'flow');
    d.weeks[D.weekStart(day(-7))] = { highlight: 'แก้ปุ่ม login ที่กดแล้วค้างได้', next: 'ต่อ API พารามกับพี่เมฆ' };
    return d;
  }

  return {
    init, createFile, openFile, grantPermission, load, save, forceSave, mergeAndSave, checkExternalChange,
    listBackups, readBackup, downloadCopy, importFile, fileName, isDemo,
  };
})();
