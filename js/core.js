// Rendering helpers, procedural textures, the map builder and the physics world.
// Scale: 1 unit is about 8 cm, so the mouse is roughly 1 unit long and a kitchen counter is 11 units high.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wear } from './look.js';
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
  wood: g => { // floorboards
    const r = rng(3), cs = ['#8a5a34', '#7d4f2c', '#94623a', '#865530'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = cs[i % 4]; g.fillRect(0, i * 64, 512, 64);
      g.strokeStyle = 'rgba(50,24,8,.28)';
      for (let k = 0; k < 9; k++) { const y = i * 64 + 4 + r() * 56; g.lineWidth = .6 + r() * 1.6; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + r() * 8 - 4, 340, y + r() * 8 - 4, 512, y); g.stroke(); }
      g.fillStyle = '#2c1608'; g.fillRect(0, i * 64, 512, 2.5); g.fillRect((i * 197) % 512, i * 64, 2.5, 64);
    }
  },
  grain: g => {
    const r = rng(9); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 90; k++) { const y = r() * 512; g.strokeStyle = `rgba(70,35,10,${.06 + r() * .16})`; g.lineWidth = .6 + r() * 3; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + r() * 14 - 7, 340, y + r() * 14 - 7, 512, y); g.stroke(); }
  },
  tile: g => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#e9e2d3' : '#4d6f73'; g.fillRect(i * 128, j * 128, 128, 128); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(i * 128 + 5, j * 128 + 5, 118, 40); }
    g.fillStyle = '#6d655a'; for (let i = 0; i < 4; i++) { g.fillRect(i * 128, 0, 5, 512); g.fillRect(0, i * 128, 512, 5); }
    speckle(g, 512, 512, 2600, ['#3a2f22', '#fff'], .14, .8);
  },
  subtile: g => { // white station / backsplash tile
    g.fillStyle = '#b8b3a6'; g.fillRect(0, 0, 512, 512); const r = rng(4);
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = 224 + r() * 22 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 14})`; g.fillRect(i * 128 + (j % 2) * 64 + 3, j * 64 + 3, 122, 58); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(i * 128 + (j % 2) * 64 + 8, j * 64 + 8, 112, 7); }
    speckle(g, 512, 512, 500, ['#5a4a30'], .12, 3);
  },
  brick: g => {
    g.fillStyle = '#4c3b34'; g.fillRect(0, 0, 512, 512); const r = rng(11);
    for (let j = 0; j < 16; j++) for (let i = -1; i < 5; i++) { const v = .8 + r() * .35; g.fillStyle = `rgb(${134 * v | 0},${66 * v | 0},${50 * v | 0})`; g.fillRect(i * 102.4 + (j % 2) * 51 + 2, j * 32 + 2, 98, 28); }
    speckle(g, 512, 512, 2600, ['#1b0f0b', '#d8a080'], .13, 3);
  },
  concrete: g => {
    g.fillStyle = '#8d8a86'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 14000, ['#3b3835', '#d8d4cc', '#6a6661'], .2, .8);
    g.strokeStyle = 'rgba(40,36,34,.6)'; g.lineWidth = 5; g.strokeRect(0, 0, 512, 512);
    const r = rng(5); for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(30,26,26,.3)'; g.beginPath(); g.ellipse(r() * 512, r() * 512, 2 + r() * 5, 2 + r() * 4, r() * 3, 0, 7); g.fill(); }
  },
  asphalt: g => {
    g.fillStyle = '#34343a'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 20000, ['#15151a', '#85858c', '#4a4a52'], .3, 1);
    g.strokeStyle = 'rgba(12,12,16,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(40, 0); g.bezierCurveTo(130, 160, 20, 260, 180, 512); g.stroke();
  },
  grass: g => {
    g.fillStyle = '#3f5130'; g.fillRect(0, 0, 512, 512); const r = rng(8);
    for (let i = 0; i < 5200; i++) { g.strokeStyle = ['#55703a', '#2d3d22', '#6b7d45', '#4a5f33', '#8b8a55'][i % 5]; g.globalAlpha = .55; g.lineWidth = 1.4; const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 10 - 5, y - 5 - r() * 9); g.stroke(); }
    g.globalAlpha = 1;
  },
  snow: g => { g.fillStyle = '#bcc7da'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 2400, ['#dfe6f2', '#9fadc6'], .35, 4); },
  plaster: g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 4000, ['#000', '#fff', '#888'], .045, 5); },
  fabric: g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.globalAlpha = .13; g.fillStyle = '#000'; for (let i = 0; i < 256; i += 4) { g.fillRect(i, 0, 2, 256); g.fillRect(0, i, 256, 2); } g.globalAlpha = 1; },
  marble: g => {
    g.fillStyle = '#a9a39a'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 16000, ['#6d665f', '#fff', '#2e2a28'], .26, 1);
  },
  card: g => { g.fillStyle = '#b98a58'; g.fillRect(0, 0, 256, 256); g.globalAlpha = .1; g.fillStyle = '#5c3a1a'; for (let i = 0; i < 256; i += 8) g.fillRect(i, 0, 3, 256); g.globalAlpha = 1; speckle(g, 256, 256, 700, ['#6b4523', '#e0b888'], .16, 3); },
  bark: g => { g.fillStyle = '#55402f'; g.fillRect(0, 0, 512, 512); const r = rng(6); for (let i = 0; i < 420; i++) { g.fillStyle = i % 2 ? 'rgba(24,14,8,.5)' : 'rgba(140,112,84,.3)'; const x = r() * 512, y = r() * 512; g.fillRect(x, y, 3 + r() * 6, 30 + r() * 80); } },
  rug: g => {
    g.fillStyle = '#9c2f2c'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 128 + 64, y = j * 128 + 64; g.fillStyle = '#e8b04a'; g.beginPath(); g.moveTo(x, y - 48); g.lineTo(x + 48, y); g.lineTo(x, y + 48); g.lineTo(x - 48, y); g.fill(); g.fillStyle = '#24495a'; g.beginPath(); g.moveTo(x, y - 28); g.lineTo(x + 28, y); g.lineTo(x, y + 28); g.lineTo(x - 28, y); g.fill(); }
    speckle(g, 512, 512, 8000, ['#000', '#fff'], .1, 2);
  },
};
// family: [texture, world units per tile, roughness, metalness, extra]
const FAM = {
  matte: [0, 1, .9, 0], gloss: [0, 1, .22, .05], satin: [0, 1, .5, .05], metal: [0, 1, .38, .75],
  wood: ['wood', 16, .55, 0], grain: ['grain', 10, .6, 0], tile: ['tile', 20, .44, 0], subtile: ['subtile', 12, .25, 0],
  brick: ['brick', 14, .95, 0], concrete: ['concrete', 24, .85, 0], asphalt: ['asphalt', 30, .74, 0], grass: ['grass', 18, 1, 0],
  snow: ['snow', 20, .9, 0], plaster: ['plaster', 20, .95, 0], fabric: ['fabric', 4, 1, 0], marble: ['marble', 14, .4, 0],
  card: ['card', 6, .95, 0], bark: ['bark', 14, 1, 0], rug: ['rug', 16, 1, 0],
};
// how dirty and how rough to the touch each family is; see wear() in look.js
const WEAR = {
  gloss: { amt: .45, bump: .004 }, satin: { amt: .8, bump: .01 }, metal: { amt: .7, bump: .006 }, wood: { bump: .022 }, grain: { bump: .022 }, tile: { bump: .02 }, subtile: { bump: .025 },
  brick: { bump: .09 }, concrete: { bump: .06 }, asphalt: { bump: .05 }, grass: { bump: .12 }, snow: { amt: .5, bump: .06 }, plaster: { amt: .9, bump: .03 }, fabric: { bump: .009 }, marble: { amt: .5, bump: .004 }, card: { bump: .03 }, bark: { bump: .16 }, rug: { bump: .03 },
};
const texCache = {}, matCache = {};
export function mat(fam) {
  if (matCache[fam]) return matCache[fam];
  let m;
  if (fam === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true });
  else if (fam === 'glass') m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .28, roughness: .08, metalness: .1, depthWrite: false });
  else {
    const [t, , r, me] = FAM[fam];
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: me });
    if (t) m.map = texCache[t] ||= canvasTex(TEX[t] === TEX.fabric || TEX[t] === TEX.card ? 256 : 512, TEX[t] === TEX.fabric || TEX[t] === TEX.card ? 256 : 512, TEX[t]);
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
      const s = o.uv || f[1];
      for (let i = 0; i < n; i++) {
        const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
        const px = P.getX(i), py = P.getY(i), pz = P.getZ(i);
        if (ay >= ax && ay >= az) { uv[i * 2] = px / s; uv[i * 2 + 1] = pz / s; } else if (ax > az) { uv[i * 2] = pz / s; uv[i * 2 + 1] = py / s; } else { uv[i * 2] = px / s; uv[i * 2 + 1] = py / s; }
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
    this.geo(spec, o.round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(o.round, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, o);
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
      let fs = H / L.length * .74; const fam = o.font || '"Lilita One", Impact, sans-serif';
      g.font = `${fs}px ${fam}`; const mw = Math.max(...L.map(l => g.measureText(l).width)); if (mw > W * .92) { fs *= W * .92 / mw; g.font = `${fs}px ${fam}`; }
      if (o.neon) { g.shadowColor = o.fg; g.shadowBlur = 26; }
      L.forEach((l, i) => g.fillText(l, W / 2, H * (i + .53) / L.length));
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
