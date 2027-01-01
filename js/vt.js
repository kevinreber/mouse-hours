// Streamed 4K surfaces. Each surface is stored as two small feature grids and a tiny network (tools/surfaces/ntc.py).
// The graphics card rebuilds just the 128-texel tiles that are on screen, into a fixed-size pool, and a table says where
// each tile sits. A 512 version of every surface is always in memory, so there is never a hole while a tile is on its way.
import * as THREE from 'three';

export const LAYERS = ['wood', 'grain', 'tile', 'subtile', 'brick', 'concrete', 'asphalt', 'grass', 'snow', 'plaster', 'fabric', 'marble', 'card', 'bark', 'rug', 'metal'];
const DIR = 'assets/surfaces/', N = 4096, PAGE = 128, EDGE = 4, SLOT = PAGE + EDGE * 2, MIPS = 3, TAIL = 512, TALL = 1024, NL = LAYERS.length;
const U = v => ({ value: v }), at = (m, x, y) => [m ? 32 + x : x, m === 2 ? 16 + y : y]; // where a page's entry sits inside its layer's 64 x 32 patch of the table

// the network of ntc.py: 24 numbers in, two hidden rows of 32, 8 channels out
const NET = `
precision highp float; precision highp sampler2D;
uniform sampler2D tL; uniform vec4 W[522]; uniform vec3 at; uniform float span, n, lod, edge, big; // at: page x, y and texel step
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
vec4 act(vec4 x){ return clamp(x, 0., 6.); }
vec3 A(ivec2 p){ return texelFetch(tL, ivec2(p.x & (int(n) - 1), p.y & (int(n) - 1)), 0).rgb; }
vec3 B(ivec2 p, int k){ int m = int(n) / 2; return texelFetch(tL, ivec2(int(n) + (p.x & (m - 1)), (p.y & (m - 1)) + k * m), 0).rgb; }
void main(){
  vec2 t = (at.xy * span + floor(gl_FragCoord.xy - OFF) - edge + .5) * at.z; // texel centre, in full-size texels
  vec2 a = t / GRID - .5, b = t / (GRID * 2.) - .5; ivec2 ia = ivec2(floor(a)), ib = ivec2(floor(b)); vec2 f = fract(a), g = fract(b); const ivec2 X = ivec2(1, 0), Y = ivec2(0, 1);
  vec3 a0 = (A(ia) - .5) * (1. - f.x) * (1. - f.y) * 4., a1 = (A(ia + X) - .5) * f.x * (1. - f.y) * 4., a2 = (A(ia + Y) - .5) * (1. - f.x) * f.y * 4., a3 = (A(ia + X + Y) - .5) * f.x * f.y * 4.;
  vec3 b0 = mix(mix(B(ib, 0), B(ib + X, 0), g.x), mix(B(ib + Y, 0), B(ib + X + Y, 0), g.x), g.y) * 2. - 1., b1 = mix(mix(B(ib, 1), B(ib + X, 1), g.x), mix(B(ib + Y, 1), B(ib + X + Y, 1), g.x), g.y) * 2. - 1.;
  f = f * 2. - 1.; g = g * 2. - 1.;
  vec4 x[6]; x[0] = vec4(a0, a1.x); x[1] = vec4(a1.yz, a2.xy); x[2] = vec4(a2.z, a3); x[3] = vec4(b0, b1.x); x[4] = vec4(b1.yz, f); x[5] = vec4(f.x * f.y, g.x, lod, g.y);
  vec4 h[8], k[8]; int w = 0;
  for (int j = 0; j < 8; j++) { vec4 s = W[512 + j]; for (int i = 0; i < 6; i++) { s += mat4(W[w], W[w + 1], W[w + 2], W[w + 3]) * x[i]; w += 4; } h[j] = act(s); }
  for (int j = 0; j < 8; j++) { vec4 s = BIAS2[j]; for (int i = 0; i < 8; i++) { s += mat4(W[w], W[w + 1], W[w + 2], W[w + 3]) * h[i]; w += 4; } k[j] = act(s); }
  vec4 r0 = W[520], r1 = W[521]; for (int i = 0; i < 8; i++) { r0 += mat4(W[w], W[w + 1], W[w + 2], W[w + 3]) * k[i]; w += 4; } for (int i = 0; i < 8; i++) { r1 += mat4(W[w], W[w + 1], W[w + 2], W[w + 3]) * k[i]; w += 4; }
  r0 = clamp(r0, 0., 1.); r1 = clamp(r1, 0., 1.); // r g b nx | ny rough ao height
  vec3 c = r0.rgb; c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  if (big > .5) o0 = vec4(r1.w); else o0 = vec4(c, r1.w); o1 = vec4(r0.w, r1.xyz);
}`.replaceAll('OFF', 'off').replaceAll('GRID', 'grid').replace('uniform vec3 at;', 'uniform vec3 at; uniform vec2 off; uniform float grid; uniform vec4 BIAS2[8];');
// phones may allow too few uniforms for the weights; they read them from a texture instead
const NET_TEX = NET.replace('uniform vec4 W[522];', 'uniform sampler2D tW;').replace(/W\[([^\]]+)\]/g, 'texelFetch(tW, ivec2($1, 0), 0)');
// columns of four weights per mat4, in the order the loops above read them
function pack(j) {
  const H = 32, out = new Float32Array(522 * 4); let o = 0;
  const block = (w, ni, no) => { for (let c = 0; c < no / 4; c++) for (let r = 0; r < ni / 4; r++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) out[o++] = w[(r * 4 + i) * no + c * 4 + k]; };
  block(j.w1, 24, H); block(j.w2, H, H); block(j.w3, H, 8); out.set(j.b1, 512 * 4); out.set(j.b3, 520 * 4); return { W: out, b2: new Float32Array(j.b2) };
}

