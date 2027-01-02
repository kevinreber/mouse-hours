// The seven places. Each function fills a Builder and returns spawn points, exits, characters, items and dangers.
import { THREE, Builder, rng, lerp, canvasTex, halo } from './core.js';
import { rodent, pigeon, cat, roomba, hawk } from './critters.js';
import { human } from './assets.js';
import { car } from './car.js';
import { itemMesh } from './items.js';
import { basket, bottle, bottleCap, candle, cart, crate, grass, hydrant, lampPost, lump, meats, mosaic, newsBox, noise, pot, poster, rock, skyline, snowman, snowPile, spool, stampArt, stationBench, statue, suitcase, turned, twigs, vending } from './props.js';
import { fridayNight } from './friday.js';

const PI = Math.PI;
const HOLE = (() => { const s = new THREE.Shape(); s.moveTo(-1, 0); s.lineTo(-1, 1.1); s.absarc(0, 1.1, 1, PI, 0, true); s.lineTo(1, 0); return s; })();
// ry faces out of the wall
function hole(B, x, y, z, ry, size = 1.2, warm = '#ffb25a') {
  const m = new THREE.Mesh(new THREE.ShapeGeometry(HOLE, 20), new THREE.MeshBasicMaterial({ color: '#1a0d08' })); m.scale.setScalar(size); m.position.set(x, y, z); m.rotation.y = ry; m.translateZ(.05); B.scene.add(m);
  const g = new THREE.Mesh(new THREE.TorusGeometry(1.04, .1, 8, 24, PI), new THREE.MeshStandardMaterial({ color: '#7a4a28', roughness: 1 })); g.scale.setScalar(size); g.position.set(x, y + 1.1 * size, z); g.rotation.y = ry; g.translateZ(.08); B.scene.add(g);
  const h = halo(warm, 6 * size, .55); h.position.set(x, y + size, z); h.position.x += Math.sin(ry) * .5; h.position.z += Math.cos(ry) * .5; B.scene.add(h);
}
function room(B, x0, x1, z0, z1, h, wall, ceil = 'plaster:#cfc4b4') {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  B.box(wall, cx, 0, z0 - 1, w + 4, h, 2).box(wall, cx, 0, z1 + 1, w + 4, h, 2).box(wall, x0 - 1, 0, cz, 2, h, d).box(wall, x1 + 1, 0, cz, 2, h, d);
  if (ceil) B.world.ceil = h; if (ceil) B.box(ceil, cx, h, cz, w + 4, 1, d + 4, { noShadow: 1 });
  B.world.bounds = [x0, x1, z0, z1];
}
const slab = (B, spec, x0, x1, z0, z1, y = 0, o = {}) => B.box(spec, (x0 + x1) / 2, y - .5, (z0 + z1) / 2, x1 - x0, .5, z1 - z0, { col: false, noShadow: 1, ...o });
// What you see through a shop window: 0, 1 pizzeria, 2, 3 corner shop
function shop(k) {
  return canvasTex(1024, 640, (g, w, h) => {
    const r = rng(k + 60), pz = k < 2, a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, pz ? '#8a4a22' : '#a89a72'); a.addColorStop(.55, pz ? '#b06a30' : '#8c8464'); a.addColorStop(1, '#2a160c'); g.fillStyle = a; g.fillRect(0, 0, w, h);
    if (pz) { for (let y = 200; y < 400; y += 20) for (let x = 0; x < w; x += 40) { g.fillStyle = `rgba(255,236,200,${.12 + r() * .12})`; g.fillRect(x + (y / 20 % 2) * 20, y, 38, 18); } g.fillStyle = '#3a3330'; g.fillRect(560, 210, 380, 230); g.fillStyle = '#ff8a2a'; g.fillRect(610, 300, 280, 30); g.fillStyle = '#1a1412'; for (let i = 0; i < 3; i++) g.fillRect(80 + i * 150, 60, 130, 110); g.fillStyle = '#e8d8b0'; g.font = '20px sans-serif'; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) g.fillText(['slice   3.50', 'pie    24.00', 'garlic  2.00', 'soda    1.75'][j], 92 + i * 150, 88 + j * 24); g.fillStyle = '#c9b48c'; g.fillRect(0, 430, w, 26); g.fillStyle = '#6a2a1c'; g.fillRect(0, 456, w, 190); for (let i = 0; i < 5; i++) { g.fillStyle = '#d9a04a'; g.beginPath(); g.ellipse(110 + i * 105, 424, 46, 11, 0, 0, 7); g.fill(); g.fillStyle = '#b8391f'; g.beginPath(); g.ellipse(110 + i * 105, 421, 38, 7, 0, 0, 7); g.fill(); } g.fillStyle = '#1c1310'; g.beginPath(); g.arc(470, 250, 36, 0, 7); g.fill(); g.fillRect(420, 285, 100, 150); g.fillStyle = '#d8d0c0'; g.fillRect(432, 330, 76, 105); }
    else for (let y = 40; y < 560; y += 130) { for (let x = 10; x < w - 20;) { const bw = 26 + r() * 44, bh = 60 + r() * 48, n = 1 + r() * 4 | 0, c = `hsl(${[8, 20, 35, 45, 100, 200, 215, 350][r() * 8 | 0]} ${22 + r() * 26 | 0}% ${20 + r() * 24 | 0}%)`; for (let q = 0; q < n && x < w - 20; q++) { g.fillStyle = c; g.fillRect(x, y + 112 - bh, bw - 3, bh); g.fillStyle = '#fff5'; g.fillRect(x + 4, y + 112 - bh * .7, bw - 11, bh * .26); g.fillStyle = '#0003'; g.fillRect(x + bw - 9, y + 112 - bh, 6, bh); x += bw; } } g.fillStyle = '#5a5244'; g.fillRect(0, y + 112, w, 10); }
    for (let i = 0; i < 4; i++) { const x = 130 + i * 250, b = g.createRadialGradient(x, 26, 4, x, 26, 150); b.addColorStop(0, '#fffbe6'); b.addColorStop(.1, '#ffe2a077'); b.addColorStop(1, '#ffe2a000'); g.fillStyle = b; g.fillRect(x - 150, 0, 300, 180); }
    const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(.2, '#ffffff00'); v.addColorStop(.3, '#c8d8ff22'); v.addColorStop(.42, '#ffffff00'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  }, false);
}
let bags; // three crumpled shapes, reused
function trashBag(B, x, z, s = 3, y = 0, c = '#17181c') {
  bags ||= [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, 14), p = g.attributes.position, v = new THREE.Vector3(), n = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const { x: a, y: b, z: d } = v, th = Math.atan2(a, d), up = Math.max(0, b), f = (q, w) => 1 - Math.abs(Math.sin(q + w)); // folds gather towards the knot
    let q = .93 + .07 * Math.sin(a * 3 + k * 2) * Math.cos(d * 3.4 + k) + .1 * f(th * 6 + Math.sin(b * 5 + k) * .8, k) * up + .05 * f(a * 5 + b * 7, d * 4 + k) + .025 * f(a * 13, b * 11 + d * 9); const w = b > .72 ? 1 - (b - .72) * 2.9 : 1; p.setXYZ(i, a * q * Math.max(.13, w), Math.max(-.62, b * q * .86) + Math.max(0, b - .72) * 1.5, d * q * Math.max(.13, w)); }
    const map = new Map(); g.computeVertexNormals(); const N = g.attributes.normal, key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const e = map.get(key(i)) || new THREE.Vector3(); e.add(v.fromBufferAttribute(N, i)); map.set(key(i), e); } for (let i = 0; i < p.count; i++) { v.copy(map.get(key(i))).normalize(); N.setXYZ(i, v.x, v.y, v.z); } return g; });
  B.geo('gloss:' + c, bags[Math.abs(x * 7 + z | 0) % 3], x, y + s * .6, z, { s: [s, s * .95, s * .97], ry: x * 3 + z }).geo('gloss:' + c, new THREE.TorusGeometry(s * .13, s * .05, 6, 12), x, y + s * 1.5, z, { rx: PI / 2 });
  B.world.add({ x, z, r: s * .86, y0: y, y1: y + s * 1.4, climb: 1, m: 'bag' });
}
function lamp(B, x, z, y = 0, light = true, h = 34) {
  lampPost(B, x, z, y, h);
  if (light) B.light('#ffb765', x, y + h - 1, z, 260, 95, 17); else B.halo('#ffb765', x, y + h + 1, z, 17);
}
// A sash window: recessed pane, painted frame, stone sill and head. put(u, y, out, wide, high, deep, spec) places a box on the wall.
function sash(B, put, pane, u, y, r, st) {
  const f = 'satin:' + st.frame, W = 6.4, H = 10.4, d = st.deep; pane(r() < .45 ? r() * 8 | 0 : 8 + (r() * 8 | 0), u, y + H / 2, .1 - d, W - .4, H - .4);
  for (const s of [-1, 1]) put(u + s * (W / 2 - .25), y, .35 - d, .5, H, .7, f); put(u, y, .4 - d, W, .55, .8, f); put(u, y + H - .55, .35 - d, W, .55, .7, f); put(u, y + H * .5 - .2, .45 - d, W - .8, .42, .6, f); // stiles and rails
  if (st.bars) { put(u, y + H * .5, .3 - d, .18, H * .5, .3, f); if (st.bars > 1) put(u, y, .3 - d, .18, H * .5, .3, f); }
  put(u, y - .85, .25, W + 1.4, .85, d > .8 ? 2.4 : 1.6, 'concrete:' + st.stone);
  if (st.head === 0) put(u, y + H, .2, W + 1.8, 1.5, .9, 'concrete:' + st.stone); else if (st.head === 1) { put(u, y + H, .2, W + 1.8, 1.7, .9, 'concrete:' + st.stone); put(u, y + H - .1, .4, 1.3, 2.3, 1.2, 'concrete:' + st.stone); } else { put(u, y + H, .2, W + 1.4, 1.1, .8, 'concrete:' + st.stone); put(u, y + H + 1.1, .55, W + 2.6, .7, 1.9, 'concrete:' + st.stone); for (const s of [-1, 1]) put(u + s * (W / 2 + .4), y + H - .8, .4, .7, 2, 1.1, 'concrete:' + st.stone); }
  if (r() < .13) { put(u, y + .4, 1.3, 4.4, 3.1, 3.4, 'metal:#a7a69c'); for (let i = 0; i < 6; i++) put(u, y + .9 + i * .38, 3.05, 3.9, .12, .12, 'metal:#5c5c56'); put(u, y + 3.6, .3 - d, W - .9, .3, .5, f); } // air conditioner
}
function facade(B, x0, x1, z, dir, c, h, seed, o = {}) {
  const r = rng(seed), w = x1 - x0, cx = (x0 + x1) / 2, br = 'brick:' + c, n = Math.max(2, Math.floor(w / 13)), sx = w / n, F = o.from || 22, W = 6.4, H = 10.4, D = 1.7, flat = { col: false, sharp: 1 };
  const st = { deep: D, frame: ['#d8d2c4', '#2a2f2c', '#4a2a22', '#c9c4b8'][seed % 4], stone: ['#c9b8a0', '#a08a78', '#d5cdbd'][seed % 3], bars: [0, 1, 2, 0, 1][seed % 5], head: seed % 3 };
  const put = (u, y, out, a, b, d, spec, q) => B.box(spec, u, y, z + out * dir, a, b, d, { col: false, ...q }), pane = (i, u, y, out, a, b) => B.pane(i, u, y, z + out * dir, a, b, dir > 0 ? 0 : PI), wall = (u, y, a, b) => b > 0 && put(u, y, -D / 2, a, b, D, br, flat);
  B.box(br, cx, 0, z - dir * (3 + D / 2), w, h, 6 - D, { sharp: 1 }); B.solid(cx, 0, z - dir * 3, w, h, 6);
  const rows = []; for (let y = F; y < h - 14; y += 19) rows.push(y); wall(cx, 0, w, F); // brickwork is laid around real openings
  for (let i = 0; i <= n; i++) { const a = i ? x0 + sx * (i - .5) + W / 2 : x0, b = i < n ? x0 + sx * (i + .5) - W / 2 : x1; wall((a + b) / 2, F, b - a, h - F); }
  rows.forEach((y, k) => { for (let i = 0; i < n; i++) { const u = x0 + sx * (i + .5); wall(u, y + H, W, (rows[k + 1] ?? h) - y - H); sash(B, put, pane, u, y, r, st); } });
  const cr = 'satin:' + ['#4c4238', '#2c3b34', '#5a2c24', '#8a8272'][seed % 4]; put(cx, h - 5.4, .3, w, 1, 1.2, cr); put(cx, h - 4.4, .1, w, 2.6, .7, cr); put(cx, h - 1.8, 1.3, w, .9, 3.4, cr); put(cx, h - .9, 1.7, w + .6, .8, 4.4, cr); for (let i = 0; i <= n * 3; i++) put(x0 + .5 + i * (w - 1) / (n * 3), h - 4.6, .9, .8, 2.8, 1.8, cr); // cornice on brackets
  put(cx, F - 3.6, .15, w, .9, 1, 'concrete:' + st.stone); put(cx, 0, .2, w, 3.4, .7, 'concrete:#8f8378');
  B.box('metal:#3a3632', x1 - 1.2, 3, z + .5 * dir, .8, h - 9, .8, { col: false }); for (let y = 12; y < h - 8; y += 16) put(x1 - 1.2, y, .3, 1.2, .5, 1.2, 'metal:#3a3632');
  if (o.ground) for (let x = x0 + 3, i = 0; x < x1 - 12; i++) { // shutters and street doors
    if ((i + seed) % 3 === 2) { door(B, x + 5, 1.2, z, dir, ['#4a1f1c', '#1f3a34', '#26303f'][i % 3]); x += 11; }
    else { const g = 14, m = x + g / 2; if (m + g / 2 > x1 - 2) break; for (let k = 0; k < 14; k++) put(m, 1.2 + k * .98, .3, g - 1, .9, .35, 'metal:' + ['#7d7f7c', '#6d7578', '#85807a'][(i + seed) % 3]); for (const s of [-1, 1]) put(m + s * (g / 2 - .3), 1.2, .45, .6, 14, .8, 'metal:#4a4a48'); put(m, 14.9, .9, g, 1.8, 2, 'metal:#55565a'); const tag = ['PIPSQK', 'CRUMB', '4B4EVA', 'NO CATS'][(i * 3 + seed) % 4]; B.sign(tag, m, 7.4, z + .56 * dir, 11, 5.4, { ry: dir > 0 ? 0 : PI, rz: .05 * (i % 2 ? 1 : -1), fg: ['#c94a7a', '#3f8fb0', '#d9b13a', '#d8d8d2'][(i + seed) % 4], font: '"Marker Felt", "Comic Sans MS", cursive' }); x += g + 1.5; }
  }
}
function door(B, x, y, z, dir, c, h = 17) {
  const put = (u, v, out, a, b, d, spec) => B.box(spec, x + u, y + v, z + out * dir, a, b, d, { col: false }), p = 'satin:' + c; put(0, 0, .2, 7, h, .4, p); for (const s of [-1, 1]) { put(s * 4, 0, .5, 1, h + 4, 1, 'concrete:#a08a78'); for (const [v, k] of [[1.2, 4.4], [6.6, h - 8]]) { put(s * 1.6, v, .5, 2.6, k, .3, p); put(s * 1.6, v + .4, .62, 1.9, k - .8, .2, p); } }
  put(0, h, .4, 7, .5, .7, p); B.pane(1, x, y + h + 1.9, z + .25 * dir, 6.6, 2.8, dir > 0 ? 0 : PI); put(0, h + 3.4, .7, 9.6, 1.4, 1.8, 'concrete:#a08a78'); B.ball('metal:#b08d42', x + 2.9, y + h * .46, z + .95 * dir, .36); put(2.9, h * .5, .45, .5, 1.4, .2, 'metal:#b08d42'); put(-1, h * .38, .55, 2, .5, .15, 'metal:#b08d42'); put(0, -.02, 1, 8, .5, 2, 'concrete:#8f8378');
}
function fireEscape(B, x, z, dir, w = 16) {
  const m = 'metal:#1f1d20', bar = (u, y, out, a, b, d, o) => B.box(m, x + u, y, z + dir * out, a, b, d, { col: false, ...o });
  for (let y = 20, k = 0; y < 78; y += 19, k++) {
    for (let i = 0; i < 9; i++) bar(0, y, .5 + i * .58, w, .16, .3); for (const s of [-1, 0, 1]) bar(s * (w / 2 - .2), y - .3, 2.7, .35, .35, 5.2);
    for (let i = 0; i <= 16; i++) bar(-w / 2 + i * w / 16, y, 5.2, .16, 5, .16); for (const s of [-1, 1]) for (let i = 1; i < 5; i++) bar(s * w / 2, y, i * 1.05, .16, 5, .16); for (const v of [5, 2.6]) { bar(0, y + v, 5.2, w + .3, .28, .28); for (const s of [-1, 1]) bar(s * w / 2, y + v, 2.7, .28, .28, 5.2); }
    for (const s of [-1, 1]) B.geo(m, new THREE.BoxGeometry(.18, 5.6, .18), x + s * (w / 2 - .6), y - 2.2, z + dir * 2.4, { rx: -dir * .9 });
    if (y < 58) { const q = k % 2 ? -1 : 1; for (const o of [2.2, 4.4]) B.geo(m, new THREE.BoxGeometry(.2, 21.4, .7), x, y + 9.5, z + dir * o, { rz: -q * .48 }); for (let i = 0; i < 13; i++) bar(q * (-4.7 + i * .78), y + 1 + i * 1.46, 3.3, .8, .12, 2.2); }
  }
}
function carton(B, x, y, z, w, h, d, o = {}) { B.box('card', x, y, z, w, h, d, { climb: 1, ...o }); B.box('matte:#d9bd8c', x, y + h, z, w * .16, .04, d, { col: false, ry: o.ry }); }
// food scattered over surfaces; areas are [x0,x1,z0,z1,maxY]
export function scatter(world, seed, n, areas, types) {
  const r = rng(seed), out = []; let guard = 0;
  while (out.length < n && guard++ < n * 30) { const a = areas[out.length % areas.length], x = lerp(a[0], a[1], r()), z = lerp(a[2], a[3], r()), y = world.ground(x, z, a[4] ?? 2, .3); if (world.inside(x, y, z, .5)) continue; out.push({ type: types[r() * types.length | 0], x, y, z }); }
  return out;
}
const shinies = (map, ps) => ps.map((p, i) => ({ type: 'shiny', id: `${map}-s${i}`, x: p[0], y: p[1], z: p[2], i }));

