// Pest control Friday: one night in Apartment 4B with an exterminator, his traps, and Nib in a cage.
// flags.friday is 1 while the night is on and 2 once it is over; flags.pest holds the traps already spoiled.
import { THREE, RoundedBoxGeometry, clamp, halo, canvasTex } from './core.js';
import { human } from './assets.js';
import { rodent, roomba } from './critters.js';
import { sfx } from './audio.js';

export const NEED = 8; // traps to spoil before Nib will come out
const spoiled = S => Object.keys(S.flags.pest || {}).length;
export const canStart = S => !S.flags.friday && S.stage >= 3 && S.stage !== 10 && S.stage !== 11;
// The night takes over the quest line at home and in 4B. Anywhere else the main quest shows as usual.
export const active = (S, map) => S.flags.friday === 1 && (map === 'apartment' || map === 'burrow');
export const goal = {
  q: 'Pest control Friday',
  o: S => S.flags.nib_free ? 'Get Nib home to Mama Brie' : spoiled(S) >= NEED ? 'Let Nib out of the cage on the coffee table' : `Spoil Frank's traps in 4B (${spoiled(S)}/${NEED})`,
  at: S => S.flags.nib_free ? ['burrow', 'mama'] : ['apartment', 'nib'],
};

const std = (color, roughness = .7, metalness = 0, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const box = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 3, r), cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);

/* ---------- the traps ---------- */
const GLUE = [['g1', -45, 28, 0], ['g2', -22, -26.6, 0], ['g3', 13.4, 8, 1], ['g4', 27, 21.6, 0], ['g5', 1, -10, 1]]; // id, x, z, turned
const BAIT = [['b1', -52.6, 2, 1], ['b2', 10, -37, 0], ['b3', 46.6, -8, 1], ['b4', -14, 37.2, 0]];
const BEEP = [['r1', -55.7, -24, Math.PI / 2], ['r2', 9.5, 39.6, Math.PI], ['r3', 55.7, 25, -Math.PI / 2]]; // id, x, z, facing
const SNAP = [['s1', -34, -24], ['s2', -8, 16], ['s3', 34, -22], ['s4', 41, 22]];
const BW = 5.2, BD = 3.4, REACH = 16;

