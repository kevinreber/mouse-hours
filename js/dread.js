// What Pip hears when things go wrong: a heartbeat that follows danger, and the giant's footsteps through walls and floorboards.
import { clamp, lerp } from './core.js';
import { heartbeat, footfall, setDread } from './audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- heartbeat ---------- */
let fear = 0, beat = 0;
// danger: 0 unseen, 1 to 1.5 something noticed, 2 being chased. Fear jumps up fast and takes about seven seconds to settle.
export function tickFear(dt, danger, paused) {
  if (paused) { fear = 0; setDread(0); return; }
  const want = danger >= 2 ? 1 : danger > 0 ? .3 + (danger - 1) * .4 : 0;
  fear = want > fear ? Math.min(want, fear + dt * 2.5) : Math.max(want, fear - dt * .14);
  setDread(fear); beat -= dt; if (fear < .06) { beat = 0; return; }
  if (beat <= 0) { const gap = 60 / lerp(72, 176, fear); heartbeat(lerp(.22, 1, fear), gap); beat = Math.max(beat + gap, gap * .5); }
}

/* ---------- footsteps ---------- */
// Left or right ear, and how far behind Pip the sound is (0 ahead, 1 straight behind).
function bearing(P, dx, dz) { const d = Math.hypot(dx, dz) || 1, s = Math.sin(P.yaw), c = Math.cos(P.yaw), side = (dz * s - dx * c) / d, k = Math.min(1, d / 8); return { pan: side * .85 * k, back: clamp(-(dx * s + dz * c) / d, 0, 1) * k }; }

// One step by someone in the same place. Walls take the crispness away; standing on his floor lets Pip feel him from across the room.
export function heardStep(o, P, W, hurried) {
  const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz), wall = !W.sees(o.x, o.y + 2, o.z, P.x, P.y + .6, P.z), { pan, back } = bearing(P, dx, dz), far = clamp(d / 70, 0, 1);
  const air = clamp(1.2 - d / 50, 0, 1) * (wall ? .7 : 1), floor = Math.abs(P.y - o.y) < 1.5 ? .4 * clamp(1.4 - d / 100, 0, 1) : 0;
  footfall({ v: Math.max(air, floor) * (hurried ? 1.25 : 1), pan, cut: (wall ? lerp(520, 170, far) : lerp(4200, 260, Math.sqrt(far))) * (1 - .45 * back), creak: hurried ? 0 : .16 });
}

// Home is under the giant's floor. He is never seen from there: he crosses overhead, sometimes stops right above Pip, then goes away.
let up = null;
export function resetUpstairs() { up = { x: -50, z: rnd(-20, 20), to: [40, 0], wait: rnd(3, 6), next: 0, over: false }; }
export function tickUpstairs(dt, P, talking) {
  if (!up) resetUpstairs(); const u = up;
  if ((u.wait -= dt) > 0) return 0;
  if ((u.next -= dt) > 0) return 0;
  const ex = u.to[0] - u.x, ez = u.to[1] - u.z, e = Math.hypot(ex, ez);
  if (e < 4) {
    if (u.over) { u.over = false; u.to = [rnd(0, 1) < .5 ? -55 : 55, rnd(-30, 30)]; u.wait = rnd(2.5, 5); footfall({ v: talking ? .1 : .22, pan: 0, cut: 420, creak: 1 }); return 0; }
    u.over = Math.random() < .5; u.to = u.over ? [P.x, P.z] : [-u.x, rnd(-30, 30)]; u.wait = rnd(10, 20); return 0;
  }
  const s = Math.min(6.5, e); u.x += ex / e * s; u.z += ez / e * s; u.next = rnd(.78, .9);
  const dx = u.x - P.x, dz = u.z - P.z, d = Math.hypot(dx, dz), k = clamp(1.1 - d / 65, 0, 1);
  footfall({ v: k * (talking ? .3 : .7), pan: bearing(P, dx, dz).pan, cut: lerp(150, 340, k), creak: d < 25 ? .3 : 0 });
  return d < 12 ? 1 : 0; // close enough to shake the ceiling
}
