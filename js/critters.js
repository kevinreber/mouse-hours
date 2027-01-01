// Every animal is built here: mice, rats, squirrels, pigeons, cat and hawk. People are in assets.js, cars in car.js.
// Each one is a bone rig, a sculpted body and a coat (fur.js), and a gait that keeps the feet planted.
// Models face +z. Each returned group has userData.anim(t, speed, air).
import { THREE, RoundedBoxGeometry, rng, halo } from './core.js';
import { wear } from './look.js';
import { Body, dress, skinMat, furMat } from './fur.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c), { smoothstep: ss, clamp, lerp } = THREE.MathUtils, PI = Math.PI;
const std = (c, r = .8, m = 0) => { const a = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); return r < .5 ? a : wear(a, { local: true, amt: .6, bump: .012, freq: 1.6 }); };
const mesh = (g, m, x = 0, y = 0, z = 0) => { const a = new THREE.Mesh(g, m); a.position.set(x, y, z); a.castShadow = a.receiveShadow = true; return a; };
const both = f => [-1, 1].flatMap(f), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// a tube through points; r(t) is its radius
function tube(pts, r, seg = 24, rad = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), g = new THREE.TubeGeometry(curve, seg, 1, rad), P = g.attributes.position, c = V();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const k = r(i / seg); for (let j = 0; j <= rad; j++) { const o = i * (rad + 1) + j; P.setXYZ(o, c.x + (P.getX(o) - c.x) * k, c.y + (P.getY(o) - c.y) * k, c.z + (P.getZ(o) - c.z) * k); } }
  g.computeVertexNormals(); return g;
}
// a cupped ear standing on the origin, opening towards +z
function ear(w, h, cup, tip = 0) {
  const g = new THREE.SphereGeometry(1, 20, 14), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) * .5 + .5, z = P.getZ(i), prof = lerp(Math.sqrt(Math.max(0, 1 - (y * 2 - 1.1) ** 2 * .8)), (1 - y) * 1.35 * Math.min(1, y * 3 + .5), tip); P.setXYZ(i, x * w * prof, y * h, (z * .1 - cup * (1 - x * x) * Math.sin(y * PI * .8 + .3) + x * x * cup * .35) * w); }
  g.computeVertexNormals(); return g;
}
function whiskers(at, n, L, r = rng(3)) {
  const p = [], c = []; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * 1.5, l = L * (.6 + r() * .5), o = [s * at[0], at[1] + (i % 3 - 1) * at[3], at[2] - (i / n) * at[3] * 2]; let q = o; for (let k = 1; k <= 6; k++) { const f = k / 6, e = [o[0] + s * f * l, o[1] + Math.sin(a) * f * l * .6 - f * f * l * .06, o[2] + f * l * .1 - f * f * l * .35]; p.push(...q, ...e); c.push(1, 1, 1, 1 - (k - 1) / 7, 1, 1, 1, 1 - k / 6.5); q = e; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b9ada0', vertexColors: true, transparent: true, opacity: .75 })); return m;
}
function toes(B, at, bone, n, L, r, spread, skin, claw) {
  for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * spread, l = L * (1 - Math.abs(i / (n - 1) - .5) * .5), d = [Math.sin(a), Math.cos(a)], x = at[0] + d[0] * r * 1.5; B.add(tube([[x, at[1] + r * .4, at[2]], [x + d[0] * l * .5, at[1] + r * .7, at[2] + d[1] * l * .5], [x + d[0] * l, at[1] - r * .1, at[2] + d[1] * l]], t => r * (.85 + .3 * Math.sin(t * 5)) * (t > .97 ? .3 : 1), 7, 6), { bone, col: skin, rough: .5 }); B.add(tube([[x + d[0] * l * .95, at[1], at[2] + d[1] * l * .95], [x + d[0] * l * 1.25, at[1] - r * .1, at[2] + d[1] * l * 1.25], [x + d[0] * l * 1.45, at[1] - r * .7, at[2] + d[1] * l * 1.45]], t => r * .5 * (1.02 - t), 4, 5), { bone, col: claw, rough: .3 }); }
}

/* ---------- walking ---------- */
// Angles are turns about x. Legs are solved so that the foot lands where the gait puts it.
const turn = (a, y, z) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
class Legs {
  // rest: joint rest positions. legs: [{b: [upper, lower, foot], toe: [x, y, z], bend, on (parent bone)}]
  constructor(bones, rest, legs) { this.B = bones; this.R = rest; this.legs = legs.map(l => { const [s, e, w] = l.b.map(i => rest[i]), v = (a, b) => [b[1] - a[1], b[2] - a[2]], u = v(s, e), d = v(e, w); return { ...l, l1: Math.hypot(...u), l2: Math.hypot(...d), r1: Math.atan2(u[0], u[1]), r2: Math.atan2(d[0], d[1]), ank: v(l.toe, w), off: v(rest[l.on], s) }; }); }
  // at: {bone: [y, z, pitch]} of the trunk; foot i touches the ground at (y, z), pitched by f
  set(i, trunk, y, z, f) {
    const l = this.legs[i], B = this.B, [py, pz, pa] = trunk[l.on], o = turn(pa, ...l.off), a = turn(f, ...l.ank), sy = py + o[0], sz = pz + o[1]; let dy = y + a[0] - sy, dz = z + a[1] - sz; const D = clamp(Math.hypot(dy, dz), Math.abs(l.l1 - l.l2) * 1.02 + .001, (l.l1 + l.l2) * .998), base = Math.atan2(dy, dz), k = Math.acos(clamp((l.l1 ** 2 + D * D - l.l2 ** 2) / (2 * l.l1 * D), -1, 1)), g1 = base + l.bend * k, ey = l.l1 * Math.sin(g1), ez = l.l1 * Math.cos(g1), ty = D * Math.sin(base), tz = D * Math.cos(base), g2 = Math.atan2(ty - ey, tz - ez), A1 = l.r1 - g1, A2 = l.r2 - g2;
    B[l.b[0]].rotation.x = A1 - pa; B[l.b[1]].rotation.x = A2 - A1; B[l.b[2]].rotation.x = f - A2;
  }
}
// where a foot is at phase p: [forward -1..1, lift 0..1, pitch]
const step = (p, duty) => { p -= Math.floor(p); if (p < duty) { const k = p / duty; return [1 - 2 * k, 0, ss(k, .6, 1) * .75]; } const k = (p - duty) / (1 - duty), e = k * k * (3 - 2 * k); return [-1 + 2 * e, Math.sin(k * PI), .75 * (1 - k * 1.6)]; };

