// Runs before the game. Takes over its clock, its random numbers and its frame loop, and counts what it sends to the
// graphics card, so two versions of the game can be driven through exactly the same frames. Changes nothing in the game.
(() => {
  const H = window.__hook = { now: 0, auto: true, cb: null, n: zero(), mem: { tex: 0, buf: 0, rb: 0, peak: 0 }, t0: performance.now(), readyAt: 0 };
  function zero() { return { draws: 0, tris: 0, passes: 0, upload: 0, programs: 0 }; } H.zero = () => { H.n = zero(); };
  const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); H.real = real;
  performance.now = () => H.auto ? real() : H.now;
  window.requestAnimationFrame = cb => { if (H.auto) return raf(t => H.auto ? cb(t) : (H.cb = cb)); H.cb = cb; return 0; };
  let s = 1234567; H.seed = v => { s = v; }; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  try { localStorage.clear(); } catch { }
  // bytes per texel of everything the game allocates; unknown formats count as 4
  const BPP = { 0x8229: 1, 0x822B: 2, 0x8C43: 4, 0x8058: 4, 0x8C41: 3, 0x8051: 3, 0x881A: 8, 0x8814: 16, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8C3A: 4, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8D7C: 4, 0x8236: 4, 0x823B: 8, 0x8D70: 16, 0x8E8C: 1, 0x8E8D: 1 };
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, o) {
    const g = get.call(this, k, o); if (!g || !/^webgl/.test(k) || g.__h) return g; g.__h = true; H.gl = g;
    const wrap = (f, w) => { const r = g[f].bind(g); g[f] = (...a) => w(r, a); };
    const tri = (m, c, i = 1) => { H.n.draws++; if (m === 4) H.n.tris += c / 3 * i; else if (m === 5) H.n.tris += (c - 2) * i; };
    wrap('drawArrays', (r, a) => { tri(a[0], a[2]); r(...a); }); wrap('drawElements', (r, a) => { tri(a[0], a[1]); r(...a); });
    wrap('drawArraysInstanced', (r, a) => { tri(a[0], a[2], a[3]); r(...a); }); wrap('drawElementsInstanced', (r, a) => { tri(a[0], a[1], a[4]); r(...a); });
    wrap('linkProgram', (r, a) => { H.n.programs++; r(...a); }); wrap('bindFramebuffer', (r, a) => { H.n.passes++; r(...a); });
    const sz = new Map(), full = new WeakSet(), bound = {}, unit = { u: 0 }; let fbuf = {}, rb = null;
    const set = (kind, obj, bytes) => { if (!obj) return; const old = sz.get(obj) || 0; H.mem[kind] += bytes - old; sz.set(obj, bytes); H.mem.peak = Math.max(H.mem.peak, H.mem.tex + H.mem.buf + H.mem.rb); };
    wrap('activeTexture', (r, a) => { unit.u = a[0]; r(...a); }); wrap('bindTexture', (r, a) => { bound[unit.u + '|' + a[0]] = a[1]; r(...a); });
    const face = t => t >= 0x8515 && t <= 0x851A ? 0x8513 : t, cur = t => bound[unit.u + '|' + face(t)];
    const mips = (l, w, h, d = 1) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * d; return n; };
    wrap('texStorage2D', (r, a) => { full.add(cur(a[0])); set('tex', cur(a[0]), mips(a[1], a[3], a[4]) * (BPP[a[2]] || 4) * (a[0] === 0x8513 ? 6 : 1)); r(...a); });
    wrap('texStorage3D', (r, a) => { full.add(cur(a[0])); set('tex', cur(a[0]), mips(a[1], a[3], a[4], a[5]) * (BPP[a[2]] || 4)); r(...a); });
    wrap('texImage2D', (r, a) => { const w = a.length > 7 ? a[3] : (a[5]?.width || 0), h = a.length > 7 ? a[4] : (a[5]?.height || 0); if (a[1] === 0) set('tex', cur(a[0]), w * h * (BPP[a[2]] || 4) * (a[0] !== face(a[0]) ? 6 : 1)); H.n.upload += w * h * 4; r(...a); });
    wrap('texSubImage2D', (r, a) => { const w = a.length > 7 ? a[4] : (a[6]?.width || 0), h = a.length > 7 ? a[5] : (a[6]?.height || 0); H.n.upload += w * h * 4; r(...a); });
    wrap('texImage3D', (r, a) => { if (a[1] === 0) set('tex', cur(a[0]), a[3] * a[4] * a[5] * (BPP[a[2]] || 4)); H.n.upload += a[3] * a[4] * a[5] * 4; r(...a); });
    wrap('generateMipmap', (r, a) => { const t = cur(a[0]); if (t && !full.has(t)) { full.add(t); set('tex', t, (sz.get(t) || 0) * 4 / 3); } r(...a); });
    wrap('compressedTexImage2D', (r, a) => { const t = cur(a[0]), n = a[6]?.byteLength || 0; if (a[1] === 0) { set('tex', t, 0); } set('tex', t, (sz.get(t) || 0) + n); H.n.upload += n; r(...a); });
    wrap('compressedTexSubImage2D', (r, a) => { H.n.upload += a[7]?.byteLength || 0; r(...a); });
    wrap('deleteTexture', (r, a) => { set('tex', a[0], 0); sz.delete(a[0]); r(...a); });
    wrap('bindBuffer', (r, a) => { fbuf[a[0]] = a[1]; r(...a); }); wrap('bufferData', (r, a) => { const b = typeof a[1] === 'number' ? a[1] : a[1]?.byteLength || 0; set('buf', fbuf[a[0]], b); H.n.upload += b; r(...a); });
    wrap('bufferSubData', (r, a) => { H.n.upload += a[2]?.byteLength || 0; r(...a); }); wrap('deleteBuffer', (r, a) => { set('buf', a[0], 0); sz.delete(a[0]); r(...a); });
    wrap('bindRenderbuffer', (r, a) => { rb = a[1]; r(...a); }); wrap('renderbufferStorage', (r, a) => { set('rb', rb, a[2] * a[3] * (BPP[a[1]] || 4)); r(...a); });
    wrap('renderbufferStorageMultisample', (r, a) => { set('rb', rb, a[1] * a[3] * a[4] * (BPP[a[2]] || 4)); r(...a); }); wrap('deleteRenderbuffer', (r, a) => { set('rb', a[0], 0); sz.delete(a[0]); r(...a); });
    return g;
  };
})();
