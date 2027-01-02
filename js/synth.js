// The sound shop: every effect is worked out here as plain numbers, so there are no audio files and nothing to license.
// Struck things are sums of ringing modes, crunches are hundreds of tiny grains, and voices are a buzz pushed through the
// resonances of a throat. Each recipe returns one Float32Array at SR, peaking at 1. js/audio.js plays them.
export const SR = 32000;
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
let seed = 1; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const between = (a, b) => a + rnd() * (b - a), len = s => Math.ceil(s * SR), silence = s => new Float32Array(len(s));
// A value that changes over time: [[seconds, value], ...], eased between points.
const curve = pts => t => { let i = 0; while (i < pts.length - 1 && t > pts[i + 1][0]) i++; const a = pts[i], b = pts[i + 1]; if (!b || t <= a[0]) return a[1]; const k = (t - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], k * k * (3 - 2 * k)); };
const at = v => typeof v === 'function' ? v : () => v;

/* ---------- building blocks ---------- */
const white = s => { const o = silence(s); for (let i = 0; i < o.length; i++) o[i] = rnd() * 2 - 1; return o; };
const brown = s => { const o = silence(s); let v = 0; for (let i = 0; i < o.length; i++) { v = v * .995 + (rnd() * 2 - 1) * .1; o[i] = v; } return o; };
// Second-order filter. f and q may be curves.
function filter(x, type, f, q = .7) {
  const F = at(f), Q = at(q), o = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2;
  for (let i = 0; i < x.length; i++) {
    if (i % 32 === 0) { const w = TAU * clamp(F(i / SR), 15, SR * .47) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * Q(i / SR)), a0 = 1 + al; if (type === 'low') { b1 = (1 - c) / a0; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -(1 + c) / a0; b0 = b2 = -b1 / 2; } else { b0 = al / a0; b1 = 0; b2 = -b0; } a1 = -2 * c / a0; a2 = (1 - al) / a0; }
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; o[i] = v;
  }
  return o;
}
const low = (x, f, q) => filter(x, 'low', f, q), high = (x, f, q) => filter(x, 'high', f, q), band = (x, f, q) => filter(x, 'band', f, q);
const shape = (x, g) => { const G = at(g); for (let i = 0; i < x.length; i++) x[i] *= G(i / SR); return x; };
const mix = (o, x, t = 0, g = 1) => { const a = len(t); for (let i = 0; i < x.length && a + i < o.length; i++) o[a + i] += x[i] * g; return o; };
const fall = (d, a = .001) => t => t < a ? t / a : Math.exp(-(t - a) / d);
const level = (x, peak = 1) => { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= peak / m; return x; };
const soft = (x, k) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k); return x; };
// Something struck: modes are [Hz, seconds to fade, loudness].
function struck(s, modes, bright = 0) {
  const o = silence(s); for (const [f, d, a] of modes) { if (f > SR * .47) continue; const w = TAU * f / SR, p = between(0, .6), k = Math.exp(-1 / (d * SR)); let e = a; for (let i = 0; i < o.length && e > 1e-4; i++, e *= k) o[i] += Math.sin(w * i + p) * e * Math.min(1, i / 12); }
  return bright ? mix(o, shape(high(white(Math.min(s, .02)), 1800), fall(.002, .0002)), 0, bright) : o;
}
const detune = (m, k = .06) => { const s = 1 + between(-k, k); return m.map(([f, d, a]) => [f * s * between(.985, 1.015), d * between(.85, 1.15), a * between(.75, 1.2)]); };
// Crushing: many tiny cracks. when(u) bends where in time they land, 0 to 1.
function grains(s, n, f0, f1, { when = u => u, d = .0025, q = 1.6, gain = () => 1 } = {}) {
  const o = silence(s); for (let i = 0; i < n; i++) { const u = clamp(when(rnd()), 0, 1), l = between(.5, 1.8) * d; mix(o, shape(band(white(l * 5), between(f0, f1), q), fall(l, .0003)), u * (s - l * 5), (.25 + rnd() ** 3 * 1.6) * gain(u)); } return o;
}
// A buzz with a pitch curve: sharp = 0 is nearly a sine, 1 is a vocal cord, rough adds the rattle of a real throat.
function buzz(s, pitch, { sharp = .6, rough = 0, flutter = 0, rate = 30 } = {}) {
  const F = at(pitch), A = at(rough), o = silence(s); let p = 0, j = 0; const n = Math.max(1, Math.round(1 + sharp * 11));
  for (let i = 0; i < o.length; i++) { const t = i / SR; j = j * .996 + (rnd() * 2 - 1) * .004; const f = F(t) * (1 + j * 6 * A(t) + flutter * Math.sin(TAU * rate * t)); p += f / SR; let v = 0; for (let k = 1; k <= n && k * f < SR * .45; k++) v += Math.sin(TAU * p * k) / k ** lerp(2.4, .9, sharp); o[i] = v * (1 - A(t) * .5 * (1 + Math.sin(TAU * p * .5)) * .6); }
  return o;
}
// Throat resonances: [Hz, sharpness, loudness], each of them may be a curve.
const throat = (x, f) => { const o = new Float32Array(x.length); for (const [hz, q, a] of f) mix(o, band(x, hz, q), 0, a); return o; };
// Folds the end of a sound over its start so that it can go round for ever.
function loop(x, fade = .4) { const n = len(fade), L = x.length - n, o = x.slice(0, L); for (let i = 0; i < n; i++) { const k = i / n; o[i] = x[i] * Math.sqrt(k) + x[L + i] * Math.sqrt(1 - k); } return o; }

