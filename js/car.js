// A three-box saloon built from curves: painted shell with real wheel arches, glasshouse, cabin, lights, wheels and the greasy side a mouse sees.
import { THREE, RoundedBoxGeometry, canvasTex, halo, lerp, clamp } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wear } from './look.js';

const HL = 20.6, HW = 8.45, SILL = 2.7, WR = 3.6, ARCH = 4.25, WZ = 13, WX = 7.05; // half length and width, sill height, wheel radius, arch radius, wheel positions
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const table = (T, z) => { let i = 0; while (i < T.length - 2 && z > T[i + 1][0]) i++; return lerp(T[i][1], T[i + 1][1], smooth(T[i][0], T[i + 1][0], z)); };
const TOP = [[-20.6, 8.7], [-19, 9.9], [-12, 10.2], [-6, 9.75], [8, 9.75], [17, 8.6], [19.6, 7.9], [20.6, 7.1]];
const half = z => HW * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / HL, 14)), .3), top = z => table(TOP, z), shoulder = z => top(z) - .75;
const PROF = [[0, .93], [.12, .965], [.45, .995], [.62, 1], [.7, .985], [1, .95]], prof = t => { let i = 0; while (i < PROF.length - 2 && t > PROF[i + 1][0]) i++; const [a, b] = [PROF[i], PROF[i + 1]]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); };
const side = (z, y) => half(z) * prof((y - SILL) / (shoulder(z) - SILL)); // x of the flank
const endZ = (x, y = 6) => HL * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / HW / prof((y - SILL) / 5), 1 / .3)), 1 / 14); // z of the nose at x
const deck = (x, z) => { const q = Math.abs(x) / Math.max(half(z), .01); return top(z) + .28 * (1 - q * q) - .1; };

