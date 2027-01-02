// Bodies and coats for the animals. A body is a set of soft blobs melted into one skin (sculpt),
// carried by bones, and covered in fur drawn as thin layers above the skin.
import * as THREE from 'three';
import { det } from './look.js';
import { frameNo } from './surface.js';

const mixS = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
// distance from p to a blob: a capsule from a to b, radius r[0] to r[1], squashed by s
function blob(q, x, y, z) {
  const s = q.s; let px = x - q.a[0], py = y - q.a[1], pz = z - q.a[2];
  let t = q.L ? (px * q.d[0] + py * q.d[1] + pz * q.d[2]) / q.L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  px = (px - q.d[0] * t) / s[0]; py = (py - q.d[1] * t) / s[1]; pz = (pz - q.d[2] * t) / s[2];
  return (Math.sqrt(px * px + py * py + pz * pz) - (q.r0 + (q.r1 - q.r0) * t)) * q.m;
}
const prep = q => { q.b ||= q.a; q.s ||= [1, 1, 1]; q.d = q.b.map((v, i) => v - q.a[i]); q.L = q.d.reduce((n, v) => n + v * v, 0); [q.r0, q.r1 = q.r0] = [].concat(q.r); q.m = Math.min(...q.s); q.k ||= .06; return q; };

// Gathers skin, claws, ears, eyes and so on into one skinned geometry.
export class Body {
  constructor(den = 1) { Object.assign(this, { den, pos: [], nor: [], col: [], mat: [], comb: [], si: [], sw: [], idx: [], furIdx: [] }); }
  // blobs: [{a, b, r, s, k, bone, len, skin}]; cell: grid size; paint(p, n, len, blob) -> Color; lay(p, n) -> fur direction
  sculpt(blobs, cell, paint, lay, rough = .95) {
    blobs = blobs.map(prep); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const q of blobs) for (let i = 0; i < 3; i++) { const r = Math.max(q.r0, q.r1) * q.s[i] + cell * 2; lo[i] = Math.min(lo[i], q.a[i] - r, q.b[i] - r); hi[i] = Math.max(hi[i], q.a[i] + r, q.b[i] + r); }
    const N = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), [nx, ny, nz] = N, F = new Float32Array(nx * ny * nz).fill(1e3), at = (x, y, z) => { let d = 1e3; for (const q of blobs) d = mixS(d, blob(q, x, y, z), q.k); return d; };
    // each blob only touches the cells around it
    for (const q of blobs) {
      const g = [0, 1, 2].map(i => { const r = Math.max(q.r0, q.r1) * q.s[i] + q.k + cell * 2; return [Math.max(0, Math.floor((Math.min(q.a[i], q.b[i]) - r - lo[i]) / cell)), Math.min(N[i] - 1, Math.ceil((Math.max(q.a[i], q.b[i]) + r - lo[i]) / cell))]; });
      for (let k = g[2][0]; k <= g[2][1]; k++) for (let j = g[1][0]; j <= g[1][1]; j++) for (let i = g[0][0], o = (k * ny + j) * nx + i; i <= g[0][1]; i++, o++) F[o] = mixS(F[o], blob(q, lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell), q.k);
    }
    const V = new Int32Array(F.length).fill(-1), base = this.pos.length / 3, P = [], S = [1, nx, nx * ny]; let n = 0;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = (k * ny + j) * nx + i; let m = 0; for (let c = 0; c < 8; c++) if (F[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * S[2]] < 0) m |= 1 << c; if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, e = 0;
      for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { if (c >> a & 1) continue; const c2 = c | 1 << a; if ((m >> c & 1) === (m >> c2 & 1)) continue; const f0 = F[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * S[2]], f1 = F[o + (c2 & 1) + (c2 >> 1 & 1) * nx + (c2 >> 2) * S[2]], t = f0 / (f0 - f1); x += (c & 1) + (a === 0 ? t : 0); y += (c >> 1 & 1) + (a === 1 ? t : 0); z += (c >> 2) + (a === 2 ? t : 0); e++; }
      V[o] = base + n++; P.push([lo[0] + (i + x / e) * cell, lo[1] + (j + y / e) * cell, lo[2] + (k + z / e) * cell]);
    }
    const len = []; for (const p of P) {
      const e = cell * .5, g = [0, 1, 2].map(i => { const a = p.slice(), b = p.slice(); a[i] += e; b[i] -= e; return at(...a) - at(...b); }), l = Math.hypot(...g) || 1, nn = g.map(v => v / l);
      const d0 = at(...p); for (let i = 0; i < 3; i++) p[i] -= nn[i] * Math.max(-cell, Math.min(cell, d0)); // settle on the true surface
      const D = blobs.map(q => blob(q, ...p)), dm = Math.min(...D), W = new Map(); let sum = 0, L = 0, sk = 0, best = blobs[D.indexOf(dm)];
      blobs.forEach((q, i) => { const w = Math.exp(-(D[i] - dm) / (q.k * .45)); if (w < .01) return; sum += w; L += w * (q.len || 0); sk += w * (q.skin || 0); for (const [b, v] of [].concat(q.bone ?? 0).map((b, _, A) => [b, 1 / A.length])) W.set(b, (W.get(b) || 0) + w * v); });
      L /= sum; sk /= sum; const top = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), T = top.reduce((s, b) => s + b[1], 0); while (top.length < 4) top.push([0, 0]);
      const o = paint(p, nn, sk, best), c = o.c || o, dir = lay ? lay(p, nn) : [0, 0, -1], dn = dir[0] * nn[0] + dir[1] * nn[1] + dir[2] * nn[2], tn = dir.map((v, i) => v - nn[i] * dn), tl = Math.hypot(...tn) || 1; L = (o.len ?? 1) * L;
      this.pos.push(...p); this.nor.push(...nn); this.col.push(c.r, c.g, c.b); this.mat.push(L, o.rough ?? rough - sk * .4, o.glow || 0, o.feather || 0); this.comb.push(...tn.map(v => v / tl)); this.si.push(...top.map(b => b[0])); this.sw.push(...top.map(b => b[1] / T)); len.push(L);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = (k * ny + j) * nx + i, a0 = F[o] < 0;
      for (let a = 0; a < 3; a++) { if (a0 === F[o + S[a]] < 0) continue; const u = S[(a + 1) % 3], v = S[(a + 2) % 3], A = V[o], B = V[o - u], C = V[o - u - v], D = V[o - v], t = a0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]; this.idx.push(...t); if (len[A - base] + len[C - base] > cell * .02) this.furIdx.push(...t); }
    }
    return this;
  }
  // a ready-made piece on one bone. o: {bone, col (Color or fn(p, i)), rough, glow, len, feather}
  add(g, o = {}) {
    const p = g.attributes.position, n = g.attributes.normal, b = this.pos.length / 3, c0 = new THREE.Color(o.col?.isColor || typeof o.col === 'string' ? o.col : '#fff');
    for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], c = typeof o.col === 'function' ? o.col(q, i) : c0; this.pos.push(...q); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.r, c.g, c.b); this.mat.push(o.len || 0, o.rough ?? .6, o.glow || 0, o.feather || 0); this.comb.push(...(o.comb || [0, 1, 0])); const w = typeof o.bone === 'function' ? o.bone(q) : [[o.bone || 0, 1]]; for (let k = 0; k < 4; k++) { this.si.push(w[k]?.[0] || 0); this.sw.push(w[k]?.[1] || 0); } }
    const I = g.index ? [...g.index.array] : [...Array(p.count).keys()]; for (const i of I) this.idx.push(b + i); if (o.len) for (const i of I) this.furIdx.push(b + i); g.dispose(); return this;
  }
  done(shells = 14) {
    const F = (a, n) => new THREE.Float32BufferAttribute(a, n), A = { position: F(this.pos, 3), normal: F(this.nor, 3), color: F(this.col, 3), aMat: F(this.mat, 4), aComb: F(this.comb, 3), aRest: F(this.pos.map(v => v * this.den), 3), skinIndex: new THREE.Uint16BufferAttribute(this.si, 4), skinWeight: F(this.sw, 4) };
    const g = new THREE.BufferGeometry(), f = new THREE.InstancedBufferGeometry(); for (const k in A) { g.setAttribute(k, A[k]); f.setAttribute(k, A[k]); }
    g.setIndex(this.idx); f.setIndex(this.furIdx); f.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(shells).map((_, i) => (i + 1) / shells), 1)); f.instanceCount = shells; g.computeBoundingSphere(); g.boundingSphere.radius *= 1.5; f.boundingSphere = g.boundingSphere; return { g, f: this.furIdx.length ? f : null, shells };
  }
}

