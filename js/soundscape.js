// What each place sounds like: its air, the things in it that hum, drip and rumble, everything that moves, and Pip's own paws.
import { clamp, lerp } from './core.js';
import { Loop, play, heard, say, sfx, setEar, setRoom, setAir, audible, footfall } from './audio.js';

/* ---------- paws ---------- */
const UNDER = { wood: 'wood', grain: 'wood', bark: 'wood', matte: 'wood', satin: 'wood', tile: 'tile', subtile: 'tile', marble: 'tile', gloss: 'tile', glass: 'tile', brick: 'stone', concrete: 'stone', asphalt: 'stone', plaster: 'stone', fabric: 'cloth', rug: 'cloth', card: 'card', pack: 'card', bag: 'bag', metal: 'metal', grass: 'grass', snow: 'snow' };
const LOUD = { wood: .2, tile: .15, stone: .17, cloth: .2, snow: .24, grass: .2, metal: .17, card: .21, bag: .17, ice: .15 };
// The floor itself, where there is nothing solid under Pip: the slabs in js/maps.js.
const FLOOR = { burrow: () => 'wood', apartment: x => x < -6 ? 'tile' : 'wood', street: () => 'stone', alley: () => 'stone', subway: () => 'stone', bodega: () => 'tile', park: (x, z, L) => Math.hypot(x - L.ice[0], z - L.ice[1]) < 19 ? 'ice' : Math.abs(x) < 7 || z > 18 && z < 32 ? 'stone' : 'grass' };
export function surface(P, L, W) {
  if (P.climbing) return UNDER[P.hit?.c.m] || 'cloth'; if (P.on?.dyn) return 'card';
  if ((!P.on || P.on.m === 'concrete') && W.drifts?.some(([x, z, r]) => Math.hypot(P.x - x, P.z - z) < r * .75)) return 'snow'; if (!P.on) return FLOOR[L.name]?.(P.x, P.z, L) || 'stone';
  const m = P.on.m; return m === 'satin' && (L.name === 'alley' || L.name === 'street') ? 'metal' : UNDER[m] || 'wood';
}
export function paw(P, L, W, what, speed = 0) {
  const s = surface(P, L, W), v = LOUD[s];
  if (what === 'jump') { sfx('jump'); play('paw_' + s, { v: v * .9, rate: .9 }); return; }
  if (what === 'land') { const k = clamp((speed - 5) / 26, 0, 1); play('paw_' + s, { v: v * lerp(.9, 2.6, k), rate: lerp(.95, .7, k) }); if (k > .2) play('thump', { v: .5 * k, rate: s === 'metal' || s === 'card' ? 1.3 : 1 }); return; }
  play('paw_' + s, { v: v * (P.sneak ? .28 : P.run ? 1.15 : .8), rate: P.sneak ? .9 : 1, vary: .1 }); if (P.climbing) play('scrabble', { v: .1, vary: .15 });
}