/* ============ the burrow ============ */
export function burrow(B, G) {
  const W = B.world, S = G.S; room(B, -15, 15, -11, 11, 10, 'grain:#8a6242', 'grain:#6e4c33'); slab(B, 'grain:#a87a4e', -15, 15, -11, 11);
  for (let x = -15; x <= 15; x += 7.5) { B.box('grain:#a2744a', x, 0, -10.6, 1.1, 10, .8, { col: false }).box('grain:#a2744a', x, 0, 10.6, 1.1, 10, .8, { col: false }).box('grain:#8f6641', x, 9.2, 0, 1, .8, 22, { col: false }); }
for (let i = 0; i < 16; i++) B.geo('fabric:' + ['#8b8f98', '#a8a6a2', '#6f7a86'][i % 3], lump(1.12, (a, b, c) => .86 + .3 * noise(a * 3 + i, b * 3, c * 3) + .1 * noise(a * 9, b * 9 + i, c * 9), 30), -14.4 + (i % 8) * .75, .5 + (i / 8 | 0) + Math.sin(i * 5) * .3, 9.6 + Math.sin(i * 3) * .5); W.add({ x0: -15, x1: -8, y0: 0, y1: 2, z0: 8.6, z1: 11 });
  // sardine-tin bed, matchbox drawers, spool stools, ruler table
  for (const [w, h, d, y, o] of [[5.4, .12, 3.2, 0, .05]]) B.box('metal:#8f9ca3', -11, y, -8.2, w, h, d, { round: o, col: false }); for (const [x, z, w, d] of [[-11, -9.72, 5.4, .1], [-11, -6.68, 5.4, .1], [-13.65, -8.2, .1, 3.1], [-8.35, -8.2, .1, 3.1]]) { B.box('metal:#9aa7ad', x, 0, z, w, 1, d, { col: false }).geo('metal:#b9c2c6', new THREE.CapsuleGeometry(.09, Math.max(w, d) - .1, 4, 8), x, 1, z, w > d ? { rz: PI / 2 } : { rx: PI / 2 }); } B.solid(-11, 0, -8.2, 5.4, 1, 3.2); B.geo('metal:#a9b3b8', new THREE.TorusGeometry(.42, .05, 6, 26, 5.4), -14, 1.25, -8.2, { s: [1, 1, 1] }); for (let i = 0; i < 3; i++) B.geo('metal:#98a4aa', new THREE.CylinderGeometry(.22 + i * .11, .22 + i * .11, 3, 26, 1, true, i, 4.6), -13.95, 1.3, -8.2, { rx: PI / 2 }); // tin with its lid rolled back
  { const q = new THREE.PlaneGeometry(4.3, 2.9, 40, 24).rotateX(-PI / 2), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), e = Math.min(1, (2.15 - Math.abs(x)) * 2.4, (1.45 - Math.abs(z)) * 2.4); P.setY(i, (.35 + .13 * Math.abs(Math.sin(x * 2.9) * Math.sin(z * 2.9)) + .16 * noise(x * 1.3, 2, z * 1.3)) * Math.sqrt(Math.max(0, e))); } q.computeVertexNormals(); B.geo('fabric:#7a2f28', q, -11.4, .82, -8.2); } B.geo('fabric:#d8ccb4', lump(1, (a, b, c) => .92 + .14 * noise(a * 2.4, b * 2.4, c * 2.4), 30), -9.1, 1.2, -8.2, { s: [.6, .34, 1.05] }); B.sign('SARDINES', -11, .52, -6.61, 3.8, .7, { bg: '#7f2a20', fg: '#e6d6a8' });
  for (let i = 0; i < 4; i++) { B.box('card:#c9a878', -4.6, i * 1.05, -9.6, 3, 1, 2, i ? { col: false } : {}); for (const s of [-1, 1]) B.box('matte:#3a2420', -4.6 + s * 1.51, i * 1.05 + .14, -9.6, .03, .72, 1.9, { col: false }); B.panel(stampArt((i + 1) % 4, ['SAFETY', 'KITCHEN', 'STRIKE', 'PARLOR'][i]), -4.6, i * 1.05 + .5, -8.58, .62, .74); B.box('card:#dfc79c', -4.6, i * 1.05 + .1, -8.61, 2.7, .8, .05, { col: false }); bottleCap(B, '#a88a44', -4.6, i * 1.05 + .5, -8.56, .01); B.geo('metal:#a88a44', new THREE.TorusGeometry(.15, .035, 6, 16), -3.75, i * 1.05 + .5, -8.52); B.ball('metal:#a88a44', -5.45, i * 1.05 + .5, -8.52, .11); } W.add({ x0: -6.1, x1: -3.1, y0: 0, y1: 4.2, z0: -10.6, z1: -8.6 });
  B.box('grain:#e8c98a', 1.5, 1.35, 1.6, 12, .28, 2.9); for (const x of [-3.2, 6.2]) B.cyl('grain:#c89a60', x, 0, 1.6, .75, 1.35);
  for (let i = 0; i < 24; i++) B.box('matte:#4a2a18', -4.2 + i * .5, 1.63, .3, .05, .015, i % 4 ? .3 : .6, { col: false });
  for (const [x, z, c] of [[-1.6, 4.2, '#8f2f26'], [1.6, 4.3, '#2b5f68'], [4.8, 4.2, '#b07f2c'], [0, -1, '#566e36'], [3.4, -1, '#6f3a62']]) spool(B, c, x, z);
  for (const [x, z] of [[-1.6, 2.3], [1.6, 2.3], [4.8, 2.3], [0, .9], [3.4, .9]]) bottleCap(B, ['#93352a', '#3a6a5a', '#b08a35'][Math.abs(x * 5 | 0) % 3], x, 1.63, z);
  // Bodkin's workbench: a domino box, a pencil sharpener, a watch
  B.box('gloss:#24262c', 11.6, 0, -8.4, 5, 1.8, 2.6).box('metal:#b9c2ca', 10.2, 1.8, -8.6, 1, .9, .8, { col: false }).cyl('gloss:#f4ead2', 12.6, 1.8, -8.8, .75, .22, { col: false }).cyl('metal:#d9b04a', 12.6, 1.78, -8.8, .85, .2, { col: false });
  for (let i = 0; i < 3; i++) B.ball('matte:#fff', 10.6 + i, 1, -7.08, .16, { s: [1, 1, .2] });
  B.geo('satin:#c9922c', new THREE.CylinderGeometry(.38, .38, 6.6, 6), 14.2, 4.1, -5).geo('metal:#a9a48c', new THREE.CylinderGeometry(.4, .4, .5, 20), 14.2, .6, -5).geo('satin:#b86a62', new THREE.CylinderGeometry(.36, .36, .4, 20), 14.2, .2, -5).geo('grain:#d9b98a', new THREE.ConeGeometry(.38, 1, 18), 14.2, 7.9, -5).geo('matte:#1c1a1a', new THREE.ConeGeometry(.12, .32, 12), 14.2, 8.26, -5); // pencil
  B.sign("BODKIN'S FIXES", 11.6, 4.7, -10.05, 5.6, .95, { fg: '#ffe7b0', bg: '#7a2320' });
  // stamps as paintings, thread rug, cup bath
  [[-11, 'QUEENS'], [-7.2, 'AIR MAIL'], [2, 'PARKS'], [5, 'PIGEON']].forEach(([x, t], i) => { const p = B.panel(stampArt(i, t), x, 6, -10.42, 2.5, 3, { alpha: 1, rz: (i % 2 ? 1 : -1) * .03 }); p.castShadow = true; });
  for (let i = 4; i > 0; i--) B.geo('fabric:' + ['#7a2c26', '#a98a4c', '#2c5a60', '#b8ab92'][i - 1], (() => { const p = [[0, 0]]; for (let k = 0; k < i * 7; k++) { const r = k / (i * 7) * i * 1.9; p.push([r + .02, .02], [r + .14, .055], [r + .25, .02]); } p.push([i * 1.9, 0]); return turned(p.reverse(), 72); })(), 1.5, .012 * (5 - i), 1.7, { noShadow: 1 });
  B.geo('gloss:#d9dcd8', turned([[0, 0], [1.1, 0], [1.15, .12], [1.5, .35], [1.78, .9], [1.92, 1.72], [1.86, 1.76], [1.7, .95], [1.4, .45], [0, .3]], 48), -12, 0, 2).geo('gloss:#5f7f88', new THREE.CylinderGeometry(1.8, 1.8, .02, 40), -12, 1.45, 2).geo('metal:#a98a4c', new THREE.TorusGeometry(1.89, .035, 6, 48), -12, 1.74, 2, { rx: PI / 2 }); W.add({ x: -12, z: 2, r: 1.9, y0: 0, y1: 1.7 }); B.geo('gloss:#d9dcd8', new THREE.TorusGeometry(.55, .13, 12, 24), -10.05, 1, 2, { s: [.85, 1, 1] });
  // birthday-candle hearth and fairy lights
  for (const [x, z, c] of [[-14, -3, '#c99aa2'], [-14.1, -1.9, '#93aeb8'], [8, -9.8, '#d9c48c']]) { candle(B, c, x, 0, z, .24, 2.6); W.add({ x, z, r: .24, y0: 0, y1: 2.6 }); B.halo('#ffb14a', x, 3, z, 4, .45); }
  const fl = []; for (let i = 0; i <= 44; i++) { const a = i / 44, x = -14 + 28 * a, y = 8.6 - Math.abs(Math.sin(a * PI * 4)) * 1.3; fl.push([x, y, -9.6]); if (i % 2) { const c = ['#ffcf5a', '#ff6a4a', '#7fd6c2', '#ffe9b8'][i % 4]; B.ball('glow:' + c, x, y - .18, -9.6, .13); if (i % 4 === 1) B.halo(c, x, y - .2, -9.5, 1.9, .5); } } B.cable('matte:#2c4030', fl, .035);
  const f2 = []; for (let i = 0; i <= 30; i++) { const a = i / 30, z = -9 + 18 * a, y = 8.4 - Math.abs(Math.sin(a * PI * 3)) * 1.2; f2.push([14.5, y, z]); if (i % 2) { B.ball('glow:#ffcf5a', 14.5, y - .18, z, .13); B.halo('#ffb14a', 14.3, y - .2, z, 1.7, .4); } } B.cable('matte:#2c4030', f2, .035);
  B.light('#ffab55', -7, 6, -2, 24, 34); B.light('#ffbd70', 8, 6.4, 1, 24, 34);
  hole(B, -15, 0, -5.5, PI / 2, 1.5); hole(B, 15, 0, 4, -PI / 2, 1.6, '#8fb8ff');
  if (S.flags.friday === 2) { B.box('matte:#fffaf0', -9.2, 3.4, -10.5, 2.6, 3.6, .08, { col: false }); B.sign('ZAP-IT INVOICE\nmice found: 0\ntraps lost: ' + Object.keys(S.flags.pest || {}).length + '\ntotal: $280', -9.2, 5.2, -10.44, 2.4, 3.2, { bg: '#fffaf0', fg: '#26406a' }); } // framed, of course
  B.sign('4B', -14.9, 4.2, -5.5, 1.6, 1, { ry: PI / 2, bg: '#24495a' }); B.sign('OUTSIDE', 14.9, 4.5, 4, 3, .9, { ry: -PI / 2, bg: '#24495a' });
  // the feast fills up as dishes come home
  const dishes = [['cheddar', -2.9], ['strawberry', -1.5], ['heel', 0], ['bagel', 1.9], ['chestnuts', 3.6], ['churro', 5.2], ['manchego', 7]].filter(d => S.flags['dish_' + d[0]]);
  for (const [t, x] of dishes) { const m = itemMesh(t); m.scale.setScalar(t === 'manchego' ? .75 : .7); m.position.set(x, 1.63, 1.6); if (t === 'churro') m.rotation.y = 1.4; B.scene.add(m); }
  const N = [
    { id: 'mama', name: 'Mama Brie', tribe: 'mice', x: -3.6, y: 0, z: -4.6, ry: .3, mesh: rodent({ back: '#b08a68', sit: .75, fat: 1.12, gear: ['apron'], scale: 1.25 }) },
    { id: 'gouda', name: 'Grandpa Gouda', tribe: 'mice', x: -7.6, y: 0, z: 4.4, ry: 1.2, mesh: rodent({ back: '#b9b4ae', belly: '#f1ece4', sit: .8, gear: ['glasses', 'scarf=#2f7f8c'], scale: 1.15 }) },
    { id: 'nib', name: 'Nib', tribe: 'mice', x: 7.4, y: 0, z: 7.4, ry: -2.4, mesh: rodent({ back: '#9a7f6c', scale: .72, ear: 1.3, sit: .6, gear: ['bow'] }) },
    { id: 'bodkin', name: 'Bodkin', tribe: 'mice', x: 9.4, y: 0, z: -5.6, ry: -.6, mesh: rodent({ back: '#5d5452', belly: '#b7aaa0', sit: .75, gear: ['thimble'], scale: 1.2 }) },
  ];
  if (S.flags.ended) { // the whole neighbourhood came to dinner
    if (S.rep.rats >= 2) N.push({ id: 'g1', name: 'Don Provolone', tribe: 'rats', x: 9.6, y: 0, z: 1.6, ry: -1.57, mesh: rodent({ back: '#4a4442', belly: '#8d8078', fat: 1.35, scale: 1.7, sit: .8, ear: .8, gear: ['fedora', 'chain'] }) });
    if (S.rep.squirrels >= 2) N.push({ id: 'g2', name: 'Madame Chestnut', tribe: 'squirrels', x: 3.6, y: 0, z: -2.6, ry: 0, mesh: rodent({ back: '#7d7a78', belly: '#efe9e0', tail: 'bushy', sit: .9, scale: 1.6, gear: ['pearls'] }) });
    if (S.rep.pigeons >= 2) N.push({ id: 'g3', name: 'Duchess', tribe: 'pigeons', x: 0, y: 0, z: 6.6, ry: PI, mesh: pigeon({ gear: ['pearls'] }) });
    if (S.flags.rosie_love) N.push({ id: 'g4', name: 'Rosie and Knuckles', tribe: 'rats', x: 5, y: 0, z: 6.8, ry: PI, mesh: rodent({ back: '#7a4a3c', belly: '#c9a08e', scale: 1.4, sit: .8, gear: ['headset'] }) });
  }
  return {
    title: 'The Baseboard', sub: 'Home, behind the wall of 4B', bg: '#1c0f0a', fog: [30, 90], hemi: ['#ffdcae', '#5a3426', .42], sun: ['#ffcf94', 3.4, [7, 15, 9]], env: .08, lamps: .8, look: { ex: .98, dark: 1.5, dust: .0077, sat: .6 },
    spawn: { start: [-1.8, -.6, PI * 1.12], apartment: [-12.6, -5.5, PI / 2], street: [12.6, 4, -PI / 2], default: [1, 7.6, PI] },
    exits: [{ to: 'apartment', x: -15, y: 0, z: -5.5, r: 1.4, label: 'Squeeze into Apartment 4B', from: 'burrow' }, { to: 'street', x: 15, y: 0, z: 4, r: 1.4, label: 'Head out to Mulberry Street', from: 'burrow', lock: () => S.stage < 3 && 'Mama wants you home until the larder is full.' }],
    npcs: N.filter(n => n.id !== 'nib' || S.flags.friday !== 1 || S.flags.nib_free), items: scatter(W, 21, 4, [[-9, 10, 4.5, 8]], ['crumb']), safe: true, music: 'home',
  };
}

