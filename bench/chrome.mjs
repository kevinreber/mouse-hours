// Runs the speed test in the Google Chrome installed on this computer, on its real graphics card. Needs nothing but Node.
//   node bench/chrome.mjs <folder that holds both copies> <copy> "<settings>" <output .json>
// Settings are the ones in bench/README.md, for example "maps=street&w=1920&h=1080&shots=true". Opens a separate Chrome with an
// empty profile that closes itself at the end. Keep its window in front.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [, , base = '..', copy = 'after', query = '', out = 'result.json'] = process.argv, here = path.dirname(fileURLToPath(import.meta.url)), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', json: 'application/json' };
const exe = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-')); let chrome;
const stop = code => { chrome?.kill(); srv.close(); setTimeout(() => { fs.rmSync(home, { recursive: true, force: true }); process.exit(code); }, 1500); };
const srv = http.createServer((q, s) => {
  if (q.method === 'POST') { const c = []; q.on('data', d => c.push(d)); q.on('end', () => { s.end(); const r = JSON.parse(Buffer.concat(c)); for (const k in r.shots) fs.writeFileSync(out.replace(/\.json$/, `-${k}.png`), Buffer.from(r.shots[k].split(',')[1], 'base64')); delete r.shots; fs.writeFileSync(out, JSON.stringify(r, null, 1)); console.log('saved', out, r.gpu); stop(0); }); return; }
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const [, k, ...r] = p.split('/'), dir = k === 'bench' ? here : k === 'game' ? path.resolve(base, copy) : null, f = dir && path.join(dir, path.normalize('/' + r.join('/')));
  if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1', () => { chrome = spawn(exe, [`--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--window-size=2000,1250', '--window-position=0,0', `http://127.0.0.1:${srv.address().port}/bench/?auto=1&post=/done&root=/game/&${query}`], { stdio: 'ignore' }); });
setTimeout(() => { console.log('gave up after 10 minutes'); stop(1); }, 600000);
