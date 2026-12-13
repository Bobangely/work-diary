// WDInsights — numbers the decorations read: the internship rail, due-date tones, the month heatmap, the Wrapped recap.
const WDInsights = (() => {
  const node = typeof module !== 'undefined';
  const D = node ? require('./dates.js') : WDDates;
  const M = node ? require('./model.js') : WDModel;
  const S = node ? require('./sanitize.js') : WDSanitize;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;

  function workdaysBetween(a, b, isWorkday) {
    let n = 0;
    for (let iso = a; iso <= b; iso = D.addDays(iso, 1)) if (isWorkday(iso)) n++;
    return n;
  }

  // where today sits between the first and last day of the internship, counted in working days
  function internship(s, today, isWorkday) {
    if (!s || !ISO.test(s.start || '') || !ISO.test(s.end || '') || s.end < s.start) return null;
    const total = Math.max(1, workdaysBetween(s.start, s.end, isWorkday));
    const behind = today <= s.start ? 0 : workdaysBetween(s.start, D.addDays(today > s.end ? s.end : today, today > s.end ? 0 : -1), isWorkday);
    const done = Math.min(total, behind);
    const at = (iso) => (iso <= s.start ? 0 : Math.min(100, (workdaysBetween(s.start, D.addDays(iso, -1), isWorkday) / total) * 100));
    const milestones = (s.milestones || []).filter((m) => m && ISO.test(m.date || '') && m.date >= s.start && m.date <= s.end)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => ({ date: m.date, label: m.label || '', pct: at(m.date), passed: m.date < today }));
    const state = today < s.start ? 'before' : today > s.end ? 'after' : 'during';
    return { start: s.start, end: s.end, total, done, left: total - done, pct: (done / total) * 100, milestones, state };
  }

  // how close a due date is: far, soon (2-3 days), tomorrow, today, over; finished work has no tone
  function dueTone(task, today) {
    if (!task.dueDate || task.status === 'done') return null;
    const d = D.diffDays(today, task.dueDate);
    if (d < 0) return 'over';
    if (d === 0) return 'today';
    if (d === 1) return 'tomorrow';
    if (d <= 3) return 'soon';
    return 'far';
  }

  const lineCount = (html) => S.htmlToText(html || '').split('\n').filter((l) => l.trim()).length;
  // 0 nothing, 1 a line or two, 2 a few, 3 a good day, 4 a full one; and how many tasks were finished that day
  function dayLevel(data, iso) {
    const day = M.getDay(data, iso);
    const lines = M.SLOTS.reduce((n, s) => n + lineCount(day[s].notesHtml) + day[s].linkedTaskIds.length, 0);
    const level = lines === 0 ? 0 : lines <= 2 ? 1 : lines <= 4 ? 2 : lines <= 7 ? 3 : 4;
    const finished = data.tasks.filter((t) => t.status === 'done' && t.completedDate === iso).length;
    return { level, finished };
  }

  // ---- work hours tracking & internship cumulative hours
  function parseTimeMins(hhmm) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function dayMinutes(day) {
    if (!day || !day.hours) return 0;
    const a = parseTimeMins(day.hours.checkIn), b = parseTimeMins(day.hours.checkOut);
    if (a == null || b == null || b <= a) return 0;
    const brk = Number.isFinite(Number(day.hours.breakMins)) ? Math.max(0, Number(day.hours.breakMins)) : 0;
    return Math.max(0, b - a - brk);
  }
  function formatDuration(mins) {
    const m = Math.max(0, Math.round(mins || 0));
    const h = Math.floor(m / 60), r = m % 60;
    if (!h && !r) return '0 ชม.';
    if (!r) return h + ' ชม.';
    if (!h) return r + ' น.';
    return h + ' ชม. ' + r + ' น.';
  }
  function formatHoursDec(mins) {
    const v = Math.round(((mins || 0) / 60) * 10) / 10;
    return String(v).replace(/\.0$/, '');
  }
  function weekHours(data, anyIsoInWeek) {
    const { days } = D.weekRange(anyIsoInWeek);
    let totalMins = 0;
    const entries = [];
    for (const iso of days) {
      const day = M.getDay(data, iso);
      const h = day.hours || {};
      const mins = dayMinutes(day);
      if (h.checkIn || h.checkOut || mins > 0) {
        totalMins += mins;
        entries.push({ date: iso, checkIn: h.checkIn || '', checkOut: h.checkOut || '', breakMins: h.breakMins ?? 60, mins });
      }
    }
    return { totalMins, daysLogged: entries.filter((e) => e.mins > 0).length, entries };
  }
  function totalInternshipHours(data, start, end) {
    const hasRange = ISO.test(start || '') && ISO.test(end || '') && end >= start;
    let totalMins = 0;
    const entries = [];
    for (const iso of Object.keys(data.days || {}).sort()) {
      if (hasRange && (iso < start || iso > end)) continue;
      const day = data.days[iso];
      const h = day && day.hours;
      const mins = dayMinutes(day);
      if (h && (h.checkIn || h.checkOut)) {
        totalMins += mins;
        entries.push({ date: iso, checkIn: h.checkIn || '', checkOut: h.checkOut || '', breakMins: h.breakMins ?? 60, mins });
      }
    }
    const targetHours = Number((data.settings && data.settings.internship && data.settings.internship.targetHours) || 0);
    const totalHours = Math.round((totalMins / 60) * 10) / 10;
    const pct = targetHours > 0 ? Math.min(100, (totalHours / targetHours) * 100) : 0;
    return { totalMins, totalHours, daysLogged: entries.filter((e) => e.mins > 0).length, targetHours, pct, entries };
  }
  function hoursToCsv(data, start, end) {
    const info = totalInternshipHours(data, start, end);
    const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const header = ['วันที่ (พ.ศ.)', 'วัน', 'เวลาเข้า', 'เวลาออก', 'พัก (นาที)', 'ชั่วโมงสุทธิ', 'สรุปงานประจำวัน'];
    const rows = [header.map(esc).join(',')];
    for (const e of info.entries) {
      const day = M.getDay(data, e.date);
      const summary = M.SLOTS.map((s) => S.htmlToText(day[s].notesHtml || '')).filter(Boolean).join(' | ').replace(/\s+/g, ' ').slice(0, 200);
      rows.push([
        D.formatThai(e.date),
        D.thaiDayShort(e.date),
        e.checkIn || '-',
        e.checkOut || '-',
        e.breakMins,
        (e.mins / 60).toFixed(2),
        summary,
      ].map(esc).join(','));
    }
    rows.push(['รวมทั้งหมด', info.daysLogged + ' วัน', '', '', '', (info.totalMins / 60).toFixed(2), info.targetHours ? 'เป้าหมาย ' + info.targetHours + ' ชม.' : ''].map(esc).join(','));
    return '\uFEFF' + rows.join('\r\n');
  }

  // the whole internship (or what has passed of it) in a few numbers
  function wrapped(data, start, end) {
    const inside = (iso) => iso && iso >= start && iso <= end;
    const tasks = data.tasks.filter((t) => inside(t.receivedDate));
    const done = data.tasks.filter((t) => t.status === 'done' && inside(t.completedDate));
    const onTime = done.filter((t) => t.dueDate && t.completedDate <= t.dueDate).length;
    const ticked = data.tasks.reduce((n, t) => n + M.checklist(t).filter((x) => x.done).length, 0);
    const apps = new Map();
    for (const t of tasks) {
      const m = /^(.+?) – /.exec(t.title || '');
      if (m) apps.set(m[1], (apps.get(m[1]) || 0) + 1);
    }
    const topApp = [...apps.entries()].sort((a, b) => b[1] - a[1])[0];
    const moods = new Map();
    let busiest = null, lines = 0, daysWritten = 0, totalMins = 0, hoursDays = 0;
    for (const [iso, day] of Object.entries(data.days)) {
      if (!inside(iso)) continue;
      const n = M.SLOTS.reduce((k, s) => k + lineCount(day[s].notesHtml), 0);
      if (n) daysWritten++;
      lines += n;
      if (n && (!busiest || n > busiest.lines)) busiest = { date: iso, lines: n };
      const mins = dayMinutes(day);
      if (mins > 0) { totalMins += mins; hoursDays++; }
      if (day.mood) moods.set(day.mood, (moods.get(day.mood) || 0) + 1);
    }
    const topMood = [...moods.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      start, end, daysWritten, lines, busiest, ticked,
      tasksReceived: tasks.length, tasksDone: done.length, onTime,
      topApp: topApp ? { name: topApp[0], count: topApp[1] } : null,
      totalMins, hoursDays,
      topMood: topMood ? { id: topMood[0], count: topMood[1] } : null,
    };
  }

  // whole days since the task was last changed; finished work is never idle
  function idleDays(task, today) {
    if (task.status === 'done' || !task.updatedAt) return 0;
    const at = new Date(task.updatedAt);
    if (isNaN(at)) return 0;
    return Math.max(0, D.diffDays(D.toISO(at), today));
  }
  // the table's groups: over, due within a week, later, no due date, done
  function dueGroup(task, today) {
    if (task.status === 'done') return 'done';
    if (!task.dueDate) return 'none';
    const d = D.diffDays(today, task.dueDate);
    return d < 0 ? 'over' : d <= 7 ? 'week' : 'later';
  }

  return { internship, dueTone, dayLevel, wrapped, workdaysBetween, idleDays, dueGroup, parseTimeMins, dayMinutes, formatDuration, formatHoursDec, weekHours, totalInternshipHours, hoursToCsv };
})();
if (typeof module !== 'undefined') module.exports = WDInsights;
