// Every character is built here from lofted shapes: mice, rats, squirrels, pigeons, cat, people, hawk, cars.
// Models face +z. Each returned group has userData.anim(t, speed, dt).
import { THREE, RoundedBoxGeometry, rng, halo, canvasTex } from './core.js';
import { wear } from './look.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
const fur = wear(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { local: true, amt: .8, bump: .012, freq: 3.2 });
const std = (c, r = .8, m = 0) => { const a = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); return r < .5 ? a : wear(a, { local: true, amt: .6, bump: .012, freq: 1.6 }); };
const mesh = (g, m, x = 0, y = 0, z = 0) => { const a = new THREE.Mesh(g, m); a.position.set(x, y, z); a.castShadow = a.receiveShadow = true; return a; };
const eyeM = std('#0a0709', .08), eyeW = new THREE.MeshBasicMaterial({ color: '#fff' });

// rings: [z, y, rx, ry]; colour(normalY, z, rand) -> THREE.Color
export function loft(rings, colour, seg = 18, sub = 5) {
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const R = [], n = rings.length;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) R.push([0, 1, 2, 3].map(j => cr(rings[Math.max(0, i - 1)][j], rings[i][j], rings[i + 1][j], rings[Math.min(n - 1, i + 2)][j], k / sub)));
  R.push(rings[n - 1]);
  const pos = [], idx = [], rand = rng(5);
  for (const [z, y, rx, ry] of R) for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; pos.push(Math.sin(a) * Math.max(rx, .001), y + Math.cos(a) * Math.max(ry, .001), z); }
  for (let i = 0; i < R.length - 1; i++) for (let s = 0; s < seg; s++) { const a = i * seg + s, b = i * seg + (s + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, col = [];
  for (let i = 0; i < N.count; i++) { const c = colour(N.getY(i), pos[i * 3 + 2], rand(), pos[i * 3]); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const coat = (back, belly) => { const a = C(back), b = C(belly), o = C(); return (ny, z, r) => o.copy(a).lerp(b, THREE.MathUtils.smoothstep(-ny, .05, .65)).multiplyScalar(.86 + r * .26); };
const tube = (pts, r0, r1, m, seg = 24) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), g = new THREE.TubeGeometry(curve, seg, 1, 8), P = g.attributes.position, c = V();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= 8; j++) { const k = i * 9 + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
  return mesh(g, m);
};
function eyes(head, x, y, z, r) { for (const s of [-1, 1]) { head.add(mesh(new THREE.SphereGeometry(r, 14, 10), eyeM, s * x, y, z)); head.add(mesh(new THREE.SphereGeometry(r * .3, 6, 5), eyeW, s * x * 1.06, y + r * .5, z + r * .72)); } }
function whiskers(head, x, y, z, L) {
  const p = []; for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) p.push(s * x, y, z, s * (x + L), y + i * L * .28 + .02, z + L * .12);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); head.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#f3e9dc', transparent: true, opacity: .75 })));
}

