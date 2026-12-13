// WDEditor — always-editable rich-text field (heading, bold, bullet and numbered lists).
const WDEditor = (() => {
  if (typeof module !== 'undefined') return {};
  const S = WDSanitize;

  const TOOLS = [
    { cmd: 'heading', label: 'หัวข้อ', text: 'H', hint: 'พิมพ์ # แล้วเว้นวรรค' },
    { cmd: 'bold', label: 'ตัวหนา', text: 'B', hint: 'Ctrl/⌘ + B' },
    { cmd: 'insertUnorderedList', label: 'ลิสต์แบบจุด', text: '-', hint: 'พิมพ์ - แล้วเว้นวรรค' },
    { cmd: 'insertOrderedList', label: 'ลิสต์แบบตัวเลข', text: '1.', hint: 'พิมพ์ 1. แล้วเว้นวรรค' },
    { cmd: 'checklist', label: 'เช็กลิสต์', text: '☐', hint: 'พิมพ์ [] แล้วเว้นวรรค · คลิกกล่องหน้าบรรทัดเพื่อติ๊ก' },
  ];
  // what sits inside each button; on hover it acts out what the button does
  function face(t) {
    const f = document.createElement('span');
    f.className = 'rte-face';
    f.setAttribute('aria-hidden', 'true');
    const add = (cls, text) => { const x = document.createElement('span'); x.className = cls; if (text) x.textContent = text; f.appendChild(x); return x; };
    if (t.cmd === 'checklist') add('rte-box');
    else if (t.cmd === 'heading') { add('f-icon', 'H'); add('f-bar'); }
    else if (t.cmd === 'insertOrderedList' || t.cmd === 'insertUnorderedList') {
      add('f-icon', t.text);
      const mini = add('f-mini');
      for (const m of (t.cmd === 'insertOrderedList' ? ['1', '2', '3'] : ['-', '-', '-'])) { const i = document.createElement('i'); i.textContent = m; mini.appendChild(i); }
    } else add('f-icon', t.text);
    return f;
  }
  // the tooltip shows the line you are on as it will look after the press
  function previewOf(cmd, line) {
    const t = (line || '').trim().replace(/^[•\-*]\s*|^\d+\.\s*/, '').slice(0, 42) || 'ตัวอย่างข้อความ';
    const el = document.createElement('span');
    el.className = 'rte-tip-sample is-' + cmd;
    el.textContent = cmd === 'insertUnorderedList' ? '- ' + t : cmd === 'insertOrderedList' ? '1. ' + t : cmd === 'checklist' ? '☐ ' + t : t;
    return el;
  }

  function currentBlock(root) {
    const sel = window.getSelection();
    if (!sel.rangeCount) return null;
    let n = sel.anchorNode;
    while (n && n !== root) {
      if (n.nodeType === 1 && /^(P|DIV|H3|LI)$/.test(n.nodeName)) return n;
      n = n.parentNode;
    }
    return null;
  }
  function textBeforeCaret(block) {
    const sel = window.getSelection();
    if (!sel.rangeCount || !block) return '';
    const r = document.createRange();
    r.selectNodeContents(block);
    r.setEnd(sel.anchorNode, sel.anchorOffset);
    return r.toString();
  }
  function deleteChars(n) {
    for (let i = 0; i < n; i++) document.execCommand('delete', false);
  }

  // ---- line formatting done by hand: the browser's own list and heading commands
  // act on whole <br>-joined paragraphs and nest lists inside <p>, so a press could
  // hit the wrong lines or seem to do nothing. Here every visual line is its own block.
  const INLINE_BLOCKS = /^(P|DIV|H[1-6])$/;
  const mark = () => { const m = document.createElement('span'); m.setAttribute('data-wd-mark', ''); return m; };

  // drop two markers at the selection's ends; they ride along as the DOM is rebuilt
  function markSelection(root) {
    const sel = window.getSelection();
    if (!sel.rangeCount || !root.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0);
    const a = mark(), b = mark();
    const end = r.cloneRange(); end.collapse(false); end.insertNode(b);
    const start = r.cloneRange(); start.collapse(true); start.insertNode(a);
    return { a, b };
  }
  function restoreSelection(m, keepRange) {
    if (!m) return;
    const sel = window.getSelection();
    const r = document.createRange();
    if (keepRange && m.a !== m.b) { r.setStartAfter(m.a); r.setEndBefore(m.b); } else { r.setStartAfter(m.b); r.collapse(true); }
    sel.removeAllRanges(); sel.addRange(r);
    m.a.remove(); m.b.remove();
  }

  // rebuild the editor so its children are only p, h3, ul and ol, and every <br> starts a new line
  function normalize(root) {
    const out = [];
    let line = null, list = null, opened = 0;
    const open = (ctx) => {
      opened++;
      if (ctx.tag === 'LI') {
        if (!list || list.nodeName !== ctx.listTag) { list = document.createElement(ctx.listTag); out.push(list); }
        line = document.createElement('li');
        if (ctx.check != null) line.setAttribute('data-check', ctx.check);
        list.appendChild(line);
      } else {
        list = null;
        line = document.createElement(ctx.tag);
        out.push(line);
      }
    };
    const block = (node, ctx) => {
      line = null;
      const n0 = opened;
      walk(node, ctx);
      if (opened === n0) open(ctx);
      line = null;
    };
    const walk = (node, ctx) => {
      for (const c of [...node.childNodes]) {
        const tag = c.nodeType === 1 ? c.nodeName : '';
        if (tag === 'BR') { if (!line) open(ctx); line = null; }
        // a <p></p> with nothing in it takes no room on screen (left behind when a list sat inside a p), so it goes
        else if (INLINE_BLOCKS.test(tag) && !c.childNodes.length) continue;
        else if (INLINE_BLOCKS.test(tag)) block(c, ctx.tag === 'LI' ? ctx : { tag: /^H/.test(tag) ? 'H3' : 'P' });
        else if (tag === 'UL' || tag === 'OL') {
          line = null; list = null;
          for (const li of [...c.childNodes]) {
            if (li.nodeName === 'LI') block(li, { tag: 'LI', listTag: tag, check: li.getAttribute('data-check') });
            else if (li.nodeType === 1 || li.nodeValue.trim()) block({ childNodes: [li] }, { tag: 'LI', listTag: tag });
          }
          line = null; list = null;
        } else if (c.nodeType === 3 && !line && !c.nodeValue.trim()) continue;
        else { if (!line) open(ctx); line.appendChild(c); }
      }
    };
    walk(root, { tag: 'P' });
    root.replaceChildren(...out);
    // an empty line still needs height
    for (const b of root.querySelectorAll('p, h3, li')) {
      if (!b.textContent.length && !b.querySelector('br')) b.appendChild(document.createElement('br'));
    }
    mergeLists(root);
  }
  function mergeLists(root) {
    for (const c of [...root.children]) {
      if ((c.nodeName === 'UL' || c.nodeName === 'OL') && !c.children.length) { c.remove(); continue; }
      const prev = c.previousElementSibling;
      if (prev && prev.nodeName === c.nodeName && (c.nodeName === 'UL' || c.nodeName === 'OL')) {
        prev.append(...c.childNodes);
        c.remove();
      }
    }
  }
  function kindOf(b) {
    if (b.nodeName === 'H3') return 'heading';
    if (b.nodeName === 'LI') return b.parentNode.nodeName === 'OL' ? 'insertOrderedList' : b.hasAttribute('data-check') ? 'checklist' : 'insertUnorderedList';
    return 'p';
  }
  // every line from the one holding marker a to the one holding marker b
  function linesBetween(root, m) {
    const all = [...root.querySelectorAll('p, h3, li')];
    const at = (node) => all.findIndex((b) => b.contains(node));
    const i = at(m.a), j = at(m.b);
    if (i < 0) return [];
    return all.slice(i, (j < 0 ? i : j) + 1);
  }
  // take an li out of its list, splitting the list in two around it
  function liftOut(li) {
    const list = li.parentNode;
    const after = [];
    for (let n = li.nextSibling; n; n = n.nextSibling) after.push(n);
    if (after.length) { const tail = document.createElement(list.nodeName); tail.append(...after); list.after(tail); }
    list.after(li);
    if (!list.children.length) list.remove();
  }
  function convert(b, target) {
    if (b.nodeName === 'LI') {
      const listTag = target === 'insertOrderedList' ? 'OL' : 'UL';
      if ((target === 'insertUnorderedList' || target === 'checklist' || target === 'insertOrderedList') && b.parentNode.nodeName === listTag) {
        if (target === 'checklist') { if (!b.hasAttribute('data-check')) b.setAttribute('data-check', '0'); } else b.removeAttribute('data-check');
        return b;
      }
      liftOut(b);
    }
    let next;
    if (target === 'heading' || target === 'p') {
      next = document.createElement(target === 'heading' ? 'h3' : 'p');
      next.append(...b.childNodes);
      b.replaceWith(next);
    } else {
      const list = document.createElement(target === 'insertOrderedList' ? 'ol' : 'ul');
      next = document.createElement('li');
      if (target === 'checklist') next.setAttribute('data-check', '0');
      next.append(...b.childNodes);
      list.appendChild(next);
      b.replaceWith(list);
    }
    return next;
  }
  // H, -, 1. and ☐ on the selected lines: all already that kind -> back to plain lines
  function formatLines(root, cmd) {
    const m = markSelection(root);
    if (!m) return [];
    normalize(root);
    const lines = linesBetween(root, m);
    const target = lines.length && lines.every((b) => kindOf(b) === cmd) ? 'p' : cmd;
    const done = lines.map((b) => convert(b, target));
    // turning "- buy milk" into a list item drops the typed dash
    if (target !== 'p' && target !== 'heading') done.forEach(stripTyped);
    mergeLists(root);
    restoreSelection(m, true);
    return done;
  }
  function stripTyped(li) {
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    const first = walker.nextNode();
    if (first) first.nodeValue = first.nodeValue.replace(/^\s*[-•*]\s+/, '');
  }

  // one listener for every editor and template menu on the page; disconnected ones drop out automatically
  const editors = new Set();
  const openMenus = new Set();
  if (typeof document !== 'undefined') {
    document.addEventListener('selectionchange', () => {
      for (const e of editors) { if (!e.wrap.isConnected) editors.delete(e); else e.paintState(); }
    });
    document.addEventListener('mousedown', (e) => {
      for (const m of openMenus) {
        if (!m.menu.isConnected) { openMenus.delete(m); continue; }
        if (!m.menu.hidden && !m.menu.contains(e.target) && !m.btn.contains(e.target)) m.close();
      }
    });
  }

  function create(container, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'rte';
    const bar = document.createElement('div');
    bar.className = 'rte-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'จัดรูปแบบข้อความ');
    const el = document.createElement('div');
    el.className = 'rte-body';
    el.contentEditable = 'true';
    el.setAttribute('role', 'textbox');
    el.setAttribute('aria-multiline', 'true');
    if (opts.label) el.setAttribute('aria-label', opts.label);
    if (opts.placeholder) el.dataset.placeholder = opts.placeholder;
    el.innerHTML = S.sanitizeHtml(opts.html || '');
    let lastHtml = S.sanitizeHtml(el.innerHTML);
    // per-editor undo/redo stack so formatting mutations never break Ctrl/⌘+Z
    const rawSnap = () => S.sanitizeHtml(el.innerHTML);
    const undoStack = [rawSnap()];
    const redoStack = [];
    const MAX_HIST = 80;
    let histTimer = null;
    const snap = (html) => {
      if (undoStack[undoStack.length - 1] === html) return;
      undoStack.push(html);
      if (undoStack.length > MAX_HIST) undoStack.shift();
      redoStack.length = 0;
    };
    const recordBefore = () => {
      clearTimeout(histTimer);
      snap(rawSnap());
    };
    const applyHistory = (html) => {
      el.innerHTML = html || '<p><br></p>';
      const persisted = S.isEmptyHtml(html) ? '' : html;
      lastHtml = persisted;
      el.classList.toggle('is-empty', persisted === '');
      const sel = window.getSelection();
      const r = document.createRange();
      r.selectNodeContents(el.lastElementChild || el);
      r.collapse(false);
      sel.removeAllRanges(); sel.addRange(r);
      if (opts.onChange) opts.onChange(persisted);
      paintState();
    };
    const undo = () => {
      clearTimeout(histTimer);
      const cur = rawSnap();
      if (cur !== undoStack[undoStack.length - 1]) snap(cur);
      if (undoStack.length <= 1) return false;
      redoStack.push(undoStack.pop());
      applyHistory(undoStack[undoStack.length - 1]);
      return true;
    };
    const redo = () => {
      clearTimeout(histTimer);
      if (!redoStack.length) return false;
      const next = redoStack.pop();
      undoStack.push(next);
      applyHistory(next);
      return true;
    };

    const emit = (immediateSnap) => {
      const raw = rawSnap();
      const html = S.isEmptyHtml(el.innerHTML) ? '' : raw;
      el.classList.toggle('is-empty', html === '');
      if (immediateSnap) { clearTimeout(histTimer); snap(raw); }
      else if (html !== lastHtml) { clearTimeout(histTimer); histTimer = setTimeout(() => snap(rawSnap()), 420); }
      if (html !== lastHtml) {
        lastHtml = html;
        if (opts.onChange) opts.onChange(html);
      }
    };
    el.classList.toggle('is-empty', S.isEmptyHtml(el.innerHTML));

    // with the caret somewhere outside the box (or nowhere yet), a press works on the last line
    function caretInside() {
      const sel = window.getSelection();
      if (sel.rangeCount && el.contains(sel.anchorNode)) return;
      const r = document.createRange();
      r.selectNodeContents(el.lastElementChild || el);
      r.collapse(false);
      sel.removeAllRanges(); sel.addRange(r);
    }
    function run(cmd) {
      el.focus();
      document.execCommand('defaultParagraphSeparator', false, 'p');
      caretInside();
      recordBefore();
      if (cmd === 'bold') {
        const sel = window.getSelection();
        const block = currentBlock(el);
        if (sel.isCollapsed && block && block.textContent.trim()) {
          // no text picked: bold the whole line, then put the caret back where it was
          const back = sel.getRangeAt(0).cloneRange();
          const r = document.createRange();
          r.selectNodeContents(block);
          sel.removeAllRanges(); sel.addRange(r);
          document.execCommand('bold', false);
          sel.removeAllRanges(); sel.addRange(back);
        } else document.execCommand('bold', false);
      } else {
        formatLines(el, cmd);
      }
      emit(true);
      paintState();
    }

    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rte-tool rte-' + t.cmd;
      b.appendChild(face(t));
      b.setAttribute('aria-label', t.label + ' (' + t.hint + ')');
      const tip = document.createElement('span');
      tip.className = 'rte-tip';
      tip.setAttribute('aria-hidden', 'true');
      const fillTip = () => {
        const block = currentBlock(el);
        const line = block && el.contains(block) ? block.textContent : (el.textContent.split('\n')[0] || '');
        tip.replaceChildren();
        const head = document.createElement('span');
        head.className = 'rte-tip-head';
        head.textContent = t.label;
        const hint = document.createElement('span');
        hint.className = 'rte-tip-hint';
        hint.textContent = t.hint;
        tip.append(head, previewOf(t.cmd, line), hint);
      };
      b.addEventListener('mouseenter', fillTip);
      b.addEventListener('focus', fillTip);
      b.appendChild(tip);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => run(t.cmd));
      b.dataset.cmd = t.cmd;
      b.setAttribute('aria-pressed', 'false');
      bar.appendChild(b);
    }

    // a pressed look on the buttons that already apply to the caret's line
    function paintState() {
      const sel = window.getSelection();
      const inside = sel.rangeCount && el.contains(sel.anchorNode);
      const block = inside ? currentBlock(el) : null;
      const kind = block ? kindOf(block) : '';
      let bold = false;
      try { bold = inside && document.queryCommandState('bold') && kind !== 'heading'; } catch (e) { bold = false; }
      for (const b of bar.querySelectorAll('.rte-tool[data-cmd]')) {
        const c = b.dataset.cmd;
        const on = c === 'bold' ? bold : c === kind;
        b.classList.toggle('is-on', !!on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    editors.add({ wrap, paintState });

    function ensureParagraph() {
      // An empty editor gets one paragraph so typing always lands inside a block.
      if (el.textContent === '' && !el.querySelector('ul,ol,h3')) {
        el.innerHTML = '<p><br></p>';
        const r = document.createRange();
        r.setStart(el.firstChild, 0);
        r.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
    function shortcut() {
      // Markdown-style shortcuts: "- " / "* " bullet, "1. " numbered, "[] " checklist, "# " heading.
      const block = currentBlock(el);
      if (!block || block.nodeName === 'LI') return false;
      const before = textBeforeCaret(block).replace(/ /g, ' ');
      let n = 0, apply = null;
      if (before === '-' || before === '*') { n = 1; apply = () => formatLines(el, 'insertUnorderedList'); }
      else if (before === '1.') { n = 2; apply = () => formatLines(el, 'insertOrderedList'); }
      else if (before === '[]' || before === '[ ]') { n = before.length; apply = () => formatLines(el, 'checklist'); }
      else if (before === '#' && block.nodeName !== 'H3') { n = 1; apply = () => formatLines(el, 'heading'); }
      if (!apply) return false;
      recordBefore();
      deleteChars(n);
      apply();
      paintState();
      return true;
    }

    el.addEventListener('focus', () => {
      document.execCommand('defaultParagraphSeparator', false, 'p');
      ensureParagraph();
      wrap.classList.add('is-focused');
    });
    el.addEventListener('blur', () => { wrap.classList.remove('is-focused'); emit(); });
    el.addEventListener('input', () => { if (el.textContent === '' && !el.firstElementChild) ensureParagraph(); emit(); });
    el.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); run('bold'); return; }
      const block = currentBlock(el);
      if ((e.key === ' ' || e.key === 'Enter') && !mod) autolink();
      if (e.key === ' ' && !mod && shortcut()) { e.preventDefault(); emit(true); return; }
      if (e.key === 'Enter' && !e.shiftKey) {
        if (block && block.nodeName === 'H3') {
          // A new line after a heading is a normal paragraph.
          setTimeout(() => {
            const b = currentBlock(el);
            if (b && b.nodeName === 'H3' && b.textContent === '') document.execCommand('formatBlock', false, 'p');
          }, 0);
        }
      }
    });
    // a ticked box throws a few sparks; they live beside the text, never inside it, so nothing is saved
    const burst = (li) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const w = wrap.getBoundingClientRect(), l = li.getBoundingClientRect();
      const b = document.createElement('span');
      b.className = 'tick-burst';
      b.setAttribute('aria-hidden', 'true');
      b.style.left = (l.left - w.left + 11) + 'px';
      b.style.top = (l.top - w.top + 12) + 'px';
      for (let i = 0; i < 8; i++) { const s = document.createElement('i'); s.style.setProperty('--a', (i * 45) + 'deg'); b.appendChild(s); }
      wrap.appendChild(b);
      setTimeout(() => b.remove(), 700);
      // the underline is drawn left to right, line by line, then the real one takes over
      const range = document.createRange();
      range.selectNodeContents(li);
      const lines = [];
      for (const rc of range.getClientRects()) {
        if (rc.width < 2) continue;
        const same = lines.find((x) => Math.abs(x.bottom - rc.bottom) < 4);
        if (same) { same.left = Math.min(same.left, rc.left); same.right = Math.max(same.right, rc.right); }
        else lines.push({ left: rc.left, right: rc.right, bottom: rc.bottom });
      }
      li.classList.add('is-sweeping');
      lines.forEach((ln, i) => {
        const s = document.createElement('span');
        s.className = 'tick-sweep';
        s.setAttribute('aria-hidden', 'true');
        s.style.left = (ln.left - w.left) + 'px';
        s.style.top = (ln.bottom - w.top) + 'px';
        s.style.width = (ln.right - ln.left) + 'px';
        s.style.setProperty('--delay', (120 + i * 200) + 'ms');
        wrap.appendChild(s);
        setTimeout(() => s.remove(), 120 + i * 200 + 340);
      });
      setTimeout(() => li.classList.remove('is-sweeping'), 120 + lines.length * 200 + 120);
    };
    const toggle = (li) => {
      recordBefore();
      const next = li.getAttribute('data-check') === '1' ? '0' : '1';
      li.setAttribute('data-check', next);
      li.classList.remove('is-ticked'); void li.offsetWidth; li.classList.add('is-ticked');
      if (next === '1') { burst(li); if (typeof WDSound !== 'undefined') WDSound.play('tick'); }
      emit(true);
    };
    el.addEventListener('mousedown', (e) => {
      const li = e.target.closest && e.target.closest('li[data-check]');
      if (!li || !el.contains(li)) return;
      if (e.clientX - li.getBoundingClientRect().left < 28) { e.preventDefault(); toggle(li); }
    });
    el.addEventListener('keydown', (e) => {
      const block = currentBlock(el);
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && block && block.hasAttribute && block.hasAttribute('data-check')) { e.preventDefault(); toggle(block); return; }
      if (e.key === 'Enter' && !e.shiftKey && block && block.nodeName === 'LI' && block.hasAttribute('data-check')) {
        setTimeout(() => { const b = currentBlock(el); if (b && b !== block && b.nodeName === 'LI') b.setAttribute('data-check', '0'); emit(); }, 0);
      }
    });
    // a web address typed and followed by a space or Enter becomes a link
    function autolink() {
      const sel = window.getSelection();
      if (!sel.rangeCount || !sel.isCollapsed) return;
      const node = sel.anchorNode;
      if (!node || node.nodeType !== 3 || !el.contains(node) || (node.parentNode.closest && node.parentNode.closest('a'))) return;
      const m = /(https?:\/\/[^\s<>"]+)$/.exec(node.nodeValue.slice(0, sel.anchorOffset));
      if (!m) return;
      const url = m[1].replace(/[.,;:!?)\]']+$/, '');
      const start = sel.anchorOffset - m[1].length;
      const r = document.createRange();
      r.setStart(node, start); r.setEnd(node, start + url.length);
      const a = document.createElement('a');
      a.href = url;
      r.surroundContents(a);
      const after = document.createRange();
      after.setStartAfter(a); after.collapse(true);
      sel.removeAllRanges(); sel.addRange(after);
      emit();
    }
    // a link opens in a new tab on click; the text stays editable from the keyboard
    el.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || !el.contains(a) || !window.getSelection().isCollapsed) return;
      e.preventDefault();
      window.open(a.href, '_blank', 'noopener');
    });
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      recordBefore();
      const cd = e.clipboardData;
      const html = cd.getData('text/html');
      const text = cd.getData('text/plain');
      const clean = html
        ? S.sanitizeHtml(html)
        : text.split(/\r?\n/).map((l) => S.linkify(l)).join('<br>');
      document.execCommand('insertHTML', false, clean);
      emit(true);
    });

    // C3: ready-made outlines for a day's note, dropped in at the caret
    if (opts.templates) {
      const TEMPLATES = [
        { name: 'Standup', hint: 'เมื่อวาน วันนี้ ติดอะไร', html: '<h3>เมื่อวานทำ</h3><ul><li><br></li></ul><h3>วันนี้จะทำ</h3><ul><li data-check="0"><br></li></ul><h3>ติดอะไร / ต้องถามใคร</h3><ul><li><br></li></ul>' },
        { name: 'สรุปงาน', hint: 'เสร็จ กำลังทำ ส่งต่อ', html: '<h3>ทำเสร็จ</h3><ul><li data-check="1"><br></li></ul><h3>กำลังทำ</h3><ul><li data-check="0"><br></li></ul><h3>ส่งต่อ / รอคนอื่น</h3><ul><li><br></li></ul>' },
        { name: 'ประชุม', hint: 'หัวข้อ ข้อสรุป สิ่งที่ต้องทำ', html: '<h3>ประชุมเรื่อง</h3><p><br></p><h3>ข้อสรุป</h3><ul><li><br></li></ul><h3>สิ่งที่ต้องทำ</h3><ul><li data-check="0"><br></li></ul>' },
        { name: 'แก้บัค', hint: 'อาการ สาเหตุ วิธีแก้', html: '<h3>อาการ</h3><p><br></p><h3>สาเหตุ</h3><p><br></p><h3>วิธีแก้</h3><ul><li data-check="0"><br></li></ul>' },
      ];
      // a little outline of the template, shown beside the menu while its item is hovered
      const peek = (html) => {
        const card = document.createElement('span');
        card.className = 'tpl-peek';
        card.setAttribute('aria-hidden', 'true');
        const src = document.createElement('div');
        src.innerHTML = html;
        for (const blk of src.querySelectorAll('h3, p, li')) {
          const row = document.createElement('i');
          row.className = 'pk-row';
          const part = (cls, text) => { const x = document.createElement('i'); x.className = cls; if (text) x.textContent = text; row.appendChild(x); };
          if (blk.nodeName === 'H3') part('pk-head');
          else if (blk.nodeName === 'LI' && blk.hasAttribute('data-check')) { part(blk.getAttribute('data-check') === '1' ? 'pk-box is-ticked' : 'pk-box'); part('pk-line'); }
          else if (blk.nodeName === 'LI') { part('pk-dash', '-'); part('pk-line'); }
          else part('pk-line');
          card.appendChild(row);
        }
        return card;
      };
      const menu = document.createElement('div');
      menu.className = 'tpl-menu';
      menu.hidden = true;
      menu.setAttribute('role', 'menu');
      const tbtn = document.createElement('button');
      tbtn.type = 'button';
      tbtn.className = 'rte-tool rte-tpl';
      // on hover three template sheets fan out above the button
      for (const n of [1, 2, 3]) { const sh = document.createElement('span'); sh.className = 'tpl-sheet tpl-sheet-' + n; sh.setAttribute('aria-hidden', 'true'); tbtn.appendChild(sh); }
      const tlab = document.createElement('span'); tlab.className = 'tpl-label'; tlab.textContent = 'แม่แบบ'; tbtn.appendChild(tlab);
      tbtn.setAttribute('aria-haspopup', 'menu');
      tbtn.setAttribute('aria-expanded', 'false');
      let caret = null;
      const close = () => { menu.hidden = true; tbtn.setAttribute('aria-expanded', 'false'); };
      const buildMenu = () => {
        menu.replaceChildren();
        for (const t of TEMPLATES) {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'tpl-item';
          item.setAttribute('role', 'menuitem');
          const n = document.createElement('b'); n.textContent = t.name;
          const d = document.createElement('span'); d.textContent = t.hint;
          item.append(n, d, peek(t.html));
          item.addEventListener('mousedown', (e) => e.preventDefault());
          item.addEventListener('click', () => {
            el.focus();
            recordBefore();
            const sel = window.getSelection();
            if (caret) { sel.removeAllRanges(); sel.addRange(caret); }
            else { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
            if (S.isEmptyHtml(el.innerHTML)) el.innerHTML = '';
            document.execCommand('insertHTML', false, t.html);
            emit(true);
            close();
            wrap.classList.remove('is-templated'); void wrap.offsetWidth; wrap.classList.add('is-templated');
          });
          menu.appendChild(item);
        }
      };
      tbtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const sel = window.getSelection();
        caret = sel.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
      });
      tbtn.addEventListener('click', () => {
        if (menu.hidden) buildMenu();
        // the outline card goes to whichever side of the menu has room
        menu.classList.toggle('is-left', tbtn.getBoundingClientRect().left + 400 > window.innerWidth);
        menu.hidden = !menu.hidden;
        tbtn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
        if (!menu.hidden) { const first = menu.querySelector('button'); if (first) first.focus(); }
      });
      menu.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { close(); tbtn.focus(); }
        const items = [...menu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      });
      openMenus.add({ menu, btn: tbtn, close });
      const holder = document.createElement('span');
      holder.className = 'tpl-holder';
      holder.append(tbtn, menu);
      bar.appendChild(holder);
    }

    let paper = null; // the full-page editor while it is open
    // Focus Paper Mode: distraction-free ruled/dot stationery writing dialog synced live with this slot
    if (opts.focusPaper) {
      const fbtn = document.createElement('button');
      fbtn.type = 'button';
      fbtn.className = 'rte-tool rte-focus-btn';
      fbtn.setAttribute('aria-label', 'ขยายเต็มแผ่น (โหมดจดเงียบ ๆ)');
      fbtn.title = 'ขยายเต็มแผ่น (โหมดจดเงียบ ๆ)';
      fbtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg><span>เต็มแผ่น</span>';
      fbtn.addEventListener('click', () => {
        const PAPER_KEY = 'wd-paper';
        let style = 'ruled';
        try { const saved = localStorage.getItem(PAPER_KEY); if (saved === 'ruled' || saved === 'dot' || saved === 'plain') style = saved; } catch (e) {}
        const dlg = document.createElement('dialog');
        dlg.className = 'focus-paper-dlg';
        dlg.setAttribute('aria-label', opts.focusTitle || 'โหมดจดเงียบ ๆ');
        const body = document.createElement('div');
        body.className = 'fp-body paper-' + style;
        const counter = document.createElement('span');
        counter.className = 'num';
        const updateCount = (html) => {
          const txt = S.htmlToText(html || '').trim();
          const lines = txt ? txt.split('\n').filter((l) => l.trim()).length : 0;
          const chars = txt.replace(/\s+/g, '').length;
          counter.textContent = lines + ' บรรทัด · ' + chars + ' ตัวอักษร';
        };
        const sub = create(body, {
          html: lastHtml,
          label: opts.label || 'โหมดจดเงียบ ๆ',
          templates: !!opts.templates,
          placeholder: opts.placeholder || 'เขียนบันทึกได้เลย…',
          onChange: (html) => {
            el.innerHTML = html;
            lastHtml = html;
            el.classList.toggle('is-empty', S.isEmptyHtml(html));
            updateCount(html);
            if (opts.onChange) opts.onChange(html);
          },
        });
        paper = { sub, dlg, updateCount };
        updateCount(lastHtml);
        const switcher = document.createElement('div');
        switcher.className = 'view-switch';
        switcher.setAttribute('role', 'group');
        switcher.setAttribute('aria-label', 'ลายกระดาษ');
        [['ruled', 'มีเส้น'], ['dot', 'จุดกริด'], ['plain', 'เรียบ']].forEach(([id, lbl]) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'view-btn'; b.textContent = lbl;
          b.setAttribute('aria-pressed', style === id ? 'true' : 'false');
          b.addEventListener('click', () => {
            style = id;
            body.className = 'fp-body paper-' + id;
            try { localStorage.setItem(PAPER_KEY, id); } catch (e) {}
            [...switcher.children].forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
          });
          switcher.appendChild(b);
        });
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button'; doneBtn.className = 'btn btn-primary btn-small'; doneBtn.textContent = 'เสร็จสิ้น';
        const closeDlg = () => { if (dlg.open) dlg.close(); dlg.remove(); el.focus(); };
        doneBtn.addEventListener('click', closeDlg);
        const head = document.createElement('div');
        head.className = 'fp-head';
        const titleEl = document.createElement('span');
        titleEl.className = 'fp-title';
        titleEl.textContent = opts.focusTitle || 'โหมดจดเงียบ ๆ';
        const ctrl = document.createElement('div');
        ctrl.className = 'fp-controls';
        ctrl.append(switcher, doneBtn);
        head.append(titleEl, ctrl);
        const foot = document.createElement('div');
        foot.className = 'fp-foot';
        const tipEl = document.createElement('span');
        tipEl.textContent = 'กด Esc เพื่อกลับหน้าหลัก';
        foot.append(tipEl, counter);
        dlg.append(head, body, foot);
        dlg.addEventListener('close', () => dlg.remove());
        dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDlg(); });
        document.body.appendChild(dlg);
        dlg.showModal();
        sub.focus();
      });
      bar.appendChild(fbtn);
    }

    wrap.appendChild(bar);
    wrap.appendChild(el);
    container.appendChild(wrap);

    return {
      el,
      wrap,
      bar,
      getHtml: () => lastHtml,
      setHtml(html) {
        const clean = S.sanitizeHtml(html || '');
        if (clean === lastHtml) return;
        el.innerHTML = clean;
        lastHtml = clean;
        undoStack.length = 0; undoStack.push(clean); redoStack.length = 0;
        el.classList.toggle('is-empty', S.isEmptyHtml(clean));
        // text merged in from the other machine must reach the open page too, or its next keystroke would save over it
        if (paper && paper.dlg.isConnected) { paper.sub.setHtml(clean); paper.updateCount(clean); }
      },
      focus: () => el.focus(),
      hasFocus: () => document.activeElement === el,
    };
  }
  return { create };
})();
