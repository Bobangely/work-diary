// WDCalendarView — the month sheet on the left, the day's diary on the right.
const WDCalendarView = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel;
  let layout = null, calEl = null, dayEl = null, upcomingEl = null, weekEl = null, turn = null;
  const THAI_DAY = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
  let lastSel = null, refreshTimer = null, monthKey = null, monthData = null, upKey = null, upData = null;

  function render(main, opts) {
    if (opts.fresh || !layout || !main.contains(layout)) {
      calEl = h('section', { class: 'sheet cal', 'aria-label': 'ปฏิทิน' });
      upcomingEl = h('section', { class: 'sheet upcoming', 'aria-label': 'งานใกล้กำหนดส่ง' });
      dayEl = h('section', { class: 'sheet day', 'aria-live': 'off' });
      weekEl = h('section', { class: 'weekbox', 'aria-label': 'กล่องสัปดาห์' });
      layout = h('div', { class: 'cal-layout' }, h('div', { class: 'cal-col' }, weekEl, calEl, upcomingEl), dayEl);
      clear(main).appendChild(layout);
      monthKey = upKey = null;
    }
    // a keystroke in a note only needs the diary; the week box and the month catch up when typing pauses
    clearTimeout(refreshTimer);
    if (opts.fromEditor) refreshTimer = setTimeout(() => { if (layout && layout.isConnected) { renderWeek(); renderMonth(); } }, 600);
    else { renderWeek(); renderMonth(); renderUpcoming(); }
    WDDayPanel.render(dayEl, opts);
  }

  function renderMonth() {
    const { state } = WDApp;
    const { y, m0 } = state.viewMonth;
    // same month, same data, same day: only the chosen cell moves, so move the highlight and keep the grid
    const key = y + '-' + m0 + '|' + (state.rev || 0) + '|' + D.today();
    if (!turn && monthKey === key && monthData === state.data && calEl.querySelector('.cal-grid')) {
      for (const c of calEl.querySelectorAll('.cal-cell')) c.setAttribute('aria-pressed', c.dataset.iso === state.selectedDate ? 'true' : 'false');
      return;
    }
    monthKey = key; monthData = state.data;
    const grid = D.monthGrid(y, m0);
    const today = D.today();
    const holidays = WDHolidays.forRange(grid[0], grid[41], state.data.settings.customHolidays);
    const idx = M.dateIndex(state.data);
    const shift = (n) => {
      const d = new Date(y, m0 + n, 1);
      state.viewMonth = { y: d.getFullYear(), m0: d.getMonth() };
      turn = n > 0 ? 'next' : 'prev';
      renderMonth();
    };
    const head = h('div', { class: 'sheet-head cal-head' },
      h('h2', { class: 'cal-title' }, h('span', { class: 'misreg', 'data-text': D.thaiMonthLong(m0), text: D.thaiMonthLong(m0) }), ' ', h('span', { class: 'num cal-year', text: String(D.thaiYear(y)) })),
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'เดือนก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => shift(-1) }),
        h('button', { type: 'button', class: 'btn btn-quiet', text: 'วันนี้', onclick: () => WDApp.goToDate(D.today()) }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'เดือนถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => shift(1) })));
    const weekHead = h('div', { class: 'cal-week cal-weekhead', 'aria-hidden': 'true' },
      ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map((d) => h('span', { text: d })));
    const cells = grid.map((iso, i) => {
      const d = D.parseISO(iso);
      const out = d.getMonth() !== m0;
      const due = idx.due.get(iso) || [];
      const overdue = due.filter((t) => { const l = M.lateness(t, today); return l && l.kind === 'overdue'; });
      const entry = M.hasEntry(state.data, iso, idx);
      const hol = holidays[iso];
      const label = D.formatThai(iso, { long: true, weekday: true })
        + (hol ? ', ' + hol : '') + (entry ? ', มีบันทึก' : '')
        + (due.length ? ', ครบกำหนดส่ง ' + due.length + ' งาน' : '');
      return h('button', {
        type: 'button',
        class: ['cal-cell', out && 'is-out', D.isWeekend(iso) && 'is-weekend', hol && 'is-holiday',
          iso === today && 'is-today', entry && 'has-entry'].filter(Boolean).join(' '),
        'aria-pressed': iso === state.selectedDate ? 'true' : 'false',
        dataset: { iso },
        style: '--i:' + Math.floor(i / 7) + ';--c:' + (i % 7) + ';--sx:' + (((i * 37) % 9) - 4) * 4 + 'px;--sy:' + (((i * 53) % 7) - 3) * 5 + 'px;--sr:' + (((i * 29) % 11) - 5) * 1.6 + 'deg',
        'aria-label': label,
        onclick: () => { WDApp.setSelected(iso); WDApp.render(); },
        onmouseenter: (e) => peek(e.currentTarget, iso, hol),
        onmouseleave: unpeek,
        onfocus: (e) => peek(e.currentTarget, iso, hol),
        onblur: unpeek,
      },
      h('span', { class: 'cal-day num', text: String(d.getDate()) }),
      hol ? h('span', { class: 'cal-hol', text: hol }) : null,
      cellCards(iso, idx),
      due.length ? h('span', { class: 'cal-due' + (overdue.length ? ' is-overdue' : ''), text: 'ส่ง ' + due.length }) : null);
    });
    const legend = h('div', { class: 'cal-legend' },
      h('span', { class: 'legend-item' }, h('span', { class: 'mini-card is-note', text: 'บันทึก' }), 'สิ่งที่จด'),
      h('span', { class: 'legend-item' }, h('span', { class: 'mini-card is-task', text: 'งาน' }), 'ได้รับงาน'),
      h('span', { class: 'legend-item muted', text: 'ชี้ที่วันเพื่อดูรายละเอียด' }),
      h('span', { class: 'legend-item' }, h('span', { class: 'cal-due', text: 'ส่ง 1' }), 'งานครบกำหนด'),
      h('span', { class: 'legend-item' }, h('span', { class: 'cal-due is-overdue', text: 'ส่ง 1' }), 'เลยกำหนดแล้ว'));
    const gridEl = h('div', { class: 'cal-grid' }, cells);
    peekEl = h('div', { class: 'peek', 'aria-hidden': 'true', hidden: true });
    fill(calEl, head, weekHead, h('div', { class: 'cal-grid-wrap' }, gridEl, peekEl), legend);
    if (turn) { calEl.dataset.turn = turn; WDDom.replay(calEl, 'is-turning'); turn = null; }
  }

  // small colour cards inside a day cell: the first line of each note, then tasks received
  function cellCards(iso, idx) {
    const g = M.dayDigest(WDApp.state.data, iso, idx);
    const cards = [
      ...g.notes.map((n) => ({ cls: 'is-note is-' + n.slot, text: n.lines[0].replace(/^[•\d.]+\s*/, '') })),
      ...g.received.map((t) => ({ cls: 'is-task', text: t })),
    ];
    if (!cards.length) return null;
    return h('span', { class: 'cell-cards', 'aria-hidden': 'true' },
      cards.slice(0, 2).map((c) => h('span', { class: 'mini-card ' + c.cls, text: c.text })),
      cards.length > 2 ? h('span', { class: 'cell-more', text: '+' + (cards.length - 2) }) : null);
  }

  // hover a day: its contents fan out beside it like a macOS stack, then fold away when the pointer leaves
  let peekEl = null, peekTimer = null;
  function peek(cell, iso, hol) {
    const g = M.dayDigest(WDApp.state.data, iso);
    const items = [
      ...(hol ? [{ cls: 'is-hol', tag: 'วันหยุด', text: hol }] : []),
      ...g.notes.flatMap((n) => n.lines.slice(0, 3).map((l) => ({ cls: 'is-note is-' + n.slot, tag: n.slot === 'morning' ? 'เช้า' : 'บ่าย', text: l.replace(/^[•\d.]+\s*/, '') }))),
      ...g.received.map((t) => ({ cls: 'is-task', tag: 'ได้รับ', text: t })),
      ...g.due.map((t) => ({ cls: 'is-due', tag: 'ส่ง', text: t })),
    ].slice(0, 6);
    clearTimeout(peekTimer);
    if (!items.length || !peekEl) { unpeek(); return; }
    peekTimer = setTimeout(() => {
      const wrap = peekEl.parentElement;
      const r = cell.getBoundingClientRect(), w = wrap.getBoundingClientRect();
      const leftSide = r.left - w.left > w.width / 2;
      fill(peekEl,
        h('span', { class: 'peek-date', text: D.formatThai(iso, { weekday: true }) }),
        items.map((it, i) => h('span', { class: 'peek-item ' + it.cls, style: '--k:' + i },
          h('b', { text: it.tag }), h('span', { text: it.text }))));
      peekEl.classList.toggle('is-left', leftSide);
      peekEl.style.left = (leftSide ? r.left - w.left - 8 : r.right - w.left + 8) + 'px';
      peekEl.style.top = (r.top - w.top) + 'px';
      peekEl.hidden = false;
      WDDom.replay(peekEl, 'is-fanning', 700);
    }, 220);
  }
  function unpeek() {
    clearTimeout(peekTimer);
    if (peekEl) peekEl.hidden = true;
  }

  // the week as a pill organiser: one compartment a day, the chosen one open with its label up
  function renderWeek() {
    const { state } = WDApp;
    const sel = state.selectedDate;
    const { start, end, days } = D.weekRange(sel);
    const byDate = M.dateIndex(state.data);
    const today = D.today();
    const go = (n) => { WDApp.setSelected(D.addDays(sel, n * 7)); WDApp.render(); };
    const pills = (s) => [
      s.morning ? 'pill-note' : null,
      s.afternoon ? 'pill-note' : null,
      ...Array(Math.min(s.received, 3)).fill('pill-task'),
      ...Array(Math.min(s.due, 2)).fill('pill-due'),
    ].filter(Boolean).map((k, n) => h('i', { class: 'pill ' + k, style: '--n:' + n }));
    const boxes = days.map((iso, i) => {
      const s = M.daySnapshot(state.data, iso, byDate);
      const open = iso === sel;
      const words = [s.morning && 'บันทึกเช้า', s.afternoon && 'บันทึกบ่าย', s.received && 'ได้รับ ' + s.received + ' งาน', s.due && 'ส่ง ' + s.due + ' งาน'].filter(Boolean);
      return h('button', {
        type: 'button', class: 'pod' + (open ? ' is-open' : '') + (iso === today ? ' is-today' : ''),
        style: '--t: var(--day-' + i + '); --i:' + i,
        'aria-pressed': open ? 'true' : 'false',
        'aria-label': D.formatThai(iso, { long: true, weekday: true }) + (words.length ? ', ' + words.join(', ') : ', ยังว่าง'),
        onclick: () => { WDApp.setSelected(iso); WDApp.render(); },
      },
      h('span', { class: 'pod-lid', 'aria-hidden': 'true' }, h('span', { class: 'pod-letter', text: THAI_DAY[i] })),
      h('span', { class: 'pod-tray', 'aria-hidden': 'true' },
        h('span', { class: 'pod-date num', text: String(D.parseISO(iso).getDate()) }),
        h('span', { class: 'pod-pills' }, pills(s))));
    });
    const s = M.daySnapshot(state.data, sel);
    const g = M.dayDigest(state.data, sel);
    const line = (ok, text) => h('li', { class: ok ? 'is-yes' : 'is-no' }, h('span', { class: 'tick', 'aria-hidden': 'true', text: ok ? '✓' : '–' }), text);
    const idx = days.indexOf(sel);
    const label = h('div', { class: 'pod-label', role: 'status', style: '--at:' + idx + ';--tape: var(--day-' + idx + ')' },
      h('p', { class: 'pod-label-head' }, h('span', { text: D.formatThai(sel, { weekday: true }) }), sel === today ? h('span', { class: 'pod-label-today', text: 'วันนี้' }) : null),
      h('ul', {},
        line(s.morning, s.morning ? 'จดช่วงเช้าแล้ว' : 'ช่วงเช้ายังว่าง'),
        line(s.afternoon, s.afternoon ? 'จดช่วงบ่ายแล้ว' : 'ช่วงบ่ายยังว่าง'),
        s.received ? line(true, 'ได้รับงานใหม่ ' + s.received + ' งาน') : null,
        s.due ? line(true, 'ครบกำหนดส่ง ' + s.due + ' งาน') : null),
      // what was written, a few lines a slot, so the week reads from here
      g.notes.length ? h('div', { class: 'pod-notes' }, g.notes.map((n) => h('div', { class: 'pod-note' },
        h('span', { class: 'pod-note-slot is-' + n.slot, text: n.slot === 'morning' ? 'เช้า' : 'บ่าย' }),
        h('ul', {}, n.lines.slice(0, 4).map((l) => h('li', { text: l })),
          n.lines.length > 4 ? h('li', { class: 'muted', text: 'และอีก ' + (n.lines.length - 4) + ' บรรทัด' }) : null)))) : null,
      g.received.length || g.due.length ? h('div', { class: 'pod-tasks' },
        g.received.map((t) => h('span', { class: 'mini-card is-task', text: t })),
        g.due.map((t) => h('span', { class: 'mini-card is-due', text: 'ส่ง ' + t }))) : null,
      (s.morning || s.afternoon) ? h('span', { class: 'stamp', 'aria-hidden': 'true', text: 'จดแล้ว' }) : null);
    fill(weekEl,
      h('div', { class: 'weekbox-head' },
        h('div', {},
          h('h2', { class: 'weekbox-title' }, 'กล่องสัปดาห์ ', h('span', { class: 'num muted', text: D.formatThaiRange(start, end) })),
          h('p', { class: 'pill-legend' },
            h('span', {}, h('i', { class: 'pill pill-note', 'aria-hidden': 'true' }), 'จดบันทึก (1 เม็ดต่อช่วง)'),
            h('span', {}, h('i', { class: 'pill pill-task', 'aria-hidden': 'true' }), 'ได้รับงาน'),
            h('span', {}, h('i', { class: 'pill pill-due', 'aria-hidden': 'true' }), 'ครบกำหนดส่ง'))),
        h('div', { class: 'cal-nav' },
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => go(-1) }),
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => go(1) }))),
      h('div', { class: 'pods' }, boxes, label));
    if (lastSel !== null && lastSel !== sel) WDDom.replay(weekEl, 'is-popping', 900);
    lastSel = sel;
  }

  function renderUpcoming() {
    const { state } = WDApp;
    const key = (state.rev || 0) + '|' + D.today();
    if (upKey === key && upData === state.data && upcomingEl.firstChild) return;
    upKey = key; upData = state.data;
    const today = D.today();
    const horizon = D.addDays(today, 7);
    const list = state.data.tasks
      .filter((t) => t.status !== 'done' && t.dueDate && t.dueDate <= horizon)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const rows = list.map((t) => {
      const l = M.lateness(t, today);
      const left = D.diffDays(today, t.dueDate);
      const when = l ? WDDom.latenessBadge(l) : h('span', { class: 'muted', text: left === 0 ? 'ส่งวันนี้' : 'อีก ' + left + ' วัน' });
      return h('li', {},
        h('button', { type: 'button', class: 'link-row', onclick: () => WDApp.openTask(t.id) },
          h('span', { class: 'row-title', text: M.taskLabel(t) }),
          h('span', { class: 'num muted', text: D.formatThai(t.dueDate) }), when));
    });
    fill(upcomingEl, 
      h('div', { class: 'sheet-head' }, h('h2', { text: 'ใกล้กำหนดส่ง' }), h('span', { class: 'muted small', text: 'ภายใน 7 วัน' })),
      rows.length ? h('ul', { class: 'plain-list' }, rows)
        : h('p', { class: 'empty', text: 'ไม่มีงานที่ต้องส่งใน 7 วันนี้' }));
  }

  return { render };
})();
