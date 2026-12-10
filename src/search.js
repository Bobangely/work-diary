// WDSearch — full-text search over diary notes and tasks.
const WDSearch = (() => {
  const node = typeof module !== 'undefined';
  const M = node ? require('./model.js') : WDModel;
  const S = node ? require('./sanitize.js') : WDSanitize;
  const SPAN = 40;

  function snippet(text, idx, qlen) {
    const flat = text.replace(/\s+/g, ' ');
    const at = Math.max(0, Math.min(idx, flat.length));
    const room = Math.max(0, SPAN - qlen);
    let start = Math.max(0, at - Math.floor(room / 2));
    let end = Math.min(flat.length, start + SPAN);
    start = Math.max(0, end - SPAN);
    return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '');
  }
  function match(text, q) {
    const flat = String(text || '').replace(/\s+/g, ' ');
    const i = flat.toLowerCase().indexOf(q);
    return i < 0 ? null : snippet(flat, i, q.length);
  }

  function search(data, query) {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    const out = [];
    for (const [iso, day] of Object.entries(data.days)) {
      for (const slot of M.SLOTS) {
        const s = match(S.htmlToText(day[slot].notesHtml), q);
        if (s) out.push({ type: 'day', date: iso, slot, snippet: s });
      }
    }
    for (const t of data.tasks) {
      const fields = [M.taskLabel(t), t.assignedBy, t.waitingOn, S.htmlToText(t.detailHtml)]
;
      for (const f of fields) {
        const s = match(f, q);
        if (s) { out.push({ type: 'task', taskId: t.id, date: t.receivedDate, title: M.taskLabel(t), snippet: s }); break; }
      }
    }
    out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return out.slice(0, 50);
  }
  // does a task mention every word of the query (title, assigner, who it waits on, its details)? empty matches all
  function taskMatches(task, query) {
    const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const hay = [task.title, task.app, task.assignedBy, task.waitingOn, S.htmlToText(task.detailHtml || '')].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  }
  return { search, taskMatches };
})();
if (typeof module !== 'undefined') module.exports = WDSearch;