/* accessories sit in head space unless noted */
// b: chest, h: head, n: neck
const cloth = c => { const m = std(c, .95); m.side = THREE.DoubleSide; return m; }, gold = () => std('#c9a03c', .28, .9), ring = (r, w, m, k = 1) => { const t = mesh(new THREE.TorusGeometry(r, w, 10, 40), m); t.rotation.x = -.5; t.scale.set(1, 1.04, k); return t; };
const wrinkle = (g, amt, f = 26) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + amt * (Math.sin(x * f + y * f * .7) + Math.sin(z * f * 1.3 + x * 9) * .7); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
const GEAR = {
  apron: (b, h, n) => { const g = wrinkle(new THREE.SphereGeometry(1, 28, 18, 0, 6.2832, 0, .98), .006, 9); g.rotateX(2.02); g.scale(.262, .262, .33); b.add(mesh(g, cloth('#cfc4ac'), 0, -.02, -.02)); n.add(ring(.156, .009, cloth('#cfc4ac'))); },
  glasses: (b, h) => { for (const s of [-1, 1]) { const t = mesh(new THREE.TorusGeometry(.078, .008, 8, 26), gold(), s * .12, .055, .185); t.rotation.y = s * .72; h.add(t); const a = mesh(new THREE.CylinderGeometry(.005, .005, .24, 6).rotateX(1.57), gold(), s * .185, .07, .04); h.add(a); } h.add(mesh(new THREE.TorusGeometry(.055, .007, 6, 12, PI), gold(), 0, .06, .235)); },
  scarf: (b, h, n, c = '#8e2a22') => { const w = cloth(c); n.add(mesh(wrinkle(new THREE.TorusGeometry(.142, .044, 14, 48), .02, 40).rotateX(-.5), w)); const t = wrinkle(new RoundedBoxGeometry(.085, .2, .022, 4, .01), .03, 30); for (const [x, z, r] of [[.07, .05, .2], [.115, .03, .42]]) { const k = mesh(t, w, x, -.21, z); k.rotation.set(.35, 0, r); n.add(k); } },
  fedora: (b, h, n, c = '#2a2023') => { const w = cloth(c), br = new THREE.CylinderGeometry(.3, .3, .014, 40, 1), P = br.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, P.getY(i) + x * x * .75 - Math.max(0, z) * .16); } br.computeVertexNormals(); h.add(mesh(br, w, 0, .185, -.02)); const cr = new THREE.CylinderGeometry(.14, .18, .19, 32, 6), Q = cr.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i); if (y > .03) Q.setXYZ(i, x * (1 - Math.max(0, z) * 2.2 * (y + .1)), y - (y > .09 ? Math.max(0, .06 - Math.abs(x)) * .8 : 0), z); } cr.computeVertexNormals(); h.add(mesh(cr, w, 0, .275, -.02)); h.add(mesh(new THREE.CylinderGeometry(.178, .184, .042, 32, 1, true), cloth('#6e1f1a'), 0, .212, -.02)); },
  chain: (b, h, n) => { const m = gold(); for (let i = 0; i < 34; i++) { const a = i / 34 * PI * 2, k = mesh(new THREE.TorusGeometry(.017, .0055, 6, 10), m, Math.sin(a) * .19, Math.cos(a) * .172, -Math.cos(a) * .085); k.scale.y = 1.4; k.rotation.set(-.5, i % 2 ? 1.3 : 0, -a + 1.57); n.add(k); } const c = mesh(new THREE.CylinderGeometry(.052, .052, .014, 28).rotateX(1.57), m, 0, -.215, .1); c.rotation.x = .5; n.add(c); const r = mesh(new THREE.TorusGeometry(.044, .006, 6, 26), m, 0, -.212, .107); r.rotation.x = .5; n.add(r); },
  cap: (b, h, n, c = '#26456e') => { const w = cloth(c), g = new THREE.SphereGeometry(.185, 28, 12, 0, 6.2832, 0, 1.5); g.scale(1, .82, 1.08); h.add(mesh(g, w, 0, .1, -.02)); const v = new THREE.CylinderGeometry(.155, .155, .012, 28, 1), P = v.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) - P.getX(i) ** 2 * 1.6); v.computeVertexNormals(); const k = mesh(v, w, 0, .118, .15); k.rotation.x = .16; h.add(k); h.add(mesh(new THREE.SphereGeometry(.016, 10, 8), w, 0, .255, -.02)); for (let i = 0; i < 3; i++) { const s = mesh(new THREE.TorusGeometry(.186, .0025, 4, 40, PI), w, 0, .1, -.02); s.scale.set(1, .82, 1.08); s.rotation.y = i * PI / 3; h.add(s); } },
  bow: (b, h, n, c = '#b0476f') => { const w = cloth(c); for (const s of [-1, 1]) { const g = new THREE.ConeGeometry(.062, .13, 18, 4, true); wrinkle(g, .03, 40); const k = mesh(g, w, s * .058, .195, .03); k.scale.z = .5; k.rotation.z = s * 1.57; h.add(k); } h.add(mesh(new THREE.SphereGeometry(.024, 12, 10), w, 0, .195, .03)); },
  pearls: (b, h, n) => { const m = std('#e6dccb', .16); for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2; n.add(mesh(new THREE.SphereGeometry(.0175 + .005 * Math.max(0, -Math.cos(a)), 12, 9), m, Math.sin(a) * .18, Math.cos(a) * .165, -Math.cos(a) * .08)); } },
  thimble: (b, h) => { const m = std('#a9afb5', .32, .9); m.side = THREE.DoubleSide; h.add(mesh(new THREE.LatheGeometry([[.001, .3], [.085, .295], [.112, .27], [.15, .085], [.162, .08], [.162, .06], [.146, .06]].map(p => new THREE.Vector2(...p)), 32), m, 0, .04, 0)); const d = new THREE.InstancedMesh(new THREE.SphereGeometry(.0085, 6, 5), std('#4d5257', .6, .6), 96), o = new THREE.Object3D(); for (let i = 0; i < 96; i++) { const r = i / 24 | 0, a = (i % 24 + r * .5) / 24 * PI * 2, y = .15 + r * .032, q = .139 - r * .0066; o.position.set(Math.sin(a) * q, y + .04, Math.cos(a) * q); o.updateMatrix(); d.setMatrixAt(i, o.matrix); } h.add(d); },
  headset: (b, h) => { const k = std('#17171a', .45, .3); h.add(mesh(new THREE.TorusGeometry(.205, .014, 8, 32, PI), k, 0, .02, -.02)); for (const s of [-1, 1]) { h.add(mesh(new THREE.CylinderGeometry(.07, .075, .045, 24).rotateZ(1.57), k, s * .195, .0, -.02)); h.add(mesh(new THREE.TorusGeometry(.055, .02, 8, 24).rotateY(1.57), std('#2b2623', .9), s * .172, .0, -.02)); } const a = mesh(tube([[.2, -.02, 0], [.19, -.09, .13], [.1, -.11, .25]], () => .006, 16, 6), k); h.add(a, mesh(new THREE.SphereGeometry(.018, 12, 8), k, .1, -.11, .25)); },
};

