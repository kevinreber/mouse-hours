// Loads the photo textures, furniture and people in assets/ (all public domain, see assets/CREDITS.md).
// need(map) must finish before a map is built; after that prop() and body() answer at once.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { wear } from './look.js';
import { packLater, texturesOf } from './pack.js';

const M = 12.5; // game units per metre
const NEED = {
  burrow: [],
  apartment: ['people/giant', ...['sofa.three-seat', 'chair.dining', 'chair.arm-modern', 'cabinet.wood-modern', 'shelf.display-oak', 'decor.books', 'decor.vase-ceramic', 'decor.vase-brass', 'table.coffee-rect', 'light.pendant-modern', 'plant.floor-tall', 'plant.floor-02', 'plant.table', 'art.frame-landscape', 'art.frame-small'].map(n => 'models/' + n)],
  street: ['people/suit', 'people/jacket', 'models/outdoor.table-set', 'models/planter.box-low', 'models/plant.floor-02'],
  alley: ['models/chair.shell-stacking', 'models/stool.bar-metal', 'models/planter.box-low'],
  park: ['people/suit'], subway: ['people/suit', 'people/woman'],
  friday: ['people/jacket'], // extra for 4B on pest control night
  bodega: ['models/stool.bar-metal', 'models/plant.table'],
};
// The surfaces each place is built with. One missing here still arrives, but a moment after the place opens.
const SURF = {
  burrow: 'grain fabric metal card', apartment: 'plaster tile wood metal marble fabric grain subtile rug', street: 'asphalt concrete brick metal grain bark fabric card snow', alley: 'asphalt brick concrete metal fabric grain card snow',
  park: 'grass concrete metal bark snow grain fabric', subway: 'concrete subtile asphalt grain metal fabric card', bodega: 'plaster tile metal grain card fabric',
};
export const surfacesOf = map => SURF[map].split(' ');
const DOORS = { burrow: ['apartment', 'street'], apartment: ['burrow'], street: ['alley', 'park', 'subway', 'bodega', 'burrow'], alley: ['street'], park: ['street'], subway: ['street'], bodega: ['street'] }; // where Pip can go next
const got = {}, wait = {}, early = new Set();
const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // tools/models/squeeze.mjs packs the shapes
gl.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'plain-images' }; }); // <img> works in places where fetching a blob is blocked

function load(name) {
  return wait[name] ||= gl.loadAsync(`assets/${name}.glb`).then(({ scene: s }) => { 
    const man = name.startsWith('people/'), seen = new Set();
    s.traverse(o => {
      if (!o.isMesh) return; o.userData.keep = true; o.castShadow = o.receiveShadow = true;
      for (const m of [o.material].flat()) { if (seen.has(m)) continue; seen.add(m); if (m.map) m.map.anisotropy = 8; if (!man && !m.transparent && !m.alphaTest) wear(m, { local: false, amt: .45, bump: .004 }); }
    });
    s.updateMatrixWorld(true); got[name] = { s, box: new THREE.Box3().setFromObject(s) };
  }).catch(e => { console.warn('Could not load', name, e); delete wait[name]; });
}
export const need = map => Promise.all((NEED[map] || []).map(load));
// Download what the places next door need, without opening it, one file at a time so it never holds up what is on screen.
export async function fetchNext(map, have) { // have: surfaces already here
  for (const m of DOORS[map]) for (const f of [...surfacesOf(m).filter(n => !have[n]).flatMap(n => [`surfaces/${n}.1k.webp`, `surfaces/${n}.1k.json`]), ...NEED[m].filter(n => !wait[n]).map(n => n + '.glb')]) {
    if (early.has(f)) continue; early.add(f); await fetch('assets/' + f, { priority: 'low' }).then(r => r.arrayBuffer()).catch(() => early.delete(f));
  }
}
// Shrink the textures of the models this place uses, and let go of every other model. They open again, from the browser's own store, when needed.
export function onlyFor(map) {
  for (const n in got) {
    if ((NEED[map] || []).includes(n) || map === 'apartment' && NEED.friday.includes(n)) { if (!got[n].packed) { got[n].packed = true; packLater(got[n].s); } continue; }
    const s = got[n].s; s.userData.gone = true; delete got[n]; delete wait[n]; for (const t of texturesOf(s)) t.dispose(); s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); } });
  }
}