/* ---------- small paws ---------- */
const FLOOR = {
  wood: () => mix(struck(.12, detune([[310, .016, .5], [690, .013, .6], [1480, .009, .45], [2900, .005, .3]]), .8), grains(.03, 5, 2500, 5200), .002, .35),
  tile: () => struck(.1, detune([[1250, .008, .35], [2600, .008, .6], [4300, .006, .55], [6900, .004, .4]]), 1),
  stone: () => mix(mix(silence(.12), grains(.06, 14, 1700, 5200, { when: u => u * u }), 0, .8), struck(.05, detune([[880, .005, .4], [2300, .004, .4]]), .6)),
  cloth: () => shape(low(mix(white(.11), grains(.1, 10, 900, 2200), 0, .6), between(700, 1100)), fall(.022, .008)),
  snow: () => mix(shape(grains(.16, 70, 900, 4600, { d: .0016, when: u => u ** 1.3 }), curve([[0, .5], [.05, 1], [.16, 0]])), shape(low(white(.14), 380), fall(.03, .012)), 0, 1.1),
  grass: () => mix(shape(grains(.15, 34, 2200, 7600, { d: .0022 }), curve([[0, .3], [.04, 1], [.15, 0]])), shape(band(white(.14), 3200, .6), fall(.03, .015)), 0, .35),
  metal: () => struck(.4, detune([[540, .08, .4], [1130, .07, .6], [1870, .06, .5], [3080, .045, .45], [4710, .03, .35]], .1), .7),
  card: () => mix(struck(.14, detune([[175, .028, .9], [330, .02, .6], [640, .01, .3]]), .25), grains(.05, 8, 1200, 3200), 0, .5),
  bag: () => shape(grains(.18, 60, 2600, 8600, { d: .0011, when: u => u ** 1.5 }), fall(.07, .01)),
  ice: () => mix(struck(.2, detune([[1900, .03, .5], [3300, .025, .6], [5600, .02, .4]]), .7), shape(band(white(.12), 5200, 2), fall(.03, .02)), .01, .3),
};
// Mice trot: two feet land almost together.
const paws = k => { const o = silence(k === 'metal' ? .5 : .24); mix(o, FLOOR[k]()); mix(o, FLOOR[k](), between(.028, .042), between(.5, .85)); return o; };