/* ---------- mice, rats and squirrels ---------- */
const KIN = {
  mouse: { ear: [.125, .17], eye: .036, snout: 1, foot: 1, fur: .034, den: 88, skin: '#c98d80', tail: '#a9857a' },
  rat: { ear: [.092, .125], eye: .029, snout: 1.28, foot: 1.15, fur: .046, den: 64, skin: '#b88276', tail: '#8d7268' },
  squirrel: { ear: [.07, .15], eye: .038, snout: .92, foot: 1.2, fur: .05, den: 66, skin: '#6e5a50', tail: '#6e5a50' },
};
const cache = new Map();
function rodentBody(kin, back, belly, fat, earK) {
  const key = [kin, back, belly, fat, earK].join(); if (cache.has(key)) return cache.get(key);
  const K = KIN[kin], sq = kin === 'squirrel', f = Math.sqrt(fat), n = K.snout, nz = z => .5 + (z - .5) * n, L = K.fur, tz = [[0, .22, -.5]], R = [];
  if (sq) tz.push([0, .33, -.66], [0, .56, -.74], [0, .82, -.7], [0, 1.04, -.66], [0, 1.2, -.76], [0, 1.24, -.92]); else tz.push([0, .11, -.68], [0, .045, -.88], [.03, .035, -1.1], [.05, .033, -1.32], [.02, .03, -1.54], [-.04, .028, -1.74]);
  // bones: 0 hips, 1 chest, 2 neck, 3 head, 4-6 and 7-9 forelegs, 10-12 and 13-15 hind legs, 16-22 tail, 23-24 ears
  R.push([0, .32, -.24], [0, .29, .13, 0], [0, .34, .27, 1], [0, .43, .41, 2]);
  for (const s of [-1, 1]) R.push([s * .11, .25, .19, 1], [s * .145, .155, .12, R.length], [s * .125, .055, .185, R.length + 1]);
  for (const s of [-1, 1]) R.push([s * .13 * f, .27, -.25, 0], [s * .2 * f, .17, -.1, R.length], [s * .19 * f, .07, -.29, R.length + 1]);
  tz.forEach((p, i) => R.push([...p, i ? 15 + i : 0])); for (const s of [-1, 1]) R.push([s * .1, .515, .36, 3]);
  const q = [
    { a: [0, .325, -.25], r: .225 * f, s: [1, 1, 1.18], bone: 0, len: L * 1.15, k: .1 }, { a: [0, .29, -.02], r: .205 * f, s: [1, .97, 1.1], bone: [0, 1], len: L * 1.1, k: .1 }, { a: [0, .285, .14], r: .172 * (1 + (f - 1) * .6), s: [1, 1, 1.1], bone: 1, len: L, k: .1 },
    { a: [0, .32, .22], b: [0, .4, .36], r: [.145, .118], bone: 2, len: L, k: .09 }, { a: [0, .432, .4], r: .13, s: [.98, .94, 1.12], bone: 3, len: L * .7, k: .06 },
    { a: [0, .41, .5], b: [0, .378, nz(.655)], r: [.092, .04], bone: 3, len: L * .3, k: .06 }, { a: [0, .355, .47], b: [0, .345, nz(.61)], r: [.055, .024], bone: 3, len: L * .3, k: .03 },
    ...both(s => [{ a: [s * .062, .392, .47], r: .068, bone: 3, len: L * .55, k: .05 }, { a: [s * .024, .366, nz(.632)], r: .033, bone: 3, len: L * .2, k: .025 },
      { a: [s * .125 * f, .275, -.25], b: [s * .175 * f, .18, -.13], r: [.135, .075], bone: s < 0 ? 10 : 13, len: L, k: .09 }, { a: [s * .195 * f, .165, -.12], b: [s * .19 * f, .08, -.28], r: [.055, .03], bone: s < 0 ? 11 : 14, len: L * .5, k: .04 },
      { a: [s * .19 * f, .052, -.29], b: [s * .2 * f, .03, -.29 + .2 * K.foot], r: [.03, .03], s: [1.05, .75, 1], bone: s < 0 ? 12 : 15, skin: 1, len: L * .05, k: .02 },
      { a: [s * .1, .255, .18], b: [s * .14, .16, .125], r: [.082, .048], bone: s < 0 ? 4 : 7, len: L * .8, k: .06 }, { a: [s * .142, .155, .122], b: [s * .127, .06, .18], r: [.043, .023], bone: s < 0 ? 5 : 8, len: L * .4, k: .03 },
      { a: [s * .126, .042, .185], b: [s * .126, .026, .225], r: [.024, .025], s: [1.1, .8, 1], bone: s < 0 ? 6 : 9, skin: 1, len: 0, k: .015 }]),
  ];
  if (sq) tz.slice(0, -1).forEach((p, i) => q.push({ a: p, b: tz[i + 1], r: [[.075, .06, .075, .085, .085, .07][i], [.06, .075, .085, .085, .07, .03][i]], s: [1.15, 1, 1], bone: i ? [15 + i, 16 + i] : 16, len: [.06, .1, .15, .17, .17, .15][i], k: .05 }));
  else q.push({ a: [0, .25, -.44], b: tz[1], r: [.07, .036], bone: [0, 16], len: L * .5, k: .06 });
  const A = C(back), Bl = C(belly), Sk = C(K.skin), dark = C(back).multiplyScalar(.62), o = C(), out = { c: o };
  const paint = ([x, y, z], [nx, ny], sk) => {
    const tail = z < -.52 && sq; o.copy(A).lerp(dark, ss(ny, .3, 1) * (z < .3 ? .55 : .3)); const w = tail ? 0 : z > .34 ? ss(.4 - y - ny * .03, -.012, .03) : ss(-ny + (.2 - y) * 2.4, .12, .62); o.lerp(Bl, w * .92);
    if (tail) { const e = Math.abs(nx); o.copy(dark).lerp(A, .5).lerp(Bl, e * .45); }
    if (z > .42) { const d = Math.hypot(Math.abs(x) - .1, y - .455, z - .49); o.lerp(Bl, (1 - ss(d, .035, .075)) * .55); o.lerp(Sk, ss(z, nz(.6), nz(.67)) * .6); }
    o.lerp(Sk, sk); out.len = z > .4 ? ss(Math.hypot(Math.abs(x) - .1, y - .457, z - .488), K.eye * 1.1, K.eye * 2.1) : 1; return out;
  };
  const lay = ([x, y, z]) => z < -.5 && sq ? [x * 4, .6, y > 1.1 ? -1 : -.5] : z > .36 ? [x * 2, .12, -1] : [x * .5, -.55, -1];
  const B = new Body(K.den); B.sculpt(q, sq ? .03 : .024, paint, lay);
  const tail = C(K.tail), pale = C(K.skin).lerp(C('#fff'), .15), cl = C('#d8c8b4');
  if (!sq) { // scaly tail, thinning to the tip, with rings
    const len = [0]; for (let i = 1; i < 7; i++) len.push(-tz[i][2]); const g = tube([[0, .235, -.46], ...tz.slice(1), [-.09, .028, -1.94]], t => lerp(.036, .009, Math.pow(t, .8)) * (kin === 'rat' ? 1.2 : 1), 90, 9);
    B.add(g, { col: ([, , z], i) => o.copy(tail).multiplyScalar(((i / 10 | 0) % 2 ? .78 : 1.05) * lerp(.9, 1.15, ss(-z, .6, 1.9))), rough: .62, bone: ([, , z]) => { let i = 0; while (i < 5 && -z > -tz[i + 1][2]) i++; const u = clamp((-z + tz[i][2]) / (tz[i][2] - tz[i + 1][2]), 0, 1); return [[16 + i, 1 - u], [17 + i, u]]; } });
  }
  for (const s of [-1, 1]) {
    const b = s < 0 ? 0 : 1, [ew, eh] = K.ear, g = ear(ew * earK, eh * earK, sq ? .5 : .55, sq ? .85 : 0); g.rotateX(-.12); g.rotateY(s * .55); g.rotateZ(-s * (sq ? .12 : .42)); g.translate(s * .092, .505, .36);
    const inn = C(K.skin).lerp(A, sq ? .5 : .12), P = g.attributes.position, N = g.attributes.normal; B.add(g, { bone: 23 + b, len: L * (sq ? .7 : .22), rough: .8, comb: [0, 1, -.2], col: (p, i) => o.copy(N.getZ(i) > .15 ? inn : A).multiplyScalar(N.getZ(i) > .15 ? .62 + .5 * ss(p[1], .5, .5 + eh * earK) : .8) });
    const e = new THREE.SphereGeometry(K.eye, 18, 14); e.translate(s * .098, .457, .488); B.add(e, { bone: 3, col: '#0c0706', rough: .06 }); const lid = new THREE.TorusGeometry(K.eye * 1.02, K.eye * .17, 6, 18); lid.rotateY(s * 1.02); lid.rotateX(-.16); lid.translate(s * .101, .458, .491); B.add(lid, { bone: 3, col: C(K.skin).multiplyScalar(.35), rough: .5 });
    toes(B, [s * .126, .02, .235], s < 0 ? 6 : 9, 4, .055, .0095, 1.1, pale, cl); toes(B, [s * .2 * f, .022, -.29 + .22 * K.foot], s < 0 ? 12 : 15, 5, .085, .0115, .8, pale, cl);
    const no = new THREE.SphereGeometry(.0085, 8, 6); no.scale(1, .8, .7); no.translate(s * .0125, .378, nz(.698)); B.add(no, { bone: 3, col: '#3a1512', rough: .5 });
  }
  const no = new THREE.SphereGeometry(.024, 14, 10); no.scale(1.05, .8, .8); no.translate(0, .382, nz(.682)); B.add(no, { bone: 3, col: C(sq ? '#4a3a34' : '#c4746a'), rough: .32 });
  B.add(tube([[-.034, .343, nz(.6)], [0, .356, nz(.672)], [.034, .343, nz(.6)]], () => .0045, 10, 5), { bone: 3, col: '#4a2420', rough: .7 });
  const r = { geo: B.done(sq ? 18 : 16), R, K, nz, f }; cache.set(key, r); return r;
}
export function rodent(o = {}) {
  const { back = '#8d7a6c', belly = '#e6d6c6', scale = 1, fat = 1, ear: ek = 1, tail = 'thin', sit = 0, gear = [], kin = tail === 'bushy' ? 'squirrel' : scale >= 1.3 ? 'rat' : 'mouse' } = o;
  const { geo, R, K, nz, f } = rodentBody(kin, back, belly, fat, ek), g = new THREE.Group(), { mesh: m, bones: B } = dress(geo, R); g.add(m);
  const legs = new Legs(B, R, [{ b: [4, 5, 6], toe: [0, 0, .235], bend: -1, on: 1 }, { b: [7, 8, 9], toe: [0, 0, .235], bend: -1, on: 1 }, { b: [10, 11, 12], toe: [0, 0, -.06], bend: 1, on: 0 }, { b: [13, 14, 15], toe: [0, 0, -.06], bend: 1, on: 0 }]);
  const head = new THREE.Group(); B[3].add(head); head.position.set(0, .008, -.005); head.scale.setScalar(.72); const vest = new THREE.Group(), neck = new THREE.Group(); B[1].add(vest); vest.scale.set(f * .92, f * .92, 1); B[2].add(neck); neck.position.set(0, -.012, -.012);
  B[3].add(whiskers([.035, -.055, nz(.632) - .41, .014], 8, .3)); for (const k of gear) { const [n, c] = k.split('='); GEAR[n](vest, head, neck, c); }
  g.scale.setScalar(scale); const ph = Math.random() * 9, sat = sit ? 1 : 0; let run = Math.random(), last = null, spd = 0;
  const anim = (t, sp = 0, air) => {
    const dt = last == null ? 0 : clamp(t - last, 0, .1); last = t; spd += (sp / scale - spd) * Math.min(1, dt * 14); const k = clamp(spd / 9, 0, 1), go = clamp(spd / 1.2, 0, 1), bound = ss(spd, 5, 9), reach = lerp(.07, .2, k); air = air === true; if (dt) run += dt * spd / (4 * reach) * lerp(1, .62, bound);
    const w = run * PI * 2, br = Math.sin(t * 7 + ph), flex = Math.sin(w) * bound, up = Math.max(0, Math.sin(t * .37 + ph) * 3 - 2.2) * (1 - go) * (1 - sat);
    // trunk: hips, then the back bends to the chest
    let hp = -sit * .62 - flex * .16 - up * .25 - (air ? .15 : 0), hy = .32 - sit * .1 + .012 * go * Math.sin(w * 2) + flex * .025, hz = -.24, bend = -sit * .55 + flex * .42 - up * .2 + (air ? .25 : 0) + br * .008; const wash = sat * ss(Math.sin(t * .31 + ph * 2), .86, .95);
    bend += wash * .3; const T = {}; T[0] = [hy, hz, hp]; const c = turn(hp, R[1][1] - R[0][1], R[1][2] - R[0][2]), cp = hp + bend; T[1] = [hy + c[0], hz + c[1], cp];
    B[0].position.set(0, hy, hz); B[0].rotation.set(hp, Math.sin(w) * .06 * go * (1 - bound), 0); B[1].rotation.set(bend, -Math.sin(w) * .09 * go * (1 - bound), 0); B[1].scale.setScalar(1 + br * .008);
    const look = g.userData.look, busy = Math.sin(t * 1.3 + ph), sn = Math.sin(t * 23) * Math.max(0, busy) * .012; B[2].rotation.x = -cp * .55 + (sat ? -.05 : 0) - up * .25; B[2].rotation.y = look ? 0 : Math.sin(Math.floor(t * .7 + ph) * 2.3 + ss((t * .7 + ph) % 1, 0, .25) * .6) * .28 * (1 - k); B[3].rotation.set(-cp * .45 + sn + wash * (.35 + .22 * Math.sin(t * 13)) - k * .08, 0, Math.sin(t * .9 + ph) * .05);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, s = i % 2 ? 1 : -1, trot = (i === 0 || i === 3 ? 0 : .5), gal = front ? .5 + s * .05 : s * .04, [f, l, a] = step(run + lerp(trot, gal, bound), lerp(.62, .42, bound)), z0 = front ? .235 : -.06;
      if (air) legs.set(i, T, front ? .1 : .1, z0 + (front ? .17 : -.2), front ? .5 : .9);
      else if (sat && front) legs.set(i, T, T[1][0] - .06 + wash * (.17 + .05 * Math.sin(t * 13 + s)), T[1][1] + .2 + wash * .1, .9 - wash * 1.6);
      else legs.set(i, T, l * .075 * go + up * (front ? .16 : 0), z0 + (sat ? .06 : 0) + f * reach * go * (front ? 1 : 1.1), a * go * (front ? .8 : 1));
      if (front) B[i ? 7 : 4].rotation.z = -s * (sat ? .32 + wash * .2 : 0);
    }
    if (sq) { const fl = Math.max(0, Math.sin(t * .8 + ph) * 4 - 3) * Math.sin(t * 22) * .09; for (let i = 0; i < 7; i++) B[16 + i].rotation.set((i ? 0 : -hp + .1 * sat + k * -.75) + Math.sin(t * 1.4 - i * .5 + ph) * .035 + fl + flex * .06 - (i && i < 4 ? k * .12 : 0), 0, Math.sin(t * 1.1 - i * .4) * .03); }
    else for (let i = 0; i < 7; i++) B[16 + i].rotation.set(i ? 0 : -hp - k * .1 + (hy - .32) * 1.3, Math.sin(t * lerp(1.1, 5, k) - i * .75 + ph) * (i ? .11 : .16) * lerp(.6, 1.1, k), 0);
    for (const s of [0, 1]) B[23 + s].rotation.set(-k * .35 + (Math.sin(t * 1.7 + ph + s * 2) > .965 ? .3 : 0), (s ? -1 : 1) * k * .3, 0);
  }, sq = kin === 'squirrel';
  g.userData = { head, top: (.62 + sit * .32) * scale + .5 * scale, anim }; anim(0); return g;
}
// what you see of yourself through mouse eyes: nose, whiskers and paws, in front of a camera looking down -z
export function mouseView(back, belly) {
  const g = new THREE.Group(), A = C(back), W = C(belly), S = C('#c98d80'), o = C(), out = { c: o }, B = new Body(210);
  const q = [{ a: [0, -.385, -.2], b: [0, -.34, -.37], r: [.095, .04], len: .012, k: .03 }, ...both(s => [{ a: [s * .026, -.352, -.355], r: .032, len: .008, k: .025 }])];
  B.sculpt(q, .011, ([x, y, z], [, ny]) => { o.copy(A).lerp(W, ss(-ny, -.2, .5)).lerp(S, ss(-z, .37, .41) * .7); return out; }, ([x]) => [x * 3, 0, 1]);
  const no = new THREE.SphereGeometry(.022, 18, 12); no.scale(1.15, .78, .8); no.translate(0, -.322, -.408); B.add(no, { col: '#c4746a', rough: .3 }); for (const s of [-1, 1]) { const h = new THREE.SphereGeometry(.007, 8, 6); h.scale(1, .8, 1.3); h.translate(s * .014, -.32, -.424); B.add(h, { col: '#3a1512' }); } B.add(tube([[0, -.31, -.424], [0, -.33, -.427], [0, -.35, -.4]], () => .002, 6, 4), { col: '#7a3a34' });
  g.add(dress(B.done(12)).mesh); const w = whiskers([.05, 0, 0, .013], 9, .52); w.position.set(0, -.325, -.345); w.material.fog = false; w.material.opacity = .5; w.material.color.set('#fff0dc'); g.add(w); g.userData.w = w;
  g.userData.paws = [-1, 1].map(s => { const P = new Body(210), p = new THREE.Group(); P.sculpt([{ a: [0, -.06, .16], b: [0, .012, .015], r: [.045, .021], len: .011, k: .02 }, { a: [0, .008, .005], b: [0, 0, -.022], r: [.019, .021], s: [1.15, .7, 1], skin: 1, k: .012 }], .0065, ([, y], [, ny], sk) => { o.copy(A).lerp(W, ss(-ny, 0, .6)).lerp(S, sk); return out; }, () => [0, 0, -1]);
    const T = new Body(210); toes(T, [0, 0, 0], 0, 4, .042, .0068, 1.15, C('#cf9588'), C('#e2d3bf')); for (const l of [T.pos, T.nor]) for (let i = 2; i < l.length; i += 3) { l[i] *= -1; } for (let i = 2; i < T.pos.length; i += 3) T.pos[i] -= .03; for (let i = 0; i < T.idx.length; i += 3) [T.idx[i], T.idx[i + 1]] = [T.idx[i + 1], T.idx[i]];
    p.add(dress(P.done(10)).mesh, dress(T.done()).mesh); p.position.set(s * .2, -.36, -.46); p.userData.s = s; g.add(p); return p; });
  g.traverse(m => m.castShadow = false); return g;
}
/* ---------- pigeons ---------- */
// one feather lying along -z from the origin
function plume(L, w, camber = .1, round = .8) { const g = new THREE.PlaneGeometry(1, 1, 4, 9), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 2, t = .5 - P.getY(i), k = Math.min(1, t * 5 + .25) * Math.pow(Math.max(0, 1 - Math.pow(t, 6)), round); P.setXYZ(i, x * w * k * .5, -Math.abs(x) * w * camber - t * t * L * .04, -t * L); } g.computeVertexNormals(); return g; }
const birds = new Map();
function pigeonBody(c) {
  if (birds.has(c)) return birds.get(c); const A = C(c), dk = A.clone().multiplyScalar(.28), lt = A.clone().lerp(C('#fff'), .25), head = A.clone().multiplyScalar(.5), o = C(), out = { c: o };
  // bones: 0 body, 1 neck, 2 head, 3-5 and 6-8 legs
  const R = [[0, 1.15, 0], [0, 1.45, .48, 0], [0, 2.1, .62, 1]]; for (const s of [-1, 1]) R.push([s * .19, .85, .02, 0], [s * .2, .5, -.1, R.length], [s * .2, .05, 0, R.length + 1]);
  const q = [{ a: [0, 1.1, -.35], b: [0, 1.17, .1], r: [.34, .45], s: [1, .95, 1.15], bone: 0, k: .2 }, { a: [0, 1.28, .32], r: .4, s: [1, 1.05, 1], bone: 0, k: .25 }, { a: [0, 1.06, -.75], r: .2, s: [1.2, .7, 1.4], bone: 0, k: .25 },
    { a: [0, 1.5, .48], b: [0, 1.88, .6], r: [.27, .15], bone: [0, 1], k: .22 }, { a: [0, 1.88, .6], b: [0, 2.06, .62], r: [.15, .14], bone: [1, 2], k: .12 }, { a: [0, 2.12, .65], r: .152, s: [.92, 1, 1.12], bone: 2, k: .08 }, { a: [0, 2.08, .76], r: .09, bone: 2, k: .08 },
    ...both(s => [{ a: [s * .37, 1.24, .2], b: [s * .33, 1.18, -.62], r: [.27, .13], s: [.42, 1, 1.05], bone: 0, k: .03, wing: 1 }, { a: [s * .19, .9, .02], b: [s * .2, .62, -.06], r: [.15, .06], bone: s < 0 ? 3 : 6, k: .1 }])];
  const B = new Body(20); B.sculpt(q, .05, ([x, y, z], [nx, ny], sk, best) => {
    Object.assign(out, { glow: 0, feather: 1, rough: .82 }); if (best.wing) { const d = z + (y - 1.2) * .5; o.copy(lt); if (Math.abs(d + .18) < .055 || Math.abs(d + .43) < .06) o.copy(dk); if (z < -.6) o.copy(dk); out.feather = 1.5; }
    else { o.copy(A).multiplyScalar(.82); const n = ss(y - z * .1, 1.28, 1.5) * ss(z, -.1, .35); o.lerp(C('#5b6570'), n); out.glow = -n * (1 - ss(y, 1.9, 2.02)) * ss(z, .05, .4) * .5; if (y > 1.95) { o.lerp(head, ss(y, 1.95, 2.03)); out.feather = .3; } else if (n > .3) out.feather = .5; if (z < -.6 && y > 1) o.lerp(C('#ddd'), .5); }
    return out; });
  const tail = (g, x, y, z, ry, rx, rz, col, bone = 0) => { g.rotateZ(rz); g.rotateY(ry); g.rotateX(rx); g.translate(x, y, z); B.add(g, { bone, col, rough: .85 }); };
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .045, L = .82 - Math.abs(i - 4) * .012; tail(plume(L, .17), (i - 4) * .038, 1.1 - Math.abs(i - 4) * .008, -.75, a, -.1, 0, ([, , z]) => o.copy(z < -1.4 && z > -1.5 ? lt : z < -1.34 ? dk : A).multiplyScalar(.8 + (i % 2) * .12)); }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) tail(plume(.62 + i * .055, .17, .05), s * (.4 - i * .012), 1.2 - i * .028, -.34 - i * .02, -s * (-.14 - i * .012), -.03, s * 1.1, () => o.copy(dk).multiplyScalar(.8 + (i % 2) * .5));
    const eye = new THREE.SphereGeometry(.042, 16, 12); eye.translate(s * .118, 2.13, .71); B.add(eye, { bone: 2, rough: .06, col: ([x, y, z]) => o.set(Math.hypot(y - 2.13, z - .722) < .021 ? '#050303' : Math.hypot(y - 2.13, z - .722) < .037 ? '#c4511a' : '#8a7f78') }); const lid = new THREE.TorusGeometry(.044, .009, 6, 16); lid.rotateY(1.57 - s * .1); lid.translate(s * .132, 2.13, .714); B.add(lid, { bone: 2, col: '#9b8f88' });
    const b = s < 0 ? 3 : 6, red = C('#8f3f38'); B.add(tube([[s * .2, .62, -.07], [s * .2, .5, -.1], [s * .2, .28, -.05], [s * .2, .07, 0]], t => .042 - .012 * Math.sin(t * PI), 14, 8), { col: (p, i) => o.copy(red).multiplyScalar((i / 9 | 0) % 2 ? .78 : 1.05), rough: .6, bone: ([, y]) => [[y > .5 ? b : b + 1, 1]] });
    for (const [a, L] of [[-.55, .26], [0, .32], [.55, .26], [PI, .17]]) { const d = [Math.sin(a + s * .1), Math.cos(a + s * .1)]; B.add(tube([[s * .2, .05, 0], [s * .2 + d[0] * L * .5, .055, d[1] * L * .5], [s * .2 + d[0] * L, .025, d[1] * L]], t => .032 - .012 * t + .004 * Math.sin(t * 22), 14, 7), { bone: b + 2, rough: .6, col: (p, i) => o.copy(red).multiplyScalar((i / 8 | 0) % 2 ? .75 : 1.05) }); B.add(tube([[s * .2 + d[0] * L * .96, .03, d[1] * L * .96], [s * .2 + d[0] * L * 1.12, .03, d[1] * L * 1.12], [s * .2 + d[0] * L * 1.24, .004, d[1] * L * 1.24]], t => .015 * (1.03 - t), 5, 6), { bone: b + 2, col: '#2a2422', rough: .4 }); }
    const ce = new THREE.SphereGeometry(.034, 12, 9); ce.scale(.8, .7, 1.25); ce.translate(s * .02, 2.12, .84); B.add(ce, { bone: 2, col: '#d9d4cc', rough: .8 });
  }
  B.add(tube([[0, 2.095, .77], [0, 2.09, .88], [0, 2.05, .985]], t => .044 * (1.04 - t * .75), 12, 10), { bone: 2, col: '#3b3634', rough: .42 }); B.add(tube([[0, 2.07, .78], [0, 2.06, .88], [0, 2.045, .95]], t => .032 * (1.04 - t * .8), 8, 8), { bone: 2, col: '#2c2826', rough: .5 });
  const r = { geo: B.done(), R }; birds.set(c, r); return r;
}
export function pigeon(o = {}) {
  const { geo, R } = pigeonBody(o.c || '#8f97a5'), g = new THREE.Group(), { mesh: m, bones: B } = dress(geo, R); g.add(m); const K = new Legs(B, R, [{ b: [3, 4, 5], toe: [0, .02, 0], bend: 1, on: 0 }, { b: [6, 7, 8], toe: [0, .02, 0], bend: 1, on: 0 }]);
  const h = new THREE.Group(), n = new THREE.Group(); B[2].add(h); h.position.set(0, .03, .02); h.scale.setScalar(.82); B[1].add(n); n.position.set(0, .2, .045); n.rotation.x = -.55; n.scale.setScalar(1.28); for (const k of o.gear || []) { const [a, c] = k.split('='); GEAR[a](new THREE.Group(), h, n, c); }
  const sc = o.scale || 1, ph = Math.random() * 9; g.scale.setScalar(sc);
  const anim = t => {
    const u = t * .22 + ph, peck = ss(Math.sin(u * 2.1), .8, .93) * (o.gear ? .25 : 1), jab = peck * Math.max(0, Math.sin(t * 9)), beat = (x, e) => { const i = Math.floor(x), f = ss((x - i) * e, 0, 1), r = j => Math.sin(j * 12.9 + ph) * 43758.5 % 1; return lerp(r(i - 1), r(i), f); }, yaw = beat(t * .9 + ph, 7) * .75 * (1 - peck), tilt = beat(t * .55 + ph, 6) * .22 * (1 - peck), sway = Math.sin(t * .7 + ph) * .03, br = Math.sin(t * 2.6 + ph);
    const p = peck * .75 + br * .006; B[0].position.set(sway * .6, 1.15 - peck * .1, 0); B[0].rotation.set(p, 0, sway * .4); B[0].scale.setScalar(1 + br * .006); B[1].rotation.set(peck * .75 + jab * .35 + br * .01, yaw * .35, 0); B[2].rotation.set(peck * .1 - jab * .3 - br * .01, yaw * .75, tilt); const T = { 0: [1.15 - peck * .1, 0, p] }; for (const i of [0, 1]) K.set(i, T, 0.02, 0, 0);
  };
  g.userData = { head: h, top: 2.5 * sc, anim }; anim(0); return g;
}