/* accessories sit in head space unless noted */
const GEAR = {
  apron: (b, h) => { b.add(mesh(new RoundedBoxGeometry(.42, .06, .46, 3, .03), std('#e9e1cf'), 0, -.29, .28)); h.add(mesh(new THREE.TorusGeometry(.2, .05, 8, 20), std('#d8352a'), 0, .02, -.08)); },
  glasses: (b, h) => { for (const s of [-1, 1]) { const t = mesh(new THREE.TorusGeometry(.085, .014, 6, 18), std('#d9b04a', .3, .8), s * .13, .1, .24); t.rotation.y = s * .5; h.add(t); } h.add(mesh(new THREE.BoxGeometry(.12, .015, .015), std('#d9b04a', .3, .8), 0, .11, .29)); },
  scarf: (b, h, c = '#d8352a') => { const t = mesh(new THREE.TorusGeometry(.2, .07, 10, 22), std(c), 0, -.07, -.12); t.rotation.x = .25; h.add(t); h.add(mesh(new RoundedBoxGeometry(.12, .34, .05, 2, .02), std(c), .15, -.25, .02)); },
  fedora: (b, h, c = '#33262b') => { h.add(mesh(new THREE.CylinderGeometry(.34, .34, .03, 24), std(c), 0, .25, -.02)); h.add(mesh(new THREE.CylinderGeometry(.18, .22, .2, 24), std(c), 0, .35, -.02)); h.add(mesh(new THREE.CylinderGeometry(.225, .225, .05, 24), std('#d8352a'), 0, .285, -.02)); },
  chain: (b, h) => { const t = mesh(new THREE.TorusGeometry(.23, .035, 8, 26), std('#f2c230', .25, .9), 0, -.12, -.05); t.rotation.x = .7; h.add(t); h.add(mesh(new THREE.CylinderGeometry(.09, .09, .03, 16).rotateX(1.57), std('#f2c230', .25, .9), 0, -.28, .13)); },
  cap: (b, h, c = '#2d5fa8') => { h.add(mesh(new THREE.SphereGeometry(.21, 18, 9, 0, 7, 0, 1.55), std(c), 0, .13, 0)); h.add(mesh(new THREE.CylinderGeometry(.17, .17, .025, 18), std(c), 0, .15, .2)); },
  bow: (b, h, c = '#e8579a') => { for (const s of [-1, 1]) { const k = mesh(new THREE.ConeGeometry(.09, .16, 12), std(c), s * .08, .26, .02); k.rotation.z = s * 1.57; h.add(k); } },
  pearls: (b, h) => { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; h.add(mesh(new THREE.SphereGeometry(.035, 8, 6), std('#f6efe4', .2), Math.sin(a) * .22, -.1 - Math.cos(a) * .06, -.08 + Math.cos(a) * .2)); } },
  thimble: (b, h) => { h.add(mesh(new THREE.CylinderGeometry(.13, .19, .24, 20), std('#cfd6dd', .3, .85), 0, .26, 0)); },
  headset: (b, h) => { const t = mesh(new THREE.TorusGeometry(.24, .025, 8, 20, 3.14), std('#222'), 0, .06, 0); h.add(t); for (const s of [-1, 1]) h.add(mesh(new THREE.CylinderGeometry(.08, .08, .06, 14).rotateZ(1.57), std('#d8352a'), s * .24, .05, 0)); },
};
export function rodent(o = {}) {
  const { back = '#8d7a6c', belly = '#e6d6c6', skin = '#e8a398', scale = 1, fat = 1, ear = 1, tail = 'thin', sit = 0, gear = [], snout = 1 } = o;
  const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), sk = std(skin, .6);
  body.position.set(0, .34, -.32); g.add(body); body.rotation.x = -sit;
  const f = fat; body.add(mesh(loft([[-.28, -.05, .02, .02], [-.2, -.01, .19 * f, .19 * f], [.02, .04, .31 * f, .3 * f], [.3, .03, .27 * f, .27 * f], [.52, .05, .17, .18], [.62, .07, .1, .1]], coat(back, belly)), fur));
  const ny = .36 * Math.sin(sit) + .12 + .1 * Math.cos(sit), nz = .62 * Math.cos(sit);
  head.position.set(0, .34 + (sit ? .56 * Math.sin(sit) + .1 : ny), -.32 + (sit ? .5 * Math.cos(sit) + .05 : nz)); g.add(head);
  head.add(mesh(loft([[-.2, -.02, .05, .05], [-.12, 0, .17, .16], [.05, .03, .2, .185], [.2, 0, .14, .13], [.33 * snout, -.035, .075, .07], [.41 * snout, -.04, .015, .015]], coat(back, belly)), fur));
  const earM = coat(back, back);
  const ears = []; for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * .15, .16, -.03); e.rotation.set(-.1, s * .5, -s * .42);
    if (tail === 'bushy') { const k = mesh(new THREE.ConeGeometry(.075, .24, 10), std(back, 1), 0, .08, 0); k.scale.z = .5; e.add(k); }
    else { const a = mesh(new THREE.SphereGeometry(.17 * ear, 18, 12), std(back, 1), 0, .1 * ear, 0); a.scale.z = .22; const b = mesh(new THREE.SphereGeometry(.13 * ear, 16, 10), sk, 0, .1 * ear, .025); b.scale.z = .2; e.add(a, b); }
    head.add(e); ears.push(e);
  }
  eyes(head, .135, .075, .13, .048); head.add(mesh(new THREE.SphereGeometry(.035, 10, 8), sk, 0, -.03, .41 * snout)); whiskers(head, .06, -.04, .3 * snout, .3);
  const tl = new THREE.Group(); tl.position.set(0, .28, -.55); g.add(tl);
  if (tail === 'bushy') { const m = mesh(loft([[-.1, 0, .05, .05], [.1, 0, .14, .16], [.45, 0, .2, .24], [.8, 0, .2, .22], [1.02, -.06, .06, .1]], coat(back, belly)), fur); m.rotation.x = -Math.PI * .5 - .28; tl.add(m); }
  else tl.add(tube([[0, 0, .05], [0, -.12, -.25], [.08, -.2, -.6], [-.03, -.17, -.95], [.06, -.08, -1.25]], .055, .012, sk));
  const feet = []; for (const [x, z, front] of [[-.17, .22, 1], [.17, .22, 1], [-.2, -.3, 0], [.2, -.3, 0]]) {
    const p = mesh(new THREE.SphereGeometry(front ? .062 : .08, 10, 8), sk); p.scale.set(1, .6, front ? 1.4 : 2);
    if (sit && front) p.position.set(x * .8, .34 + .3 * Math.sin(sit), -.32 + .42 * Math.cos(sit) + .24); else p.position.set(x * (front ? 1 : fat), .05, z);
    p.userData.b = p.position.clone(); g.add(p); feet.push(p);
  }
  for (const k of gear) { const [n, c] = k.split('='); GEAR[n](body, head, c); }
  g.scale.setScalar(scale); const ph = Math.random() * 9;
  g.userData = { head, body, tail: tl, feet, eye: .34 + ny, top: head.position.y * scale + .5 * scale, anim(t, sp = 0, air) {
    const k = Math.min(sp / 11, 1.6), w = t * (9 + sp * 1.15);
    feet.forEach((p, i) => { if (sit && i < 2) { p.position.y = p.userData.b.y + Math.sin(t * 3 + ph) * .015; return; } const a = w + (i === 0 || i === 3 ? 0 : Math.PI); p.position.z = p.userData.b.z + (air ? (i < 2 ? .16 : -.16) : Math.sin(a) * .17 * Math.min(k, 1)); p.position.y = p.userData.b.y + (air ? .06 : Math.max(0, Math.cos(a)) * .1 * Math.min(k, 1)); });
    body.position.y = .34 + Math.abs(Math.sin(w)) * .045 * k + Math.sin(t * 2.4 + ph) * .008; tl.rotation.y = Math.sin(t * 2.1 + ph) * .28 + Math.sin(w * .5) * .15 * k; tl.rotation.x = k * .12;
    if (!g.userData.look) head.rotation.set(Math.sin(t * 1.3 + ph) * .06, Math.sin(t * .8 + ph) * .16 * (1 - Math.min(k, 1)), 0);
    ears.forEach((e, i) => e.rotation.x = -.1 - k * .3 + (Math.sin(t * 1.7 + ph + i * 2) > .96 ? .25 : 0));
  } };
  return g;
}

