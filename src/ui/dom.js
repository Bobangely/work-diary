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

  // A1: cards lean a little toward the pointer; off under reduced motion and on touch
  function tilt(container, selector, max = 7) {
    if (!container || container._tilt) return;
    container._tilt = true;
    container.addEventListener('pointermove', (e) => {
      if (calm() || e.pointerType === 'touch') return;
      const card = e.target.closest && e.target.closest(selector);
      if (!card || !container.contains(card)) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', (px * max).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-py * max).toFixed(2) + 'deg');
      card.style.setProperty('--px', (px * 2).toFixed(2));
      card.style.setProperty('--py', (py * 2).toFixed(2));
    });
    container.addEventListener('pointerout', (e) => {
      const card = e.target.closest && e.target.closest(selector);
      if (card && !card.contains(e.relatedTarget)) { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); card.style.removeProperty('--px'); card.style.removeProperty('--py'); }
    });
  }

  return { h, append, clear, fill, datalist, progressBar, setProgress, latenessBadge, statusTag, replay, celebrate, paperWord, tilt };
})();
