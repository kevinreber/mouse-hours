// A three-box saloon built from curves: pressed panels with flared arches, moulded bumpers, lamps behind clear lenses, a cabin with
// someone in it, alloy wheels and the greasy side a mouse sees.
import { THREE, RoundedBoxGeometry, canvasTex, halo, lerp, clamp } from './core.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { wear } from './look.js';

const HL = 20.6, HW = 8.45, SILL = 2.7, WR = 3.6, ARCH = 4.25, WZ = 13, WX = 7.05; // half length and width, sill height, wheel radius, arch radius, wheel positions
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const table = (T, z) => { let i = 0; while (i < T.length - 2 && z > T[i + 1][0]) i++; return lerp(T[i][1], T[i + 1][1], smooth(T[i][0], T[i + 1][0], z)); };
const TOP = [[-20.6, 8.7], [-19, 9.9], [-12, 10.2], [-6, 9.75], [8, 9.75], [17, 8.6], [19.6, 7.9], [20.6, 7.1]];
const half = z => HW * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / HL, 14)), .3), top = z => table(TOP, z), shoulder = z => top(z) - .75;
// How far out the flank stands at height t (0 sill, 1 shoulder): tucked under at the sill, a hollow in the doors, a pressed crease below the handles.
const PROF = [[0, .9], [.1, .945], [.2, .962], [.36, .957], [.52, .968], [.655, .996], [.69, 1], [.72, .985], [.86, .972], [1, .945]], prof = t => { let i = 0; while (i < PROF.length - 2 && t > PROF[i + 1][0]) i++; const [a, b] = [PROF[i], PROF[i + 1]]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); };
const flare = (z, y) => { let f = 0; for (const w of [WZ, -WZ]) { const d = Math.hypot(z - w, y - WR); f = Math.max(f, smooth(ARCH + 2.6, ARCH + .25, d)); } return f * .42 * smooth(20.2, 17.6, Math.abs(z)); }; // the wings swell round the wheels
const side = (z, y) => { const t = (y - SILL) / (shoulder(z) - SILL); return half(z) * prof(t) + flare(z, y) * (1 - .6 * smooth(.8, 1, t)); }; // x of the flank
const endZ = (x, y = 6) => HL * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / HW / prof((y - SILL) / 5), 1 / .3)), 1 / 14); // z of the nose at x
const deck = (x, z) => { const q = Math.abs(x) / Math.max(half(z), .01); return top(z) + .28 * (1 - q * q) - .1; };