export function pigeon(o = {}) {
  const g = new THREE.Group(), grey = C(o.c || '#8f97a5'), dk = C('#4c525e'), gr = C('#3f8f78'), pu = C('#7c4a90'), t0 = C();
  g.add(mesh(loft([[-1.25, 1.0, .05, .03], [-.95, 1.0, .22, .07], [-.55, 1.08, .36, .3], [0, 1.15, .5, .48], [.42, 1.3, .38, .42], [.6, 1.55, .2, .24]], (ny, z, r) => t0.copy(z < -.7 ? dk : grey).multiplyScalar(.88 + r * .2)), fur));
  for (const s of [-1, 1]) { const w = mesh(loft([[-1.05, 0, .02, .06], [-.6, 0, .07, .22], [0, .04, .1, .36], [.4, .06, .03, .12]], (ny, z, r) => t0.copy(Math.abs(z + .45) < .09 || Math.abs(z + .12) < .07 ? dk : grey).multiplyScalar(.95 + r * .2)), fur, s * .44, 1.2, 0); w.rotation.z = s * .12; w.name = 'w' + s; g.add(w); }
  const h = new THREE.Group(); h.position.set(0, 1.55, .52); g.add(h);
  const nk = mesh(loft([[-.2, 0, .24, .24], [.1, 0, .2, .2], [.42, 0, .15, .15], [.6, 0, .05, .05]], (ny, z, r) => t0.copy(gr).lerp(pu, .5 + .5 * Math.sin(z * 9 + r)).multiplyScalar(.8 + r * .3)), fur); nk.rotation.x = -1.35; h.add(nk);
  h.add(mesh(new THREE.SphereGeometry(.2, 18, 14), std(o.c || '#7d8696', .9), 0, .55, .1)); const bk = mesh(new THREE.ConeGeometry(.055, .24, 8), std('#4a4340'), 0, .52, .37); bk.rotation.x = 1.7; h.add(bk); h.add(mesh(new THREE.SphereGeometry(.05, 8, 6), std('#eee'), 0, .57, .28));
  for (const s of [-1, 1]) { h.add(mesh(new THREE.SphereGeometry(.05, 10, 8), std('#ef7d22', .2), s * .165, .6, .16)); h.add(mesh(new THREE.SphereGeometry(.026, 8, 6), eyeM, s * .2, .6, .175)); }
  const lm = std('#d8604f'); for (const s of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(.04, .04, .75, 6), lm, s * .18, .37, .05)); for (const a of [-.5, 0, .5]) { const k = mesh(new THREE.CylinderGeometry(.03, .02, .3, 5).rotateX(1.57), lm, s * .18 + Math.sin(a) * .14, .03, .05 + Math.cos(a) * .14); k.rotation.y = a; g.add(k); } }
  if (o.gear) for (const k of o.gear) { const hh = new THREE.Group(); hh.position.set(0, .56, .08); h.add(hh); const [n, c] = k.split('='); GEAR[n](new THREE.Group(), hh, c); if (n === 'pearls') hh.position.y = .3; }
  g.scale.setScalar(o.scale || 1); const ph = Math.random() * 9;
  g.userData = { head: h, top: 2.6 * (o.scale || 1), anim(t) { const b = Math.pow(Math.sin(t * 2.2 + ph), 9); h.position.z = .52 + b * .12; h.rotation.y = Math.sin(Math.floor(t * .8 + ph) * 2.4) * .5; } };
  return g;
}

