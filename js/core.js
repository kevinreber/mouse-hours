// Rendering helpers, procedural textures, the map builder and the physics world.
// Scale: 1 unit is about 8 cm, so the mouse is roughly 1 unit long and a kitchen counter is 11 units high.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wear } from './look.js';
import { surface, prop } from './assets.js';
export { THREE, RoundedBoxGeometry };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- textures ---------- */
export function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const speckle = (g, w, h, n, cols, a = .12, s = 2) => {
  const r = rng(7); g.globalAlpha = a;
  for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const z = 1 + r() * s; g.fillRect(r() * w, r() * h, z, z); }
  g.globalAlpha = 1;
};
const TEX = {
  subtile: g => { // white station / backsplash tile
    g.fillStyle = '#b8b3a6'; g.fillRect(0, 0, 512, 512); const r = rng(4);
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = 224 + r() * 22 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 14})`; g.fillRect(i * 128 + (j % 2) * 64 + 3, j * 64 + 3, 122, 58); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(i * 128 + (j % 2) * 64 + 8, j * 64 + 8, 112, 7); }
    speckle(g, 512, 512, 500, ['#5a4a30'], .12, 3);
  },
  grass: g => {
    g.fillStyle = '#3f5130'; g.fillRect(0, 0, 512, 512); const r = rng(8);
    for (let i = 0; i < 5200; i++) { g.strokeStyle = ['#55703a', '#2d3d22', '#6b7d45', '#4a5f33', '#8b8a55'][i % 5]; g.globalAlpha = .55; g.lineWidth = 1.4; const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 10 - 5, y - 5 - r() * 9); g.stroke(); }
    g.globalAlpha = 1;
  },
  snow: g => { g.fillStyle = '#bcc7da'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 2400, ['#dfe6f2', '#9fadc6'], .35, 4); },
  card: g => { g.fillStyle = '#b98a58'; g.fillRect(0, 0, 256, 256); g.globalAlpha = .1; g.fillStyle = '#5c3a1a'; for (let i = 0; i < 256; i += 8) g.fillRect(i, 0, 3, 256); g.globalAlpha = 1; speckle(g, 256, 256, 700, ['#6b4523', '#e0b888'], .16, 3); },
  bark: g => { g.fillStyle = '#55402f'; g.fillRect(0, 0, 512, 512); const r = rng(6); for (let i = 0; i < 420; i++) { g.fillStyle = i % 2 ? 'rgba(24,14,8,.5)' : 'rgba(140,112,84,.3)'; const x = r() * 512, y = r() * 512; g.fillRect(x, y, 3 + r() * 6, 30 + r() * 80); } },
  pack: g => { // 32 made-up grocery labels, 8 across
    const r = rng(23), N = ['OATIES', 'SUDS', 'BEANS', 'CRISPS', 'TOMATO', 'NOODLE', 'COFFEE', 'KIBBLE', 'RICE', 'SOUP', 'COCOA', 'CRACKERS', 'TUNA', 'FLAKES', 'PICKLES', 'BLEACH'], C = [['#8c2a1e', '#f0e2c0'], ['#d9b14a', '#5a2415'], ['#27506a', '#f2ead6'], ['#e4dcc8', '#7a2a20'], ['#3f5c34', '#f0e0a8'], ['#b5602a', '#fff2d8'], ['#4a3550', '#e8cf8a'], ['#d8d4cc', '#24426a']];
    for (let i = 0; i < 32; i++) { const x = i % 8 * 64, y = (i >> 3) * 128, [a, b] = C[(i * 5 + (i >> 3)) % 8]; g.fillStyle = a; g.fillRect(x, y, 64, 128); g.fillStyle = b; i % 3 === 0 ? g.fillRect(x, y + 26, 64, 30) : i % 3 === 1 ? (g.beginPath(), g.ellipse(x + 32, y + 42, 28, 20, 0, 0, 7), g.fill()) : g.fillRect(x + 4, y + 20, 56, 44); g.fillStyle = a; g.font = '800 13px sans-serif'; g.textAlign = 'center'; g.fillText(N[i % 16], x + 32, y + 46, 50); g.fillStyle = b; g.beginPath(); g.ellipse(x + 32, y + 90, 17, 13, 0, 0, 7); g.fill(); g.fillStyle = ['#c8872e', '#a8352a', '#6f8a3a', '#7a4a24'][i % 4]; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + 22 + r() * 20, y + 84 + r() * 12, 4, 0, 7); g.fill(); } g.fillStyle = b; g.globalAlpha = .7; g.fillRect(x + 6, y + 112, 52, 2); g.fillRect(x + 6, y + 117, 36, 2); g.globalAlpha = 1; }
  },
  rug: g => { // knotted wool: small medallions on a worn red ground
    g.fillStyle = '#5e211f'; g.fillRect(0, 0, 512, 512); const r = rng(6), dia = (x, y, q, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.fill(); };
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const x = i * 128, y = j * 128; dia(x, y, 54, '#1c2b38'); dia(x, y, 46, '#8d7146'); dia(x, y, 40, '#5e211f'); dia(x, y, 26, '#1c2b38'); dia(x, y, 14, '#a08a60'); dia(x + 64, y + 64, 44, '#33201c'); dia(x + 64, y + 64, 37, '#7d3a2c'); dia(x + 64, y + 64, 20, '#8d7146'); dia(x + 64, y + 64, 10, '#1c2b38'); }
    for (let y = 0; y < 512; y += 3) for (let x = 0; x < 512; x += 3) { g.fillStyle = r() < .5 ? '#000' : '#e8d4b0'; g.globalAlpha = r() * .2; g.fillRect(x, y, 3, 3); } g.globalAlpha = 1;
  },
};
// family: [texture, world units per tile, roughness, metalness, extra]
const FAM = {
  matte: [0, 1, .9, 0], gloss: [0, 1, .22, .05], satin: [0, 1, .5, .05], metal: [0, 1, .38, .75],
  wood: ['wood', 14, .8, 0], grain: ['grain', 12, .8, 0], tile: ['tile', 14, .8, 0], subtile: ['subtile', 12, .25, 0],
  brick: ['brick', 12.5, 1, 0], concrete: ['concrete', 24, 1, 0], asphalt: ['asphalt', 13, 1, 0], grass: ['grass', 18, 1, 0],
  snow: ['snow', 20, .9, 0], plaster: ['plaster', 25, 1, 0], fabric: ['fabric', 5, 1, 0], marble: ['marble', 10, .4, 0],
  card: ['card', 6, .95, 0], bark: ['bark', 14, 1, 0], pack: ['pack', 1, .5, 0], rug: ['rug', 16, 1, 0],
};
// how dirty and how rough to the touch each family is; see wear() in look.js
const WEAR = {
  gloss: { amt: .45, bump: .004 }, satin: { amt: .8, bump: .01 }, metal: { amt: .7, bump: .006 }, wood: { amt: .7, bump: .008 }, grain: { amt: .7, bump: .01 }, tile: { amt: .7, bump: .006 }, subtile: { bump: .025 },
  brick: { amt: .75, bump: .03 }, concrete: { amt: .8, bump: .02 }, asphalt: { amt: .8, bump: .02 }, grass: { bump: .12 }, snow: { amt: .5, bump: .06 }, plaster: { amt: .7, bump: .014 }, fabric: { amt: .7, bump: .006 }, marble: { amt: .5, bump: .004 }, card: { bump: .03 }, pack: { amt: .5, bump: .003 }, bark: { bump: .16 }, rug: { bump: .03 },
};
// families that use a photographed surface; the rest are drawn above
const PHOTO = { wood: 1, grain: 1, tile: 1, brick: 1, concrete: 1, asphalt: 1, plaster: 1, fabric: 1, marble: 1 };
const texCache = {}, matCache = {};
export function mat(fam) {
  if (matCache[fam]) return matCache[fam];
  let m;
  if (fam === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true });
  else if (fam === 'pane') m = new THREE.MeshStandardMaterial({ color: '#05070a', roughness: .12, emissive: '#fff', emissiveIntensity: .8, emissiveMap: paneTex() }); // windows, see facade() in maps.js
  else if (fam === 'glass') m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .28, roughness: .08, metalness: .1, depthWrite: false });
  else {
    const [t, , r, me] = FAM[fam];
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: me });
    const ph = surface(fam); if (ph?.n) { m.normalMap = ph.n; m.normalScale.setScalar(fam === 'brick' ? 1.3 : 1); if (fam === 'rug') m.normalScale.setScalar(1.6); }
    if (PHOTO[fam]) { m.map = ph?.d || null; if (ph?.r) m.roughnessMap = ph.r; } else if (t) m.map = texCache[t] ||= canvasTex(t === 'card' ? 256 : 512, t === 'card' ? 256 : 512, TEX[t]);
  }
  if (FAM[fam]) wear(m, WEAR[fam] || {});
  return matCache[fam] = m;
}
const glowTex = canvasTex(128, 128, g => { const a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(.25, 'rgba(255,255,255,.42)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); }, false);
export function halo(color, size, opacity = .6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }));
  s.scale.setScalar(size); return s;
}
export { glowTex };

/* ---------- physics ---------- */
const CELL = 10;
export class World {
  constructor() { this.cols = []; this.grid = new Map(); this.dyn = []; this.stamp = 0; this.floor = 0; this.bounds = null; }
  add(c) {
    if (c.r) { c.x0 = c.x - c.r; c.x1 = c.x + c.r; c.z0 = c.z - c.r; c.z1 = c.z + c.r; }
    c.s = 0; this.cols.push(c);
    for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++) for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
      const k = i * 4096 + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
    }
    return c;
  }
  near(x, z, r) {
    const out = [], s = ++this.stamp;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const a = this.grid.get(i * 4096 + j); if (a) for (const c of a) if (c.s !== s && !c.off) { c.s = s; out.push(c); }
    }
    for (const c of this.dyn) if (!c.off) { c.x0 = c.x - c.r; c.x1 = c.x + c.r; c.z0 = c.z - c.r; c.z1 = c.z + c.r; out.push(c); }
    return out;
  }
  // circle against collider footprint: null, or push-out normal and depth
  static push(c, x, z, r) {
    if (c.r) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), R = r + c.r;
      if (d >= R) return null; return d < 1e-5 ? [1, 0, R] : [dx / d, dz / d, R - d];
    }
    const qx = clamp(x, c.x0, c.x1), qz = clamp(z, c.z0, c.z1), dx = x - qx, dz = z - qz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return null;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); return [dx / d, dz / d, r - d]; }
    const a = x - c.x0, b = c.x1 - x, e = z - c.z0, f = c.z1 - z, m = Math.min(a, b, e, f);
    return m === a ? [-1, 0, a + r] : m === b ? [1, 0, b + r] : m === e ? [0, -1, e + r] : [0, 1, f + r];
  }
  // b: {x,y,z,r,h,step,grounded}
  move(b, dx, dy, dz) {
    b.x += dx; b.z += dz; b.hit = null; b.bump = false;
    const cs = this.near(b.x, b.z, b.r + 1);
    for (let it = 0; it < 3; it++) {
      let any = false;
      for (const c of cs) {
        if (c.y0 >= b.y + b.h - .01 || c.y1 <= b.y + .01) continue;
        const p = World.push(c, b.x, b.z, b.r); if (!p || p[2] < 1e-4) continue;
        if (c.y1 - b.y <= b.step && dy <= .2 && this.headroom(cs, b, c.y1)) { b.y = c.y1; b.grounded = true; b.on = c; if (dy < 0) dy = 0; any = true; continue; }
        b.x += p[0] * p[2]; b.z += p[1] * p[2]; any = true;
        if (!b.hit || c.climb) b.hit = { c, nx: p[0], nz: p[1] };
      }
      if (!any) break;
    }
    if (this.bounds) { const B = this.bounds; b.x = clamp(b.x, B[0] + b.r, B[1] - b.r); b.z = clamp(b.z, B[2] + b.r, B[3] - b.r); }
    const old = b.y; b.y += dy;
    if (dy <= 0) {
      let top = this.floor, on = null;
      for (const c of cs) if (c.y1 > top && c.y1 <= old + .06 && World.push(c, b.x, b.z, b.r * .75)) { top = c.y1; on = c; }
      if (b.y <= top + (b.grounded ? .02 : 0)) { b.y = top; b.grounded = true; b.on = on; } else { b.grounded = false; b.on = null; }
    } else {
      b.grounded = false; b.on = null;
      for (const c of cs) if (c.y0 >= old + b.h - .06 && c.y0 < b.y + b.h && World.push(c, b.x, b.z, b.r * .75)) { b.y = c.y0 - b.h; b.bump = true; }
    }
  }
  headroom(cs, b, y) { for (const c of cs) if (c.y0 < y + b.h && c.y1 > y + .01 && World.push(c, b.x, b.z, b.r * .8)) return false; return true; }
  // highest standable surface at x,z below y
  ground(x, z, y = 1e3, r = .2) { let t = this.floor; for (const c of this.near(x, z, r)) if (c.y1 > t && c.y1 <= y && World.push(c, x, z, r)) t = c.y1; return t; }
  inside(x, y, z, r = .3) { for (const c of this.near(x, z, r)) if (c.y0 < y + .5 && c.y1 > y + .02 && World.push(c, x, z, r)) return true; return false; }
  // first hit distance along a ray, or max
  ray(ox, oy, oz, dx, dy, dz, max, skipSee = false) {
    let best = max;
    for (const c of this.cols) {
      if (c.off || (skipSee && c.see)) continue;
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-7) { if (ox < c.x0 || ox > c.x1) continue; } else { let a = (c.x0 - ox) / dx, b = (c.x1 - ox) / dx; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
      if (Math.abs(dz) < 1e-7) { if (oz < c.z0 || oz > c.z1) continue; } else { let a = (c.z0 - oz) / dz, b = (c.z1 - oz) / dz; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
      if (Math.abs(dy) < 1e-7) { if (oy < c.y0 || oy > c.y1) continue; } else { let a = (c.y0 - oy) / dy, b = (c.y1 - oy) / dy; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
      if (t0 < best) best = t0;
    }
    return best;
  }
  sees(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1; return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d, true) >= d - .3; }
}

/* ---------- builder ---------- */
// A box with small bevels whose shading blends into the faces, so edges catch the light like real ones.
function chamfer(w, h, d, b) {
  if (b < .012) return new THREE.BoxGeometry(w, h, d);
  const H = [w / 2, h / 2, d / 2], pos = [], nor = [], v = (s, ax) => { for (let k = 0; k < 3; k++) { pos.push(s[k] * (H[k] - (k === ax ? 0 : b))); nor.push(k === ax ? s[k] : 0); } };
  const tri = (a, b_, c) => { // [sign vector, face axis] x 3, wound to face outwards
    const p = [a, b_, c].map(([s, ax]) => s.map((q, k) => q * (H[k] - (k === ax ? 0 : b)))), u = p[1].map((q, k) => q - p[0][k]), t = p[2].map((q, k) => q - p[0][k]), n = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]], m = p[0].map((q, k) => q + p[1][k] + p[2][k]);
    for (const [s, ax] of n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? [a, b_, c] : [a, c, b_]) v(s, ax); };
  for (let ax = 0; ax < 3; ax++) { const p = (ax + 1) % 3, q = (ax + 2) % 3; for (const s of [-1, 1]) { const c = (i, j) => { const r = [0, 0, 0]; r[ax] = s; r[p] = i; r[q] = j; return r; }; tri([c(-1, -1), ax], [c(1, -1), ax], [c(1, 1), ax]); tri([c(-1, -1), ax], [c(1, 1), ax], [c(-1, 1), ax]);
    for (const t of [-1, 1]) { const e = (i) => { const r = [0, 0, 0]; r[ax] = s; r[p] = t; r[q] = i; return r; }; tri([e(-1), ax], [e(1), ax], [e(1), p]); tri([e(-1), ax], [e(1), p], [e(-1), p]); } } }
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const s = [i, j, k]; tri([s, 0], [s, 1], [s, 2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
}
// 16 views through a window: 8 lit rooms, then 8 dark ones
let panes; const paneTex = () => panes ||= canvasTex(1024, 1536, (g, W, H) => {
  const r = rng(44), w = W / 4, h = H / 4; for (let i = 0; i < 16; i++) {
    const x = i % 4 * w, y = (i >> 2) * h, lit = i < 8, k = i % 8; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
    const wall = ['#8a5a30', '#7c6238', '#6d5a48', '#87502e', '#5d6a6a', '#8b6a3c', '#73482e', '#50586e'][k], a = g.createRadialGradient(w * (.3 + r() * .4), h * .3, 10, w / 2, h * .4, h * .8); a.addColorStop(0, lit ? '#ffdf9c' : '#1a2234'); a.addColorStop(.25, lit ? wall : '#111827'); a.addColorStop(1, lit ? '#1d1009' : '#05070c'); g.fillStyle = a; g.fillRect(0, 0, w, h);
    if (lit) { g.fillStyle = '#0008'; g.fillRect(w * .1, h * .78, w * .8, h * .3); if (k % 3 === 0) { g.fillStyle = '#2a1a10'; g.fillRect(w * .52, h * .28, w * .4, h * .8); for (let q = 0; q < 26; q++) { g.fillStyle = ['#7a3a2a', '#35506a', '#6a6a3a', '#8a7a5a'][q % 4]; g.fillRect(w * .54 + q % 9 * 10, h * (.3 + (q / 9 | 0) * .15), 8, h * .11); } } if (k % 3 === 1) { g.fillStyle = '#ffeec0'; g.beginPath(); g.moveTo(w * .24, h * .6); g.lineTo(w * .3, h * .46); g.lineTo(w * .46, h * .46); g.lineTo(w * .52, h * .6); g.fill(); g.fillStyle = '#2a1a10'; g.fillRect(w * .37, h * .6, 5, h * .2); g.fillStyle = '#3a2a1c'; g.fillRect(w * .6, h * .2, w * .22, h * .2); g.fillStyle = '#9a8a6a'; g.fillRect(w * .62, h * .215, w * .18, h * .17); } if (k % 3 === 2) { g.fillStyle = '#120b08'; g.beginPath(); g.arc(w * .55, h * .5, 26, 0, 7); g.fill(); g.beginPath(); g.ellipse(w * .55, h * .84, 62, 92, 0, 0, 7); g.fill(); } }
    else { g.strokeStyle = '#2b3a5a55'; g.lineWidth = 26; g.beginPath(); g.moveTo(-20, h * .7); g.lineTo(w, h * (.1 + r() * .2)); g.stroke(); }
    const m = lit ? 1 : .12, cur = (x0, x1) => { for (let q = x0; q < x1; q += 3) { const f = .62 + .38 * Math.sin(q * .32 + Math.sin(q * .07) * 3); g.fillStyle = `rgba(${200 * f * m + 4 | 0},${(k % 2 ? 160 : 175) * f * m + 5 | 0},${(k % 2 ? 110 : 145) * f * m + 8 | 0},.94)`; g.fillRect(q, 0, 3, h); } };
    if (k === 1 || k === 4 || k === 7) { const n = 12 + r() * 26; for (let q = 0; q < n; q++) { const v = (q % 2 ? 150 : 205) * m; g.fillStyle = `rgb(${v + 4},${v * .9 + 5},${v * .72 + 8})`; g.fillRect(0, q * 8, w, 6.4); } } else if (k === 5) { cur(0, w); } else { cur(0, 30 + r() * 46); cur(w - 30 - r() * 46, w); }
    if (k === 2) { g.fillStyle = lit ? '#1c3a1c' : '#070c0a'; for (let q = 0; q < 40; q++) { g.beginPath(); g.ellipse(w * .3 + (r() - .5) * 90, h * .84 - r() * 90, 7, 22, r() * 6, 0, 7); g.fill(); } g.fillStyle = lit ? '#7a3f26' : '#0f0a08'; g.fillRect(w * .2, h * .84, w * .2, h * .16); }
    g.restore(); }
}, false);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export class Builder {
  constructor(scene, world) { this.scene = scene; this.world = world; this.buckets = {}; this.lights = []; }
  // spec 'family' or 'family:#color'
  geo(spec, g, x, y, z, o = {}) {
    const [fam, col] = spec.split(':');
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count, P = g.attributes.position, N = g.attributes.normal;
    const f = FAM[fam], uv = new Float32Array(n * 2);
    if (f && f[0] && !o.ownUV) {
      const s = o.uv || f[1], still = !o.rx && !o.ry && !o.rz && !o.s, ox = still ? x : x * .37, oy = still ? y : y * .37, oz = still ? z : z * .37, L = fam === 'grain' ? o.long ?? -1 : -1;
      for (let i = 0; i < n; i++) { // each triangle is projected along its main axis; planks run their grain lengthways
        const k = i - i % 3, ax = Math.abs(N.getX(k)), ay = Math.abs(N.getY(k)), az = Math.abs(N.getZ(k)), px = P.getX(i) + ox, py = P.getY(i) + oy, pz = P.getZ(i) + oz;
        let a, b, vert; if (ay >= ax && ay >= az) { a = px; b = pz; vert = 2; } else if (ax > az) { a = pz; b = py; vert = 1; } else { a = px; b = py; vert = 1; }
        if (L === vert) [a, b] = [b, a]; uv[i * 2] = a / s; uv[i * 2 + 1] = b / s;
      }
    } else if (g.attributes.uv) uv.set(g.attributes.uv.array);
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', P.clone()); out.setAttribute('normal', N.clone()); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    _c.set(col || '#fff'); const ca = new Float32Array(n * 3); for (let i = 0; i < n; i++) { ca[i * 3] = _c.r; ca[i * 3 + 1] = _c.g; ca[i * 3 + 2] = _c.b; }
    out.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    const s = o.s || 1; _s.set(...(Array.isArray(s) ? s : [s, s, s]));
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), _s); out.applyMatrix4(_m);
    const k = fam + (o.noShadow || fam === 'glow' || fam === 'glass' ? '|n' : ''); (this.buckets[k] ||= []).push(out);
    return this;
  }
  // x,z centre; y bottom. Solid unless o.col === false
  box(spec, x, y, z, w, h, d, o = {}) {
    this.geo(spec, o.round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(o.round, w / 2.01, h / 2.01, d / 2.01)) : chamfer(w, h, d, o.sharp || /^gl(ow|ass)/.test(spec) ? 0 : Math.min(.14, Math.min(w, h, d) * .16)), x, y + h / 2, z, { long: w >= h && w >= d ? 0 : h >= d ? 1 : 2, ...o });
    if (o.col !== false) { const sw = Math.abs(Math.sin(o.ry || 0)), cw = Math.abs(Math.cos(o.ry || 0)), W = w * cw + d * sw, D = w * sw + d * cw; this.solid(x, y, z, W, h, D, o); }
    return this;
  }
  solid(x, y, z, w, h, d, o = {}) { return this.world.add({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, climb: o.climb, see: o.see, tag: o.tag }); }
  cyl(spec, x, y, z, r, h, o = {}) {
    this.geo(spec, new THREE.CylinderGeometry(o.rt ?? r, r, h, o.seg || 20, 1, !!o.open), x, y + h / 2, z, o);
    if (o.col !== false) this.world.add({ x, z, r: Math.max(r, o.rt ?? 0), y0: y, y1: y + h, climb: o.climb, see: o.see });
    return this;
  }
  ball(spec, x, y, z, r, o = {}) { return this.geo(spec, new THREE.SphereGeometry(r, o.seg || 18, o.seg2 || 12), x, y, z, o); }
  // plank from (x0,y0,z0) up to (x1,y1,z1), along x or z
  ramp(spec, x0, y0, z0, x1, y1, z1, w, t = .3) {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), a = Math.atan2(y1 - y0, alongX ? x1 - x0 : z1 - z0);
    this.geo(spec, new THREE.BoxGeometry(alongX ? L : w, t, alongX ? w : L), (x0 + x1) / 2, (y0 + y1) / 2 - t / 2, (z0 + z1) / 2, alongX ? { rz: a } : { rx: -a });
    const n = Math.ceil(Math.abs(y1 - y0) / .22);
    for (let i = 0; i < n; i++) { const f = (i + .5) / n, y = lerp(y0, y1, (i + 1) / n); this.solid(lerp(x0, x1, f), y - .35, lerp(z0, z1, f), alongX ? Math.abs(x1 - x0) / n + .05 : w, .35, alongX ? w : Math.abs(z1 - z0) / n + .05); }
    return this;
  }
  // a tin or packet wearing label i
  goods(i, x, y, z, w, h, d) { const g = d ? new RoundedBoxGeometry(w, h, d, 1, .05) : new THREE.CylinderGeometry(w, w, h, 18), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i % 8 + .03 + (d ? u.getX(k) : u.getX(k) * 2 % 1.0001) * .94) / 8, 1 - ((i >> 3) + .98 - u.getY(k) * .96) / 4); this.geo('pack', g, x, y + h / 2, z, { ownUV: 1 }); if (!d) for (const e of [0, h]) this.geo('metal:#b9b7b0', new THREE.CylinderGeometry(w * 1.03, w * 1.03, .07, 18), x, y + e, z); return this; }
  // loose foliage: at(i) gives [x, y, z, length, width, yaw, pitch, colour]
  leaves(n, at) { const P = [], N = [], by = {}, m = new THREE.Matrix4(), e = new THREE.Euler(), p = new THREE.Vector3(); for (let i = 0; i < n; i++) { const [x, y, z, l, w, a, b, c] = at(i); m.makeRotationFromEuler(e.set(b, a, i % 7 * .3, 'YXZ')); const q = [[0, 0, 0], [w / 2, 0, l * .45], [0, 0, l], [-w / 2, 0, l * .45]].map(v => p.set(...v).applyMatrix4(m).add({ x, y, z }).toArray()), k = by[c] ||= [[], []], up = p.set(0, 1, 0).applyMatrix4(m).toArray(); for (const j of [0, 2, 1, 0, 3, 2]) { k[0].push(...q[j]); k[1].push(...up); } for (const j of [0, 1, 2, 0, 2, 3]) { k[0].push(...q[j]); k[1].push(-up[0], -up[1], -up[2]); } } for (const c in by) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(by[c][0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(by[c][1], 3)); this.geo('satin:' + c, g, 0, 0, 0); } return this; }
  prop(name, x, y, z, o) { return prop(this.scene, name, x, y, z, o); }
  // window glass showing cell i of the pane picture
  pane(i, x, y, z, w, h, ry) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 4 + .02 + u.getX(k) * .96) / 4, 1 - ((i >> 2) + .98 - u.getY(k) * .96) / 4); return this.geo('pane', g, x, y, z, { ry, noShadow: 1 }); }
  cable(spec, pts, r = .12) { return this.geo(spec, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), pts.length * 8, r, 6), 0, 0, 0); }
  panel(tex, x, y, z, w, h, o = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.glow ? new THREE.MeshBasicMaterial({ map: tex, color: o.tint || '#fff', transparent: !!o.alpha }) : new THREE.MeshStandardMaterial({ map: tex, roughness: .8, transparent: !!o.alpha }));
    m.position.set(x, y, z); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); this.scene.add(m); return m;
  }
  sign(text, x, y, z, w, h, o = {}) {
    const W = 1024, H = Math.max(64, Math.round(W * h / w));
    return this.panel(canvasTex(W, H, g => {
      if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, W, H); }
      const L = text.split('\n'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.fg || '#fff';
      let fs = H / L.length * .74; const fam = o.font || '"Arial Narrow", "Helvetica Neue Condensed", "Roboto Condensed", Impact, sans-serif';
      g.font = `800 ${fs}px ${fam}`; const mw = Math.max(...L.map(l => g.measureText(l).width)); if (mw > W * .92) { fs *= W * .92 / mw; g.font = `800 ${fs}px ${fam}`; }
      if (o.neon) { g.shadowColor = o.fg; g.shadowBlur = 26; }
      L.forEach((l, i) => g.fillText(l, W / 2, H * (i + .53) / L.length));
      if (!o.neon) { // worn paint, runs of dirt and, on boards, screws
        const r = rng(text.length * 13 + (w * 10 | 0)); g.shadowBlur = 0; g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 420; i++) { g.globalAlpha = r() * (o.glow ? .1 : .22); g.fillStyle = i % 4 ? '#1c130c' : '#cbbfa8'; g.beginPath(); g.ellipse(r() * W, r() * H, 1 + r() * r() * 26, 1 + r() * r() * 9, r() * 6, 0, 7); g.fill(); } for (let i = 0; i < 30; i++) { g.globalAlpha = r() * .13; g.fillStyle = '#120c08'; g.fillRect(r() * W, 0, 2 + r() * 9, H * (.2 + r() * .8)); }
        g.globalAlpha = 1; if (o.bg && !o.glow) { const a = g.createLinearGradient(0, 0, 0, H); a.addColorStop(0, '#fff2'); a.addColorStop(.06, '#fff0'); a.addColorStop(.9, '#0000'); a.addColorStop(1, '#0006'); g.fillStyle = a; g.fillRect(0, 0, W, H); const s = Math.min(W, H) * .035; for (const x of [s * 2, W - s * 2]) for (const y of [s * 2, H - s * 2]) { g.fillStyle = '#0007'; g.beginPath(); g.arc(x + s * .15, y + s * .2, s, 0, 7); g.fill(); g.fillStyle = '#8d8a84'; g.beginPath(); g.arc(x, y, s * .85, 0, 7); g.fill(); g.fillStyle = '#3a3835'; g.fillRect(x - s * .6, y - s * .1, s * 1.2, s * .2); } } g.globalCompositeOperation = 'source-over';
      }
    }, false), x, y, z, w, h, { ...o, alpha: !o.bg });
  }
  light(color, x, y, z, i, dist, h = 0) {
    const l = new THREE.PointLight(color, i, dist, 1.1); l.position.set(x, y, z); this.scene.add(l); this.lights.push(l);
    if (h) { const s = halo(color, h); s.position.set(x, y, z); this.scene.add(s); l.userData.halo = s; } return l;
  }
  halo(color, x, y, z, size, o) { const s = halo(color, size, o); s.position.set(x, y, z); this.scene.add(s); return s; }
  finish() {
    for (const k in this.buckets) {
      const [fam, n] = k.split('|'), m = new THREE.Mesh(mergeGeometries(this.buckets[k]), mat(fam));
      m.castShadow = !n; m.receiveShadow = fam !== 'glow'; m.matrixAutoUpdate = false; this.scene.add(m);
    }
    this.buckets = {};
  }
}
