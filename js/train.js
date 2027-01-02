// The subway train: three stainless-steel cars with real window openings, a lit interior, people on board and running gear underneath.
// Lengths run along x. y = 0 is the track bed, so the platform is at y = 12.4 and the car floor is level with it.
import { THREE, RoundedBoxGeometry, canvasTex, halo, lerp } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wear } from './look.js';
import { human } from './assets.js';
import { coarser } from './visible.js';

const PI = Math.PI, L = 50, W = 12.3, Y0 = 11, FLOOR = 12.6, LINE = 13.1, SILL = 19.4, HEAD = 31, SPRING = 34.9, RISE = 4.2; // half length and width; heights of the skirt, floor, ribs, window and roof
const DOORS = [-32, 0, 32], DW = 6, DTOP = 34.2, WINDOWS = [[-46, -40.4], [-24.4, -16.5], [-15.5, -7.6], [7.6, 15.5], [16.5, 24.4], [40.4, 46]];
export const PITCH = 103.6, HALF = PITCH + L; // from one car to the next, half the whole train
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), join = (...l) => [...new Set(l.flat().map(v => +v.toFixed(4)))].sort((a, b) => a - b);
const roofY = z => SPRING + RISE * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(z) / W), 3.4)), 1 / 2.1);

/* ---------- shapes ---------- */
const col = (g, c, f) => { const p = g.attributes.position, n = g.attributes.normal, k = new THREE.Color(c), a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const s = f ? f(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) : 1; a[i * 3] = k.r * s; a[i * 3 + 1] = k.g * s; a[i * 3 + 2] = k.b * s; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const grime = (x, y) => lerp(.5, 1, THREE.MathUtils.smoothstep(y, 10, 21)) * (.97 + .03 * Math.sin(x * 2.3 + Math.sin(x) * 2)); // tunnel dust, thickest low down
// A skin over the grid us x vs, left open wherever hole(u, v) says so.
function sheet(us, vs, map, flip, hole) {
  const p = [], ix = [], n = vs.length; for (const u of us) for (const v of vs) p.push(...map(u, v));
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < n - 1; j++) { if (hole?.((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) continue; const a = i * n + j, b = a + 1, c = a + n, d = c + 1; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const box = (x, y, z, w, h, d, r) => put(r ? new RoundedBoxGeometry(w, h, d, r > .2 ? 2 : 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), x, y, z), rod = (r, h, x, y, z, rx = 0, rz = 0, n = 10) => put(new THREE.CylinderGeometry(r, r, h, n), x, y, z, rx, 0, rz);
const pipe = (pts, r, seg = pts.length * 4, closed = false, n = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', .1), seg, r, n, closed);
const ring = (a, b, c, d, r) => { const o = []; for (const [x, y, t] of [[b - r, d - r, 0], [a + r, d - r, 1], [a + r, c + r, 2], [b - r, c + r, 3]]) for (let i = 0; i <= 4; i++) { const q = (t + i / 4) * PI / 2; o.push([x + Math.cos(q) * r, y + Math.sin(q) * r]); } return o; }; // outline of a round-cornered opening
// What closes an opening: round corners in the skin, a rubber seal, the depth of the wall and the glass. at(u, v, d) is the point d inside the skin.
function glaze(P, [a, b, c, d], at, skin, flip, r = .9, depth = .5) {
  const o = ring(a, b, c, d, r), cs = [[b, d], [a, d], [a, c], [b, c]], p = [], n = o.length, u0 = (a + b) / 2, v0 = (c + d) / 2; for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const q = [cs[k], o[k * 5 + i], o[k * 5 + i + 1]]; for (const j of flip ? [0, 1, 2] : [0, 2, 1]) p.push(...at(...q[j], 0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); P[skin[0]].push(col(g, skin[1], grime));
  
  P.dark.push(col(sheet(span(0, n, n), [0, 1, 2, 3], (i, k) => { const [x, y] = o[i % n], e = Math.hypot(x - u0, y - v0), g = [-.17, -.1, .1, .17][k], [X, Y, Z] = at(x, y, [.02, -.13, -.13, .02][k]), A = at(x, y, 0), C = at(u0, v0, 0), q = g / e; return [X + (A[0] - C[0]) * q, Y + (A[1] - C[1]) * q, Z + (A[2] - C[2]) * q]; }, !flip), '#121314')); P.dark.push(col(sheet(span(0, n, n), [0, 1], (i, t) => at(...o[i % n], t * depth), !flip), '#4a4d50'));
  P.glass.push(sheet(span(a, b, 4), span(c, d, 4), (u, v) => at(u, v, depth * .5), flip));
}

/* ---------- one car ---------- */
function shape() {
  const P = { steel: [], dark: [], glow: [], room: [], glass: [] }, st = '#c9cdd0', steel = (g, c = st, f = grime) => P.steel.push(col(g, c, f)), dark = (g, c = '#17181a', f) => P.dark.push(col(g, c, f)), glow = (g, c) => P.glow.push(col(g, c));
  const inDoor = x => DOORS.some(d => Math.abs(x - d) < DW), inWin = (x, y) => y > SILL && y < HEAD && WINDOWS.some(([a, b]) => x > a && x < b), E = 47.2;
  const ribs = (x, y) => { if (y <= LINE || y >= 18.7) return 0; let k = E - Math.abs(x); for (const d of DOORS) k = Math.min(k, Math.abs(x - d) - DW - .7); return k < .1 ? 0 : .09 * (1 - Math.cos((y - LINE) / .8 * PI * 2)); }; // pressed ribs along the lower wall
  const side = y => W - .9 * Math.pow(Math.max(0, (LINE - y) / (LINE - Y0)), 1.6) - (y > HEAD ? .12 * Math.pow((y - HEAD) / (SPRING - HEAD), 2) : 0);
  const xs = join(-E, E, WINDOWS.flat(), DOORS.flatMap(d => [d - DW, d + DW, d - DW - .75, d + DW + .75, d - DW - .95, d + DW + .95]), -E + .2, E - .2), ys = join(span(Y0, LINE, 5), span(LINE, 18.7, 56), SILL, HEAD, DTOP, span(HEAD, SPRING, 4));
  for (const s of [-1, 1]) {
    const f = s < 0, at = (x, y, d) => [x, y, s * (side(y) + ribs(x, y) - d)];
    steel(sheet(xs, ys, (x, y) => at(x, y, 0), f, (x, y) => inWin(x, y) || inDoor(x) && y > FLOOR && y < DTOP)); for (const [a, b] of WINDOWS) { glaze(P, [a, b, SILL, HEAD], at, ['steel', st], f); steel(pipe([[a + .6, 27.9, s * (W - .1)], [b - .6, 27.9, s * (W - .1)]], .11, 1), '#8f9497'); } // the top part tips open
    for (const y of [LINE + .05, 18.85, 31.9]) dark(box(0, y, s * (side(y) + .02), E * 2, .11, .1), '#3b3e41'); for (let x = -44; x <= 44; x += 8) if (!inDoor(x) && !DOORS.some(d => Math.abs(x - d) < 7.2)) for (const y of [13.35, 18.95, 31.6, 34.3]) steel(put(new THREE.SphereGeometry(.09, 6, 4), x, y, s * side(y)), '#9a9ea1'); // seams and rivets
    for (const d of DOORS) { // recessed sliding doors with their own windows
      const Z = W - .55; dark(box(d, FLOOR - .1, s * (W - .2), DW * 2 + .4, .25, 1.5), '#6c6f70'); for (let i = 0; i < 5; i++) dark(box(d, FLOOR + .04, s * (W + .4 - i * .22), DW * 2, .05, .07), '#26282a'); dark(box(d, DTOP + .1, s * (W - .3), DW * 2, .3, .9), '#2a2c2e'); for (const e of [-1, 1]) dark(box(d + e * DW, (FLOOR + DTOP) / 2, s * (W - .3), .22, DTOP - FLOOR, .9), '#2a2c2e'); dark(box(d, (FLOOR + DTOP) / 2, s * Z, .3, DTOP - FLOOR, .34), '#0c0d0e'); glow(box(d, 34.55, s * (W - .03), .9, .32, .16, .1), '#a8541c');
      for (const e of [-1, 1]) { const a = Math.min(d, d + e * DW), b = a + DW, h = [a + 1, b - 1, SILL, HEAD + .6], leaf = (x, y, k) => [x, y, s * (Z + (y < 18.2 && y > 13.4 && x > a + .7 && x < b - .7 ? -.09 : 0) - k)]; steel(sheet(join(a, a + .7, a + .78, h[0], h[1], b - .78, b - .7, b), join(FLOOR, 13.4, 13.5, 18.1, 18.2, h[2], h[3], DTOP), (x, y) => leaf(x, y, 0), f, (x, y) => x > h[0] && x < h[1] && y > h[2] && y < h[3]), '#b6babd'); glaze(P, h, leaf, ['steel', '#b6babd'], f, .8, .4); } }
  }
  // ends: a bowed front with round corners, a black mask round the cab windows and a door in the middle
  const WZ = [[-10.3, -3.9], [-2.1, 2.1], [3.9, 10.3]], tip = (z, y) => { const c = Math.max(0, Math.abs(z) - (W - 2)) / 2, t = Math.max(0, (y - SPRING) / Math.max(.01, roofY(z) - SPRING)); return L - .8 * (z / W) ** 2 - 2 * (1 - Math.sqrt(Math.max(0, 1 - c * c))) - 1.5 * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, t) ** 2))); };
  const zs = join(span(-W, -W + 2, 7), span(W - 2, W, 7), span(-10.3, 10.3, 10), WZ.flat(), -2.6, 2.6, -11.2, 11.2), vs = join(span(Y0, SILL, 3), 18.4, span(SILL, HEAD, 4), 32, 32.4, SPRING, span(SPRING, SPRING + 1, 7)), top = (z, v) => v > SPRING ? lerp(SPRING, roofY(z), v - SPRING) : v;
  for (const e of [-1, 1]) {
    const at = (z, v, d) => { const y = top(z, v), w = side(Math.min(y, SPRING)) / W; return [e * (tip(z, y) - d), y, z * w]; }, win = (z, v) => v > SILL && v < HEAD && WZ.some(([a, b]) => z > a && z < b), mask = (z, v) => v > 18.4 && v < 32.4 && Math.abs(z) < 11.2, f = e > 0;
    steel(sheet(zs, vs, (z, v) => at(z, v, 0), f, mask)); dark(sheet(zs, vs, (z, v) => at(z, v, 0), f, (z, v) => !mask(z, v) || win(z, v)), '#0d0e10'); for (const [a, b] of WZ) glaze(P, [a, b, SILL, HEAD], at, ['dark', '#0d0e10'], f, .7, .4);
    for (const z of [-2.75, 2.75]) dark(pipe(span(FLOOR, 32, 4).map(y => at(z, y, -.02)), .07, 6), '#050505'); steel(pipe([at(1.4, 17.4, -.1), at(1.4, 17.4, -.45), at(.5, 17.4, -.45), at(.5, 17.4, -.1)], .1, 12)); for (const z of [-3.3, 3.3, -11.6, 11.6]) steel(pipe([at(z, 14, 0), at(z, 14.2, -.5), at(z, 25, -.5), at(z, 25.2, 0)], .13, 14)); // handrails
    for (const s of [-1, 1]) { const z = s * 7.4; for (const [o, r] of [[-1.25, .95], [1.25, .95]]) { const c = at(z + o, 15.8, -.02); dark(put(new THREE.CylinderGeometry(1.15, 1.25, .22, 26), ...c, 0, 0, PI / 2), '#0b0c0d'); steel(put(new THREE.TorusGeometry(1.08, .13, 8, 28), c[0] + e * .12, c[1], c[2], 0, PI / 2)); P.glass.push(put(new THREE.SphereGeometry(r, 18, 10, 0, PI * 2, 0, PI / 2).scale(1, .3, 1), c[0] + e * .1, c[1], c[2], 0, 0, -e * PI / 2)); steel(put(new THREE.SphereGeometry(r, 18, 8, 0, PI * 2, 0, PI / 2).scale(1, .16, 1), c[0] + e * .24, c[1], c[2], 0, 0, e * PI / 2), '#8e9295'); } dark(pipe([at(s * 9.4, 19.8, -.12), at(s * 7.6, 23.2, -.2), at(s * 6.4, 27.4, -.14)], .08, 10), '#050505'); dark(pipe([at(s * 7.4, 24, -.16), at(s * 5.6, 29.8, -.12)], .11, 4), '#050505'); }
    for (let i = 0; i < 4; i++) steel(sheet(span(-9.5, 9.5, 12), span(0, PI, 6), (z, a) => { const p = at(z, 11.2, 0); return [p[0] + e * (Math.sin(a) * .75), 11.1 + i * .42 - Math.cos(a) * .15, p[2]]; }, f), '#85898c'); // bumper ribs
    dark(box(e * 50.9, 5.6, 0, 3.4, 1.5, 2.2, .3), '#34373a'); dark(box(e * 52.1, 5.6, .5, 1, 2.2, 1.6, .25), '#4a4e52'); for (const s of [-1, 1]) { dark(pipe([[e * 49.6, 10.4, s * 3.4], [e * 50.9, 7.6, s * 3], [e * 51.4, 7.9, s * 1.6], [e * 50.6, 9.6, s * .9]], .17, 18), '#2b2622'); dark(pipe([[e * 49.4, 9.6, s * 5], [e * 51, 6.8, s * 5.2], [e * 50.6, 5.2, s * 4.4]], .22, 14), '#16130f'); steel(pipe([[e * 48.8, 10.8, s * 10.8], [e * 49.6, 7.2, s * 10.8], [e * 49.6, 7.2, s * 8.6], [e * 48.8, 10.8, s * 8.6]], .16, 18), '#6a6d6f'); }
  }
  // fluted roof
  const rz = join(span(-W, -9, 12), span(9, W, 12), span(-9, 9, 36)); steel(sheet(span(-1, 1, 24), rz, (u, z) => [u * tip(z, roofY(z)), roofY(z) + (Math.abs(z) > 8 && Math.abs(z) < 11.9 && Math.abs(u) < .95 ? .07 * Math.cos(z * PI * 2) : 0), z * side(SPRING) / W], true), '#a5a9ab'); for (const x of [-24, 24]) for (let i = 0; i < 6; i++) dark(box(x - 5 + i * 2, 39.15, 0, 1.3, .25, 9), '#2e3032');
  // inside, lit by its own two rows of tubes: brightness is worked out here once, and costs nothing while playing
  const lit = (x, y, z, nx, ny, nz) => { let s = .16; for (const q of [-4.6, 4.6]) { const dy = 35 - y, dz = q - z, d = Math.hypot(dy, dz) + .5; s += Math.max(0, (ny * dy + nz * dz) / d * .75 + .25) * 7 / (d + 6); } return s * lerp(.62, 1, THREE.MathUtils.smoothstep(y, FLOOR, FLOOR + 9)) * lerp(.55, 1, THREE.MathUtils.smoothstep(47 - Math.abs(x), 0, 4)); }, room = (g, c) => P.room.push(col(g, c, lit));
  const I = 47, ix = span(-I, I, 24), R = W - .62; room(sheet(ix, span(-R, R, 8), (x, z) => [x, FLOOR, z], true), '#5a5349'); room(sheet(ix, span(-R, R, 16), (x, z) => [x, 35.4 - .9 * Math.pow(Math.abs(z) / R, 5), z]), '#cfccc0');
  for (const s of [-1, 1]) {
    room(sheet(join(ix, WINDOWS.flat(), DOORS.flatMap(d => [d - DW, d + DW])), join(span(FLOOR, SILL, 4), HEAD, DTOP, 34.6), (x, y) => [x, y, s * R], s > 0, (x, y) => inWin(x, y) || inDoor(x) && y < DTOP), '#c9c2ac');
    glow(box(0, 34.95, s * 4.6, I * 2 - 3, .2, 1.3), '#fff3d8'); for (const x of [-I, I]) room(sheet(span(0, R, 4), span(FLOOR, 35, 5), (z, y) => [x, y, s * z], (x > 0) === (s > 0)), '#3b372e');
    for (const [a, b] of [[-45.5, -39], [-24.8, -7.2], [7.2, 24.8], [39, 45.5]]) { const n = Math.round((b - a) / 4.4), w = (b - a) / n; for (let i = 0; i < n; i++) { const x = a + (i + .5) * w, c = i % 3 === 1 ? '#c8862a' : '#a8481c'; room(box(x, FLOOR + 5.3, s * (R - 2.6), w - .14, .5, 4.6, .22), c); room(box(x, FLOOR + 7.6, s * (R - .55), w - .14, 4.6, .5, .22), c); } room(box((a + b) / 2, FLOOR + 2.4, s * (R - 2.2), b - a, 4.8, .3), '#6d685c'); // bucket seats
      for (const x of [a - .2, b + .2]) room(pipe([[x, FLOOR, s * (R - 4.7)], [x, FLOOR + 11, s * (R - 4.7)], [x, 33.8, s * (R - 2.5)]], .2, 14), '#d5d8d6'); const k = Math.max(1, Math.round((b - a) / 5)); for (let i = 0; i < k; i++) { const q = (b - a) / k, x = a + (i + .5) * q, t = ['#b5301f', '#e0b23a', '#2b5f80', '#d9d2bd', '#3f6a3c'][(i * 3 + Math.round(a) + 90) % 5], t2 = ['#f0e2b8', '#7a2018', '#f2ead0', '#23477a', '#efd98a'][(i * 3 + Math.round(a) + 90) % 5]; for (const [dx, y, w2, h, o, c] of [[0, 32.6, q - .25, 2.4, 0, t], [-q * .18, 32.9, q * .42, .5, .06, t2], [-q * .2, 32.1, q * .36, .25, .06, t2], [q * .28, 32.5, q * .22, 1.5, .06, t2]]) room(put(new THREE.PlaneGeometry(w2, h), x + dx, y, s * (R - .7 - o), s > 0 ? .2 : -.2, s > 0 ? PI : 0), c); } } // adverts
    room(rod(.2, 90, 0, RAIL[0], s * RAIL[1], 0, PI / 2), '#d5d8d6');
  } for (const x of [-37.5, -26.5, -16, -5.5, 5.5, 16, 26.5, 37.5]) room(rod(.2, 35 - FLOOR, x, (35 + FLOOR) / 2, x % 16 ? 1.6 : 0), '#d5d8d6');
  // underneath: frame, wheels, motors, pipes and boxes
  const soot = (g, c) => dark(g, c, (x, y) => lerp(.5, 1, THREE.MathUtils.smoothstep(y, 1, 9))); soot(box(0, 11.4, 0, 97, 1.4, 20.6), '#1d1c1b'); for (const s of [-1, 1]) soot(box(0, 10.3, s * 5, 94, 1.5, .9), '#2a2826'); for (let x = -44; x <= 44; x += 5.5) soot(box(x, 10.5, 0, .5, .9, 20), '#2a2826');
  for (const b of [-33, 33]) {
    for (const a of [-5.6, 5.6]) { soot(rod(.55, 17, b + a, 3.1, 0, PI / 2, 0, 12), '#3a3632'); soot(box(b + a * .5, 3.6, 0, 3, 2.6, 7, .6), '#262422'); for (const s of [-1, 1]) { const w = new THREE.LatheGeometry([[.7, -.5], [1.5, -.25], [2.1, -.3], [2.25, -.65], [2.95, -.7], [2.95, -.4], [2.62, -.3], [2.58, .65], [2.2, .7], [2, .4], [1.3, .3], [.9, .65], [0, .65]].map(q => new THREE.Vector2(...q)), 30); P.steel.push(col(put(w, b + a, 3.1, s * 8, s * PI / 2), '#8a8580', (x, y, z, nx, ny, nz) => Math.abs(nz) > .5 ? .45 : .9)); soot(box(b + a, 3.1, s * 9.35, 1.9, 2, 1.1, .3), '#3d3833'); soot(rod(.62, .3, b + a, 3.1, s * 9.95, PI / 2, 0, 16), '#57504a'); for (let i = 0; i < 5; i++) soot(put(new THREE.TorusGeometry(.62, .15, 6, 14), b + a * .68, 4.5 + i * .42, s * 9.2, PI / 2), '#4a443d'); } }
    for (const s of [-1, 1]) { soot(sheet(span(-7.6, 7.6, 14), [0, 1, 2, 3, 4], (x, k) => { const y = 4.9 + .9 * Math.cos(x / 7.6 * PI) * -1, q = [[y, 8.9], [y + 1.1, 8.9], [y + 1.1, 9.8], [y, 9.8], [y, 8.9]][k]; return [b + x, q[0], s * q[1]]; }, s > 0), '#35312d'); soot(box(b, 7.6, s * 9, 3.6, 2.6, 1.6, .3), '#2c2926'); soot(box(b + 1, 2.3, s * 10.4, 4.6, .5, .5), '#5a3a22'); soot(box(b + 1, 2.1, s * 11.3, 2.2, .22, 1.5, .1), '#6d6761'); }
  }
  for (const [x, z, w, h, d] of [[-15, 7.6, 10, 5.4, 4.2], [-2, 7.9, 8, 4.2, 3.6], [12, 7.5, 12, 5.8, 4.4], [-12, -7.6, 13, 5.2, 4.2], [4, -7.8, 7, 5.9, 3.8], [15, -7.5, 9, 4.4, 4.4]]) { const y = 10.6 - h / 2; soot(box(x, y, z, w, h, d, .2), '#2e2d2b'); const s = Math.sign(z), f = z + s * (d / 2 + .03); for (let i = 0; i < Math.round(w / 3.2); i++) { const u = x - w / 2 + (i + .5) * w / Math.round(w / 3.2); soot(box(u, y, f, 2.7, h - .8, .1), '#3a3835'); for (let k = 0; k < 5; k++) soot(box(u, y - h * .3 + k * h * .15, f + s * .07, 2, .1, .08), '#151413'); soot(box(u + 1.1, y + h * .2, f + s * .1, .18, .7, .14), '#8a8478'); } }
  for (const [x, z] of [[-1, 2.6], [8, -2.4]]) soot(put(new THREE.CapsuleGeometry(1.3, 7, 6, 16), x, 8.6, z, 0, 0, PI / 2), '#3d3a36'); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) soot(pipe([[-26, 9.3 - i * .4, s * (2 + i * .5)], [-8, 9 - i * .4, s * (2.1 + i * .5)], [10, 9.2 - i * .4, s * (2 + i * .5)], [26, 9.3 - i * .4, s * (2 + i * .5)]], .17, 24), ['#4a3a2c', '#2a2c2e', '#6a5a30'][i]);
  const flat = g => { const n = g.index ? g.toNonIndexed() : g; for (const k in n.attributes) if (!/^(position|normal|color)$/.test(k)) n.deleteAttribute(k); return n; }, out = {}; for (const k in P) out[k] = weld(mergeGeometries(P[k].map(flat))); return out;
}
// Corners that several triangles share are stored once.
function weld(g) { const A = Object.entries(g.attributes), n = g.attributes.position.count, seen = new Map(), id = new Uint32Array(n), keep = []; for (let i = 0; i < n; i++) { let k = ''; for (const [, a] of A) for (let j = 0; j < 3; j++) k += (a.array[i * 3 + j] * 500 | 0) + ','; let v = seen.get(k); if (v === undefined) { seen.set(k, v = keep.length); keep.push(i); } id[i] = v; } return pick(g, keep, id); }
function pick(g, keep, index) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, t = new Float32Array(keep.length * s); keep.forEach((v, i) => { for (let j = 0; j < s; j++) t[i * s + j] = a.getComponent(v, j); }); o.setAttribute(k, new THREE.BufferAttribute(t, s)); } o.setIndex(new THREE.BufferAttribute(keep.length < 65536 ? new Uint16Array(index) : index, 1)); o.computeBoundingSphere(); return o; }