/* ---------- the cat ---------- */
let puss;
function catBody(a, b) {
  const A = C(a), D = C(b), W = C('#efe2cd'), o = C(), out = { c: o }, L = .11;
  // bones: 0 hips, 1 chest, 2 neck, 3 head, 4-6 and 7-9 forelegs, 10-12 and 13-15 hind legs, 16-22 tail, 23-24 ears, 25 jaw
  const R = [[0, 3.35, -1.75], [0, 3.3, .9, 0], [0, 3.65, 1.85, 1], [0, 4.45, 2.75, 2]], tz = [[0, 3.6, -2.5], [0, 3.3, -3.1], [0, 2.75, -3.55], [0, 2.2, -3.95], [0, 1.8, -4.45], [0, 1.65, -5], [0, 1.75, -5.5]];
  for (const s of [-1, 1]) R.push([s * .46, 3.05, 1.5, 1], [s * .56, 1.95, 1.05, R.length], [s * .5, .62, 1.4, R.length + 1]); for (const s of [-1, 1]) R.push([s * .45, 3.1, -1.95, 0], [s * .66, 2.05, -1.25, R.length], [s * .56, 1.05, -2.35, R.length + 1]);
  tz.forEach((p, i) => R.push([...p, i ? 15 + i : 0])); for (const s of [-1, 1]) R.push([s * .42, 5.05, 2.65, 3]); R.push([0, 4.2, 3, 3]);
  const q = [{ a: [0, 3.35, -1.85], r: .82, s: [.86, 1, 1], bone: 0, len: L * 1.2, k: .4 }, { a: [0, 3.15, -1.2], b: [0, 3.02, .4], r: [.78, .84], s: [.88, 1, 1], bone: [0, 1], len: L * 1.6, k: .4 }, { a: [0, 3.18, .95], r: .9, s: [.78, 1.02, 1], bone: 1, len: L * 1.3, k: .4 }, { a: [0, 3.5, 1.4], b: [0, 4.2, 2.3], r: [.72, .5], s: [.88, 1, 1], bone: [1, 2], len: L * 1.5, k: .35 },
    { a: [0, 4.5, 2.68], r: .58, s: [1.02, .94, 1.04], bone: 3, len: L * .8, k: .2 }, { a: [0, 4.38, 2.95], b: [0, 4.25, 3.38], r: [.37, .2], s: [1, .9, 1], bone: 3, len: L * .3, k: .14 }, { a: [0, 4.12, 2.9], b: [0, 4.1, 3.2], r: [.25, .14], bone: 25, len: L * .5, k: .1 },
    ...both(s => [{ a: [s * .33, 4.32, 2.78], r: .3, bone: 3, len: L * 1.1, k: .16 }, { a: [s * .11, 4.19, 3.38], r: .14, bone: 3, len: L * .3, k: .06 },
      { a: [s * .42, 3.2, 1.35], b: [s * .52, 2.1, 1.1], r: [.46, .28], s: [.72, 1, 1], bone: s < 0 ? 4 : 7, len: L, k: .25 }, { a: [s * .54, 2, 1.08], b: [s * .5, .7, 1.36], r: [.25, .155], bone: s < 0 ? 5 : 8, len: L * .7, k: .12 }, { a: [s * .5, .55, 1.4], b: [s * .5, .2, 1.62], r: [.16, .2], bone: s < 0 ? 6 : 9, len: L * .45, k: .1 },
      { a: [s * .42, 3.05, -1.9], b: [s * .6, 2.15, -1.35], r: [.68, .36], s: [.72, 1, 1], bone: s < 0 ? 10 : 13, len: L, k: .3 }, { a: [s * .63, 2, -1.3], b: [s * .56, 1.1, -2.28], r: [.31, .15], bone: s < 0 ? 11 : 14, len: L * .8, k: .14 }, { a: [s * .56, 1.05, -2.32], b: [s * .54, .22, -2.0], r: [.15, .16], bone: s < 0 ? 12 : 15, len: L * .5, k: .08 },
      ...[-1.5, -.5, .5, 1.5].flatMap(i => [{ a: [s * .5 + i * .1, .15, 1.8 - Math.abs(i) * .05], r: .105, s: [.9, 1, 1.35], bone: s < 0 ? 6 : 9, len: L * .35, k: .05 }, { a: [s * .54 + i * .1, .15, -1.8 - Math.abs(i) * .05], r: .1, s: [.9, 1, 1.5], bone: s < 0 ? 12 : 15, len: L * .35, k: .05 }])]),
    ...tz.map((p, i) => ({ a: p, b: tz[i + 1] || [0, 2, -5.85], r: [.2 - i * .006, .194 - i * .006], bone: i ? [15 + i, 16 + i] : [0, 16], len: L * 1.2, k: .12 }))];
  const stripe = (v, w) => ss(Math.sin(v), w, w + .35), n1 = (x, y, z) => Math.sin(x * 2.3 + y * 1.7) * .5 + Math.sin(z * 1.9 - y * 2.6 + 1) * .5;
  const paint = ([x, y, z], [nx, ny]) => {
    let s = 0; const w = n1(x, y, z), ax = Math.abs(x);
    if (z < -2.75) s = stripe(Math.hypot(y - 3.4, z + 2.6) * 6.4, .1) ; else if (y < 2.35) s = stripe(y * 7.5 + w * .8, .25) * .75 * ss(y, .5, 1.1); else if (z > 2.35 || (z > 2 && y > 4)) { const t = ss(y, 4.6, 4.8); s = Math.max(stripe(ax * 21 + 1.6, .1) * t * ss(-z, -3.1, -2.95), stripe((y - z * .35) * 13, .3) * ss(ax, .38, .5) * (1 - t)) * .9; } else s = stripe(z * 5.4 + w * 1.5 + Math.sin(y * 2.2) * .9, .05) * ss(ny, -.75, -.1), s = Math.max(s, ss(ny, .93, .985) * .9);
    o.copy(A).multiplyScalar(.92 + .1 * w).lerp(D, s * .85);
    let v = z < -2.75 ? 0 : y < .55 ? 1 - ss(y, .3, .55) : z > 2.95 && y < 4.34 ? 1 - ss(y, 4.24, 4.34) * (z > 3.15 ? .2 : 1) : z > 1.3 && y > 2.6 && z - 1.3 > (y - 3.1) * .9 && nx * nx < .5 && y < 4.2 ? ss(-ny + .4, .3, .8) : ss(-ny, .55, .95) * .8; o.lerp(W, clamp(v, 0, 1)); const e = z > 2.8 ? Math.hypot(ax - .245, (y - 4.54) * 1.15) : 1; o.lerp(W, (1 - ss(e, .18, .25)) * .3); out.len = ss(e, .17, .3) * .9 + .1; if (e < .165) o.lerp(C('#3a2016'), .7); return out;
  };
  const B = new Body(34); B.sculpt(q, .1, paint, ([x, y, z]) => z < -2.6 ? [0, -.6, -1] : y < 2.4 ? [0, -1, -.15] : z > 2.3 ? [x * 1.4, .15, -1] : [x * .15, -.35, -1]);
  for (const s of [-1, 1]) {
    const g = ear(.31, .62, .5, .95); g.rotateX(-.08); g.rotateY(s * .45); g.rotateZ(-s * .24); g.translate(s * .36, 4.88, 2.62); const N = g.attributes.normal; B.add(g, { bone: s < 0 ? 23 : 24, len: L * .25, rough: .85, comb: [0, 1, 0], col: (p, i) => N.getZ(i) > .2 ? o.set('#b9857a').multiplyScalar(.55 + .5 * ss(p[1], 4.9, 5.4)) : o.copy(A).lerp(D, ss(p[1], 5.25, 5.45) * .7) });
    const e = new THREE.SphereGeometry(.15, 32, 24), at = [s * .24, 4.54, 3.1], look = [s * .34, .04, 1]; { const l = Math.hypot(...look); for (let i = 0; i < 3; i++) look[i] /= l; } e.translate(...at); B.add(e, { bone: 3, rough: .05, glow: .22, col: ([x, y, z]) => { const p = [x - at[0], y - at[1], z - at[2]].map(v => v / .15), f = p[0] * look[0] + p[1] * look[1] + p[2] * look[2], u = p[0] - look[0] * f, v = p[1] - look[1] * f, r = Math.hypot(u, v); return f < 0 || r > .86 ? o.set('#120b08') : Math.abs(u) < .24 * Math.sqrt(Math.max(0, 1 - v * v * 1.7)) ? o.set('#020202') : o.set('#7d9a2a').lerp(C('#c9a640'), 1 - r).multiplyScalar(r > .74 ? .4 : 1); } });
    for (const u of [1, -1]) B.add(tube([[s * .1, 4.47, 3.21], [s * .22, 4.54 + u * .092, 3.235], [s * .375, 4.595, 3.09]], t => .02 * Math.sin(Math.min(1, t * 1.2 + .1) * PI * .8 + .3), 14, 6), { bone: 3, col: '#1d100b', rough: .5 });
    B.add(tube([[0, 4.17, 3.51], [s * .07, 4.09, 3.5], [s * .18, 4.09, 3.42], [s * .27, 4.15, 3.25]], () => .012, 12, 5), { bone: 3, col: '#4a241c' });
    for (const [bn, z0] of [[s < 0 ? 6 : 9, 1.8], [s < 0 ? 12 : 15, -1.8]]) for (const i of [-1.5, -.5, .5, 1.5]) B.add(tube([[s * .52 + i * .1, .15, z0 + .1], [s * .52 + i * .1, .15, z0 + .2], [s * .52 + i * .1, .06, z0 + .25]], t => .024 * (1.05 - t), 5, 6), { bone: bn, col: '#d9cfc0', rough: .3 });
  }
  const no = new THREE.SphereGeometry(.085, 18, 12); no.scale(1.1, .72, .7); no.translate(0, 4.34, 3.555); B.add(no, { bone: 3, col: '#b56a5e', rough: .38 }); B.add(tube([[0, 4.31, 3.59], [0, 4.24, 3.56], [0, 4.17, 3.51]], () => .011, 5, 5), { bone: 3, col: '#4a241c' });
  B.add(ring(.6, .055, null).geometry.rotateX(-.62).scale(.95, 1.02, 1).translate(0, 3.93, 1.98), { bone: 2, col: '#7a1f1c', rough: .55 }); const bell = new THREE.SphereGeometry(.12, 16, 12); bell.translate(0, 3.42, 2.42); B.add(bell, { bone: 2, col: '#c9a03c', rough: .25 });
  return { geo: B.done(16), R };
}
export function cat(o = {}) {
  const { geo, R } = puss ||= catBody(o.c || '#a4683a', o.d || '#5c2f16'), g = new THREE.Group(), { mesh: m, bones: B } = dress(geo, R); g.add(m); const w = whiskers([.17, 0, 0, .05], 10, .95); w.position.set(0, -.25, .56); B[3].add(w);
  const K = new Legs(B, R, [{ b: [4, 5, 6], toe: [0, .02, 1.75], bend: -1, on: 1 }, { b: [7, 8, 9], toe: [0, .02, 1.75], bend: -1, on: 1 }, { b: [10, 11, 12], toe: [0, .02, -1.85], bend: 1, on: 0 }, { b: [13, 14, 15], toe: [0, .02, -1.85], bend: 1, on: 0 }]);
  let run = 0, last = null, spd = 0; const ph = Math.random() * 9;
  const anim = (t, sp = 0) => {
    const dt = last == null ? 0 : clamp(t - last, 0, .1); last = t; spd += (sp - spd) * Math.min(1, dt * 7); const go = clamp(spd / 1.5, 0, 1), fast = ss(spd, 8, 13), reach = lerp(.85, 1.7, fast) * lerp(.7, 1, clamp(spd / 6, 0, 1)), duty = lerp(.62, .36, fast); run += dt * spd * duty / (2 * reach);
    const a = run * PI * 2, flex = Math.sin(a) * fast, br = Math.sin(t * 1.9 + ph), low = go * lerp(.28, .12, fast), hp = -flex * .22 - .02, bend = flex * .5 + .02, T = {}, hy = 3.35 - low + Math.sin(a * 2) * .05 * go, hz = -1.75; T[0] = [hy, hz, hp]; const c = turn(hp, R[1][1] - R[0][1], R[1][2] - R[0][2]), cp = hp + bend; T[1] = [hy + c[0], hz + c[1], cp];
    B[0].position.set(0, hy, hz); B[0].rotation.set(hp, Math.sin(a) * .07 * go * (1 - fast), Math.cos(a) * .035 * go); B[1].rotation.set(bend, -Math.sin(a) * .11 * go * (1 - fast), -Math.cos(a) * .05 * go); B[1].scale.setScalar(1 + br * .006);
    const gaze = (Math.sin(Math.floor(t * .4 + ph) * 2.7) * .55 + Math.sin(t * .5) * .1) * (1 - go), stalk = go * .28; B[2].rotation.set(stalk - cp * .5, gaze * .4, 0); B[3].rotation.set(-stalk - cp * .5 + Math.sin(a * 2) * .02 * go, gaze * .6, 0); B[25].rotation.x = fast * .12 + Math.max(0, br) * .01;
    for (let i = 0; i < 4; i++) { const front = i < 2, s = i % 2, walk = [.75, .25, .5, 0][i] , gal = front ? .5 + s * .1 : s * .07, [f, l, p] = step(run + lerp(walk, gal, fast), duty); K.set(i, T, l * lerp(.34, .7, fast) * go + .02, (front ? 1.75 : -1.85) + f * reach * go * .5 * (front ? 1 : 1.05) * (1 + fast * .5), p * go * (front ? .9 : .55)); }
    for (let i = 0; i < 7; i++) B[16 + i].rotation.set((i ? 0 : -hp) + (i && i < 5 ? .06 * Math.sin(t * .8 - i * .5) + .14 * go * (1 - fast * .3) : 0) + (i > 4 ? .22 * Math.sin(t * 1.3) : 0), Math.sin(t * lerp(1.2, 3, fast) - i * .6 + ph) * .13, 0);
    for (const s of [0, 1]) B[23 + s].rotation.set(-fast * .5, (Math.sin(t * 1.1 + s * 2.4 + ph) > .9 ? .4 : 0) * (s ? -1 : 1), 0);
  };
  g.userData = { head: B[3], top: 6, anim }; anim(0); return g;
}

