// The giant in 4B: his phone light, his broom, his stomp, and how he looks under the furniture.
// main.js decides what he knows (patrol, chase, search); this file decides what he does about it.
import { THREE, clamp, lerp, damp, angDiff, halo, glowTex } from './core.js';
import { covered } from './shade.js';
import { GRIP } from './assets.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), ease = k => k * k * (3 - 2 * k);
const REACH = 14, ANGLE = .42, RANGE = 46; // broom length from the shoulder, half-width of the beam, how far the light carries
const ARM = { low: [V(-.95, -.3, .2), V(.6, -.3, .74)], carry: [V(-.3, -.95, .1), V(-.08, -.25, .96)], up: [V(-.35, .75, .56), V(.05, .8, .6)], down: [V(-.12, -.9, .42), V(.03, -.25, .97)] }; // upper arm, forearm
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
// Turn a wrist so that direction a in the hand points along A in the room, and b as nearly as it can along B.
// Most of the twist goes into the forearm, as it does in a real arm.
function turnHand(hand, fore, a, b, A, B) {
  const basis = (m, p, q) => { const x = p.clone().normalize(), y = q.clone().addScaledVector(x, -q.dot(x)).normalize(); return m.makeBasis(x, y, x.clone().cross(y)); };
  q1.setFromRotationMatrix(basis(m1, A, B).multiply(basis(m2, a, b).transpose())); fore.getWorldQuaternion(q2).invert().multiply(q1); // q2: the hand as the forearm sees it
  const f = hand.position.clone().normalize(), k = f.x * q2.x + f.y * q2.y + f.z * q2.z; q3.set(f.x * k, f.y * k, f.z * k, q2.w).normalize(); if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w);
  q1.identity().slerp(q3, .7); fore.quaternion.multiply(q1); hand.quaternion.copy(q1.invert()).multiply(q2); fore.updateMatrixWorld(true);
}