function grid(nu, nv, at, flip) {
  const p = [], ix = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) p.push(...at(i, j));
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + 1, c = a + nv, d = c + 1; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, s) => { if (s) g.scale(...s); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const tube = (pts, r, seg = 24, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, rs);
const box = (w, h, d, r = .1) => new RoundedBoxGeometry(w, h, d, r > .25 ? 2 : 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

let parts, wheelParts;
function shape() {
  const P = { paint: [], glass: [], black: [], rubber: [], chrome: [], seat: [], lamp: [], red: [], amber: [], under: [] };
  // stations along the car, dense at both ends and exactly on the arch edges
  const zs = new Set([0, 3, 6, 8, -3, -6, -8]); for (let i = 0; i <= 12; i++) { const e = HL * (1 - Math.pow(i / 12, 2.4) * .2); zs.add(e); zs.add(-e); }
  for (const w of [WZ, -WZ]) for (let i = 0; i <= 18; i++) zs.add(w - ARCH * Math.cos(i / 18 * Math.PI));
  const Z = [...zs].sort((a, b) => a - b), T = [0, .06, .14, .3, .45, .62, .7, .85, 1], floor = z => { const d = Math.min(Math.abs(z - WZ), Math.abs(z + WZ)); return d < ARCH - 1e-6 ? Math.max(SILL, WR + Math.sqrt(ARCH * ARCH - d * d)) : SILL + 1.1 * smooth(17.5, 20.6, Math.abs(z)); };
  for (const s of [-1, 1]) P.paint.push(grid(Z.length, T.length + 8, (i, j) => {
    const z = Z[i], b = floor(z), sh = Math.max(shoulder(z), b + .3); if (j < T.length) { const y = lerp(b, sh, T[j]); return [s * side(z, y), y, z]; }
    if (j < T.length + 3) { const a = (j - T.length + 1) / 3 * Math.PI / 2, x0 = side(z, sh), x1 = x0 * .9; return [s * lerp(x1, x0, Math.cos(a)), lerp(sh, deck(x1, z), Math.sin(a)), z]; }
    const x = side(z, sh) * .9 * (1 - (j - T.length - 2) / 5); return [s * x, deck(x, z), z];
  }, s < 0));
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
  // panel gaps, trim, handles
  const edge = (z, a, b) => tube(span(a, b, 8).map(y => [side(z, y) + .005, y, z]), .055, 12, 4); for (const g of [edge(7.6, 3.1, 9), edge(-1.2, 3.1, 9), edge(-8.2, 7.2, 9)]) P.rubber.push(g, g.clone().scale(-1, 1, 1));
  for (const s of [-1, 1]) {
    P.rubber.push(tube(span(-7.9, 7.9, 12).map(z => [s * (side(z, 3.1) + .01), 3.1, z]), .055, 16, 4)); P.black.push(tube(span(-8.2, 8.2, 12).map(z => [s * (side(z, 5.4) - .02), 5.4, z]), .22, 20, 6).scale(1, 1, 1));
    P.rubber.push(tube(span(8.2, 19.2, 10).map(z => [s * Math.min(6.7, half(z) * .84), deck(Math.min(6.7, half(z) * .84), z) + .01, z]), .055, 20, 4)); for (const z of [1.1, -6.4]) P.chrome.push(at(box(.4, .42, 2.1, .18), s * (side(z, 8.1) + .16), 8.1, z));
    P.paint.push(at(new THREE.SphereGeometry(1, 16, 12), s * 8.55, 10.5, 6.7, 0, 0, 0, [1.15, .78, .6])); P.chrome.push(at(new THREE.CircleGeometry(1, 20), s * 8.6, 10.5, 6.1, 0, Math.PI, 0, [.95, .62, 1])); P.black.push(at(box(1.4, .35, .5, .1), s * 7.6, 10, 6.8));
    for (const w of [WZ, -WZ]) { P.under.push(at(new THREE.CylinderGeometry(ARCH, ARCH, 3.6, 24, 1, true, 0, Math.PI), s * 6.5, WR, w, 0, 0, Math.PI / 2)); P.black.push(tube(span(0, Math.PI, 16).map(a => { const z = w - ARCH * Math.cos(a), y = WR + ARCH * Math.sin(a); return [s * (side(z, Math.max(y, SILL)) - .02), y, z]; }), .17, 18, 5)); }
  }
  P.rubber.push(tube(span(-6.7, 6.7, 10).map(x => [x, deck(x, 19.1) + .01, 19.2 - Math.abs(x) * .02]), .055, 16, 4), tube(span(-6.6, 6.6, 10).map(x => [x, deck(x, -13.6) + .01, -13.6]), .055, 16, 4)); for (const s of [-1, 1]) P.rubber.push(tube([[s * 1, 10.1, 9.6], [s * 1 + 2.6, 10.9, 8.9], [s * 1 + 4.6, 11.4, 8]], .07, 8, 5));
  // nose and tail
  const bow = (y, x1, f, o) => span(-x1, x1, 16).map(x => [x, y, (f ? 1 : -1) * (endZ(x, y) + o)]);
  for (const f of [1, 0]) { P.black.push(tube(bow(4.4, 7.7, f, -.12), .5, 32, 8), tube(bow(3.5, 7.5, f, -.35), .42, 32, 8)); const k = f ? 1 : -1; P.chrome.push(at(box(4.1, 2, .1, .05), 0, f ? 4.6 : 6.6, k * (HL + .32))); }
  P.black.push(at(box(8.6, 1.9, .5, .3), 0, 6.3, HL - .12)); for (let i = 0; i < 5; i++) P.chrome.push(at(new THREE.BoxGeometry(8.3, .14, .14), 0, 5.6 + i * .36, HL + .15)); P.chrome.push(at(new THREE.TorusGeometry(.55, .1, 8, 24), 0, 6.3, HL + .25)); P.chrome.push(tube([[-4.4, 5.3, HL + .05], [-4.4, 7.3, HL + .02], [4.4, 7.3, HL + .02], [4.4, 5.3, HL + .05], [-4.4, 5.3, HL + .05]].map(p => p), .08, 36, 4));
  for (const s of [-1, 1]) {
    const x = 6.15, z = endZ(x, 6.5); P.black.push(at(new THREE.SphereGeometry(1, 20, 14), s * x, 6.55, z - .42, 0, s * .32, 0, [1.65, .95, .8])); P.chrome.push(at(new THREE.TorusGeometry(.62, .1, 8, 22), s * (x - .35), 6.6, z + .36, 0, s * .2)); P.lamp.push(at(new THREE.SphereGeometry(.56, 18, 12), s * (x - .35), 6.6, z + .2, 0, s * .2, 0, [1, 1, .5])); P.amber.push(at(new THREE.SphereGeometry(.4, 12, 8), s * (x + .85), 6.5, z - .05, 0, 0, 0, [.8, .9, .5])); P.lamp.push(at(new THREE.SphereGeometry(.36, 12, 8), s * 5.4, 4.1, endZ(5.4, 4) + .3, 0, 0, 0, [1, 1, .4]));
    P.black.push(at(new THREE.SphereGeometry(1, 20, 14), s * x, 7.6, -z + .5, 0, -s * .32, 0, [1.7, 1.05, .8])); P.red.push(at(new THREE.SphereGeometry(1, 20, 14), s * x, 7.75, -z + .36, 0, -s * .32, 0, [1.5, .6, .8])); P.lamp.push(at(new THREE.SphereGeometry(.4, 12, 8), s * (x - .5), 6.95, -z - .1, 0, 0, 0, [1.2, .5, .5]));
  }
  // the underside
  P.under.push(at(box(12.4, .5, 37, .2), 0, 2.95, 0), at(box(5, 1.1, 7, .4), 0, 2.55, 12), at(box(4.2, 1, 6, .4), -3, 2.5, -15.5)); for (const z of [WZ, -WZ]) P.under.push(at(new THREE.CylinderGeometry(.42, .42, 11.5, 10), 0, WR - .5, z, 0, 0, Math.PI / 2)); P.chrome.push(tube([[1, 2.45, 10], [1.4, 2.35, 0], [-1.6, 2.35, -8], [-3, 2.4, -13]], .34, 30, 8), at(new THREE.CylinderGeometry(.42, .42, 3, 14, 1, true), -4.4, 2.75, -20, Math.PI / 2)); for (const x of [-4, 4]) P.under.push(at(box(.7, .5, 30, .1), x, 2.65, 0));
  const out = {}; for (const k in P) if (P[k].length) {
    const g = out[k] = mergeGeometries(P[k].map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; })), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const d = smooth(6.2, 2.6, p.getY(i)) * .62; c[i * 3] = 1 - d * .82; c[i * 3 + 1] = 1 - d * .86; c[i * 3 + 2] = 1 - d * .9; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); // road salt and grime, thickest low down
  }
  return out;
}
function wheelShape() {
  const R = WR, prof = [[2.35, -1.05], [2.6, -1.22], [3.05, -1.3], [3.42, -1.2], [3.56, -1.02], [R, -.8], [R, -.5], [R - .13, -.46], [R - .13, -.36], [R, -.32], [R, -.06], [R - .13, -.04], [R - .13, .04], [R, .06], [R, .32], [R - .13, .36], [R - .13, .46], [R, .5], [R, .8], [3.56, 1.02], [3.42, 1.2], [3.05, 1.3], [2.6, 1.22], [2.35, 1.05]];
  const lathe = (p, n = 32) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n).rotateZ(-Math.PI / 2), tyre = [lathe(prof)];
  for (let i = 0; i < 40; i++) for (const s of [-1, 1]) tyre.push(at(new THREE.BoxGeometry(.3, .1, .16), s * .95, R - .06, 0).rotateX(i / 44 * Math.PI * 2)); // shoulder blocks
  const rim = [lathe([[2.38, -1.02], [2.5, -1.14], [2.38, -1.16], [2.2, -.9], [2.12, 0], [2.2, .9], [2.38, 1.16], [2.5, 1.14], [2.38, 1.02]])]; for (const s of [-1, 1]) { rim.push(at(new THREE.SphereGeometry(.5, 16, 8), s * .72, 0, 0, 0, 0, 0, [.35, 1, 1])); for (let i = 0; i < 5; i++) for (const o of [-.17, .17]) rim.push(at(new THREE.BoxGeometry(.3, 1.9, .3), s * .72, 1.28, 0, 0, 0, -s * .08).rotateX(i * Math.PI * .4 + o)); for (let i = 0; i < 5; i++) rim.push(at(new THREE.CylinderGeometry(.09, .09, .2, 6), s * .82, .72, 0, 0, 0, Math.PI / 2).rotateX(i * Math.PI * .4 + .6)); }
  const disc = [new THREE.CylinderGeometry(1.75, 1.75, .16, 28).rotateZ(Math.PI / 2)], m = a => { const g = mergeGeometries(a.map(x => { const n = x.index ? x.toNonIndexed() : x; n.deleteAttribute('uv'); return n; })); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  return { rubber: m(tyre), chrome: m(rim), under: m(disc) };
}
let M; export const carEnv = { tex: null }; // what the paint reflects, set once by main.js
const mats = () => {
  const s = (c, r, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true, envMap: carEnv.tex, envMapIntensity: .5, ...o }), dirt = m => wear(m, { local: true, amt: .6, bump: .006, freq: 1.4 });
  return {
    glass: s('#0c1216', .04, 0, { transparent: true, opacity: .62, envMapIntensity: 1.1, side: THREE.DoubleSide, depthWrite: false }), black: dirt(s('#16171a', .62)), rubber: dirt(s('#121214', .88)), chrome: dirt(s('#c3c7cc', .22, .95)), seat: dirt(s('#2a2724', .9)), under: dirt(s('#1d1a18', .9, .2, { side: THREE.DoubleSide })),
    lamp: new THREE.MeshBasicMaterial({ color: '#fff3d6' }), lampOff: s('#cfd6da', .08, .2), red: new THREE.MeshBasicMaterial({ color: '#f0261a' }), redOff: s('#6e0f0c', .12), amber: s('#c8641a', .2),
    plate: new THREE.MeshStandardMaterial({ roughness: .5, map: canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#e9e4d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d2c5c'; g.fillRect(0, 0, w, 24); g.fillRect(0, h - 18, w, 18); g.font = '700 66px sans-serif'; g.textAlign = 'center'; g.fillText('PIP 4B7', w / 2, 88); }, false) }),
    sign: new THREE.MeshBasicMaterial({ map: canvasTex(256, 80, (g, w, h) => { g.fillStyle = '#ffefb4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1712'; g.font = '700 62px sans-serif'; g.textAlign = 'center'; g.fillText('4B27', w / 2, 62); }, false) }),
    door: new THREE.MeshStandardMaterial({ transparent: true, roughness: .4, map: canvasTex(512, 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#15130f'; g.font = '700 96px sans-serif'; g.textAlign = 'center'; g.fillText('NYC TAXI', w / 2, 90); g.font = '600 32px sans-serif'; g.fillText('$3.00 initial fare', w / 2, 140); }, false) }),
  };
};
export function car({ c = '#f2b91e', taxi = false, on = false } = {}) {
  parts ||= shape(); wheelParts ||= wheelShape(); M ||= mats(); const g = new THREE.Group();
  const paint = wear(new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, roughness: .42, metalness: .25, clearcoat: .9, clearcoatRoughness: .12, envMap: carEnv.tex, envMapIntensity: .75, side: THREE.DoubleSide }), { local: true, amt: .35, bump: .0015, freq: .8 });
  const mesh = (geo, m, p = g) => { const o = new THREE.Mesh(geo, m); o.userData.keep = true; o.castShadow = m !== M.glass; o.receiveShadow = true; p.add(o); return o; };
  for (const k in parts) mesh(parts[k], k === 'paint' ? paint : !on && M[k + 'Off'] || M[k]);
  const wheels = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const w = new THREE.Group(); w.position.set(sx * WX, WR, sz * WZ); for (const k in wheelParts) mesh(wheelParts[k], M[k], w); g.add(w); return w; });
  const flat = (w, h, m, x, y, z, ry) => { const p = new THREE.Mesh(M['g' + w] ||= new THREE.PlaneGeometry(w, h), m); m.userData.shared = p.userData.keep = true; p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; g.add(p); };
  flat(3.8, 1.8, M.plate, 0, 4.6, HL + .4, 0); flat(3.8, 1.8, M.plate, 0, 6.6, -HL - .4, Math.PI);
  if (taxi) { mesh(M.box ||= box(4.6, 1.5, 1.3, .3), paint).position.set(0, 16.2, -1.5); for (const s of [-1, 1]) { flat(4, 1.25, M.sign, 0, 16.2, -1.5 + s * .68, s > 0 ? 0 : Math.PI); flat(6.2, 1.94, M.door, s * (side(3, 6.9) + .06), 7, 3.2, s * Math.PI / 2); } }
  if (on) for (const s of [-1, 1]) { const h = halo('#ffedc0', 11, .6); h.position.set(s * 5.8, 6.6, 21.3); const r = halo('#ff2a1c', 6, .5); r.position.set(s * 6.1, 7.7, -21); g.add(h, r); }
  g.userData = { wheels, roll(d) { wheels.forEach(w => w.rotation.x += d / WR); } }; return g;
}