/* ---------- voices ---------- */
// What the letters of a line sound like from down here: the vowels and the tune of it, without the words.
const VOWEL = { a: [720, 1180, 2500], e: [520, 1780, 2500], i: [330, 2150, 2850], o: [460, 860, 2400], u: [340, 820, 2250], y: [360, 1900, 2600] };
export function speech(text, { pitch = 92, size = 1, pace = .165 } = {}) {
  seed = [...text].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7); const loud = (text.match(/[A-Z]{3,}/g) || []).join('').length > text.length * .25, syl = [...text.toLowerCase().matchAll(/([^aeiouy]*)([aeiouy]+)/g)].slice(0, 26), asks = /\?/.test(text); if (!syl.length) return silence(.1);
  const f = [[[0, 400]], [[0, 1200]], [[0, 2500]]], tune = [[0, pitch]], amp = [[0, 0]], hiss = []; let t = .03; const base = pitch * (loud ? 1.55 : 1);
  syl.forEach(([, c, v], i) => {
    const stop = /[.,!?]/.test(c), d = pace * between(.75, 1.25) * (v.length > 1 ? 1.25 : 1) * (loud ? 1.15 : 1), gap = c.trim() ? .045 : .015, last = i === syl.length - 1, V = VOWEL[v[0]]; if (stop) { amp.push([t + .03, 0]); t += .22; }
    if (/[sfhtkcx]/.test(c)) hiss.push([t, /[sx]/.test(c) ? 4600 : 2100]);
    amp.push([t + gap * .4, .12], [t + gap + .03, between(.75, 1)], [t + gap + d * .7, .8], [t + gap + d, last ? 0 : .25]); V.forEach((hz, k) => { f[k].push([t + gap + .02, hz * size], [t + gap + d * .75, hz * size]); });
    tune.push([t + gap + d * .4, base * (1.16 - .3 * i / syl.length + between(-.07, .09)) * (last ? asks ? 1.5 : .84 : 1)]); t += gap + d;
  });
  const s = t + .12, x = buzz(s, curve(tune), { sharp: 1, rough: loud ? .55 : .25 }), breath = mix(x, white(s), 0, loud ? .09 : .05), o = throat(breath, [[curve(f[0]), 6, 1], [curve(f[1]), 9, .55], [curve(f[2]), 11, .28], [() => 3500 * size, 8, .1], [() => pitch * 1.2, 1.2, .5]]); shape(o, curve(amp));
  for (const [h, hz] of hiss) mix(o, shape(band(white(.09), hz, 1.2), curve([[0, 0], [.03, 1], [.09, 0]])), h, .12); return level(soft(level(o), loud ? 2.2 : 1.3));
}
const squeak = (s, pts, { rough = .1, air = .05 } = {}) => shape(mix(buzz(s, curve(pts), { sharp: .22, rough, flutter: .012, rate: 38 }), band(white(s), t => curve(pts)(t) * 1.5, 2), 0, air), curve([[0, 0], [.008, 1], [s * .6, .8], [s, 0]]));
const ratty = (s, f) => shape(throat(mix(buzz(s, curve([[0, f * 1.15], [s * .3, f * 1.3], [s, f * .75]]), { sharp: 1, rough: .9 }), white(s), 0, .35), [[950, 4, 1], [2150, 6, .7], [3900, 5, .25]]), curve([[0, 0], [.01, 1], [s * .5, .7], [s, 0]]));
const coo = (s, pts, roll) => shape(mix(buzz(s, curve(pts), { sharp: .08 }), band(white(s), 640, 2), 0, .05), t => curve([[0, 0], [.05, 1], [s * .7, .9], [s, 0]])(t) * (1 - roll * (.5 + .5 * Math.sin(TAU * 24 * t))));
const kuk = () => mix(shape(band(white(.06), between(2100, 2700), 2.2), fall(.011, .001)), ratty(.05, between(820, 980)), 0, .9);
const cat = (s, pitch, f1, f2, rough) => shape(throat(mix(buzz(s, pitch, { sharp: .9, rough, flutter: .01, rate: 6 }), white(s), 0, .07), [[f1, 4, 1], [f2, 7, .65], [3100, 7, .35], [4600, 6, .12]]), curve([[0, 0], [.07, .8], [s * .45, 1], [s, 0]]));
// Breathing in and out round a 25 Hz rattle.
const purr = () => { const s = 2.8, x = silence(s); for (let t = 0; t < s - .03; t += 1 / (t % 2.4 < 1.2 ? 24 : 27.5) * between(.96, 1.04)) mix(x, shape(low(white(.035), 520), fall(.006, .002)), t, (t % 2.4 < 1.2 ? 1 : .68) * clamp(Math.sin((t % 1.2) / 1.2 * Math.PI) * 2.2, .1, 1)); return loop(mix(x, band(x, 210, 2), 0, 1.2)); };

