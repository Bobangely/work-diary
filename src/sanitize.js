// WDSanitize — whitelist sanitizer for the rich-text fields (DOM-free, runs in Node too).
const WDSanitize = (() => {
  const DROP_WITH_CONTENT = /<(script|style|iframe|object|template|head|noscript)\b[\s\S]*?(<\/\1\s*>|$)/gi;
  const COMMENT = /<!--[\s\S]*?(-->|$)/g;
  const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  const MAP = {
    b: 'strong', strong: 'strong',
    h1: 'h3', h2: 'h3', h3: 'h3', h4: 'h3', h5: 'h3', h6: 'h3',
    p: 'p', div: 'p',
    ul: 'ul', ol: 'ol', li: 'li', br: 'br',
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
      out.push({ close: m[1] === '/', name: m[2].toLowerCase(), check: check ? check[1] : null });
      last = TAG.lastIndex;
    }
    if (last < src.length) out.push({ text: src.slice(last) });
    return out;
  }

  function sanitizeHtml(html) {
    let out = '';
    for (const t of tokens(html)) {
      if (t.text !== undefined) {
        out += t.text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        continue;
      }
      const tag = MAP[t.name];
      if (!tag) continue;
      if (tag === 'br') { if (!t.close) out += '<br>'; continue; }
      if (tag === 'li' && !t.close && t.check) { out += '<li data-check="' + t.check + '">'; continue; }
      out += t.close ? '</' + tag + '>' : '<' + tag + '>';
    }
    return out;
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
    let out = '';
    for (const t of tokens(html)) {
      if (t.text !== undefined) { out += t.text.replace(/\s*\n\s*/g, ' '); continue; }
      const tag = MAP[t.name];
      if (tag === 'ul' || tag === 'ol') {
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

  // the checklist lines of a rich text, in order: [{ text, done }]
  function checklist(html) {
    const items = [];
    let cur = null;
    for (const t of tokens(html)) {
      if (t.text !== undefined) { if (cur) cur.text += t.text; continue; }
      const tag = MAP[t.name];
      if (tag === 'li' && !t.close) cur = t.check ? { text: '', done: t.check === '1' } : null;
      else if (tag === 'li' && t.close && cur) { cur.text = decode(cur.text).replace(/\s+/g, ' ').trim(); items.push(cur); cur = null; }
    }
    return items;
  }
  function escapeText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function isEmptyHtml(html) {
    return htmlToText(html).trim() === '';
  }

  return { sanitizeHtml, htmlToText, isEmptyHtml, checklist, escapeText };
})();
if (typeof module !== 'undefined') module.exports = WDSanitize;
