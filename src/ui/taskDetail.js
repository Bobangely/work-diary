// WDTaskDetail — one task, every field editable in place: the details with their checklist, dates, status, history.
const WDTaskDetail = (() => {
  const { h, fill } = WDDom;
  const D = WDDates, M = WDModel;
  let cur = null; // { id, el, historyEl, metaEl, progressEl, editor }

  function render(el, opts = {}) {
    const { state } = WDApp;
    const t = state.openTaskId && M.findTask(state.data, state.openTaskId);
    if (!t) { cur = null; fill(el); return; }
    const focusedInside = el.contains(document.activeElement) && document.activeElement !== document.body;
    if (!cur || cur.id !== t.id || cur.el !== el || !el.firstChild) build(el, t);
    else if (opts.external || (!opts.fromDetail && !focusedInside)) build(el, t);
    renderMeta(t);
    renderHistory(t);
  }

  const edit = (id, patch) => WDApp.mutate((d) => M.updateTask(d, id, patch, D.today()), { fromDetail: true });
  const close = () => { WDApp.state.openTaskId = null; WDApp.render(); };

  function build(el, t) {
    const { state } = WDApp;
    cur = { id: t.id, el };
    const field = (label, input, extra) => h('label', { class: 'field' + (extra ? ' ' + extra : '') }, h('span', { text: label }), input);
    const box = (label, input, extra) => h('div', { class: 'field' + (extra ? ' ' + extra : '') }, h('span', { text: label }), input);
    const text = (id, key, attrs = {}) => h('input', Object.assign({ id, value: t[key] || '', autocomplete: 'off',
      oninput: (e) => edit(t.id, { [key]: e.target.value }) }, attrs));

    const notesHost = h('div', { class: 'notes' });
    cur.progressEl = h('div', { class: 'detail-progress' }, WDDom.progressBar(M.progress(t).done, M.progress(t).total));
    cur.askEl = h('div', { class: 'detail-ask' });
    const showAllDoneAsk = () => {
      fill(cur.askEl, h('div', { class: 'inline-ask', role: 'group', 'aria-label': 'ยืนยันงานเสร็จ' },
        h('span', { text: 'ติ๊กครบทุกข้อแล้ว ทำเครื่องหมายว่าเสร็จทั้งงาน?' }),
        h('button', { type: 'button', class: 'btn btn-primary', text: 'เสร็จทั้งงาน', onclick: () => {
          fill(cur.askEl);
          WDDom.celebrate(cur.el);
          WDApp.mutate((d) => M.setStatus(M.findTask(d, t.id), 'done', D.today()));
          WDApp.toast('บันทึกว่างานเสร็จแล้ว');
        } }),
        h('button', { type: 'button', class: 'btn btn-quiet', text: 'ยังก่อน', onclick: () => fill(cur.askEl) })));
    };
    cur.editor = WDEditor.create(notesHost, {
      html: t.detailHtml, label: 'รายละเอียดงาน',
      placeholder: 'เขียนเป็นข้อ ๆ แล้วกดปุ่ม ☐ ที่บรรทัดไหน บรรทัดนั้นจะเป็นข้อให้ติ๊ก หลอดด้านบนจะเดินตาม',
      onChange: (html) => {
        let res;
        WDApp.mutate((d) => { res = M.setDetail(M.findTask(d, t.id), html, D.today()); }, { fromDetail: true });
        WDDom.setProgress(cur.progressEl, M.progress(M.findTask(state.data, t.id)));
        if (res.autoStarted) { WDApp.toast('ติ๊กข้อแรกแล้ว เปลี่ยนสถานะเป็น "กำลังทำ"'); renderMeta(M.findTask(state.data, t.id)); }
        if (res.allDone) showAllDoneAsk();
        else if (cur.askEl.firstChild) fill(cur.askEl);
      },
    });
    cur.metaEl = h('div', { class: 'detail-meta' });
    cur.historyEl = h('div', { class: 'history' });

    fill(el,
      h('div', { class: 'sheet-head detail-head' },
        h('h2', { text: 'รายละเอียดงาน' }),
        h('button', { type: 'button', class: 'close-btn', 'aria-label': 'ปิดรายละเอียด', onclick: close,
          html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg><span class="close-label">ปิด</span>' })),
      h('div', { class: 'detail-grid' },
        field('ชื่องาน (ใส่ชื่อแอปหรือเว็บไว้ในชื่อได้เลย)', text('f-title', 'title', { placeholder: 'เช่น shopapp แก้บัคหน้า login' }), 'field-wide'),
        field('ผู้มอบหมาย', text('f-who', 'assignedBy', { list: 'dl-who' })),
        box('วันที่ได้รับ', WDDatePicker.field({ id: 'f-received', value: t.receivedDate, required: true, label: 'วันที่ได้รับ',
          onChange: (v) => { if (v) edit(t.id, { receivedDate: v }); } })),
        field('ช่วง', h('select', { id: 'f-slot', onchange: (e) => edit(t.id, { receivedSlot: e.target.value }) },
          M.SLOTS.map((s) => h('option', { value: s, selected: t.receivedSlot === s, text: M.SLOT_LABEL[s] })))),
        box('กำหนดส่ง (เว้นว่างได้ มาเพิ่มทีหลังได้)', WDDatePicker.field({ id: 'f-due', value: t.dueDate, label: 'กำหนดส่ง',
          onChange: (v) => { edit(t.id, { dueDate: v }); renderMeta(M.findTask(state.data, t.id)); } }))),
      WDDom.datalist('dl-who', M.distinctValues(state.data, 'assignedBy')),
      cur.metaEl,
      h('div', { class: 'detail-part' },
        h('div', { class: 'subs-head' }, h('p', { class: 'label', text: 'รายละเอียดและเช็กลิสต์' }), cur.progressEl),
        notesHost, cur.askEl),
      h('div', { class: 'detail-part' }, cur.historyEl));
  }

  // status, waiting on, completed date, lateness
  function renderMeta(t) {
    const today = D.today();
    const keepFocus = cur.metaEl.contains(document.activeElement) && document.activeElement.id === 'f-waiting';
    if (keepFocus) return;
    const status = h('select', { id: 'f-status', onchange: (e) => {
      if (e.target.value === 'done') WDDom.celebrate(cur.el);
      WDApp.mutate((d) => M.updateTask(d, t.id, { status: e.target.value }, today), { fromDetail: true });
      renderMeta(M.findTask(WDApp.state.data, t.id));
      if (e.target.value === 'waiting_backend') setTimeout(() => { const w = document.getElementById('f-waiting'); if (w) w.focus(); }, 0);
    } }, M.STATUSES.map((s) => h('option', { value: s, selected: t.status === s, text: M.STATUS_LABEL[s] })));
    fill(cur.metaEl, h('div', { class: 'detail-grid' },
      h('label', { class: 'field' }, h('span', { text: 'สถานะ' }), status),
      t.status === 'waiting_backend' ? h('label', { class: 'field field-wide' }, h('span', { text: 'รอใคร / รออะไร' }),
        h('input', { id: 'f-waiting', value: t.waitingOn || '', placeholder: 'เช่น หลังบ้านพี่เมฆ',
          oninput: (e) => edit(t.id, { waitingOn: e.target.value }),
          onchange: (e) => WDApp.mutate((d) => {
            const task = M.findTask(d, t.id);
            const last = task.statusHistory[task.statusHistory.length - 1];
            if (last && last.status === 'waiting_backend') last.waitingOn = e.target.value || null;
          }, { fromDetail: true }) })) : null,
      t.status === 'done' ? h('div', { class: 'field' }, h('span', { text: 'วันที่เสร็จ' }),
        WDDatePicker.field({ id: 'f-completed', value: t.completedDate, required: true, label: 'วันที่เสร็จ',
          onChange: (v) => { if (v) { edit(t.id, { completedDate: v }); renderMeta(M.findTask(WDApp.state.data, t.id)); } } })) : null,
      h('div', { class: 'field' }, h('span', { text: 'ผลลัพธ์' }),
        h('span', { class: 'meta-badge' }, WDDom.latenessBadge(M.lateness(t, today)) || h('span', { class: 'muted', text: t.dueDate ? 'ยังไม่ถึงกำหนด' : 'ไม่มีกำหนดส่ง' })))));
  }

  function renderHistory(t) {
    const { state } = WDApp;
    const events = [];
    events.push({ date: t.receivedDate, text: 'ได้รับงาน (' + M.SLOT_LABEL[t.receivedSlot] + ')', go: t.receivedDate });
    for (const l of M.daysLinking(state.data, t.id)) events.push({ date: l.date, text: 'บันทึกใน diary ' + M.SLOT_LABEL[l.slot], go: l.date });
    t.statusHistory.slice(1).forEach((s) => events.push({ date: s.date, text: 'สถานะ: ' + M.STATUS_LABEL[s.status] + (s.waitingOn ? ' (รอ ' + s.waitingOn + ')' : '') }));
    events.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    fill(cur.historyEl,
      h('p', { class: 'label', text: 'ประวัติ' }),
      h('ol', { class: 'history-list' }, events.map((ev) => h('li', {},
        ev.go ? h('button', { type: 'button', class: 'history-date num', text: D.formatThai(ev.date, { weekday: true }), onclick: () => WDApp.goToDate(ev.go) })
          : h('span', { class: 'history-date num muted', text: D.formatThai(ev.date, { weekday: true }) }),
        h('span', { text: ev.text })))));
  }

  return { render };
})();
