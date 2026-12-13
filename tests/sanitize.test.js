const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/sanitize.js');

test('strips styled span keeps Thai and emoji', () => {
  assert.equal(S.sanitizeHtml('<span style="color:red">งาน 🎉</span>'), 'งาน 🎉');
});
test('b becomes strong without attributes', () => {
  assert.equal(S.sanitizeHtml('<b onclick="x()">A</b>'), '<strong>A</strong>');
});
test('drops img with onerror', () => {
  assert.equal(S.sanitizeHtml('<img src=x onerror=alert(1)>ok'), 'ok');
});
test('drops script with content', () => {
  assert.equal(S.sanitizeHtml('<script>alert(1)</script><p>x</p>'), '<p>x</p>');
});
test('maps headings and keeps lists', () => {
  assert.equal(S.sanitizeHtml('<h1>หัวข้อ</h1><ul><li>a</li></ul>'), '<h3>หัวข้อ</h3><ul><li>a</li></ul>');
});
test('div becomes p', () => {
  assert.equal(S.sanitizeHtml('<div>a</div><div>b</div>'), '<p>a</p><p>b</p>');
});
test('escapes stray angle bracket and keeps br', () => {
  assert.equal(S.sanitizeHtml('a < b<br>c'), 'a &lt; b<br>c');
});
test('drops style element with content and closing tag attributes', () => {
  assert.equal(S.sanitizeHtml('<style>p{}</style><p class="x">y</p >'), '<p>y</p>');
});
test('htmlToText bullets', () => {
  assert.equal(S.htmlToText('<h3>fuelapp</h3><ul><li>เพิ่ม topic push</li><li>R8</li></ul>'), 'fuelapp\n• เพิ่ม topic push\n• R8');
});
test('htmlToText numbered', () => {
  assert.equal(S.htmlToText('<ol><li>a</li><li>b</li></ol>'), '1. a\n2. b');
});
test('htmlToText entities', () => {
  assert.equal(S.htmlToText('<p>a &amp; b&nbsp;c</p>'), 'a & b c');
});
test('htmlToText br and paragraphs', () => {
  assert.equal(S.htmlToText('<p>a<br>b</p><p>c</p>'), 'a\nb\nc');
});
test('isEmptyHtml', () => {
  assert.equal(S.isEmptyHtml('<p><br></p>'), true);
  assert.equal(S.isEmptyHtml(''), true);
  assert.equal(S.isEmptyHtml(undefined), true);
  assert.equal(S.isEmptyHtml('<p>x</p>'), false);
});

test('keeps the checklist mark on li and nothing else', () => {
  assert.equal(S.sanitizeHtml('<ul><li data-check="1" onclick="x()">a</li><li data-check="0">b</li></ul>'),
    '<ul><li data-check="1">a</li><li data-check="0">b</li></ul>');
  assert.equal(S.sanitizeHtml('<li data-check="yes" style="x">c</li>'), '<li>c</li>');
  assert.equal(S.sanitizeHtml('<p data-check="1">d</p>'), '<p>d</p>');
});
test('htmlToText shows checklist boxes', () => {
  assert.equal(S.htmlToText('<ul><li data-check="1">ส่ง build</li><li data-check="0">แก้ login</li></ul>'), '☑ ส่ง build\n☐ แก้ login');
});

test('links: http(s) kept with their address, anything else dropped to plain text', () => {
  assert.equal(S.sanitizeHtml('<p><a href="https://figma.com/file/x" onclick="x()" class="y">Login v3</a></p>'),
    '<p><a href="https://figma.com/file/x">Login v3</a></p>');
  assert.equal(S.sanitizeHtml('<a href="javascript:alert(1)">bad</a>'), 'bad');
  assert.equal(S.sanitizeHtml('<a>no address</a>'), 'no address');
  assert.equal(S.sanitizeHtml('<a href="https://a.co/?q=&quot;x&quot;&amp;y=1">q</a>'), '<a href="https://a.co/?q=&quot;x&quot;&amp;y=1">q</a>');
  assert.equal(S.sanitizeHtml('<a href=\'https://a.co/"onmouseover="x\'>q</a>'), '<a href="https://a.co/&quot;onmouseover=&quot;x">q</a>');
  assert.equal(S.sanitizeHtml('x</a>y'), 'xy');
});
test('linkify turns bare addresses in plain text into links', () => {
  assert.equal(S.linkify('ดู https://jira.co/browse/APP-1 แล้ว'), 'ดู <a href="https://jira.co/browse/APP-1">https://jira.co/browse/APP-1</a> แล้ว');
  assert.equal(S.linkify('a <b> & c'), 'a &lt;b&gt; &amp; c');
  assert.equal(S.linkify('end https://x.co/a.'), 'end <a href="https://x.co/a">https://x.co/a</a>.');
});

test('code marks from the version that had them become plain lines, with no text lost', () => {
  assert.equal(S.sanitizeHtml('<p>run <code>npm test</code></p>'), '<p>run npm test</p>');
  assert.equal(S.sanitizeHtml('<pre><code>a &lt;b&gt;\n  c\nd</code></pre><p>e</p>'), '<p>a &lt;b&gt;<br>  c<br>d</p><p>e</p>');
  assert.equal(S.htmlToText('<pre><code>a\nb</code></pre>'), 'a\nb');
});
