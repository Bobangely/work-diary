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
  return { h, append, clear, fill, datalist, progressBar, setProgress, latenessBadge, statusTag, replay };
})();
