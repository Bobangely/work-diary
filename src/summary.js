// WDSummary — weekly summary (status as of week end) and plain-text export.
const WDSummary = (() => {
  const node = typeof module !== 'undefined';
  const D = node ? require('./dates.js') : WDDates;
  const M = node ? require('./model.js') : WDModel;
  const S = node ? require('./sanitize.js') : WDSanitize;

  const inRange = (iso, start, end) => !!iso && iso >= start && iso <= end;
  const byDue = (a, b) => (a.dueDate || '9999') .localeCompare(b.dueDate || '9999');

  function buildWeek(data, anyIsoInWeek) {
    const { start, end, days } = D.weekRange(anyIsoInWeek);
    const done = [], inProgress = [], waiting = [];
    for (const task of data.tasks) {
      const st = M.statusAsOf(task, end);
      if (!st) continue;
      if (st.status === 'done') {
        if (inRange(task.completedDate, start, end)) done.push({ task, lateness: M.lateness(task, end) });
      } else if (st.status === 'in_progress') {
        inProgress.push({ task, ticked: M.checklist(task).filter((x) => x.done).map((x) => x.text) });
      } else if (st.status === 'waiting_backend') {
        waiting.push({ task, waitingOn: st.waitingOn });
      }
    }
    done.sort((a, b) => a.task.completedDate.localeCompare(b.task.completedDate));
    inProgress.sort((a, b) => byDue(a.task, b.task));
    waiting.sort((a, b) => byDue(a.task, b.task));
    const received = data.tasks
      .filter((t) => inRange(t.receivedDate, start, end))
      .sort((a, b) => (a.receivedDate + a.receivedSlot).localeCompare(b.receivedDate + b.receivedSlot));
    const dayEntries = days
      .filter((iso) => M.SLOTS.some((s) => M.slotHasContent(M.getDay(data, iso)[s])))
      .map((iso) => {
        const day = M.getDay(data, iso);
        const slot = (s) => ({ notesHtml: day[s].notesHtml, linked: M.linkedTasks(data, iso, s) });
        return { date: iso, morning: slot('morning'), afternoon: slot('afternoon') };
      });
    const hours = typeof WDInsights !== 'undefined' ? WDInsights.weekHours(data, start) : { totalMins: 0, daysLogged: 0, entries: [] };
    return { start, end, done, inProgress, waiting, received, days: dayEntries, hours };
  }

  function latenessText(l) {
    if (!l) return '';
    if (l.kind === 'ontime') return ' (ทันกำหนด)';
    if (l.kind === 'late') return ' (เลท ' + l.days + ' วัน)';
    return ' (เลยกำหนด ' + l.days + ' วัน)';
  }

  function toText(summary) {
    const blocks = ['สรุปงานสัปดาห์ ' + D.formatThaiRange(summary.start, summary.end)];
    const section = (title, items) => {
      if (items.length) blocks.push(title + ' (' + items.length + ')\n' + items.join('\n'));
    };
    section('✅ งานที่เสร็จ', summary.done.map((x) => '• ' + M.taskLabel(x.task) + latenessText(x.lateness)));
    section('⏳ กำลังทำ', summary.inProgress.map((x) => {
      const p = M.progress(x.task);
      const head = '• ' + M.taskLabel(x.task) + (p.total ? ' (' + p.done + '/' + p.total + ')' : '');
      return [head].concat(x.ticked.map((t) => '  ✓ ' + t)).join('\n');
    }));
    section('🕓 รอหลังบ้าน', summary.waiting.map((x) => '• ' + M.taskLabel(x.task) + (x.waitingOn ? ' — รอ: ' + x.waitingOn : '')));
    section('📥 งานใหม่ที่ได้รับ', summary.received.map((t) => '• ' + M.taskLabel(t)));
    if (summary.days.length) {
      const lines = ['📅 บันทึกรายวัน'];
      for (const day of summary.days) {
        lines.push(D.formatThai(day.date, { weekday: true }));
        for (const [key, label] of [['morning', 'เช้า'], ['afternoon', 'บ่าย']]) {
          const s = day[key];
          const text = S.htmlToText(s.notesHtml);
          if (!text && !s.linked.length) continue;
          lines.push('  ' + label + ':');
          if (text) for (const l of text.split('\n')) lines.push('  ' + l);
          for (const t of s.linked) lines.push('  🔗 ' + M.taskLabel(t));
        }
      }
      blocks.push(lines.join('\n'));
    }
    if (summary.hours && summary.hours.totalMins > 0 && typeof WDInsights !== 'undefined') {
      blocks.push('⏱ ชั่วโมงทำงานสัปดาห์นี้: ' + WDInsights.formatDuration(summary.hours.totalMins) + ' (' + summary.hours.daysLogged + ' วัน)');
    }
    return blocks.join('\n\n');
  }

  // one bar per task alive in the week: from the day it came in (or Monday) to the day it finished (or today in the current week, or Sunday)
  function weekTimeline(data, anyIsoInWeek) {
    const { start, end } = D.weekRange(anyIsoInWeek);
    const today = D.today();
    const isCurrentWeek = today >= start && today <= end;
    const capDate = isCurrentWeek ? today : end;
    const at = (iso) => Math.max(0, Math.min(6, D.diffDays(start, iso)));
    const rows = [];
    for (const task of data.tasks) {
      if (task.receivedDate > end) continue;
      const st = M.statusAsOf(task, end);
      const done = st && st.status === 'done';
      if (done && task.completedDate && task.completedDate < start) continue;
      const from = at(task.receivedDate);
      const to = done && task.completedDate ? at(task.completedDate) : Math.max(from, at(capDate));
      const state = done ? 'done' : task.dueDate && task.dueDate < capDate ? 'over' : 'open';
      rows.push({ task, from, to, state, continues: task.receivedDate < start, activeToday: !done && isCurrentWeek });
    }
    rows.sort((a, b) => a.from - b.from || a.to - b.to || M.taskLabel(a.task).localeCompare(M.taskLabel(b.task), 'th'));
    return rows;
  }

  // a chat message for the mentor: short (one line a group) or long (the full summary), with the week's highlight and plan
  function toMessage(summary, extra = {}, mode = 'short') {
    const tail = [];
    if (extra.highlight && extra.highlight.trim()) tail.push('ไฮไลต์: ' + extra.highlight.trim());
    if (extra.next && extra.next.trim()) tail.push('สัปดาห์หน้า: ' + extra.next.trim());
    if (mode === 'long') {
      // the diary itself: each day written, its slots and lines; no task lists
      const blocks = ['บันทึกการทำงาน ' + D.formatThaiRange(summary.start, summary.end)];
      for (const day of summary.days) {
        const lines = [D.formatThai(day.date, { weekday: true })];
        for (const [key, label] of [['morning', 'เช้า'], ['afternoon', 'บ่าย']]) {
          const text = S.htmlToText(day[key].notesHtml);
          if (!text) continue;
          lines.push(label);
          for (const l of text.split('\n')) lines.push('  ' + l);
        }
        if (lines.length > 1) blocks.push(lines.join('\n'));
      }
      if (tail.length) blocks.push(tail.join('\n'));
      if (summary.hours && summary.hours.totalMins > 0 && typeof WDInsights !== 'undefined') {
        blocks.push('ชั่วโมงทำงานสัปดาห์นี้: ' + WDInsights.formatDuration(summary.hours.totalMins) + ' (' + summary.hours.daysLogged + ' วัน)');
      }
      return blocks.join('\n\n');
    }
    const lines = ['สรุปงานสัปดาห์ ' + D.formatThaiRange(summary.start, summary.end)];
    if (summary.done.length) lines.push('เสร็จ: ' + summary.done.map((x) => M.taskLabel(x.task)).join(', '));
    if (summary.inProgress.length) lines.push('กำลังทำ: ' + summary.inProgress.map((x) => {
      const p = M.progress(x.task);
      return M.taskLabel(x.task) + (p.total ? ' (' + p.done + '/' + p.total + ')' : '');
    }).join(', '));
    if (summary.waiting.length) lines.push('รอหลังบ้าน: ' + summary.waiting.map((x) => M.taskLabel(x.task) + (x.waitingOn ? ' (รอ ' + x.waitingOn + ')' : '')).join(', '));
    if (summary.received.length) lines.push('งานใหม่: ' + summary.received.length + ' งาน');
    return lines.concat(tail).join('\n');
  }

  return { buildWeek, toText, latenessText, weekTimeline, toMessage };
})();
if (typeof module !== 'undefined') module.exports = WDSummary;