function grid(nu, nv, at, flip) {
  const p = [], ix = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) p.push(...at(i, j));
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + 1, c = a + nv, d = c + 1; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// Shade a flank by its true curve and not by its triangles, which are long and thin round the arches.
const trueSide = (g, s) => { const p = g.attributes.position, n = g.attributes.normal, e = .06; let k = 0; for (let i = 0; i < p.count; i++) k += n.getX(i) * s; s *= k = Math.sign(k); /* keep to the side the triangles face */ for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); if (Math.abs(x - side(z, y)) > .02 || Math.abs(z) > 19.6) continue; const a = (side(z, y + e) - side(z, y - e)) / e / 2, b = (side(z + e, y) - side(z - e, y)) / e / 2, l = Math.hypot(1, a, b); n.setXYZ(i, s / l, -a * k / l, -b * k / l); } return g; };
// Runs a cross-section along the outline of the body: u from 0 (middle of the nose) to 1 (round the corner, back to the arch). q(u, k) gives [outwards, height].
const OUT = (() => { const p = []; for (let i = 0; i <= 60; i++) { const x = HW * i / 60 * .97; p.push([x, endZ(x, 6)]); } for (let z = p[60][1] - .5; z > 17.1; z -= .25) p.push([half(z), z]); let d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, d, L: d.at(-1) }; })();
const round = u => { const s = Math.sign(u) || 1, t = Math.min(.9999, Math.abs(u)) * OUT.L; let i = 0; while (i < OUT.d.length - 2 && OUT.d[i + 1] < t) i++; const k = (t - OUT.d[i]) / (OUT.d[i + 1] - OUT.d[i]), a = OUT.p[i], b = OUT.p[i + 1], j = Math.max(0, i - 2), m = Math.min(OUT.p.length - 1, i + 3), dx = OUT.p[m][0] - OUT.p[j][0], dz = OUT.p[m][1] - OUT.p[j][1], l = Math.hypot(dx, dz); return [s * lerp(a[0], b[0], k), lerp(a[1], b[1], k), i < 2 ? 0 : s * -dz / l, i < 2 ? 1 : dx / l]; };
const swept = (us, n, q, f, back) => grid(us.length, n, (i, k) => { const [x, z, nx, nz] = round(us[i]), [o, y] = q(us[i], k); return [x + nx * o, y, (f ? 1 : -1) * (z + nz * o)]; }, !f !== !!back);
const on = (u, y, o, f) => { const [x, z, nx, nz] = round(u); return [x + nx * o, y, (f ? 1 : -1) * (z + nz * o), Math.atan2(nx, (f ? 1 : -1) * nz)]; };
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, s) => { if (s) g.scale(...s); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const tube = (pts, r, seg = 24, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, rs);
const box = (w, h, d, r = .1) => new RoundedBoxGeometry(w, h, d, r > .45 ? 2 : 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

// Corners that several triangles share are stored once, so the card works each one out once.
export function weld(g) { const A = Object.values(g.attributes), n = g.attributes.position.count, seen = new Map(), id = new Uint32Array(n), keep = []; for (let i = 0; i < n; i++) { let k = ''; for (const a of A) for (let j = 0; j < 3; j++) k += Math.round(a.array[i * 3 + j] * 500) + ','; let v = seen.get(k); if (v === undefined) { seen.set(k, v = keep.length); keep.push(i); } id[i] = v; } return pick(g, keep, id); }
export function pick(g, keep, index) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, t = new Float32Array(keep.length * s); keep.forEach((v, i) => { for (let j = 0; j < s; j++) t[i * s + j] = a.getComponent(v, j); }); o.setAttribute(k, new THREE.BufferAttribute(t, s)); } o.setIndex(new THREE.BufferAttribute(keep.length < 65536 ? new Uint16Array(index) : new Uint32Array(index), 1)); o.computeBoundingSphere(); return o; }