// decoded away from the game's own thread, so sending a grid to the card never stops a frame
const picture = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.needsUpdate = true; return t; };
const drop = t => { t.dispose(); t.image.close(); };

export class Surfaces {
  constructor(R) {
    this.R = R; this.few = R.capabilities.maxFragmentUniforms < 640; this.base = {}; this.fine = {}; this.pages = new Map(); this.want = new Map(); this.wait = {}; this.tick = 0; this.made = 0; this.on = true; this.fineOn = true; this.active = new Set();
    this.qs = new THREE.Scene(); this.qc = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs.add(this.quad);
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tL: U(null), W: U(new Float32Array(522 * 4)), BIAS2: U(new Float32Array(32)), at: U(new THREE.Vector3()), off: U(new THREE.Vector2()), span: U(0), n: U(0), lod: U(0), edge: U(0), grid: U(4), big: U(0) }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: this.few ? NET_TEX : NET }); if (this.few) { const t = this.tW = new THREE.DataTexture(new Float32Array(522 * 4), 522, 1, THREE.RGBAFormat, THREE.FloatType); this.m.uniforms.tW = U(t); delete this.m.uniforms.W; }
    this.table = new THREE.DataTexture(this.T = new Uint8Array(64 * 32 * NL * 4), 64, 32 * NL); this.table.needsUpdate = true;
    const arr = (s, fmt, aniso, count, ...f) => { const a = new THREE.WebGLArrayRenderTarget(s, s, NL, { count, depthBuffer: false, format: fmt, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); a.textures.forEach((t, i) => { t.internalFormat = f[i]; t.isDataArrayTexture = true; t.wrapR = THREE.ClampToEdgeWrapping; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }); return a; };
    const A = Math.min(8, R.capabilities.getMaxAnisotropy());
    this.tail = arr(TAIL, THREE.RGBAFormat, A, 2, 'SRGB8_ALPHA8', null); this.tall = arr(TALL, THREE.RedFormat, 1, 1, 'R8'); this.low = [];
    this.uniforms = { tTable: U(this.table), tPoolA: U(null), tPoolN: U(null), tTailA: U(this.tail.textures[0]), tTailN: U(this.tail.textures[1]), tTall: U(this.tall.texture), uPool: U(1), uFine: U(0) };
    this.setPool(0);
  }
  // side: tiles along one side of the pool. 0 turns streaming off and leaves the 512 versions.
  setPool(side) {
    side = Math.min(side, Math.floor(this.R.capabilities.maxTextureSize / SLOT)); if (side === this.side) return; this.side = side; this.pool?.dispose(); this.pool = null; this.pages.clear(); this.free = []; this.T.fill(0); this.table.needsUpdate = true; this.uniforms.uFine.value = 0; this.uniforms.tPoolA.value = this.uniforms.tPoolN.value = null; if (!side) return;
    const P = this.pool = new THREE.WebGLRenderTarget(side * SLOT, side * SLOT, { count: 2, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); P.textures[0].internalFormat = 'SRGB8_ALPHA8';
    for (let y = side - 1; y >= 0; y--) for (let x = side - 1; x >= 0; x--) this.free.push([x, y]); const u = this.uniforms; u.tPoolA.value = P.textures[0]; u.tPoolN.value = P.textures[1]; u.uPool.value = side * SLOT; u.uFine.value = 1;
  }
  async file(name) { // the grids as a picture, the network as JSON
    const [t, j] = await Promise.all([picture(DIR + name + '.webp'), fetch(DIR + name + '.json').then(r => r.json())]); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return { t, n: j.n, grid: j.grid, ...pack(j) };
  }
  use(s) { const u = this.m.uniforms; u.tL.value = s.t; if (this.few) { this.tW.image.data.set(s.W); this.tW.needsUpdate = true; } else u.W.value = s.W; u.BIAS2.value = s.b2; u.n.value = s.n / s.grid; u.grid.value = s.grid; }
  draw(target, layer = 0) { const R = this.R, old = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; this.quad.material = this.m; R.setRenderTarget(target, layer); R.render(this.qs, this.qc); R.setRenderTarget(old); R.autoClear = ac; }
  // the always-present versions of these surfaces
  async ready(names) {
    await Promise.all(names.filter(n => LAYERS.includes(n)).map(n => this.wait[n] ||= this.file(n + '.1k').then(s => { this.base[n] = s; }).catch(e => { console.warn('Could not load surface', n, e); delete this.wait[n]; })));
  }
  bake(names) {
    const todo = names.filter(n => this.base[n] && !this.base[n].baked), u = this.m.uniforms;
    todo.forEach((n, i) => { const s = this.base[n]; s.baked = true; this.low.push(n); this.use(s); u.at.value.set(0, 0, 2); u.off.value.set(0, 0); u.span.value = u.edge.value = u.big.value = 0; u.lod.value = 1; for (const t of this.tail.textures) t.generateMipmaps = i === todo.length - 1; this.draw(this.tail, LAYERS.indexOf(n)); });
  }
  // relief, one surface a frame, so opening a place doesn't wait for it
  relief() {
    const n = this.low.shift(), u = this.m.uniforms; if (!n) return; this.use(this.base[n]); u.at.value.set(0, 0, 1); u.off.value.set(0, 0); u.span.value = u.edge.value = u.lod.value = 0; u.big.value = 1;
    this.m1 ||= Object.assign(this.m.clone(), { uniforms: u, fragmentShader: this.m.fragmentShader.replace('layout(location = 1) out vec4 o1;', 'vec4 o1;') }); const m = this.m; this.m = this.m1; this.tall.texture.generateMipmaps = !this.low.length; this.draw(this.tall, LAYERS.indexOf(n)); this.m = m;
  }
  // Which surfaces this place uses: their full-size grids load in the background and the others' are let go.
  enter(names) { this.active = new Set(names); for (const n in this.fine) if (!this.active.has(n) && this.fine[n].t) { drop(this.fine[n].t); this.fine[n].W = null; delete this.fine[n]; } }
  wantFine(n) { if (!this.fineOn || this.fine[n] || !this.active.has(n)) return; const f = this.fine[n] = {}; this.file(n + '.4k').then(s => { if (this.fine[n] === f) Object.assign(f, s); else drop(s.t); }).catch(() => { }); }
  // one request per visible tile, from the visibility buffer: layer, size level, column, row, how many pixels asked
  ask(req) { this.want = req; }
  update(budget = 6) {
    if (!this.pool) return; this.relief(); this.tick++; if (this.tick % 60 === 0) for (const n in this.fine) { const f = this.fine[n]; if (f.t && f.up && f.used < this.tick - 180) { f.t.dispose(); f.up = false; } } // grids that made all their tiles leave the card; they go back when asked for
    const todo = [];
    for (const [key, count] of this.want) {
      let L = key & 15, m = key >> 4 & 3, x = key >> 6 & 31, y = key >> 11 & 31; const n = LAYERS[L]; if (m >= MIPS || !this.base[n]) continue;
      if (m < 2) { this.wantFine(n); if (!this.fine[n]?.t) { x >>= 2 - m; y >>= 2 - m; m = 2; } }
      const k = L | m << 4 | x << 6 | y << 11, p = this.pages.get(k); if (p) { p.seen = this.tick; continue; } todo.push([k, L, m, x, y, count * (m + 1)]);
    }
    if (!todo.length) return; todo.sort((a, b) => b[5] - a[5]); let made = 0; const u = this.m.uniforms, done = new Set();
    for (const [k, L, m, x, y] of todo) {
      if (made >= budget) break; if (done.has(k)) continue; done.add(k); let s = this.free.pop();
      if (!s) { let old = null, ok = 0; for (const [q, p] of this.pages) if (p.seen < this.tick - 20 && (!old || p.seen < old.seen)) { old = p; ok = q; } if (!old) break; this.pages.delete(ok); this.dirty = true; s = old.s; }
      const src = m === 2 ? this.base[LAYERS[L]] : this.fine[LAYERS[L]]; this.use(src); src.used = this.tick; src.up = true; u.at.value.set(x, y, m === 2 ? 1 : 1 << m); u.lod.value = m === 2 ? 0 : m; u.span.value = PAGE; u.edge.value = EDGE; u.off.value.set(s[0] * SLOT, s[1] * SLOT); u.big.value = 0;
      this.pool.viewport.set(s[0] * SLOT, s[1] * SLOT, SLOT, SLOT); this.pool.scissor.copy(this.pool.viewport); this.pool.scissorTest = true; this.draw(this.pool); this.pages.set(k, { s, seen: this.tick, L, m, x, y }); made++; this.made++; this.dirty = true;
    }
    if (this.dirty) this.write();
  }
  // Every table entry points at its own tile or, until that exists, the next larger one.
  write() {
    const T = this.T; T.fill(0); this.dirty = false; const P = [...this.pages.values()].sort((a, b) => b.m - a.m);
    for (const p of P) for (let m = p.m; m >= 0; m--) { const k = 1 << p.m - m, X = p.x * k, Y = p.y * k; for (let y = Y; y < Y + k; y++) for (let x = X; x < X + k; x++) { const [u, v] = at(m, x, y), o = ((p.L * 32 + v) * 64 + u) * 4; T[o] = p.s[0]; T[o + 1] = p.s[1]; T[o + 2] = p.m; T[o + 3] = 255; } }
    this.table.needsUpdate = true;
  }
  stats() { const f = Object.keys(this.fine).filter(n => this.fine[n].t); return { tiles: this.pages.size, room: (this.side || 0) ** 2, rebuilt: this.made, full: f }; }
}