export function cat(o = {}) {
  const g = new THREE.Group(), a = C(o.c || '#e08a3a'), b = C(o.d || '#a9541d'), w = C('#f6e6cf'), t0 = C();
  const tab = (k, amt = 1) => (ny, z, r) => t0.copy(a).lerp(b, amt * THREE.MathUtils.smoothstep(Math.sin(z * k), .25, .7) * THREE.MathUtils.smoothstep(ny, -.4, .2)).lerp(w, THREE.MathUtils.smoothstep(-ny, .45, .9)).multiplyScalar(.9 + r * .18);
  const body = mesh(loft([[-3, 3.6, .1, .1], [-2.7, 3.6, .85, .95], [-1.6, 3.55, 1.12, 1.25], [0, 3.35, 1.02, 1.15], [1.5, 3.6, 1.02, 1.2], [2.4, 4, .7, .8], [2.8, 4.3, .3, .3]], tab(5), 24), fur); g.add(body);
  const h = new THREE.Group(); h.position.set(0, 4.7, 2.9); g.add(h);
  h.add(mesh(loft([[-.8, 0, .3, .3], [-.4, .05, .92, .82], [.2, .08, 1.02, .88], [.7, -.05, .72, .62], [1.02, -.2, .42, .34], [1.15, -.2, .1, .1]], tab(8, .7), 24), fur));
  for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(.42, .85, 4), std(o.c || '#e08a3a', 1), s * .62, .95, -.05); e.rotation.set(-.1, .78, -s * .22); h.add(e); const ey = mesh(new THREE.SphereGeometry(.2, 14, 10), new THREE.MeshBasicMaterial({ color: '#d5f05a' }), s * .42, .16, .84); ey.scale.set(1, 1, .55); h.add(ey); const pu = mesh(new THREE.SphereGeometry(.13, 10, 8), eyeM, s * .43, .16, .93); pu.scale.set(.42, 1.1, .4); h.add(pu); }
  h.add(mesh(new THREE.SphereGeometry(.11, 10, 8), std('#e07a78', .5), 0, -.1, 1.14)); whiskers(h, .3, -.22, 1, 1.2);
  const legs = []; for (const [x, z] of [[-.62, 1.7], [.62, 1.7], [-.66, -2], [.66, -2]]) { const l = new THREE.Group(); l.position.set(x, 3.1, z); const m = mesh(loft([[0, 0, .42, .5], [1.2, 0, .32, .36], [2.6, 0, .27, .28], [3, 0, .24, .24]], tab(4, .8), 14), fur); m.rotation.x = Math.PI / 2; l.add(m); const p = mesh(new THREE.SphereGeometry(.36, 12, 8), std('#f6e6cf', 1), 0, -2.88, .16); p.scale.set(1, .6, 1.3); l.add(p); g.add(l); legs.push(l); }
  const tl = new THREE.Group(); tl.position.set(0, 3.9, -2.8); tl.add(tube([[0, 0, 0], [0, .5, -1.2], [0, 1.9, -2], [0, 3.4, -1.8], [.2, 4.2, -1.1]], .32, .2, std(o.d || '#c06a28', 1))); g.add(tl);
  g.userData = { head: h, top: 6.4, anim(t, sp = 0) { const k = Math.min(sp / 9, 1), w2 = t * (3 + sp * .55); legs.forEach((l, i) => l.rotation.x = Math.sin(w2 + (i === 0 || i === 3 ? 0 : Math.PI)) * .55 * k); body.position.y = Math.abs(Math.sin(w2)) * .12 * k; tl.rotation.z = Math.sin(t * 1.4) * .3; tl.rotation.x = Math.sin(t * .9) * .1; h.rotation.y = k > .1 ? 0 : Math.sin(t * .6) * .5; } };
  return g;
}