/* ---------- people on board ---------- */
// Everyone is a still copy of a walker, thinned out and frozen in a pose, and joined into one mesh per material.
const X = new THREE.Vector3(1, 0, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), dir = (...v) => new THREE.Vector3(...v).normalize();
const RAIL = [32.2, 5.6], va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(); // height of the grab rails, and how far they run from the middle
// grab: where the wrist goes, in the rider's own space, for the arm that holds the rail
function pose(g, sit, hold, grab) {
  for (const l of g.userData.legs) {
    if (sit) { l.up.quaternion.setFromAxisAngle(X, -1.5); l.lo.quaternion.setFromAxisAngle(X, 1.45); l.ft.quaternion.identity(); } let up = sit ? dir(l.s * .2, -.9, .42) : dir(l.s * .17, -1, .05), fore = sit ? dir(-l.s * .45, -.25, .85) : dir(l.s * .02, -1, .2);
    if (hold === l.s) { // bend the elbow, down and out, so that the wrist lands on the spot
      g.updateMatrixWorld(true); const to = vb.copy(grab).sub(l.arm.getWorldPosition(va)).divideScalar(g.scale.x), a = l.fore.position.length(), b = l.hand.position.length(), d = Math.min(to.length(), (a + b) * .985), k = (a * a + d * d - b * b) / (2 * a * d); to.normalize(); const out = vc.set(l.s * .55, -1, -.1).addScaledVector(to, -vc.dot(to)).normalize();
      up = to.clone().multiplyScalar(k).addScaledVector(out, Math.sqrt(1 - k * k)); fore = to.clone().multiplyScalar(d).addScaledVector(up, -a).normalize();
    }
    q1.setFromUnitVectors(l.u0, up); l.arm.quaternion.copy(q1); q2.setFromUnitVectors(l.f0, fore); l.fore.quaternion.copy(q1).invert().multiply(q2);
  } g.traverse(b => { if (b.name === 'head') b.rotation.set(sit ? .32 : .05, hold * .25, 0); });
}
// kind, seat or arm in the air (-1, 1), x, z, turn
const RIDERS = [['suit', 1, 0, -21, 8.4, PI], ['woman', 1, 0, -11.5, 8.6, PI], ['woman', 1, 0, 19, -8.6, 0], ['suit', 1, 0, 12, -8.4, 0], ['suit', 0, 1, -28, -2.3, PI - .25], ['woman', 0, -1, 3, 2.3, .2], ['suit', 0, -1, 29, 2.3, -.15], ['woman', 0, 1, 36, -2.3, PI + .3]];
let crowd; function people() {
  const mats = {}, fresh = !crowd, v = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Matrix4(); if (fresh) crowd = {};
  for (const [k, sit, hold, x, z, ry] of RIDERS) {
    const g = human(k, { scale: .91 }); if (!g.userData.legs[0].up) continue; if (fresh) { g.userData.anim(0, 0, 0, x); pose(g, sit, hold, hold && va.set(hold * 1.9, RAIL[0] - FLOOR - .95, RAIL[1] - Math.abs(z) - .4).clone()); g.updateMatrixWorld(true); } const parts = []; let low = 1e9;
    g.traverse(o => { if (!o.isMesh || (o.geometry.index?.count || 0) < 900) return; const id = k + o.material.name; if (!mats[id]) { const c = mats[id] = o.material.clone(); c.emissive.set('#ffe9c8'); c.emissiveMap = c.map; c.emissiveIntensity = .3; } if (!fresh) return;
      o.geometry.computeBoundingSphere(); const s = coarser(o.geometry, /skin/i.test(o.material.name) ? 42 : /shoe/i.test(o.material.name) ? 12 : 28), I = s.index.array, map = new Map(), keep = [], id2 = Array.from(I, i => { let t = map.get(i); if (t === undefined) { map.set(i, t = keep.length); keep.push(i); } return t; }), a = pick({ attributes: { position: s.attributes.position, normal: s.attributes.normal, uv: s.attributes.uv } }, keep, id2), p = a.attributes.position, N = a.attributes.normal;
      const e = .02; keep.forEach((i, j) => { v.fromBufferAttribute(o.geometry.attributes.position, i); n.fromBufferAttribute(o.geometry.attributes.normal, i).multiplyScalar(e).add(v); o.applyBoneTransform(i, v); o.applyBoneTransform(i, n); v.applyMatrix4(o.matrixWorld); n.applyMatrix4(o.matrixWorld).sub(v).normalize(); p.setXYZ(j, v.x, v.y, v.z); N.setXYZ(j, n.x, n.y, n.z); low = Math.min(low, v.y); }); parts.push([id, a]); });
    for (const [id, a] of parts) { a.applyMatrix4(m.makeRotationY(ry).setPosition(x, FLOOR - low, z)); (crowd[id] ||= []).push(a); }
  } if (fresh) for (const k in crowd) { crowd[k] = mergeGeometries(crowd[k]); crowd[k].computeBoundingSphere(); } return Object.keys(crowd).filter(k => mats[k]).map(k => [crowd[k], mats[k]]);
}

