// Dev-only static server for previewing dist/ (the real app opens via file://).
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/dist/work-diary.html'));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(buf);
  });
}).listen(Number(process.env.PORT) || 4517, '127.0.0.1');
