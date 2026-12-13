// WDApp — state, debounced autosave, sync checks and tab routing.
const WDApp = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel;
  const SAVE_DELAY = 1000;
  const TABS = [
    { id: 'calendar', label: 'ปฏิทิน' },
    { id: 'tasks', label: 'ตารางงาน' },
    { id: 'summary', label: 'สรุปสัปดาห์' },
    { id: 'settings', label: 'ตั้งค่า' },
  ];

  const today = D.today();
  const state = {
    data: null,
    selectedDate: today,
    viewMonth: { y: D.parseISO(today).getFullYear(), m0: D.parseISO(today).getMonth() },
    tab: 'calendar',
    openTaskId: null,
    taskFilter: 'open',
    summaryWeek: D.weekStart(D.addDays(today, -7)),
    dirty: false,
    saveState: 'saved', // saving | saved | error | conflict
    saveError: '',
  };

  let root, mainEl, statusEl, toastEl, saveTimer = null;

  // ---------- URL state (tab, date, task)
  function readHash() {
    const params = new URLSearchParams(location.hash.replace(/^#(demo&?)?/, ''));
    const tab = params.get('tab');
    if (TABS.some((t) => t.id === tab)) state.tab = tab;
    const date = params.get('date');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) setSelected(date);
    if (params.get('task')) state.openTaskId = params.get('task');
  }
  function writeHash() {
    const p = new URLSearchParams();
    p.set('tab', state.tab);
    if (state.tab === 'calendar') p.set('date', state.selectedDate);
    if (state.tab === 'tasks' && state.openTaskId) p.set('task', state.openTaskId);
    const prefix = WDStorage.isDemo() ? '#demo&' : '#';
    history.replaceState(null, '', prefix + p.toString());
  }
  function setSelected(iso) {
    state.selectedDate = iso;
    const d = D.parseISO(iso);
    state.viewMonth = { y: d.getFullYear(), m0: d.getMonth() };
  }

  // ---------- saving
  function setSaveState(s, err) {
    state.saveState = s;
    state.saveError = err || '';
    renderStatus();
  }
  const saver = WDSync.createSaver((data) => WDStorage.save(data));
  function scheduleSave() {
    saver.changed();
    state.dirty = true;
    setSaveState('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, SAVE_DELAY);
  }
  async function flush() {
    clearTimeout(saveTimer);
    if (!saver.isDirty()) return;
    const res = await saver.flush(() => state.data);
    state.dirty = saver.isDirty();
    if (res.ok) {
      setSaveState(state.dirty ? 'saving' : 'saved');
      if (state.dirty) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, SAVE_DELAY); }
    } else if (res.conflict) {
      setSaveState('conflict');
      askConflict();
    } else {
      setSaveState('error', res.error);
    }
  }

  function mutate(fn, opts = {}) {
    fn(state.data);
    state.rev = (state.rev || 0) + 1; // views compare this to skip redrawing what did not change
    scheduleSave();
    render(opts);
  }

  // ---------- the file changed on the other machine while this page had unsaved work: join both
  let merging = false;
  async function askConflict() {
    if (merging) return;
    merging = true;
    setSaveState('saving');
    const res = await WDStorage.mergeAndSave(state.data);
    merging = false;
    if (!res.ok) { pickSide(); return; }
    state.data = res.data;
    state.rev = (state.rev || 0) + 1;
    saver.markSaved(); state.dirty = false; setSaveState('saved');
    render({ external: true });
    toast(res.clashes ? 'รวมข้อมูลจากอีกเครื่องแล้ว มีโน้ต ' + res.clashes + ' ช่องที่เขียนทั้งสองเครื่อง เก็บไว้ทั้งคู่' : 'รวมข้อมูลจากอีกเครื่องแล้ว');
  }
  // fallback when the join itself fails: choose which side to keep
  let conflictOpen = false;
  function pickSide() {
    if (conflictOpen) return;
    conflictOpen = true;
    const dlg = h('dialog', { class: 'dialog', 'aria-labelledby': 'conflict-title' },
      h('h2', { id: 'conflict-title', text: 'ไฟล์ข้อมูลถูกแก้จากอีกเครื่อง' }),
      h('p', { text: 'มีการแก้ไขบนเครื่องนี้ที่ยังไม่ได้บันทึก และไฟล์บน Drive ก็ถูกเปลี่ยนไปแล้ว เลือกว่าจะเก็บข้อมูลชุดไหน' }),
      h('div', { class: 'dialog-actions' },
        h('button', { class: 'btn', type: 'button', text: 'ใช้ข้อมูลจากไฟล์', onclick: async () => {
          close();
          try { state.data = await WDStorage.load(); } catch (e) { setSaveState('error', e.message); return; }
          saver.markSaved(); state.dirty = false; setSaveState('saved'); render({ external: true });
          toast('โหลดข้อมูลล่าสุดจากไฟล์แล้ว');
        } }),
        h('button', { class: 'btn btn-primary', type: 'button', text: 'เขียนทับด้วยข้อมูลบนเครื่องนี้', onclick: async () => {
          close(); const r = await WDStorage.forceSave(state.data);
          if (r.ok) { saver.markSaved(); state.dirty = false; setSaveState('saved'); } else setSaveState('error', r.error);
        } })));
    function close() { conflictOpen = false; dlg.close(); dlg.remove(); }
    dlg.addEventListener('cancel', (e) => e.preventDefault());
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  // left open past midnight: move a page that showed "today" on to the new day, and redraw the today marks
  let knownToday = D.today();
  function checkDay() {
    const now = D.today();
    if (now === knownToday || !state.data) return;
    const next = WDSync.rollDay(state.selectedDate, knownToday, now);
    knownToday = now;
    if (next !== state.selectedDate) setSelected(next);
    state.rev = (state.rev || 0) + 1;
    render();
  }
  setInterval(checkDay, 60000);

  async function onVisible() {
    if (document.visibilityState !== 'visible' || !state.data) return;
    checkDay();
    const decision = await WDStorage.checkExternalChange(state.dirty);
    if (decision === 'reload') {
      try { state.data = await WDStorage.load(); } catch (e) { toast(e.message); return; }
      state.rev = (state.rev || 0) + 1;
      render({ external: true });
      toast('อัปเดตข้อมูลจากอีกเครื่องแล้ว');
    } else if (decision === 'ask') {
      askConflict();
    }
  }
  // both machines may sit open all day: look at the file every 20 seconds while this tab is on screen
  setInterval(() => { if (document.visibilityState === 'visible' && !merging) onVisible(); }, 20000);

  // ---------- toast
  // opts.undo: a "ย้อนกลับ" button stays for 5 seconds, a bar shrinking under it shows the time left
  const UNDO_MS = 5000;
  function toast(msg, opts = {}) {
    clear(toastEl);
    toastEl.append(h('span', { text: msg }));
    toastEl.classList.toggle('has-undo', !!opts.undo);
    if (opts.undo) {
      toastEl.append(h('button', { type: 'button', class: 'toast-undo', text: 'ย้อนกลับ', onclick: () => {
        clearTimeout(toast.t);
        toastEl.classList.remove('is-on');
        opts.undo();
      } }), h('span', { class: 'toast-timer', 'aria-hidden': 'true' }));
      WDDom.replay(toastEl, 'is-timing', UNDO_MS + 400);
    }
    toastEl.classList.add('is-on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => toastEl.classList.remove('is-on'), opts.undo ? UNDO_MS : 2400);
  }
  // a change that can be taken back from the toast for a few seconds
  function undoable(msg, fn, opts = {}) {
    const before = JSON.parse(JSON.stringify(state.data));
    mutate(fn, opts);
    toast(msg, { undo: () => {
      state.data = M.normalizeData(before);
      state.rev = (state.rev || 0) + 1;
      scheduleSave();
      render();
      toast('ย้อนกลับแล้ว');
    } });
  }

  // ---------- navigation
  function setTab(tab) {
    state.tab = tab;
    render();
  }
  function goToDate(iso) {
    setSelected(iso);
    state.tab = 'calendar';
    render();
  }
  function openTask(id) {
    state.openTaskId = id;
    state.tab = 'tasks';
    render();
  }

  // ---------- render
  let lastSaveState = null;
  function renderStatus() {
    if (!statusEl) return;
    clear(statusEl);
    statusEl.className = 'save-status is-' + state.saveState;
    const map = {
      saving: 'กำลังบันทึก…',
      saved: '✓ บันทึกแล้ว',
      conflict: 'ไฟล์ถูกแก้จากอีกเครื่อง',
    };
    if (state.saveState === 'error') {
      statusEl.appendChild(h('button', { type: 'button', class: 'save-retry', onclick: flush,
        title: state.saveError, text: 'บันทึกไม่สำเร็จ คลิกเพื่อลองใหม่' }));
    } else {
      statusEl.textContent = map[state.saveState];
    }
    // saved: the tick lands like a little rubber stamp
    if (state.saveState === 'saved' && lastSaveState === 'saving') WDDom.replay(statusEl, 'is-stamped', 700);
    lastSaveState = state.saveState;
  }

  function renderShell() {
    clear(root);
    const tabs = h('nav', { class: 'tabs', 'aria-label': 'หน้าหลัก' },
      TABS.map((t) => h('button', {
        type: 'button', class: 'tab', 'aria-current': state.tab === t.id ? 'page' : null,
        text: t.label, onclick: () => setTab(t.id),
      })));
    statusEl = h('span', { class: 'save-status', role: 'status', 'aria-live': 'polite' });
    const search = h('div', { class: 'search-slot' });
    // light / dark: a card-stock switch whose knob slides; the choice is remembered on this machine
    const isDark = () => document.documentElement.dataset.mode === 'dark'
      || (!document.documentElement.dataset.mode && matchMedia('(prefers-color-scheme: dark)').matches);
    const applyMode = (dark) => {
      const next = dark ? 'dark' : 'light';
      document.documentElement.dataset.mode = next;
      const tc = document.getElementById('theme-color');
      if (tc) tc.content = dark ? '#262522' : '#f5f3ea';
      try { localStorage.setItem('wd-mode', next); } catch (e) { /* private mode: not remembered */ }
    };
    const modeBtn = WDDayNight.create({ dark: isDark(), label: 'โหมดกลางคืน', onChange: (dark) => {
      if (typeof document.startViewTransition === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const r = modeBtn.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const maxR = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
        const vt = document.startViewTransition(() => applyMode(dark));
        vt.ready.then(() => {
          document.documentElement.animate(
            { clipPath: ['circle(0px at ' + cx + 'px ' + cy + 'px)', 'circle(' + maxR + 'px at ' + cx + 'px ' + cy + 'px)'] },
            { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
          );
        }).catch(() => {});
      } else {
        applyMode(dark);
      }
    } });
    const bar = h('header', { class: 'topbar' },
      h('div', { class: 'topbar-inner container' },
        h('a', { class: 'wordmark', href: '#', onclick: (e) => { e.preventDefault(); goToDate(D.today()); } },
          'บันทึกฝึกงาน', h('span', { class: 'wordmark-year num', text: String(D.thaiYear(D.parseISO(D.today()).getFullYear())) })),
        tabs, search, modeBtn, statusEl));
    mainEl = h('main', { class: 'main container', id: 'main' });
    toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    root.append(bar, mainEl, toastEl);
    if (typeof WDSearchBox !== 'undefined') WDSearchBox.mount(search);
    renderStatus();
  }

  let lastTab = null;
  // the pink drum under the current tab slides to the tab you pick
  function moveTabInk() {
    const nav = root && root.querySelector('.tabs');
    const cur = nav && nav.querySelector('[aria-current="page"]');
    if (!nav || !cur) return;
    let ink = nav.querySelector('.tab-ink');
    const first = !ink;
    if (first) { ink = h('span', { class: 'tab-ink', 'aria-hidden': 'true' }); ink.style.transition = 'none'; nav.appendChild(ink); }
    const to = { x: cur.offsetLeft, y: cur.offsetTop, w: cur.offsetWidth };
    const place = (p) => { ink.style.transform = 'translate(' + p.x + 'px, ' + p.y + 'px) scaleX(' + p.w / 100 + ')'; };
    place(to);
    if (first) { void ink.offsetWidth; ink.style.transition = ''; }
  }
  window.addEventListener('resize', () => moveTabInk());
  function render(opts = {}) {
    if (!mainEl) return;
    for (const b of root.querySelectorAll('.tabs .tab')) {
      const t = TABS.find((x) => x.label === b.textContent);
      if (t) { if (t.id === state.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    }
    const tabChanged = lastTab !== state.tab;
    if (tabChanged) {
      // the new page slides in from the side of the tab that was picked
      const from = TABS.findIndex((t) => t.id === lastTab), to = TABS.findIndex((t) => t.id === state.tab);
      mainEl.dataset.dir = from < 0 || to > from ? 'next' : 'prev';
      clear(mainEl); lastTab = state.tab;
    }
    moveTabInk();
    const views = {
      calendar: typeof WDCalendarView !== 'undefined' ? WDCalendarView : null,
      tasks: typeof WDTasksView !== 'undefined' ? WDTasksView : null,
      summary: typeof WDSummaryView !== 'undefined' ? WDSummaryView : null,
      settings: typeof WDSettings !== 'undefined' ? WDSettings : null,
    };
    const v = views[state.tab];
    if (v) v.render(mainEl, Object.assign({ fresh: tabChanged }, opts));
    if (tabChanged) WDDom.replay(mainEl, 'view-enter');
    writeHash();
  }

  // ---------- boot
  async function boot() {
    root = document.getElementById('app');
    const info = await WDStorage.init();
    if (info.state !== 'ready') {
      WDSettings.renderWelcome(root, info, start);
      return;
    }
    await start();
  }
  async function start() {
    try {
      state.data = await WDStorage.load();
    } catch (e) {
      WDSettings.renderWelcome(root, { state: 'error', message: e.message }, start);
      return;
    }
    readHash();
    renderShell();
    lastTab = null;
    render();
    // links in read-only notes (the weekly summary) open in a new tab, never in place of the diary
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('.rich a[href]');
      if (!a) return;
      e.preventDefault();
      window.open(a.href, '_blank', 'noopener');
    });
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('beforeunload', (e) => {
      if (state.dirty) { flush(); e.preventDefault(); e.returnValue = ''; }
    });
  }

  // ---------- app-styled dialogs (replacing browser confirm/alert)
  function confirmDialog({ title, message, confirmLabel = 'ยืนยัน', cancelLabel = 'ยกเลิก', danger = false }) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        if (dlg.open) dlg.close();
        dlg.remove();
        resolve(val);
      };
      const okBtn = h('button', { type: 'button', class: 'btn ' + (danger ? 'btn-danger-fill' : 'btn-primary'), text: confirmLabel, onclick: () => done(true) });
      const dlg = h('dialog', { class: 'dialog', 'aria-labelledby': 'dlg-title' },
        h('h2', { id: 'dlg-title', text: title || 'ยืนยันการทำรายการ' }),
        h('p', { text: message }),
        h('div', { class: 'dialog-actions' },
          h('button', { type: 'button', class: 'btn btn-quiet', text: cancelLabel, onclick: () => done(false) }),
          okBtn));
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
      dlg.addEventListener('click', (e) => { if (e.target === dlg) done(false); });
      document.body.appendChild(dlg);
      dlg.showModal();
      okBtn.focus();
    });
  }
  function alertDialog({ title, message, okLabel = 'ตกลง' }) {
    return new Promise((resolve) => {
      const done = () => { if (dlg.open) dlg.close(); dlg.remove(); resolve(); };
      const okBtn = h('button', { type: 'button', class: 'btn btn-primary', text: okLabel, onclick: done });
      const dlg = h('dialog', { class: 'dialog', 'aria-labelledby': 'dlg-alert-title' },
        h('h2', { id: 'dlg-alert-title', text: title || 'แจ้งเตือน' }),
        h('p', { text: message }),
        h('div', { class: 'dialog-actions' }, okBtn));
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(); });
      dlg.addEventListener('click', (e) => { if (e.target === dlg) done(); });
      document.body.appendChild(dlg);
      dlg.showModal();
      okBtn.focus();
    });
  }

  const api = { state, mutate, undoable, flush, render, setTab, goToDate, openTask, toast, setSelected, boot, confirmDialog, alertDialog,
    replaceData(data) { state.data = M.normalizeData(data); scheduleSave(); lastTab = null; render(); } };
  document.addEventListener('DOMContentLoaded', boot);
  return api;
})();