/* ---------- machines and weather ---------- */
const wind = (lo, hi, q) => { const s = 9, g = curve([[0, .5], [1.6, 1], [3.1, .45], [4.6, .8], [5.7, .35], [7.4, .9], [9, .5]]), n = white(s), o = shape(band(n, t => lerp(lo, hi, g(t)), q), g); return loop(mix(o, shape(band(n, t => lerp(lo, hi, g(t)) * 2.7, q * 3), g), 0, .35), 1); };
const hum = (s, f, parts, air) => { const o = silence(s); parts.forEach((a, k) => { const w = TAU * f * (k + 1) / SR, p = rnd() * 6; for (let i = 0; i < o.length; i++) o[i] += Math.sin(w * i + p) * a; }); return air ? mix(o, air(s)) : o; };
const pulses = (s, hz, jitter, f, d) => { const o = silence(s); for (let t = 0; t < s - d * 6; t += between(1 - jitter, 1 + jitter) / hz) mix(o, shape(low(white(d * 6), f), fall(d)), t, between(.7, 1)); return o; };

/* ---------- the list ---------- */
// name: [how many versions to make, recipe]. Versions stop a repeated sound from seeming like a machine.
const R = {
  ...Object.fromEntries(Object.keys(FLOOR).map(k => ['paw_' + k, [5, () => paws(k)]])),
  scrabble: [4, () => shape(grains(.13, 22, 1500, 4800, { d: .003 }), curve([[0, .4], [.05, 1], [.13, 0]]))],
  leap: [3, () => mix(shape(band(white(.2), curve([[0, 500], [.16, 1900]]), 1.1), curve([[0, 0], [.03, 1], [.2, 0]])), FLOOR.cloth(), 0, .8)],
  thump: [3, () => mix(shape(low(white(.18), 260), fall(.035, .004)), struck(.18, [[between(88, 104), .045, 1]]), 0, .7)],
  nibble: [4, () => { const o = silence(.62); for (let i = 0; i < 5; i++) { const t = i * .105 + between(0, .015); mix(o, grains(.055, 16, 1300, 5200, { d: .0018, when: u => u * u }), t, 1 - i * .12); mix(o, struck(.05, [[between(480, 700), .008, .3]]), t); } return o; }],
  sniff: [3, () => { const o = silence(.75); for (let i = 0; i < 5; i++) mix(o, shape(throat(white(.085), [[2300, 2, 1], [4700, 3, .7], [900, 2, .3]]), curve([[0, 0], [.05, 1], [.085, 0]])), i * .135, .6 + .4 * Math.sin(i * 1.3 + 1)); return o; }],
  pant: [2, () => { const o = silence(.95); for (let i = 0; i < 4; i++) mix(o, shape(throat(white(.12), [[i % 2 ? 1500 : 2300, 2, 1], [3900, 3, .4]]), curve([[0, 0], [.05, 1], [.12, 0]])), i * .22, i % 2 ? .6 : 1); return o; }],
  squeak: [4, () => { const f = between(2300, 2700), o = silence(.3); mix(o, squeak(.09, [[0, f], [.03, f * 1.45], [.09, f * 1.15]])); return mix(o, squeak(.14, [[0, f * 1.2], [.04, f * 1.55], [.14, f * .85]]), .12, .9); }],
  squeal: [3, () => mix(mix(silence(.42), squeak(.36, [[0, 2500], [.05, 3900], [.2, 3300], [.36, 1700]], { rough: .8, air: .2 })), shape(low(white(.2), 300), fall(.04)), 0, .9)],
  mice: [6, () => { const f = between(1900, 2900), s = between(.05, .085); return squeak(s, [[0, f], [s * .5, f * between(1.05, 1.35)], [s, f * between(.8, 1)]], { rough: .05 }); }],
  rats: [6, () => ratty(between(.07, .12), between(230, 330))],
  squirrels: [5, kuk],
  pigeons: [5, () => { const f = between(290, 340); return coo(.2, [[0, f], [.08, f * 1.16], [.2, f * .95]], .4); }],
  greet_mice: [2, () => { const o = silence(.5); for (let i = 0; i < 3; i++) { const f = between(2100, 2900); mix(o, squeak(.1, [[0, f], [.05, f * 1.3], [.1, f]]), i * .14); } return o; }],
  greet_rats: [3, () => { const o = silence(.75); for (let i = 0; i < 5; i++) mix(o, ratty(between(.06, .11), between(420, 620)), i * .115 + between(0, .02), between(.6, 1)); return o; }],
  greet_squirrels: [3, () => { const o = silence(1.25); for (let i = 0; i < 4; i++) mix(o, kuk(), i * .12); return mix(o, shape(ratty(.55, 980), t => .55 + .45 * Math.sin(TAU * 27 * t)), .56, .8); }],
  greet_pigeons: [3, () => { const f = between(285, 325), o = silence(1.6); mix(o, coo(.3, [[0, f * .92], [.15, f], [.3, f * .9]], .2), 0, .7); mix(o, coo(.62, [[0, f], [.18, f * 1.32], [.45, f * 1.18], [.62, f]], .75), .36); return mix(o, coo(.38, [[0, f * 1.02], [.1, f * 1.1], [.38, f * .82]], .25), 1.06, .8); }],
  flap: [2, () => { const o = silence(1); for (let i = 0; i < 8; i++) mix(o, shape(mix(band(white(.11), between(700, 1100), .8), band(white(.11), 3900, 1.5), 0, .25), curve([[0, 0], [.03, 1], [.11, 0]])), i * .108, 1 - i * .09); return o; }],
  meow: [3, () => { const k = between(.94, 1.08); return cat(.85, curve([[0, 400 * k], [.25, 690 * k], [.5, 610 * k], [.85, 370 * k]]), curve([[0, 420], [.35, 1050], [.85, 480]]), curve([[0, 2200], [.35, 1550], [.85, 950]]), .15); }],
  yowl: [2, () => mix(cat(1.15, curve([[0, 330], [.2, 760], [.8, 820], [1.15, 420]]), curve([[0, 600], [.3, 1150], [1.15, 700]]), curve([[0, 1500], [.4, 1750], [1.15, 1100]]), .95), shape(high(white(1.1), 2600), curve([[0, 0], [.3, .2], [.75, 1], [1.1, 0]])), .05, .35)],
  purr: [1, purr],
  bell: [4, () => { const o = silence(.55); for (let i = 0; i < 3; i++) mix(o, struck(.4, detune([[3950, .07, .5], [5480, .09, .8], [7720, .05, .5], [10300, .03, .3]], .02)), i * between(.035, .07), 1 - i * .25); return o; }],
  hawk: [2, () => { const s = 1.35, p = curve([[0, 2300], [.12, 3350], [.5, 3050], [1.35, 1750]]); return shape(mix(throat(buzz(s, p, { sharp: .5, rough: 1 }), [[p, 3, 1], [t => p(t) * 2, 4, .5]]), band(white(s), t => p(t) * 1.2, 3), 0, .55), curve([[0, 0], [.05, 1], [.6, .85], [1.35, 0]])); }],
  owl: [1, () => { const o = silence(2.9); for (const [t, d, k] of [[0, .28, .8], [.5, .16, .6], [.75, .5, 1], [1.5, .4, .85], [2.1, .55, .8]]) mix(o, coo(d, [[0, 290], [d * .4, 318], [d, 285]], 0), t, k); return o; }],
  // the giant
  foot: [3, () => mix(mix(struck(.6, detune([[44, .13, 1], [71, .09, .8], [118, .05, .5], [214, .03, .3]], .04)), shape(low(white(.3), 420), fall(.04, .002)), 0, .9), grains(.5, 26, 900, 3600, { when: u => .1 + u * u * .9, d: .004 }), .03, .22)],
  broom: [3, () => mix(mix(struck(.45, detune([[92, .06, .8], [236, .045, 1], [612, .03, .8], [1270, .02, .6], [2380, .012, .5]]), 1.4), shape(high(white(.35), 2400), fall(.07, .01)), .012, .35), struck(.3, detune([[280, .03, .5], [700, .02, .5]]), .5), .085, .4)],
  sweep: [2, () => shape(mix(band(white(.85), curve([[0, 1700], [.45, 4200], [.85, 2100]]), .8), grains(.85, 110, 2200, 7000, { d: .002 }), 0, .8), curve([[0, 0], [.25, .8], [.5, 1], [.85, 0]]))],
  swing: [3, () => shape(band(white(.55), curve([[0, 160], [.3, 720], [.55, 260]]), 1.6), curve([[0, 0], [.28, 1], [.55, 0]]))],
  creak: [4, () => { const s = between(.5, .95), o = silence(s), f0 = between(26, 42); for (let t = 0, i = 0; t < s - .05; i++) { const u = t / s; mix(o, struck(.045, [[between(395, 420), .007, 1], [between(820, 870), .005, .7], [1650, .003, .4]]), t, Math.sin(Math.PI * u) * between(.6, 1)); t += 1 / (f0 * (1 + 1.3 * Math.sin(Math.PI * u * .8))); } return o; }],
  // traps and trouble
  snap: [2, () => { const o = silence(.75); mix(o, struck(.02, [[3100, .003, .4]], .3)); mix(o, shape(white(.012), fall(.0018, .0001)), .018, 1.6); mix(o, struck(.3, detune([[410, .022, 1], [930, .018, .9], [1720, .012, .7], [3350, .008, .6]])), .018); mix(o, struck(.6, detune([[1910, .13, .22], [2890, .16, .2], [4130, .11, .16], [5370, .08, .12]])), .02); return mix(o, struck(.2, detune([[460, .015, .8], [1050, .012, .6]]), .5), .075, .4); }],
  zap: [2, () => { const s = .55, o = silence(s); for (let t = 0; t < .4; t += between(.004, .03)) mix(o, shape(high(white(.012), 1500), fall(.0016, .0001)), t, between(.3, 1)); return mix(o, shape(soft(buzz(s, 120, { sharp: 1, rough: .5 }), 3), curve([[0, 1], [.25, .6], [.4, 0], [s, 0]])), 0, .22); }],
  glue: [2, () => shape(mix(band(white(.3), curve([[0, 420], [.12, 1500], [.3, 500]]), 5), grains(.3, 20, 500, 1700, { d: .005, q: 5 }), 0, .9), curve([[0, 0], [.03, 1], [.3, 0]]))],
  sting: [1, () => { const s = 1.3, o = silence(s); mix(o, struck(s, [[49, .3, 1], [73.4, .25, .7], [98, .2, .5]])); mix(o, shape(low(white(.3), 500), fall(.05)), 0, .8); for (const f of [622, 659, 932, 988, 1397]) mix(o, shape(buzz(s, curve([[0, f * 1.01], [.1, f], [1.3, f * .93]]), { sharp: .9, rough: .35, flutter: .012, rate: 11 }), curve([[0, 0], [.012, 1], [.2, .45], [1.3, 0]])), 0, .1); return o; }],
  // doors, drips and far-off things
  squeeze: [2, () => mix(shape(mix(band(white(.5), curve([[0, 500], [.2, 1100], [.5, 400]]), 1), grains(.5, 26, 900, 3400, { d: .004 }), 0, .8), curve([[0, 0], [.1, 1], [.5, 0]])), struck(.3, [[150, .04, .6]]), .26)],
  tick: [2, () => mix(struck(.08, detune([[1850, .007, .5], [3200, .006, .7], [5100, .004, .5]]), .5), struck(.06, [[610, .008, .4]]), .004)],
  drip: [4, () => { const f = between(700, 1150); return mix(shape(buzz(.13, curve([[0, f], [.1, f * 2.1]]), { sharp: 0 }), fall(.022, .003)), shape(high(white(.03), 3000), fall(.002)), 0, .35); }],
  knock: [3, () => { const o = silence(1), f = between(.9, 1.1); for (let i = 0, t = 0; i < 4; i++, t += between(.1, .24)) mix(o, struck(.3, detune([[233 * f, .05, .8], [511 * f, .06, .9], [1190 * f, .04, .6], [2140 * f, .025, .3]], .01), .3), t, between(.4, 1)); return o; }],
  clatter: [2, () => { const o = silence(1.3); for (let i = 0, t = 0; i < 9; i++, t += .19 * .83 ** i * between(.8, 1.2)) mix(o, struck(.35, detune([[690, .06, .6], [1420, .07, .8], [2510, .05, .6], [3970, .03, .4]], .08), .7), t, .86 ** i); return o; }],
  siren: [1, () => { const s = 7.5; return shape(low(buzz(s, t => 860 + 330 * Math.sin(TAU * t / 3.1 - 1.5), { sharp: .55 }), 1500), curve([[0, 0], [2.5, 1], [5, .8], [7.5, 0]])); }],
  honk: [3, () => { const k = between(.93, 1.06), s = .46, o = mix(buzz(s, 392 * k, { sharp: 1 }), buzz(s, 494 * k, { sharp: 1 })); return shape(throat(soft(o, 1.5), [[1150, 1.4, 1], [2700, 2, .7], [450, 1, .5]]), curve([[0, 0], [.015, 1], [.4, .95], [.46, 0]])); }],
  bough: [2, () => mix(R.creak[1](), grains(.4, 8, 1500, 4000), .1, .4)],
  icecrack: [2, () => { const s = .7; return mix(shape(buzz(s, curve([[0, 2600], [.03, 1300], [.15, 620], [.7, 330]]), { sharp: .1 }), fall(.09, .001)), shape(high(white(.05), 2500), fall(.004)), 0, .8); }],
  chime: [1, () => { const o = silence(2.2); mix(o, struck(1.6, [[659, .45, 1], [1318, .25, .3], [1977, .15, .12]])); return mix(o, struck(1.6, [[523, .55, 1], [1046, .3, .3], [1569, .15, .12]]), .55); }],
  shopbell: [1, () => { const o = silence(1.3); for (let i = 0; i < 4; i++) mix(o, struck(.9, detune([[2093, .22, .8], [3520, .17, .6], [5600, .1, .4]], .004)), i * .11, 1 - i * .2); return o; }],
  bump: [2, () => mix(struck(.2, detune([[130, .03, 1], [310, .02, .6]]), .3), shape(low(white(.1), 700), fall(.015)), 0, .5)],
  trainhorn: [1, () => { const s = 1.5, o = silence(s); for (const f of [277, 330, 415]) mix(o, buzz(s, curve([[0, f * .96], [.1, f], [1.5, f]]), { sharp: .95, rough: .1 })); return shape(throat(soft(o, .8), [[520, 1, 1], [1300, 1.5, .7], [2500, 2, .35]]), curve([[0, 0], [.06, 1], [1.25, .95], [1.5, 0]])); }],
  sparkle: [3, () => { const o = silence(.95); [1047, 1319, 1568, 2093].forEach((f, i) => mix(o, struck(.6, [[f, .14, .8], [f * 2.76, .05, .35], [f * 5.4, .02, .2]], .1), i * .055)); return o; }],
  fanfare: [1, () => { const o = silence(1.7); [523, 659, 784, 1047].forEach((f, i) => mix(o, struck(1.2, [[f, .28, 1], [f * 2, .16, .35], [f * 3.9, .05, .3], [f / 2, .3, .35]], .15), i * .105)); return o; }],
  button: [2, () => struck(.1, detune([[620, .012, 1], [1480, .008, .5]], .02), .2)],

  // these go round and round
  l_wind: [1, () => wind(170, 620, 1.1)],
  l_draught: [1, () => wind(330, 820, 5)],
  l_city: [1, () => { const s = 9, o = mix(high(low(brown(s), 260), 75), band(white(s), 420, .6), 0, .045); for (let t = .5; t < 7; t += between(1, 2)) mix(o, shape(band(white(2), curve([[0, 260], [1, 640], [2, 230]]), 1), curve([[0, 0], [1, 1], [2, 0]])), t, between(.05, .13)); return loop(o, 1); }],
  l_room: [1, () => loop(mix(high(low(brown(5), 300), 80), band(white(5), 900, .4), 0, .012), 1)],
  l_tunnel: [1, () => { const s = 8, n = brown(s); return loop(mix(high(low(n, 190), 55), shape(band(white(s), curve([[0, 200], [3, 265], [6, 190], [8, 200]]), 9), curve([[0, .5], [3, 1], [6, .4], [8, .5]])), 0, .5), 1); }],
  l_fridge: [1, () => loop(hum(3, 60, [.5, 1, .12, .5, .05, .22, 0, .1], s => mix(low(brown(s), 300), pulses(s, 29.5, .02, 900, .003), 0, .16)), .5)],
  l_tube: [1, () => loop(shape(high(hum(2.5, 120, [.3, 1, .5, .7, .4, .5, .35, .4, .3, .3, .25, .25, .2, .2, .15], s => shape(high(white(s), 3000), .09)), 200), t => .9 + .1 * Math.sin(t * 9)), .4)],
  l_neon: [1, () => loop(shape(soft(hum(3, 120, [.5, .9, .8, .7, .7, .6, .6, .5, .5, .4, .4, .4, .3, .3]), 1.2), t => (Math.sin(t * 7.3) + Math.sin(t * 17.1) > 1.55 ? .25 : 1) * (.9 + .1 * Math.sin(t * 40))), .4)],
  l_fire: [1, () => { const s = 6; return loop(mix(grains(s, 60, 900, 4600, { d: .0022 }), low(brown(s), 260), 0, .35), .5); }],
  l_steam: [1, () => loop(mix(high(white(4), 2600), band(white(4), curve([[0, 5200], [2, 6100], [4, 5200]]), 6), 0, .8), .6)],
  l_tv: [1, () => { const o = silence(11); let t = 0; for (const l of ['In the small hours, the house mouse wakes.', 'She is hungry. She is always hungry.', 'And somewhere above her, a floorboard creaks.']) { const x = speech(l, { pitch: 104, pace: .19 }); mix(o, x, t); t += x.length / SR + .55; } for (let i = 0; i < 11; i++) [220, 277, 330].forEach(f => mix(o, struck(1.4, [[f * [1, .89, .75, .84][(i >> 1) % 4], .5, .07]]), i)); return loop(band(o, 720, .5), .4); }],
  l_radio: [1, () => { const o = silence(7.3), N = [0, 3, 5, 6, 7, 5, 3, 10, 7, 5, 3, 0, 3, 5, 3, -2]; for (let i = 0; i < 32; i++) { const t = i * .215, f = 196 * 2 ** (N[(i * 5 >> 1) % 16] / 12); if (i % 4 !== 3) mix(o, struck(.5, [[f * 2, .1, .7], [f * 4, .05, .3], [f * 6, .03, .2]], .1), t); if (i % 4 === 0) mix(o, struck(.5, [[f / 2, .14, .8], [f, .1, .5]]), t); if (i % 4 === 2) mix(o, shape(high(white(.08), 3000), fall(.014)), t, .4); } return loop(soft(band(mix(o, white(7.3), 0, .025), 1300, .8), 2), .4); }],
  l_car: [1, () => { const s = 2.6, e = low(soft(buzz(s, t => 68 + 1.5 * Math.sin(TAU * t * .8), { sharp: 1, rough: .5 }), 1.4), 420), tyre = mix(band(white(s), 950, .7), high(white(s), 3600), 0, .28); return loop(mix(mix(e, tyre, 0, .75), low(brown(s), 120), 0, .5), .5); }],
  l_train: [1, () => { const s = 4, o = mix(mix(low(brown(s), 150), band(white(s), 480, .5), 0, .16), high(white(s), 2400), 0, .035); for (let t = .02; t < s - .2; t += .44) for (const [d, g] of [[0, 1], [.085, .8]]) mix(o, mix(struck(.2, detune([[86, .05, 1.1], [205, .035, .7], [740, .02, .35], [1630, .014, .25]])), grains(.05, 6, 1500, 4200), 0, .2), t + d, g * .9); return loop(mix(o, buzz(s, 318, { sharp: .6, flutter: .004, rate: 5 }), 0, .05), .44); }],
  l_rails: [1, () => { const s = 5, n = white(s), o = silence(s); for (const [f, r, a] of [[1870, 3.1, 1], [2760, 4.7, .8], [4330, 6.3, .5], [5900, 7.9, .3]]) mix(o, shape(band(n, f, 55), t => .55 + .45 * Math.sin(t * r)), 0, a); return loop(o, .6); }],
  l_vac: [1, () => loop(mix(hum(2.4, 176, [1, .55, .3, .42, .18, .12, .16, .08], s => mix(band(white(s), 2600, .6), pulses(s, 22, .05, 1500, .004), 0, .55)), band(white(2.4), 620, .8), 0, .5), .4)],
};
export const NAMES = Object.keys(R), versions = n => R[n]?.[0] || 0;
export function make(name, i = 0) { seed = [...name].reduce((a, c) => a * 33 + c.charCodeAt(0) | 0, 5) + i * 7919; const x = level(R[name][1]()); if (!name.startsWith('l_') && name !== 'purr') for (let k = 0, n = Math.min(64, x.length); k < n; k++) x[x.length - 1 - k] *= k / n; return x; }
// How a place rings after a sound: [left, right]. s is how long it takes to die away, dark is how fast the high notes go.
export function room(s, dark, gap = .004) { seed = s * 1000 | 0; return [0, 1].map(() => { const a = high(white(s), 160), b = low(a, dark), o = silence(s); for (let i = len(gap); i < o.length; i++) { const t = i / SR; o[i] = a[i] * .35 * Math.exp(-t * 14 / s) + b[i] * Math.exp(-t * 6.9 / s); } let e = 0; for (const v of o) e += v * v; e = Math.sqrt(e); for (let i = 0; i < o.length; i++) o[i] /= e; return o; }); }
