// WDSummaryView — the Monday report: last week's work, ready to read out, copy or print.
const WDSummaryView = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel, W = WDSummary, S = WDSanitize;

  function render(main) {
    const { state } = WDApp;
    const sum = W.buildWeek(state.data, state.summaryWeek);
    const go = (n) => { state.summaryWeek = D.addDays(state.summaryWeek, n * 7); WDApp.render(); };
    const isLastWeek = state.summaryWeek === D.weekStart(D.addDays(D.today(), -7));
    const isThisWeek = state.summaryWeek === D.weekStart(D.today());

    const copy = async () => {
      const text = W.toText(sum);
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

    const figure = (n, label) => h('div', { class: 'sum-figure' }, h('span', { class: 'sum-figure-num num', 'data-to': String(n), text: String(n) }), h('span', { class: 'sum-figure-label', text: label }));
    fill(main, h('section', { class: 'sheet summary-sheet' },
      h('div', { class: 'sum-band' },
        h('div', { class: 'sum-band-text' },
          h('p', { class: 'sum-when', text: isLastWeek ? 'สัปดาห์ที่แล้ว' : isThisWeek ? 'สัปดาห์นี้' : 'สถานะงานนับ ณ วันอาทิตย์ของสัปดาห์นั้น' }),
          h('h2', { class: 'sum-heading' }, 'สรุปสัปดาห์ ', h('span', { class: 'num', text: D.formatThaiRange(sum.start, sum.end) }))),
        h('div', { class: 'sum-figures' },
          figure(sum.done.length, 'เสร็จ'), figure(sum.inProgress.length, 'กำลังทำ'),
          figure(sum.waiting.length, 'รอหลังบ้าน'), figure(sum.received.length, 'งานใหม่'))),
      h('div', { class: 'sheet-head sum-head no-print' },
        h('div', { class: 'cal-nav no-print' },
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => go(-1) }),
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'สัปดาห์ถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => go(1) }),
          h('button', { type: 'button', class: 'btn', text: 'คัดลอกเป็นข้อความ', onclick: copy }),
          h('button', { type: 'button', class: 'btn btn-primary', text: 'ส่งออก PDF', title: 'เลือก "บันทึกเป็น PDF" ในหน้าต่างพิมพ์', onclick: () => exportPdf(sum) }))),
      h('p', { class: 'print-only print-foot', text: 'พิมพ์จากบันทึกฝึกงาน เมื่อ ' + D.formatThai(D.today()) }),
      parts.length ? parts : WDDom.paperWord('ว่าง', 'สัปดาห์นี้ยังไม่มีบันทึกหรืองาน ลองเลือกสัปดาห์อื่น หรือไปจดบันทึกที่หน้าปฏิทิน',
        h('button', { type: 'button', class: 'btn', text: 'ไปหน้าปฏิทิน', onclick: () => WDApp.goToDate(sum.start) }))));
    countUp(main);
    WDDom.tilt(main, '.sum-figure', 10);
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