// A piece of furniture standing on (x, y, z), facing ry. fit: [w, h, d] in game units, or leave out for true size.
export function prop(scene, name, x, y, z, { ry = 0, fit, k = 1, tint } = {}) {
  const a = got['models/' + name], g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); if (!a) return g;
  const o = a.s.clone(), s = a.box.getSize(new THREE.Vector3()), c = a.box.getCenter(new THREE.Vector3()), w = new THREE.Group();
  o.position.set(-c.x, -a.box.min.y, -c.z); w.add(o); w.rotation.y = Math.PI; // the models look down -z, the game looks down +z
  fit ? w.scale.set(fit[0] / s.x, fit[1] / s.y, fit[2] / s.z) : w.scale.setScalar(M * k);
  o.traverse(q => { if (q.isMesh) { q.userData.keep = true; q.userData.still = !!scene.isScene; if (tint) { q.material = q.material.clone(); q.material.color.set(tint); wear(q.material, { amt: .45, bump: .004 }); } } });
  g.add(w); g.updateMatrixWorld(true); return g;
}

/* ---------- people ---------- */
const mix = (a, b, k) => a + (b - a) * k, V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Z = V(0, 0, 1), Q = () => new THREE.Quaternion(), qa = Q(), qb = Q(), va = V(0, 0, 0);
// Where the giant's closed hands hold his broom and phone, in each wrist's own space: a point, the way the object runs, and the way the palm faces.
// tools/hands/grip.py closed the hands and printed these. ahead is the way the open hand points.
export const GRIP = [{ at: V(-0.121, -0.899, 0.653), along: V(0.615, 0.407, 0.675), palm: V(0.686, -0.699, -0.203), ahead: V(-.718, -.696, -.028) }, { at: V(-0.059, -0.685, 1.108), along: V(-0.248, -0.038, 0.968), palm: V(-0.686, -0.699, -0.203), ahead: V(.718, -.696, -.028) }];
// kind: giant, suit, jacket or woman. Bones rest unrotated, so every rotation below is about the world's axes.
export function human(kind, { phone = false, tint, scale = 1 } = {}) {
  const g = new THREE.Group(), a = got['people/' + kind], b = {};
  const legs = [-1, 1].map(s => ({ s, position: { x: s * 1.2 }, rotation: { x: 0 }, userData: { k: { rotation: { x: 0 } } } }));
  const act = { fores: null, lens: null, crouch: 0, stomp: 0, lift: 0, bend: 0, broom: null, hands: null, legX: -1.2 }; g.userData = { legs, act, top: 24, anim() { } }; if (!a) return g;
  const o = clone(a.s); g.add(o); g.scale.setScalar(scale);
  o.traverse(m => { if (m.isBone) b[m.name] = m; if (m.isMesh) { m.userData.keep = true; if (tint && /suit/.test(m.material.name)) { m.material = m.material.clone(); m.material.color.set(tint); } } });
  const side = s => s > 0 ? '_L' : '_R', rootY = b.root.position.y, rootZ = b.root.position.z;
  for (const l of legs) {
    const e = side(l.s); Object.assign(l, { up: b['upperleg' + e], lo: b['lowerleg' + e], ft: b['foot' + e], arm: b['upperarm' + e], fore: b['lowerarm' + e], hand: b['wrist' + e] });
    const d = l.lo.position.clone().add(l.ft.position); l.in = Math.atan2(d.x, -d.y) - l.s * .02; l.A = l.lo.position.length(); l.B = l.ft.position.length(); // legs rest apart: bring them under the hips
    l.u0 = l.fore.position.clone().normalize(); l.f0 = l.hand.position.clone().normalize(); l.position.x = l.up.position.x; l.sole = rootY + l.up.position.y + l.lo.position.y + l.ft.position.y;
  }
  act.hands = legs.map(l => l.hand); act.fores = legs.map(l => l.fore); act.legX = legs[0].position.x;
  const aim = (l, up, fore) => { qa.setFromUnitVectors(l.u0, up.normalize()); l.arm.quaternion.copy(qa); qb.setFromUnitVectors(l.f0, fore.normalize()); l.fore.quaternion.copy(qa).invert().multiply(qb); };
  if (phone) {
    const l = legs[1], p = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(.95, 1.95, .12), new THREE.MeshStandardMaterial({ color: '#101114', roughness: .25 })), scr = new THREE.Mesh(new THREE.PlaneGeometry(.86, 1.82), new THREE.MeshBasicMaterial({ color: '#cfe6ff' })); scr.position.z = -.065; scr.rotation.y = Math.PI; p.add(body, scr); body.castShadow = true;
    l.pose = [V(.2, -.86, .42), V(-.42, .42, .8)]; aim(l, l.pose[0].clone(), l.pose[1].clone()); l.hand.add(p); const G = GRIP[1], z = G.palm.clone().negate(), y = G.along.clone().addScaledVector(z, -G.along.dot(z)).normalize(); p.position.copy(G.at); p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); // the screen faces the palm, the light shines out of the back
    const lens = act.lens = new THREE.Mesh(new THREE.CircleGeometry(.09, 16), new THREE.MeshBasicMaterial({ color: '#f4f9ff' })); lens.position.set(-.28, .8, .066); p.add(lens);
  }
  let walk = null;
  g.userData.anim = (t, sp = 0, dt = 0, ph = 0) => {
    const k = Math.min(sp / 5, 1), run = Math.min(Math.max(sp - 7, 0) / 4, 1), amp = (.4 + run * .16) * k; walk = (walk ?? ph) + sp * dt * (.37 - run * .08) / scale; const w = g.userData.walk = walk; let low = 9; const cr = act.crouch, st = act.stomp, lean = cr * 2.05 + act.bend, level = v => v.applyAxisAngle(X, -lean); // level: a direction in the room, as seen from a leaning chest
    for (const l of legs) {
      const p = w + (l.s > 0 ? Math.PI : 0), s = Math.sin(p), c = Math.cos(p), back = l.s < 0; let hip = -s * amp - .05 * k, knee = (Math.max(0, Math.cos(p - .15)) ** 1.4 * (.9 + run * .5) + .07) * k;
      if (st) { hip = mix(hip, back ? mix(-.42, -1.2, act.lift) : mix(.36, .05, act.lift), st); knee = mix(knee, back ? mix(.03, 1.25, act.lift) : .06, st); } // legs[0] does the stomping
      if (cr) { hip = mix(hip, -.95, cr); knee = mix(knee, 2.5, cr); } // down on hands and knees
      l.rotation.x = hip; l.userData.k.rotation.x = knee;
      l.up.quaternion.setFromAxisAngle(X, hip).multiply(qa.setFromAxisAngle(Z, -l.in)); l.lo.quaternion.setFromAxisAngle(X, knee);
      let pitch = (hip + knee) * (c > 0 ? .3 : s < 0 ? .4 : .1); if (st) pitch = mix(pitch, back ? -.3 * act.lift : .3 * (1 - act.lift), st); if (cr) pitch = mix(pitch, 2.7, cr); l.ft.quaternion.setFromAxisAngle(Z, l.in).multiply(qa.setFromAxisAngle(X, pitch - hip - knee));
      low = Math.min(low, l.up.position.y - l.A * Math.cos(hip) - l.B * Math.cos(hip + knee) - l.sole * Math.cos(pitch) - Math.max(2.4 * Math.sin(pitch), -.75 * Math.sin(pitch))); // lowest point of either shoe
      if (act.broom) aim(l, level(back ? act.broom[0].clone() : V(.25 + cr * .2, -.72 + cr * .1, .64 + cr * .16)), level(back ? act.broom[1].clone() : V(-.12, .45 - cr * .8, .88))); // broom in one hand, phone light held out in the other
      else if (l.pose) aim(l, va.copy(l.pose[0]).clone(), l.pose[1].clone());
      else { const f = -s * (.38 + run * .3) * k + .04, e = .22 + .16 * k + run * .9 + Math.max(0, -s) * .2 * k; aim(l, V(l.s * .17, -Math.cos(f), Math.sin(f)), V(l.s * .02, -Math.cos(f + e), Math.sin(f + e))); }
    }
    const tw = Math.sin(w) * .07 * k, br = Math.sin(t * 1.5 + ph) * .012;
    b.root.position.y = -low; b.root.position.z = rootZ - cr * 5; b.root.rotation.set(0, tw, Math.sin(w * 1 + .4) * .02 * k); b.spine4.rotation.set(.03 * k + run * .1 + lean * .45, -tw, 0); b.spine2.rotation.set(br + run * .05 + lean * .35, -tw * .8, 0); b.spine.rotation.set(br + lean * .2, -tw * .5, 0);
    const up = act.broom ? .12 - lean * .46 : phone ? .2 : .04; b.neck.rotation.set(up, 0, 0); b.head.rotation.set(act.broom ? up : phone ? .24 : .02 + Math.sin(t * .37 + ph) * .04, tw * .6 + (phone && !act.broom ? 0 : Math.sin(t * .43 + ph * 2) * .16), 0);
  };
  g.userData.anim(0, 0, 0, 0); walk = null; return g;
}
