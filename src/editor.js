// WDEditor — always-editable rich-text field (heading, bold, bullet and numbered lists).
const WDEditor = (() => {
  if (typeof module !== 'undefined') return {};
  const S = WDSanitize;

  const TOOLS = [
    { cmd: 'heading', label: 'หัวข้อ', text: 'H', hint: 'พิมพ์ # แล้วเว้นวรรค' },
    { cmd: 'bold', label: 'ตัวหนา', text: 'B', hint: 'Ctrl/⌘ + B' },
    { cmd: 'insertUnorderedList', label: 'ลิสต์แบบจุด', text: '•', hint: 'พิมพ์ - แล้วเว้นวรรค' },
    { cmd: 'insertOrderedList', label: 'ลิสต์แบบตัวเลข', text: '1.', hint: 'พิมพ์ 1. แล้วเว้นวรรค' },
    { cmd: 'checklist', label: 'เช็กลิสต์', text: '☐', hint: 'พิมพ์ [] แล้วเว้นวรรค แล้วคลิกกล่องหน้าบรรทัดเพื่อติ๊ก' },
  ];
  // the tooltip shows the line you are on as it will look after the press
  function previewOf(cmd, line) {
    const t = (line || '').trim().replace(/^[•\-*]\s*|^\d+\.\s*/, '').slice(0, 42) || 'ตัวอย่างข้อความ';
    const el = document.createElement('span');
    el.className = 'rte-tip-sample is-' + cmd;
    el.textContent = cmd === 'insertUnorderedList' ? '• ' + t : cmd === 'insertOrderedList' ? '1. ' + t : cmd === 'checklist' ? '☐ ' + t : t;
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

    const emit = () => {
      const html = S.isEmptyHtml(el.innerHTML) ? '' : S.sanitizeHtml(el.innerHTML);
      el.classList.toggle('is-empty', html === '');
      if (html !== lastHtml) {
        lastHtml = html;
        if (opts.onChange) opts.onChange(html);
      }
    };
    el.classList.toggle('is-empty', S.isEmptyHtml(el.innerHTML));

    // the lines (p, h3, li) the selection touches, innermost only; with no selection, the caret's line
    function selectedLines() {
      const sel = window.getSelection();
      if (!sel.rangeCount) return [];
      const range = sel.getRangeAt(0);
      if (range.collapsed) { const b = currentBlock(el); return b && el.contains(b) ? [b] : []; }
      return [...el.querySelectorAll('p, h3, li, div')]
        .filter((b) => range.intersectsNode(b) && !b.querySelector('p, h3, li, div'));
    }
    // a typed "- ", "• ", "* " at the start of a line is dropped once the line is a real checklist item
    function stripMarker(li) {
      const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
      const first = walker.nextNode();
      if (first) first.nodeValue = first.nodeValue.replace(/^\s*[-•*]\s+/, '');
    }

    function run(cmd) {
      el.focus();
      document.execCommand('defaultParagraphSeparator', false, 'p');
      if (cmd === 'checklist') {
        // every line in the selection (or just the caret's line) becomes a box to tick; if they all already are, back to plain bullets
        const lines = selectedLines();
        if (lines.length && lines.every((b) => b.nodeName === 'LI' && b.hasAttribute('data-check'))) {
          lines.forEach((b) => b.removeAttribute('data-check'));
        } else {
          if (lines.some((b) => b.nodeName !== 'LI')) document.execCommand('insertUnorderedList');
          selectedLines().filter((b) => b.nodeName === 'LI').forEach((li) => {
            if (!li.hasAttribute('data-check')) li.setAttribute('data-check', '0');
            stripMarker(li);
          });
        }
      } else if (cmd === 'heading') {
        const block = currentBlock(el);
        const isH = block && block.nodeName === 'H3';
        document.execCommand('formatBlock', false, isH ? 'p' : 'h3');
      } else {
        document.execCommand(cmd, false);
      }
      emit();
    }

    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rte-tool rte-' + t.cmd;
      b.textContent = t.text;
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
      bar.appendChild(b);
    }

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
      // Markdown-style shortcuts: "- " / "* " bullet list, "1. " numbered list, "# " heading.
      const block = currentBlock(el);
      if (!block || block.nodeName === 'LI') return false;
      const before = textBeforeCaret(block).replace(/ /g, ' ');
      let n = 0, apply = null;
      if (before === '-' || before === '*') { n = 1; apply = () => document.execCommand('insertUnorderedList'); }
      else if (before === '1.') { n = 2; apply = () => document.execCommand('insertOrderedList'); }
      else if (before === '[]' || before === '[ ]') {
        n = before.length;
        apply = () => { document.execCommand('insertUnorderedList'); const li = currentBlock(el); if (li && li.nodeName === 'LI') li.setAttribute('data-check', '0'); };
      }
      else if (before === '#' && block.nodeName !== 'H3') { n = 1; apply = () => document.execCommand('formatBlock', false, 'h3'); }
      if (!apply) return false;
      deleteChars(n);
      apply();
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
      if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); run('bold'); return; }
      if (e.key === ' ' && !mod && shortcut()) { e.preventDefault(); emit(); return; }
      if (e.key === 'Enter' && !e.shiftKey) {
        const block = currentBlock(el);
        if (block && block.nodeName === 'H3') {
          // A new line after a heading is a normal paragraph.
          setTimeout(() => {
            const b = currentBlock(el);
            if (b && b.nodeName === 'H3' && b.textContent === '') document.execCommand('formatBlock', false, 'p');
          }, 0);
        }
      }
    });
    const toggle = (li) => {
      li.setAttribute('data-check', li.getAttribute('data-check') === '1' ? '0' : '1');
      li.classList.remove('is-ticked'); void li.offsetWidth; li.classList.add('is-ticked');
      emit();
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
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const cd = e.clipboardData;
      const html = cd.getData('text/html');
      const text = cd.getData('text/plain');
      const clean = html
        ? S.sanitizeHtml(html)
        : text.split(/\r?\n/).map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')).join('<br>');
      document.execCommand('insertHTML', false, clean);
      emit();
    });

    wrap.appendChild(bar);
    wrap.appendChild(el);
    container.appendChild(wrap);

    return {
      el,
      getHtml: () => lastHtml,
      setHtml(html) {
        const clean = S.sanitizeHtml(html || '');
        if (clean === lastHtml) return;
        el.innerHTML = clean;
        lastHtml = clean;
        el.classList.toggle('is-empty', S.isEmptyHtml(clean));
      },
      focus: () => el.focus(),
      hasFocus: () => document.activeElement === el,
    };
  }
  return { create };
})();
