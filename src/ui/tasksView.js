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

  // 2.2: the whole list as one stacked bar, with two quick looks: starred and overdue
  let barFrom = null, focusBack = null;
  const FOCUS = { starred: (t) => !!t.starred, over: (t) => WDInsights.dueGroup(t, D.today()) === 'over' };
  // a card just moved stays in view even when it no longer matches the quick look
  const inFocus = (t) => { const f = FOCUS[WDApp.state.taskFocus]; return !f || f(t) || (!!landed && landed.id === t.id); };
  function setFocus(id) {
    const { state } = WDApp;
    if (state.taskFocus === id) {
      // back to the status filter that was on before, unless another one was picked meanwhile
      if (focusBack && state.taskFilter === focusBack.set) state.taskFilter = focusBack.was;
      state.taskFocus = null; focusBack = null;
    } else {
      const set = id === 'over' ? 'open' : 'all';
      focusBack = { was: focusBack ? focusBack.was : state.taskFilter, set };
      state.taskFocus = id; state.taskFilter = set;
    }
    state.taskLimit = PAGE;
    renderTable(); syncSearch();
    WDDom.replay(tableEl.querySelector('tbody'), 'is-dealing');
    const btn = tableEl.querySelector('.focus-btn.is-' + id); if (btn) btn.focus({ preventScroll: true });
  }
  function workloadBar(list) {
    const { state } = WDApp;
    const w = WDInsights.workload(list, D.today());
    const place = (p) => 'translateX(' + (p.from * 100).toFixed(2) + '%) scaleX(' + p.share.toFixed(4) + ')';
    const segs = w.parts.map((p) => h('i', { class: 'wl-seg is-' + p.status, style: 'transform:' + place(p) }));
    const old = barFrom;
    barFrom = w.parts.map(place);
    // each piece glides from where it was
    if (old && !calm()) segs.forEach((s, i) => { if (old[i] !== barFrom[i]) s.animate([{ transform: old[i] }, { transform: barFrom[i] }], { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }); });
    const focusBtn = (id, label, n) => h('button', { type: 'button', class: 'focus-btn is-' + id, 'aria-pressed': state.taskFocus === id ? 'true' : 'false', disabled: !n && state.taskFocus !== id,
      onclick: () => setFocus(id) },
    id === 'starred' ? h('span', { class: 'star-mark', 'aria-hidden': 'true', html: WDCalendarView.STAR }) : h('i', { class: 'wl-key is-over', 'aria-hidden': 'true' }),
    label, ' ', h('span', { class: 'num chip-count', text: String(n) }));
    return h('div', { class: 'workload' },
      h('div', { class: 'workload-bar', role: 'img', 'aria-label': 'สัดส่วนงาน: ' + w.parts.map((p) => M.STATUS_LABEL[p.status] + ' ' + p.n).join(', ') }, segs),
      h('div', { class: 'workload-foot' },
        h('p', { class: 'workload-keys' }, w.parts.map((p) => h('span', {}, h('i', { class: 'wl-key is-' + p.status, 'aria-hidden': 'true' }), M.STATUS_LABEL[p.status], ' ', h('b', { class: 'num', text: String(p.n) })))),
        h('div', { class: 'workload-focus', role: 'group', 'aria-label': 'ดูเฉพาะ' }, focusBtn('starred', 'ติดดาว', w.starred), focusBtn('over', 'เลยกำหนด', w.over))));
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
    const matched = state.data.tasks.filter((t) => WDSearch.taskMatches(t, q));
    const found = matched.filter(inFocus);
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
    if (board && state.data.tasks.length) { fill(tableEl, head, workloadBar(matched), renderBoard(found)); return; }
    if (!state.data.tasks.length) {
      fill(tableEl, head, WDDom.emptyState({ kind: 'tray', title: 'ว่าง', sub: 'ยังไม่มีงานในตาราง กด "+ เพิ่มงาน" หรือเพิ่มจากหน้าปฏิทินในช่อง "ได้รับงาน"' }));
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
      : q ? WDDom.emptyState({ kind: 'tray', title: 'ไม่เจอ', sub: 'ไม่พบงานที่มีคำว่า "' + q + '"' + (filter.id === 'all' ? '' : ' ในสถานะ "' + filter.label + '"') })
        : WDDom.emptyState({ kind: 'tray', title: 'ว่าง', sub: 'ไม่มีงานในสถานะ "' + filter.label + '"' });
    const left = tasks.length - limit;
    const more = left > 0 ? h('button', { type: 'button', class: 'btn show-more', onclick: () => {
      state.taskLimit = limit + PAGE;
      renderTable();
      const rowsNow = tableEl.querySelectorAll('.task-row');
      rowsNow.forEach((r, i) => { if (i >= limit) { r.style.setProperty('--i', String(Math.min(i - limit, 12))); r.classList.add('is-new'); } });
    } }, 'แสดงเพิ่มอีก ', h('span', { class: 'num', text: String(Math.min(PAGE, left)) }), ' งาน', h('span', { class: 'muted small', text: ' (เหลือ ' + left + ')' })) : null;
    fill(tableEl, head, workloadBar(matched), chips, table, more);
  }

  // the board: one column per status; drag a card across (or use quick move on touch/keyboard) to change status
  function renderBoard(found) {
    if (landed && landed.status === 'done') doneMarks.add(landed.id);
    const cols = M.STATUSES.map((status) => {
      let list = M.sortTasks(found.filter((t) => t.status === status));
      const allDoneLen = list.length;
      if (status === 'done') list = list.slice().sort((a, b) => (b.completedDate || '').localeCompare(a.completedDate || '')).slice(0, boardDoneLimit);
      const more = status === 'done' && allDoneLen > list.length ? allDoneLen - list.length : 0;
      const body = h('div', { class: 'board-cards' }, list.map((t) => boardCard(t)),
        list.length ? null : h('div', { class: 'board-empty' }, WDDom.emptyState({ kind: 'tray', sub: 'ลากการ์ดมาวางที่นี่', small: true })),
        more ? h('button', { type: 'button', class: 'btn btn-quiet btn-small board-more', text: 'แสดงงานเสร็จเพิ่มอีก (' + more + ' งาน)',
          onclick: () => { boardDoneLimit += 20; renderTable(); } }) : null);
      return h('section', { class: 'board-col is-' + status, 'aria-label': M.STATUS_LABEL[status],
        dataset: { status } },
      h('h3', { class: 'board-title' }, M.STATUS_LABEL[status], ' ', h('span', { class: 'num chip-count', text: String(found.filter((t) => t.status === status).length) })),
      body);
    });
    const out = h('div', { class: 'board' }, cols);
    if (landed) {
      const card = out.querySelector('[data-id="' + landed.id + '"]');
      if (card && !landed.flown) WDDom.replay(card, 'is-landed', 700);
      const n = out.querySelector('.board-col.is-' + landed.status + ' .board-title .chip-count');
      if (n) WDDom.replay(n, 'is-counting', 600);
      if (card && landed.status === 'done') {
        const mark = card.querySelector('.board-done-stamp');
        if (mark) WDDom.replay(mark, 'is-slamming', 700);
        WDSound.play('stamp');
        // once the card has settled, so the party lands on it
        setTimeout(() => Promise.race([Promise.allSettled(card.getAnimations().map((a) => a.finished)), new Promise((r) => setTimeout(r, 500))]).then(() => WDDom.celebrate(card)), 60);
      }
      landed = null;
    }
    return out;
  }
  let landed = null;
  const doneMarks = new Set(); // cards put in "เสร็จ" since the page opened keep their DONE mark
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 2.1: the pointer picks the card up: it leans with its sideways speed, and a dashed slot opens where it would land
  let drag = null;
  function startDrag(e, card, t) {
    if (e.button !== 0 || e.pointerType === 'touch' || drag || e.target.closest('select, button')) return;
    drag = { id: t.id, from: t.status, card, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, float: null, ghost: null, col: null, lean: 0, lastX: e.clientX, raf: 0 };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', cancelDrag);
    window.addEventListener('blur', cancelDrag);
    window.addEventListener('keydown', onDragKey, true);
  }
  function onDragMove(e) {
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.float) {
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return; // still a click
      const r = drag.card.getBoundingClientRect();
      drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top; drag.h = r.height;
      drag.float = drag.card.cloneNode(true);
      drag.float.classList.add('is-floating');
      drag.float.removeAttribute('data-id');
      drag.float.setAttribute('aria-hidden', 'true');
      drag.float.inert = true;
      drag.float.style.width = r.width + 'px';
      document.body.appendChild(drag.float);
      document.body.classList.add('is-board-dragging');
      drag.card.classList.add('is-source');
      getSelection().removeAllRanges();
      drag.lastX = drag.x;
      dragFrame();
    }
    overColumn();
  }
  function dragFrame() {
    if (!drag || !drag.float) return;
    // the lean eases back upright when the hand stops
    const want = calm() ? 0 : Math.max(-9, Math.min(9, (drag.x - drag.lastX) * 0.9));
    drag.lastX = drag.x;
    drag.lean += (want - drag.lean) * 0.18;
    drag.float.style.transform = 'translate(' + (drag.x - drag.dx) + 'px, ' + (drag.y - drag.dy) + 'px) rotate(' + drag.lean.toFixed(2) + 'deg)';
    // near the top or bottom edge the page scrolls along
    const edge = drag.y < 70 ? -9 : drag.y > window.innerHeight - 50 ? 9 : 0;
    if (edge) { window.scrollBy(0, edge); overColumn(); }
    drag.raf = requestAnimationFrame(dragFrame);
  }
  function overColumn() {
    const hit = document.elementFromPoint(drag.x, drag.y);
    const col = hit && hit.closest('.board-col');
    const next = col && col.dataset.status !== drag.from ? col : null;
    if (next === drag.col && (!next || drag.ghost.isConnected)) return;
    if (drag.col) drag.col.classList.remove('is-drop');
    if (drag.ghost) drag.ghost.remove();
    drag.col = next; drag.ghost = null;
    if (!next) return;
    next.classList.add('is-drop');
    const cards = [...next.querySelectorAll('.board-card')];
    const task = (id) => M.findTask(WDApp.state.data, id);
    const t = task(drag.id);
    // the slot opens where sorting will put the card; finished work goes near the top
    const order = t && next.dataset.status !== 'done' ? M.sortTasks(cards.map((c) => task(c.dataset.id)).filter(Boolean).concat([t])).indexOf(t) : 0;
    drag.ghost = h('div', { class: 'board-ghost', 'aria-hidden': 'true', style: 'height:' + Math.round(drag.h) + 'px' });
    next.querySelector('.board-cards').insertBefore(drag.ghost, cards[order] || (cards.length ? cards[cards.length - 1].nextSibling : null));
  }
  function stopDrag() {
    const d = drag;
    drag = null;
    cancelAnimationFrame(d.raf);
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', cancelDrag);
    window.removeEventListener('blur', cancelDrag);
    window.removeEventListener('keydown', onDragKey, true);
    document.body.classList.remove('is-board-dragging');
    if (d.col) d.col.classList.remove('is-drop');
    if (d.ghost) d.ghost.remove();
    if (d.float) {
      // letting go is not a click on the card
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', eat, true), 30);
    }
    return d;
  }
  function onDragKey(e) { if (e.key === 'Escape' && drag.float) { e.preventDefault(); e.stopPropagation(); cancelDrag(); } }
  // let go outside another column: the card glides home
  function cancelDrag() {
    const d = stopDrag();
    if (!d.float) return;
    const home = () => { d.float.remove(); d.card.classList.remove('is-source'); };
    if (calm() || !d.card.isConnected) { home(); return; }
    const r = d.card.getBoundingClientRect();
    d.float.animate([{ transform: d.float.style.transform }, { transform: 'translate(' + r.left + 'px, ' + r.top + 'px)' }], { duration: 240, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' });
    setTimeout(home, 240);
  }
  function onDragEnd() {
    const t = M.findTask(WDApp.state.data, drag.id);
    if (!drag.float || !drag.col || !t) { cancelDrag(); return; }
    const status = drag.col.dataset.status;
    const d = stopDrag();
    const x = d.x - d.dx, y = d.y - d.dy;
    d.float.remove();
    d.card.classList.remove('is-source');
    landed = { id: d.id, status, flown: !calm() };
    WDDom.flip(tableEl, '.board-card', () => WDApp.mutate((data) => M.updateTask(data, d.id, { status }, D.today())));
    WDApp.toast('ย้าย "' + M.taskLabel(t) + '" ไป ' + M.STATUS_LABEL[status]);
    const card = tableEl.querySelector('.board-card[data-id="' + d.id + '"]');
    if (!card || calm()) return;
    // it settles into the slot from where it was let go
    card.getAnimations().forEach((a) => { if (!a.animationName && !a.transitionProperty) a.cancel(); });
    const r = card.getBoundingClientRect();
    card.animate([{ transform: 'translate(' + (x - r.left) + 'px, ' + (y - r.top) + 'px) rotate(' + d.lean.toFixed(2) + 'deg)', zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 280, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' });
  }

  // 2.3: a starred card has a paperclip over its corner; the wire is drawn twice so it keeps an edge on any card colour
  const WIRE = 'd="M15 12v15a5.5 5.5 0 0 1-11 0V9a4 4 0 0 1 8 0v16a2 2 0 0 1-4 0V13"/>';
  const CLIP = '<svg viewBox="0 0 20 38" width="17" height="32" fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="clip-back" ' + WIRE + '<path class="clip-wire" ' + WIRE + '</svg>';
  function boardCard(t) {
    const p = M.progress(t);
    const moveSelect = h('select', { class: 'board-move', 'aria-label': 'ย้ายสถานะของ ' + M.taskLabel(t), title: 'ย้ายไปคอลัมน์อื่น',
      onpointerdown: (e) => e.stopPropagation(),
      onclick: (e) => e.stopPropagation(),
      onkeydown: (e) => e.stopPropagation(),
      onchange: (e) => {
        const next = e.target.value;
        if (!next || next === t.status) return;
        landed = { id: t.id, status: next };
        WDDom.flip(tableEl, '.board-card', () => WDApp.mutate((d) => M.updateTask(d, t.id, { status: next }, D.today())));
        WDApp.toast('ย้าย "' + M.taskLabel(t) + '" ไป ' + M.STATUS_LABEL[next]);
      } }, M.STATUSES.map((s) => h('option', { value: s, selected: s === t.status, text: M.STATUS_LABEL[s] })));
    return h('article', { class: 'board-card' + (t.starred ? ' is-starred' : ''), tabindex: '0', dataset: { id: t.id },
      onpointerdown: (e) => startDrag(e, e.currentTarget, t),
      onclick: () => { WDApp.state.openTaskId = t.id; WDApp.render(); },
      onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { WDApp.state.openTaskId = t.id; WDApp.render(); } } },
    t.starred ? h('span', { class: 'card-paperclip', 'aria-hidden': 'true', html: CLIP }) : null,
    t.status === 'done' && doneMarks.has(t.id) ? h('span', { class: 'board-done-stamp', 'aria-hidden': 'true', text: 'DONE' }) : null,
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
      const n = state.data.tasks.filter((t) => filter.test(t) && inFocus(t) && WDSearch.taskMatches(t, state.taskQuery)).length;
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