/* ---------- places ---------- */
const anyOf = a => a[Math.random() * a.length | 0], rnd = (a, b) => a + Math.random() * (b - a), spot = (r, y) => P => ({ x: P.x + rnd(-r, r), y, z: P.z + rnd(-r, r) });
// room: [seconds of echo, how bright it is in Hz, how much of it]. air: [loop, loudness, dullest it gets].
// things: [loop, x, y, z, loudness, how far it carries, how else play it]. now and then: [sound, seconds between, where, loudness, more].
const TUBES = [-90, -54, -18, 18, 54, 90].flatMap(x => [[x, 25, -30], [x, 25, 30]]), TREES = [[-70, 30, -30], [-40, 30, -60], [45, 30, -70], [75, 30, -45], [-30, 30, 70], [80, 30, 70], [12, 50, -58]];
const PLACE = {
  burrow: { room: [.3, 2600, .22], air: [['l_room', .16], ['l_draught', .018, 900]],
    things: [['l_tv', -15, 1, -5.5, .2, 26, { cut: 420 }], ['l_city', 15, 1, 4, .5, 24, { cut: 500 }], ['l_wind', 15, 1, 4, .12, 18], ['l_fire', -13, 3, -2.5, .16, 16], ['l_fire', 8, 3, -9, .16, 14, { rate: 1.07 }]], tick: [12.6, 2.2, -8.2, .1, 15, .5],
    sometimes: [['knock', [18, 40], () => ({ x: -16, y: 6, z: 8 }), .16, { cut: 900, far: 90 }]] },
  apartment: { room: [.65, 3600, .24], air: [['l_room', .2]],
    things: [['l_fridge', -5.5, 2, -28.4, .24, 62], ['l_tv', 24, 13, -34, .34, 85], ['l_draught', -39, 21, -38, .07, 60], ['l_city', -39, 21, -38, .5, 70, { cut: 600 }], ['l_steam', -53.4, 4, -8, .035, 32], ['l_fire', -33.6, 12, 7.6, .07, 18]],
    sometimes: [['drip', [2.2, 4.5], () => ({ x: -45, y: 12.5, z: -35.5 }), .32, { far: 60 }], ['knock', [14, 32], () => ({ x: -53.3, y: 4, z: rnd(-13, -3) }), .3, { far: 90 }], ['creak', [16, 40], spot(40, 20), .16, { far: 90, wall: false }], ['siren', [50, 110], () => ({ x: -39, y: 21, z: -38 }), .07, { far: 130, cut: 800 }]] },
  street: { room: [1.1, 2600, .15], outdoor: 1, air: [['l_city', .5], ['l_wind', .13]],
    things: [['l_neon', 18, 19, 93, .1, 42], ['l_tunnel', 108, 2, -28, .6, 46], ['l_steam', 58, 9, -25, .05, 34], ['l_fridge', 8, 4, -41.5, .16, 34, { rate: 1.2 }]],
    sometimes: [['siren', [35, 80], spot(140, 60), .12, { far: 330, wall: false, cut: 1300 }], ['honk', [14, 36], P => ({ x: P.x + anyOf([-1, 1]) * 150, y: 20, z: rnd(-60, 120) }), .32, { far: 260, wall: false, cut: 1100 }], ['shopbell', [25, 55], () => ({ x: 3.4, y: 18, z: 93.5 }), .2, { far: 80 }], ['flap', [20, 45], spot(30, 26), .22, { far: 90, wall: false }]] },
  alley: { room: [1.5, 2400, .26], outdoor: 1, air: [['l_city', .28, 700], ['l_draught', .07]],
    things: [['l_neon', -22.5, 29, 34, .15, 60], ['l_neon', 22.5, 33, -14, .12, 60, { rate: 1.06 }], ['l_steam', 0, .6, 20, .09, 30], ['l_tunnel', 0, .6, 20, .3, 30], ['l_fire', -10, 3.4, -50, .16, 22], ['l_fire', 10, 3.4, -50, .16, 22, { rate: .93 }]],
    sometimes: [['drip', [1.6, 4], () => ({ x: 21.5, y: .6, z: -24 }), .36, { far: 48 }], ['clatter', [22, 50], spot(34, 3), .24, { far: 80, wall: false }], ['greet_rats', [9, 22], () => anyOf([[-18, 4, 17], [18, 4, -11], [-18, 4, -33], [18, 3, 47]].map(([x, y, z]) => ({ x, y, z }))), .13, { far: 70, wall: false }], ['siren', [45, 100], spot(90, 90), .12, { far: 330, wall: false, cut: 900 }]] },
  park: { room: [1.3, 1800, .08], outdoor: 1, air: [['l_wind', .26], ['l_city', .2, 420]], things: [['l_draught', 12, 40, -58, .14, 90]],
    sometimes: [['owl', [22, 50], () => { const [x, y, z] = anyOf(TREES); return { x, y, z }; }, .2, { far: 190, wall: false }], ['bough', [9, 24], P => { const [x, y, z] = TREES.reduce((a, b) => Math.hypot(a[0] - P.x, a[2] - P.z) < Math.hypot(b[0] - P.x, b[2] - P.z) ? a : b); return { x, y, z }; }, .22, { far: 90, wall: false }], ['icecrack', [12, 30], () => ({ x: 52 + rnd(-9, 9), y: .2, z: -18 + rnd(-9, 9) }), .3, { far: 85, wall: false }], ['greet_pigeons', [7, 16], () => ({ x: -45, y: 14, z: 27 }), .28, { far: 75, wall: false }]] },
  subway: { room: [3, 2100, .42], air: [['l_tunnel', .42], ['l_room', .1]], near: [['l_tube', TUBES, .09, 62]],
    things: [['l_fridge', 66, 3, -36, .2, 42, { rate: 1.12 }], ['l_steam', -76, 9, -36, .05, 30], ['l_radio', 68.5, 1.4, 39, .3, 48]],
    sometimes: [['drip', [1.2, 3.6], P => ({ x: P.x + rnd(-30, 30), y: -12.5, z: rnd(-4, 4) }), .34, { far: 75, wall: false }], ['squeal', [40, 90], () => ({ x: anyOf([-190, 190]), y: -8, z: 0 }), .1, { far: 420, wall: false, rate: .35, cut: 1500 }]] },
  bodega: { room: [.7, 3400, .22], air: [['l_room', .2]],
    things: [['l_fridge', -36.4, 3, -14, .2, 46], ['l_fridge', -36.4, 3, 8, .2, 46, { rate: 1.05 }], ['l_fridge', 8, 3, -23.8, .22, 52, { rate: .94 }], ['l_neon', -12, 18, 34, .1, 44], ['l_city', 34, 5, 33, .45, 50, { cut: 480 }]], near: [['l_tube', [[-22, 27, 0], [0, 27, 0], [22, 27, 0]], .07, 60]],
    sometimes: [['shopbell', [26, 60], () => ({ x: 34, y: 17, z: 33 }), .22, { far: 110, wall: false }], ['drip', [5, 12], () => ({ x: -37, y: .4, z: 19 }), .22, { far: 45 }]] },
};