/* ---------- the hawk: a red-tail ---------- */
export function hawk() {
  const o = C(), out = { c: o, feather: 2, rough: .85 }, br = C('#4e3221'), pale = C('#cdb592'), rust = C('#8f4522'), B = new Body(7);
  B.sculpt([{ a: [0, 0, -1.3], b: [0, .02, .6], r: [.42, .8], s: [1, .9, 1], k: .5 }, { a: [0, .15, 1.2], b: [0, .3, 2.05], r: [.6, .42], k: .5 }, { a: [0, .32, 2.2], r: .4, s: [.95, .9, 1.1], k: .3 }, ...both(s => [{ a: [s * .42, -.3, -.5], b: [s * .4, -.55, -1.3], r: [.34, .14], k: .25 }, { a: [s * .5, .12, .75], b: [s * 1.5, .15, .9], r: [.4, .3], s: [1, .6, 1], k: .4 }])], .13,
    ([x, y, z], [, ny]) => { o.copy(br); const u = ss(-ny, -.1, .5); o.lerp(pale, u * .92); if (u > .4 && Math.abs(z + .1) < .5) o.lerp(br, .45 * ss(Math.sin(x * 19 + z * 13), .1, .6)); out.feather = z > 1.8 ? .8 : 2; return out; });
  for (let i = 0; i < 12; i++) { const p = plume(2.1, .5, .05), a = (i - 5.5) * .085; p.rotateY(a); p.translate((i - 5.5) * .07, .02 - Math.abs(i - 5.5) * .012, -1.35); B.add(p, { rough: .85, col: ([, , z]) => o.copy(rust).multiplyScalar(z < -3.12 && z > -3.27 ? .3 : z < -3.3 ? 1.35 : .9 + (i % 2) * .15) }); }
  for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(.085, 14, 10); e.translate(s * .32, .4, 2.38); B.add(e, { col: '#2a1505', rough: .05 }); B.add(tube([[s * .2, .52, 2.62], [s * .34, .5, 2.45], [s * .4, .44, 2.25]], () => .04, 8, 6), { col: '#3a2416' });
    B.add(tube([[s * .4, -.55, -1.25], [s * .38, -.62, -1.7], [s * .36, -.6, -2]], () => .08, 8, 8), { col: '#c9a13a', rough: .5 }); for (const a of [-.5, 0, .5, 2.6]) B.add(tube([[s * .36, -.6, -1.95], [s * .36 + Math.sin(a) * .28, -.66, -1.95 - Math.cos(a) * .3], [s * .36 + Math.sin(a) * .36, -.86, -1.95 - Math.cos(a) * .42]], t => t < .7 ? .055 : .05 * (1.04 - t) * 3.2, 10, 7), { rough: .4, col: ([, y]) => o.set(y < -.74 ? '#17120e' : '#c9a13a') }); }
  B.add(tube([[0, .32, 2.5], [0, .33, 2.72], [0, .24, 2.88], [0, .1, 2.9]], t => .15 * (1.03 - t), 12, 10), { rough: .3, col: ([, y, z]) => o.set(z < 2.64 ? '#c9a13a' : '#26221f') });
  const g = new THREE.Group(); g.add(dress(B.done()).mesh); const W = [];
  for (const s of [-1, 1]) { // each wing: an arm with secondaries, a hand with fingered primaries
    const barred = (i, L) => ([x, , z], _) => { const t = -z / L; return o.copy(br).lerp(pale, .3 + .3 * ss(Math.sin(t * 26), 0, .5)).multiplyScalar(t > .82 ? .35 : .85 + (i % 2) * .12); };
    const wing = (n, fn, arm) => { const b = new Body(7); b.sculpt(arm, .11, ([, , z], [, ny]) => { o.copy(br); if (ny < 0) o.lerp(pale, .75 * ss(-ny, 0, .5)); out.feather = 1.6; return out; }); for (let i = 0; i < n; i++) { const [L, w, x, y, z, a, rz] = fn(i / (n - 1)), p = plume(L, w, .06, .6); const col = barred(i, L), c = []; for (let k = 0; k < p.attributes.position.count; k++) c.push(col([0, 0, p.attributes.position.getZ(k)]).clone()); p.rotateZ(rz); p.rotateY(-s * a); p.translate(s * x, y, z); b.add(p, { rough: .85, col: (_, k) => c[k] }); } return dress(b.done()).mesh; };
    const inn = new THREE.Group(), out2 = new THREE.Group(); inn.position.set(s * .5, .15, .6); out2.position.set(s * 3.5, .1, .35);
    inn.add(wing(13, t => [2.3 - t * .1, .62, .3 + t * 3.3, -.02, .1 + t * .1, .02 + t * .08, 0], [{ a: [0, 0, 0], b: [s * 1.9, .1, .55], r: [.4, .3], s: [1, .45, 1.1], k: .3 }, { a: [s * 1.9, .1, .55], b: [s * 3.5, .05, .3], r: [.3, .22], s: [1, .45, 1.1], k: .3 }, { a: [s * .4, 0, -.45], b: [s * 3.2, 0, -.2], r: [.42, .36], s: [1, .16, 1.3], k: .2 }]));
    out2.add(wing(10, t => [2.5 + Math.sin(t * 2.4) * 1.5, .5 - t * .12, .1 + t * 1.5, t * .06, -.05 + t * .12, .12 + t * 1.22, 0], [{ a: [0, 0, 0], b: [s * 1.6, .02, .05], r: [.24, .1], s: [1, .5, 1.1], k: .15 }, { a: [s * .1, 0, -.35], b: [s * 1.4, 0, -.25], r: [.34, .16], s: [1, .16, 1.3], k: .15 }]));
    inn.add(out2); g.add(inn); W.push([inn, out2, s]);
  }
  g.userData.anim = t => { const beat = ss(Math.sin(t * .9), .2, .6), a = t * 8.5; for (const [i, h, s] of W) { i.rotation.z = s * (.14 + Math.sin(a) * .42 * beat + Math.sin(t * 1.3) * .03); h.rotation.z = s * (.05 + Math.sin(a - .9) * .5 * beat); h.rotation.y = s * beat * .12 * Math.cos(a); } }; g.userData.anim(0); return g;
}

