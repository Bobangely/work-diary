// WDMerge — joins this machine's data with the file another machine wrote, so neither side's work is lost.
// Three-way: `base` is the data both sides last agreed on (the file as this page last read or wrote it).
const WDMerge = (() => {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const copy = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const SLOTS = ['morning', 'afternoon'];
  const MARK = '<p><strong>— จากอีกเครื่อง —</strong></p>';

  // one value changed on one side only: take that side; on both: ask `both`
  function pick(b, l, r, both) {
    if (same(l, r)) return copy(l);
    if (b !== undefined && same(l, b)) return copy(r);
    if (b !== undefined && same(r, b)) return copy(l);
    return both(l, r);
  }

  function mergeTasks(base, local, remote) {
    const byId = (list) => new Map((list || []).map((t) => [t.id, t]));
    const B = byId(base && base.tasks), L = byId(local.tasks), R = byId(remote.tasks);
    const out = [];
    const ids = [...new Set([...L.keys(), ...R.keys()])];
    for (const id of ids) {
      const b = B.get(id), l = L.get(id), r = R.get(id);
      if (l && r) { out.push(pick(b, l, r, (x, y) => copy((x.updatedAt || '') >= (y.updatedAt || '') ? x : y))); continue; }
      const only = l || r;
      // on one side only: new there (keep), or deleted on the other (drop, unless it was changed since)
      if (!b || !same(only, b)) out.push(copy(only));
    }
    return out;
  }

  function mergeIds(b, l, r) {
    const out = [];
    for (const id of [...l, ...r]) {
      if (out.includes(id)) continue;
      const inL = l.includes(id), inR = r.includes(id), inB = b ? b.includes(id) : false;
      if (inL && inR) out.push(id);
      else if (!inB) out.push(id); // added on one side
      // else: was there and one side removed it
    }
    return out;
  }

  function mergeData(local, remote, base) {
    let clashes = 0;
    const data = copy(local);
    data.tasks = mergeTasks(base, local, remote);
    const dates = new Set([...Object.keys(local.days || {}), ...Object.keys(remote.days || {})]);
    const empty = { notesHtml: '', linkedTaskIds: [] };
    data.days = {};
    for (const iso of dates) {
      const day = {};
      for (const s of SLOTS) {
        const l = (local.days[iso] && local.days[iso][s]) || empty;
        const r = (remote.days[iso] && remote.days[iso][s]) || empty;
        const b = base ? ((base.days[iso] && base.days[iso][s]) || empty) : undefined;
        const notesHtml = pick(b && b.notesHtml, l.notesHtml, r.notesHtml, (x, y) => {
          if (!x) return y;
          if (!y) return x;
          clashes++;
          return x + MARK + y;
        });
        day[s] = { notesHtml, linkedTaskIds: mergeIds(b && b.linkedTaskIds, l.linkedTaskIds, r.linkedTaskIds) };
      }
      const ld = local.days[iso] || {}, rd = remote.days[iso] || {}, bd = base ? (base.days[iso] || {}) : null;
      const lh = ld.hours || { checkIn: '', checkOut: '', breakMins: 60 };
      const rh = rd.hours || { checkIn: '', checkOut: '', breakMins: 60 };
      const bh = bd ? (bd.hours || { checkIn: '', checkOut: '', breakMins: 60 }) : undefined;
      day.hours = {
        checkIn: pick(bh && bh.checkIn, lh.checkIn || '', rh.checkIn || '', (x, y) => x || y),
        checkOut: pick(bh && bh.checkOut, lh.checkOut || '', rh.checkOut || '', (x, y) => x || y),
        breakMins: pick(bh && bh.breakMins, lh.breakMins ?? 60, rh.breakMins ?? 60, (x) => x),
      };
      day.mood = pick(bd && bd.mood, ld.mood || '', rd.mood || '', (x, y) => x || y);
      data.days[iso] = day;
    }
    // weekly highlight and plan, field by field
    data.weeks = {};
    const lw = local.weeks || {}, rw = remote.weeks || {}, bw = base ? base.weeks || {} : null;
    for (const iso of new Set([...Object.keys(lw), ...Object.keys(rw)])) {
      const l = lw[iso] || { highlight: '', next: '' }, r = rw[iso] || { highlight: '', next: '' };
      const b = bw ? bw[iso] || { highlight: '', next: '' } : undefined;
      const w = {};
      for (const k of ['highlight', 'next']) w[k] = pick(b && b[k], l[k] || '', r[k] || '', (x, y) => (!x ? y : !y ? x : x + ' / ' + y));
      data.weeks[iso] = w;
    }
    // drop links to tasks that no longer exist
    const alive = new Set(data.tasks.map((t) => t.id));
    for (const day of Object.values(data.days)) for (const s of SLOTS) day[s].linkedTaskIds = day[s].linkedTaskIds.filter((id) => alive.has(id));
    // settings: this machine's, with holidays from both and three-way templates
    const hol = new Map();
    for (const h of [...(remote.settings.customHolidays || []), ...(local.settings.customHolidays || [])]) hol.set(h.date, h);
    const mergedTpl = pick(base && base.settings && base.settings.templates, local.settings.templates, remote.settings.templates, (l) => copy(l));
    data.settings = Object.assign({}, remote.settings, local.settings, { customHolidays: [...hol.values()] });
    if (mergedTpl !== undefined) data.settings.templates = mergedTpl;
    return { data, clashes };
  }

  return { mergeData };
})();
if (typeof module !== 'undefined') module.exports = WDMerge;