/* ---------- every frame ---------- */
let here = null, loops = {}, timers = [], tickT = 0, wallT = 0, walls = new Map(), pantT = 0, toldTrain = 0;
const on = key => loops[key[0] + key[1]] ||= new Loop(key[0], key[2]);
function enter(L) { for (const k in loops) loops[k].stop(); loops = {}; here = L; walls.clear(); toldTrain = 0; tickT = 0; const p = PLACE[L.name]; if (!p) return; setRoom(p.room); timers = (p.sometimes || []).map(([, [a, b]]) => rnd(a * .4, b)); }
// Rays through the furniture are only cast a few times a second.
function steady(key, p, far, again) { if (!again && walls.has(key)) return heard(p, far, walls.get(key) ? 'shut' : false); const h = heard(p, far); walls.set(key, h.shut); return h; }
const beside = (o, v, how, far = 46) => play(how, { v, p: { x: o.x, y: (o.y || 0) + .6, z: o.z }, far, rate: .62, vary: .08 });

export function soundscape({ L, W, P, mode, hunters, room }, dt) {
  const p = PLACE[L.name]; if (!p || !audible()) return; setEar(P, W); if (here !== L) enter(L);
  const moving = mode === 'play', quiet = mode === 'menu' || mode === 'end', again = (wallT -= dt) < 0; if (again) wallT = .2; setAir(quiet ? .3 : 1);
  // the air: two copies, one in each ear, drifting apart so it never sounds like one speaker. Sheltered spots hush it.
  const open = p.outdoor && W.ray(P.x, P.y + .9, P.z, 0, 1, 0, 60) < 59 ? .6 : 1;
  for (const [n, v, cut = 9000] of p.air) for (const s of [-1, 1]) on([n, 'air' + s, 'air']).set(v * .7 * open, s * .75, cut * (open < 1 ? .35 : 1), s > 0 ? 1.03 : .96, .5);
  p.things.forEach(([n, x, y, z, v, far, o = {}], i) => { const h = steady(i, { x, y, z }, far, again); on([n, i, 'thing']).set(v * h.v, h.pan, Math.min(h.cut, o.cut || 2e4), o.rate); });
  for (const [n, at, v, far] of p.near || []) { const [x, y, z] = at.reduce((a, b) => Math.hypot(a[0] - P.x, a[2] - P.z) < Math.hypot(b[0] - P.x, b[2] - P.z) ? a : b), h = L.dark ? { v: 0 } : heard({ x, y, z }, far, false); on([n, 'near', 'thing']).set(v * h.v, (h.pan || 0) * .6, h.cut, 1, .3); }
  if (quiet) { for (const k of ['car0', 'car1', 'car2', 'car3']) loops['l_car' + k]?.set(0); for (const k of ['l_trainT', 'l_railsT', 'l_vacV', 'purrC']) loops[k]?.set(0); return; }
  (p.sometimes || []).forEach(([n, [a, b], where, v, o], i) => { if ((timers[i] -= dt) < 0) { timers[i] = rnd(a, b); play(n, { v, p: where(P), ...o }); } });
  if (p.tick && (tickT -= dt) < 0) { const [x, y, z, v, far, gap] = p.tick; tickT = gap; play('tick', { v, p: { x, y, z }, far, vary: .01, rate: (p.beat = !p.beat) ? 1 : .88 }); }

  // traffic: pitch rises as it comes and drops as it goes
  (L.cars || []).forEach((c, i) => { const h = heard({ x: c.x + clamp(P.x - c.x, -14, 14), y: 2, z: c.z }, 125, false), toward = clamp((P.x - c.x) * c.dir / 40, -1, 1); on(['l_car', 'car' + i]).set(moving ? 1.05 * h.v : 0, h.pan, h.cut, (c.taxi ? .96 : 1.08) * (1 + .13 * toward), .07); });
  if (L.train) train(L.train, P, moving);
  if (room) { const h = heard({ x: room.x, y: 1.3, z: room.z }, 62, false); on(['l_vac', 'V']).set(moving ? .34 * h.v : 0, h.pan, h.cut, room.hit ? .9 : 1); }
  if (!moving) { loops.purrC?.set(0); return; }

  for (const w of L.walkers || []) { const s = Math.sign(Math.cos(w.mesh.userData.walk || 0)); if (s !== w.sg) { w.sg = s; const d = Math.hypot(w.x - P.x, w.z - P.z); if (d < 58) { const h = heard(w, 58, false); footfall({ v: .5 * h.v, pan: h.pan, cut: h.cut }); beside(w, .3, p.outdoor ? 'paw_snow' : 'paw_stone', 58); } } }
  for (const h of hunters) {
    if (h.cat) { const calm = h.state === 'patrol' || h.distract > 0, a = heard({ x: h.x, y: h.y + 3, z: h.z }, 34); on(['purr', 'C']).set(calm ? .5 * a.v : 0, a.pan, a.cut, 1, .3); if (h.sp > 2 && h.state !== 'chase' && (h.jingle = (h.jingle || 0) - dt) < 0) { h.jingle = rnd(.42, .6); play('bell', { v: .2, p: { x: h.x, y: h.y + 3, z: h.z }, far: 62 }); } } // her bell stops when she hunts
    if (h.rat && h.sp > 2 && (h.pat = (h.pat || 0) + h.sp * dt) > 2.4) { h.pat = 0; beside(h, .3, 'paw_stone', 34); }
  }
  if (P.tired && (pantT -= dt) < 0) { pantT = 1; sfx('pant'); }
}
// The rails sing first, then the tunnel fills, then it is on top of you. T.t counts down to when it comes out of the tunnel.
function train(T, P, moving) {
  const half = T.half || 50, start = T.half ? half + 160 : 260, x = T.run ? T.x : -T.dir * (start + Math.max(0, T.t) * 125), coming = T.warn || T.run, ax = Math.abs(P.x - x), d = Math.hypot(Math.max(0, ax - half), P.z, P.y - T.F), side = { x: x + clamp(P.x - x, -half, half), y: T.F + 3, z: 0 }, h = heard(side, 900, false), toward = T.run ? clamp((P.x - x) * T.dir / (half + 20), -1, 1) : 1;
  on(['l_train', 'T']).set(moving && coming ? 2.6 * Math.exp(-d / 105) : 0, h.pan, lerp(260, 12000, Math.exp(-d / 90)), 1.02 + .07 * toward, .1); on(['l_rails', 'T']).set(moving && coming ? .2 * Math.exp(-d / 330) * (P.y < -4 ? 1.5 : .8) : 0, h.pan * .6, 9000, 1 + .05 * toward, .25);
  if (!moving) return; if (T.warn && !T.told) { T.told = 1; play('trainhorn', { v: .28, p: { x: -T.dir * 190, y: -5, z: 0 }, far: 420, wall: false, cut: 1300, wet: 1.6 }); } if (!coming) T.told = 0;
  if (!coming && T.t < 13 && T.t > 12 && toldTrain !== T.dir) { toldTrain = T.dir; play('chime', { v: .22, wet: 1.5, cut: 3800 }); say('The next downtown train is now arriving. Please stand away from the platform edge.', { pitch: 128, size: 1.12, pace: .14 }, { v: .2, wet: 2, cut: 2600, delay: 1.9 }); }
}
