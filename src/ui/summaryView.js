// WDSummaryView — the Monday report: last week's work, ready to read out, copy or print.
const WDSummaryView = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel, W = WDSummary, S = WDSanitize;

  let previewEl = null, receiptEl = null, flipDir = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const weekNote = (start) => WDApp.state.data.weeks[start] || { highlight: '', next: '' };
  const message = (sum) => W.toMessage(sum, weekNote(sum.start), WDApp.state.msgMode || 'short');

  function render(main, opts = {}) {
    const { state } = WDApp;
    const sum = W.buildWeek(state.data, state.summaryWeek);
    // typing the highlight or the plan: only the message preview changes, the fields keep focus
    if (opts.fromWeekNote && previewEl && previewEl.isConnected) { previewEl.textContent = message(sum); return; }
    const go = (n) => { state.summaryWeek = D.addDays(state.summaryWeek, n * 7); flipDir = n > 0 ? 'next' : 'prev'; WDApp.render(); };
    const isLastWeek = state.summaryWeek === D.weekStart(D.addDays(D.today(), -7));
    const isThisWeek = state.summaryWeek === D.weekStart(D.today());

    const copy = async () => {
      const text = message(sum);
      if (receiptEl) WDDom.replay(receiptEl, 'is-printing', 1600);
      if (previewEl && previewEl.isConnected) flyPlane(previewEl);
      try { await navigator.clipboard.writeText(text); WDApp.toast('คัดลอกแล้ว วางในแชตหรืออีเมลได้เลย'); }
      catch (e) {
        const ta = h('textarea', { class: 'visually-hidden' }); ta.value = text; document.body.appendChild(ta);
        ta.select(); document.execCommand('copy'); ta.remove(); WDApp.toast('คัดลอกแล้ว');
      }
    };

    const taskLink = (t) => h('button', { type: 'button', class: 'link-title', text: M.taskLabel(t), onclick: () => WDApp.openTask(t.id) });
    let si = 0;
    const section = (title, count, body) => h('section', { class: 'sum-section', style: '--i:' + (si++) },
      h('h3', { class: 'sum-title' }, title, ' ', h('span', { class: 'num muted', text: '(' + count + ')' })), body);
    const list = (items) => h('ul', { class: 'sum-list' }, items);

    const parts = [];
    if (sum.done.length) parts.push(section('งานที่เสร็จ', sum.done.length, list(sum.done.map((x) => h('li', {},
      taskLink(x.task), h('span', { class: 'muted small num', text: 'เสร็จ ' + D.formatThai(x.task.completedDate) }), WDDom.latenessBadge(x.lateness))))));
    if (sum.inProgress.length) parts.push(section('กำลังทำ', sum.inProgress.length, list(sum.inProgress.map((x) => {
      const p = M.progress(x.task);
      return h('li', {},
        h('div', { class: 'sum-row' }, taskLink(x.task), p.total ? WDDom.progressBar(p.done, p.total) : null,
          x.task.dueDate ? h('span', { class: 'muted small num', text: 'ส่ง ' + D.formatThai(x.task.dueDate) }) : null,
          WDDom.latenessBadge(M.lateness(x.task, sum.end))),
        x.ticked.length ? h('ul', { class: 'sum-subs' }, x.ticked.map((text) => h('li', { text }))) : null);
    }))));
    if (sum.waiting.length) parts.push(section('รอหลังบ้าน', sum.waiting.length, list(sum.waiting.map((x) => h('li', {},
      taskLink(x.task), x.waitingOn ? h('span', { class: 'muted small', text: 'รอ: ' + x.waitingOn }) : null)))));
    if (sum.received.length) parts.push(section('งานใหม่ที่ได้รับ', sum.received.length, list(sum.received.map((t) => h('li', {},
      taskLink(t), h('span', { class: 'muted small num', text: 'ได้รับ ' + D.formatThai(t.receivedDate) + (t.assignedBy ? ' จาก ' + t.assignedBy : '') }))))));
    if (sum.days.length) {
      parts.push(h('section', { class: 'sum-section' },
        h('h3', { class: 'sum-title', text: 'บันทึกรายวัน' }),
        h('div', { class: 'sum-days' }, sum.days.map((day) => h('article', { class: 'sum-day' },
          h('button', { type: 'button', class: 'history-date sum-day-date', text: D.formatThai(day.date, { weekday: true }), onclick: () => WDApp.goToDate(day.date) }),
          h('div', { class: 'sum-day-slots' }, M.SLOTS.map((slot) => {
            const s = day[slot];
            if (S.isEmptyHtml(s.notesHtml) && !s.linked.length) return null;
            return h('div', { class: 'sum-slot' },
              h('p', { class: 'label', text: slot === 'morning' ? 'เช้า' : 'บ่าย' }),
              S.isEmptyHtml(s.notesHtml) ? null : h('div', { class: 'rich', html: S.sanitizeHtml(s.notesHtml) }),
              s.linked.length ? h('p', { class: 'muted small', text: 'งาน: ' + s.linked.map(M.taskLabel).join(', ') }) : null);
          })))))));
    }

    // S1: the week's numbers as a receipt that prints out of the band
    const custom = state.data.settings.customHolidays;
    const written = M.weekWritten(state.data, sum.start, (iso) => !D.isWeekend(iso) && !WDHolidays.forRange(iso, iso, custom)[iso]);
    const ticks = sum.inProgress.reduce((n, x) => n + x.ticked.length, 0) + sum.done.reduce((n, x) => n + M.progress(x.task).done, 0);
    // A: point at a line and the foot of the receipt lists what it counts; B: a "checked" stamp lands on hover
    const footText = sum.done.length ? 'ขอบคุณที่ตั้งใจ' : 'สัปดาห์หน้าสู้ต่อ';
    let footEl = null;
    const tell = (label, names) => ({
      onmouseenter: () => { footEl.textContent = names.length ? label + ': ' + names.join(', ') : 'ยังไม่มี' + label; footEl.classList.add('is-listing'); },
      onmouseleave: () => { footEl.textContent = footText; footEl.classList.remove('is-listing'); },
      onfocus: () => { footEl.textContent = names.length ? label + ': ' + names.join(', ') : 'ยังไม่มี' + label; footEl.classList.add('is-listing'); },
      onblur: () => { footEl.textContent = footText; footEl.classList.remove('is-listing'); },
    });
    const line = (label, n, names, tail) => h('div', Object.assign({ class: 'rc-line', tabindex: '0' }, tell(label, names)),
      h('span', { text: label }), h('b', { class: 'num' }, h('span', { class: 'sum-figure-num', 'data-to': String(n), text: String(n) }), tail || ''));
    receiptEl = h('div', { class: 'receipt is-printing', 'aria-label': 'ตัวเลขของสัปดาห์' },
      h('p', { class: 'rc-head', text: 'ใบสรุปงาน' }),
      h('p', { class: 'rc-sub num', text: D.formatThaiRange(sum.start, sum.end) }),
      line('งานเสร็จ', sum.done.length, sum.done.map((x) => M.taskLabel(x.task))),
      line('กำลังทำ', sum.inProgress.length, sum.inProgress.map((x) => M.taskLabel(x.task))),
      line('รอหลังบ้าน', sum.waiting.length, sum.waiting.map((x) => M.taskLabel(x.task))),
      line('งานใหม่', sum.received.length, sum.received.map((t) => M.taskLabel(t))),
      line('ติ๊กเช็กลิสต์', ticks, sum.inProgress.filter((x) => x.ticked.length).map((x) => M.taskLabel(x.task) + ' ' + x.ticked.length + ' ข้อ')
        .concat(sum.done.filter((x) => M.progress(x.task).done).map((x) => M.taskLabel(x.task) + ' ' + M.progress(x.task).done + ' ข้อ')), ' ข้อ'),
      h('div', Object.assign({ class: 'rc-line', tabindex: '0' }, tell('วันที่จด', written.days.filter((x) => x.written).map((x) => D.formatThai(x.iso, { weekday: true })))),
        h('span', { text: 'จดบันทึก' }), h('b', { class: 'num', text: written.done + '/' + written.total + ' วัน' })),
      sum.hours && sum.hours.totalMins > 0 ? h('div', Object.assign({ class: 'rc-line rc-line-wide', tabindex: '0' },
        tell('ชั่วโมงทำงาน', sum.hours.entries.filter((e) => e.mins > 0).map((e) => D.formatThai(e.date, { weekday: true }) + ' (' + e.checkIn + '–' + e.checkOut + ' · ' + WDInsights.formatDuration(e.mins) + ')'))),
        h('span', { text: 'ชั่วโมงทำงาน' }), h('b', { class: 'num', text: WDInsights.formatDuration(sum.hours.totalMins) })) : null,
      footEl = h('p', { class: 'rc-foot', text: footText }),
      h('span', { class: 'rc-stamp', 'aria-hidden': 'true', text: 'ตรวจแล้ว' }));
    // S3: each task as a bar across the week, under a row of day cells like a calendar;
    // pointing at a day (or clicking it to keep it open) shows what was written that day
    const lanes = W.weekTimeline(state.data, sum.start);
    const tlPop = h('div', { class: 'tl-pop', role: 'region', 'aria-live': 'polite', hidden: true });
    let pinned = null;
    const showDay = (iso, cell) => {
      const day = M.getDay(state.data, iso);
      const slots = M.SLOTS.map((s) => ({ s, lines: S.htmlToText(day[s].notesHtml).split('\n').map((l) => l.trim()).filter(Boolean) })).filter((x) => x.lines.length);
      fill(tlPop,
        h('p', { class: 'tl-pop-date', text: D.formatThai(iso, { weekday: true }) }),
        slots.length ? slots.map((x) => h('div', { class: 'tl-pop-slot' },
          h('span', { class: 'tl-pop-tag is-' + x.s, text: x.s === 'morning' ? 'เช้า' : 'บ่าย' }),
          h('ul', {}, x.lines.map((l) => h('li', { text: l.replace(/^[•☐☑\-]\s*/, '') })))))
          : h('p', { class: 'muted small', text: 'วันนี้ไม่ได้จดบันทึก' }),
        h('button', { type: 'button', class: 'btn btn-small', text: 'ไปที่วันนี้ในปฏิทิน', onclick: () => WDApp.goToDate(iso) }));
      const t = tlPop.parentElement.getBoundingClientRect(), c = cell.getBoundingClientRect();
      tlPop.style.left = Math.max(0, Math.min(t.width - 340, c.left - t.left + c.width / 2 - 170)) + 'px';
      tlPop.style.top = (c.bottom - t.top + 8) + 'px';
      tlPop.style.setProperty('--arrow', (c.left - t.left + c.width / 2 - Math.max(0, Math.min(t.width - 340, c.left - t.left + c.width / 2 - 170))) + 'px');
      tlPop.hidden = false;
      WDDom.replay(tlPop, 'is-popping', 500);
    };
    const hideDay = () => { if (!pinned) tlPop.hidden = true; };
    const dayCell = (iso, letter, i) => {
      const day = M.getDay(state.data, iso);
      const lines = M.SLOTS.reduce((n, s) => n + S.htmlToText(day[s].notesHtml).split('\n').filter((l) => l.trim()).length, 0);
      const cell = h('button', { type: 'button', class: 'tl-day' + (i > 4 ? ' is-weekend' : '') + (lines ? ' has-notes' : ''), 'aria-label': D.formatThai(iso, { weekday: true }) + (lines ? ', จด ' + lines + ' บรรทัด' : ', ไม่ได้จด'),
        onmouseenter: (e) => { if (!pinned) showDay(iso, e.currentTarget); },
        onmouseleave: hideDay,
        onfocus: (e) => { if (!pinned) showDay(iso, e.currentTarget); },
        onblur: hideDay,
        onclick: (e) => {
          const same = pinned === iso;
          tlPop.parentElement.querySelectorAll('.tl-day.is-pinned').forEach((x) => x.classList.remove('is-pinned'));
          pinned = same ? null : iso;
          if (pinned) { e.currentTarget.classList.add('is-pinned'); showDay(iso, e.currentTarget); } else tlPop.hidden = true;
        } },
      h('span', { class: 'tl-day-letter', text: letter }),
      h('b', { class: 'num', text: String(D.parseISO(iso).getDate()) }),
      lines ? h('span', { class: 'tl-day-count num', text: lines + ' บรรทัด' }) : h('span', { class: 'tl-day-count is-empty', text: '–' }));
      return cell;
    };
    const DAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
    const timeline = lanes.length || sum.days.length ? h('section', { class: 'sum-section timeline-section' },
      h('h3', { class: 'sum-title', text: 'เส้นเวลาของงาน' }),
      h('div', { class: 'timeline', role: 'list' },
        h('div', { class: 'tl-row tl-head' }, h('span', { class: 'tl-head-note muted small', text: 'ชี้วันเพื่ออ่านบันทึก' }), DAYS.map((d, i) => dayCell(D.addDays(sum.start, i), d, i))),
        tlPop,
        lanes.map((x, i) => h('div', { class: 'tl-row', role: 'listitem' },
          h('button', { type: 'button', class: 'tl-label', text: M.taskLabel(x.task), title: M.taskLabel(x.task), onclick: () => WDApp.openTask(x.task.id) }),
          h('span', { class: 'tl-bar is-' + x.state + (x.continues ? ' is-continued' : '') + (x.activeToday ? ' is-active' : ''), style: 'grid-column:' + (x.from + 2) + ' / ' + (x.to + 3) + ';--i:' + Math.min(i, 10),
            title: (x.state === 'done' ? 'เสร็จ ' : x.state === 'over' ? 'เลยกำหนด ' : x.activeToday ? 'กำลังดำเนินการถึงวันนี้ ' : 'กำลังทำ ') + M.taskLabel(x.task) }))),
        h('p', { class: 'tl-legend muted small' }, h('i', { class: 'tl-key is-done' }), 'เสร็จ', h('i', { class: 'tl-key is-open' }), 'ยังทำอยู่', h('i', { class: 'tl-key is-over' }), 'เลยกำหนด'))) : null;
    // S4: the week's highlight and next week's plan, and the message they make
    const note = weekNote(sum.start);
    const saveNote = (k, v) => WDApp.mutate((d) => { d.weeks[sum.start] = Object.assign({ highlight: '', next: '' }, d.weeks[sum.start], { [k]: v }); }, { fromWeekNote: true });
    const hlField = h('textarea', { class: 'input week-field', rows: '2', placeholder: 'เรื่องที่ภูมิใจที่สุดของสัปดาห์', 'aria-label': 'ไฮไลต์ของสัปดาห์', value: note.highlight, oninput: (e) => saveNote('highlight', e.target.value) });
    const nextField = h('textarea', { class: 'input week-field', rows: '2', placeholder: 'สัปดาห์หน้าตั้งใจจะทำอะไร', 'aria-label': 'สัปดาห์หน้า', value: note.next, oninput: (e) => saveNote('next', e.target.value) });
    const ideas = [...new Set(sum.days.flatMap((d) => M.SLOTS.flatMap((s) => S.htmlToText(d[s].notesHtml).split('\n'))).map((l) => l.replace(/^[•☐☑\d.\-]+\s*/, '').trim()).filter((l) => l.length > 3))].slice(0, 5);
    previewEl = h('p', { class: 'chat-bubble', text: message(sum) });
    const mode = state.msgMode || 'short';
    const mentor = h('section', { class: 'sum-section mentor no-print' },
      h('h3', { class: 'sum-title', text: 'ส่งพี่เลี้ยง' }),
      h('div', { class: 'mentor-grid' },
        h('div', { class: 'mentor-fields' },
          h('label', { class: 'field' }, h('span', { text: 'ไฮไลต์ของสัปดาห์' }), hlField),
          ideas.length ? h('div', { class: 'idea-chips', 'aria-label': 'หยิบจากบันทึก' }, ideas.map((t) => h('button', { type: 'button', class: 'idea-chip', text: t,
            onclick: (e) => { flyTo(e.currentTarget, hlField, () => { hlField.value = t; saveNote('highlight', t); WDDom.replay(hlField, 'is-filled', 500); }); } }))) : null,
          h('label', { class: 'field' }, h('span', { text: 'สัปดาห์หน้า (จะขึ้นในแถบวันจันทร์)' }), nextField)),
        h('div', { class: 'mentor-preview' },
          h('div', { class: 'view-switch', role: 'group', 'aria-label': 'ความยาวข้อความ' },
            [['short', 'สั้น'], ['long', 'ละเอียด']].map(([id, label]) => h('button', { type: 'button', class: 'view-btn', 'aria-pressed': mode === id ? 'true' : 'false', text: label,
              onclick: () => { state.msgMode = id; typeOut(previewEl, message(sum)); [...e_switch().querySelectorAll('.view-btn')].forEach((b) => b.setAttribute('aria-pressed', b.textContent === label ? 'true' : 'false')); } }))),
          previewEl,
          h('button', { type: 'button', class: 'btn btn-primary', text: 'คัดลอกข้อความนี้', onclick: copy }))));
    const e_switch = () => mentor.querySelector('.mentor-preview .view-switch');
    // S5: work hours summary for advisor / HR submission (weekly timesheet + cumulative total + CSV export)
    const intern = state.data.settings.internship || {};
    const allHrs = WDInsights.totalInternshipHours(state.data, intern.start, intern.end);
    const weekHrs = sum.hours || WDInsights.weekHours(state.data, sum.start);
    const downloadCsv = () => {
      const csv = WDInsights.hoursToCsv(state.data, intern.start, intern.end);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'work-hours-' + D.today() + '.csv';
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      WDApp.toast('ดาวน์โหลดไฟล์ตารางเวลา (CSV) แล้ว');
    };
    const copyHours = async () => {
      const lines = [
        'สรุปชั่วโมงฝึกงาน สัปดาห์ ' + D.formatThaiRange(sum.start, sum.end),
        ...weekHrs.entries.map((e) => '• ' + D.formatThai(e.date, { weekday: true }) + ': ' + (e.checkIn || '-') + ' – ' + (e.checkOut || '-') + ' (พัก ' + e.breakMins + ' น.) = ' + WDInsights.formatDuration(e.mins)),
        'รวมสัปดาห์นี้: ' + WDInsights.formatDuration(weekHrs.totalMins) + ' (' + weekHrs.daysLogged + ' วัน)',
        'สะสมทั้งหมด: ' + WDInsights.formatDuration(allHrs.totalMins) + (allHrs.targetHours > 0 ? ' / ' + allHrs.targetHours + ' ชม. (' + Math.round(allHrs.pct) + '%)' : ' (' + allHrs.daysLogged + ' วัน)'),
      ].join('\n');
      try { await navigator.clipboard.writeText(lines); WDApp.toast('คัดลอกสรุปชั่วโมงฝึกงานแล้ว'); } catch (e) { WDApp.toast('คัดลอกไม่สำเร็จ'); }
    };
    const hoursSection = (weekHrs.entries.length || allHrs.totalMins > 0 || allHrs.targetHours > 0)
      ? h('section', { class: 'sum-section hours-section', style: '--i:' + (si++) },
        h('div', { class: 'hours-head' },
          h('h3', { class: 'sum-title', text: 'ชั่วโมงฝึกงาน (ส่งอาจารย์ / HR)' }),
          h('div', { class: 'row-actions no-print', style: 'margin-top:0' },
            h('button', { type: 'button', class: 'btn btn-small', text: 'คัดลอกสรุปชั่วโมง', onclick: copyHours }),
            allHrs.entries.length ? h('button', { type: 'button', class: 'btn btn-small btn-primary', text: 'ส่งออกใบลงเวลา CSV', onclick: downloadCsv }) : null)),
        h('div', { class: 'hours-kpis' },
          h('div', { class: 'hours-kpi' },
            h('span', { class: 'muted small', text: 'สัปดาห์นี้' }),
            h('b', { class: 'num', text: WDInsights.formatDuration(weekHrs.totalMins) }),
            h('span', { class: 'muted small num', text: weekHrs.daysLogged + ' วันทำงาน' })),
          h('div', { class: 'hours-kpi' },
            h('span', { class: 'muted small', text: allHrs.targetHours > 0 ? 'สะสมเทียบเป้าหมาย' : 'สะสมทั้งหมด' }),
            h('b', { class: 'num', text: allHrs.targetHours > 0 ? WDInsights.formatHoursDec(allHrs.totalMins) + ' / ' + allHrs.targetHours + ' ชม.' : WDInsights.formatDuration(allHrs.totalMins) }),
            allHrs.targetHours > 0
              ? h('span', { class: 'hours-meter' },
                h('span', { class: 'progress-track' }, h('span', { class: 'progress-fill', style: 'transform:scaleX(' + (allHrs.pct / 100).toFixed(3) + ')' })),
                h('span', { class: 'num small', text: Math.round(allHrs.pct) + '%' }))
              : h('span', { class: 'muted small num', text: allHrs.daysLogged + ' วันทั้งหมด' }))),
        weekHrs.entries.length ? h('div', { class: 'table-wrap' },
          h('table', { class: 'table hours-table' },
            h('thead', {}, h('tr', {}, ['วันที่', 'เข้างาน', 'ออกงาน', 'พัก', 'รวม'].map((t) => h('th', { scope: 'col', text: t })))),
            h('tbody', {}, weekHrs.entries.map((e) => h('tr', {},
              h('td', { class: 'num' }, h('button', { type: 'button', class: 'history-date', text: D.formatThai(e.date, { weekday: true }), onclick: () => WDApp.goToDate(e.date) })),
              h('td', { class: 'num', text: e.checkIn || '–' }),
              h('td', { class: 'num', text: e.checkOut || '–' }),
              h('td', { class: 'num muted', text: e.breakMins + ' น.' }),
              h('td', { class: 'num' }, h('strong', { text: WDInsights.formatDuration(e.mins) })))))))
          : h('p', { class: 'muted small', text: 'สัปดาห์นี้ยังไม่ได้ลงเวลาเข้า-ออกงาน (ลงเวลาได้ที่หน้าปฏิทินในแต่ละวัน)' }))
      : null;

    const sheet = h('section', { class: 'sheet summary-sheet' + (flipDir ? ' is-flipping' : ''), dataset: flipDir ? { dir: flipDir } : {} },
      h('div', { class: 'sum-band' },
        h('div', { class: 'sum-band-text' },
          h('p', { class: 'sum-when', text: isLastWeek ? 'สัปดาห์ที่แล้ว' : isThisWeek ? 'สัปดาห์นี้' : 'สถานะงานนับ ณ วันอาทิตย์ของสัปดาห์นั้น' }),
          h('h2', { class: 'sum-heading' }, 'สรุปสัปดาห์ ', h('span', { class: 'num', text: D.formatThaiRange(sum.start, sum.end) }))),
        receiptEl),
      h('div', { class: 'sheet-head sum-head no-print' },
        h('div', { class: 'cal-nav no-print' },
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => go(-1) }),
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => go(1) }),
          h('button', { type: 'button', class: 'btn', text: 'คัดลอกเป็นข้อความ', onclick: copy }),
          h('button', { type: 'button', class: 'btn btn-primary', text: 'ส่งออก PDF', title: 'เลือก "บันทึกเป็น PDF" ในหน้าต่างพิมพ์', onclick: () => exportPdf(sum) }))),
      h('p', { class: 'print-only print-foot', text: 'พิมพ์จากบันทึกฝึกงาน เมื่อ ' + D.formatThai(D.today()) }),
      parts.length || hoursSection ? [mentor, timeline, hoursSection, parts] : WDDom.paperWord('ว่าง', 'สัปดาห์นี้ยังไม่มีบันทึกหรืองาน ลองเลือกสัปดาห์อื่น หรือไปจดบันทึกที่หน้าปฏิทิน',
        h('button', { type: 'button', class: 'btn', text: 'ไปหน้าปฏิทิน', onclick: () => WDApp.goToDate(sum.start) })));
    fill(main, sheet);
    // add one-click copy button on read-only code blocks in weekly summary
    sheet.querySelectorAll('.rich pre').forEach((pre) => {
      const btn = h('button', { type: 'button', class: 'pre-copy no-print', text: 'คัดลอก', onclick: async () => {
        try { await navigator.clipboard.writeText(pre.querySelector('code') ? pre.querySelector('code').textContent : pre.textContent); WDApp.toast('คัดลอกโค้ดแล้ว'); } catch (e) {}
      } });
      pre.appendChild(btn);
    });
    flipDir = null;
    reels(main);
    reveal(sheet);
    // like the week box: the receipt leans toward the pointer, and swings like paper hung at the top when the pointer sweeps across
    WDDom.tilt(main, '.receipt', 12);
    if (receiptEl && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let settle = null;
      receiptEl.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const sway = Math.max(-7, Math.min(7, -e.movementX * 0.5));
        receiptEl.style.setProperty('--sway', sway.toFixed(2) + 'deg');
        clearTimeout(settle);
        settle = setTimeout(() => receiptEl.style.setProperty('--sway', '0deg'), 90);
      });
      receiptEl.addEventListener('pointerleave', () => { clearTimeout(settle); receiptEl.style.setProperty('--sway', '0deg'); });
    }
  }

  // the print dialog names the PDF after the week, then the tab title goes back
  function exportPdf(sum) {
    const was = document.title;
    document.title = 'สรุปงาน ' + D.formatThaiRange(sum.start, sum.end);
    const back = () => { document.title = was; window.removeEventListener('afterprint', back); };
    window.addEventListener('afterprint', back);
    window.print();
    setTimeout(back, 1000);
  }

  // M7: each receipt number rolls into place like a slot-machine reel, digit by digit
  function reels(root) {
    root.querySelectorAll('.receipt .sum-figure-num[data-to]').forEach((el, i) => {
      const to = String(Number(el.dataset.to));
      if (calm()) { el.textContent = to; return; }
      el.textContent = '';
      el.classList.add('is-reel');
      el.setAttribute('aria-label', to);
      [...to].forEach((ch, j) => {
        const win = document.createElement('span');
        win.className = 'reel';
        win.setAttribute('aria-hidden', 'true');
        const strip = document.createElement('span');
        strip.className = 'reel-strip';
        strip.style.setProperty('--to', String(10 + Number(ch)));
        strip.style.setProperty('--delay', (250 + i * 90 + j * 70) + 'ms');
        strip.textContent = '01234567890123456789';
        win.appendChild(strip);
        el.appendChild(win);
      });
    });
  }

  // M3: sections rise into place as they scroll into view
  function reveal(sheet) {
    if (calm() || typeof IntersectionObserver !== 'function') return;
    sheet.classList.add('js-reveal');
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
    }, { rootMargin: '0px 0px -8% 0px' });
    sheet.querySelectorAll('.sum-section').forEach((sec) => io.observe(sec));
  }

  // M4: the bubble shows "typing" dots, then the message runs out line by line
  let typing = null, typingDelay = null;
  function typeOut(el, text) {
    clearTimeout(typingDelay);
    clearInterval(typing);
    if (calm()) { el.textContent = text; return; }
    el.textContent = '';
    el.classList.add('is-typing');
    const dots = document.createElement('span');
    dots.className = 'typing-dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    el.appendChild(dots);
    typingDelay = setTimeout(() => {
      el.classList.remove('is-typing');
      el.textContent = '';
      const step = Math.max(6, Math.ceil(text.length / 40));
      let n = 0;
      typing = setInterval(() => {
        n = Math.min(text.length, n + step);
        el.textContent = text.slice(0, n);
        if (n >= text.length) clearInterval(typing);
      }, 16);
    }, 520);
  }

  // M5: a copy of the bubble folds into a paper plane and flies off
  function flyPlane(from) {
    if (calm()) return;
    const r = from.getBoundingClientRect();
    const p = document.createElement('div');
    p.className = 'plane';
    p.setAttribute('aria-hidden', 'true');
    p.style.left = r.left + 'px'; p.style.top = r.top + 'px'; p.style.width = r.width + 'px'; p.style.height = Math.min(r.height, 220) + 'px';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 1100);
  }

  // M6: a clone of the chip flies into the field, then the field takes its text
  function flyTo(chip, field, done) {
    if (calm()) { done(); return; }
    const a = chip.getBoundingClientRect(), b = field.getBoundingClientRect();
    const c = chip.cloneNode(true);
    c.classList.add('chip-flying');
    c.setAttribute('aria-hidden', 'true');
    c.style.left = a.left + 'px'; c.style.top = a.top + 'px'; c.style.width = a.width + 'px';
    c.style.setProperty('--dx', (b.left + 12 - a.left) + 'px');
    c.style.setProperty('--dy', (b.top + 10 - a.top) + 'px');
    document.body.appendChild(c);
    chip.classList.add('is-sent');
    setTimeout(() => { c.remove(); chip.classList.remove('is-sent'); done(); }, 520);
  }

  // the counts run up from zero once when the summary opens
  function countUp(root) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelectorAll('.sum-figure-num[data-to]').forEach((el, i) => {
      const to = Number(el.dataset.to);
      if (!to) return;
      const start = performance.now() + 120 + i * 70, dur = 520 + Math.min(to, 20) * 20;
      el.textContent = '0';
      const step = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / dur));
        el.textContent = String(Math.round(to * (1 - Math.pow(1 - t, 3))));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      // if frames are paused (tab in the background) the true value still lands
      setTimeout(() => { el.textContent = String(to); }, start - performance.now() + dur + 200);
    });
  }

  return { render };
})();