export function human(o = {}) {
  const { pants = '#3c4a66', top = '#a8433a', shoe = '#ddd6c8', skin = '#c98f6b', hair = '#2a1c18', robe = false } = o;
  const g = new THREE.Group(), legs = [], arms = [], P = std(pants, 1), T = std(top, 1), K = std(skin, .8), S = std(shoe, .7);
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 1.35, 11, 0);
    l.add(mesh(new THREE.CylinderGeometry(1.35, 1, 5.4, 14), P, 0, -2.7, 0)); const kn = new THREE.Group(); kn.position.y = -5.3; l.add(kn);
    kn.add(mesh(new THREE.CylinderGeometry(1.05, .95, 4.6, 14), P, 0, -2.2, 0)); const sh = mesh(new RoundedBoxGeometry(1.75, 1.25, 4, 4, .55), S, 0, -5.05, .75); kn.add(sh); kn.add(mesh(new RoundedBoxGeometry(1.85, .3, 4.1, 2, .12), std('#2b2522'), 0, -5.55, .75));
    l.userData.k = kn; g.add(l); legs.push(l);
    const a = new THREE.Group(); a.position.set(s * 2.7, 18.4, 0); a.add(mesh(new THREE.CapsuleGeometry(.72, 5.6, 4, 12), T, 0, -3, 0)); a.add(mesh(new THREE.SphereGeometry(.75, 12, 10), K, 0, -6.6, 0)); g.add(a); arms.push(a);
  }
  const tb = mesh(new RoundedBoxGeometry(5, 8.6, 2.9, 4, 1.2), T, 0, 14.8, 0); g.add(tb); if (robe) g.add(mesh(new THREE.CylinderGeometry(2.5, 3, 4.5, 16, 1, true), std(top, 1), 0, 9.6, 0));
  g.add(mesh(new THREE.CylinderGeometry(.8, .9, 1.4, 12), K, 0, 19.4, 0)); g.add(mesh(new THREE.SphereGeometry(1.75, 20, 16), K, 0, 21.4, .1)); const hr = mesh(new THREE.SphereGeometry(1.88, 20, 12, 0, 7, 0, 1.5), std(hair, 1), 0, 21.6, -.15); hr.rotation.x = -.35; g.add(hr);
  if (o.phone) { const ph = mesh(new RoundedBoxGeometry(.9, 1.7, .15, 2, .06), new THREE.MeshBasicMaterial({ color: '#dff2ff' }), 0, -7.1, .7); arms[1].add(ph); arms[1].userData.fix = -1.1; }
  g.userData = { legs, top: 24, anim(t, sp = 0, dt, ph = 0) {
    const k = Math.min(sp / 6, 1), w = (g.userData.walk = (g.userData.walk || ph) + sp * (dt || 0) * .55);
    legs.forEach((l, i) => { const a = Math.sin(w + i * Math.PI); l.rotation.x = -a * .52 * k; l.userData.k.rotation.x = Math.max(0, Math.cos(w + i * Math.PI)) * .7 * k; });
    arms.forEach((a, i) => a.rotation.x = a.userData.fix ?? Math.sin(w + i * Math.PI) * .45 * k);
  } };
  return g;
}

