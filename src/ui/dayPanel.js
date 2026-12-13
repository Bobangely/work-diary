// WDDayPanel — the diary for one date: morning and afternoon, received tasks, notes, linked tasks.
const WDDayPanel = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel;
  let current = null; // { date, el, slots: { morning: {editor, receivedEl, linkedEl}, afternoon: {...} } }
  const prompts = {}; // taskId -> true while asking "mark the whole task done?"

  function render(el, opts = {}) {
    const { state } = WDApp;
    const date = state.selectedDate;
    const fresh = !current || current.date !== date || current.el !== el || !el.firstChild;
    if (fresh) build(el, date);
    else if (opts.fromEditor) return; // typing in a note: leave the rest of the panel alone
    else if (opts.fromTimecard) { renderTimecard(); return; }
    else {
      for (const slot of M.SLOTS) {
        const s = current.slots[slot];
        if (opts.external || !s.editor.hasFocus()) s.editor.setHtml(M.getDay(state.data, date)[slot].notesHtml);
      }
      renderTimecard();
    }
    for (const slot of M.SLOTS) {
      renderReceived(slot);
      renderLinked(slot);
    }
    renderEvening();
  }

  const CLOCK_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  function nowHHMM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function renderTimecard() {
    if (!current || !current.timeEl) return;
    const { state } = WDApp;
    const date = current.date;
    const day = M.getDay(state.data, date);
    const defBreak = Number((state.data.settings.internship && state.data.settings.internship.defaultBreakMins) ?? 60);
    const hrs = day.hours || M.emptyHours(defBreak);
    const mins = WDInsights.dayMinutes({ hours: hrs });
    const hasAny = !!(hrs.checkIn || hrs.checkOut);
    const setH = (patch, msg) => {
      WDApp.mutate((d) => {
        const dd = M.ensureDay(d, date);
        dd.hours = M.normalizeHours(Object.assign({}, dd.hours || M.emptyHours(defBreak), patch), defBreak);
      }, { fromTimecard: true });
      if (msg) WDApp.toast(msg);
    };
    const pillText = mins > 0 ? WDInsights.formatDuration(mins)
      : (hrs.checkIn && !hrs.checkOut) ? 'เข้างานแล้ว…'
        : (hrs.checkIn && hrs.checkOut && mins === 0) ? '0 ชม. (ตรวจเวลาออก)'
          : 'ยังไม่ลงเวลา';
    const pillCls = 'timecard-total num' + (mins > 0 ? ' is-done' : hrs.checkIn ? ' is-running' : '');
    const inInput = h('input', { type: 'time', class: 'timecard-input num', value: hrs.checkIn, 'aria-label': 'เวลาเข้างาน',
      onchange: (e) => setH({ checkIn: e.target.value }) });
    const outInput = h('input', { type: 'time', class: 'timecard-input num', value: hrs.checkOut, 'aria-label': 'เวลาออกงาน',
      onchange: (e) => setH({ checkOut: e.target.value }) });
    const brkInput = h('input', { type: 'number', class: 'timecard-break num', min: '0', max: '360', step: '15', value: String(hrs.breakMins ?? defBreak), 'aria-label': 'เวลาพัก (นาที)',
      onchange: (e) => setH({ breakMins: Math.max(0, Math.min(360, Number(e.target.value) || 0)) }) });
    fill(current.timeEl, h('section', { class: 'timecard', 'aria-label': 'บันทึกเวลาเข้า-ออกงาน' },
      h('div', { class: 'timecard-head' },
        h('span', { class: 'timecard-title' }, h('span', { class: 'timecard-icon', html: CLOCK_ICON }), 'เวลาทำงาน'),
        h('span', { class: pillCls, text: pillText }),
        h('div', { class: 'timecard-punch' },
          h('button', { type: 'button', class: 'btn btn-small' + (!hrs.checkIn ? ' btn-primary' : ''), text: 'ตอกเข้าตอนนี้',
            onclick: () => { const t = nowHHMM(); WDSound.play('stamp'); setH({ checkIn: t }, 'ลงเวลาเข้างาน ' + t + ' แล้ว'); } }),
          h('button', { type: 'button', class: 'btn btn-small' + (hrs.checkIn && !hrs.checkOut ? ' btn-primary' : ''), text: 'ตอกออกตอนนี้',
            onclick: () => { const t = nowHHMM(); WDSound.play('stamp'); setH({ checkOut: t }, 'ลงเวลาออกงาน ' + t + ' แล้ว'); } }),
          hasAny ? h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'ล้าง', 'aria-label': 'ล้างเวลาทำงานวันนี้',
            onclick: () => setH({ checkIn: '', checkOut: '' }, 'ล้างเวลาทำงานแล้ว') }) : null)),
      h('div', { class: 'timecard-fields' },
        h('label', { class: 'tc-field' }, h('span', { text: 'เข้า' }), inInput),
        h('label', { class: 'tc-field' }, h('span', { text: 'ออก' }), outInput),
        h('label', { class: 'tc-field' }, h('span', { text: 'พัก (นาที)' }), brkInput))));
  }

  // after five on a working day with an empty afternoon: a card offers today's open tasks to drop in as lines
  let eveFor = null;
  function renderEvening() {
    const date = current.date;
    const keep = eveFor === date && current.eveEl.firstChild;
    if (keep) return;
    const card = WDExtras.eveningCard(date, (t) => {
      WDApp.mutate((d) => {
        const s = M.ensureDay(d, date).afternoon;
        const li = '<li>' + WDSanitize.escapeText(M.taskLabel(t)) + '</li>';
        s.notesHtml = /<\/ul>$/.test(s.notesHtml) ? s.notesHtml.replace(/<\/ul>$/, li + '</ul>') : s.notesHtml + '<ul>' + li + '</ul>';
        M.linkTask(d, date, 'afternoon', t.id);
      });
      WDApp.toast('ใส่ "' + M.taskLabel(t) + '" ลงช่วงบ่ายแล้ว');
    });
    eveFor = card ? date : null;
    fill(current.eveEl, card);
  }

  function build(el, date) {
    const { state } = WDApp;
    const hol = WDHolidays.forRange(date, date, state.data.settings.customHolidays)[date];
    const prev = current && current.el === el ? current.date : null;
    current = { date, el, slots: {} };
    const dd = D.parseISO(date);
    const stampEl = h('div', { class: 'date-stamp', 'aria-hidden': 'true' },
      h('span', { class: 'date-stamp-drum' }),
      h('span', { class: 'date-stamp-num num', text: String(dd.getDate()) }));
    // Tear-off calendar page animation when switching days
    if (prev && prev !== date && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const prevDd = D.parseISO(prev);
      const tear = h('span', { class: 'date-stamp-tear', 'aria-hidden': 'true' },
        h('span', { class: 'date-stamp-drum' }),
        h('span', { class: 'date-stamp-num num', text: String(prevDd.getDate()) }));
      stampEl.appendChild(tear);
      setTimeout(() => tear.remove(), 520);
      WDSound.play('tear');
    }
    const dayMood = M.getDay(state.data, date).mood || '';
    const moodStrip = h('div', { class: 'mood-strip', role: 'group', 'aria-label': 'ตราปั๊มอารมณ์ประจำวัน' },
      WDDom.MOOD_LIST.map((m) => h('button', {
        type: 'button', class: 'mood-btn', style: '--mc:' + m.color,
        'aria-pressed': dayMood === m.id ? 'true' : 'false',
        onclick: (e) => {
          const curM = M.getDay(state.data, date).mood || '';
          const nextM = curM === m.id ? '' : m.id;
          const btn = e.currentTarget;
          if (nextM) { WDDom.replay(btn, 'is-slamming', 420); WDSound.play('stamp'); }
          WDApp.mutate((d) => { M.ensureDay(d, date).mood = nextM; });
          moodStrip.querySelectorAll('.mood-btn').forEach((b, idx) => b.setAttribute('aria-pressed', WDDom.MOOD_LIST[idx].id === nextM ? 'true' : 'false'));
        },
      }, h('span', { html: m.svg }), m.label)));
    const head = h('div', { class: 'sheet-head day-head' },
      stampEl,
      h('div', { class: 'day-head-text' },
        h('h2', { class: 'day-title', text: D.formatThai(date, { long: true, weekday: true }) }),
        hol ? h('p', { class: 'day-hol', text: hol }) : null,
        date === D.today() ? h('p', { class: 'muted small', text: 'วันนี้' }) : null,
        moodStrip),
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'วันก่อนหน้า', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => WDApp.goToDate(D.addDays(date, -1)) }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'วันถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => WDApp.goToDate(D.addDays(date, 1)) })));
    current.timeEl = h('div', { class: 'timecard-slot' });
    current.eveEl = h('div', { class: 'evening-slot' });
    clear(el).append(head, current.timeEl, current.eveEl);
    renderTimecard();
    for (const slot of M.SLOTS) el.appendChild(buildSlot(date, slot));
    if (prev && prev !== date) { el.dataset.dir = date > prev ? 'next' : 'prev'; WDDom.replay(el, 'is-paging'); }
  }

  function buildSlot(date, slot) {
    const { state } = WDApp;
    const receivedEl = h('div', { class: 'received' });
    const linkedEl = h('div', { class: 'linked' });
    const notesHost = h('div', { class: 'notes' });
    const editor = WDEditor.create(notesHost, {
      html: M.getDay(state.data, date)[slot].notesHtml,
      label: 'จดบันทึก' + M.SLOT_LABEL[slot],
      templates: true,
      focusPaper: true,
      focusTitle: D.formatThai(date, { long: true, weekday: true }) + ' · ' + M.SLOT_LABEL[slot],
      placeholder: 'พิมพ์ได้เลย เช่น - แก้บั๊กหน้า login หรือ `code`',
      onChange: (html) => WDApp.mutate((d) => { M.ensureDay(d, date)[slot].notesHtml = html; }, { fromEditor: true }),
    });
    current.slots[slot] = { editor, receivedEl, linkedEl };
    return h('section', { class: 'slot', 'aria-labelledby': 'slot-' + slot },
      h('h3', { class: 'slot-title slot-' + slot, id: 'slot-' + slot }, h('span', { text: M.SLOT_LABEL[slot] })),
      h('div', { class: 'slot-part' }, h('p', { class: 'label', text: 'ได้รับงาน' }), receivedEl),
      h('div', { class: 'slot-part' }, h('p', { class: 'label', text: 'จดบันทึก' }), notesHost),
      h('div', { class: 'slot-part' }, h('p', { class: 'label', text: 'งานที่เกี่ยวข้อง' }), linkedEl));
  }

  // ---- received tasks + quick add
  function renderReceived(slot) {
    const { state } = WDApp;
    const date = current.date;
    const box = current.slots[slot].receivedEl;
    const cards = M.receivedOn(state.data, date, slot).map((t) => linkedBlock(t, date, slot, true));
    const formId = 'add-' + slot;
    const form = h('form', { class: 'quick-add', id: formId, hidden: true, onsubmit: (e) => {
      e.preventDefault();
      const f = e.target;
      if (!f.title.value.trim()) { f.title.focus(); return; }
      WDApp.mutate((d) => {
        M.createTask(d, { title: f.title.value, dueDate: f.due.value || null, receivedDate: date, receivedSlot: slot });
      });
      WDApp.toast('เพิ่มงานแล้ว');
    } },
    h('label', { class: 'field field-wide' }, h('span', { text: 'ชื่องาน (ใส่ชื่อแอปหรือเว็บไว้ในชื่อได้เลย)' }), h('input', { name: 'title', required: true, autocomplete: 'off', placeholder: 'เช่น shopapp แก้บัคหน้า login' })),
    h('div', { class: 'field' }, h('span', { text: 'กำหนดส่ง (เว้นว่างได้)' }), WDDatePicker.field({ name: 'due', label: 'กำหนดส่ง' })),
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'btn btn-primary', text: 'เพิ่มงาน' }),
      h('button', { type: 'button', class: 'btn btn-quiet', text: 'ยกเลิก', onclick: () => { form.hidden = true; toggle.hidden = false; } })));
    const toggle = h('button', { type: 'button', class: 'btn btn-quiet btn-add', text: '+ เพิ่มงานใหม่', 'aria-controls': formId,
      onclick: () => { form.hidden = false; toggle.hidden = true; form.title.focus(); } });
    fill(box, cards.length ? h('div', { class: 'linked' }, cards) : null, toggle, form);
  }

  // ---- linked tasks with subtasks
  function renderLinked(slot) {
    const { state } = WDApp;
    const date = current.date;
    const box = current.slots[slot].linkedEl;
    const linked = M.linkedTasks(state.data, date, slot);
    const blocks = linked.filter((t) => !(t.receivedDate === date && t.receivedSlot === slot)).map((t) => linkedBlock(t, date, slot));
    const candidates = state.data.tasks.filter((t) => t.status !== 'done' && !linked.includes(t))
      .sort((a, b) => M.taskLabel(a).localeCompare(M.taskLabel(b), 'th'));
    const picker = h('select', { class: 'select', 'aria-label': 'แนบงานจากตาราง', onchange: (e) => {
      const id = e.target.value;
      if (id) WDApp.mutate((d) => M.linkTask(d, date, slot, id));
    } },
    h('option', { value: '', text: candidates.length ? '+ แนบงานจากตาราง…' : 'ไม่มีงานที่ยังไม่เสร็จให้แนบ' }),
    candidates.map((t) => h('option', { value: t.id, text: M.taskLabel(t) })));
    if (!candidates.length) picker.disabled = true;
    fill(box, blocks, picker);
  }

  // the task's own details, written and ticked right here: the same text the task table shows
  function taskNotes(t, card) {
    const host = h('div', { class: 'task-notes' });
    WDEditor.create(host, {
      html: t.detailHtml, label: 'รายละเอียดของ ' + M.taskLabel(t),
      placeholder: 'เขียนรายละเอียดงานนี้ กดปุ่ม ☐ ที่บรรทัดไหน บรรทัดนั้นจะกลายเป็นข้อให้ติ๊ก',
      onChange: (html) => {
        let res;
        WDApp.mutate((d) => { res = M.setDetail(M.findTask(d, t.id), html, current.date); }, { fromEditor: true });
        const task = M.findTask(WDApp.state.data, t.id);
        WDDom.setProgress(card, M.progress(task));
        if (res.autoStarted) WDApp.toast('ติ๊กข้อแรกแล้ว เปลี่ยนสถานะเป็น "กำลังทำ"');
        if (res.allDone) { prompts[t.id] = true; WDApp.render(); }
      },
    });
    return host;
  }

  function linkedBlock(t, date, slot, received) {
    const p = M.progress(t);
    const done = t.status === 'done';
    const markDone = () => {
      delete prompts[t.id];
      WDDom.celebrate(card);
      WDApp.mutate((d) => M.setStatus(M.findTask(d, t.id), 'done', date));
      WDApp.toast('บันทึกว่างานเสร็จแล้ว');
    };
    const ask = prompts[t.id] && !done ? h('div', { class: 'inline-ask', role: 'group', 'aria-label': 'ยืนยันงานเสร็จ' },
      h('span', { text: 'ติ๊กครบทุกข้อแล้ว ทำเครื่องหมายว่าเสร็จทั้งงาน?' }),
      h('button', { type: 'button', class: 'btn btn-primary', text: 'เสร็จทั้งงาน', onclick: markDone }),
      h('button', { type: 'button', class: 'btn btn-quiet', text: 'ยังก่อน', onclick: () => { delete prompts[t.id]; WDApp.render(); } })) : null;
    const card = h('article', { class: 'linked-task' + (done ? ' is-done' : '') + (received ? ' is-received' : '') },
      h('div', { class: 'linked-head' },
        h('button', { type: 'button', class: 'link-title', text: M.taskLabel(t), draggable: 'true', title: 'ลากไปวางบนวันในปฏิทินเพื่อเปลี่ยนวันส่ง',
          ondragstart: (e) => WDCalendarView.dragTask(e, t.id), onclick: () => WDApp.openTask(t.id) }),
        WDDom.statusTag(t.status),
        WDExtras.dueTag(t),
        // a task received here is deleted for good (it only lives here); one just attached is only taken off this day
        received ? h('button', { type: 'button', class: 'row-del linked-del', 'aria-label': 'ลบงาน ' + M.taskLabel(t), title: 'ลบงานนี้',
          onclick: () => {
            const go = () => {
              if (WDApp.state.openTaskId === t.id) WDApp.state.openTaskId = null;
              delete prompts[t.id];
              WDApp.undoable('ลบงาน "' + M.taskLabel(t) + '" แล้ว', (d) => M.deleteTask(d, t.id));
            };
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { card.classList.add('is-leaving'); setTimeout(go, 260); } else go();
          } }, h('span', { 'aria-hidden': 'true', text: '×' }))
          : h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'เอางาน ' + M.taskLabel(t) + ' ออกจากวันนี้', text: '×',
          onclick: () => WDApp.undoable('เอางานออกจากวันนี้แล้ว', (d) => M.unlinkTask(d, date, slot, t.id)) })),
      WDDom.progressBar(p.done, p.total));
    card.append(taskNotes(t, card));
    if (ask) card.append(ask);
    if (!done && !ask) card.append(h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'เสร็จทั้งงานวันนี้', onclick: markDone }));
    if (done) card.append(h('p', { class: 'muted small', text: 'เสร็จเมื่อ ' + D.formatThai(t.completedDate) }));
    return card;
  }

  return { render };
})();
