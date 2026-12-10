// WDExtras — the internship rail, the Wrapped recap, the Ctrl/⌘+K palette, the evening wrap card and due-date tags.
const WDExtras = (() => {
  if (typeof module !== 'undefined') return {};
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel, I = WDInsights, S = WDSanitize;

  const TRAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/></svg>';

  function workday() {
    const custom = WDApp.state.data.settings.customHolidays;
    return (iso) => !D.isWeekend(iso) && !WDHolidays.forRange(iso, iso, custom)[iso];
  }
  const progress = () => I.internship(WDApp.state.data.settings.internship, D.today(), workday());

  // ---------- 1. the internship rail: a little train runs from the first day to the last, stations for milestones
  function rail() {
    const p = progress();
    if (!p) return null;
    const head = p.state === 'before' ? ['อีก ', h('b', { class: 'num', text: String(D.diffDays(D.today(), p.start)) }), ' วันเริ่มฝึกงาน']
      : p.state === 'after' ? ['จบฝึกงานแล้ว ', h('b', { class: 'num', text: String(p.total) }), ' วันทำงาน']
        : ['เหลือ ', h('b', { class: 'num', text: String(p.left) }), ' วันทำงาน'];
    const track = h('div', { class: 'rail-track', role: 'img', 'aria-label': 'ฝึกงานไปแล้ว ' + p.done + ' จาก ' + p.total + ' วันทำงาน' },
      h('span', { class: 'rail-done', style: '--p:' + p.pct.toFixed(1) }),
      p.milestones.map((m) => h('span', { class: 'rail-station' + (m.passed ? ' is-passed' : ''), style: '--at:' + m.pct.toFixed(1) + '%', title: m.label + ' ' + D.formatThai(m.date) },
        h('span', { class: 'rail-station-label', text: m.label }))),
      h('span', { class: 'rail-station is-end', style: '--at:100%', title: 'วันสุดท้าย ' + D.formatThai(p.end) }, h('span', { class: 'rail-station-label', text: 'ปลายทาง' })),
      h('span', { class: 'rail-run', style: '--p:' + p.pct.toFixed(1) }, h('span', { class: 'rail-train', html: TRAIN })));
    const el = h('section', { class: 'rail sheet', 'aria-label': 'ช่วงฝึกงาน' },
      h('div', { class: 'rail-text' },
        h('p', { class: 'rail-head' }, head),
        h('p', { class: 'muted small num', text: D.formatThai(p.start) + ' – ' + D.formatThai(p.end) })),
      track,
      h('button', { type: 'button', class: 'btn' + (p.state === 'after' ? ' btn-primary' : ''), text: 'ดูสรุปฝึกงาน', onclick: openWrapped }));
    // the train sets off from the start each time the page opens
    requestAnimationFrame(() => el.classList.add('is-running'));
    return el;
  }

  // ---------- 2. Wrapped: the internship so far, one big fact a slide
  function openWrapped() {
    const data = WDApp.state.data;
    const p = progress();
    const firstDay = [...Object.keys(data.days), ...data.tasks.map((t) => t.receivedDate)].sort()[0] || D.today();
    const start = p ? p.start : firstDay;
    const end = p && p.state === 'after' ? p.end : D.today();
    const w = I.wrapped(data, start, end);
    const big = (n) => h('b', { class: 'wr-big num', text: String(n) });
    const slides = [
      { c: 0, kicker: D.formatThai(start) + ' – ' + D.formatThai(end), body: [h('span', { class: 'wr-title', text: 'สรุปการฝึกงาน' }), h('span', { class: 'wr-line', text: p ? 'ผ่านมาแล้ว ' + p.done + ' จาก ' + p.total + ' วันทำงาน' : 'ตั้งแต่วันแรกที่จด' })] },
      { c: 1, body: [h('span', { class: 'wr-line', text: 'จดบันทึกไป' }), big(w.daysWritten), h('span', { class: 'wr-line', text: 'วัน รวม ' + w.lines + ' บรรทัด' })] },
      { c: 2, body: [h('span', { class: 'wr-line', text: 'ได้รับงาน ' + w.tasksReceived + ' ชิ้น ทำเสร็จ' }), big(w.tasksDone), h('span', { class: 'wr-line', text: w.tasksDone ? 'ทันกำหนด ' + w.onTime + ' ชิ้น' : 'งานแรกกำลังจะเสร็จ' })] },
      { c: 3, body: [h('span', { class: 'wr-line', text: 'ติ๊กเช็กลิสต์ไป' }), big(w.ticked), h('span', { class: 'wr-line', text: 'ข้อ' })] },
      w.topApp && w.topApp.count >= 2 ? { c: 4, body: [h('span', { class: 'wr-line', text: 'งานที่แตะบ่อยที่สุด' }), h('b', { class: 'wr-big wr-word', text: w.topApp.name }), h('span', { class: 'wr-line', text: w.topApp.count + ' งาน' })] } : null,
      w.busiest ? { c: 5, body: [h('span', { class: 'wr-line', text: 'วันที่จดเยอะที่สุด' }), h('b', { class: 'wr-big wr-word', text: D.formatThai(w.busiest.date, { weekday: true }) }), h('span', { class: 'wr-line', text: w.busiest.lines + ' บรรทัด' }),
        h('button', { type: 'button', class: 'btn', text: 'ไปดูวันนั้น', onclick: () => { close(); WDApp.goToDate(w.busiest.date); } })] } : null,
      { c: 6, body: [h('span', { class: 'wr-title', text: 'จดต่อไปนะ' }), h('span', { class: 'wr-line', text: 'ทุกบรรทัดที่จดคือหลักฐานว่าได้ทำอะไรมาบ้าง' })] },
    ].filter(Boolean);
    let at = 0;
    const stage = h('div', { class: 'wr-stage' });
    const dots = h('div', { class: 'wr-dots', 'aria-hidden': 'true' }, slides.map(() => h('i')));
    const show = (n, dir) => {
      at = Math.max(0, Math.min(slides.length - 1, n));
      const s = slides[at];
      const card = h('div', { class: 'wr-slide', style: '--c: var(--day-' + s.c + ')', dataset: { dir: dir || 'next' } },
        s.kicker ? h('span', { class: 'wr-kicker num', text: s.kicker }) : null, s.body);
      fill(stage, card);
      [...dots.children].forEach((d, i) => d.classList.toggle('is-on', i === at));
      prev.disabled = at === 0;
      next.textContent = at === slides.length - 1 ? 'ปิด' : 'ถัดไป';
    };
    const prev = h('button', { type: 'button', class: 'btn btn-quiet', text: 'ก่อนหน้า', onclick: () => show(at - 1, 'prev') });
    const next = h('button', { type: 'button', class: 'btn btn-primary', text: 'ถัดไป', onclick: () => (at === slides.length - 1 ? close() : show(at + 1, 'next')) });
    const dlg = h('dialog', { class: 'wrapped', 'aria-label': 'สรุปการฝึกงาน' },
      h('button', { type: 'button', class: 'btn btn-quiet btn-icon wr-close', 'aria-label': 'ปิด', text: '×', onclick: () => close() }),
      stage, h('div', { class: 'wr-nav' }, prev, dots, next));
    function close() { dlg.close(); dlg.remove(); }
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); if (at < slides.length - 1) show(at + 1, 'next'); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1, 'prev'); }
    });
    dlg.addEventListener('close', () => dlg.remove());
    document.body.appendChild(dlg);
    show(0);
    dlg.showModal();
    next.focus();
  }

  // ---------- 6. Ctrl/⌘+K: jump anywhere or add a task without the mouse
  function openPalette() {
    if (document.querySelector('.palette[open]')) return;
    const data = WDApp.state.data;
    const input = h('input', { class: 'palette-input', type: 'text', placeholder: 'พิมพ์ชื่องาน คำในบันทึก หรือ + ชื่องานใหม่', 'aria-label': 'ค้นหาหรือสั่งงาน', autocomplete: 'off' });
    const list = h('ul', { class: 'palette-list', role: 'listbox', id: 'palette-list' });
    input.setAttribute('aria-controls', 'palette-list');
    let items = [], sel = 0;
    const COMMANDS = [
      { label: 'ไปวันนี้', hint: 'ปฏิทิน', run: () => WDApp.goToDate(D.today()) },
      { label: 'เปิดตารางงาน', hint: 'หน้า', run: () => WDApp.setTab('tasks') },
      { label: 'เปิดสรุปสัปดาห์', hint: 'หน้า', run: () => WDApp.setTab('summary') },
      { label: 'เปิดตั้งค่า', hint: 'หน้า', run: () => WDApp.setTab('settings') },
      { label: 'ดูสรุปฝึกงาน', hint: 'Wrapped', run: openWrapped },
    ];
    const build = () => {
      const q = input.value.trim();
      items = [];
      if (q.startsWith('+')) {
        const title = q.slice(1).trim();
        if (title) items.push({ label: 'เพิ่มงานใหม่ "' + title + '"', hint: 'ได้รับวันนี้', run: () => {
          const slot = new Date().getHours() < 12 ? 'morning' : 'afternoon';
          WDApp.mutate((d) => M.createTask(d, { title, receivedDate: D.today(), receivedSlot: slot }));
          WDApp.goToDate(D.today());
          WDApp.toast('เพิ่มงาน "' + title + '" แล้ว');
        } });
      } else {
        const ql = q.toLowerCase();
        items.push(...COMMANDS.filter((c) => !ql || c.label.toLowerCase().includes(ql)));
        if (q.length >= 1) {
          items.push(...M.sortTasks(data.tasks.filter((t) => WDSearch.taskMatches ? WDSearch.taskMatches(t, q) : M.taskLabel(t).toLowerCase().includes(ql)))
            .slice(0, 6).map((t) => ({ label: M.taskLabel(t), hint: M.STATUS_LABEL[t.status], run: () => WDApp.openTask(t.id) })));
        }
        if (q.length >= 2) {
          items.push(...WDSearch.search(data, q).filter((r) => r.type === 'day').slice(0, 5)
            .map((r) => ({ label: r.snippet, hint: D.formatThai(r.date) + (r.slot === 'morning' ? ' เช้า' : ' บ่าย'), run: () => WDApp.goToDate(r.date) })));
        }
      }
      sel = Math.min(sel, Math.max(0, items.length - 1));
      fill(list, items.length ? items.map((it, i) => h('li', { role: 'option', id: 'pal-' + i, class: 'palette-item' + (i === sel ? ' is-sel' : ''), 'aria-selected': i === sel ? 'true' : 'false',
        onmousemove: () => { if (sel !== i) { sel = i; paint(); } }, onclick: () => go(i) },
      h('span', { class: 'palette-label', text: it.label }), h('span', { class: 'palette-hint', text: it.hint || '' })))
        : h('li', { class: 'palette-empty', text: 'ไม่เจอ ลองคำอื่น หรือขึ้นต้นด้วย + เพื่อเพิ่มงาน' }));
      input.setAttribute('aria-activedescendant', items.length ? 'pal-' + sel : '');
    };
    const paint = () => [...list.children].forEach((li, i) => { li.classList.toggle('is-sel', i === sel); li.setAttribute('aria-selected', i === sel ? 'true' : 'false'); });
    const go = (i) => { const it = items[i]; if (!it) return; close(); it.run(); };
    input.addEventListener('input', () => { sel = 0; build(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, items.length); paint(); list.children[sel] && list.children[sel].scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + items.length) % Math.max(1, items.length); paint(); list.children[sel] && list.children[sel].scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'Enter') { e.preventDefault(); go(sel); }
    });
    const dlg = h('dialog', { class: 'palette', 'aria-label': 'ค้นหาหรือสั่งงาน' },
      h('div', { class: 'palette-box' }, input, list,
        h('p', { class: 'palette-foot' }, h('kbd', { text: '↑↓' }), ' เลือก ', h('kbd', { text: 'Enter' }), ' เปิด ', h('kbd', { text: 'Esc' }), ' ปิด ', h('kbd', { text: '+' }), ' เพิ่มงาน')));
    function close() { if (dlg.open) dlg.close(); dlg.remove(); }
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    document.body.appendChild(dlg);
    build();
    dlg.showModal();
    input.focus();
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k' && WDApp.state.data) { e.preventDefault(); openPalette(); }
  });

  // ---------- 7. evening wrap: after five, an empty afternoon gets a nudge with today's open tasks as chips
  const EVE_KEY = 'wd-evening-dismiss';
  const opts = { forceEvening: false };
  function eveningCard(date, onPick) {
    const data = WDApp.state.data;
    const today = D.today();
    if (date !== today || (!opts.forceEvening && new Date().getHours() < 17) || !workday()(today)) return null;
    if (!S.isEmptyHtml(M.getDay(data, today).afternoon.notesHtml)) return null;
    try { if (localStorage.getItem(EVE_KEY) === today) return null; } catch (e) { /* private mode */ }
    const open = M.sortTasks(data.tasks.filter((t) => t.status === 'in_progress' || (t.status !== 'done' && t.receivedDate === today))).slice(0, 6);
    const card = h('aside', { class: 'evening', 'aria-label': 'ปิดวัน' },
      h('div', { class: 'evening-head' },
        h('p', { class: 'evening-title', text: 'ก่อนเลิกงาน วันนี้ทำอะไรไปบ้าง?' }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'ไว้ก่อน', onclick: () => {
          try { localStorage.setItem(EVE_KEY, today); } catch (e) { /* private mode */ }
          card.classList.add('is-leaving');
          setTimeout(() => card.remove(), 240);
        } })),
      open.length ? h('p', { class: 'muted small', text: 'กดงานที่ทำวันนี้ จะใส่ลงช่วงบ่ายให้เลย' }) : h('p', { class: 'muted small', text: 'เขียนสั้น ๆ ในช่วงบ่ายด้านล่างได้เลย' }),
      open.length ? h('div', { class: 'evening-chips' }, open.map((t) => h('button', { type: 'button', class: 'evening-chip', text: M.taskLabel(t), onclick: (e) => {
        e.currentTarget.classList.add('is-picked');
        e.currentTarget.disabled = true;
        onPick(t);
      } }))) : null);
    return card;
  }

  // ---------- 4. due tags tinted by how near the date is
  function dueTag(t, prefix = 'ส่ง ') {
    if (!t.dueDate) return null;
    const tone = I.dueTone(t, D.today());
    const d = D.diffDays(D.today(), t.dueDate);
    const say = tone === 'today' ? 'วันนี้' : tone === 'tomorrow' ? 'พรุ่งนี้' : D.formatThai(t.dueDate);
    return h('span', { class: 'due-tag num' + (tone ? ' is-' + tone : ''), title: tone === 'over' ? 'เลยกำหนดมา ' + (-d) + ' วัน' : tone ? 'อีก ' + d + ' วัน' : '', text: prefix + say });
  }

  return { rail, openWrapped, openPalette, eveningCard, dueTag, opts };
})();