// a framed cupboard door with a sunken panel
function shaker(B, x, y, z, w, h, c) { const f = 'satin:' + c, k = .75; B.box(f, x, y, z - .1, w, h, .2, { col: false }); for (const s of [-1, 1]) B.box(f, x + s * (w - k) / 2, y, z + .1, k, h, .3, { col: false }).box(f, x, s > 0 ? y + h - k : y, z + .1, w - 2 * k, k, .3, { col: false }); }

/* ============ apartment 4B ============ */
export function apartment(B, G) {
  const W = B.world, S = G.S; room(B, -56, 56, -40, 40, 31, 'plaster:#c9a27e'); slab(B, 'tile', -56, -6, -40, 40); slab(B, 'wood', -6, 56, -40, 40); B.box('metal:#c79a4a', -6, 0, 0, 1, .12, 80, { col: false });
  for (const [x, z, w, d] of [[0, -39.8, 112, .5], [0, 39.8, 112, .5], [-55.8, 0, .5, 80], [55.8, 0, .5, 80]]) B.box('satin:#f1e6d4', x, 0, z, w, 2.6, d, { col: false });
  // kitchen run
  const cab = (x0, x1) => { const w = x1 - x0, cx = (x0 + x1) / 2; B.box('satin:#27504f', cx, 1.15, -35.5, w, 9.3, 8.6); const n = Math.round(w / 6); for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * w / n; const q = w / n - .35, dr = 1.7; B.box('satin:#2f5f5e', x, 8.1, -31.05, q, 1.75, .45, { col: false }).box('metal:#a98a4c', x, 8.9, -30.55, 2, .16, .16, { col: false }); shaker(B, x, dr, -31.05, q, 6.1, '#2f5f5e'); B.box('metal:#a98a4c', x + q * .36, 5.4, -30.55, .16, 1.9, .16, { col: false }); } B.box('marble', cx, 10.45, -35.2, w, .6, 9.9); };
  cab(-56, -35); cab(-25, -11);
  B.box('satin:#efeae0', -30, 1.15, -35.4, 9.8, 9.6, 8.9).box('satin:#dcd6c8', -30, 2.2, -30.75, 9.2, 6.2, .5, { col: false }).box('gloss:#0c0d10', -30, 3, -30.5, 6.6, 3.6, .1, { col: false }).box('metal:#c3c7cc', -30, 7.5, -29.9, 7.6, .32, .32, { col: false }).box('metal:#c3c7cc', -33.4, 7.5, -30.2, .3, .3, .7, { col: false }).box('metal:#c3c7cc', -26.6, 7.5, -30.2, .3, .3, .7, { col: false }).box('metal:#1a1a1c', -30, 9.05, -30.7, 9.4, 1.3, .4, { col: false }).box('gloss:#1b1c20', -30, 10.75, -35.3, 9.8, .3, 9);
  for (const [x, z] of [[-32.4, -33], [-27.6, -33], [-32.4, -37.4], [-27.6, -37.4]]) B.geo('matte:#38393e', new THREE.TorusGeometry(1.3, .18, 8, 24), x, 11.15, z, { rx: PI / 2 });
  for (let i = 0; i < 4; i++) B.geo('satin:#d9d4c8', new THREE.CylinderGeometry(.4, .45, .5, 18), -33 + i * 2, 9.7, -30.3, { rx: PI / 2 });
  pot(B, '#8e241c', -27.6, 11.3, -37, 1.65, 2.2);
  B.box('fabric:#f3e4c4', -22, .25, -30.05, 3.4, 10.9, .45, { climb: 1 }); for (let i = 0; i < 4; i++) B.box('fabric:#d8352a', -22, .9 + i * .6, -29.8, 3.4, .28, .04, { col: false }); // the climbable dish towel
  B.box('metal:#aeb6bd', -45, 10.7, -35, 8, .4, 6, { col: false }).box('gloss:#3a4046', -45, 10.8, -35, 7, .35, 5, { col: false }).cyl('metal:#d8dde2', -45, 11, -38.4, .35, 4, { col: false }).geo('metal:#d8dde2', new THREE.TorusGeometry(1.4, .3, 8, 18, PI), -45, 15, -37, { ry: PI / 2 });
  B.box('grain:#c58f52', -19, 11.05, -34.6, 5.4, .35, 4).box('metal:#dfe4e8', -17.4, 11.42, -33.2, 3.4, .06, .7, { col: false }).box('matte:#28211f', -14.9, 11.42, -33.2, 1.9, .3, .6, { col: false });
  B.box('metal:#d6dade', -14, 11.05, -37.4, 4.2, 3, 2.6, { round: .7 }).box('matte:#141414', -14, 14.02, -37.4, 3, .06, .5, { col: false });
  for (const [x, c] of [[-39.5, '#e8b04a'], [-37.5, '#c9583c']]) B.cyl('gloss:' + c, x, 11.05, -37.6, .8, 2.2);
  B.box('subtile', -30, 11, -39.85, 52, 8, .2, { col: false }); for (const x of [-52, -24, -16]) { B.box('satin:#27504f', x, 19, -37.2, 7.6, 10, 5.4); for (const s of [-1, 1]) { shaker(B, x + s * 1.9, 19.2, -34.4, 3.65, 9.6, '#2f5f5e'); B.box('metal:#a98a4c', x + s * .55, 20.2, -33.95, .14, 1.6, .14, { col: false }); } }
  // window over the sink
  const city = canvasTex(1024, 768, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#141b3c'); a.addColorStop(1, '#7a4a62'); g.fillStyle = a; g.fillRect(0, 0, w, h); const r = rng(31); g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) g.fillRect(r() * w, r() * h * .5, 2, 2); g.fillStyle = '#fbeec2'; g.beginPath(); g.arc(790, 130, 44, 0, 7); g.fill(); for (let L = 0; L < 2; L++) for (let i = 0; i < 12; i++) { const bw = 70 + r() * 60, bh = 200 + r() * 330 - L * 90, x = i * 90 - 20 + L * 30; g.fillStyle = L ? '#1a1526' : '#2c2540'; g.fillRect(x, h - bh, bw, bh); for (let yy = h - bh + 16; yy < h; yy += 26) for (let xx = x + 10; xx < x + bw - 12; xx += 20) if (r() < .4) { g.fillStyle = r() < .8 ? '#ffcf83' : '#a9d0f0'; g.fillRect(xx, yy, 9, 13); } } }, false);
  B.panel(city, -39, 23, -39.6, 13, 12, { glow: 1 }); for (const [x, y, w, h] of [[-39, 16.4, 15, 1], [-39, 29, 15, 1], [-46, 17, 1, 12], [-32, 17, 1, 12], [-39, 17, .5, 12]]) B.box('satin:#f1e6d4', x, y, -39.4, w, h, 1, { col: false }); B.box('satin:#f1e6d4', -39, 22.7, -39.4, 13, .5, .8, { col: false });
  // fridge
  B.box('satin:#efe7d6', -5.5, .8, -34.6, 10, 24, 10.4, { round: .9 }).box('matte:#4a433b', -5.5, 17, -29.35, 9.6, .25, .1, { col: false }).box('metal:#d6dade', -9.3, 9.5, -29, .5, 6, .6, { col: false }).box('metal:#d6dade', -9.3, 18.5, -29, .5, 3.4, .6, { col: false });
  B.box('fabric:#c9583c', -2, .3, -29.1, 3, 24.7, .4, { climb: 1 }).box('fabric:#f0c050', -2, 2, -28.88, 3, .8, .05, { col: false }); // apron on the fridge
  B.sign(S.flags.friday === 2 ? 'NO MICE!!\nTHANKS FRANK' : 'PEST CONTROL\nFRIDAY!!', -4.6, 13.6, -29.33, 4.6, 3.4, { bg: '#ffe46a', fg: '#b3201a', rz: -.06 }); B.sign('milk\neggs\nMOUSE TRAPS', -5.8, 20.4, -29.33, 3.6, 3.6, { bg: '#fffaf0', fg: '#26406a', rz: .05 });
  // table with a runner you can climb
  B.box('grain:#7d5232', -28, 9, 5, 27, .7, 16); for (const s of [-1, 1]) B.box('grain:#6b4428', -28, 7.6, 5 + s * 6.6, 23, 1.4, .5, { col: false }).box('grain:#6b4428', -28 + s * 12, 7.6, 5, .5, 1.4, 12.6, { col: false }); for (const [x, z] of [[-40, -1.6], [-16, -1.6], [-40, 11.6], [-16, 11.6]]) { B.geo('grain:#6b4428', new THREE.LatheGeometry([[.3, 0], [.42, .15], [.36, .5], [.34, 1], [.5, 4.6], [.62, 5.6], [.44, 6], [.66, 6.3], [.66, 6.6], [.5, 6.8]].map(p => new THREE.Vector2(...p)), 20), x, 0, z).box('grain:#6b4428', x, 6.7, z, 1.3, 2.3, 1.3, { col: false }); W.add({ x0: x - .55, x1: x + .55, z0: z - .55, z1: z + .55, y0: 0, y1: 9 }); }
  B.box('fabric:#c23a30', -28, 9.7, 5, 27.6, .06, 6).box('fabric:#c23a30', -14.2, .5, 5, .4, 9.25, 6, { climb: 1 }).box('fabric:#c23a30', -41.8, .5, 5, .4, 9.25, 6, { climb: 1 }); for (const x of [-13.98, -42.02]) for (let i = 0; i < 5; i++) B.box('fabric:#f0c050', x, .55, 2.6 + i * 1.2, .05, 1, .5, { col: false });
  B.cyl('gloss:#e9f0f2', -28, 9.76, 5, 1.6, .3).cyl('gloss:#2f7f8c', -28, 10, 5, 1.6, 1.7, { rt: 3, open: 1, col: false }); W.add({ x: -28, z: 5, r: 2.7, y0: 9.76, y1: 11.7 }); for (const [x, y, z, c] of [[-29, 12, 5, '#d8352a'], [-27, 12, 4.4, '#e8a42c'], [-27.8, 12, 6.2, '#7aa03c'], [-28, 13, 5, '#d8352a']]) B.ball('gloss:' + c, x, y, z, 1.1);
  for (const [x, z] of [[-20, 9.4], [-36, .8]]) B.cyl('gloss:#f4efe6', x, 9.76, z, 2, .2, { rt: 2.5 }); B.box('metal:#d6dade', -17, 9.76, 9.4, .3, .08, 3.4, { col: false }); B.cyl('glass:#d8ecf2', -22.5, 9.76, 1, .55, 2.6, { rt: .75 });
  B.cyl('satin:#f5ecd6', -33.6, 9.76, 7.6, .5, 1.6).ball('glow:#ffdc90', -33.6, 11.75, 7.6, .16, { s: [1, 2.1, 1] }); B.light('#ffa64d', -33.6, 13, 7.6, 60, 34, 5);
  const chair = (x, z, d) => { B.prop('chair.dining', x, 0, z + d * .2, { ry: d < 0 ? 0 : PI, fit: [5.8, 12.4, 6.8] }); W.add({ x0: x - 2.9, x1: x + 2.9, y0: 4.2, y1: 6.05, z0: z - 2.8, z1: z + 2.8 }); for (const a of [-2.3, 2.3]) for (const b of [-2.3, 2.3]) W.add({ x: x + a, z: z + b, r: .35, y0: 0, y1: 4.4 }); W.add({ x0: x - 2.9, x1: x + 2.9, y0: 5.7, y1: 12, z0: z + d * 2.6 - .5, z1: z + d * 2.6 + .5 }); };
  chair(-34, -6.6, -1); chair(-22, -6.6, -1); chair(-34, 16.6, 1); chair(-21, 18, 1);
  B.cyl('metal:#aeb6bd', -51, 0, 22, 3, 8.4, { rt: 3.4 }); trashBag(B, -51, 14, 3.2); B.cyl('gloss:#7ba7c4', -13, 0, 34, 1.7, .8, { rt: 2.1, open: 1, col: false }).cyl('gloss:#6d4425', -13, 0, 34, 1.6, .5); // a bowl of kibble
  // living room
  B.box('rug', 27, 0, 7, 44, .16, 32, { round: .07 }); 
  B.prop('sofa.three-seat', 27, 1.1, 32.4, { ry: PI, fit: [37, 13.4, 12.6] }); for (const x of [10.6, 43.4]) for (const z of [27.4, 37.4]) B.cyl('grain:#3a2418', x, 0, z, .55, 1.5, { rt: .8, col: false }); B.solid(27, 2.4, 32, 33, 4.4, 10.6); B.solid(27, 5, 37, 33, 8.4, 3); for (const x of [10.4, 43.6]) B.solid(x, 2.4, 32, 3.4, 6.6, 11.4); for (const [x, z] of [[11, 28], [43, 28], [11, 37], [43, 37]]) W.add({ x, z, r: .6, y0: 0, y1: 2.4 });
  B.box('fabric:#b9a988', 27, .3, 25.9, 6, 6.9, .3, { climb: 1 }).box('fabric:#b9a988', 27, 7, 28.6, 6, .16, 5.6, { col: false });
  B.prop('table.coffee-rect', 27, 0, 8, { ry: PI / 2, fit: [10, 6, 20] }); B.solid(27, 5.3, 8, 20, .7, 10); for (const [x, z] of [[18, 4], [36, 4], [18, 12], [36, 12]]) B.solid(x, 0, z, .8, 5.4, .8); B.prop('plant.table', 33.6, 6, 6, { k: .8 }); W.add({ x: 33.6, z: 6, r: .7, y0: 6, y1: 7.2 }); // coffee table and its staircase of books
  B.box('fabric:#f0c050', 16.8, .3, 8, .4, 5.8, 5, { climb: 1 }).box('fabric:#f0c050', 18.6, 6, 8, 3.6, .05, 5, { col: false }).box('fabric:#c9583c', 16.57, 1, 8, .04, .6, 5, { col: false });
  [[41, 6.5, 2.55, '#c9583c'], [38.85, 9.4, 5.1, '#2f7f8c']].forEach(([x, z, h, c], i) => { for (let y = 0; y < h - .1; y += .85) B.box('satin:' + [c, '#efe2c8', '#5a4a72', '#e8a42c'][(y * 2 + i | 0) % 4], x + Math.sin(y * 9) * .1, y, z, 3.6, .82, 2.8, { col: false }); B.solid(x, 0, z, 3.6, h, 2.8); });
  B.cyl('gloss:#f4efe6', 24, 6, 7, 1.6, .15, { rt: 2 }).cyl('gloss:#d8352a', 32, 6, 9.6, .9, 1.7).box('gloss:#1c1d22', 28, 6, 11, 1, .4, 3.6, { ry: .4, col: false });
  B.prop('cabinet.wood-modern', 24, 0, -36, { fit: [27, 6.2, 6.8] }); B.solid(24, 1.2, -36, 26, 5, 7); B.box('gloss:#0b0c10', 24, 7.4, -36.6, 24, 13.6, .9).cyl('gloss:#0b0c10', 24, 6.2, -36.6, 2, 1.3); B.prop('decor.vase-ceramic', 34.6, 6.2, -35.6, { k: .8 }); B.prop('decor.vase-brass', 13, 6.2, -35.4, { k: .55 });
  const tv = B.panel(canvasTex(512, 288, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#25407c'); a.addColorStop(1, '#e57f58'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd45a'; g.beginPath(); g.arc(256, 150, 62, 0, 7); g.fill(); g.fillStyle = '#17203c'; for (let i = 0; i < 9; i++) g.fillRect(i * 60, 190 - (i * 53 % 60), 48, 120); g.fillStyle = '#fff'; g.font = '700 30px sans-serif'; g.fillText('NATURE AT NIGHT', 18, 272); }, false), 24, 14.2, -36.1, 23, 12.6, { glow: 1 });
  const tvL = B.light('#7fb2ff', 24, 13, -28, 90, 46);
  // bookcase with a curtain beside it
  B.prop('shelf.display-oak', 52.6, 0, -10, { ry: -PI / 2, fit: [20.4, 25.6, 6.6], tint: '#8a6a4c' }); const br = rng(77);
  for (let i = 1; i < 4; i++) for (let c = 0; c < 3; c++) { const y = .7 + i * 6.3, z0 = -19.4 + c * 6.45; if ((i + c) % 4 === 1) B.prop('decor.books', 53, y, z0 + 2.9, { ry: -PI / 2, fit: [5.6, 4.4, 3] }); else if ((i * 2 + c) % 5 === 0) B.prop(c ? 'decor.vase-ceramic' : 'decor.vase-brass', 52.6, y, z0 + 2.8, { k: c ? .85 : .5 }); else for (let z = z0; z < z0 + 4.6;) { const t = .35 + br() * .55, h = 3 + br() * 1.7, d = 3 + br() * .9, col = ['#6d2a22', '#24403f', '#8a6a34', '#2a3352', '#4c5632', '#b3a68c', '#4c2c44', '#1f1d1c'][br() * 8 | 0]; B.box('satin:' + col, 52.9, y, z + t / 2, d, h, t - .04, { col: false }).box('matte:#cfc4a8', 53, y + .06, z + t / 2, d - .1, h, t - .16, { col: false }).box('metal:#a98a4c', 52.9 - d / 2 - .01, y + h * .74, z + t / 2, .03, .12, t - .06, { col: false }); z += t; } } W.add({ x0: 50.6, x1: 55.4, y0: 0, y1: 25.4, z0: -19.6, z1: -.4 });
  B.box('fabric:#c98a5a', 54.4, .3, -23, 1.6, 25.8, 4.8, { climb: 1 }).box('fabric:#b87a4c', 53.6, .3, -24.4, .8, 26, .8, { col: false }).box('fabric:#b87a4c', 53.6, .3, -22, .8, 26, .8, { col: false }); B.prop('decor.vase-ceramic', 53.4, 25.6, -15, { k: 1 });
  // Christmas tree, still up
  const tx = 45, tz = -31; B.cyl('grain:#5a3a22', tx, 0, tz, .8, 4).cyl('gloss:#b3322a', tx, 0, tz, 1.7, 1.8, { rt: 2.1 }); for (let i = 0; i < 5; i++) B.geo('matte:#0c1f14', new THREE.ConeGeometry(5.2 - i * .95, 7, 12), tx, 6 + i * 3.9, tz); const cr = rng(12); B.leaves(3400, i => { const f = Math.pow(cr(), 1.35), a = cr() * 7, R = (1 - f) * 7 + .3, k = .35 + cr() * .62; return [tx + Math.sin(a) * R * k, 3.4 + f * 20.6 - k * R * .22, tz + Math.cos(a) * R * k, 1.5 + cr() * 1.1, .16, a + (cr() - .5) * 1.7, .1 + cr() * .6, ['#1e4a2e', '#2a5c38', '#173c26', '#34663c'][i % 4]]; });
  for (let i = 0; i < 60; i++) { const f = cr(), y = 3 + f * 19.5, r = (1 - f) * 7 * .93 + .4, a = i * 2.4, c = ['#ffcf5a', '#ff5a4a', '#6fd0ff', '#9af07a'][i % 4]; if (i % 3) { B.ball('glow:' + c, tx + Math.sin(a) * r, y, tz + Math.cos(a) * r, .2); if (i % 6 === 1) B.halo(c, tx + Math.sin(a) * r, y, tz + Math.cos(a) * r, 2.6, .5); } else B.ball('gloss:' + ['#d8352a', '#f0c050', '#d6dade'][i % 9 / 3 | 0], tx + Math.sin(a) * r, y - .5, tz + Math.cos(a) * r, .55); }
  B.geo('glow:#ffe48a', new THREE.OctahedronGeometry(1.1), tx, 26, tz); B.light('#ffc070', tx - 6, 8, tz + 8, 70, 40);
  for (const [x, z, w, h, c, k] of [[38, -26, 4, 2.6, '#d8352a', '#f0c050'], [42.4, -22.6, 3, 1.6, '#2f7f8c', '#fff'], [38.4, -26, 2.6, 0, '#7a8f4a', '#d8352a']]) if (h) { B.box('satin:' + c, x, 0, z, w, h, w).box('satin:' + k, x, 0, z, .5, h + .06, w + .06, { col: false }).box('satin:' + k, x, 0, z, w + .06, h + .06, .5, { col: false }); }
  // floor lamp, radiator, door, pictures
  B.cyl('metal:#2b2522', 50, 0, 20, 1.9, .5).cyl('metal:#2b2522', 50, 0, 20, .22, 19).cyl('glow:#ffdca0', 50, 18, 20, 3, 4, { rt: 1.9, col: false, open: 1 }); B.light('#ffb25e', 48, 17, 18, 220, 72, 13);
  for (let i = 0; i < 9; i++) B.box('satin:#e4dccb', -55, .8, -14 + i * 1.5, 1.9, 7, 1.1, { round: .5, col: false }); W.add({ x0: -56, x1: -54, y0: .9, y1: 7.8, z0: -15, z1: -1 });
  B.box('satin:#5a2c22', 0, 0, 39.7, 11, 25, .5, { col: false }); for (const s of [-1, 1]) { B.box('satin:#d9cfbc', s * 6.2, 0, 39.5, 1.4, 26, .9, { col: false }); for (const [y, h] of [[2, 6.6], [10, 6], [17.4, 5.6]]) B.box('satin:#5a2c22', s * 2.6, y, 39.3, 4, h, .35, { col: false }).box('satin:#4e251d', s * 2.6, y + .6, 39.15, 2.8, h - 1.2, .3, { col: false }); } B.box('satin:#d9cfbc', 0, 25, 39.5, 14.4, 1.6, 1, { col: false }).ball('metal:#a98a4c', 4.6, 11, 38.7, .6).box('metal:#a98a4c', 4.6, 9.6, 39.2, 1, 2.8, .15, { col: false }).box('metal:#a98a4c', 4.6, 14.4, 39.1, .9, .9, .3, { col: false }); B.sign('4B', 0, 20, 39.15, 3, 2, { ry: PI, fg: '#f2c230' });
  for (const [x, c, d] of [[4, '#2f6f86', '#f0c050'], [-16, '#c9583c', '#efe2c8']]) { B.prop('art.frame-landscape', x < 0 ? -30 : 27, 15, 39.6, { ry: PI, fit: [13, 8.6, .8] }); B.sign(x < 0 ? 'EAT' : 'NEW YORK', x < 0 ? -30 : 27, 19.3, 39.28, 10.4, 6, { ry: PI, bg: c, fg: d }); }
  B.prop('art.frame-small', 40, 15.5, 39.6, { ry: PI, k: 1.1 }); B.prop('art.frame-small', 16.5, 17, 39.6, { ry: PI, k: .9 });
  B.prop('plant.floor-tall', 51.8, 0, 35.8, { k: 1.15 }); W.add({ x: 51.8, z: 35.8, r: 2.1, y0: 0, y1: 5.4 }); B.prop('plant.floor-02', 3.4, 0, -36.2, { k: .9 }); W.add({ x: 3.4, z: -36.2, r: 2.2, y0: 0, y1: 4.6 }); B.prop('light.pendant-modern', -28, 21, 5, { fit: [5.6, 10, 5.6] });
  B.prop('chair.arm-modern', 51, 0, 9.5, { ry: -PI / 2 - .25 }); W.add({ x0: 47, x1: 55, y0: 4.2, y1: 6.2, z0: 5.6, z1: 13.4 }); W.add({ x0: 52.6, x1: 55, y0: 6, y1: 12, z0: 5.6, z1: 13.4 })
  hole(B, -56, 0, 32.5, PI / 2, 1.35);
  const guy = human('giant', { phone: true });
  const items = scatter(W, 5, 34, [[-54, -8, -29, 38], [-4, 54, -28, 38], [-54, -12, -39, -31.5, 12], [-40, -16, -2, 12, 10]], ['crumb', 'crumb', 'cereal', 'cereal', 'peanut', 'grape', 'popcorn', 'candy']);
  items.push({ type: 'cheddar', id: 'cheddar', x: -19.4, y: 11.4, z: -35 }, { type: 'strawberry', id: 'strawberry', x: -23.4, y: 9.76, z: 7.8 }, { type: 'heel', id: 'heel', x: 24, y: 6.15, z: 7 }, { type: 'star', id: 'star', x: 52, y: 26.1, z: -6 }, { type: 'harmonica', id: 'harmonica', x: 28, y: 0, z: 34 }, { type: 'heart', x: -45, y: 0, z: -34 }, { type: 'heart', x: 38, y: 0, z: 33 }, ...shinies('apt', [[-52, 11.05, -34], [-5.5, 24.8, -34], [27, 6.9, 31], [53.5, .2, 12], [-32, 0, -34]]));
  const place = {
    title: 'Apartment 4B', sub: 'The giant is still awake', bg: '#0d0a10', fog: [70, 190], hemi: ['#ffcf9e', '#40303a', .17], sun: ['#ffe0b4', 6, [-24, 36, 19]], env: .045, lamps: .42, look: { ex: .82, dark: 2.2, dust: .011, sat: .56 }, music: 'sneak',
    spawn: { default: [-53.4, 32.5, PI / 2] }, exits: [{ to: 'burrow', x: -56, y: 0, z: 32.5, r: 1.7, label: 'Slip back behind the wall', from: 'apartment' }], npcs: [], items,
    spots: [{ id: 'note', x: -5, y: 0, z: -28, r: 2.6, label: 'Read the note on the fridge', on: () => !S.flags.friday && !S.flags.note_read, use: () => { S.flags.note_read = 1; G.log('New favour: Pest control Friday'); G.toast(S.stage < 3 ? '"PEST CONTROL FRIDAY!!" Bodkin should hear about this, once supper is safe.' : '"PEST CONTROL FRIDAY!!" That is tonight. Tell Bodkin.'); } }],
    traps: S.flags.friday === 2 ? [] : [[-12, -26], [-50, 6], [6, 30], [31, -28.5], [-44, 34]],
    hunters: [{ name: 'The Giant', mesh: guy, path: [[-46, -20], [-8, -20], [-2, 22], [34, 20.5, 36, 32], [-4, 23], [-28, 24, -28, 6], [-46, 24.5], [-49, -4]], speed: 6.5, chase: 10.5, night: .2, sight: 40, fov: .75, eye: 18, r: 2, h: 22, reach: 3, dmg: 1, hear: 18, human: 1, bark: ['Is that a MOUSE?!', 'Not again. NOT AGAIN.', 'I HAVE A BROOM.'], lostSay: ['I know you\'re in here.', 'Come out, come out.', 'Under there, are you?'] }],
    roomba: { mesh: roomba(), x: 10, z: 18, a: .7, area: [-2, 48, -26, 25] },
    update(t) { const f = .75 + .25 * Math.sin(t * 5.1) * Math.sin(t * 1.7); tvL.intensity = 90 * f; tv.material.color.setScalar(.75 + .25 * f); },
  }
  return S.flags.friday === 1 ? fridayNight(B, G, place) : place;;
}

/* ============ Mulberry Street ============ */
export function street(B, G) {
  const W = B.world, S = G.S, Y = 1.2; W.bounds = [-148, 148, -43.4, 95.4];
  slab(B, 'asphalt', -160, 160, -8, 60); B.box('concrete', 0, 0, -26, 320, Y, 36).box('concrete', 0, 0, 78, 320, Y, 36).box('concrete:#cfcac2', 0, 0, -7.7, 320, Y + .02, 1).box('concrete:#cfcac2', 0, 0, 59.7, 320, Y + .02, 1);
  for (let x = -145; x < 150; x += 14) B.box('matte:#e8c04a', x, 0, 35, 7, .03, .8, { col: false, noShadow: 1 }); for (let i = 0; i < 9; i++) B.box('matte:#e6e4de', -14, 0, -4 + i * 7.4, 12, .03, 3.4, { col: false, noShadow: 1 });
  for (const [x, s] of [[-14, 1], [80, 1], [-110, 1]]) { B.ramp('concrete', x, 0, -4.6, x, Y, -8, 7); B.ramp('concrete', x, 0, 56.6, x, Y, 60, 7); }
  facade(B, -160, -85, -44, 1, '#c9b0a0', 118, 1, { ground: 1 }); facade(B, -63, -10, -44, 1, '#ffffff', 98, 2, { from: 30 }); facade(B, -10, 52, -44, 1, '#d9a28a', 112, 3, { from: 34 }); facade(B, 52, 160, -44, 1, '#b5a7a8', 126, 4, { ground: 1 });
  facade(B, -160, -32, 96, -1, '#c4a99c', 104, 5, { ground: 1 }); facade(B, -32, 34, 96, -1, '#e8c0a4', 92, 6, { from: 34 }); facade(B, 34, 104, 96, -1, '#a8a0a6', 120, 7, { ground: 1 });
  fireEscape(B, -110, -44, 1); fireEscape(B, 84, -44, 1); fireEscape(B, -84, 96, -1); fireEscape(B, 66, 96, -1);
  // brownstone stoop above the burrow
  for (let i = 0; i < 6; i++) B.box('concrete:#a8806a', -36, Y, -42 + (5 - i) * 2.1 - 1, 13, 1.7 * (i + 1), 2.1); door(B, -36, 11.3, -43.9, 1, '#5a1f22', 14); for (const x of [-43.4, -28.6]) { B.box('concrete:#a8806a', x, Y, -37.4, 1.8, 7.4, 13); B.ball('concrete:#a8806a', x, 9.8, -32, 1.3); }
  hole(B, -53, Y, -44, 0, 1.6); 
  // pizza shop
  B.box('satin:#8e1f1b', 20, Y, -43.6, 56, 29, 1, { col: false }); B.panel(shop(0), 10, 16, -42.95, 26, 14, { glow: 1 }); B.panel(shop(1), 38, 16, -42.95, 14, 14, { glow: 1 }); for (const [x, w] of [[10, 26], [38, 14]]) { for (const y of [8.6, 22.6]) B.box('satin:#6e1713', x, y, -42.7, w + 1.4, .8, 1, { col: false }); for (const s of [-1, 1]) B.box('satin:#6e1713', x + s * (w / 2 + .3), 9, -42.7, .7, 14, 1, { col: false }); for (let i = 0; i < Math.round(w / 6.5); i++) B.box('satin:#7a1a16', x - w / 2 + (i + .5) * w / Math.round(w / 6.5), 2.6, -42.9, 5.2, 4.8, .5, { col: false }); } B.sign('PIZZA', 38, 19, -42.5, 11, 4, { glow: 1, fg: '#ff5a3a', neon: 1 }); B.box('satin:#6e1713', 27, Y, -42.8, 6.4, 22, .5, { col: false }).box('glow:#c98a4a', 27, 8, -42.5, 4.6, 13, .1, { col: false }).box('metal:#c3c7cc', 24.9, 9, -42.1, .3, 4, .3, { col: false }); B.sign("FAMOUS SAL'S\nORIGINAL FAMOUS PIZZA", 20, 28.4, -42.9, 50, 8.4, { glow: 1, bg: '#b3201a', fg: '#ffe9a8' }); for (const x of [3, 10, 17]) B.box('matte:#4a1c14', x, 9, -42.8, .5, 14, .3, { col: false }); B.light('#ffb45a', 18, 14, -34, 170, 60);
  // alley mouth
  B.box('brick:#8a7a78', -74, 0, -56, 26, 90, 1).box('brick:#c9b0a0', -85.4, 0, -50, 1, 90, 14).box('brick', -62.6, 0, -50, 1, 90, 14); for (let i = 0; i < 12; i++) B.box('metal:#23262b', -84 + i * 1.85, Y, -44, .4, 20, .4, { col: false }); B.box('metal:#23262b', -74, 19, -44, 21, .5, .5, { col: false }).box('metal:#23262b', -74, 5, -44, 21, .5, .5, { col: false }); B.sign('NO DUMPING', -78, 12, -43.7, 8, 4, { bg: '#f2ead8', fg: '#b3201a' }); hole(B, -74, Y, -43.6, 0, 1.9, '#9adf7a');
  // bodega
  B.box('satin:#1f5a46', 1, Y, 95.4, 62, 30, 1, { col: false }); B.panel(shop(2), -13, 16, 94.7, 24, 16, { glow: 1, ry: PI }); B.panel(shop(3), 18, 16, 94.7, 20, 16, { glow: 1, ry: PI }); for (const [x, w] of [[-13, 24], [18, 20]]) { for (const y of [7.4, 23.8]) B.box('satin:#17442f', x, y, 94.5, w + 1.4, .8, 1, { col: false }); for (const s of [-1, 0, 1]) B.box('satin:#17442f', x + s * (w / 2 + .3), 8, 94.5, .6, 16, .9, { col: false }); } B.box('gloss:#1a2420', 3.4, Y, 94.8, 7, 23, .3, { col: false }); B.geo('satin:#e8b41e', new THREE.BoxGeometry(62, .8, 13), 1, 27.4, 89.6, { rx: -.35 }); B.sign('LUCKY 7 DELI & GROCERY', 1, 30.4, 82.9, 60, 5.4, { ry: PI, glow: 1, bg: '#e8b41e', fg: '#a11d18' });
  for (let i = 0; i < 22; i++) B.box('satin:' + ['#d8352a', '#f0c050', '#7aa03c', '#6fb0d8'][i % 4], -22 + (i % 11) * 1.9, 8.2 + (i / 11 | 0) * 4, 94.4, 1.5, 3.3, .4, { col: false }); B.sign('OPEN', 18, 19, 94.4, 9, 3.4, { ry: PI, glow: 1, fg: '#ff4a3a', neon: 1 }); B.light('#ffd890', 4, 16, 82, 220, 66);
  for (const [x, c] of [[-22, '#b8611f'], [-17, '#66802f'], [-12, '#8f2a20']]) { B.box('grain:#a87a4e', x, Y, 89, 4.6, 5, 5); for (let i = 0; i < 9; i++) B.geo('satin:' + c, lump(.72, (a, b, d) => .97 + .05 * noise(a * 4 + i, b * 4, d * 4) - .16 * Math.max(0, b - .82) * 5, 22), x - 1.3 + (i % 3) * 1.3, Y + 5.3, 87.7 + (i / 3 | 0) * 1.3, { ry: i }).geo('bark', new THREE.CylinderGeometry(.035, .05, .4, 5), x - 1.3 + (i % 3) * 1.3, Y + 6.05, 87.7 + (i / 3 | 0) * 1.3, { rz: .3 }); }
  B.box('metal:#8f979e', 26, Y, 80, 11, .5, 9).box('metal:#6c747b', 26, Y + .5, 80, .3, .1, 9, { col: false }); hole(B, 26, Y + .5, 84.4, PI, 1.7, '#ffd23f'); B.box('metal:#7c848b', 26, Y + .5, 85.6, 6, 5, 1.6);
  // park gate, subway steps
  B.box('concrete:#b8a890', 112, Y, 93, 5, 26, 5).box('concrete:#b8a890', 142, Y, 93, 5, 26, 5); for (let i = 0; i < 14; i++) B.box('metal:#1c2a24', 115 + i * 1.95, Y, 94.6, .4, 17, .4, { col: false }); B.sign('TOMPKINS GREEN', 127, 25, 94, 25, 5, { ry: PI, bg: '#1c4a34', fg: '#f0e6c8' }); hole(B, 127, Y, 95.2, PI, 2.2, '#a8d8ff');
  B.box('metal:#1f5a3c', 100, Y, -20, 24, 6, .7).box('metal:#1f5a3c', 100, Y, -36, 24, 6, .7).box('metal:#1f5a3c', 112, Y, -28, .7, 6, 16).box('matte:#0c0c10', 101, Y, -28, 22, .06, 15, { col: false }); for (const z of [-20, -36]) { B.cyl('metal:#1f5a3c', 88, Y, z, .5, 15).ball('glow:#7af0a0', 88, 17.6, z, 1.6); B.halo('#7af0a0', 88, 17.6, z, 9, .5); } B.sign('SUBWAY\nCRUMB ST', 100, 12, -19.4, 15, 5, { bg: '#101014' }); hole(B, 111.4, Y, -28, -PI / 2, 2.4, '#ffe49a');
  // street furniture
  lamp(B, -70, -12, Y); lamp(B, 60, -12, Y); lamp(B, -40, 64, Y); lamp(B, 90, 64, Y, false); lamp(B, -130, -12, Y, false); lamp(B, 125, -12, Y, false);
  hydrant(B, -4, Y, -13);
  for (const [x, z] of [[-90, -14], [36, -14], [-90, 68], [54, 68]]) { B.cyl('bark', x, Y, z, 1.5, 34, { rt: .9 }).box('matte:#2c221c', x, Y, z, 8, .08, 8, { col: false }); const r = rng(x * 3 + z); for (let i = 0; i < 9; i++) { const a = r() * 7, y = 20 + r() * 14, l = 6 + r() * 8; B.cable('bark', [[x, y, z], [x + Math.sin(a) * l * .5, y + 4, z + Math.cos(a) * l * .5], [x + Math.sin(a) * l, y + 10, z + Math.cos(a) * l]], .3); } for (let i = 0; i < 40; i++) { const a = i * .6, y = Y + 4 + i * .5; B.ball('glow:#ffd98a', x + Math.sin(a) * 1.4, y, z + Math.cos(a) * 1.4, .15); } B.halo('#ffc060', x, 14, z, 14, .35); }
  // hot dog cart, milk crates, news boxes, bins, bags
  cart(B, 58, Y + 3, -25, 14, ['HOT DOGS', '2 for $9 · kraut free'], '#8c1f18', ['#9a2a20', '#c9a548']);
  crate(B, '#26487a', -20, Y, -26, 4.4, 4, 4.4); crate(B, '#8a3a2c', -15.9, Y, -26.4, 3.6, 2, 3.6); B.solid(-20, Y, -26, 4.4, 4, 4.4); B.solid(-15.9, Y, -26.4, 3.6, 2, 3.6); B.box('matte:#1b1c20', -20, Y + 3.8, -26, 4, .2, 4, { col: false });
  newsBox(B, 76, Y, -12, '#8f261d', 'THE CRUMB', ['MOUSE SEEN', 'IN 4B, AGAIN']); newsBox(B, 81, Y, -12, '#264a7a', 'DAILY PEST', ['GIANT CALLS', 'EXTERMINATOR']);
  for (const [x, z] of [[-62, 76], [48, -36], [-120, -30]]) basket(B, x, Y, z);
  for (const [x, z, s] of [[-102, -36, 3.6], [-96, -38, 3], [-99, -31, 3.3], [-106, -30, 3], [-68, 84, 3.4], [-74, 88, 3.8], [-66, 90, 3], [70, 88, 3.6], [76, 90, 3.2], [30, -38, 3]]) trashBag(B, x, z, s, Y); carton(B, -110, Y, -37, 6, 5, 5); carton(B, -81, Y, 86, 7, 4, 6); carton(B, 82, Y, 88, 5, 6, 5);
  for (const [x, z, r] of [[-120, -10, 7], [10, -10, 8], [44, 62, 8], [-100, 62, 9], [120, -40, 6], [-12, 92, 4]]) snowPile(B, x, z, r, Y);
  // parked cars
  for (const [x, c, d] of [[-108, '#7a2a2a', 1], [-46, '#2f5a7a', 1], [32, '#d9d4c8', 1], [88, '#3a5a44', -1]]) { const m = car({ c }); m.position.set(x, 0, 2.5); m.rotation.y = d * PI / 2; B.scene.add(m); W.add({ x0: x - 20, x1: x + 20, y0: 2.3, y1: 15.4, z0: -6, z1: 11 }); for (const a of [-13, 13]) for (const b of [-7.2, 7.2]) W.add({ x0: x + a - 3, x1: x + a + 3, y0: 0, y1: 5, z0: 2.5 + b - 1.2, z1: 2.5 + b + 1.2 }); }
  const items = scatter(W, 8, 46, [[-145, 145, -40, -10], [-145, 145, 62, 92], [-145, 145, -6, 58]], ['crumb', 'peanut', 'popcorn', 'pretzel', 'candy', 'cereal', 'grape']);
  if (S.flags.dealt_pizza !== true) items.push({ type: 'pizza', id: 'pizza', x: -56, y: Y, z: 81 });
  items.push({ type: 'fry', id: 'fry1', x: 66, y: Y, z: -18 }, { type: 'fry', id: 'fry2', x: -46, y: 0, z: 2 }, { type: 'fry', id: 'fry3', x: 58, y: Y, z: 80 }, { type: 'heart', x: 32, y: 0, z: 2 }, { type: 'heart', x: -81, y: Y, z: 91 }, ...shinies('str', [[-36, 11.5, -41.5], [-108, 0, 3], [122, Y, -34], [-140, Y, 88], [26, 0, 35]]));
  const coat = [['jacket'], ['suit'], ['jacket', { tint: '#8d97b8' }], ['suit', { tint: '#b99a7c', scale: .97 }], ['jacket', { tint: '#c9a08a', scale: 1.04 }]], coatP = i => human(...coat[i]);
  B.prop('outdoor.table-set', 4, Y, -36, { ry: .3 }); for (const [x, z] of [[-10, -41], [47, -41]]) { B.prop('planter.box-low', x, Y, z); B.solid(x, Y, z, 11, 4.6, 5); B.prop('plant.floor-02', x - 2, Y + 3.2, z, { k: .55 }); B.prop('plant.floor-02', x + 2.4, Y + 3, z, { k: .5, ry: 2 }); }
  return {
    title: 'Mulberry Street', sub: 'Look both ways. Then look up.', bg: '#1b2038', fog: [90, 300], hemi: ['#8ea6e0', '#4a3a3c', .3], sun: ['#c4cfee', 2.4, [30, 52, 38]], env: .08, lamps: .75, look: { ex: 1.2, dark: 1.5, dust: .0066, sat: .6 }, snow: 1, music: 'street', outdoor: 1,
    spawn: { default: [-53, -40.5, 0], burrow: [-53, -40.5, 0], alley: [-74, -39.5, 0], bodega: [26, 78, PI], park: [127, 90, PI], subway: [105, -28, -PI / 2] },
    exits: [{ to: 'burrow', x: -53, y: Y, z: -44, r: 2, label: 'Home, behind the baseboard' }, { to: 'alley', x: -74, y: Y, z: -44, r: 2.2, label: 'Enter the alley', lock: () => S.stage < 4 && 'Knuckles folds his arms. Nobody walks in for free.' }, { to: 'park', x: 127, y: Y, z: 95.4, r: 2.6, label: 'Into Tompkins Green', lock: () => S.stage < 5 && 'Squirrel country. You have no business there yet.' }, { to: 'subway', x: 111.4, y: Y, z: -28, r: 2.8, label: 'Down to the subway', lock: () => S.stage < 7 && 'The turnstile rats want a MetroCard.' }, { to: 'bodega', x: 26, y: Y + .5, z: 84.4, r: 2.2, label: 'Through the cellar hatch', lock: () => S.stage < 9 && 'Locked. There must be a key somewhere.' }],
    npcs: [
      { id: 'knuckles', name: 'Knuckles', tribe: 'rats', x: -70, y: Y, z: -39, ry: .5, mesh: rodent({ back: '#4d4541', belly: '#93857b', fat: 1.35, scale: 1.75, sit: .75, ear: .8, gear: ['cap'] }) },
      { id: 'duchess', name: 'Duchess', tribe: 'pigeons', x: -20, y: Y + 4, z: -26, ry: .8, mesh: pigeon({ gear: ['pearls'] }) },
    ], items, cars: [{ z: 24, dir: 1, sp: 44, c: '#f2b91e', taxi: 1, x: -150, on: 1 }, { z: 24, dir: 1, sp: 44, c: '#8d2f33', x: 40, on: 1 }, { z: 46, dir: -1, sp: 50, c: '#f2b91e', taxi: 1, x: 120, on: 1 }, { z: 46, dir: -1, sp: 50, c: '#d9d4c8', x: -90, on: 1 }].map(c => ({ ...c, mesh: car(c) })),
    walkers: [[-20, 1, 6, 0], [-23, -1, 7, 1], [74, 1, 6.5, 2], [70, -1, 7.5, 3], [-16.5, 1, 5.5, 4]].map(([z, d, sp, i]) => ({ z, dir: d, sp, y: Y, x: -120 + i * 57, mesh: coatP(i) })),
  };
}

/* ============ the Heap ============ */
export function alley(B, G) {
  const W = B.world, S = G.S; W.bounds = [-24, 24, -72, 70]; const ar = rng(17); slab(B, 'asphalt:#c9c4c4', -26, 26, -74, 72);
  for (const s of [-1, 1]) { B.box(s < 0 ? 'brick' : 'brick:#d0b0a4', s * 26, 0, 0, 4, 110, 148); for (let z = -60; z < 66; z += 21) for (let y = 26; y < 90; y += 20) sash(B, (u, v, out, a, b, d, spec) => B.box(spec, s * (24 - out), v, u, d, b, a, { col: false }), (i, u, v, out, a, b) => B.pane(i, s * (24 - out), v, u, a, b, -s * PI / 2), z, y, ar, { deep: 0, frame: s < 0 ? '#4a4038' : '#b9b2a4', stone: '#a89a88', bars: s < 0 ? 0 : 1, head: s < 0 ? 0 : 1 }); }
  B.box('brick:#a89a98', 0, 0, -74, 52, 110, 4).box('brick:#a89a98', 0, 24, 72, 52, 86, 4); B.box('gloss:#0e1220', 0, 0, 71, 52, 24, 1); B.halo('#8fb0ff', 0, 10, 69, 30, .4); hole(B, 0, 0, 70, PI, 2, '#8fb8ff');
  const dump = (x, z, ry, c = '#2c5a44') => { const a = Math.abs(Math.sin(ry)) > .5, w = a ? 10 : 20, d = a ? 20 : 10; B.box('satin:' + c, x, 1.2, z, w, 10, d).box('matte:#1b1e22', x, 11.2, z, w + .6, .7, d + .6); for (const i of [-.4, 0, .4]) B.box('satin:#244a38', x + (a ? 5.1 : i * 20), 1.6, z + (a ? i * 20 : 5.1), a ? .4 : .9, 9, a ? .9 : .4, { col: false }); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('matte:#17171a', x + i * (w / 2 - 1), 0, z + j * (d / 2 - 1), .6, 1.2); };
  dump(-17.5, 34, PI / 2); B.box('fabric:#efe2c8', -11.9, .3, 38, .5, 11.8, 3, { climb: 1 }); dump(17.5, 8, PI / 2, '#35506a');
  // Don Provolone's hall: a dumpster on its side
  const D = -58, dc = 'satin:#7a2c28'; B.box(dc, 0, 0, D, 30, .5, 24).box(dc, 0, 16, D, 30, .6, 24).box(dc, -15, 0, D, .7, 16.4, 24).box(dc, 15, 0, D, .7, 16.4, 24).box(dc, 0, 0, D - 12, 30, 16.4, .7); B.ramp('grain:#a87a4e', 0, 0, D + 15.4, 0, .5, D + 12, 7);
  B.sign('THE HEAP', 0, 19.2, D + 12.2, 22, 4.6, { fg: '#ffd23f', bg: '#1a1012' }); B.box('fabric:#8a2f3c', 0, .5, D - 8, 7, 2.4, 5, { round: .6 }).box('fabric:#8a2f3c', 0, 2, D - 10.4, 7, 6, 1.6, { round: .7 }).box('fabric:#9c3a48', -3.6, .5, D - 8, 1.6, 4, 5, { round: .6 }).box('fabric:#9c3a48', 3.6, .5, D - 8, 1.6, 4, 5, { round: .6 });
  for (const [x, z] of [[-11, -50], [11, -50], [-8, -67], [8, -67]]) { candle(B, '#cfc3a6', x, .5, z, .5, 2.4); W.add({ x, z, r: .5, y0: .5, y1: 2.9 }); B.halo('#ffae4a', x, 3.5, z, 6, .4); } B.light('#ff9a48', 0, 9, D + 1, 130, 40); for (const x of [-12, 12]) { carton(B, x, .5, -62, 4, 3, 5); trashBag(B, x * .95, -68, 2.2, .5); }
  for (let i = 0; i < 14; i++) bottleCap(B, ['#a88a35', '#93352a', '#8595a0'][i % 3], -7 + (i * 37 % 15), .5, D - 3 + (i * 23 % 9));
  // trash mountains, crates, pallets
  for (const [x, z, s, y] of [[-19, 14, 4, 0], [-14, 17, 3.2, 0], [-20, 20, 3.4, 0], [-17, 16, 3, 5], [19, -8, 4, 0], [14.6, -11, 3.2, 0], [19, -15, 3.6, 0], [17.4, -11, 3, 5.2], [-20, -30, 4, 0], [-15.6, -34, 3.4, 0], [-20, -37, 3.6, 0], [20, -36, 4, 0], [18, 44, 3.6, 0], [20, 50, 3.2, 0], [15, 49, 3, 0]]) trashBag(B, x, z, s, y, ['#17181c', '#24262c', '#e4e2da', '#1c2a24'][(x + 40) % 4 | 0]);
  carton(B, 15, 0, 28, 9, 6, 7); carton(B, 16, 6, 28.6, 6, 5, 5); carton(B, 11, 0, 33.4, 5, 3, 4); carton(B, -14, 0, 52, 8, 5, 8); carton(B, -8.6, 0, 55, 4, 2.4, 4); for (let i = 0; i < 4; i++) B.box('grain:#b58a5a', -18, i * 1.1, -16, 9, .5, 9, { col: false }); B.solid(-18, 0, -16, 9, 3.8, 9, { climb: 1 });
  B.prop('chair.shell-stacking', -8.6, 0, 47, { ry: 2.4 }); B.prop('stool.bar-metal', 10.4, 1.4, 20.6, { ry: .6 }).rotation.z = 1.35; B.prop('planter.box-low', 21, 0, 58, { ry: PI / 2 }); B.solid(21, 0, 58, 5, 5, 11.4);
  // Patty's stall
  B.box('card', -16, 0, -3, 7, 2, 3.4).box('grain:#b58a5a', -19, 0, -3, .4, 8, .4, { col: false }).box('grain:#b58a5a', -12.8, 0, -1.6, .4, 7, .4, { col: false }).geo('fabric:#e8a42c', new THREE.BoxGeometry(9, .2, 7), -16, 7.4, -3, { rx: .2 }); B.sign("PATTY'S PRE-OWNED", -16, 6.3, .7, 8.4, 1.5, { bg: '#7a2320', fg: '#ffe7b0' }); for (let i = 0; i < 9; i++) B.ball((i % 2 ? 'gloss:' : 'metal:') + ['#53c7e8', '#f2c230', '#ef4a5a', '#d6dade'][i % 4], -18.8 + i * .7, 2.25, -2.4 - (i % 3) * .5, .24); B.halo('#ffc060', -16, 6, -1, 8, .4);
  // drainpipe to a ledge
  B.cyl('metal:#6a5a4c', 22.6, 0, -24, .8, 40, { climb: 1 }).box('metal:#1f1d20', 20.7, 21, -29, 5.8, .5, 9).box('metal:#1f1d20', 21, 20.6, -22, 5, .5, 4).box('metal:#1f1d20', 18, 21, -29, .2, 4, 9, { col: false }); B.box('fabric:#e8579a', 17.5, .3, -29, .5, 21.3, 3, { climb: 1 });
  B.box('metal:#3a3d42', 0, 0, 20, 6, .1, 6, { col: false }); for (let i = 0; i < 5; i++) B.box('matte:#0a0a0c', -2 + i, .1, 20, .4, .02, 5, { col: false });
  B.light('#7fe0a0', -8, 24, 34, 150, 60); B.sign('CHOP SUEY', -23.6, 30, 34, 16, 5, { ry: PI / 2, glow: 1, fg: '#6af0a4', neon: 1 }); B.light('#ff6a8a', 12, 26, -14, 170, 62); B.sign('BAR', 23.6, 34, -14, 10, 6, { ry: -PI / 2, glow: 1, fg: '#ff5a86', neon: 1 }); B.light('#ffb765', 0, 24, 58, 110, 50);
  for (const [x, z, r] of [[-20, 60, 6], [20, 62, 5], [10, 0, 4], [-20, -48, 5]]) snowPile(B, x, z, r);
  const cl = []; for (let i = 0; i <= 12; i++) cl.push([-24 + i * 4, 44 - Math.sin(i / 12 * PI) * 4, 4]); B.cable('matte:#d8d4cc', cl, .12); for (let i = 2; i < 11; i++) B.box('fabric:' + ['#d8352a', '#efe2c8', '#2f7f8c', '#f0c050'][i % 4], -24 + i * 4, 34, 4, 2.8, 5, .15, { col: false });
  const items = scatter(W, 14, 40, [[-22, 22, -44, 66], [-13, 13, -68, -47]], ['pretzel', 'popcorn', 'peanut', 'candy', 'grape', 'crumb']); items.push({ type: 'heart', x: 20, y: 0, z: 36 }, { type: 'heart', x: -20, y: 0, z: 46 }, ...shinies('aly', [[16, 11, 28.6], [20.6, 21.5, -31], [-17.5, 12, 34], [12, 3.5, -62], [-18, 3.9, -16]]));
  const thug = (i) => rodent({ back: ['#3f3936', '#5a4e48'][i], belly: '#857870', fat: 1.2, scale: 1.6, ear: .8, gear: [i ? 'scarf=#d8352a' : 'cap=#222222'] });
  const vis = !S.flags.heap_ok;
  return {
    title: 'The Heap', sub: 'Rat country. Mind your manners.', bg: '#120f1c', fog: [60, 210], hemi: ['#7f8cc4', '#4a3230', .3], sun: ['#aebce8', 2.2, [14, 60, 30]], env: .08, lamps: .7, look: { ex: 1.25, dark: 1.5, dust: .0088, sat: .6 }, snow: 1, music: 'heap', outdoor: 1,
    spawn: { default: [0, 66.5, PI] }, exits: [{ to: 'street', x: 0, y: 0, z: 70, r: 2.4, label: 'Back to Mulberry Street', from: 'alley' }],
    npcs: [
      { id: 'don', name: 'Don Provolone', tribe: 'rats', x: 0, y: 2.9, z: D - 7.4, ry: 0, r: 7, mesh: rodent({ back: '#4a4442', belly: '#8d8078', fat: 1.5, scale: 3, sit: .85, ear: .8, gear: ['fedora', 'chain'] }) },
      { id: 'patty', name: 'Pawnshop Patty', tribe: 'rats', x: -16, y: 0, z: -6.2, ry: .1, r: 7, mesh: rodent({ back: '#7a5a48', belly: '#c4a48e', scale: 1.7, sit: .75, gear: ['pearls', 'glasses'] }) },
      { id: 'filbert', name: 'Filbert', tribe: 'squirrels', x: 11, y: 3, z: 33.4, ry: -1.4, show: () => !S.flags.filbert, mesh: rodent({ back: '#8a5a34', belly: '#f0dcc0', tail: 'bushy', sit: .9, scale: 1.25, gear: ['scarf=#e8a42c'] }) },
      { id: 'thugA', name: 'Two-Tone', tribe: 'rats', x: -8, y: .5, z: -50, ry: .6, mesh: rodent({ back: '#5a4e48', belly: '#857870', fat: 1.2, scale: 1.6, sit: .7, ear: .8, gear: ['scarf=#d8352a'] }) },
    ], items,
    hunters: vis ? [0, 1].map(i => ({ name: 'Heap guard', mesh: thug(i), path: i ? [[12, -30], [-10, -24], [6, -2], [10, -26]] : [[-6, 40], [8, 22], [-4, 4], [-8, 26]], speed: 5.5, chase: 11.5, sight: 26, fov: .8, eye: 1.6, r: .7, h: 1.6, reach: 1.8, dmg: 1, hear: 14, night: .4, rat: 1, bark: ['Ay! Toll-dodger!', 'Get back here, crumb!', 'Boss! We got a sneaker!'] })) : [],
  };
}

/* ============ Tompkins Green ============ */
export function park(B, G) {
  const W = B.world, S = G.S, r = rng(41); W.bounds = [-95, 95, -95, 95]; slab(B, 'grass', -130, 130, -130, 130);
  slab(B, 'concrete:#d9d0c4', -7, 7, -95, 95, .06); slab(B, 'concrete:#d9d0c4', -95, 95, 18, 32, .05); slab(B, 'concrete:#d9d0c4', -58, -32, 12, 38, .055);
  for (const [a, b, c, d] of [[-95, 95, -96, -95], [-95, 95, 95, 96], [-96, -95, -95, 95], [95, 96, -95, 95]]) { const X = b - a > 2; for (let i = X ? a : c; i < (X ? b : d); i += 3) B.box('metal:#16211c', X ? i : a, 0, X ? c : i, .4, 15, .4, { col: false }); B.box('metal:#16211c', (a + b) / 2, 13, (c + d) / 2, b - a, .5, d - c, { col: false }); }
  skyline(B); grass(B, [[-7, 7, -95, 95], [-95, 95, 18, 32], [-58, -32, 12, 38]], [52, -18, 20]);
  const tree = (x, z, R, h) => { B.cyl('bark', x, 0, z, R, h, { rt: R * .55, climb: 1 }); for (let i = 0; i < 6; i++) { const a = i * 1.05 + x; B.cable('bark', [[x + Math.sin(a) * R * .7, 1.6, z + Math.cos(a) * R * .7], [x + Math.sin(a) * R * 1.4, .7, z + Math.cos(a) * R * 1.4], [x + Math.sin(a) * R * 2.1, -.2, z + Math.cos(a) * R * 2.1]], R * .22); } for (let i = 0; i < 12; i++) { const a = r() * 7, y = h * (.45 + r() * .5), l = h * (.25 + r() * .25); B.cable('bark', [[x, y, z], [x + Math.sin(a) * l * .5, y + l * .3, z + Math.cos(a) * l * .5], [x + Math.sin(a) * l, y + l * .75, z + Math.cos(a) * l]], R * .13); twigs(B, [x + Math.sin(a) * l * .5, y + l * .3, z + Math.cos(a) * l * .5], [x + Math.sin(a) * l, y + l * .75, z + Math.cos(a) * l], 9, l * .4, r); } snowPile(B, x + R, z, R * 1.6); };
  for (const [x, z, R] of [[-70, -30, 3.4], [-40, -60, 4], [-22, -20, 3], [45, -70, 3.6], [75, -45, 4], [30, 5, 3], [70, 10, 3.4], [-75, 60, 4], [-30, 70, 3.2], [35, 72, 3.6], [80, 70, 3.8], [-85, 0, 3]]) tree(x, z, R, 36 + R * 3);
  // the Great Oak
  const ox = 12, oz = -58; tree(ox, oz, 9.5, 74); B.box('grain:#a87a4e', ox, 20, oz + 12, 11, .7, 7).geo('matte:#1a0f0a', new THREE.CircleGeometry(3, 24), ox, 24, oz + 8.6, { s: [1, 1.25, 1] }).geo('bark', new THREE.TorusGeometry(3.2, .5, 8, 24), ox, 24, oz + 8.5, { s: [1, 1.25, 1] }); B.box('matte:#d8b878', ox + 4.4, .3, oz + 15.7, .7, 20.5, .5, { climb: 1 }); B.halo('#ffb14a', ox, 24, oz + 9.5, 12, .5); B.light('#ffb45a', ox, 14, oz + 20, 170, 55);
  B.cyl('bark', ox, 0, oz + 22, 2.6, 2.4).cyl('grain:#d9b483', ox, 2.4, oz + 22, 2.4, .08, { col: false }); B.sign('ACORN EXCHANGE\nEST. LAST AUTUMN', ox - 9, 5.6, oz + 13, 9, 3, { bg: '#5e4128', fg: '#ffe0a0' }); B.box('grain:#8a6242', ox - 9, 0, oz + 12.8, .5, 5, .4); for (let i = 0; i < 14; i++) { const x = ox + 5 + (i % 4) * .7, y = .4 + (i / 8 | 0) * .6, z = oz + 21 + (i % 3) * .7, o = { rx: i * 1.1, rz: i * 2.3 }; B.geo('satin:#7a4c22', turned([[0, -.5], [.04, -.47], [.2, -.36], [.33, -.1], [.33, .14], [0, .14]], 18), x, y, z, o).geo('bark', turned([[.36, .08], [.39, .16], [.3, .34], [.06, .42], [.05, .62], [0, .62]], 18), x, y, z, o); }
  // statue where the pigeons sit
  B.box('concrete', -45, 0, 25, 13, 2, 13).box('concrete:#c9c4ba', -45, 2, 25, 9, 9, 9).box('concrete', -45, 11, 25, 10, 1, 10); statue(B, -45, 12, 25); B.box('matte:#3d5a34', -39.7, 2, 25, .5, 10.2, 3, { climb: 1 }); B.sign('J. P. CRUMBWELL\nHE FED THE BIRDS', -45, 7, 29.56, 7.6, 3, { bg: '#4a6a5a', fg: '#e8e0c8' });
  const pig = [[-41, 12, 28], [-49, 12, 28.4], [-38, 0, 33], [-51, 2, 31], [-36, 0, 29], [-45, 26.4, 25]]; for (const [i, p] of pig.entries()) { const m = pigeon({ c: ['#8f97a5', '#b8b0a8', '#6a7080'][i % 3] }); m.position.set(...p); m.rotation.y = i * 1.4; B.scene.add(m); (G.idle ||= []).push(m); }
  const bench = (x, z, ry) => { const a = Math.abs(Math.sin(ry)) > .5, s = Math.cos(ry) || Math.sin(ry), at = (u, y, o, w, h, d, spec, q) => B.box(spec, x + (a ? s * o : u), y, z + (a ? u : s * o), a ? d : w, h, a ? w : d, { col: false, ...q }); for (let i = 0; i < 5; i++) at(0, 5, -2.2 + i * 1.1, 18, .45, .9, 'grain:#5d6b4c'); for (let i = 0; i < 4; i++) at(0, 6 + i * 1.4, -3 - i * .16, 18, 1.1, .4, 'grain:#5d6b4c');
    B.solid(x, 5, z, a ? 5.6 : 18, .5, a ? 18 : 5.6); B.solid(x - (a ? s * 3 : 0), 5.5, z - (a ? 0 : s * 3), a ? .5 : 18, 6, a ? 18 : .5); B.box('fabric:#a83a30', x + (a ? 0 : 9.3), .3, z + (a ? 9.3 : 0), a ? 2.4 : .5, 5.4, a ? .5 : 2.4, { climb: 1 });
    for (const k of [-7, 7]) { const m = 'metal:#23262b'; at(k, 0, 2.3, .6, 5, .6, m); at(k, 0, -2.6, .6, 11.4, .6, m); at(k, 4.5, 0, .6, .5, 5.2, m); at(k, 7.6, 0, .6, .45, 5.4, m); at(k, 5, 2.4, .5, 2.8, .5, m); B.solid(x + (a ? 0 : k), 0, z + (a ? k : 0), a ? 5 : .8, 5, a ? .8 : 5); } };
  bench(18, 12, 0); bench(-16, 50, PI / 2); bench(-60, 45, 0); bench(16, 52, -PI / 2); bench(62, 38, 0); bench(-14, -40, PI / 2);
  lamp(B, 11, 38); lamp(B, -12, 10); lamp(B, -62, 16, 0, false); lamp(B, 60, 16); lamp(B, -11, -72, 0, false);
  // frozen pond, snowman, bushes, rock
  B.cyl('gloss:#5f88a8', 52, 0, -18, 19, .06, { col: false, seg: 48, noShadow: 1 }); for (let i = 0; i < 18; i++) { const a = i * .35; rock(B, ['#8f8a84', '#a19b92', '#77736e'][i % 3], 52 + Math.sin(a) * 19.6, .1, -18 + Math.cos(a) * 19.6, 1.3 + (i % 3) * .45); }
  snowman(B, 48, 52); W.add({ x: 48, z: 52, r: 3.8, y0: 0, y1: 15 });
  for (const [x, z] of [[-60, -80], [-20, -78], [38, -40], [80, -5], [-80, 30], [25, 40], [-52, 72], [62, 80], [-48, -12], [85, 40]]) { for (let i = 0; i < 6; i++) B.geo('matte:#122016', new THREE.IcosahedronGeometry(2.3 + (i % 3) * .4, 2), x + Math.sin(i * 1.05) * 3.1, 4.2 + (i % 2), z + Math.cos(i * 1.05) * 3.1); B.leaves(1100, i => { const q = i % 6, R = 2.5 + (q % 3) * .45 + r() * .5, a = r() * 7, b = Math.acos(1 - 2 * r()), y = Math.cos(b) * R; return [x + Math.sin(q * 1.05) * 3.1 + Math.sin(a) * Math.sin(b) * R, 4.2 + q % 2 + y, z + Math.cos(q * 1.05) * 3.1 + Math.cos(a) * Math.sin(b) * R, .9 + r() * .4, .5, a + r() - .5, -.9 + r() * 1.5, y > 1.9 && r() < .5 ? '#c4cede' : ['#2f4d2f', '#3c5c36', '#243f28'][i % 3]]; }); W.add({ x, z, r: 6, y0: 2, y1: 6.4, see: 1 }); B.cyl('bark', x, 0, z, .7, 3); snowPile(B, x, z, 5, 5.6); }
  rock(B, '#8f8a84', -78, .6, -78, 9, [1.1, .72, 1]); W.add({ x: -78, z: -78, r: 8.4, y0: 0, y1: 6, climb: 1 });
  for (let i = 0; i < 30; i++) { const x = r() * 180 - 90, z = r() * 180 - 90, R = 3 + r() * 6; if (Math.hypot(x, z - 90) > R * 1.2 + 3) snowPile(B, x, z, R); } // none on top of Pip at the mouse hole
  hole(B, 0, 0, 94.9, PI, 2.3, '#ffb765'); B.box('concrete:#b8a890', -5, 0, 95, 4, 22, 3).box('concrete:#b8a890', 5, 0, 95, 4, 22, 3);
  const items = scatter(W, 19, 44, [[-90, 90, -90, 90]], ['peanut', 'popcorn', 'pretzel', 'crumb', 'cereal']);
  for (const [i, p] of [[-30, -5], [52, -18], [-66, -58], [62, 58], [-8, -86]].entries()) items.push({ type: 'acorn', id: 'acorn' + (i + 1), x: p[0], y: 0, z: p[1] });
  items.push({ type: 'cap', id: 'cap', x: ox, y: 20.7, z: oz + 12.4, show: () => !S.flags.cap_gone }, { type: 'daisy', id: 'daisy', x: -66, y: 0, z: -84 }, { type: 'heart', x: 18, y: 0, z: 11 }, { type: 'heart', x: -60, y: 0, z: 44 }, ...shinies('prk', [[-45, 12, 21.4], [62, 5.5, 38], [88, 0, -88], [-78, 6, -78], [-88, 0, 88]]));
  return {
    title: 'Tompkins Green', sub: 'Stay near cover. Something circles above.', bg: '#1d2745', fog: [80, 260], hemi: ['#a4b8f0', '#46503c', .36], sun: ['#cdd8fb', 3, [44, 52, 22]], env: .08, lamps: .8, look: { ex: 1.15, dark: 1.45, dust: .0055, sat: .6 }, snow: 1, music: 'park', outdoor: 1, ice: [52, -18, 18.6],
    spawn: { default: [0, 90, PI] }, exits: [{ to: 'street', x: 0, y: 0, z: 95, r: 2.6, label: 'Back to Mulberry Street', from: 'park' }],
    npcs: [
      { id: 'chestnut', name: 'Madame Chestnut', tribe: 'squirrels', x: ox, y: 2.48, z: oz + 22, ry: 0, r: 6, mesh: rodent({ back: '#7d7a78', belly: '#efe9e0', tail: 'bushy', sit: .9, scale: 1.7, gear: ['pearls'] }) },
      { id: 'hazel', name: 'Teller Hazel', tribe: 'squirrels', x: ox + 8, y: 0, z: oz + 25, ry: -.4, mesh: rodent({ back: '#8a5a34', belly: '#f0dcc0', tail: 'bushy', sit: .8, scale: 1.4, gear: ['glasses'] }) },
      { id: 'coo', name: 'Admiral Coo', tribe: 'pigeons', x: -45, y: 2, z: 30.6, ry: .2, r: 5.5, mesh: pigeon({ c: '#a8a4a8', gear: ['cap=#24304a'], scale: 1.15 }) },
      { id: 'filbert2', name: 'Filbert', tribe: 'squirrels', x: ox - 6, y: 0, z: oz + 26, ry: .5, show: () => S.flags.filbert === 'home', mesh: rodent({ back: '#8a5a34', belly: '#f0dcc0', tail: 'bushy', sit: .9, scale: 1.25, gear: ['scarf=#e8a42c'] }) },
    ], items, hawk: hawk(),
  };
}

/* ============ Crumb St station ============ */
export function subway(B, G) {
  const W = B.world, S = G.S, F = -13; W.floor = F; W.bounds = [-112, 112, -46, 46];
  const name = mosaic('CRUMB ST'); for (const s of [-1, 1]) { B.box('concrete:#d8d2c8', 0, F, s * 30, 226, 13, 32).box('satin:#e8b41e', 0, 0, s * 15.6, 226, .06, 3, { col: false }); B.box('subtile', 0, 0, s * 47, 226, 30, 2); B.box('satin:#2f7f8c', 0, 16, s * 45.8, 226, 2, .4, { col: false }).box('satin:#d8352a', 0, 13, s * 45.8, 226, .7, .4, { col: false }); for (const x of [-60, 20, 90]) { B.box('satin:#24495a', x, 6.4, s * 45.8, 34, 6, .3, { col: false }); B.panel(name, x, 9.4, s * 45.6, 33, 5.2, { ry: s > 0 ? PI : 0 }); }
    for (let x = -96; x < 110; x += 24) { B.cyl('satin:#2c5a44', x, 0, s * 20, 1.3, 27, { seg: 14 }).box('satin:#2c5a44', x, 0, s * 20, 3.4, 1, 3.4).box('satin:#2c5a44', x, 25.4, s * 20, 3.6, 1.2, 3.6, { col: false }); } }
  B.box('concrete:#8a8580', 0, 27, 0, 226, 1.5, 96, { noShadow: 1 }).box('subtile:#cfc8b8', -113, F, 0, 2, 41, 96).box('subtile:#cfc8b8', 113, F, 0, 2, 41, 96); for (const s of [-1, 1]) { B.box('matte:#050507', s * 111.8, F, 0, .3, 32, 26, { col: false }); }
  slab(B, 'asphalt:#a89c94', -112, 112, -14, 14, F); for (let x = -110; x < 112; x += 6) for (const s of [-1, 1]) B.box('grain:#5a4232', x, F, s * 7.6, 2.4, .35, 8.4, { col: false }); for (const s of [-1, 1]) B.box('metal:#b9b2aa', 0, F, s * 8, 224, 1.1, .7); B.box('metal:#c98a4a', 0, F + 1, 12.6, 224, .7, .8).box('matte:#d9d0c4', 0, F + 2.4, 12.8, 224, .25, 1.6, { col: false }); B.box('gloss:#2c3a40', 0, F, 0, 224, .05, 4.4, { col: false });
  for (const s of [-1, 1]) for (const x of [-62, 34]) { for (const d of [-1.3, 1.3]) B.box('satin:#e8b41e', x + d, F, s * 13.5, .35, 14.6, .35, { col: false }); for (let y = 0; y < 13; y += 1.3) B.box('satin:#e8b41e', x, F + y + .4, s * 13.5, 2.6, .3, .3, { col: false }); W.add({ x0: x - 1.6, x1: x + 1.6, y0: F, y1: 0, z0: s > 0 ? 13.3 : -14, z1: s > 0 ? 14 : -13.3, climb: 1 }); B.halo('#ffcf5a', x, F + 7, s * 13, 9, .35); }
  for (let x = -90; x <= 90; x += 36) for (const s of [-1, 1]) { B.box('glow:#f4fbe8', x, 26, s * 30, 18, .5, 1.6, { col: false }); B.halo('#e6f5d0', x, 25.4, s * 30, 15, .28); } for (const [x, z] of [[-72, -28], [0, -28], [72, -28], [-36, 28], [48, 28]]) B.light('#eaf2d4', x, 21, z, 150, 62); 
  // benches, machines, luggage, posters, churro cart
  const bench = (x, z, d) => { stationBench(B, x, z, d); B.box('fabric:#c9583c', x + 11.3, .3, z, .5, 5.5, 2.6, { climb: 1 }); }; bench(-40, -41.6, -1); bench(38, -41.6, -1); bench(-10, 41.6, 1);
  vending(B, 66, -41); B.sign('SNACKS', 66, 17, -37.35, 8, 1.3, { fg: '#efe2c0' });
  for (const [c, x, y, z, w, h, d, r] of [['#6e4a28', 24, 0, -39, 6, 3, 4, 0], ['#43305a', 23.5, 3, -39.4, 4.6, 2.4, 3, 0], ['#24404e', 28.4, 0, -36.6, 3, 1.6, 3.4, 0]]) { suitcase(B, c, x, y, z, w, h, d, r); B.solid(x, y, z, w, h, d); }
  cart(B, -76, 2.6, -36, 12, ['CHURROS', 'hot · fresh · probably'], '#a34e1c'); B.box('fabric:#f0c050', -69.7, .3, -36, .5, 9.4, 3, { climb: 1 });
  [-14, -86, 56].forEach((x, k) => { for (const s of [-1, 1]) poster(B, k, x * s + 4, 9.2, s * 45.6, 10, 10.6, s > 0 ? PI : 0); });
  for (const [x, z] of [[100, -40], [-100, 38], [-30, 38]]) { basket(B, x, 0, z); trashBag(B, x + 6, z, 2.8); }
  // Rosie's den
  B.box('card', 74, 0, 43, 16, 9, .5).box('card', 66, 0, 39, .5, 9, 8).box('card', 82, 0, 39, .5, 9, 8).box('card', 74, 9, 39, 17, .4, 9).box('fabric:#7a3a5a', 78, 0, 40, 6, .7, 4, { round: .3 }).box('satin:#d8352a', 69.4, 0, 41, 4, 2.6, 1.8, { round: .3 }).cyl('metal:#d6dade', 70.6, 2.6, 41, .06, 4, { col: false }); { const q = { col: false }, zf = 40.08, R = { rx: PI / 2 }; B.box('metal:#b9bcbc', 69.4, .12, zf, 3.7, 2.36, .06, q).box('satin:#8f2a22', 69.4, .18, zf - .02, 3.58, 2.24, .06, q); // a battered transistor radio
    B.geo('matte:#15110f', new THREE.CylinderGeometry(.86, .86, .06, 32), 68.5, 1.2, zf - .05, R).geo('metal:#c3c5c4', new THREE.TorusGeometry(.88, .05, 8, 40), 68.5, 1.2, zf - .08); for (let i = -5; i <= 5; i++) { const h = Math.sqrt(.74 - (i * .15) ** 2) * 2; B.box('metal:#8d9090', 68.5 + i * .15, 1.2 - h / 2, zf - .1, .05, h, .03, q); }
    B.box('glow:#8a5a26', 70.3, 1.55, zf - .06, 1.5, .55, .04, q); for (let i = 0; i < 13; i++) B.box('matte:#1c1512', 69.66 + i * .107, 1.85, zf - .09, .02, i % 3 ? .1 : .18, .02, q); B.box('gloss:#d8352a', 70.62, 1.57, zf - .1, .035, .5, .02, q);
    for (const x of [69.85, 70.35, 70.85]) B.geo('metal:#c9cbca', turned([[0, .2], [.15, .2], [.18, .14], [.2, 0]], 20), x, .8, zf - .05, { rx: -PI / 2 }); for (const x of [67.9, 70.2]) B.box('matte:#1c1512', x, 2.6, 41, .14, .55, .3, q); B.box('matte:#1c1512', 69.05, 3.1, 41, 2.45, .14, .34, q); } B.sign('THIRD RAIL RADIO', 74, 10.6, 34.5, 12, 2, { bg: '#1a1012', fg: '#ff7a5a' }); B.halo('#ff7a4a', 74, 5, 38, 12, .4);
  // stairs up
  for (let i = 0; i < 12; i++) B.box('concrete:#c9c4ba', -111 + i * 1.6, 0, -30, 1.6, 15 - i * 1.25, 16); B.box('subtile', -103, 0, -21, 18, 27, 1); hole(B, -92.2, 0, -30, PI / 2, 2.2, '#8fb8ff'); B.box('concrete:#c9c4ba', -93, 0, -30, 1.5, 6, 6);
  // the train
  const tr = new THREE.Group(), T = new Builder(tr, { add() { } }); T.box('metal:#aab0b4', 0, 2.4, 0, 100, 25, 21, { col: false, round: 1.8 }).box('matte:#131416', 0, 1, 0, 92, 2, 17, { col: false }); const q = { col: false }; for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++) T.box('metal:#8d9498', 0, 4 + i * .8, s * 10.52, 99, .26, .16, q); for (let i = 0; i < 5; i++) T.box('metal:#8d9498', 0, 22.6 + i * .6, s * 10.5, 99, .2, .16, q); // ribbed steel
    for (let i = 0; i < 9; i++) { const x = -44 + i * 11, dr = i % 3 === 1; if (dr) { for (const e of [-1, 1]) { T.box('metal:#9aa1a5', x + e * 2, 3.6, s * 10.62, 3.9, 19, .14, q).box('matte:#18191b', x + e * 1.95, 11.6, s * 10.7, 2.7, 8.2, .06, q).box('glow:#c9b98c', x + e * 1.95, 12, s * 10.74, 2.2, 7.3, .04, q); } T.box('matte:#1a1a1c', x, 3.6, s * 10.72, .14, 19, .05, q); } else { T.box('matte:#17181a', x, 12.4, s * 10.62, 8.6, 8.4, .1, q).box('glow:#cdbd90', x, 12.9, s * 10.69, 7.9, 7.4, .04, q).box('glow:#8d6a3c', x, 12.9, s * 10.72, 7.9, 1.6, .03, q).box('glow:#fff0c8', x, 19.6, s * 10.72, 7.9, .4, .03, q); for (const u of [-2.6, .4, 2.8]) if ((i * 7 + u * 5 | 0) % 3) T.geo('glow:#2a2320', turned([[0, 0], [1.05, 0], [1.15, 1.6], [.95, 2.5], [.4, 2.9], [.5, 3.2], [.62, 3.8], [.45, 4.4], [0, 4.6]], 14), x + u, 13, s * 10.74, { s: [1, 1, .02] }); T.box('metal:#7d8488', x, 16.6, s * 10.76, 8.4, .16, .06, q); } }
    for (const e of [-1, 1]) { T.geo('glow:#fff6dc', new THREE.CylinderGeometry(.85, .85, .2, 22), e * 50.1, 6.4, s * 7, { rz: PI / 2 }).geo('metal:#6d7376', new THREE.TorusGeometry(.95, .16, 8, 24), e * 50.12, 6.4, s * 7, { ry: PI / 2 }).geo('glow:#c8281c', new THREE.CylinderGeometry(.42, .42, .2, 16), e * 50.1, 8.6, s * 7, { rz: PI / 2 }).box('matte:#101214', e * 50.02, 13, s * 6.3, .2, 8, 6, q).box('gloss:#0c1016', e * 50.1, 13.4, s * 6.3, .1, 7.2, 5.3, q); }
    for (const x of [-34, -26, 26, 34]) T.geo('metal:#4c4f54', turned([[0, -.7], [2.6, -.7], [2.6, -.35], [2.35, -.3], [2.35, .7], [0, .7]], 34), x, 2.2, s * 8, { rx: PI / 2 }); for (const x of [-30, 30]) T.box('metal:#2c2e31', x, 1.4, s * 8.9, 12.5, 1.8, .7, q); }
  for (const e of [-1, 1]) { T.box('metal:#8b9296', e * 50.02, 3, 0, .2, 19, 5.6, q).box('gloss:#0c1016', e * 50.14, 13.4, 0, .1, 7.4, 3.8, q).geo('glow:#c4771c', new THREE.CylinderGeometry(1.35, 1.35, .1, 30), e * 50.16, 24.4, 6.4, { rz: PI / 2 }).box('matte:#0b0b0c', e * 50.08, 23.3, -2, .1, 2.2, 11, q).box('metal:#3a3d40', e * 50.8, 2, 0, 1.8, 1.4, 2.4, q); } T.finish(); const hl = halo('#fff0c4', 30, .8); hl.position.set(52, 7, 0); tr.add(hl); const tl = new THREE.PointLight('#fff0c4', 0, 90, 1.1); tl.position.set(58, 9, 0); tr.add(tl); tr.position.set(-400, F + .6, 0); B.scene.add(tr);
  const items = scatter(W, 23, 40, [[-90, 108, -44, -17], [-108, 108, 17, 44], [-105, 105, -2, 2, F + 1]], ['popcorn', 'pretzel', 'candy', 'peanut', 'crumb']); items.push({ type: 'battery', id: 'battery1', x: 23.5, y: 5.4, z: -39.4 }, { type: 'battery', id: 'battery2', x: -18, y: F, z: 0 }, { type: 'battery', id: 'battery3', x: -84, y: 0, z: 36 }, { type: 'heart', x: 40, y: 0, z: -42 }, { type: 'heart', x: -8, y: 0, z: 42 }, ...shinies('sub', [[-76, 9.6, -36], [100, F, 0], [-104, 0, 42], [-40, 5.6, -41], [104, 0, 24]]));
  return {
    title: 'Crumb St Station', sub: 'The train does not brake for mice', bg: '#0c0d10', fog: [70, 240], hemi: ['#d8e4cc', '#3a3430', .2], sun: ['#f1f0d2', 3.8, [16, 46, 14]], env: .06, lamps: .5, look: { ex: 1.1, dark: 1.7, dust: .0088, sat: .56 }, music: 'subway',
    spawn: { default: [-88.5, -30, PI / 2] }, exits: [{ to: 'street', x: -92, y: 0, z: -30, r: 2.4, label: 'Up to Mulberry Street', from: 'subway' }],
    npcs: [{ id: 'rosie', name: 'Third-Rail Rosie', tribe: 'rats', x: 74, y: 0, z: 37.6, ry: PI, r: 5.5, mesh: rodent({ back: '#7a4a3c', belly: '#c9a08e', scale: 1.6, sit: .8, gear: ['headset'] }) }], items,
    train: { mesh: tr, light: tl, F, every: 21 }, walkers: [[-24, 1, 5, 1], [25, -1, 6, 4]].map(([z, d, sp, i]) => ({ z, dir: d, sp, y: 0, x: -60 + i * 20, lim: 96, turn: 1, mesh: human(['woman', 'suit'][i % 2]) })),
  };
}

