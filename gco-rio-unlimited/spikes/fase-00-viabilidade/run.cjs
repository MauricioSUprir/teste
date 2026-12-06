const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = process.argv[2]; const types = { '.html':'text/html', '.js':'text/javascript', '.wasm':'application/wasm', '.glb':'model/gltf-binary' };
const srv = http.createServer((q, s) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); }).listen(8765, async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8765/'); await p.waitForFunction(() => ['done','error'].includes(window.__result?.stage), null, { timeout: 180000 });
  console.log(JSON.stringify(await p.evaluate(() => window.__result), null, 1));
  await p.screenshot({ path: process.argv[3] }); await b.close(); srv.close(); });
