// WDDom — tiny DOM builder shared by the UI modules.
const WDDom = (() => {
  if (typeof module !== 'undefined') return {};
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    append(el, children);
    return el;
  }
  function append(el, children) {
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return el;
  }
  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  }
  function fill(el, ...children) {
    return append(clear(el), children);
  }
  function datalist(id, values) {
    return h('datalist', { id }, values.map((v) => h('option', { value: v })));
  }
  function progressBar(done, total) {
    const el = h('span', { class: 'progress', role: 'img' },
      h('span', { class: 'progress-track' }, h('span', { class: 'progress-fill' })),
      h('span', { class: 'progress-num num' }));
    paintProgress(el, { done, total });
    return el;
  }
  function paintProgress(el, p) {
    el.classList.toggle('is-empty', !p.total);
    el.classList.toggle('is-full', p.total > 0 && p.done === p.total);
    el.setAttribute('aria-label', p.total ? 'เช็กลิสต์เสร็จ ' + p.done + ' จาก ' + p.total + ' ข้อ' : 'ยังไม่มีเช็กลิสต์');
    el.querySelector('.progress-fill').style.transform = 'scaleX(' + (p.total ? p.done / p.total : 0) + ')';
    el.querySelector('.progress-num').textContent = p.total ? p.done + '/' + p.total : 'ยังไม่มีเช็กลิสต์';
  }
  // update the bar inside a card in place, so the fill slides to its new length and the count bumps
  function setProgress(root, p) {
    const el = root && root.querySelector('.progress');
    if (!el) return;
    const before = el.querySelector('.progress-num').textContent;
    paintProgress(el, p);
    if (before !== el.querySelector('.progress-num').textContent) replay(el, 'is-bumping', 700);
  }
  function latenessBadge(l) {
    if (!l) return null;
    if (l.kind === 'ontime') return h('span', { class: 'badge badge-ok', text: 'ทันกำหนด' });
    if (l.kind === 'late') return h('span', { class: 'badge badge-bad', text: 'เลท ' + l.days + ' วัน' });
    return h('span', { class: 'badge badge-bad', text: 'เลยกำหนด ' + l.days + ' วัน' });
  }
  function statusTag(status) {
    return h('span', { class: 'status status-' + status, text: WDModel.STATUS_LABEL[status] });
  }
  // restart a CSS animation class (motion is state: it plays when the state changes)
  // the class clears itself once the move has played, so later re-renders stay still
  function replay(el, cls, ms = 1100) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    clearTimeout(el['_t_' + cls]);
    el['_t_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
  }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // A2: a task is done. A stamp lands on it and capsule pills burst out from its middle, then clear away.
  function celebrate(anchor, label = 'เสร็จแล้ว') {
    if (!anchor || !anchor.isConnected) return;
    const r = anchor.getBoundingClientRect();
    const x = r.left + window.scrollX + r.width / 2, y = r.top + window.scrollY + r.height / 2;
    const layer = h('div', { class: 'party', 'aria-hidden': 'true', style: 'left:' + x + 'px;top:' + y + 'px' });
    const stamp = h('span', { class: 'party-stamp', text: label });
    layer.appendChild(stamp);
    document.body.appendChild(layer);
    if (typeof WDSound !== 'undefined') WDSound.play('chime');
    if (calm()) { setTimeout(() => layer.remove(), 900); return; }
    const kinds = ['pill-note', 'pill-task', 'pill-due', 'pill-mint'];
    for (let i = 0; i < 18; i++) {
      const p = h('i', { class: 'pill party-pill ' + kinds[i % 4] });
      layer.appendChild(p);
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.4, d = 60 + Math.random() * 70;
      p.animate([
        { opacity: 1, transform: 'translate(-50%, -50%) rotate(0deg) scale(0.6)' },
        { opacity: 1, transform: 'translate(calc(-50% + ' + Math.cos(a) * d * 0.7 + 'px), calc(-50% + ' + Math.sin(a) * d * 0.7 + 'px)) rotate(' + (a * 90) + 'deg) scale(1)', offset: 0.6 },
        { opacity: 0, transform: 'translate(calc(-50% + ' + Math.cos(a) * d + 'px), calc(-50% + ' + (Math.sin(a) * d + 30) + 'px)) rotate(' + (a * 180) + 'deg) scale(0.9)' },
      ], { duration: 900 + Math.random() * 250, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    }
    setTimeout(() => layer.remove(), 1400);
  }

  // B2: an empty place says so in cut-paper letters that bounce when pointed at
  function paperWord(word, line, action) {
    const colors = ['is-pear', 'is-sky', 'is-coral', 'is-mint'];
    const parts = Array.from(word.match(/[\u0E00-\u0E7F][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*|./g) || []);
    return h('div', { class: 'paper-empty' },
      h('div', { class: 'paper-word', 'aria-label': word }, parts.map((ch, i) => h('span', { class: colors[i % 4], style: '--n:' + i, 'aria-hidden': 'true', text: ch }))),
      line ? h('p', { class: 'paper-line', text: line }) : null,
      action || null);
  }

  // line drawings for empty places: a coffee cup beside a fountain pen, or an empty letter tray
  const svgOpen = '<svg viewBox="0 0 120 84" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">';
  const EMPTY_ART = {
    desk: svgOpen
      + '<g class="es-steam"><path d="M34 26c-4-5 4-8 0-14"/><path d="M46 24c-4-5 4-8 0-14"/></g>'
      + '<path class="es-tint" d="M20 34h40v18a14 14 0 0 1-14 14H34a14 14 0 0 1-14-14z"/><path d="M60 39h5a8 8 0 0 1 0 16h-6"/><path d="M14 73h54"/>'
      + '<path class="es-ink" d="M76 74c6-5 9 4 15 0s8 2 13-1"/>'
      + '<g class="es-pen"><path class="es-tint-2" d="m102 18 9 9-19 23-12-11z"/><path d="m80 39 12 11-17 12z"/><path d="m75 62 9-11"/></g></svg>',
    tray: svgOpen
      + '<g class="es-sheet"><path class="es-paper" d="M38 12h34l12 12v32H38z"/><path d="M72 12v12h12"/><path class="es-ink" d="M47 30h22M47 38h28"/></g>'
      + '<path class="es-tray" d="M14 46h24l6 10h32l6-10h24v22a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z"/><path d="m14 46 10-16M106 46 96 30"/></svg>',
  };
  // kind picks the drawing; a title is spelled in the cut-paper letters; small fits a column, a popover or a dropdown
  function emptyState({ kind = 'tray', title, sub, action, small = false }) {
    const art = h('span', { class: 'empty-art is-' + kind, 'aria-hidden': 'true', html: EMPTY_ART[kind] });
    if (small) return h('div', { class: 'empty-mini' }, art, sub ? h('p', { text: sub }) : null, action || null);
    const box = paperWord(title, sub, action);
    box.prepend(art);
    return box;
  }

  // A1: cards lean a little toward the pointer; zero-lag tracking while moving, smooth spring settle on release
  function tilt(container, selector, max = 7) {
    if (!container || container._tilt) return;
    container._tilt = true;
    container.addEventListener('pointermove', (e) => {
      if (calm() || e.pointerType === 'touch') return;
      const card = e.target.closest && e.target.closest(selector);
      if (!card || !container.contains(card)) return;
      card.classList.add('is-tilting');
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', (px * max).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-py * max).toFixed(2) + 'deg');
      card.style.setProperty('--px', (px * 2).toFixed(2));
      card.style.setProperty('--py', (py * 2).toFixed(2));
    });
    container.addEventListener('pointerout', (e) => {
      const card = e.target.closest && e.target.closest(selector);
      if (card && !card.contains(e.relatedTarget)) {
        card.classList.remove('is-tilting');
        card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); card.style.removeProperty('--px'); card.style.removeProperty('--py');
      }
    });
  }

  // FLIP animation: smoothly glides rows or cards from their old rects to their new positions
  function flip(container, selector, mutateFn) {
    if (!container || calm()) { mutateFn(); return; }
    const before = new Map();
    container.querySelectorAll(selector).forEach((el) => {
      if (el.dataset.id) before.set(el.dataset.id, el.getBoundingClientRect());
    });
    mutateFn();
    if (!before.size) return;
    container.querySelectorAll(selector).forEach((el) => {
      const old = el.dataset.id && before.get(el.dataset.id);
      if (!old) return;
      const now = el.getBoundingClientRect();
      const dx = old.left - now.left, dy = old.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate([
        { transform: 'translate(' + dx + 'px, ' + dy + 'px)' },
        { transform: 'none' },
      ], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    });
  }

  // Daily mood ink stamps: custom crisp SVG icons (no raw emojis), palette-grounded
  const MOOD_LIST = [
    { id: 'flow', label: 'ลื่นปรื๊ด', color: 'var(--color-mint)', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/></svg>' },
    { id: 'fire', label: 'งานเดือด', color: 'var(--color-accent-3)', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/></svg>' },
    { id: 'focus', label: 'โฟกัสจัด', color: 'var(--day-4)', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/></svg>' },
    { id: 'bug', label: 'ติดบั๊ก', color: 'var(--day-3)', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/></svg>' },
    { id: 'proud', label: 'ภูมิใจ', color: 'var(--color-accent)', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' },
  ];
  const moodMeta = (id) => MOOD_LIST.find((m) => m.id === id) || null;

  return { h, append, clear, fill, datalist, progressBar, setProgress, latenessBadge, statusTag, replay, celebrate, paperWord, emptyState, tilt, flip, MOOD_LIST, moodMeta };
})();