export function hawk() {
  const g = new THREE.Group(), c = coat('#7a4a2a', '#e6d2b0'); g.add(mesh(loft([[-3.2, 0, .9, .08], [-1.8, 0, .5, .3], [0, 0, 1, .9], [1.4, .2, .7, .7], [2.1, .35, .55, .5], [2.5, .3, .1, .1]], c), fur));
  const wg = s => { const sh = new THREE.Shape(); sh.moveTo(0, -1); sh.bezierCurveTo(3, -1.6, 6, -2.4, 8.5, -2.2); sh.lineTo(8, -.6); sh.bezierCurveTo(6, 1.2, 3, 1.4, 0, 1.2); const m = mesh(new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false }).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6a3f24', roughness: 1, side: 2 }), 0, .2, 0); m.scale.x = s; const p = new THREE.Group(); p.add(m); g.add(p); return p; };
  const L = wg(-1), R = wg(1); const bk = mesh(new THREE.ConeGeometry(.2, .6, 8), std('#e8b83a'), 0, .25, 2.6); bk.rotation.x = 1.9; g.add(bk); eyes(g, .42, .55, 2.05, .13);
  g.userData.anim = t => { L.rotation.z = -Math.sin(t * 7) * .3; R.rotation.z = Math.sin(t * 7) * .3; }; return g;
}

export function car(o = {}) {
  const { c = '#f2b91e', taxi = false } = o, g = new THREE.Group(), paint = std(c, .28, .25), dark = std('#14161c', .12, .4), chrome = std('#c9ced6', .25, .9);
  g.add(mesh(new RoundedBoxGeometry(17, 6, 41, 5, 2.2), paint, 0, 5.4, 0)); const cab = mesh(new RoundedBoxGeometry(14.6, 6.4, 21, 5, 2.4), dark, 0, 10.4, -1.5); g.add(cab); g.add(mesh(new RoundedBoxGeometry(13.6, 1.4, 16, 4, .65), paint, 0, 13.3, -1.5));
  for (const z of [20.2, -20.2]) g.add(mesh(new RoundedBoxGeometry(16.4, 1.5, 1.6, 3, .6), chrome, 0, 3.5, z)); g.add(mesh(new THREE.BoxGeometry(14, .5, 36), std('#1a1a1d'), 0, 2.4, 0));
  const wheels = []; for (const [x, z] of [[-7.2, 13], [7.2, 13], [-7.2, -13], [7.2, -13]]) { const w = new THREE.Group(); w.position.set(x, 3, z); w.add(mesh(new THREE.CylinderGeometry(3, 3, 2.4, 26).rotateZ(1.57), std('#17171a', .9))); w.add(mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.5, 12).rotateZ(1.57), chrome)); for (let i = 0; i < 5; i++) { const b = mesh(new THREE.BoxGeometry(2.56, .4, 1.5), std('#33353b')); b.rotation.x = i * 1.257; w.add(b); } g.add(w); wheels.push(w); }
  for (const s of [-1, 1]) { g.add(mesh(new THREE.SphereGeometry(1.1, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff6dc' }), s * 5.8, 5.6, 19.9)); g.add(mesh(new RoundedBoxGeometry(2.6, 1.2, .8, 2, .3), new THREE.MeshBasicMaterial({ color: '#ff2a1c' }), s * 5.8, 6, -20.2)); if (o.on) { const h = halo('#ffedc0', 13, .7); h.position.set(s * 5.8, 5.6, 21); g.add(h); const r = halo('#ff2a1c', 7, .6); r.position.set(s * 5.8, 6, -21); g.add(r); } }
  if (taxi) { const s = new THREE.Mesh(new RoundedBoxGeometry(5, 1.6, 1.6, 3, .4), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); s.position.set(0, 14.7, -1.5); g.add(s); for (const sd of [-1, 1]) { const ck = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.3), new THREE.MeshStandardMaterial({ map: canvasTex(512, 24, (x) => { for (let i = 0; i < 43; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f2b91e'; x.fillRect(i * 12, j * 12, 12, 12); } }) })); ck.position.set(sd * 8.53, 6.6, 0); ck.rotation.y = sd * 1.5708; g.add(ck); } }
  g.userData = { wheels, roll(d) { wheels.forEach(w => w.rotation.x += d / 3); } }; return g;
}

export function roomba() {
  const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(2.2, 2.2, .85, 40), std('#26282d', .3, .3), 0, .55, 0)); g.add(mesh(new THREE.CylinderGeometry(1.75, 1.85, .1, 40), std('#4a4e57', .25, .5), 0, 1, 0)); g.add(mesh(new THREE.CylinderGeometry(.45, .45, .16, 24), std('#c9ced6', .2, .8), 0, 1.02, 0));
  const l = mesh(new THREE.TorusGeometry(.55, .05, 8, 30).rotateX(1.57), new THREE.MeshBasicMaterial({ color: '#5cf0a0' }), 0, 1.09, 0); g.add(l); const h = halo('#5cf0a0', 3.4, .5); h.position.y = 1.3; g.add(h); g.userData = { led: l, halo: h }; return g;
}