/* ---------- coat ---------- */
const HASH = `
vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i).x, h3(i + vec3(1,0,0)).x, f.x), mix(h3(i + vec3(0,1,0)).x, h3(i + vec3(1,1,0)).x, f.x), f.y), mix(mix(h3(i + vec3(0,0,1)).x, h3(i + vec3(1,0,1)).x, f.x), mix(h3(i + vec3(0,1,1)).x, h3(i + vec3(1,1,1)).x, f.x), f.y), f.z); }`;
const few = { value: 1 }; // spreads fewer layers over the same depth of fur
function coat(shell) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: shell ? THREE.FrontSide : THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uDet = det; s.uniforms.uFrame = frameNo; s.uniforms.uFew = few;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aMat; attribute vec3 aComb, aRest; varying vec4 vMat; varying vec3 vRest, vNr;
      ${shell ? 'attribute float aShell; uniform float uFew; varying float vH, vThick;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vMat = aMat; vRest = aRest; vNr = normal;
      ${shell ? 'float sh = min(aShell * uFew, 1.); vH = sh; vThick = aMat.x * length(aRest) / max(length(position), 1e-4); transformed += (normal * .72 * sh + aComb * (sh * .35 + sh * sh * .75)) * aMat.x;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMat; varying vec3 vRest, vNr; uniform float uDet, uFrame; ${shell ? 'varying float vH, vThick;' : ''}` + HASH)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float lump = vn(vRest * .06) * .6 + vn(vRest * .22 + 5.) * .4;
      ${shell ? `
      if (vMat.x < .0015) discard;
      vec3 q = vRest, id = floor(q), rn = h3(id), f = fract(q) - .5 - (rn - .5) * .55; vec3 nr = normalize(vNr); f -= nr * dot(f, nr);
      float far = max(smoothstep(.18, .75, length(fwidth(q))), 1. - smoothstep(.7, 2.4, vThick)), tall = .55 + .45 * rn.x, h = vH / tall;
      float rad = mix(.62 * (1. - h * h) + .06, .75 - vH * .55, far), d = mix(length(f), .3 + rn.z * .25, far), aa = max(fwidth(d), .02);
      float cov = h > 1. && far < .5 ? 0. : 1. - smoothstep(rad - aa, rad + aa, d); if (cov < .06 + .9 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uFrame, vec2(.06711056, .00583715))))) discard;
      diffuseColor.rgb *= mix(.3, .8, vH) * mix(.82, 1.18, mix(rn.y, .5, far * .6)) * mix(.8, 1.16, lump);`
      : `
      float furry = smoothstep(.001, .004, vMat.x) * (1. - vMat.w), fine = vn(vRest * 1.3), fw = length(fwidth(vRest));
      diffuseColor.rgb *= mix(1., mix(.62 + .2 * fine, .46, uDet), furry) * mix(.86, 1.1, lump);
      if (vMat.w > .01) { // overlapping feathers: rows along the body, rounded tips, a pale edge and a dark quill
        float big = 6. * vMat.w, ang = atan(vNr.x, vNr.y) * 2.4, row = vRest.z / big, k0 = floor(row), fr = fract(row), u = ang / vMat.w + mod(k0, 2.) * .5, iu = floor(u), fu = fract(u) - .5, tip = fr - fu * fu * 1.7, r0 = h3(vec3(iu, k0, 3.)).x, wide = 1. - smoothstep(.2, .8, length(fwidth(vec2(row, u))));
        float sh = mix(.72, 1.12, smoothstep(-.05, .35, tip)) * mix(1., .72, smoothstep(.78, 1., fr)); sh *= 1. - .16 * (1. - smoothstep(.0, .05, abs(fu))); sh *= .93 + .14 * r0; sh *= .94 + .12 * vn(vec3(fu * 60. * (1. + fr), row * 3., r0 * 9.)); diffuseColor.rgb *= mix(1., sh, wide * uDet);
      }
      diffuseColor.rgb *= mix(1., .8 + .36 * fine, (1. - furry) * step(.3, vMat.y) * (1. - smoothstep(.3, 1., fw)));`}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.y, .04, 1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor * max(vMat.z, 0.);')
      .replace('#include <opaque_fragment>', `
      float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
      ${shell ? 'outgoingLight *= 1. + rim * .5;' : 'if (vMat.z < 0.) { float a = dot(normal, normalize(vViewPosition)); outgoingLight = mix(outgoingLight, outgoingLight * mix(vec3(1.5, .55, 1.6), vec3(.4, 1.7, 1.05), smoothstep(.25, .8, a + .15 * sin(vRest.y * .9))), -vMat.z); } if (vMat.y < .12) outgoingLight += vec3(.10, .11, .13) * (rim + .12 * smoothstep(.5, .9, normal.y));'}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'coat' + !!shell; m.userData.shared = true; return m;
}
export const skinMat = coat(false), furMat = coat(true);

// bones: [[x, y, z, parent], …] at rest. Returns {mesh, bones}; without bones, plain meshes.
export function dress(geo, bones) {
  const G = new THREE.Group(), make = (g, m) => bones ? new THREE.SkinnedMesh(g, m) : new THREE.Mesh(g, m), a = make(geo.g, skinMat); a.castShadow = a.receiveShadow = true; a.userData.keep = true; G.add(a); const list = [a];
  if (geo.f) {
    const f = make(geo.f, furMat), c = new THREE.Vector3(), w = new THREE.Vector3(); f.receiveShadow = true; f.userData.keep = f.userData.layerOnly = true; list.push(f); G.add(f);
    // fewer layers the smaller it is on screen, none on Low graphics
    f.onBeforeRender = (R, S, cam) => { const k = f.matrixWorld.getMaxScaleOnAxis() * geo.g.boundingSphere.radius, d = c.setFromMatrixPosition(f.matrixWorld).distanceTo(w.setFromMatrixPosition(cam.matrixWorld)) / k; const q = Math.max(3, Math.ceil(geo.shells * Math.min(1, 7 / d))); f.geometry.instanceCount = det.value < .5 ? 0 : q; few.value = geo.shells / q; furMat.uniformsNeedUpdate = true; };
  }
  if (!bones) return { mesh: G };
  const B = bones.map(() => new THREE.Bone()); bones.forEach(([x, y, z, p], i) => { const q = p == null ? [0, 0, 0] : bones[p]; B[i].position.set(x - q[0], y - q[1], z - q[2]); (p == null ? G : B[p]).add(B[i]); });
  G.updateMatrixWorld(true); const sk = new THREE.Skeleton(B); for (const m of list) m.bind(sk, new THREE.Matrix4()); return { mesh: G, bones: B, skeleton: sk };
}