function glueBoard(id) {
  const g = new THREE.Group(), glue = new THREE.MeshPhysicalMaterial({ color: '#c8b45a', roughness: .06, clearcoat: 1, transparent: true, opacity: .9 });
  add(g, box(BW, .1, BD, .04), std('#e8e2d0', .9), 0, .05, 0); g.userData.glue = add(g, box(BW - .7, .07, BD - .7, .03), glue, 0, .11, 0); g.userData.glue.castShadow = false;
  const tag = canvasTex(256, 32, (c, w, h) => { c.fillStyle = '#b3201a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 22px Figtree,sans-serif'; c.textAlign = 'center'; c.fillText('ZAP-IT  STICKY BOARD  ZAP-IT', w / 2, 24); }, false);
  for (const s of [-1, 1]) add(g, new THREE.PlaneGeometry(BW - .3, .3).rotateX(-Math.PI / 2), std('#fff', .8, 0, { map: tag }), 0, .108, s * (BD / 2 - .18), 0, s < 0 ? Math.PI : 0).castShadow = false;
  if (id === 'g4') for (const [x, z] of [[-1.2, .3], [.9, -.5], [.3, .6]]) add(g, new THREE.TorusGeometry(.2, .1, 8, 16).rotateX(1.57), std('#d9a14d', .9), x, .2, z); // breakfast, as a lure
  return g;
}
function baitBox() {
  const g = new THREE.Group(), k = std('#17191c', .45), lid = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#17191c'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd21f'; c.beginPath(); c.moveTo(128, 8); c.lineTo(182, 96); c.lineTo(74, 96); c.fill(); c.fillStyle = '#17191c'; c.font = '700 64px Figtree,sans-serif'; c.textAlign = 'center'; c.fillText('!', 128, 86); c.fillStyle = '#e8e2d0'; c.font = '700 20px Figtree,sans-serif'; c.fillText('ZAP-IT BAIT STATION', 128, 120); }, false);
  add(g, box(4, 1.7, 2.4, .2), k, 0, .85, 0); add(g, new THREE.PlaneGeometry(2.6, 1.3).rotateX(-Math.PI / 2), std('#fff', .6, 0, { map: lid }), 0, 1.71, 0).castShadow = false;
  add(g, new THREE.PlaneGeometry(1.1, .55), std('#fff', .6, 0, { map: lid }), 0, 1.1, 1.215).castShadow = false;
  const hole = new THREE.MeshBasicMaterial({ color: '#020203' }); g.userData.cork = []; const cork = std('#b98a55', 1);
  for (const x of [-1.15, 1.15]) { add(g, new THREE.CircleGeometry(.5, 24), hole, x, .7, 1.21).castShadow = false; add(g, new THREE.TorusGeometry(.5, .06, 8, 24), k, x, .7, 1.21); const c = add(g, cyl(.42, .5, .7), cork, x, .7, 1.3, 1.57); c.visible = false; g.userData.cork.push(c); }
  g.userData.pellets = [[-2.6, 2.1], [.2, 2.7], [2.4, 1.9]].map(([x, z]) => { const p = add(g, box(.42, .34, .42, .08), std('#1f8fd0', .5), x, .18, z, 0, x); return p; });
  return g;
}
function beeper() {
  const g = new THREE.Group(); add(g, box(1.8, 2.6, .12, .05), std('#efe9da', .5), 0, 1.9, .06); add(g, box(1.3, 1.7, .8, .16), std('#f7f7f4', .35), 0, 2, .5);
  for (let i = 0; i < 4; i++) add(g, box(.8, .08, .04, .01), std('#3a3d42'), 0, 1.6 + i * .18, .91);
  const led = add(g, new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff4a3a' }), 0, 2.6, .92), h = halo('#ff5a3a', 1.7, .5); h.position.set(0, 2.6, 1.1); g.add(h); g.userData = { led, h }; return g;
}
function cage() {
  const g = new THREE.Group(), m = std('#aeb6bd', .3, .85), bar = (w, h, d, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  bar(4.4, .1, 2.6, 0, .05, 0); for (let i = 0; i <= 11; i++) { const x = -2.15 + i * .391; for (const z of [-1.25, 1.25]) bar(.05, 2.2, .05, x, 1.15, z); bar(.05, .05, 2.5, x, 2.25, 0); }
  for (const x of [-2.15, 2.15]) for (const y of [.8, 1.6, 2.25]) for (const z of [-1.25, 1.25]) bar(.01 + (x < 0 ? 4.3 : 0), .06, .06, x < 0 ? 0 : x, y, z);
  for (let i = 0; i < 6; i++) bar(.05, 2.2, .05, 2.15, 1.15, -1.1 + i * .44);
  const door = new THREE.Group(); for (let i = 0; i < 6; i++) add(door, new THREE.BoxGeometry(.05, 2.1, .05), m, 0, -1.05, -1.1 + i * .44); for (const y of [-.1, -2]) add(door, new THREE.BoxGeometry(.07, .07, 2.4), m, 0, y, 0); door.position.set(-2.15, 2.2, 0); g.add(door); g.userData.door = door; return g;
}
const nibMesh = (scale, sit) => rodent({ back: '#9a7f6c', scale, ear: 1.3, sit, gear: ['bow'] });

/* ---------- Frank ---------- */
function frank() {
  const g = human('jacket'), bone = n => g.getObjectByName(n), red = std('#b3201a', .7), steel = std('#b9c0c6', .3, .8);
  // Fittings hang off bones, so they are placed in Frank's own space first and then handed over.
  const wear = (n, o, x, y, z) => { const b = bone(n); o.position.set(x, y, z); g.add(o); if (b) { g.updateMatrixWorld(true); b.attach(o); } return o; };
  const p = new THREE.Vector3(); g.updateMatrixWorld(true); const head = bone('head') ? g.worldToLocal(bone('head').getWorldPosition(p)).clone() : new THREE.Vector3(0, 20, 0), back = bone('spine2') ? g.worldToLocal(bone('spine2').getWorldPosition(p)).clone() : new THREE.Vector3(0, 15, 0);
  const cap = new THREE.Group(); add(cap, new THREE.SphereGeometry(1.32, 24, 12, 0, 7, 0, 1.5).scale(1, .85, 1.18), red); add(cap, cyl(1.02, 1.02, .1, 24).scale(1, 1, .8), red, 0, .1, 1.05, .1); const lampM = new THREE.MeshBasicMaterial({ color: '#fff6d8' }); add(cap, cyl(.3, .3, .3).rotateX(1.57), lampM, 0, .5, 1.4).castShadow = false; const hl = halo('#fff0c0', 2, .4); hl.position.set(0, .5, 1.6); cap.add(hl);
  const beam = new THREE.SpotLight('#fff2cf', 230, 60, .42, .5, 1); beam.position.set(0, .4, 1.4); beam.target.position.set(0, -20, 19); cap.add(beam, beam.target); wear('head', cap, head.x, head.y + 1.05, head.z + .3);
  const tank = new THREE.Group(); add(tank, new THREE.CapsuleGeometry(.95, 3, 8, 20), steel); add(tank, cyl(.3, .3, .7), red, 0, 2.7, 0); add(tank, box(1.96, 1.5, 1.96, .7), std('#ffd21f', .6), 0, -.2, 0); wear('spine2', tank, 0, back.y + .4, back.z - 1.75);
  return g;
}

/* ---------- the night ---------- */
// Takes the finished apartment and changes who and what is in it.
export function fridayNight(B, G, place) {
  const S = G.S, f = S.flags, W = B.world, P = G.P, done = f.pest ||= {}, spots = [], boards = [], boxes = [], beeps = [];
  let nagged = 0, told = 0, tFree = 0, cry = 9, pulseT = 1;
  const put = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; B.scene.add(m); return m; };
  const spoil = (id, line) => { if (done[id]) return; done[id] = 1; const n = spoiled(S); sfx('shiny'); G.toast(line); if (n === NEED && !f.nib_free) G.log('That will do. Now get Nib off the coffee table!'); else if (n < NEED) G.toast(`${n} of ${NEED} traps spoiled`); G.sync(); };
  // Frank walks over to look at a noise by taking a detour from the round he is on.
  const noise = (x, z, far = 45) => { const h = G.hunters[0]; if (!h || h.held > 0 || h.state === 'chase' || Math.hypot(h.x - x, h.z - z) > far) return; h.path = [...ROUND]; h.i %= ROUND.length; h.path.splice(h.i, 0, [clamp(x, -50, 48), clamp(z, -28, 25)]); h.state = 'patrol'; };

  for (const [id, x, z, turn] of GLUE) {
    const b = { id, x, z, w: (turn ? BD : BW) / 2, d: (turn ? BW : BD) / 2, on: !done[id], m: put(glueBoard(id), x, W.ground(x, z, 2), z, turn ? Math.PI / 2 : 0) }; boards.push(b);
    b.dust = () => { b.on = false; const m = b.m.userData.glue.material; m.color.set('#8d8172'); m.roughness = 1; m.clearcoat = 0; m.opacity = 1; }; if (!b.on) b.dust();
    spots.push({ id, x, y: 0, z, r: 3.9, time: 1.8, label: 'Kick dust over the glue', on: () => b.on, use: () => { b.dust(); if (P.glue) P.glue = 0; spoil(id, 'Fluffy. Not sticky at all.'); } });
  }
  for (const [id, x, z, turn] of BAIT) {
    const m = put(baitBox(), x, 0, z, turn ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : z < 0 ? 0 : Math.PI), b = { id, m, on: !done[id] }; boxes.push(b); W.add({ x0: x - (turn ? 1.2 : 2), x1: x + (turn ? 1.2 : 2), y0: 0, y1: 1.7, z0: z - (turn ? 2 : 1.2), z1: z + (turn ? 2 : 1.2) });
    m.updateMatrixWorld(true); b.pel = m.userData.pellets.map(q => ({ q, p: q.getWorldPosition(new THREE.Vector3()) }));
    b.plug = () => { b.on = false; for (const c of m.userData.cork) c.visible = true; for (const q of m.userData.pellets) q.visible = false; }; if (!b.on) b.plug();
    spots.push({ id, x, y: 0, z, r: 3.4, time: 1.5, label: 'Cork the bait box', on: () => b.on, use: () => { b.plug(); sfx('bump'); spoil(id, 'Corked. Nobody is having the blue candy.'); } });
  }
  for (const [id, x, z, ry] of BEEP) {
    const m = put(beeper(), x, 0, z, ry), ring = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 6, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff7a4a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); ring.position.set(x, .45, z); B.scene.add(ring);
    const b = { id, x, z, m, ring, r: 0, on: !done[id], wait: beeps.length * 1.1 }; beeps.push(b); b.kill = () => { b.on = false; ring.visible = m.userData.led.visible = m.userData.h.visible = false; }; if (!b.on) b.kill();
    spots.push({ id, x, y: 0, z, r: 2.6, time: 2.2, label: 'Chew through the wire', on: () => b.on, use: () => { b.kill(); sfx('zap'); noise(x, z, 60); spoil(id, 'Pop! Sweet, sweet silence.'); } });
  }
  // The vacuum met a glue board before you did.
  put(roomba(), -38.6, 0, 31.4, 2); W.add({ x: -38.6, z: 31.4, r: 2.2, y0: 0, y1: 1.05 }); put(glueBoard(), -38.4, .01, 31.2, .3);

  // Nib
  const cg = put(cage(), 28.4, 6, 5.4), nib = nibMesh(.72, .6), npc = { id: 'nib', name: 'Nib', tribe: 'mice', x: 28.4, y: 6.1, z: 5.4, ry: -Math.PI / 2, mesh: nib, show: () => !f.nib_free }; W.add({ x0: 26.2, x1: 30.6, y0: 6, y1: 8.3, z0: 4.1, z1: 6.7 });
  const ride = () => { const n = nibMesh(.5, .2); n.name = 'rider'; n.position.set(0, .56, -.3); G.me.add(n); cg.userData.door.rotation.z = -1.5; tFree = .01; }; if (f.nib_free) ride();
  G.freeNib = () => { if (f.nib_free) return; f.nib_free = 1; ride(); G.refresh(); sfx('snap'); sfx('squeak'); G.toast('CLANG! Frank heard that. Run for the hole!', true); G.sync(); const h = G.hunters[0]; if (h && !(h.held > 0)) Object.assign(h, { state: 'chase', aware: 1, last: [P.x, P.z], lost: -2, stuck: 0 }); };

  // The giant is no help. He is standing on the sofa.
  const guy = place.hunters[0].mesh; put(guy, 38, 6.9, 30.6, Math.PI + .5); G.idle.push(guy); let gasp = 0;
  const ROUND = [[-46, -21], [-12, -21], [8, -18], [38, -17], [42, -7], [11, -9], [9, 20], [-6, 24], [-38, 23], [-49, 10]];
  Object.assign(place, {
    title: 'Pest Control Friday', sub: 'Frank from Zap-It is in the building', music: 'heist', npcs: [npc], spots, roomba: null, lamps: .3, hemi: ['#a9b8d8', '#2c2a38', .17], sun: ['#c4d2ff', 3.6, place.sun[2]],
    traps: SNAP.filter(s => !done[s[0]]).map(([id, x, z]) => [x, z, id]),
    hunters: [{ name: 'Frank', mesh: frank(), path: ROUND, speed: 6.2, chase: 10.4, sight: 38, fov: .7, eye: 19, r: 2, h: 22, reach: 3, dmg: 1, hear: 20, human: 1, night: .65, hit: 'Whacked with a clipboard!', lostSay: ['It was RIGHT here.', 'They always come back.', 'Clever little guy.'], bark: ['We got a LIVE one!', 'Here, mousey mousey.', 'That\'ll be extra.', 'Eleven years and they still laugh at me.'] }],
  });
  const old = place.update;
  place.target = () => { // where the marker points
    if (f.nib_free) { const e = place.exits[0]; return { x: e.x, y: e.y + 2, z: e.z }; } if (spoiled(S) >= NEED) return { x: npc.x, y: 8.8, z: npc.z };
    let best = null, bd = 1e9; for (const s of [...spots, ...G.traps]) { if (typeof s.on === 'function' ? !s.on() : !s.on) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; best = s; } } return best && { x: best.x, y: 2.2, z: best.z };
  };
  place.hint = touch => P.glue ? (touch ? 'Stuck! Tap Jump to pull free.' : 'Stuck! Tap Space to pull free.') : pulseT < 0 && told < 6 ? 'Hop over the noise when it reaches you.' : '';
  place.tug = () => { // one tap of jump while stuck
    P.glue--; P.shake = Math.max(P.shake, .07); sfx('glue', .6); if (P.glue <= 0) { P.glue = 0; P.free = 1.1; P.vy = 12; P.vx = Math.sin(P.yaw) * 9; P.vz = Math.cos(P.yaw) * 9; P.grounded = false; sfx('jump'); G.toast('Free! You left some fur behind.'); }
  };
  place.update = (t, dt) => {
    old?.(t, dt); const h = G.hunters[0]; if (G.mode !== 'play') return;
    for (const tr of G.traps) if (!tr.on && tr.id && !done[tr.id]) spoil(tr.id, 'One less snapper.');
    P.free = (P.free || 0) - dt; if (P.glue && P.inv > 1.6) P.glue = 0; // being hit knocks you loose
    for (const b of boards) if (b.on) {
      const over = (o, k) => Math.abs(o.x - b.x) < b.w + k && Math.abs(o.z - b.z) < b.d + k;
      if (!P.glue && P.free <= 0 && P.inv <= 0 && P.grounded && P.y < .6 && over(P, -.25)) { P.glue = 7; P.vx = P.vz = 0; sfx('glue'); sfx('squeak'); noise(b.x, b.z); if (!f.glued) { f.glued = 1; G.toast('Glue! Every paw at once!', true); } }
      if (h && h.state === 'chase' && !(h.held > 0) && over(h, .5)) { h.held = 7; h.state = 'patrol'; h.aware = 0; h.cd = 1; b.dust(); f.frank_glued = 1; sfx('glue', 1, h); G.toast('Frank: Who put a glue board th— oh.', true); spoil(b.id, 'Frank is stuck to his own trap.'); }
    }
    for (const b of boxes) if (b.on) for (const { q, p } of b.pel) if (q.visible && P.y < .8 && Math.hypot(P.x - p.x, P.z - p.z) < .75 && P.inv <= 0) { q.visible = false; G.hurt(1, p.x, p.z, 'Blue candy is not candy.', 5); }
    pulseT = 1;
    for (const b of beeps) if (b.on) {
      const d = Math.hypot(P.x - b.x, P.z - b.z); if (b.wait > 0) { b.wait -= dt; b.ring.material.opacity = 0; b.r = 2.8; b.m.userData.led.visible = b.wait < .5; if (b.wait <= 0 && d < 30) sfx('beep', 1 - d / 30); continue; }
      const r0 = b.r; b.r += dt * 11; b.ring.scale.set(b.r, 12, b.r); b.ring.material.opacity = .8 * (1 - b.r / REACH); if (b.r > REACH) { b.wait = 2.6; continue; }
      if (d < REACH + 3) { pulseT = -1; if (d >= r0 && d < b.r && P.y < .75 && P.inv <= 0 && !P.climbing && W.sees(P.x, P.y + .5, P.z, b.x + Math.sin(b.m.rotation.y) * .8, 1, b.z + Math.cos(b.m.rotation.y) * .8)) { told++; const k = d || 1; P.vx = (P.x - b.x) / k * 15; P.vz = (P.z - b.z) / k * 15; P.vy = 7; P.grounded = false; P.stam = 0; P.shake = .3; sfx('beep', 1.6); if (told === 1) G.toast('EEEEEEE! That box screams at mice.', true); } }
    }
    if (!f.nib_free) { cry -= dt; if (cry < 0) { cry = 16; const d = Math.hypot(P.x - npc.x, P.z - npc.z); if (d < 34 && P.y < 4) { sfx('greet_mice', 2, npc); G.toast(['Nib: Pip? PIP! I\'m up on the table!', 'Nib: I found a free house! It has a door problem.', 'Nib: The floor is sticky, don\'t eat the floor!'][nagged++ % 3]); } } }
    else { const a = tFree; tFree += dt; for (const [k, l] of [[1.6, 'Nib: FASTER, PIP!'], [9, 'Nib: This is the best night of my LIFE.'], [20, 'Nib: Can we come back next Friday?']]) if (a < k && tFree >= k) G.toast(l); }
    gasp -= dt; if (gasp < 0 && Math.hypot(P.x - guy.position.x, P.z - guy.position.z) < 14) { gasp = 40; G.toast('The Giant: IT\'S RIGHT THERE! FRANK! FRANK!'); noise(P.x, P.z, 90); }
  };
  return place;
}
