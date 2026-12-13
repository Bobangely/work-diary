// WDModel — data shape and operations for tasks, statuses, subtasks and diary days.
const WDModel = (() => {
  const D = typeof module !== 'undefined' ? require('./dates.js') : WDDates;
  const S = typeof module !== 'undefined' ? require('./sanitize.js') : WDSanitize;

  const STATUSES = ['not_started', 'in_progress', 'waiting_backend', 'done'];
  const STATUS_LABEL = {
    not_started: 'ยังไม่เริ่ม',
    in_progress: 'กำลังทำ',
    waiting_backend: 'รอหลังบ้าน',
    done: 'เสร็จ',
  };
  const SLOTS = ['morning', 'afternoon'];
  const SLOT_LABEL = { morning: 'ช่วงเช้า', afternoon: 'ช่วงบ่าย' };

  let counter = 0;
  function newId(prefix) {
    counter = (counter + 1) % 1e6;
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + counter.toString(36);
  }

  const DEFAULT_TEMPLATES = [
    { id: 'tpl_standup', name: 'Standup', hint: 'เมื่อวาน วันนี้ ติดอะไร', html: '<h3>เมื่อวานทำ</h3><ul><li><br></li></ul><h3>วันนี้จะทำ</h3><ul><li data-check="0"><br></li></ul><h3>ติดอะไร / ต้องถามใคร</h3><ul><li><br></li></ul>' },
    { id: 'tpl_summary', name: 'สรุปงาน', hint: 'เสร็จ กำลังทำ ส่งต่อ', html: '<h3>ทำเสร็จ</h3><ul><li data-check="1"><br></li></ul><h3>กำลังทำ</h3><ul><li data-check="0"><br></li></ul><h3>ส่งต่อ / รอคนอื่น</h3><ul><li><br></li></ul>' },
    { id: 'tpl_meeting', name: 'ประชุม', hint: 'หัวข้อ ข้อสรุป สิ่งที่ต้องทำ', html: '<h3>ประชุมเรื่อง</h3><p><br></p><h3>ข้อสรุป</h3><ul><li><br></li></ul><h3>สิ่งที่ต้องทำ</h3><ul><li data-check="0"><br></li></ul>' },
    { id: 'tpl_bugfix', name: 'แก้บัค', hint: 'อาการ สาเหตุ วิธีแก้ + โค้ด', html: '<h3>อาการ</h3><p><br></p><h3>สาเหตุ</h3><p><br></p><h3>วิธีแก้</h3><ul><li data-check="0"><br></li></ul><pre><code>// โค้ดหรือคำสั่งที่เกี่ยวข้อง</code></pre>' },
  ];
  function normalizeTemplate(t) {
    return {
      id: t && t.id ? String(t.id) : newId('tpl'),
      name: t && typeof t.name === 'string' ? t.name.trim() : '',
      hint: t && typeof t.hint === 'string' ? t.hint.trim() : '',
      html: t && typeof t.html === 'string' ? S.sanitizeHtml(t.html) : '',
    };
  }
  function getTemplates(data) {
    const list = data && data.settings && Array.isArray(data.settings.templates) ? data.settings.templates : null;
    return list ? list : DEFAULT_TEMPLATES.map((t) => Object.assign({}, t));
  }

  const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const MOODS = ['flow', 'fire', 'focus', 'bug', 'proud'];
  const emptyHours = (breakMins = 60) => ({ checkIn: '', checkOut: '', breakMins });
  function normalizeHours(h, fallbackBreak = 60) {
    if (!h || typeof h !== 'object') return emptyHours(fallbackBreak);
    const checkIn = typeof h.checkIn === 'string' && TIME_RE.test(h.checkIn.trim()) ? h.checkIn.trim() : '';
    const checkOut = typeof h.checkOut === 'string' && TIME_RE.test(h.checkOut.trim()) ? h.checkOut.trim() : '';
    const rawBreak = Number(h.breakMins);
    const breakMins = Number.isFinite(rawBreak) && rawBreak >= 0 && rawBreak <= 360 ? Math.round(rawBreak) : fallbackBreak;
    return { checkIn, checkOut, breakMins };
  }
  const emptySlot = () => ({ notesHtml: '', linkedTaskIds: [] });
  const emptyDay = () => ({ morning: emptySlot(), afternoon: emptySlot(), hours: emptyHours(), mood: '' });
  function emptyData() {
    return { version: 1, tasks: [], days: {}, weeks: {}, settings: { customHolidays: [] } };
  }

  function normalizeSubtask(s) {
    return {
      id: s && s.id ? s.id : newId('s'),
      text: s && typeof s.text === 'string' ? s.text : '',
      done: !!(s && s.done),
      doneDate: s && s.done && s.doneDate ? s.doneDate : null,
    };
  }
  function normalizeTask(t) {
    const now = new Date().toISOString();
    const status = STATUSES.includes(t.status) ? t.status : 'not_started';
    const receivedDate = t.receivedDate || D.today();
    const task = {
      id: t.id || newId('t'),
      app: t.app || '',
      title: t.title || '',
      detailHtml: t.detailHtml || '',
      assignedBy: t.assignedBy || '',
      receivedDate,
      receivedSlot: SLOTS.includes(t.receivedSlot) ? t.receivedSlot : 'morning',
      dueDate: t.dueDate || null,
      status,
      waitingOn: t.waitingOn || '',
      completedDate: status === 'done' ? (t.completedDate || receivedDate) : null,
      starred: !!t.starred,
      subtasks: [],
      statusHistory: Array.isArray(t.statusHistory) && t.statusHistory.length
        ? t.statusHistory.filter((h) => h && STATUSES.includes(h.status) && h.date)
          .map((h) => ({ status: h.status, date: h.date, waitingOn: h.waitingOn || null }))
        : [{ status, date: receivedDate, waitingOn: null }],
      createdAt: t.createdAt || now,
      updatedAt: t.updatedAt || now,
    };
    if (!task.statusHistory.length) task.statusHistory = [{ status, date: receivedDate, waitingOn: null }];
    // the app name lives in the title now: "app – title", or just the app when there was no title
    if (task.app.trim()) {
      const app = task.app.trim(), title = task.title.trim().replace(/^[-•*]\s+/, '');
      task.title = !title ? app : title.includes(app) ? title : app + ' – ' + title;
      task.app = '';
    }
    // repair an earlier fold: "app – - rest" loses the dash, "app – rest-that-names-app" keeps just the rest
    const folded = /^(.+?) – (.*)$/.exec(task.title);
    if (folded) {
      const rest = folded[2].replace(/^[-•*]\s+/, '');
      task.title = rest.includes(folded[1]) ? rest : folded[1] + ' – ' + rest;
    }
    // subtasks were folded into the details: an old file's subtasks become checklist lines there
    const old = Array.isArray(t.subtasks) ? t.subtasks.map(normalizeSubtask).filter((s) => s.text.trim()) : [];
    if (old.length) {
      task.detailHtml += '<ul>' + old.map((s) => '<li data-check="' + (s.done ? 1 : 0) + '">' + S.escapeText(s.text.trim()) + '</li>').join('') + '</ul>';
    }
    return task;
  }
  function normalizeSlot(s) {
    return {
      notesHtml: s && typeof s.notesHtml === 'string' ? s.notesHtml : '',
      linkedTaskIds: s && Array.isArray(s.linkedTaskIds) ? s.linkedTaskIds.filter((x) => typeof x === 'string') : [],
    };
  }
  function normalizeData(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const data = emptyData();
    data.tasks = Array.isArray(r.tasks) ? r.tasks.filter((t) => t && typeof t === 'object').map(normalizeTask) : [];
    const days = r.days && typeof r.days === 'object' ? r.days : {};
    const defBreak = r.settings && r.settings.internship && Number.isFinite(Number(r.settings.internship.defaultBreakMins))
      ? Math.max(0, Math.min(360, Math.round(Number(r.settings.internship.defaultBreakMins)))) : 60;
    for (const [iso, day] of Object.entries(days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      const mood = day && typeof day.mood === 'string' && MOODS.includes(day.mood) ? day.mood : '';
      data.days[iso] = {
        morning: normalizeSlot(day && day.morning),
        afternoon: normalizeSlot(day && day.afternoon),
        hours: normalizeHours(day && day.hours, defBreak),
        mood,
      };
    }
    // per week (keyed by its Monday): the highlight and the plan for the week after
    const weeks = r.weeks && typeof r.weeks === 'object' ? r.weeks : {};
    for (const [iso, w] of Object.entries(weeks)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !w || typeof w !== 'object') continue;
      data.weeks[iso] = { highlight: typeof w.highlight === 'string' ? w.highlight : '', next: typeof w.next === 'string' ? w.next : '' };
    }
    const settings = r.settings && typeof r.settings === 'object' ? r.settings : {};
    data.settings = Object.assign({}, settings, {
      customHolidays: Array.isArray(settings.customHolidays) ? settings.customHolidays.filter((h) => h && h.date) : [],
    });
    if (Array.isArray(settings.templates)) {
      data.settings.templates = settings.templates.filter((t) => t && typeof t === 'object' && String(t.name || '').trim()).map(normalizeTemplate);
    }
    return data;
  }

  const findTask = (data, id) => data.tasks.find((t) => t.id === id) || null;
  const touch = (t) => { t.updatedAt = new Date().toISOString(); };

  function createTask(data, fields) {
    const receivedDate = fields.receivedDate || D.today();
    const task = normalizeTask({
      app: (fields.app || '').trim(),
      title: (fields.title || '').trim(),
      assignedBy: (fields.assignedBy || '').trim(),
      dueDate: fields.dueDate || null,
      detailHtml: fields.detailHtml || '',
      receivedDate,
      receivedSlot: fields.receivedSlot,
      status: 'not_started',
      statusHistory: [{ status: 'not_started', date: receivedDate, waitingOn: null }],
    });
    data.tasks.push(task);
    return task;
  }

  function setStatus(task, status, dateIso, waitingOn = null) {
    if (!STATUSES.includes(status)) throw new Error('Unknown status ' + status);
    task.status = status;
    if (status === 'done') task.completedDate = dateIso;
    else task.completedDate = null;
    if (status === 'waiting_backend') task.waitingOn = waitingOn || task.waitingOn || '';
    task.statusHistory.push({ status, date: dateIso, waitingOn: status === 'waiting_backend' ? (task.waitingOn || null) : null });
    touch(task);
  }

  function updateTask(data, id, patch, dateIso = D.today()) {
    const task = findTask(data, id);
    if (!task) return null;
    const p = Object.assign({}, patch);
    if ('status' in p) {
      if (p.status !== task.status) setStatus(task, p.status, dateIso, p.waitingOn);
      delete p.status;
    }
    for (const [k, v] of Object.entries(p)) {
      if (k === 'id' || k === 'subtasks' || k === 'statusHistory') continue;
      task[k] = v;
    }
    if (p.completedDate && task.status === 'done') {
      const last = task.statusHistory[task.statusHistory.length - 1];
      if (last && last.status === 'done') last.date = p.completedDate;
    }
    touch(task);
    return task;
  }

  // Text of a data file → normalized data. An empty file is never legitimate (createFile always writes JSON).
  function parseData(text) {
    if (!text || !String(text).trim()) throw new Error('ไฟล์ข้อมูลว่างเปล่า (อาจยังซิงก์จาก Drive ไม่เสร็จ) ลองรอสักครู่แล้วเปิดใหม่');
    let raw;
    try { raw = JSON.parse(text); } catch (e) { throw new Error('ไฟล์ข้อมูลเสียหายหรือไม่ใช่ไฟล์ของเว็บนี้ (' + e.message + ')'); }
    return normalizeData(raw);
  }

  function statusAsOf(task, iso) {
    if (task.receivedDate > iso) return null;
    let found = null;
    for (const h of task.statusHistory) if (h.date <= iso) found = h;
    if (!found) return { status: 'not_started', waitingOn: null };
    return { status: found.status, waitingOn: found.waitingOn || null };
  }

  function lateness(task, todayIso) {
    if (!task.dueDate) return null;
    if (task.status === 'done' && task.completedDate) {
      const late = D.diffDays(task.dueDate, task.completedDate);
      return late > 0 ? { kind: 'late', days: late } : { kind: 'ontime', days: 0 };
    }
    const over = D.diffDays(task.dueDate, todayIso);
    return over > 0 ? { kind: 'overdue', days: over } : null;
  }

  // the details' checklist, and setting the details: the first tick starts the task, all ticked asks to finish it
  function checklist(task) {
    return S.checklist(task.detailHtml);
  }
  function setDetail(task, html, dateIso) {
    const before = checklist(task).filter((x) => x.done).length;
    task.detailHtml = html || '';
    const items = checklist(task);
    const ticked = items.filter((x) => x.done).length;
    let autoStarted = false;
    if (ticked > before && task.status === 'not_started') { setStatus(task, 'in_progress', dateIso); autoStarted = true; }
    touch(task);
    return { autoStarted, allDone: items.length > 0 && ticked === items.length && ticked > before && task.status !== 'done' };
  }
  function deleteTask(data, id) {
    data.tasks = data.tasks.filter((t) => t.id !== id);
    for (const day of Object.values(data.days)) {
      for (const slot of SLOTS) day[slot].linkedTaskIds = day[slot].linkedTaskIds.filter((x) => x !== id);
    }
  }

  function getDay(data, iso) {
    return data.days[iso] || emptyDay();
  }
  function ensureDay(data, iso) {
    if (!data.days[iso]) data.days[iso] = emptyDay();
    return data.days[iso];
  }
  function receivedOn(data, iso, slot) {
    return data.tasks.filter((t) => t.receivedDate === iso && t.receivedSlot === slot);
  }
  function linkTask(data, iso, slot, taskId) {
    const s = ensureDay(data, iso)[slot];
    if (!s.linkedTaskIds.includes(taskId)) s.linkedTaskIds.push(taskId);
  }
  function unlinkTask(data, iso, slot, taskId) {
    const s = ensureDay(data, iso)[slot];
    s.linkedTaskIds = s.linkedTaskIds.filter((x) => x !== taskId);
  }
  function linkedTasks(data, iso, slot) {
    return getDay(data, iso)[slot].linkedTaskIds.map((id) => findTask(data, id)).filter(Boolean);
  }
  function dueOn(data, iso) {
    return data.tasks.filter((t) => t.dueDate === iso);
  }
  function slotHasContent(slot) {
    return !S.isEmptyHtml(slot.notesHtml) || slot.linkedTaskIds.length > 0;
  }
  // one day at a glance, for the week box
  // tasks grouped by received date and by due date, built once so a month of cells need not scan every task
  function dateIndex(data) {
    const received = new Map(), due = new Map();
    const add = (m, k, t) => { if (!k) return; const a = m.get(k); if (a) a.push(t); else m.set(k, [t]); };
    for (const t of data.tasks) { add(received, t.receivedDate, t); add(due, t.dueDate, t); }
    return { received, due };
  }
  const NONE = [];
  const receivedAt = (data, iso, idx) => (idx ? idx.received.get(iso) || NONE : data.tasks.filter((t) => t.receivedDate === iso));
  const dueAt = (data, iso, idx) => (idx ? idx.due.get(iso) || NONE : data.tasks.filter((t) => t.dueDate === iso));
  function daySnapshot(data, iso, idx) {
    const day = getDay(data, iso);
    return {
      morning: slotHasContent(day.morning),
      afternoon: slotHasContent(day.afternoon),
      received: receivedAt(data, iso, idx).length,
      due: dueAt(data, iso, idx).length,
    };
  }
  // what a day holds, as short lines: notes per slot, tasks received, tasks due
  function dayDigest(data, iso, idx) {
    const day = getDay(data, iso);
    const notes = [];
    for (const slot of SLOTS) {
      const lines = S.htmlToText(day[slot].notesHtml || '').split(/\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length) notes.push({ slot, lines });
    }
    return {
      notes,
      received: receivedAt(data, iso, idx).map(taskLabel),
      due: dueAt(data, iso, idx).map(taskLabel),
    };
  }
  function hasEntry(data, iso, idx) {
    const day = getDay(data, iso);
    if (SLOTS.some((s) => slotHasContent(day[s]))) return true;
    return receivedAt(data, iso, idx).length > 0;
  }
  // working days in a row with something written in the diary. Today counts if written; if not yet, the run still
  // stands from the last working day. Days that are not working days (weekends, holidays) neither count nor break it.
  function streak(data, today, isWorkday) {
    const written = (iso) => SLOTS.some((s) => slotHasContent(getDay(data, iso)[s]));
    let iso = today, n = 0, first = true;
    for (let guard = 0; guard < 800; guard++, iso = D.addDays(iso, -1)) {
      if (!isWorkday(iso)) continue;
      if (written(iso)) { n++; first = false; continue; }
      if (first && iso === today) { first = false; continue; }
      break;
    }
    return n;
  }
  // A: the week as pills, Monday to Sunday; only working days are pills to fill, and every Monday starts fresh
  function weekWritten(data, anyIso, isWorkday) {
    const written = (iso) => SLOTS.some((s) => slotHasContent(getDay(data, iso)[s]));
    const days = D.weekRange(anyIso).days.map((iso) => ({ iso, workday: isWorkday(iso), written: written(iso) }));
    const work = days.filter((x) => x.workday);
    return { days, total: work.length, done: work.filter((x) => x.written).length };
  }
  // B: every day ever written, a count that only grows
  function totalWritten(data) {
    return Object.values(data.days).filter((day) => SLOTS.some((s) => slotHasContent(day[s]))).length;
  }
  // starred first, then by due date (no due date last), then by received date
  function sortTasks(tasks) {
    return tasks.slice().sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0)
      || (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99')
      || a.receivedDate.localeCompare(b.receivedDate));
  }
  function distinctValues(data, key) {
    const set = new Set();
    for (const t of data.tasks) if (t[key] && String(t[key]).trim()) set.add(String(t[key]).trim());
    return [...set].sort((a, b) => a.localeCompare(b, 'th'));
  }
  function taskLabel(t) {
    return t.app ? t.app + ' – ' + (t.title || '(ไม่มีชื่อ)') : (t.title || '(ไม่มีชื่อ)');
  }
  function progress(t) {
    const items = checklist(t);
    return { done: items.filter((x) => x.done).length, total: items.length };
  }
  function daysLinking(data, taskId) {
    const out = [];
    for (const [iso, day] of Object.entries(data.days)) {
      for (const slot of SLOTS) if (day[slot].linkedTaskIds.includes(taskId)) out.push({ date: iso, slot });
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  return {
    STATUSES, STATUS_LABEL, SLOTS, SLOT_LABEL, MOODS, DEFAULT_TEMPLATES, normalizeTemplate, getTemplates, normalizeHours, emptyHours, newId, emptyData, normalizeData, parseData, findTask,
    createTask, updateTask, setStatus, statusAsOf, lateness,
    checklist, setDetail, deleteTask,
    getDay, ensureDay, receivedOn, linkTask, unlinkTask, linkedTasks, dueOn, hasEntry, daySnapshot, dayDigest, dateIndex, streak, weekWritten, totalWritten, sortTasks, slotHasContent,
    distinctValues, taskLabel, progress, daysLinking,
  };
})();
if (typeof module !== 'undefined') module.exports = WDModel;