// Shader side. lod 0 is the 4096 version. dx, dy: how far the coordinate moves per pixel. j: two random numbers.
export const VT_GLSL = `
precision highp sampler2DArray;
uniform sampler2D tTable, tPoolA, tPoolN; uniform sampler2DArray tTailA, tTailN, tTall; uniform float uPool, uFine;
// Picks one size level and one point along the stretched direction at random; the frames around it average them out.
float vtLod(vec2 dx, vec2 dy, vec2 j, inout vec2 uv){
  float a = dot(dx, dx), b = dot(dy, dy), M = sqrt(max(a, b)) * ${N}., m = sqrt(min(a, b)) * ${N}.; m = max(m, M / 8.); uv += (a > b ? dx : dy) * (j.x - .5) * (1. - m / max(M, 1e-6)); return log2(max(m, 1e-4)) - .5 + j.y; }
ivec3 vtPage(vec2 uv, float lod){ int m = int(clamp(floor(lod + .5), 0., 3.)); return ivec3(ivec2(fract(uv) * float(32 >> m)), m); }
void vtSample(float L, vec2 uv, vec2 dx, vec2 dy, vec2 j, out vec4 a, out vec4 n){
  vec2 q = uv; float lod = vtLod(dx, dy, j, q);
  if (uFine > .5 && lod < 2.5) {
    ivec3 p = vtPage(q, lod); vec4 t = texelFetch(tTable, ivec2(p.z > 0 ? 32 + p.x : p.x, int(L) * 32 + (p.z == 2 ? 16 + p.y : p.y)), 0) * 255.;
    if (t.a > 1.) { vec2 c = (floor(t.rg + .5) * ${SLOT}. + ${EDGE}. + mod(fract(q) * ${N}. / exp2(floor(t.b + .5)), ${PAGE}.)) / uPool; a = textureLod(tPoolA, c, 0.); n = textureLod(tPoolN, c, 0.); return; }
  }
  a = textureGrad(tTailA, vec3(uv, L), dx, dy); n = textureGrad(tTailN, vec3(uv, L), dx, dy);
}`;