/* ---------- the whole train ---------- */
export const trainEnv = { tex: null }; // what the steel reflects: a tiled station under strip lights
export function stationEnv(pmrem) {
  const s = new THREE.Scene(), m = (c, k, w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); o.position.set(x, y, z); s.add(o); };
  m('#2a2a26', 1, 160, .5, 90, 0, 20, 0); m('#3a3832', .8, 160, .5, 90, 0, -7, 0); for (const z of [-44, 44]) { m('#8d9086', .55, 160, 28, 1, 0, 6, z); m('#2f7f8c', .5, 160, 2, 1, 0, 11, z * .98); m('#1a2a2a', 1, 50, 5, 1, 20, 3, z * .97); } for (let i = 0; i < 7; i++) for (const z of [-26, 26]) { m('#f4fbe8', 9, 15, .6, 2, -66 + i * 22, 19, z); m('#12261d', 1, 2.4, 27, 2.4, -60 + i * 22, 6, z * .7); } for (const x of [-80, 80]) m('#101010', 1, 1, 28, 90, x, 6, 0);
  return pmrem.fromScene(s, .012).texture;
}
let parts, M, flats; const sign = (w, h, d, glow) => { const t = canvasTex(w, h, d, false), m = glow ? new THREE.MeshBasicMaterial({ map: t, transparent: true }) : new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .5 }); m.userData.shared = true; return m; };
const mats = () => {
  const s = (o, dirt) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: trainEnv.tex, ...o }); return dirt ? wear(m, { local: true, freq: .7, ...dirt }) : m; };
  const spill = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.filter = 'blur(7px)'; const at = (a, b, k) => { const x = (a + L) / 100 * w, y = (b - a) / 100 * w, q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `rgba(255,222,170,${k})`); q.addColorStop(1, 'rgba(255,222,170,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x, -20); g.lineTo(x + y, -20); g.lineTo(x + y + 16, h); g.lineTo(x - 16, h); g.fill(); }; for (const [a, b] of WINDOWS) at(a, b, .55); for (const d of DOORS) { at(d - 5, d - 1, .75); at(d + 1, d + 5, .75); } g.filter = 'none'; }, false);
  const led = (x, t, f, a = 'left') => (g, w, h) => { g.fillStyle = '#060504'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff9a2e'; g.font = `700 ${f}px "Arial Narrow", sans-serif`; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, h * .54); g.fillStyle = '#060504'; for (let i = 0; i < w; i += 5) g.fillRect(i, 0, 1.4, h); for (let i = 0; i < h; i += 5) g.fillRect(0, i, w, 1.4); };
  return {
    steel: s({ roughness: .3, metalness: .88, envMapIntensity: 1.25 }, { amt: .28, bump: .0025 }), dark: s({ roughness: .5, metalness: .15, envMapIntensity: .7 }, { amt: .5, bump: .006 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }), room: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: '#0e1413', roughness: .05, metalness: 0, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, envMap: trainEnv.tex, envMapIntensity: .9 }),
    spill: new THREE.MeshBasicMaterial({ map: spill, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: '#5f543f' }),
    dest: sign(1024, 130, led(512, 'C  CHEDDAR HEIGHTS', 88, 'center'), true), side: sign(512, 96, led(256, 'C  TO CRUMB ST', 56, 'center'), true),
    bullet: sign(128, 128, g => { g.fillStyle = '#d9761c'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#fff8ea'; g.font = '700 96px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('C', 62, 69); }, true),
    num: ['4127', '4128', '4129'].map(t => sign(256, 80, g => { g.fillStyle = '#15171a'; g.font = '700 72px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 44); })), lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4dc').multiplyScalar(5) }), tail: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2414').multiplyScalar(2.2) }),
  };
};
export function train() {
  parts ||= shape(); M ||= mats(); M.spill.userData.shared = true; flats ||= {}; const root = new THREE.Group(), all = new THREE.Group(), who = people();
  const mesh = (g, m, p, shadow) => { const o = new THREE.Mesh(g, m); o.userData.keep = true; o.castShadow = !!shadow; o.receiveShadow = !!shadow; p.add(o); return o; }, flat = (w, h, m, p, x, y, z, rx, ry) => { const o = mesh(flats[w + '|' + h] ||= new THREE.PlaneGeometry(w, h), m, p); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); return o; };
  for (const c of [-1, 0, 1]) {
    const g = new THREE.Group(); g.position.x = c * PITCH; g.rotation.y = c ? 0 : PI; all.add(g); for (const k in parts) mesh(parts[k], M[k], g, k === 'steel'); for (const [q, m] of who) mesh(q, m, g);
    for (const s of [-1, 1]) { const ry = s > 0 ? 0 : PI; flat(100, 13, M.spill, g, 0, 12.5, s * (W + 6.6), -PI / 2, ry); for (const x of [-20, 20]) flat(6, 1.1, M.side, g, x, 33.3, s * (W + .03), 0, ry); flat(3.4, 1.06, M.num[c + 1], g, s * 43.2, 32.9, s * (W + .03), 0, ry); }
    if (!c) continue; flat(13, 1.65, M.dest, g, c * 50.02, 33.55, 0, 0, c * PI / 2); flat(2.3, 2.3, M.bullet, g, c * 49.72, 33.45, -c * 8.7, 0, c * PI / 2); flat(3.4, 1.06, M.num[c + 1], g, c * 49.72, 17.6, c * 7.4, 0, c * PI / 2);
    for (const s of [-1, 1]) for (const o of [-1.25, 1.25]) { if (c > 0 || o * s > 0) { const z = s * 7.4 + o, l = mesh(flats.disc ||= new THREE.CircleGeometry(.8, 24), c > 0 ? M.lamp : M.tail, g); l.position.set(c * (50.35 - .8 * (z / W) ** 2), 15.8, z); l.rotation.y = c * PI / 2; } if (o > 0) { const h = halo(c > 0 ? '#fff0cc' : '#ff3a20', c > 0 ? 9 : 5, c > 0 ? .55 : .4); h.position.set(c * 51, 15.8, s * 7.4); g.add(h); } }
  }
  const l = new THREE.SpotLight('#fff0c8', 0, 190, .62, .8, 1); l.position.set(HALF + .8, 16, 0); l.target.position.set(HALF + 60, 4, 0); root.add(all, l, l.target); return { mesh: root, cars: all, light: l, half: HALF };
}
