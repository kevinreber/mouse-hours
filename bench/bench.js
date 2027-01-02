// Plays the game through fixed camera paths and measures it. See bench/README.md.
const $ = i => document.getElementById(i), Q = new URLSearchParams(location.search), wait = ms => new Promise(r => setTimeout(r, ms));
const root = Q.get('root') || '../', frames = +(Q.get('frames') || 240), warm = +(Q.get('warm') || 90), W = +(Q.get('w') || 1920), H = +(Q.get('h') || 1080), qual = Q.get('qual') || 'high', px = +(Q.get('px') || 1);
// place: [x, z, yaw, pitch, height above the ground, where the train stands]. The camera turns slowly from each one and steps forward a little.
export const VIEWS = {
  apartment: [[-8, 6, 2.2, -.05], [20, -4, -1.2, .05]], street: [[0, 0, .6, .05], [-30, 8, 1.6, -.1]], alley: [[0, 4, 3, .05]],
  park: [[0, 10, 2.6, .05]], subway: [[0, 6, 1.4, .05], [0, -30, .2, .15, 0, 5]], bodega: [[0, 8, 3.1, .05]], burrow: [[0, 4, 3.1, .02]],
};
const only = Q.get('maps')?.split(',');
export async function start(shots = false) {
  const f = $('game'), html = await (await fetch(root + 'index.html')).text(), hook = await (await fetch(new URL('hook.js', import.meta.url))).text();
  f.style.width = W + 'px'; f.style.height = H + 'px';
  const base = new URL(root, location.href).href, t0 = performance.now();
  f.srcdoc = html.replace('<head>', `<head><base href="${base}"><script>${hook}\nObject.defineProperty(window,'devicePixelRatio',{get:()=>${px}});<\/script>`);
  await new Promise(r => { const k = setInterval(() => { if (f.contentWindow.__ready) { clearInterval(k); r(); } }, 5); });
  const ready = performance.now() - t0, w = f.contentWindow, h = w.__hook, g = w.__game, R = { root, when: new Date().toISOString(), ua: navigator.userAgent, size: [W, H, px], qual, frames, ready, maps: {}, shots: {} };
  const res = () => { const s = {}; for (const e of w.performance.getEntriesByType('resource')) s[e.name] = Math.max(s[e.name] || 0, e.decodedBodySize || e.encodedBodySize || 0); return Object.values(s).reduce((x, y) => x + y, 0); }; R.readyBytes = res();
  const gl = h.gl, ext = gl.getExtension('WEBGL_debug_renderer_info'); R.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const q = w.document.getElementById('qual'); q.value = qual; q.onchange({ target: q }); g.test();
  w.document.getElementById('play').click(); while (g.mode !== 'play') await wait(20);
  h.auto = false; h.now = h.real(); await wait(100);
  const buf = new Uint8Array(4), tick = (dt = 1000 / 60) => { const cb = h.cb; h.cb = null; h.now += dt; cb?.(h.now); }, done = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); };
  const hold = (v, i) => { const P = g.P, a = i / 60; P.inv = 9; P.vx = P.vy = P.vz = 0; P.x = v[0] + Math.sin(v[2]) * Math.sin(a * .8) * 1.2; P.z = v[1] + Math.cos(v[2]) * Math.sin(a * .8) * 1.2; P.y = P.camY = v[4] ?? g.W().ground(v[0], v[1], 2, .3); P.yaw = v[2] + (v.still ? 0 : a * .5); P.pitch = v[3]; if (v[5] !== undefined) Object.assign(g.L.train, { run: true, warn: true, dir: 1, t: -1, x: v[5] - 125 / 60 }); else if (g.L.train) Object.assign(g.L.train, { run: false, warn: false, t: 99 }); /* no train, so versions compare fairly */ if (g.S) g.S.hp = 5; if (g.cam.fov < 70) g.cam.fov = 80; };
  for (const name in VIEWS) {
    if (only && !only.includes(name)) continue; const m = R.maps[name] = { views: [] };
    h.auto = true; h.cb && w.requestAnimationFrame(h.cb); h.cb = null; const a = h.real(); g.go(name, 'default'); await wait(600); while (g.L?.name !== name || g.mode !== 'play') await wait(5); m.load = h.real() - a - 460; h.auto = false; h.now = 1e6 + 6e4 * Object.keys(VIEWS).indexOf(name); /* the same moment in every version */ while (shots !== 'only' && g.busy?.()) await wait(20); await wait(120); console.info(`bench ${name} ready`); // textures are packed in the background after a place opens
    for (const [k, v] of VIEWS[name].entries()) {
      h.seed(99); for (let i = 0; i < warm; i++) { hold(Object.assign(v.slice(), { still: 1 }), 0); tick(); done(); await wait(0); }
      if (shots) { const c = w.document.getElementById('view'), b = await new Promise(r => { hold(Object.assign(v.slice(), { still: 1 }), 0); tick(0.001); c.toBlob(r, 'image/png'); }); R.shots[name + k] = await new Promise(r => { const d = new FileReader(); d.onload = () => r(d.result); d.readAsDataURL(b); }); window.__shot?.(name + k, R.shots[name + k]); }
      if (shots === 'only') continue;
      const T = [], C = [], slow = []; h.zero(); let n0 = { ...h.n }; let up = 0;
      for (let i = 0; i < frames; i++) { hold(v, i); const s = h.real(); tick(); const c = h.real(); done(); const e = h.real(); T.push(e - s); C.push(c - s); if (e - s > 20 && slow.length < 12) { const s1 = g.stats?.(); slow.push({ i, ms: +(e - s).toFixed(1), cpu: +(c - s).toFixed(1), programs: h.n.programs - n0.programs, uploadKB: (h.n.upload - n0.upload) / 1024 | 0, tiles: s1?.tiles?.rebuilt, coarse: s1?.coarse, shadows: s1?.stillShadows }); } n0 = { ...h.n }; await wait(0); if (i % 30 === 29) { $('log').textContent = `${name} ${k + 1}: ${(1000 / (T.slice(-30).reduce((x, y) => x + y) / 30)).toFixed(0)} frames a second`; } }
      const S = T.slice().sort((x, y) => y - x), mean = A => A.reduce((x, y) => x + y, 0) / A.length, pc = p => S[Math.floor(S.length * p)], low = mean(S.slice(0, Math.max(1, Math.round(S.length * .01))));
      console.info(`bench ${name} ${k + 1} ${mean(T).toFixed(1)} ms`); m.views.push({ fps: 1000 / mean(T), low1: 1000 / low, ms: mean(T), p50: pc(.5), p99: pc(.01), worst: S[0], cpu: mean(C), draws: h.n.draws / frames, tris: h.n.tris / frames, uploadKB: h.n.upload / frames / 1024, passes: h.n.passes / frames, programs: h.n.programs, slow });
    }
    m.mem = { ...h.mem }; w.gc?.(); await wait(50); m.heap = w.performance.memory?.usedJSHeapSize;
  }
  R.totalBytes = res(); R.extra = g.stats?.(); return R;
}
window.__bench = start;
if (Q.get('auto')) start(Q.get('shots') || false).then(r => { const t = JSON.stringify(r, null, 1); $('log').textContent = t; return Q.get('post') && fetch(Q.get('post'), { method: 'POST', body: t }); });
$('go') && ($('go').onclick = async () => { $('go').disabled = true; const r = await start(false); $('log').textContent = JSON.stringify(r, null, 1); });