function makeBroom() {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: '#8a5f38', roughness: .7 }), red = new THREE.MeshStandardMaterial({ color: '#7a1f1a', roughness: .5 }), straw = new THREE.MeshStandardMaterial({ color: '#8f6c38', roughness: 1 });
  const add = (geo, m, z) => { const o = new THREE.Mesh(geo, m); o.position.z = z; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.CylinderGeometry(.2, .2, 14.5, 10).rotateX(Math.PI / 2), wood, 3.4); add(new THREE.BoxGeometry(3.4, .75, 1), red, 10.7);
  const n = 330, b = new THREE.InstancedMesh(new THREE.CylinderGeometry(.045, .03, 2.6, 5).rotateX(Math.PI / 2), straw, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) { const j = k => (i * k % 17 - 8) / 8, x = (i % 33 - 16) / 16 + j(7) * .03, y = (i / 33 | 0) / 4.5 - 1 + j(5) * .08; m.compose(V(x * 1.7, y * .36, 12.3), q.setFromEuler(e.set(-y * .14 + j(3) * .03, x * .17 + j(11) * .04, 0)), V(1, 1, .94 + j(13) * .08)); b.setMatrixAt(i, m); }
  b.castShadow = true; b.frustumCulled = false; g.add(b); return g; // the grip is at the origin, the bristles at +z
}
// light hanging in the air along the beam
function makeBeam() {
  const g = new THREE.ConeGeometry(Math.tan(ANGLE) * RANGE * .8, RANGE * .8, 40, 1, true).rotateX(-Math.PI / 2).translate(0, 0, RANGE * .4);
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float z; varying vec3 n, v; void main(){ z = position.z; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float z; varying vec3 n, v; void main(){ float k = 1. - z / ${(RANGE * .8).toFixed(1)}; gl_FragColor = vec4(vec3(.75, .88, 1.) * k * k * .16 * pow(abs(dot(normalize(n), normalize(v))), 1.6) * smoothstep(1., 4., length(v)), 1.); }` }));
  o.frustumCulled = false; o.castShadow = false; return o;
}

export class Giant {
  constructor(h, scene, shadows) {
    this.h = h; this.scene = scene; this.act = h.mesh.userData.act; this.move = null; this.cd = 1; this.crouch = 0; this.told = {}; this.dust = [];
    this.broom = makeBroom(); this.beam = makeBeam(); this.glare = halo('#dcecff', 5, .8); this.torch = new THREE.SpotLight('#dff0ff', 260, RANGE + 6, ANGLE, .5, 1);
    if (shadows) { const s = this.torch.shadow; this.torch.castShadow = true; s.mapSize.setScalar(1024); s.camera.near = 2.5; s.bias = -.002; s.normalBias = .05; }
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: '#020203', transparent: true, opacity: 0, depthWrite: false }));
    this.from = V(h.x, 13, h.z); this.aim = V(h.x, 0, h.z + 12); this.dir = V(0, 0, 1); this.arm = ARM.carry.map(v => v.clone()); this.pitch = -1.2;
    scene.add(this.broom, this.beam, this.glare, this.torch, this.torch.target, this.mark); h.mesh.userData.anim(0, 0, 0); this.pose(0, .001);
  }
  // how strongly the phone light falls on a point
  lights(W, x, y, z) {
    const f = this.from, dx = x - f.x, dy = y - f.y, dz = z - f.z, d = Math.hypot(dx, dy, dz); if (d > RANGE) return 0;
    const c = (dx * this.dir.x + dy * this.dir.y + dz * this.dir.z) / d; if (c < Math.cos(ANGLE * .95) || !W.sees(f.x, f.y, f.z, x, y, z)) return 0;
    return clamp((RANGE - d) / 16, 0, 1);
  }
  get eye() { return lerp(18, 2.2, this.crouch); }
  // The place to look when he has lost you: the spot itself, or the nearest thing you could have gone under.
  hidingPlace(W, [x, z]) {
    if (covered(W, x, 0, z)) return [x, z];
    for (const r of [3, 5, 7.5, 10]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (covered(W, X, 0, Z) && !W.inside(X, 0, Z)) return [X, Z]; }
    return [x, z];
  }
  // Pick an attack that suits where Pip is. Returns true while he is busy with one.
  attack(c, dt) {
    const h = this.h, { P, W } = c; this.cd -= dt; if (this.move) { this.swing(c, dt); return true; } if (h.state !== 'chase' || !h.sees || this.cd > 0) return false;
    const dx = P.x - h.x, dz = P.z - h.z, d = Math.hypot(dx, dz), under = P.y < 2 && covered(W, P.x, P.y, P.z), off = Math.abs(angDiff(h.yaw, Math.atan2(dx, dz)));
    if (off > .5 || d > 17) return false;
    const kind = under ? this.crouch > .8 ? 'sweep' : null : P.y < 2 && d < 7.5 && this.last !== 'stomp' ? 'stomp' : d > 3 && d < 13.5 && P.y < 13 ? 'slam' : P.y < 2 && d < 7.5 ? 'stomp' : null;
    if (!kind) return false;
    c.sfx('whoosh'); this.last = kind; this.move = { kind, k: 0, x: P.x, y: P.y, z: P.z, yaw: Math.atan2(dx, dz) };
    const tip = { stomp: 'His foot goes up. MOVE!', slam: 'The broom goes up. Dodge sideways!', sweep: 'He can see under here! Jump the broom or run out the other side.' }[kind]; if (!this.told[kind]) { this.told[kind] = 1; c.toast(tip, true); }
    return true;
  }
  swing(c, dt) {
    const m = this.move, h = this.h, { P, W } = c, T = { stomp: [.5, .85, 1.45], slam: [.6, .95, 1.8], sweep: [.7, .9, 2] }[m.kind], was = m.k; m.k += dt; const hit = was < T[1] && m.k >= T[1];
    if (m.k < T[0]) { // he follows you, then commits
      m.x = P.x; m.y = P.y; m.z = P.z; m.yaw = Math.atan2(P.x - h.x, P.z - h.z); }
    h.yaw += angDiff(h.yaw, m.yaw) * (1 - Math.exp(-10 * dt)); const s = Math.sin(m.yaw), o = Math.cos(m.yaw), dx = P.x - h.x, dz = P.z - h.z, along = dx * s + dz * o, side = dx * o - dz * s;
    if (m.kind === 'stomp') {
      if (m.k < T[1]) { const lx = this.act.legX, tx = m.x - s * 4.6 - o * lx - h.x, tz = m.z - o * 4.6 + s * lx - h.z, e = Math.hypot(tx, tz) || 1, g = Math.min(e, 11 * dt); W.move(h, tx / e * g, -20 * dt, tz / e * g); }
      if (hit) { const lx = this.act.legX, fx = h.x + s * 4.6 + o * lx, fz = h.z + o * 4.6 - s * lx, r = Math.hypot(P.x - fx, P.z - fz); this.thud(c, fx, h.y, fz, r); if (r < 2.1 && P.y < h.y + 1.6 && !covered(W, P.x, P.y, P.z)) c.hurt(h.dmg, fx, fz, 'Stomped!', 15); }
    } else if (m.kind === 'slam') {
      if (hit) { const x = h.x + s * REACH, z = h.z + o * REACH; this.thud(c, x - s * 1.5, m.y, z - o * 1.5, Math.hypot(P.x - x, P.z - z), 1); if (along > 2 && along < REACH + 1.6 && Math.abs(side) < (along > REACH - 4 ? 2.5 : 1) && Math.abs(P.y - m.y) < 1.8 && !covered(W, P.x, P.y, P.z)) c.hurt(h.dmg, P.x - o * (side || 1), P.z + s * (side || 1), 'Whacked with the broom!', 15); }
    } else {
      m.turn = lerp(-.55, .55, ease(clamp((m.k - T[1]) / .75, 0, 1))); if (hit) c.sfx('sweep');
      if (m.k > T[1] && m.k < T[1] + .75) { const a = angDiff(m.yaw + m.turn, Math.atan2(dx, dz)); if (Math.abs(a) < .1 && Math.hypot(dx, dz) < REACH + 5 && P.y < h.y + .9) c.hurt(h.dmg, P.x - o, P.z + s, 'Swept out with the broom!', 13); }
    }
    if (m.k >= T[2]) { this.move = null; this.cd = 1.1; }
  }
  thud(c, x, y, z, d, broom) {
    c.sfx(broom ? 'whack' : 'slam', clamp(1.2 - d / 50, .3, 1)); c.P.shake = Math.max(c.P.shake, clamp(.55 - d / 45, 0, .5));
    for (let i = 0; i < 12; i++) { const a = i * .5236, q = halo('#8a7660', 1.4, .2); q.position.set(x + Math.sin(a), y + .3, z + Math.cos(a)); q.userData = { a, k: 0, s: 5 + i % 3 * 2 }; this.scene.add(q); this.dust.push(q); }
  }
  // Runs after the body has moved: arms, broom, light and the shadow of whatever is about to land.
  update(c, dt) {
    const h = this.h, { P, W, t } = c, m = this.move, A = this.act, under = P.y < 2 && covered(W, P.x, P.y, P.z), low = m ? m.kind === 'sweep' : h.state === 'chase' ? under && h.near < 17 && h.lost < 2 : h.state === 'search' && h.there && h.low;
    this.crouch = clamp(this.crouch + dt * (low ? 1.7 : -1.9), 0, 1); A.crouch = ease(this.crouch);
    if (low && this.crouch < 1 && !(h.state === 'search' && !h.last)) { const [x, z] = h.state === 'search' ? h.last : [P.x, P.z], e = Math.hypot(h.x - x, h.z - z) || 1; if (e < 13) { W.move(h, (h.x - x) / e * 6 * dt, 0, (h.z - z) / e * 6 * dt); h.mesh.position.set(h.x, h.y, h.z); } } // room to get down on hands and knees
    let up = 0, lift = 0, stomp = 0, bend = 0, turn = 0, mark = 0, target = 'carry', rate = 7;
    if (m?.kind === 'stomp') { stomp = clamp(m.k / .15, 0, 1) * clamp((1.45 - m.k) / .3, 0, 1); lift = m.k < .7 ? ease(clamp(m.k / .5, 0, 1)) : clamp((.85 - m.k) / .15, 0, 1); mark = clamp(m.k / .85, 0, 1) * (m.k < .9 ? 1 : 0); }
    if (m?.kind === 'slam') { const d = m.k < .8; target = d ? 'up' : m.k < 1.4 ? 'down' : 'carry'; rate = d ? 7 : m.k < 1.4 ? 26 : 6; bend = d ? -.18 : clamp((1.8 - m.k) / .4, 0, 1) * (m.y > 5 ? .2 : .75); mark = d ? m.k / .8 : 0; up = d ? 1 : 0; }
    if (this.crouch > .3) target = 'low'; if (m?.kind === 'sweep') { turn = m.k < .9 ? lerp(0, -.55, ease(clamp(m.k / .7, 0, 1))) : m.turn * clamp((2 - m.k) / .3, 0, 1); }
    A.stomp = stomp; A.lift = lift; A.bend = damp(A.bend, bend, up ? 6 : 16, dt); this.arm.forEach((v, i) => v.lerp(ARM[target][i], 1 - Math.exp(-rate * dt))); A.broom = this.arm;
    h.mesh.userData.anim(t, h.sp, dt); this.pose(turn, dt);
    const s = Math.sin(h.yaw), o = Math.cos(h.yaw), k = this.mark; k.material.opacity = mark * .85; k.visible = mark > .02;
    if (m?.kind === 'stomp') { k.position.set(m.x, m.y + .13, m.z); k.rotation.y = h.yaw; k.scale.set(lerp(7, 3.6, mark), 1, lerp(11, 6.5, mark)); }
    if (m?.kind === 'slam') { k.position.set(h.x + s * 9.5, m.y + .13, h.z + o * 9.5); k.rotation.y = h.yaw; k.scale.set(lerp(8, 4.6, mark), 1, 14); }
    // where the light points: at you, around the place you vanished, or sweeping the floor ahead
    let x, y = .3, z, f = 3; if (h.state === 'chase') { const q = h.sees ? [P.x, P.z] : h.last || [P.x, P.z]; [x, z] = q; y = h.sees ? P.y + .4 : .4; f = 6; }
    else { const w = h.state === 'search' ? Math.sin(t * 1.5) * .5 : Math.sin(t * .75) * .55, r = h.state === 'search' && h.last ? clamp(Math.hypot(h.last[0] - h.x, h.last[1] - h.z), 7, 24) : 15 + Math.sin(t * .47) * 5; x = h.x + Math.sin(h.yaw + w) * r; z = h.z + Math.cos(h.yaw + w) * r; }
    this.aim.set(damp(this.aim.x, x, f, dt), damp(this.aim.y, y, f, dt), damp(this.aim.z, z, f, dt)); this.dir.subVectors(this.aim, this.from).normalize();
    this.torch.intensity = lerp(260, 80, A.crouch); this.torch.position.copy(this.from); this.torch.target.position.copy(this.aim); this.beam.position.copy(this.from); this.beam.lookAt(this.aim); this.glare.position.copy(this.from).addScaledVector(this.dir, .3);
    this.dust = this.dust.filter(q => { const u = q.userData; u.k += dt * 1.5; if (u.k >= 1) { this.scene.remove(q); q.material.dispose(); return false; } q.position.x += Math.sin(u.a) * u.s * (1 - u.k) * dt; q.position.z += Math.cos(u.a) * u.s * (1 - u.k) * dt; q.position.y += dt * .8; q.scale.setScalar(1.4 + u.k * 3); q.material.opacity = .2 * (1 - u.k); return true; });
  }
  pose(turn, dt) { // the hands turn to suit what they hold: the broom lies in one fist, the phone faces where its light goes
    const { hands, fores, lens } = this.act, h = this.h, m = this.move, b = this.broom; if (!hands) return; h.mesh.updateMatrixWorld(true);
    hands[0].getWorldPosition(v1); const floor = m?.kind === 'slam' ? m.y : h.y, reach = a => Math.asin(clamp(-(v1.y - floor - .45) / a, -1, 1)); let p = -1.2, rate = 8;
    if (m?.kind === 'slam') { p = m.k < .8 ? 2.5 : m.k < 1.4 ? reach(13) : -1.2; rate = m.k < .8 ? 7 : m.k < 1.4 ? 30 : 6; } else if (m?.kind === 'sweep' || this.crouch > .5) p = reach(8.4);
    this.pitch = damp(this.pitch, p, rate, dt); if (this.pitch < 0) this.pitch = Math.max(this.pitch, reach(13.4 - 5 * this.crouch));
    const y = h.yaw + turn, c = Math.cos(this.pitch), s = Math.sin(this.pitch), way = V(Math.sin(y) * c, s, Math.cos(y) * c), arm = i => hands[i].getWorldPosition(V()).sub(fores[i].getWorldPosition(v2));
    turnHand(hands[0], fores[0], GRIP[0].along, GRIP[0].ahead, way, arm(0)); hands[0].localToWorld(b.position.copy(GRIP[0].at)).addScaledVector(way, -5 * this.crouch);
    b.up.set(-Math.sin(y) * s, c, -Math.cos(y) * s); b.lookAt(v2.copy(b.position).add(way));
    turnHand(hands[1], fores[1], v1.copy(GRIP[1].palm).negate(), GRIP[1].along, this.dir, v2.set(Math.cos(h.yaw) * this.crouch, 1, -Math.sin(h.yaw) * this.crouch)); // tipped over when he is down low, to get the light under things
    lens.getWorldPosition(this.from);
  }
}