export function roomba() {
  const g = new THREE.Group(), blk = std('#1b1c1f', .42, .1), grey = std('#3a3c41', .34, .35), prof = (...p) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 72);
  g.add(mesh(prof([0, .14], [2, .14], [2.14, .22], [2.2, .36], [2.2, .82], [2.15, .94], [2.02, 1]), blk), mesh(prof([2.02, 1], [1.98, 1.02], [1.5, 1.05], [1.47, 1.03], [1.44, 1.05], [0, 1.07]), grey)); // shell, seam and lid
  const bump = mesh(new THREE.CylinderGeometry(2.27, 2.27, .5, 48, 1, true, -1.45, 2.9), std('#25262a', .5), 0, .6, 0); bump.material.side = 2; g.add(bump); const eyeS = mesh(new THREE.CylinderGeometry(2.285, 2.285, .12, 20, 1, true, -.35, .7), std('#0a0506', .08), 0, .72, 0); g.add(eyeS);
  g.add(mesh(prof([0, 1.24], [.34, 1.24], [.4, 1.2], [.42, 1.06]), blk, 0, 0, -.9)); for (const s of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(.42, .42, .22, 24).rotateZ(1.57), std('#101011', .9), s * 1.25, .42, 0)); g.add(mesh(new THREE.CylinderGeometry(.09, .09, .02, 18), blk, s * .82, 1.075, 0)); } // lidar, wheels, buttons
  g.add(mesh(new THREE.CylinderGeometry(.42, .42, .02, 32), std('#8d9299', .3, .7), 0, 1.075, 0)); const brush = new THREE.Group(); brush.position.set(1.5, .12, 1.35); for (let i = 0; i < 3; i++) { const p = mesh(new THREE.BoxGeometry(.07, .015, .95), std('#d6d2c4', .9), 0, 0, 0); p.geometry.translate(0, 0, .5); p.rotation.y = i * 2.094; brush.add(p); } g.add(brush);
  const l = mesh(new THREE.TorusGeometry(.55, .022, 8, 40).rotateX(1.57), new THREE.MeshBasicMaterial({ color: '#5cf0a0' }), 0, 1.085, 0); l.scale.setScalar(.8); g.add(l); const h = halo('#5cf0a0', 3.4, .5); h.position.y = 1.3; g.add(h); g.userData = { led: l, halo: h }; return g;
}
