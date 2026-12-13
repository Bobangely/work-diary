// WDSanitize — whitelist sanitizer for the rich-text fields (DOM-free, runs in Node too).
const WDSanitize = (() => {
  const DROP_WITH_CONTENT = /<(script|style|iframe|object|template|head|noscript)\b[\s\S]*?(<\/\1\s*>|$)/gi;
  const COMMENT = /<!--[\s\S]*?(-->|$)/g;
  const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  const MAP = {
    b: 'strong', strong: 'strong',
    h1: 'h3', h2: 'h3', h3: 'h3', h4: 'h3', h5: 'h3', h6: 'h3',
    p: 'p', div: 'p',
    ul: 'ul', ol: 'ol', li: 'li', br: 'br', a: 'a',
    pre: 'p', // code blocks from an earlier version: plain lines now
  };

  function tokens(html) {
    const src = String(html || '').replace(DROP_WITH_CONTENT, '').replace(COMMENT, '');
    const out = [];
    let last = 0;
    let m;
    TAG.lastIndex = 0;
    while ((m = TAG.exec(src))) {
      if (m.index > last) out.push({ text: src.slice(last, m.index) });
      // the only attribute kept anywhere: a checklist mark on li, exactly "0" or "1"
      const check = /\sdata-check\s*=\s*["']?([01])["']?(?=[\s>/])/i.exec(m[0]);
      // and on a, its address
      const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[0]);
      out.push({ close: m[1] === '/', name: m[2].toLowerCase(), check: check ? check[1] : null, href: href ? (href[1] ?? href[2] ?? href[3]) : null });
      last = TAG.lastIndex;
    }
    if (last < src.length) out.push({ text: src.slice(last) });
    return out;
  }

  // only web addresses become links; the address is written back escaped
  const safeHref = (raw) => {
    const url = decode(String(raw || '')).trim();
    return /^https?:\/\/[^\s]+$/i.test(url) ? url.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : null;
  };
  function sanitizeHtml(html) {
    let out = '';
    let openA = 0, inPre = false;
    for (const t of tokens(html)) {
      if (t.text !== undefined) {
        const text = t.text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        out += inPre ? text.replace(/\n/g, '<br>') : text;
        continue;
      }
      const tag = MAP[t.name];
      if (t.name === 'pre') inPre = !t.close;
      if (!tag) continue;
      if (tag === 'br') { if (!t.close) out += '<br>'; continue; }
      if (tag === 'a') {
        if (t.close) { if (openA) { out += '</a>'; openA--; } continue; }
        const href = safeHref(t.href);
        if (href && !openA) { out += '<a href="' + href + '">'; openA++; }
        continue;
      }
      if (tag === 'li' && !t.close && t.check) { out += '<li data-check="' + t.check + '">'; continue; }
      out += t.close ? '</' + tag + '>' : '<' + tag + '>';
    }
    return out + "</a>".repeat(openA);
  }

  function decode(s) {
    return s
      .replace(/&nbsp;| /g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&amp;/g, '&');
  }

  function htmlToText(html) {
    const lists = [];
    let out = '', inPre = 0;
    for (const t of tokens(html)) {
      if (t.text !== undefined) { out += inPre ? t.text : t.text.replace(/\s*\n\s*/g, ' '); continue; }
      const tag = MAP[t.name];
      if (t.name === 'pre') {
        if (t.close) inPre = Math.max(0, inPre - 1); else inPre++;
        out += '\n';
      } else if (tag === 'ul' || tag === 'ol') {
        if (t.close) lists.pop(); else lists.push({ type: tag, n: 0 });
        out += '\n';
      } else if (tag === 'li') {
        if (!t.close) {
          const l = lists[lists.length - 1];
          const indent = '  '.repeat(Math.max(0, lists.length - 1));
          if (t.check) out += '\n' + indent + (t.check === '1' ? '☑ ' : '☐ ');
          else if (l && l.type === 'ol') { l.n += 1; out += '\n' + indent + l.n + '. '; }
          else out += '\n' + indent + '• ';
        } else out += '\n';
      } else if (tag === 'br' || tag === 'p' || tag === 'h3') {
        out += '\n';
      }
    }
    return decode(out)
      .split('\n')
      .map((line) => line.trimEnd())
      .filter((line) => line.trim() !== '')
      .join('\n');
  }

  // the checklist lines of a rich text (supports nested lists), in order: [{ text, done }]
  function checklist(html) {
    const items = [];
    const stack = [];
    for (const t of tokens(html)) {
      if (t.text !== undefined) {
        const top = stack[stack.length - 1];
        if (top && top.item) top.item.text += t.text;
        continue;
      }
      const tag = MAP[t.name];
      if (tag === 'li' && !t.close) {
        const item = t.check ? { text: '', done: t.check === '1' } : null;
        if (item) items.push(item);
        stack.push({ item });
      } else if (tag === 'li' && t.close && stack.length) {
        const closed = stack.pop();
        if (closed.item) closed.item.text = decode(closed.item.text).replace(/\s+/g, ' ').trim();
      }
    }
    for (const open of stack) if (open.item) open.item.text = decode(open.item.text).replace(/\s+/g, ' ').trim();
    return items;
  }
  // plain text with bare web addresses made into links (for pasting and typing)
  const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]']/g;
  function linkify(text) {
    let out = '', last = 0, m;
    URL_RE.lastIndex = 0;
    const src = String(text);
    while ((m = URL_RE.exec(src))) {
      out += escapeText(src.slice(last, m.index));
      const href = safeHref(m[0]);
      out += href ? '<a href="' + href + '">' + escapeText(m[0]) + '</a>' : escapeText(m[0]);
      last = m.index + m[0].length;
    }
    return out + escapeText(src.slice(last));
  }
  function escapeText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function isEmptyHtml(html) {
    return htmlToText(html).trim() === '';
  }

  return { sanitizeHtml, htmlToText, isEmptyHtml, checklist, escapeText, linkify };
})();
if (typeof module !== 'undefined') module.exports = WDSanitize;
