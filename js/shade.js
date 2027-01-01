// How well lit Pip is, from 0 (hidden in the dark) to 1 (out in the open), so hunters can miss you in the shadows.
import { clamp, lerp } from './core.js';

export class Shade {
  constructor(place, lamps) { const [x, y, z] = place.sun[2], n = Math.hypot(x, y, z); this.d = [x / n, y / n, z / n]; this.sun = place.sun[1] * y / n; this.lamps = lamps; }
  // The place's hard light, plus every lamp that can reach this point. Measured against open floor in the same place.
  at(W, x, y, z) {
    const far = Math.min(60, ((W.ceil ?? 1e3) - .5 - y) / this.d[1]); // indoors the light comes in as if there were no ceiling
    let e = W.ray(x, y, z, ...this.d, far, true) >= far - .01 ? this.sun : 0;
    for (const l of this.lamps) {
      const p = l.position, d = Math.hypot(p.x - x, p.y - y, p.z - z) || 1; if (d > l.distance) continue;
      const v = l.intensity * d ** -l.decay * (1 - (d / l.distance) ** 4) ** 2 * clamp((p.y - y) / d, .15, 1); if (v > this.sun * .04 && W.sees(x, y, z, p.x, p.y, p.z)) e += v;
    }
    return clamp(e / this.sun, 0, 1);
  }
}
// Share of its normal sight a hunter keeps when you are this well lit. night: what it manages in full darkness.
export const seen = (lit, night = .3) => { const k = clamp((lit - .12) / .5, 0, 1); return lerp(night, 1, k * k * (3 - 2 * k)); };
export const covered = (W, x, y, z, h = 9) => W.ray(x, y + .9, z, 0, 1, 0, h) < h - .1;
