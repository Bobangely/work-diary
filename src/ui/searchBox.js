// WDSearchBox — top-bar search with a results dropdown.
const WDSearchBox = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates, M = WDModel;

  function highlight(snippet, q) {
    const i = snippet.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return [snippet];
    return [snippet.slice(0, i), h('mark', { text: snippet.slice(i, i + q.length) }), snippet.slice(i + q.length)];
  }

  function mount(slot) {
    const input = h('input', { type: 'search', class: 'search-input', placeholder: 'ค้นหาบันทึกและงาน', 'aria-label': 'ค้นหาบันทึกและงาน',
      role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'search-results', autocomplete: 'off' });
    const box = h('div', { class: 'search-results', id: 'search-results', role: 'listbox', hidden: true });
    let timer = null;
    const close = () => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); };
    const pick = (r) => {
      close();
      if (r.type === 'day') WDApp.goToDate(r.date);
      else WDApp.openTask(r.taskId);
    };
    function run() {
      const q = input.value.trim();
      const results = WDSearch.search(WDApp.state.data, q);
      if (q.length < 2) { close(); return; }
      fill(box, results.length ? results.map((r) => h('button', { type: 'button', class: 'search-hit', role: 'option', onclick: () => pick(r) },
        h('span', { class: 'hit-meta' },
          h('span', { class: 'num', text: D.formatThai(r.date, { weekday: true }) }),
          h('span', { class: 'muted', text: r.type === 'day' ? 'บันทึก' + M.SLOT_LABEL[r.slot] : 'งาน: ' + r.title })),
        h('span', { class: 'hit-snippet' }, highlight(r.snippet, q))))
        : WDDom.emptyState({ kind: 'tray', sub: 'ไม่พบ "' + q + '"', small: true }));
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });
    input.addEventListener('focus', () => { if (input.value.trim().length >= 2) run(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { close(); input.blur(); }
      if (e.key === 'ArrowDown') { const f = box.querySelector('.search-hit'); if (f) { e.preventDefault(); f.focus(); } }
      if (e.key === 'Enter') { const f = box.querySelector('.search-hit'); if (f) f.click(); }
    });
    box.addEventListener('keydown', (e) => {
      const hits = [...box.querySelectorAll('.search-hit')];
      const i = hits.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < hits.length - 1) { e.preventDefault(); hits[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? hits[i - 1] : input).focus(); }
      if (e.key === 'Escape') { close(); input.focus(); }
    });
    document.addEventListener('click', (e) => { if (!slot.contains(e.target)) { close(); if (!input.value) slot.classList.remove('is-open'); } });
    // on a narrow screen the box folds behind a magnifier until it is wanted
    const toggle = h('button', { type: 'button', class: 'search-toggle', 'aria-label': 'ค้นหาบันทึกและงาน',
      html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
      onclick: () => { slot.classList.add('is-open'); input.focus(); } });
    input.addEventListener('blur', () => setTimeout(() => { if (!input.value && !slot.contains(document.activeElement)) slot.classList.remove('is-open'); }, 150));
    fill(slot, toggle, input, box);
  }
  return { mount };
})();
