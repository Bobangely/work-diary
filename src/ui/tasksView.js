// WDTasksView — the task table with status filters; a task's detail opens as a row right under it.
const WDTasksView = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel;
  const FILTERS = [
    { id: 'open', label: 'ยังไม่เสร็จทั้งหมด', test: (t) => t.status !== 'done' },
    { id: 'not_started', label: 'ยังไม่เริ่ม', test: (t) => t.status === 'not_started' },
    { id: 'in_progress', label: 'กำลังทำ', test: (t) => t.status === 'in_progress' },
    { id: 'waiting_backend', label: 'รอหลังบ้าน', test: (t) => t.status === 'waiting_backend' },
    { id: 'done', label: 'เสร็จ', test: (t) => t.status === 'done' },
    { id: 'all', label: 'ทั้งหมด', test: () => true },
  ];
  const PAGE = 50;
  let layout = null, tableEl = null, detailEl = null, boardDlg = null, justDone = null, lastOpen = null, rowEls = new Map(), boardDoneLimit = 12;

  function closeBoardDlg() {
    if (boardDlg) {
      if (boardDlg.open) boardDlg.close();
      boardDlg.remove();
      boardDlg = null;
    }
  }

  function render(main, opts = {}) {
    if (opts.fresh || !layout || !main.contains(layout)) {
      closeBoardDlg();
      tableEl = h('section', { class: 'sheet tasks-sheet', 'aria-label': 'ตารางงาน' });
      detailEl = h('div', { class: 'task-detail', role: 'region', 'aria-label': 'รายละเอียดงาน' });
      layout = h('div', { class: 'tasks-layout' }, tableEl);
      clear(main).appendChild(layout);
    }
    const { state } = WDApp;
    if (state.openTaskId && !M.findTask(state.data, state.openTaskId)) state.openTaskId = null;
    const isBoard = state.taskView === 'board';
    // typing in the open detail only refreshes that task's own row/card, so the field keeps focus
    if (opts.fromDetail && state.openTaskId && !isBoard && rowEls.has(state.openTaskId)) refreshRow(state.openTaskId);
    else if (opts.fromDetail && state.openTaskId && isBoard) {
      const card = tableEl.querySelector('.board-card[data-id="' + state.openTaskId + '"]');
      const t = M.findTask(state.data, state.openTaskId);
      if (card && t) card.replaceWith(boardCard(t));
      else renderTable();
    } else renderTable();
    if (isBoard) {
      if (state.openTaskId) {
        if (!boardDlg || !boardDlg.isConnected) {
          boardDlg = h('dialog', { class: 'dialog board-detail-dlg', 'aria-label': 'รายละเอียดงาน' }, detailEl);
          boardDlg.addEventListener('cancel', (e) => { e.preventDefault(); state.openTaskId = null; WDApp.render(); });
          boardDlg.addEventListener('click', (e) => { if (e.target === boardDlg) { state.openTaskId = null; WDApp.render(); } });
          document.body.appendChild(boardDlg);
        } else if (!boardDlg.contains(detailEl)) {
          boardDlg.replaceChildren(detailEl);
        }
        WDTaskDetail.render(detailEl, opts);
        if (!boardDlg.open) boardDlg.showModal();
      } else {
        closeBoardDlg();
      }
    } else {
      closeBoardDlg();
      if (state.openTaskId) WDTaskDetail.render(detailEl, opts);
    }
    // a newly opened task: its card drops in tilted, like the week box label
    if (state.openTaskId && state.openTaskId !== lastOpen && !isBoard) WDDom.replay(detailEl, 'is-popping', 900);
    lastOpen = state.openTaskId;
  }

  let openBefore = null;
  function renderTable() {
    const { state } = WDApp;
    const today = D.today();
    // the last open task just closed: a small party over the table
    const openNow = state.data.tasks.filter((t) => t.status !== 'done').length;
    if (openBefore > 0 && openNow === 0) setTimeout(() => { if (tableEl.isConnected) WDDom.celebrate(tableEl.querySelector('.sheet-head') || tableEl, 'ปิดงานครบทุกงานแล้ว'); }, 450);
    openBefore = openNow;
    const filter = FILTERS.find((f) => f.id === state.taskFilter) || FILTERS[0];
    const q = state.taskQuery || '';
    const found = state.data.tasks.filter((t) => WDSearch.taskMatches(t, q));
    const counts = Object.fromEntries(FILTERS.map((f) => [f.id, found.filter(f.test).length]));
    // T2: grouped by how soon each is due, most urgent first; within a group, starred then by date
    const GROUPS = [['over', 'เลยกำหนด'], ['week', 'ภายใน 7 วัน'], ['later', 'ภายหลัง'], ['none', 'ไม่กำหนดวันส่ง'], ['done', 'เสร็จแล้ว']];
    const sorted = M.sortTasks(found.filter(filter.test));
    const groupOf = (t) => WDInsights.dueGroup(t, today);
    const tasks = GROUPS.flatMap(([g]) => sorted.filter((t) => groupOf(t) === g));

    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'กรองตามสถานะ' },
      FILTERS.map((f) => h('button', {
        type: 'button', class: 'chip', 'aria-pressed': f.id === filter.id ? 'true' : 'false',
        onclick: () => { state.taskFilter = f.id; state.taskLimit = PAGE; renderTable(); WDDom.replay(tableEl.querySelector('tbody'), 'is-dealing'); },
      }, f.label, ' ', h('span', { class: 'num chip-count', text: String(counts[f.id]) }))));

    const addBtn = h('button', { type: 'button', class: 'btn btn-primary', text: '+ เพิ่มงาน', onclick: () => {
      let id;
      WDApp.mutate((d) => { id = M.createTask(d, { title: '', receivedDate: D.today(), receivedSlot: 'morning' }).id; });
      state.openTaskId = id;
      if (state.taskFilter !== 'open' && state.taskFilter !== 'all' && state.taskFilter !== 'not_started') state.taskFilter = 'open';
      WDApp.render();
      setTimeout(() => { const el = document.getElementById('f-title'); if (el) el.focus(); }, 0);
    } });

    const board = state.taskView === 'board';
    const viewSwitch = h('div', { class: 'view-switch', role: 'group', 'aria-label': 'มุมมอง' },
      [['table', 'ตาราง'], ['board', 'บอร์ด']].map(([id, label]) => h('button', { type: 'button', class: 'view-btn', 'aria-pressed': (board ? 'board' : 'table') === id ? 'true' : 'false', text: label,
        onclick: () => { state.taskView = id; closeBoardDlg(); WDApp.render(); WDDom.replay(tableEl, 'is-switching', 500); } })));
    const head = h('div', { class: 'sheet-head tasks-head' }, h('h2', { text: 'ตารางงาน' }), viewSwitch, searchBox(), addBtn);
    if (board && state.data.tasks.length) { fill(tableEl, head, renderBoard(found)); return; }
    if (!state.data.tasks.length) {
      fill(tableEl, head, WDDom.paperWord('ว่าง', 'ยังไม่มีงานในตาราง กด "+ เพิ่มงาน" หรือเพิ่มจากหน้าปฏิทินในช่อง "ได้รับงาน"'));
      return;
    }
    const stamped = justDone;
    justDone = null;
    rowEls = new Map();
    const rows = [];
    // draw 50 at a time; an open task further down still shows
    const openAt = tasks.findIndex((t) => t.id === state.openTaskId);
    const limit = Math.max(state.taskLimit || PAGE, openAt + 1);
    const shut = state.shutGroups || (state.shutGroups = new Set());
    let lastGroup = null;
    tasks.slice(0, limit).forEach((t, i) => {
      const g = groupOf(t);
      if (g !== lastGroup) {
        lastGroup = g;
        const label = GROUPS.find((x) => x[0] === g)[1];
        const n = tasks.filter((x) => groupOf(x) === g).length;
        const closed = shut.has(g) && !(state.openTaskId && tasks.some((x) => x.id === state.openTaskId && groupOf(x) === g));
        rows.push(h('tr', { class: 'group-row is-' + g }, h('td', { colspan: '7' },
          h('button', { type: 'button', class: 'group-tape', 'aria-expanded': closed ? 'false' : 'true', onclick: () => {
            if (shut.has(g)) shut.delete(g); else shut.add(g);
            renderTable();
          } }, h('span', { class: 'group-caret', 'aria-hidden': 'true' }), label, ' ', h('span', { class: 'num group-n', text: String(n) })))));
      }
      if (shut.has(g) && t.id !== state.openTaskId) return;
      const tr = buildRow(t, i, stamped);
      rowEls.set(t.id, tr);
      rows.push(tr);
      if (t.id === state.openTaskId) rows.push(h('tr', { class: 'detail-row' }, h('td', { colspan: '7' }, detailEl)));
    });
    const table = tasks.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table tasks-table' },
        h('thead', {}, h('tr', {}, [['ชื่องาน', 'col-title'], ['เช็กลิสต์', 'col-subs'], ['ผู้มอบหมาย', 'col-who'], ['วันที่', 'col-dates'], ['สถานะ', 'col-status'], ['ผลลัพธ์', 'col-result'], ['', 'col-del']]
          .map(([x, c]) => h('th', { scope: 'col', class: c, text: x })))),
        h('tbody', {}, rows)))
      : q ? WDDom.paperWord('ไม่เจอ', 'ไม่พบงานที่มีคำว่า "' + q + '"' + (filter.id === 'all' ? '' : ' ในสถานะ "' + filter.label + '"'))
        : WDDom.paperWord('ว่าง', 'ไม่มีงานในสถานะ "' + filter.label + '"');
    const left = tasks.length - limit;
    const more = left > 0 ? h('button', { type: 'button', class: 'btn show-more', onclick: () => {
      state.taskLimit = limit + PAGE;
      renderTable();
      const rowsNow = tableEl.querySelectorAll('.task-row');
      rowsNow.forEach((r, i) => { if (i >= limit) { r.style.setProperty('--i', String(Math.min(i - limit, 12))); r.classList.add('is-new'); } });
    } }, 'แสดงเพิ่มอีก ', h('span', { class: 'num', text: String(Math.min(PAGE, left)) }), ' งาน', h('span', { class: 'muted small', text: ' (เหลือ ' + left + ')' })) : null;
    fill(tableEl, head, chips, table, more);
  }

  // the board: one column per status; drag a card across (or use quick move on touch/keyboard) to change status
  function renderBoard(found) {
    const { state } = WDApp;
    const cols = M.STATUSES.map((status) => {
      let list = M.sortTasks(found.filter((t) => t.status === status));
      const allDoneLen = list.length;
      if (status === 'done') list = list.slice().sort((a, b) => (b.completedDate || '').localeCompare(a.completedDate || '')).slice(0, boardDoneLimit);
      const more = status === 'done' && allDoneLen > list.length ? allDoneLen - list.length : 0;
      const body = h('div', { class: 'board-cards' }, list.map((t) => boardCard(t)),
        list.length ? null : h('p', { class: 'board-empty', text: 'ลากการ์ดมาวางที่นี่' }),
        more ? h('button', { type: 'button', class: 'btn btn-quiet btn-small board-more', text: 'แสดงงานเสร็จเพิ่มอีก (' + more + ' งาน)',
          onclick: () => { boardDoneLimit += 20; renderTable(); } }) : null);
      return h('section', { class: 'board-col is-' + status, 'aria-label': M.STATUS_LABEL[status],
        ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-wd-task')) { e.preventDefault(); e.currentTarget.classList.add('is-drop'); } },
        ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('is-drop'); },
        ondrop: (e) => {
          e.currentTarget.classList.remove('is-drop');
          const id = e.dataTransfer.getData('text/x-wd-task');
          const t = id && M.findTask(state.data, id);
          if (!t || t.status === status) return;
          e.preventDefault();
          landed = { id, status };
          WDApp.mutate((d) => M.updateTask(d, id, { status }, D.today()));
          WDApp.toast('ย้าย "' + M.taskLabel(t) + '" ไป ' + M.STATUS_LABEL[status]);
        } },
      h('h3', { class: 'board-title' }, M.STATUS_LABEL[status], ' ', h('span', { class: 'num chip-count', text: String(found.filter((t) => t.status === status).length) })),
      body);
    });
    const out = h('div', { class: 'board' }, cols);
    if (landed) {
      const card = out.querySelector('[data-id="' + landed.id + '"]');
      if (card) { WDDom.replay(card, 'is-landed', 700); if (landed.status === 'done') setTimeout(() => WDDom.celebrate(card), 30); }
      landed = null;
    }
    return out;
  }
  let landed = null;
  function boardCard(t) {
    const p = M.progress(t);
    const moveSelect = h('select', { class: 'board-move', 'aria-label': 'ย้ายสถานะของ ' + M.taskLabel(t), title: 'ย้ายไปคอลัมน์อื่น',
      onclick: (e) => e.stopPropagation(),
      onkeydown: (e) => e.stopPropagation(),
      onchange: (e) => {
        const next = e.target.value;
        if (!next || next === t.status) return;
        landed = { id: t.id, status: next };
        WDDom.flip(tableEl, '.board-card', () => WDApp.mutate((d) => M.updateTask(d, t.id, { status: next }, D.today())));
        WDApp.toast('ย้าย "' + M.taskLabel(t) + '" ไป ' + M.STATUS_LABEL[next]);
      } }, M.STATUSES.map((s) => h('option', { value: s, selected: s === t.status, text: M.STATUS_LABEL[s] })));
    return h('article', { class: 'board-card', draggable: 'true', tabindex: '0', dataset: { id: t.id },
      ondragstart: (e) => { if (e.target.closest('select, button')) { e.preventDefault(); return; } WDCalendarView.dragTask(e, t.id); e.currentTarget.classList.add('is-lifted'); },
      ondragend: (e) => e.currentTarget.classList.remove('is-lifted'),
      onclick: () => { WDApp.state.openTaskId = t.id; WDApp.render(); },
      onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { WDApp.state.openTaskId = t.id; WDApp.render(); } } },
    h('p', { class: 'board-card-title' }, t.starred ? h('span', { class: 'star-mark', html: WDCalendarView.STAR }) : null, M.taskLabel(t)),
    p.total ? WDDom.progressBar(p.done, p.total) : null,
    h('div', { class: 'board-card-meta' }, WDExtras.dueTag(t), t.assignedBy ? h('span', { class: 'muted small', text: t.assignedBy }) : null, moveSelect));
  }

  function refreshRow(id) {
    const old = rowEls.get(id);
    const t = M.findTask(WDApp.state.data, id);
    if (!old || !t) return;
    const tr = buildRow(t, Number(old.style.getPropertyValue('--i')) || 0, null);
    // keep the old progress cell and move its bar, so the fill slides instead of jumping
    const oldSubs = old.querySelector('.col-subs');
    WDDom.setProgress(oldSubs, M.progress(t));
    tr.querySelector('.col-subs').replaceWith(oldSubs);
    old.replaceWith(tr);
    rowEls.set(id, tr);
  }

  function buildRow(t, i, stamped) {
    const { state } = WDApp;
    const today = D.today();
    {
      const p = M.progress(t);
      const idle = WDInsights.idleDays(t, today);
      const select = h('select', { class: 'select status-select', 'aria-label': 'สถานะของ ' + M.taskLabel(t),
        onclick: (e) => e.stopPropagation(),
        onchange: (e) => {
          const status = e.target.value;
          if (status === 'done') { justDone = t.id; WDDom.celebrate(e.target.closest('tr')); }
          WDApp.mutate((d) => M.updateTask(d, t.id, { status }, D.today()));
          if (status === 'waiting_backend') {
            state.openTaskId = t.id; WDApp.render();
            setTimeout(() => { const el = document.getElementById('f-waiting'); if (el) el.focus(); }, 0);
          }
        } },
      M.STATUSES.map((s) => h('option', { value: s, selected: s === t.status, text: M.STATUS_LABEL[s] })));
      return h('tr', {
        class: 'task-row' + (t.id === state.openTaskId ? ' is-open' : ''),
        style: '--i:' + Math.min(i, 12),
        tabindex: '0',
        'aria-selected': t.id === state.openTaskId ? 'true' : 'false',
        'aria-expanded': t.id === state.openTaskId ? 'true' : 'false',
        dataset: { id: t.id },
        draggable: 'true',
        ondragstart: (e) => { if (e.target.closest('select, button, input')) { e.preventDefault(); return; } WDCalendarView.dragTask(e, t.id); },
        onclick: () => toggleOpen(t.id),
        onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) toggleOpen(t.id); },
      },
      // one cell for the task (app over title), one for its dates, so the table fits its card
      h('td', { class: 'col-title' },
        // T1: one click closes the task (or opens it again)
        h('button', { type: 'button', class: 'done-ring' + (t.status === 'done' ? ' is-done' : ''), 'aria-pressed': t.status === 'done' ? 'true' : 'false',
          'aria-label': (t.status === 'done' ? 'เปิดงานอีกครั้ง: ' : 'ทำเครื่องหมายว่าเสร็จ: ') + M.taskLabel(t), title: t.status === 'done' ? 'กดเพื่อเปิดงานอีกครั้ง' : 'กดเมื่องานเสร็จ',
          onclick: (e) => {
            e.stopPropagation();
            if (t.status === 'done') {
              const back = t.statusHistory.slice().reverse().find((x) => x.status !== 'done');
              WDApp.mutate((d) => M.updateTask(d, t.id, { status: back ? back.status : 'in_progress' }, D.today()));
              WDApp.toast('เปิดงาน "' + M.taskLabel(t) + '" อีกครั้ง');
              return;
            }
            justDone = t.id;
            const tr = e.currentTarget.closest('tr');
            e.currentTarget.classList.add('is-done');
            WDDom.celebrate(tr);
            setTimeout(() => WDApp.undoable('ปิดงาน "' + M.taskLabel(t) + '" แล้ว', (d) => M.updateTask(d, t.id, { status: 'done' }, D.today())), 420);
          } }),
        h('button', { type: 'button', class: 'star-btn' + (t.starred ? ' is-on' : ''), 'aria-pressed': t.starred ? 'true' : 'false',
          'aria-label': (t.starred ? 'เอาดาวออกจาก ' : 'ปักดาว ') + M.taskLabel(t), title: t.starred ? 'เอาดาวออก' : 'ปักดาว ให้ขึ้นบนสุด',
          html: WDCalendarView.STAR, onclick: (e) => {
            e.stopPropagation();
            const on = !t.starred;
            if (on) WDSound.play('tick');
            WDDom.flip(tableEl, '.task-row', () => WDApp.mutate((d) => M.updateTask(d, t.id, { starred: on })));
            if (on) { const b = tableEl.querySelector('.task-row[data-id="' + t.id + '"] .star-btn'); if (b) WDDom.replay(b, 'is-popping', 600); }
          } }),
        h('span', { class: 'row-title block' }, highlight(M.taskLabel(t) || '(ยังไม่มีชื่องาน)', WDApp.state.taskQuery)),
        t.status === 'waiting_backend' && t.waitingOn ? h('span', { class: 'muted small block', text: 'รอ: ' + t.waitingOn }) : null,
        idle >= 5 ? h('span', { class: 'idle-tag', title: 'แก้ครั้งล่าสุด ' + idle + ' วันก่อน', text: 'ไม่ได้แตะ ' + idle + ' วัน' }) : null),
      h('td', { class: 'col-subs' }, WDDom.progressBar(p.done, p.total)),
      h('td', { class: 'col-who', text: t.assignedBy || '–' }),
      h('td', { class: 'col-dates num' },
        h('span', { class: 'date-line' }, h('b', { text: 'ได้รับ' }), D.formatThai(t.receivedDate)),
        h('span', { class: 'date-line' }, h('b', { text: 'ส่ง' }), t.dueDate ? WDExtras.dueTag(t, '') : '–'),
        t.completedDate ? h('span', { class: 'date-line is-done' }, h('b', { text: 'เสร็จ' }), D.formatThai(t.completedDate)) : null),
      h('td', { class: 'col-status' }, select),
      h('td', { class: 'col-result' + (t.id === stamped ? ' is-stamped' : '') }, WDDom.latenessBadge(M.lateness(t, today))),
      h('td', { class: 'col-del' }, h('button', { type: 'button', class: 'row-del', 'aria-label': 'ลบงาน ' + M.taskLabel(t), title: 'ลบงานนี้',
        onclick: (e) => {
          e.stopPropagation();
          const tr = e.currentTarget.closest('tr');
          const go = () => {
            if (state.openTaskId === t.id) state.openTaskId = null;
            WDApp.undoable('ลบงาน "' + M.taskLabel(t) + '" แล้ว', (d) => M.deleteTask(d, t.id));
          };
          if (tr && !matchMedia('(prefers-reduced-motion: reduce)').matches) { tr.classList.add('is-leaving'); setTimeout(go, 260); } else go();
        } }, h('span', { 'aria-hidden': 'true', text: '×' }))));
    }
  }

  // the search field lives across re-renders so typing never loses focus; typing redraws only the results
  let searchEl = null;
  function searchBox() {
    if (searchEl) { syncSearch(); return searchEl; }
    const { state } = WDApp;
    const input = h('input', { type: 'search', class: 'task-search-input', placeholder: 'ค้นหางาน ชื่อ คนมอบหมาย หรือรายละเอียด', 'aria-label': 'ค้นหางาน', autocomplete: 'off', value: state.taskQuery || '' });
    const count = h('span', { class: 'task-search-count num', 'aria-live': 'polite' });
    const clearBtn = h('button', { type: 'button', class: 'task-search-clear', 'aria-label': 'ล้างคำค้นหา', html: X_ICON,
      onclick: () => { input.value = ''; apply(''); input.focus(); } });
    let timer = null;
    const apply = (v) => {
      state.taskQuery = v.trim();
      state.taskLimit = PAGE;
      renderTable();
      const body = tableEl.querySelector('tbody');
      if (body) WDDom.replay(body, 'is-dealing', 600);
      syncSearch();
      // the head was redrawn around the field: put the caret back where it was
      const at = input.selectionStart; input.focus(); input.setSelectionRange(at, at);
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => apply(input.value), 120); syncSearch(true); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; apply(''); } });
    searchEl = h('label', { class: 'task-search' }, h('span', { class: 'task-search-icon', 'aria-hidden': 'true', html: SEARCH_ICON }), input, count, clearBtn);
    searchEl._input = input; searchEl._count = count;
    syncSearch();
    return searchEl;
  }
  function syncSearch(typing) {
    if (!searchEl) return;
    const { state } = WDApp;
    const has = !!(typing ? searchEl._input.value.trim() : state.taskQuery);
    searchEl.classList.toggle('has-query', has);
    if (!typing) {
      const filter = FILTERS.find((f) => f.id === state.taskFilter) || FILTERS[0];
      const n = state.data.tasks.filter((t) => filter.test(t) && WDSearch.taskMatches(t, state.taskQuery)).length;
      const before = searchEl._count.textContent;
      searchEl._count.textContent = state.taskQuery ? 'พบ ' + n + ' งาน' : '';
      if (state.taskQuery && before !== searchEl._count.textContent) WDDom.replay(searchEl._count, 'is-popping', 500);
    }
  }
  function highlight(text, q) {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return text;
    const lower = text.toLowerCase();
    const out = []; let i = 0;
    while (i < text.length) {
      let hit = null;
      for (const w of words) { const j = lower.indexOf(w, i); if (j >= 0 && (!hit || j < hit.j)) hit = { j, w }; }
      if (!hit) { out.push(text.slice(i)); break; }
      if (hit.j > i) out.push(text.slice(i, hit.j));
      out.push(h('mark', { text: text.slice(hit.j, hit.j + hit.w.length) }));
      i = hit.j + hit.w.length;
    }
    return out;
  }
  // lucide "search" and "x" (ISC licence)
  const SEARCH_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
  const X_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  function toggleOpen(id) {
    const { state } = WDApp;
    if (state.openTaskId === id) { state.openTaskId = null; WDApp.render(); return; }
    WDApp.openTask(id);
  }

  return { render, renderTable };
})();