/* ============ Lucky 7 Deli ============ */
export function bodega(B, G) {
  const W = B.world, S = G.S, dark = S.rep.rats >= 2; room(B, -45, 45, -35, 35, 29, 'plaster:#d9c08a'); slab(B, 'tile:#e8dcc8', -45, 45, -35, 35);
  const r = rng(9), PC = ['#d8352a', '#f0c050', '#2f7f8c', '#e8742c', '#7aa03c', '#6fb0d8', '#8a4a86', '#efe2c8', '#26406a'];
  for (const x of [-22, -2, 18]) { B.box('metal:#d9d6cc', x, 1.2, 7, 1, 17, 34, { col: false }); for (let i = 0; i < 4; i++) { B.box('metal:#e6e3da', x, 1.2 + i * 4.4, 7, 7, .4, 34, { col: false }); for (const s of [-1, 1]) { B.box('satin:#f0c050', x + s * 3.55, 1.1 + i * 4.4, 7, .1, .7, 34, { col: false }); for (let z = -9; z < 23;) { const w = 1.1 + r() * 1.5, h = 1.7 + r() * 1.9, lb = r() * 32 | 0, can = r() < .4, n = 1 + (r() * 3 | 0); for (let k = 0; k < n && z < 23; k++) { if (r() < .92) can ? B.goods(lb, x + s * 2, 1.6 + i * 4.4, z + w / 2, w * .44, h) : B.goods(lb, x + s * 2, 1.6 + i * 4.4, z + w / 2, 2.2, h, w - .12); z += w; } } } } W.add({ x0: x - 3.5, x1: x + 3.5, y0: 1.15, y1: 18.4, z0: -10, z1: 24 }); for (const z of [-9, 23]) B.box('metal:#8a8a88', x, 0, z, 6, 1.2, .8, { col: false }); }
  // deli counter
  B.box('satin:#b3322a', 8, .9, -28.6, 52, 5, 8).box('metal:#d6dade', 8, 5.9, -29, 52, .5, 9).box('metal:#d6dade', 8, 11.6, -29.6, 52, .5, 8, { col: false }).box('glass:#dcf0f4', 8, 6.4, -24.8, 52, 5.2, .25, { col: false }); W.add({ x0: -18, x1: 34, y0: .9, y1: 12.1, z0: -33.6, z1: -24.6 }); for (let i = 0; i < 16; i++) meats(B, -15 + i * 3.1, 6.5, -28, i); B.box('glow:#fff4d8', 8, 11.3, -25.4, 50, .25, .4, { col: false });
  B.sign('DELI', 8, 24, -34.8, 20, 6.4, { bg: '#b3201a', fg: '#ffe9a8', glow: 1 }); for (const [x, t] of [[-10, 'BACON EGG\n& CHEESE\n$5.50'], [26, 'HOT COFFEE\n$1.75\nNO MICE']]) B.sign(t, x, 21, -34.8, 12, 9, { bg: '#17211c', fg: '#f4ead2' });
  B.box('metal:#c9ced6', -8, 12.1, -30, 5, 3, 4).cyl('metal:#e6eaee', -6.4, 13, -28, 2, .4, { col: false }); B.box('satin:#26282d', 26, 12.1, -29.4, 4, 3, 3); B.box('grain:#c58f52', 12, 12.1, -28.6, 4.6, .3, 3.8);
  B.prop('plant.table', 31, 12.1, -29.5, { k: 1 });
  // crate stairs at the west end
  [[-30.2, 2.4, '#26487a'], [-30.2, 4.8, '#8a3f2c'], [-25.35, 7.2, '#26487a'], [-20.45, 9.8, '#55702f']].forEach(([x, h, c], i) => { const z = i ? -29.6 : -24.6; for (let y = 0; y < h - .1; y += 2.42) crate(B, c, x, y, z, 4.8, 2.36, 4.8); B.box('card', x, h - .24, z, 4.4, .2, 4.4, { col: false }); B.solid(x, 0, z, 4.8, h, 4.8); });
  if (S.rep.squirrels >= 2) { B.box('matte:#d8b878', 14, .3, -24.3, .6, 11.9, .6, { climb: 1 }); B.halo('#ffcf7a', 14, 4, -23.8, 7, .4); }
  // fridges, register, ATM, door, cat bed
  for (let i = 0; i < 3; i++) { const z = -14 + i * 11; B.box('satin:#26282d', -41.5, 0, z, 7, 22, 10.6).box('glow:#e4f4ff', -37.95, 2, z, .1, 18, 9.4, { col: false }); for (let k = 0; k < 24; k++) { if (!(k % 6)) B.box('metal:#c9cdd0', -39, 2.2 + (k / 6 | 0) * 4.5, z, 3.4, .18, 9.4, { col: false }); bottle(B, ['#6e1f18', '#3f5c2c', '#8a5a1c', '#c9c4b0', '#2c2420', '#a8762c', '#31506a', '#7a3a1c'][(k / 2 + i * 3 | 0) % 8], -37.95, 2.4 + (k / 6 | 0) * 4.5, z - 3.9 + (k % 6) * 1.55, .55, 3.1, ['#d9d4c8', '#a3281e', '#1c1c1e'][k % 3], ['#e4dcc4', '#c9b06a', '#b9c4c4'][(k / 2 | 0) % 3]); } B.box('glass:#cfe8f4', -37.1, 2, z, .1, 18, 9.4, { col: false }); }
  if (!dark) B.light('#bfe2ff', -33, 11, -3, 90, 40);
  B.box('grain:#8a5c34', 38, 0, 8, 7, 11, 18, { climb: 1 }).box('metal:#4a4e57', 38, 11, 12, 4, 3, 4).box('gloss:#f0c050', 38, 11, 4, 4, 4, 3, { climb: 1 }); B.sign('LOTTO', 34.4, 6, 8, 12, 4, { ry: -PI / 2, bg: '#2d5fa8', fg: '#ffe46a' });
  B.box('gloss:#0d1424', 0, 7, 34.9, 60, 17, .4, { col: false }); B.sign('OPEN 24H', -12, 18, 34.5, 14, 4, { ry: PI, glow: 1, fg: '#ff4a3a', neon: 1 }); B.box('satin:#1f5a46', 34, 0, 34.7, 11, 24, .8, { col: false }).box('glass:#bcd0e0', 34, 4, 34.2, 8, 18, .2, { col: false }); B.box('fabric:#7a3a5a', 38, 0, 27, 8, 1.2, 6, { round: .5 }); B.sign('PAPAYA', 38, .7, 23.94, 5, 1, { ry: PI, fg: '#ffe7b0' });
  for (const [x, z] of [[-42, -26], [40, -28], [41, -20]]) carton(B, x, 0, z, 5, 5, 5); for (const [x, z] of [[-8, 31], [-1.6, 31.4]]) { B.geo('fabric:#a88a62', lump(1, (a, b, c) => { const p = 1 / Math.pow(Math.abs(a) ** 4 + Math.abs(b) ** 4 + Math.abs(c) ** 4, .25); return p * (.92 + .12 * noise(a * 3 + x, b * 3, c * 3)); }, 44), x, 1, z, { s: [3, 1.02, 1.85] }); B.solid(x, 0, z, 6, 2, 3.6); } B.sign('RICE', -8, 1, 29.02, 2.6, 1, { ry: PI, fg: '#7a2a20' }); 
  B.box('metal:#5c646b', -41, 0, 29, 7, .1, 7, { col: false }); hole(B, -45, 0, 29, PI / 2, 1.8, '#8fb8ff');
  for (const [x, z] of [[-14, -8], [22, -8], [4, 20]]) { B.box('glow:' + (dark ? '#2a3038' : '#f8fbe8'), x, 28.3, z, 14, .5, 3, { col: false }); B.light(dark ? '#7f9cf0' : '#ffeccb', x, 23, z, dark ? 34 : 75, 58); } B.light('#ff6a5a', -12, 15, 30, 60, 34);
  const items = scatter(W, 33, 40, [[-40, 42, -20, 33], [-15, 32, -33, -26, 13]], ['candy', 'pretzel', 'grape', 'peanut', 'cereal', 'popcorn']); items.push({ type: 'manchego', id: 'manchego', x: 12, y: 12.4, z: -28.6 }, { type: 'heart', x: -22, y: 0, z: 18 }, { type: 'heart', x: 18, y: 0, z: -4 }, ...shinies('bod', [[38, 15, 4], [-2, 0, 7], [26, 15.1, -29.4], [38, 1.2, 27], [-42, 5, -26]]));
  return {
    title: 'Lucky 7 Deli', sub: 'Open 24 hours. So is the cat.', bg: '#0f0d12', fog: [70, 190], hemi: dark ? ['#8fa4e0', '#2a2430', .2] : ['#fff0d4', '#5a4a40', .2], sun: [dark ? '#9fb4f0' : '#fff0d0', dark ? 1.1 : 4.4, [18, 38, 12]], env: dark ? .04 : .06, lamps: dark ? .8 : .5, look: { ex: .92, dark: 1.9, dust: .0099, sat: .6 }, music: 'heist', dark,
    spawn: { default: [-41.5, 29, PI / 2] }, exits: [{ to: 'street', x: -45, y: 0, z: 29, r: 2.2, label: 'Out through the cellar hatch', from: 'bodega' }], npcs: [], items, traps: [[-32, -12], [8, 30], [28, -14]],
    hunters: [{ name: 'Papaya', mesh: cat(), path: [[-32, -17], [28, -17], [28, 28], [8, 27], [8, -16], [-12, -16], [-12, 27], [-32, 25]], speed: 6.5, chase: 14.5, sight: dark ? 24 : 40, fov: .95, eye: 4.6, r: 1.5, h: 5, reach: 3.6, dmg: 1, hear: 20, night: .45, cat: 1, bark: ['Mrrrow.', 'Papaya has seen you.', 'The bell on her collar goes quiet.'] }],
  };
}
export const MAPS = { burrow, apartment, street, alley, park, subway, bodega };