// Sharp folds stay sharp: every face keeps its own corners, and only gentle bends are shaded smoothly.
const crease = (g, a = .7) => toCreasedNormals(g, a);
let parts, wheelParts;
function shape() {
  const P = { paint: [], glass: [], black: [], rubber: [], chrome: [], seat: [], lamp: [], red: [], amber: [], under: [], skin: [] };
  // stations along the car, dense at both ends and exactly on the arch edges
  const zs = new Set([0, 3, 6, 7.6, -1.2, -3, -6, -8.2]); for (let i = 0; i <= 12; i++) { const e = HL * (1 - Math.pow(i / 12, 2.4) * .2); zs.add(e); zs.add(-e); }
  for (const w of [WZ, -WZ]) for (let i = 0; i <= 18; i++) zs.add(w - ARCH * Math.cos(i / 18 * Math.PI));
  const Z = [...zs].sort((a, b) => a - b), T = [0, .05, .1, .2, .28, .36, .44, .52, .6, .655, .69, .72, .79, .86, .93, 1], floor = z => { const d = Math.min(Math.abs(z - WZ), Math.abs(z + WZ)); return d < ARCH - 1e-6 ? Math.max(SILL, WR + Math.sqrt(ARCH * ARCH - d * d)) : SILL + 2.4 * smooth(18.2, 20, Math.abs(z)); };
  for (const s of [-1, 1]) P.paint.push(trueSide(grid(Z.length, T.length + 8, (i, j) => {
    const z = Z[i], b = floor(z), sh = Math.max(shoulder(z), b + .3); if (j < T.length) { const y = lerp(b, sh, T[j]); return [s * side(z, y), y, z]; }
    if (j < T.length + 3) { const a = (j - T.length + 1) / 3 * Math.PI / 2, x0 = side(z, sh), x1 = x0 * .9; return [s * lerp(x1, x0, Math.cos(a)), lerp(sh, deck(x1, z), Math.sin(a)), z]; }
    const x = side(z, sh) * .9 * (1 - (j - T.length - 2) / 5); return [s * x, deck(x, z), z];
  }, s < 0), s));
  // glasshouse
  const RY = 14.7, zf = t => lerp(8.8, 2.4, t), zr = t => lerp(-13, -7.6, t), gx = (t, u) => lerp(7.5, 5.8, Math.pow(t, 1.2)) * (1 - .05 * Math.pow(2 * u - 1, 4)), base = (x, z) => deck(x, z) - .12;
  const flank = (us, ts, s, push = 0) => grid(us.length, ts.length, (i, j) => { const t = ts[j], u = us[i], z = lerp(zr(t), zf(t), u), x = gx(t, u); return [s * (x + push), lerp(base(x, z), RY, t), z]; }, s < 0);
  const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  const win = [[.15, .47], [.5, .9]];
  for (const s of [-1, 1]) {
    P.paint.push(flank(span(0, 1, 20), span(0, .07, 1), s), flank(span(0, 1, 20), span(.9, 1, 3), s)); for (const [a, b] of [[0, .15], [.9, 1]]) P.paint.push(flank(span(a, b, 4), span(.07, .9, 6), s)); P.black.push(flank(span(.47, .5, 1), span(.07, .9, 6), s, .02));
    for (const [a, b] of win) { P.glass.push(flank(span(a, b, 8), span(.07, .9, 8), s, -.05)); const pt = (u, t) => { const z = lerp(zr(t), zf(t), u), x = gx(t, u); return [s * (x + .02), lerp(base(x, z), RY, t), z]; }; for (const l of [span(a, b, 6).map(u => pt(u, .07)), span(a, b, 6).map(u => pt(u, .9)), span(.07, .9, 5).map(t => pt(a, t)), span(.07, .9, 5).map(t => pt(b, t))]) P.rubber.push(tube(l, .09, 8, 4)); }
  }
  const screen = (vs, ts, f, push = 0) => grid(vs.length, ts.length, (i, j) => { const v = vs[i], t = ts[j], q = 1 - v * v, x = v * gx(t, f ? 1 : 0), z = f ? zf(t) + 1.1 * q : zr(t) - 1.1 * q; return [x, lerp(base(x, z), RY + .7 * q, t) + push, z + (f ? push : -push)]; }, !f);
  for (const f of [true, false]) { P.glass.push(screen(span(-.9, .9, 14), span(.05, .92, 8), f, -.03)); P.black.push(screen(span(-1, 1, 14), span(0, .05, 1), f)); P.paint.push(screen(span(-1, 1, 14), span(.92, 1, 2), f)); for (const [a, b] of [[-1, -.9], [.9, 1]]) P.paint.push(screen(span(a, b, 2), span(.05, .92, 8), f)); }
  P.paint.push(grid(15, 13, (i, j) => { const u = i / 14, v = j / 6 - 1, q = 1 - v * v; return [v * gx(1, u), RY + q * .7 + q * .25 * (1 - Math.pow(2 * u - 1, 2)), lerp(zr(1), zf(1), u) + q * 1.1 * (Math.pow(u, 4) - Math.pow(1 - u, 4))]; }, false));
  // cabin: floor, seats, wheel, driver
  P.black.push(at(box(14, .4, 19), 0, 10.05, -2.2), at(box(13.8, .5, 6, .2), 0, 10, 6.2), at(box(13.2, 1, 2.6, .5), 0, 10.6, 5.2)); for (const x of [-3.3, 3.3]) P.seat.push(at(box(4.6, 3.8, 1.3, .5), x, 11.6, -1.4, -.18), at(box(2.2, 1.2, .8, .35), x, 13.5, -1.75, -.15)); P.seat.push(at(box(12.4, 3.2, 1.6, .5), 0, 11.4, -8.4, -.25)); P.rubber.push(at(new THREE.TorusGeometry(1.45, .16, 8, 24), 3.3, 11.6, 4, -.5));
  // someone at the wheel: coat, arms, head and a knitted hat; you only see them from below and through glass
  { const X = 3.3, rnd = (r, x, y, z, sc) => at(new THREE.SphereGeometry(r, r > .5 ? 12 : 6, r > .5 ? 8 : 5), x, y, z, 0, 0, 0, sc); P.seat.push(rnd(1, X, 11.5, .1, [1.75, 2.1, .95]), rnd(1, X, 12.5, .1, [1.9, .85, .85])); for (const s of [-1, 1]) P.seat.push(tube([[X + s * 1.65, 12.5, .1], [X + s * 2, 11.2, 1.2], [X + s * 1.3, 11.6, 3.2]], .42, 10, 8)); P.skin.push(rnd(.78, X, 14, .45, [.88, 1.1, 1]), rnd(.14, X, 13.95, 1.28, [1, 1.3, 1]), at(new THREE.CylinderGeometry(.42, .5, .9, 12), X, 13.1, .2)); for (const s of [-1, 1]) P.skin.push(rnd(.26, X + s * 1.2, 11.7, 3.45), rnd(.16, X + s * .72, 14, .4)); P.black.push(at(new THREE.SphereGeometry(.84, 18, 10, 0, 7, 0, 1.45), X, 14.15, .36, -.15)); }
  // panel gaps, trim, handles
  const edge = (z, a, b) => tube([a, ...T.map(t => lerp(SILL, shoulder(z), t)).filter(y => y > a + .1 && y < b - .1), b].map(y => [side(z, y) + .01, y, z]), .065, 28, 4); for (const g of [edge(7.6, 3.1, 9), edge(-1.2, 3.1, 9), edge(-8.2, 7.2, 9)]) P.rubber.push(g, g.clone().scale(-1, 1, 1));
  for (const s of [-1, 1]) {
    P.rubber.push(tube(span(-7.9, 7.9, 12).map(z => [s * (side(z, 3.1) + .01), 3.1, z]), .055, 16, 4)); P.black.push(tube(span(-6.1, 6.3, 20).map(z => [s * (side(z, 5.4) + .02), 5.4, z]), .18, 24, 6));
    P.rubber.push(tube(span(8.2, 19.2, 10).map(z => [s * Math.min(6.7, half(z) * .84), deck(Math.min(6.7, half(z) * .84), z) + .01, z]), .055, 20, 4)); for (const z of [1.1, -6.4]) P.chrome.push(at(box(.4, .42, 2.1, .18), s * (side(z, 8.1) + .16), 8.1, z));
    P.paint.push(at(new THREE.SphereGeometry(1, 16, 12), s * 8.55, 10.5, 6.7, 0, 0, 0, [1.15, .78, .6])); P.chrome.push(at(new THREE.CircleGeometry(1, 20), s * 8.6, 10.5, 6.1, 0, Math.PI, 0, [.95, .62, 1])); P.black.push(at(box(1.4, .35, .5, .1), s * 7.6, 10, 6.8));
    for (const w of [WZ, -WZ]) { P.under.push(at(new THREE.CylinderGeometry(ARCH, ARCH, 3.6, 24, 1, true, 0, Math.PI), s * 6.5, WR, w, 0, 0, Math.PI / 2)); P.black.push(tube(span(0, Math.PI, 16).map(a => { const z = w - ARCH * Math.cos(a), y = WR + ARCH * Math.sin(a); return [s * (side(z, Math.max(y, SILL)) - .02), y, z]; }), .1, 24, 5)); }
  }
  P.rubber.push(tube(span(-6.7, 6.7, 10).map(x => [x, deck(x, 19.1) + .01, 19.2 - Math.abs(x) * .02]), .055, 16, 4), tube(span(-6.6, 6.6, 10).map(x => [x, deck(x, -13.6) + .01, -13.6]), .055, 16, 4)); for (const s of [-1, 1]) P.rubber.push(tube([[s * 1, 10.1, 9.6], [s * 1 + 2.6, 10.9, 8.9], [s * 1 + 4.6, 11.4, 8]], .07, 8, 5));
  // bright trim round the side glass, and wipers, aerial, fuel flap and washer jets
  for (const s of [-1, 1]) { const pt = (u, t) => { const z = lerp(zr(t), zf(t), u), x = gx(t, u); return [s * (x + .05), lerp(base(x, z), RY, t), z]; }; P.chrome.push(tube(span(.13, .92, 14).map(u => pt(u, .045)), .1, 28, 5)); }
  P.rubber.push(tube(span(0, Math.PI * 2, 16).map(a => { const z = -14.2 + Math.cos(a) * .95, y = 8.9 + Math.sin(a) * .75; return [side(z, y) + .005, y, z]; }), .045, 30, 4)); P.black.push(at(new THREE.ConeGeometry(.28, 1.3, 10), 0, RY + 1.3, -6.6, -.7));
  // bumpers: one moulding from arch to arch, with a lower intake and a splitter
  const arc = span(-1, 1, 72), lampU = [.47, .9];
  for (const f of [true, false]) {
    const top = f ? 5.46 : 5.56, SEC = [[-.5, 2.35], [.05, 2.3], [.3, 2.5], [.34, 2.9], [.37, 3.1], [.38, 3.7], [.5, 3.86], [.53, 4.6], [.5, top - .32], [.38, top - .07], [-.05, top]], q = (u, k) => [SEC[k][0] * lerp(.5, 1, smooth(1, .93, Math.abs(u))), SEC[k][1]];
    P.paint.push(crease(swept(arc, 11, q, f))); P.black.push(swept(arc, 4, (u, k) => { const a = q(u, k); return [a[0] + .025, a[1] - .01]; }, f)); for (const s of [-1, 1]) P.black.push(at(box(3, 3.6, .2, .08), s * 6.5, 3.9, (f ? 1 : -1) * 17.35));
    if (f) { P.black.push(swept(span(-.52, .52, 30), 4, (u, k) => [.4, lerp(2.9, 3.78, k / 3)], f)); for (let i = 0; i < 3; i++) P.rubber.push(tube(span(-.52, .52, 20).map(u => on(u, 3.02 + i * .3, .43, f).slice(0, 3)), .06, 24, 4)); }
    const pl = f ? 4.7 : 6.75; P.black.push(at(box(4.5, 2.3, .22, .08), 0, pl, (f ? 1 : -1) * (HL + (f ? .68 : .12)))); P.rubber.push(tube(span(-.97, .97, 40).map(u => on(u, f ? 5.5 : 5.72, .0, f).slice(0, 3)), .07, 70, 4));
  }
  // grille: a deep black opening, bars and a bright frame
  const gr = (u, t) => { const k = .36 - .03 * t; return on(u * k, lerp(5.75, 7.35, t), 0, true); }; P.black.push(swept(span(-.36, .36, 20), 5, (u, k) => [.02, lerp(5.72, 7.3, k / 4)], true)); for (let i = 0; i < 7; i++) P.chrome.push(tube(span(-.345, .345, 14).map(u => on(u, 5.92 + i * .2, .1, true).slice(0, 3)), .045, 12, 4)); P.chrome.push(tube([...span(-1, 1, 12).map(u => gr(u, 0)), ...span(1, -1, 12).map(u => gr(u, 1)), gr(-1, 0)].map(([x, y, z]) => [x, y, z + .1]), .1, 48, 5)); P.chrome.push(at(new THREE.TorusGeometry(.5, .09, 8, 24), 0, 6.53, HL + .24), at(new THREE.CylinderGeometry(.44, .44, .1, 24), 0, 6.53, HL + .2, Math.PI / 2));
  // lamps: a dark housing let into the wing, bowls and bulbs inside, and a clear lens over it that follows the body
  for (const s of [-1, 1]) for (const f of [true, false]) {
    const us = span(s * lampU[0], s * lampU[1], 18), t0 = u => (Math.abs(u) - lampU[0]) / (lampU[1] - lampU[0]), lo = u => f ? lerp(5.95, 6.35, t0(u)) : lerp(6.2, 6.5, t0(u)), hi = u => f ? lerp(7.25, 7.75, Math.pow(t0(u), .8)) : lerp(7.9, 8.15, t0(u)), skin = (o, n = 7) => swept(us, n, (u, k) => { const v = k / (n - 1), e = Math.min(1, 6 * Math.min(v, 1 - v), 9 * Math.min(t0(u), 1 - t0(u))); return [.02 + o * Math.sqrt(Math.max(0, e)), lerp(lo(u), hi(u), v)]; }, f, s < 0);
    const rim = tube([...us.map(u => on(u, lo(u), .03, f)), ...us.slice().reverse().map(u => on(u, hi(u), .03, f)), on(us[0], lo(us[0]), .03, f)].map(p => p.slice(0, 3)), .065, 90, 5), lamp = (g, k, v, o, into) => { const u = s * lerp(lampU[0], lampU[1], k), [x, y, z, a] = on(u, lerp(lo(u), hi(u), v), o, f); into.push(at(g, x, y, z, 0, a)); }; P.black.push(rim);
    if (f) { P.black.push(skin(.05)); P.glass.push(skin(.3)); for (const k of [.2, .46]) { lamp(new THREE.SphereGeometry(.62, 16, 8).scale(1, 1, .28), k, .5, .06, P.chrome); lamp(new THREE.TorusGeometry(.6, .05, 5, 20), k, .5, .2, P.chrome); lamp(new THREE.SphereGeometry(k < .3 ? .47 : .4, 14, 7).scale(1, 1, .3), k, .5, .16, P.lamp); } lamp(box(1.5, .62, .2, .1), .78, .52, .1, P.amber); for (let i = 0; i < 4; i++) lamp(box(.07, .6, .22), .7 + i * .055, .52, .12, P.chrome); { const [x, y, z, a] = on(s * .6, 3.55, .42, f); P.chrome.push(at(new THREE.TorusGeometry(.42, .07, 8, 22), x, y, z, 0, a)); P.lamp.push(at(new THREE.SphereGeometry(.38, 14, 8).scale(1, 1, .3), x, y, z, 0, a)); } }
    else { P.red.push(skin(.2)); lamp(box(1.5, .42, .2, .08), .24, .24, .24, P.lamp); lamp(box(1.3, .42, .2, .08), .62, .24, .26, P.amber); for (const v of [.48, .62, .76]) P.black.push(tube(us.slice(1, -1).map(u => on(u, lerp(lo(u), hi(u), v), .2, f).slice(0, 3)), .025, 20, 3)); }
  }
  // the underside
  P.under.push(at(box(12.4, .5, 37, .2), 0, 2.95, 0), at(box(5, 1.1, 7, .4), 0, 2.55, 12), at(box(4.2, 1, 6, .4), -3, 2.5, -15.5)); for (const z of [WZ, -WZ]) P.under.push(at(new THREE.CylinderGeometry(.42, .42, 11.5, 10), 0, WR - .5, z, 0, 0, Math.PI / 2)); P.chrome.push(tube([[1, 2.45, 10], [1.4, 2.35, 0], [-1.6, 2.35, -8], [-3, 2.4, -13]], .34, 30, 8), at(new THREE.CylinderGeometry(.42, .42, 3, 14, 1, true), -4.4, 2.75, -20, Math.PI / 2)); for (const x of [-4, 4]) P.under.push(at(box(.7, .5, 30, .1), x, 2.65, 0));
  const out = {}; for (const k in P) if (P[k].length) {
    const g = out[k] = mergeGeometries(P[k].map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; })), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const d = smooth(6.2, 2.6, p.getY(i)) * .62; c[i * 3] = 1 - d * .82; c[i * 3 + 1] = 1 - d * .86; c[i * 3 + 2] = 1 - d * .9; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); out[k] = weld(g); // road salt and grime, thickest low down
  }
  return out;
}
function wheelShape() {
  const R = WR, prof = [[2.35, -1.05], [2.6, -1.22], [3.05, -1.3], [3.42, -1.2], [3.56, -1.02], [R, -.8], [R, -.5], [R - .13, -.46], [R - .13, -.36], [R, -.32], [R, -.06], [R - .13, -.04], [R - .13, .04], [R, .06], [R, .32], [R - .13, .36], [R - .13, .46], [R, .5], [R, .8], [3.56, 1.02], [3.42, 1.2], [3.05, 1.3], [2.6, 1.22], [2.35, 1.05]];
  const lathe = (p, n = 32) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n).rotateZ(-Math.PI / 2), tyre = [lathe(prof)];
  for (let i = 0; i < 40; i++) for (const s of [-1, 1]) tyre.push(at(new THREE.BoxGeometry(.3, .1, .16), s * .95, R - .06, 0).rotateX(i / 44 * Math.PI * 2)); // shoulder blocks
  tyre.push(new THREE.TorusGeometry(3.14, .04, 3, 36).rotateY(Math.PI / 2).translate(1.3, 0, 0)); // a moulded ring on the sidewall
  const rim = [lathe([[2.38, -1.02], [2.5, -1.14], [2.38, -1.2], [2.24, -.98], [2.12, 0], [2.24, .98], [2.38, 1.2], [2.5, 1.14], [2.38, 1.02]], 40)]; // the alloys: ten dished spokes that widen at both ends, a hub, cap and nuts
  const spoke = (s, a) => grid(9, 5, (i, j) => { const t = i / 8, r = lerp(.42, 2.28, t), w = .17 + .16 * Math.pow(Math.abs(t - .5) * 2, 2), v = (j - 2) / 2, x = s * (lerp(.98, .8, 1 - Math.abs(t * 2 - .7)) + .09 * (1 - v * v) - .22 * (Math.abs(v) > .9 ? 1 : 0)), A = a + v * w / r * (1 + .15 * t); return [x, Math.cos(A) * r, Math.sin(A) * r]; }, s > 0); { const s = 1; for (let i = 0; i < 10; i++) rim.push(spoke(s, i * Math.PI / 5 + (i % 2 ? -.09 : .09))); rim.push(new THREE.LatheGeometry([[.78, .6], [.76, .9], [.6, 1], [.36, 1.02], [.34, 1.1], [.26, 1.16], [0, 1.18]].map(q => new THREE.Vector2(...q)), 28).rotateZ(-s * Math.PI / 2)); for (let i = 0; i < 5; i++) rim.push(new THREE.CylinderGeometry(.075, .075, .14, 6).rotateZ(Math.PI / 2).translate(s * 1.02, .5, 0).rotateX(i * Math.PI * .4 + .3)); rim.push(new THREE.CylinderGeometry(.05, .05, .4, 6).translate(s * 1.1, 2.2, 0).rotateX(1)); }
  const disc = [new THREE.CylinderGeometry(1.85, 1.85, .16, 32).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(2.15, 2.15, .1, 32).rotateZ(Math.PI / 2).translate(0, 0, 0)], m = a => { const g = mergeGeometries(a.map(x => { const n = x.index ? x.toNonIndexed() : x; n.deleteAttribute('uv'); return n; })); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return weld(g); };
  return { rubber: m(tyre), alloy: m(rim), under: m(disc) };
}
// lettering that follows the curve of the door
// It sits on the lower door, where a mouse can read it: higher up, the crease hides half of every letter from below. Its rows are the rows of the body panel.
const decal = s => { const us = Array.from({ length: 13 }, (_, i) => i / 12), ts = [.1, .2, .28, .36, .4], g = grid(13, ts.length, (i, j) => { const z = 3.2 - s * (us[i] - .5) * 6.2, y = lerp(SILL, shoulder(z), ts[j]); return [s * (side(z, y) + .03), y, z]; }, false); g.setAttribute('uv', new THREE.Float32BufferAttribute(us.flatMap(u => ts.flatMap(t => [u, (t - .1) / .3])), 2)); return trueSide(g, s); };
let M; export const carEnv = { tex: null }; // what the paint reflects, set once by main.js
const mats = () => {
  const s = (c, r, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true, envMap: carEnv.tex, envMapIntensity: .5, ...o }), dirt = m => wear(m, { local: true, amt: .6, bump: .006, freq: 1.4 });
  return {
    glass: s('#0a1012', .03, 0, { transparent: true, opacity: .3, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }), black: dirt(s('#16171a', .62)), rubber: dirt(s('#121214', .88)), chrome: dirt(s('#c3c7cc', .22, .95)), alloy: wear(s('#c4c8cc', .34, .55, { envMapIntensity: 1.3, side: THREE.DoubleSide }), { local: true, amt: .4, bump: .004, freq: 1.4 }), seat: dirt(s('#39332d', .9)), skin: s('#b98a6c', .6, 0, { emissive: '#1a0e08' }), under: dirt(s('#1d1a18', .9, .2, { side: THREE.DoubleSide })),
    lamp: new THREE.MeshBasicMaterial({ color: '#fff3d6' }), lampOff: s('#cfd6da', .08, .2), red: new THREE.MeshBasicMaterial({ color: '#f0261a' }), redOff: s('#6e0f0c', .12), amber: s('#c8641a', .2),
    plate: new THREE.MeshStandardMaterial({ roughness: .5, map: canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#e9e4d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d2c5c'; g.fillRect(0, 0, w, 24); g.fillRect(0, h - 18, w, 18); g.font = '700 66px sans-serif'; g.textAlign = 'center'; g.fillText('PIP 4B7', w / 2, 88); }, false) }),
    sign: new THREE.MeshBasicMaterial({ map: canvasTex(256, 80, (g, w, h) => { g.fillStyle = '#ffefb4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1712'; g.font = '700 62px sans-serif'; g.textAlign = 'center'; g.fillText('4B27', w / 2, 62); }, false) }),
    door: new THREE.MeshStandardMaterial({ transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: canvasTex(512, 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#15130f'; g.font = '700 96px sans-serif'; g.textAlign = 'center'; g.fillText('NYC TAXI', w / 2, 90); g.font = '600 32px sans-serif'; g.fillText('$3.00 initial fare', w / 2, 140); }, false) }),
  };
};
export function car({ c = '#f2b91e', taxi = false, on = false } = {}) {
  parts ||= shape(); wheelParts ||= wheelShape(); M ||= mats(); const g = new THREE.Group();
  const paint = wear(new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, roughness: .38, metalness: .35, clearcoat: 1, clearcoatRoughness: .05, envMap: carEnv.tex, envMapIntensity: 1.15, side: THREE.DoubleSide }), { local: true, amt: .35, bump: .0015, freq: .8 });
  const mesh = (geo, m, p = g) => { const o = new THREE.Mesh(geo, m); o.userData.keep = true; o.castShadow = m === paint || m === M.black || m === M.under || p !== g && m === M.rubber; /* lamps, trim and the cabin lie inside the shadow of these */ o.receiveShadow = true; p.add(o); return o; };
  for (const k in parts) mesh(parts[k], k === 'paint' ? paint : !on && M[k + 'Off'] || M[k]);
  const wheels = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const w = new THREE.Group(); w.position.set(sx * WX, WR, sz * WZ); for (const k in wheelParts) mesh(wheelParts[k], M[k], w).rotation.y = sx > 0 ? 0 : Math.PI; g.add(w); return w; });
  const flat = (w, h, m, x, y, z, ry) => { const p = new THREE.Mesh(M['g' + w] ||= new THREE.PlaneGeometry(w, h), m); m.userData.shared = p.userData.keep = true; p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; g.add(p); };
  flat(3.8, 1.8, M.plate, 0, 4.7, HL + .8, 0); flat(3.8, 1.8, M.plate, 0, 6.75, -HL - .24, Math.PI);
  if (taxi) { mesh(M.box ||= box(4.6, 1.5, 1.3, .3), paint).position.set(0, 16.2, -1.5); for (const s of [-1, 1]) { flat(4, 1.25, M.sign, 0, 16.2, -1.5 + s * .68, s > 0 ? 0 : Math.PI); mesh(M['decal' + s] ||= decal(s), M.door).castShadow = false; } }
  if (on) for (const s of [-1, 1]) { const h = halo('#ffedc0', 7, .5); h.position.set(s * 5.4, 6.7, 21.9); const r = halo('#ff2a1c', 5, .45); r.position.set(s * 6.1, 7.2, -21.5); g.add(h, r); }
  g.userData = { wheels, roll(d) { wheels.forEach(w => w.rotation.x += d / WR); } }; return g;
}
