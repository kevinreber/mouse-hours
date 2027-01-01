// Runs the speed test without opening a window, against any copy of the game, and saves numbers and pictures.
//   node bench/run.mjs <game folder> <name> "<settings>" <shots: true, false or only> <output folder>
// For example, to compare with the last release:
//   git worktree add ../old origin/main
//   node bench/run.mjs ../old before "maps=street&qual=high" true out && node bench/run.mjs . after "maps=street&qual=high" true out
// Needs Playwright (npm i -g playwright). Without a graphics card the numbers only compare versions with each other.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), here = path.dirname(fileURLToPath(import.meta.url));
const [, , game = '.', name = 'game', query = '', shots = 'false', out = 'out'] = process.argv, roots = { game: path.resolve(game), bench: here }, T = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', json: 'application/json' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const [, k, ...r] = p.split('/'), f = roots[k] && path.join(roots[k], path.normalize('/' + r.join('/'))); if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(s); }).listen(0);
await new Promise(r => srv.on('listening', r)); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: [...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), '--enable-precise-memory-info', '--js-flags=--expose-gc'] }), p = await b.newPage({ viewport: { width: 1000, height: 700 } });
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (/error|warn/.test(m.type()) && !/GPU stall|ERR_FAILED/.test(m.text())) console.log(m.type(), m.text().slice(0, 1500)); });
if (process.env.THREE) await p.route(/cdn\.jsdelivr\.net/, r => r.fulfill({ path: process.env.THREE + new URL(r.request().url()).pathname.replace(/.*three@[\d.]+/, ''), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } })); // a local copy of three.js
await p.exposeFunction('__shot', (k, d) => fs.writeFileSync(`${out}/${name}-${k}.png`, Buffer.from(d.split(',')[1], 'base64')));
await p.goto(`http://localhost:${srv.address().port}/bench/?root=/game/&${query}`); const r = await p.evaluate(s => window.__bench(s), shots === 'only' ? 'only' : shots === 'true');
delete r.shots; fs.writeFileSync(`${out}/${name}${process.env.TAG || ''}.json`, JSON.stringify(r, null, 1)); console.log(JSON.stringify(r)); await b.close(); srv.close();
