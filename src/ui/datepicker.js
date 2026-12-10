// WDDatePicker — a date field in the app's own look: Thai months, Buddhist years, weeks from Monday,
// and an empty state ("ยังไม่กำหนด") for dates that are set later, such as a due date.
const WDDatePicker = (() => {
  const { h, fill } = WDDom;
  const D = WDDates;
  const DAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
  let openOne = null, openWrap = null;
  document.addEventListener('mousedown', (e) => { if (openOne && openWrap && !openWrap.contains(e.target)) openOne(); });

  // field({ id, name, value, required, placeholder, label, onChange }) → element with .value
  function field(opts) {
    let value = opts.value || '';
    const hidden = h('input', { type: 'hidden', name: opts.name || null, value });
    const text = h('span', { class: 'dp-text' });
    const btn = h('button', { type: 'button', class: 'dp-btn', id: opts.id || null, 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
      h('span', { class: 'dp-icon', 'aria-hidden': 'true', html: CAL_ICON }), text);
    const pop = h('div', { class: 'dp-pop', role: 'dialog', 'aria-label': opts.label || 'เลือกวันที่', hidden: true });
    const wrap = h('div', { class: 'dp' }, btn, pop, hidden);
    let view = null;

    const paint = () => {
      text.textContent = value ? D.formatThai(value, { weekday: true }) : (opts.placeholder || 'ยังไม่กำหนด');
      btn.classList.toggle('is-empty', !value);
      hidden.value = value;
      btn.setAttribute('aria-label', (opts.label || 'วันที่') + ': ' + (value ? D.formatThai(value, { long: true }) : 'ยังไม่กำหนด'));
    };
    const set = (v) => {
      value = v || '';
      paint();
      close();
      if (opts.onChange) opts.onChange(value || null);
      btn.focus();
    };
    const renderMonth = (dir) => {
      const { y, m0 } = view;
      const grid = D.monthGrid(y, m0);
      const today = D.today();
      const cells = grid.map((iso) => {
        const d = D.parseISO(iso);
        return h('button', { type: 'button', class: 'dp-day' + (d.getMonth() !== m0 ? ' is-out' : '') + (iso === today ? ' is-today' : '') + (iso === value ? ' is-picked' : ''),
          'aria-label': D.formatThai(iso, { long: true, weekday: true }), 'aria-pressed': iso === value ? 'true' : 'false', dataset: { iso },
          text: String(d.getDate()), onclick: () => set(iso) });
      });
      const shift = (n) => { const d = new Date(y, m0 + n, 1); view = { y: d.getFullYear(), m0: d.getMonth() }; renderMonth(n > 0 ? 'next' : 'prev'); };
      const gridEl = h('div', { class: 'dp-grid' }, cells);
      if (dir) gridEl.dataset.dir = dir;
      fill(pop,
        h('div', { class: 'dp-head' },
          h('button', { type: 'button', class: 'dp-nav', 'aria-label': 'เดือนก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => shift(-1) }),
          h('span', { class: 'dp-month' }, D.thaiMonthLong(m0) + ' ', h('span', { class: 'num', text: String(D.thaiYear(y)) })),
          h('button', { type: 'button', class: 'dp-nav', 'aria-label': 'เดือนถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => shift(1) })),
        h('div', { class: 'dp-week', 'aria-hidden': 'true' }, DAYS.map((x) => h('span', { text: x }))),
        gridEl,
        h('div', { class: 'dp-foot' },
          opts.required ? h('span') : h('button', { type: 'button', class: 'dp-link', text: 'ไม่กำหนด', onclick: () => set('') }),
          h('button', { type: 'button', class: 'dp-link is-strong', text: 'วันนี้', onclick: () => set(D.today()) })));
    };
    const open = () => {
      if (openOne && openOne !== close) openOne();
      const base = D.parseISO(value || D.today());
      view = { y: base.getFullYear(), m0: base.getMonth() };
      renderMonth();
      pop.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      openOne = close; openWrap = wrap;
      const target = pop.querySelector('.dp-day.is-picked') || pop.querySelector('.dp-day.is-today') || pop.querySelector('.dp-day:not(.is-out)');
      if (target) target.focus();
    };
    function close() {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (openOne === close) { openOne = null; openWrap = null; }
    }
    btn.addEventListener('click', () => (pop.hidden ? open() : close()));
    pop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); btn.focus(); return; }
      const cur = document.activeElement;
      if (!cur || !cur.classList.contains('dp-day')) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!step) return;
      e.preventDefault();
      const iso = D.addDays(cur.dataset.iso, step);
      let next = pop.querySelector('.dp-day[data-iso="' + iso + '"]');
      if (!next) { const d = D.parseISO(iso); view = { y: d.getFullYear(), m0: d.getMonth() }; renderMonth(step > 0 ? 'next' : 'prev'); next = pop.querySelector('.dp-day[data-iso="' + iso + '"]'); }
      if (next) next.focus();
    });
    paint();
    Object.defineProperty(wrap, 'value', { get: () => value, set: (v) => { value = v || ''; paint(); } });
    return wrap;
  }

  // lucide "calendar" (ISC licence), inline so the page stays offline
  const CAL_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>';

  return { field };
})();
