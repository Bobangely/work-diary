// WDCalendarView — the month sheet on the left, the day's diary on the right.
const WDCalendarView = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel;
  let layout = null, calEl = null, dayEl = null, upcomingEl = null, weekEl = null, turn = null;
  const THAI_DAY = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
  let bannerEl = null, droppedOn = null, railEl = null, railKey = null;
  let lastSel = null, refreshTimer = null, monthKey = null, monthData = null, upKey = null, upData = null;

  function render(main, opts) {
    if (opts.fresh || !layout || !main.contains(layout)) {
      calEl = h('section', { class: 'sheet cal', 'aria-label': 'ปฏิทิน' });
      upcomingEl = h('section', { class: 'sheet upcoming', 'aria-label': 'งานใกล้กำหนดส่ง' });
      dayEl = h('section', { class: 'sheet day', 'aria-live': 'off' });
      weekEl = h('section', { class: 'weekbox', 'aria-label': 'กล่องสัปดาห์' });
      layout = h('div', { class: 'cal-layout' }, h('div', { class: 'cal-col' }, weekEl, calEl, upcomingEl), dayEl);
      bannerEl = h('div', { class: 'monday-slot' });
      railEl = h('div', { class: 'rail-slot' });
      railKey = null;
      clear(main).append(railEl, bannerEl, layout);
      WDDom.tilt(weekEl, '.pod, .pod-label');
      monthKey = upKey = null;
    }
    // a keystroke in a note only needs the diary; the week box and the month catch up when typing pauses
    clearTimeout(refreshTimer);
    if (opts.fromEditor) refreshTimer = setTimeout(() => { if (layout && layout.isConnected) { renderWeek(); renderMonth(); } }, 600);
    else { renderRail(); renderWeek(); renderMonth(); renderUpcoming(); renderMonday(); }
    WDDayPanel.render(dayEl, opts);
  }

  // the internship rail only redraws when its dates or the day change, so the train does not restart on every edit
  function renderRail() {
    const s = WDApp.state.data.settings;
    const key = JSON.stringify(s.internship || null) + '|' + D.today() + '|' + s.customHolidays.length;
    if (key === railKey) {
      // update cumulative hours text in place without restarting the train animation
      const hrsEl = railEl && railEl.querySelector('.rail-hours');
      if (s.internship && s.internship.start && s.internship.end) {
        const hrs = WDInsights.totalInternshipHours(WDApp.state.data, s.internship.start, s.internship.end);
        const text = hrs.targetHours > 0
          ? 'สะสม ' + WDInsights.formatHoursDec(hrs.totalMins) + ' / ' + hrs.targetHours + ' ชม. (' + Math.round(hrs.pct) + '%)'
          : (hrs.totalMins > 0 ? 'สะสม ' + WDInsights.formatDuration(hrs.totalMins) : '');
        if (hrsEl && text) hrsEl.textContent = text;
        else if (!hrsEl && text) { railKey = null; renderRail(); }
      }
      return;
    }
    railKey = key;
    fill(railEl, WDExtras.rail());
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
      const lv = out ? { level: 0, finished: 0 } : WDInsights.dayLevel(state.data, iso);
      const mood = !out ? WDDom.moodMeta(M.getDay(state.data, iso).mood) : null;
      const label = D.formatThai(iso, { long: true, weekday: true })
        + (hol ? ', ' + hol : '') + (mood ? ', อารมณ์: ' + mood.label : '') + (entry ? ', มีบันทึก' : '')
        + (due.length ? ', ครบกำหนดส่ง ' + due.length + ' งาน' : '');
      return h('button', {
        type: 'button',
        class: ['cal-cell', out && 'is-out', D.isWeekend(iso) && 'is-weekend', hol && 'is-holiday',
          iso === today && 'is-today', entry && 'has-entry', iso === droppedOn && 'is-dropped'].filter(Boolean).join(' '),
        'aria-pressed': iso === state.selectedDate ? 'true' : 'false',
        dataset: { iso, level: String(lv.level) },
        style: '--i:' + Math.floor(i / 7) + ';--c:' + (i % 7) + ';--sx:' + (((i * 37) % 9) - 4) * 4 + 'px;--sy:' + (((i * 53) % 7) - 3) * 5 + 'px;--sr:' + (((i * 29) % 11) - 5) * 1.6 + 'deg',
        'aria-label': label,
        onclick: () => { WDApp.setSelected(iso); WDApp.render(); },
        ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-wd-task')) { e.preventDefault(); e.currentTarget.classList.add('is-drop'); } },
        ondragleave: (e) => e.currentTarget.classList.remove('is-drop'),
        ondrop: (e) => {
          const id = e.dataTransfer.getData('text/x-wd-task');
          e.currentTarget.classList.remove('is-drop');
          if (!id) return;
          e.preventDefault();
          const t = M.findTask(state.data, id);
          droppedOn = iso;
          WDApp.mutate((d) => M.updateTask(d, id, { dueDate: iso }));
          WDApp.toast('ตั้งกำหนดส่ง ' + (t ? M.taskLabel(t) : 'งาน') + ' เป็น ' + D.formatThai(iso));
        },
        onmouseenter: (e) => peek(e.currentTarget, iso, hol),
        // the card and its rows drift with the pointer as it moves over the day
        onmousemove: (e) => {
          if (!peekEl || peekEl.hidden) return;
          const r = e.currentTarget.getBoundingClientRect();
          peekEl.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(2));
          peekEl.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(2));
        },
        onmouseleave: unpeek,
        onfocus: (e) => peek(e.currentTarget, iso, hol),
        onblur: unpeek,
      },
      h('span', { class: 'cal-day num', text: String(d.getDate()) }),
      mood ? h('span', { class: 'cal-mood', style: '--mc:' + mood.color, title: 'อารมณ์: ' + mood.label, 'aria-hidden': 'true' }) : null,
      lv.finished ? h('span', { class: 'cal-star', title: 'ปิดงานได้ ' + lv.finished + ' งาน', html: STAR }) : null,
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
    droppedOn = null;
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
      // open toward whichever side of the screen has room; narrow the cards if neither has 300px
      const roomRight = window.innerWidth - r.right - 16, roomLeft = r.left - 16;
      const leftSide = roomRight < 300 && roomLeft > roomRight;
      peekEl.style.width = Math.max(200, Math.min(300, leftSide ? roomLeft : roomRight)) + 'px';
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

  // the week as a pill organiser: stateful lids smoothly snap shut and spring open when switching days within the same week
  let weekKey = null, weekDataRef = null;
  function buildPodLabel(data, sel, days, today) {
    const s = M.daySnapshot(data, sel);
    const g = M.dayDigest(data, sel);
    const mood = WDDom.moodMeta(M.getDay(data, sel).mood);
    const line = (ok, text) => h('li', { class: ok ? 'is-yes' : 'is-no' }, h('span', { class: 'tick', 'aria-hidden': 'true', text: ok ? '✓' : '–' }), text);
    const idx = days.indexOf(sel);
    return h('div', { class: 'pod-label', role: 'status', style: '--at:' + idx + ';--tape: var(--day-' + idx + ')' },
      h('p', { class: 'pod-label-head' },
        h('span', { text: D.formatThai(sel, { weekday: true }) }),
        sel === today ? h('span', { class: 'pod-label-today', text: 'วันนี้' }) : null,
        mood ? h('span', { class: 'pod-mood-stamp', style: '--mc:' + mood.color }, h('span', { html: mood.svg }), mood.label) : null),
      h('ul', {},
        line(s.morning, s.morning ? 'จดช่วงเช้าแล้ว' : 'ช่วงเช้ายังว่าง'),
        line(s.afternoon, s.afternoon ? 'จดช่วงบ่ายแล้ว' : 'ช่วงบ่ายยังว่าง'),
        s.received ? line(true, 'ได้รับงานใหม่ ' + s.received + ' งาน') : null,
        s.due ? line(true, 'ครบกำหนดส่ง ' + s.due + ' งาน') : null),
      g.notes.length ? h('div', { class: 'pod-notes' }, g.notes.map((n) => h('div', { class: 'pod-note' },
        h('span', { class: 'pod-note-slot is-' + n.slot, text: n.slot === 'morning' ? 'เช้า' : 'บ่าย' }),
        h('ul', {}, n.lines.slice(0, 4).map((l) => h('li', { text: l })),
          n.lines.length > 4 ? h('li', { class: 'muted', text: 'และอีก ' + (n.lines.length - 4) + ' บรรทัด' }) : null)))) : null,
      g.received.length || g.due.length ? h('div', { class: 'pod-tasks' },
        g.received.map((t) => h('span', { class: 'mini-card is-task', text: t })),
        g.due.map((t) => h('span', { class: 'mini-card is-due', text: 'ส่ง ' + t }))) : null,
      (s.morning || s.afternoon) ? h('span', { class: 'stamp', 'aria-hidden': 'true', text: 'จดแล้ว' }) : null);
  }
  function renderWeek() {
    const { state } = WDApp;
    const sel = state.selectedDate;
    const { start, end, days } = D.weekRange(sel);
    const today = D.today();
    const key = start + '|' + (state.rev || 0) + '|' + today;
    // same week, same data: keep existing pods so old lid springs shut smoothly while the new lid opens & rattles its pills
    if (weekKey === key && weekDataRef === state.data && weekEl.querySelector('.pods')) {
      const podsWrap = weekEl.querySelector('.pods');
      const changed = lastSel !== null && lastSel !== sel;
      podsWrap.querySelectorAll('.pod').forEach((pod, i) => {
        const isOpen = days[i] === sel;
        pod.classList.toggle('is-open', isOpen);
        pod.setAttribute('aria-pressed', isOpen ? 'true' : 'false');
        if (isOpen && changed) WDDom.replay(pod, 'is-rattling', 650);
      });
      const oldLabel = podsWrap.querySelector('.pod-label');
      const nextLabel = buildPodLabel(state.data, sel, days, today);
      if (oldLabel) oldLabel.replaceWith(nextLabel); else podsWrap.appendChild(nextLabel);
      if (changed) {
        WDDom.replay(nextLabel, 'is-popping', 600);
        if (typeof WDSound !== 'undefined') WDSound.play('lid');
      }
      lastSel = sel;
      return;
    }
    weekKey = key; weekDataRef = state.data;
    const byDate = M.dateIndex(state.data);
    const go = (n) => { WDApp.setSelected(D.addDays(sel, n * 7)); WDApp.render(); };
    const pills = (s) => [
      s.morning ? 'note' : null,
      s.afternoon ? 'note' : null,
      ...Array(Math.min(s.received, 3)).fill('task'),
      ...Array(Math.min(s.due, 2)).fill('due'),
    ].filter(Boolean).map((k, n) => icon(k, n));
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
    const label = buildPodLabel(state.data, sel, days, today);
    fill(weekEl,
      h('div', { class: 'weekbox-head' },
        h('div', {},
          h('div', { class: 'weekbox-titlerow' },
            h('h2', { class: 'weekbox-title' }, 'กล่องสัปดาห์ ', h('span', { class: 'num muted', text: D.formatThaiRange(start, end) })),
            writeMeter(start)),
          h('p', { class: 'pill-legend' },
            h('span', { class: 'legend-ic' }, icon('note', 0, true), 'จดบันทึก (1 เล่มต่อช่วง)'),
            h('span', { class: 'legend-ic' }, icon('task', 0, true), 'ได้รับงาน'),
            h('span', { class: 'legend-ic' }, icon('due', 0, true), 'ครบกำหนดส่ง'))),
        h('div', { class: 'cal-nav' },
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => go(-1) }),
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => go(1) }))),
      h('div', { class: 'pods' }, boxes, label));
    if (lastSel !== null && lastSel !== sel) {
      WDDom.replay(weekEl, 'is-popping', 900);
      if (typeof WDSound !== 'undefined') WDSound.play('lid');
    }
    lastSel = sel;
  }

  // the week box marks: a notebook with a pencil for notes, a stack of papers for tasks received, a dartboard for due dates;
  // pointing at a day (or a legend item) plays each one: the pencil writes its lines, the papers bounce apart, a dart lands dead centre
  function icon(kind, n = 0, still) {
    const parts = kind === 'note' ? ['nb-line', 'nb-line', 'nb-line', 'nb-pen'] : kind === 'task' ? ['ps-sheet', 'ps-sheet', 'ps-sheet'] : ['db-dart'];
    // each mark starts a little apart from its neighbours, in no set order
    const d = still ? 0 : Math.round(Math.random() * 500);
    return h('i', { class: 'ic ic-' + kind, style: '--n:' + n + ';--d:' + d + 'ms', 'aria-hidden': 'true' }, parts.map((c) => h('i', { class: c })));
  }

  // A+B: this week's working days as pills to fill (starts fresh every Monday, so a missed day costs nothing later),
  // and a jar of every day ever written that only fills up, with a sticker at each milestone
  const MILESTONES = [10, 30, 60, 100, 150, 200, 300];
  let lastTotal = null;
  function writeMeter(start) {
    const { state } = WDApp;
    const custom = state.data.settings.customHolidays;
    const workday = (iso) => !D.isWeekend(iso) && !WDHolidays.forRange(iso, iso, custom)[iso];
    const w = M.weekWritten(state.data, start, workday);
    const total = M.totalWritten(state.data);
    const grew = lastTotal !== null && total > lastTotal;
    lastTotal = total;
    const next = MILESTONES.find((m) => m > total) || total + 100;
    const prev = [0].concat(MILESTONES).filter((m) => m <= total).pop();
    const fill = Math.round(((total - prev) / (next - prev)) * 100);
    const reached = MILESTONES.filter((m) => m <= total).pop();
    const full = w.total > 0 && w.done === w.total;
    return h('div', { class: 'meter' },
      h('span', { class: 'week-pills' + (full ? ' is-full' : ''), title: 'วันทำงานสัปดาห์นี้ที่จดแล้ว เริ่มนับใหม่ทุกวันจันทร์' },
        h('span', { class: 'week-pills-row', 'aria-hidden': 'true' }, w.days.filter((x) => x.workday).map((x) =>
          h('i', { class: 'wp' + (x.written ? ' is-on' : '') + (x.iso === D.today() ? ' is-today' : ''), style: '--c: var(--day-' + ((D.parseISO(x.iso).getDay() + 6) % 7) + ')' }))),
        h('span', { class: 'week-pills-text' }, full ? 'ครบทุกวัน ' : 'จดแล้ว ', h('b', { class: 'num', text: w.done + '/' + w.total }), ' วัน')),
      h('span', { class: 'jar' + (grew ? ' is-growing' : ''), title: 'วันที่จดมาแล้วทั้งหมด ตัวเลขนี้ไม่มีวันลดลง', style: '--fill:' + fill + '%' },
        h('span', { class: 'jar-glass', 'aria-hidden': 'true' }, h('span', { class: 'jar-lid' }), h('span', { class: 'jar-level' })),
        h('span', { class: 'jar-text' }, h('b', { class: 'num', text: String(total) }), ' วันที่จดมา'),
        reached ? h('span', { class: 'jar-sticker num', text: reached + '!' , title: 'จดครบ ' + reached + ' วันแล้ว' }) : null,
        h('span', { class: 'visually-hidden', text: 'อีก ' + (next - total) + ' วันถึง ' + next })));
  }

  // C2: on Monday, last week's summary is ready; one bar offers to copy it, until it is put away for the day
  function renderMonday() {
    if (!bannerEl) return;
    const today = D.today();
    const isMonday = D.parseISO(today).getDay() === 1;
    let dismissed = null;
    try { dismissed = localStorage.getItem('wd-monday-dismiss'); } catch (e) { /* not remembered */ }
    if (!isMonday || dismissed === today) { if (bannerEl.firstChild) fill(bannerEl); return; }
    if (bannerEl.firstChild) return;
    const lastWeek = D.weekStart(D.addDays(today, -7));
    const sum = WDSummary.buildWeek(WDApp.state.data, lastWeek);
    const put = () => { try { localStorage.setItem('wd-monday-dismiss', today); } catch (e) { /* not remembered */ } bannerEl.classList.add('is-leaving'); setTimeout(() => { fill(bannerEl); bannerEl.classList.remove('is-leaving'); }, 260); };
    fill(bannerEl, h('div', { class: 'monday', role: 'status' },
      h('span', { class: 'monday-icon', 'aria-hidden': 'true', html: BELL }),
      h('span', { class: 'monday-text' }, h('b', { text: 'วันจันทร์แล้ว' }), ' สรุปสัปดาห์ที่แล้ว (' + D.formatThaiRange(sum.start, sum.end) + ') พร้อมส่งพี่เลี้ยง',
        (WDApp.state.data.weeks[lastWeek] || {}).next ? h('span', { class: 'monday-plan block' }, 'สัปดาห์นี้ตั้งใจจะ: ', h('b', { text: WDApp.state.data.weeks[lastWeek].next })) : null),
      h('button', { type: 'button', class: 'btn btn-primary btn-small', text: 'คัดลอกสรุป', onclick: async (e) => {
        try { await navigator.clipboard.writeText(WDSummary.toMessage(sum, WDApp.state.data.weeks[lastWeek] || {}, 'short')); WDApp.toast('คัดลอกสรุปแล้ว วางในแชตได้เลย'); } catch (err) { WDApp.toast('คัดลอกไม่ได้ ลองเปิดหน้าสรุปแทน'); }
        WDDom.celebrate(e.currentTarget, 'คัดลอกแล้ว');
      } }),
      h('button', { type: 'button', class: 'btn btn-small', text: 'เปิดดู', onclick: () => { WDApp.state.summaryWeek = lastWeek; WDApp.setTab('summary'); } }),
      h('button', { type: 'button', class: 'close-btn monday-close', 'aria-label': 'ซ่อนจนถึงวันจันทร์หน้า', onclick: put,
        html: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>' })));
  }

  // lucide flame, bell, star (ISC licence)
  const BELL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>';
  const STAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/></svg>';

  // A3: any task row can be dragged; the drop lands on a calendar day
  function dragTask(e, id) {
    e.dataTransfer.setData('text/x-wd-task', id);
    e.dataTransfer.effectAllowed = 'move';
    document.body.classList.add('is-dragging-task');
    e.target.addEventListener('dragend', () => document.body.classList.remove('is-dragging-task'), { once: true });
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
      .sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || a.dueDate.localeCompare(b.dueDate));
    const rows = list.map((t) => {
      const l = M.lateness(t, today);
      const left = D.diffDays(today, t.dueDate);
      const when = l ? WDDom.latenessBadge(l) : h('span', { class: 'muted', text: left === 0 ? 'ส่งวันนี้' : 'อีก ' + left + ' วัน' });
      return h('li', {},
        h('button', { type: 'button', class: 'link-row', draggable: 'true', title: 'ลากไปวางบนวันในปฏิทินเพื่อเปลี่ยนวันส่ง',
          ondragstart: (e) => WDCalendarView.dragTask(e, t.id), onclick: () => WDApp.openTask(t.id) },
          t.starred ? h('span', { class: 'star-mark', 'aria-label': 'ปักดาว', html: STAR }) : null,
          h('span', { class: 'row-title', text: M.taskLabel(t) }),
          WDExtras.dueTag(t, ''), when));
    });
    fill(upcomingEl, 
      h('div', { class: 'sheet-head' }, h('h2', { text: 'ใกล้กำหนดส่ง' }), h('span', { class: 'muted small', text: 'ภายใน 7 วัน' })),
      rows.length ? h('ul', { class: 'plain-list' }, rows)
        : WDDom.paperWord('ว่าง', 'ไม่มีงานที่ต้องส่งใน 7 วันนี้'));
  }

  return { render, dragTask, STAR };
})();
