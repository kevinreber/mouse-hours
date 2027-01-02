// The mixing desk: plays what js/synth.js makes, places it around Pip's ears, rings it through the room, and plays the band. No audio files.
import { SR, NAMES, versions, make, speech, room } from './synth.js';
import { clamp, lerp } from './core.js';
let ac, master, music, muffle, drone, noiseBuf, world, amb, echo, echoIn, mood = null, next = 0, step = 0, muted = false;
const OPEN = 18000;
export function startAudio() {
  if (ac) { ac.resume?.(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : .5; 
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 16; lim.attack.value = .002; lim.release.value = .12; master.connect(lim).connect(ac.destination); // heartbeat, stomps and a train at once must not crackle
    music = ac.createGain(); music.gain.value = .34; muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = OPEN; music.connect(muffle).connect(master);
    world = ac.createGain(); world.connect(master); amb = ac.createGain(); amb.connect(world); echoIn = ac.createGain(); echoIn.connect(world); // one-shots and things that move, the air of a place, and its echo
    drone = ac.createGain(); drone.gain.value = 0; const low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 320; low.connect(drone).connect(master); for (const f of [55, 58.3, 82.4]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(low); o.start(); }
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ac = null; }
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : .5, ac.currentTime, .05); }
export function suspend(s) { if (ac) s ? ac.suspend() : ac.resume(); }

/* ---------- the shelf of finished sounds ---------- */
const shelf = new Map(), asked = new Set(), waiting = new Map(); let maker = null;
const keep = (key, x) => { const b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: SR }); b.copyToChannel(x, 0); shelf.set(key, b); asked.delete(key); waiting.get(key)?.(b); waiting.delete(key); return b; };
const order = job => { if (asked.has(job.key) || shelf.has(job.key)) return; asked.add(job.key); if (maker) maker.postMessage(job); else setTimeout(() => { if (!shelf.has(job.key)) keep(job.key, job.text ? speech(job.text, job.voice) : make(job.name, job.i)); }, 30 * asked.size); };
// Called while the title is showing. Without a worker the sounds are made one at a time between frames instead.
export function stockSounds() {
  const all = NAMES.flatMap(name => Array.from({ length: versions(name) }, (_, i) => ({ key: name + i, name, i }))), go = () => { asked.clear(); all.forEach(order); };
  const alone = () => { if (!maker) return; maker = null; go(); };
  try { maker = new Worker(new URL('./synthworker.js', import.meta.url), { type: 'module' }); maker.onmessage = e => keep(e.data.key, e.data.x); maker.onerror = alone; } catch { maker = null; } go();
}
const turn = {};
function pick(name) { const n = versions(name); if (!n) return null; let i = Math.random() * n | 0; if (n > 1 && i === turn[name]) i = (i + 1) % n; turn[name] = i; const key = name + i; if (shelf.has(key)) return shelf.get(key); for (let k = 0; k < n; k++) if (shelf.has(name + k)) return shelf.get(name + k); return null; } // not made yet: stay quiet rather than stop the game

/* ---------- where sounds are ---------- */
const ear = { x: 0, y: 0, z: 0, yaw: 0, W: null };
export function setEar(P, W) { ear.x = P.x; ear.y = P.y + .6; ear.z = P.z; ear.yaw = P.yaw; ear.W = W; }
// Loudness, side and dullness of something at p. far: how far it carries. Walls and furniture in the way take the crispness off;
// wall is false to ignore them, or 'shut' when the caller already knows something is in the way.
export function heard(p, far = 60, wall = true) {
  const dx = p.x - ear.x, dy = (p.y || 0) - ear.y, dz = p.z - ear.z, d = Math.hypot(dx, dy, dz), side = (dz * Math.sin(ear.yaw) - dx * Math.cos(ear.yaw)) / (d || 1), ahead = (dx * Math.sin(ear.yaw) + dz * Math.cos(ear.yaw)) / (d || 1), k = Math.min(1, d / 6), near = clamp(1 - d / far, 0, 1);
  const shut = wall === 'shut' || wall && near > 0 && ear.W && !ear.W.sees(p.x, p.y || 0, p.z, ear.x, ear.y, ear.z);
  return { shut, v: near * near * (shut ? .6 : 1), pan: side * .85 * k, cut: lerp(1100, 16000, near ** 1.5) * (shut ? .16 : 1) * (ahead < 0 ? 1 + ahead * .4 * k : 1) };
}
export function setRoom([s, dark, wet]) {
  if (!ac) return; const c = ac.createConvolver(), k = SR / ac.sampleRate, b = ac.createBuffer(2, Math.floor(s * ac.sampleRate), ac.sampleRate), g = ac.createGain(), t = now(); room(s, dark).forEach((x, i) => { const o = b.getChannelData(i), m = Math.sqrt(k); for (let j = 0; j < o.length; j++) { const u = j * k, a = u | 0; o[j] = lerp(x[a], x[a + 1] || 0, u - a) * m; } }); // an echo has to be at the sound card's own rate
  c.normalize = false; c.buffer = b; g.gain.value = 0; g.gain.setTargetAtTime(wet, t, .2);
  const old = echo; echoIn.disconnect(); echoIn.connect(c).connect(g).connect(world); echo = { c, g }; if (old) { old.g.gain.setTargetAtTime(0, t, .15); setTimeout(() => old.g.disconnect(), 900); }
}
let playing = 0;
// Plays one sound. p: where it is (left out: inside Pip's own head), v: loudness, rate: pitch and speed together.
export function play(name, { v = 1, rate = 1, vary = .05, p = null, far = 60, wall = true, cut = 0, wet = 1, pan = 0, delay = 0, buf = null } = {}) {
  if (!ready()) return; const b = buf || pick(name); if (!b) return; const h = p && heard(p, far, wall), loud = v * (h ? h.v : 1); if (loud < .004 || playing > 40) return;
  const s = ac.createBufferSource(), g = ac.createGain(), e = ac.createStereoPanner(), w = ac.createGain(), t = now() + delay; let out = s; s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = loud; e.pan.value = clamp(h ? h.pan : pan, -1, 1); w.gain.value = wet * v * (h ? Math.sqrt(h.v) * .8 : .5);
  const c = Math.min(cut || 2e4, h ? h.cut : 2e4); if (c < 14000) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.frequency.value = c; s.connect(f); out = f; }
  out.connect(g).connect(e).connect(world); out.connect(w).connect(echoIn); playing++; s.onended = () => { playing--; e.disconnect(); w.disconnect(); }; s.start(t);
}
// A person's voice as a mouse hears it: the tune and the vowels, not the words.
export function say(text, voice, o) {
  if (!ready()) return; const key = 'say ' + voice.pitch + text, go = buf => play('', { vary: .015, buf, ...o }); if (shelf.has(key)) { go(shelf.get(key)); return; }
  if (maker) { waiting.set(key, go); order({ key, text, voice }); } else go(keep(key, speech(text, voice)));
}
// A sound that goes round and round. bus: 'air' for the air of a place, 'thing' for what stands in it, nothing for what moves and may be a danger.
// set() is called every frame with how it should be heard now.
export class Loop {
  constructor(name, bus) { this.name = name; this.bus = bus; }
  set(v, pan = 0, cut = 2e4, rate = 1, ease = .12) {
    if (!ready()) return; const t = now();
    if (!this.s) { const b = v > .002 && pick(this.name); if (!b) return; const s = this.s = ac.createBufferSource(), f = this.f = ac.createBiquadFilter(), g = this.g = ac.createGain(), e = this.e = ac.createStereoPanner(), w = this.w = ac.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; f.type = 'lowpass'; f.Q.value = .5; f.frequency.value = cut; g.gain.value = 0; e.pan.value = pan; w.gain.value = .35; s.connect(f).connect(g); g.connect(e).connect(this.bus ? amb : world); if (this.bus !== 'air') g.connect(w).connect(echoIn); s.start(t, Math.random() * b.duration); }
    this.g.gain.setTargetAtTime(v, t, ease); this.e.pan.setTargetAtTime(clamp(pan, -1, 1), t, .08); this.f.frequency.setTargetAtTime(clamp(cut, 60, 15000), t, .1); this.s.playbackRate.setTargetAtTime(rate, t, .06);
    if (v <= .002) { if ((this.idle ||= t) + 2 < t) this.stop(); } else this.idle = 0;
  }
  stop() { if (!this.s) return; const { s, g, e, w } = this; this.s = null; this.idle = 0; g.gain.setTargetAtTime(0, now(), .12); s.stop(now() + .9); s.onended = () => { e.disconnect(); w.disconnect(); }; }
}
// How much of the place's own sound gets through. It steps back when Pip is hunted, so footsteps stand out.
let hush = 1; export function setAir(k) { const a = k * (1 - .6 * Math.max(0, dread)); if (ac && Math.abs(a - hush) > .01) { hush = a; amb.gain.setTargetAtTime(a, now(), .25); } }

/* ---------- the band, and sounds from inside Pip ---------- */
const now = () => ac.currentTime;
function tone(f, t, d, v, type = 'sine', f2, out = master) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); }
function noise(t, d, v, f = 1200, q = 1, type = 'bandpass', f2, out = master) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .8); s.stop(t + d); }
// name: [sound, loudness, and anything else play() takes]
const SFX = {
  jump: ['leap', .2], eat: ['nibble', .42, { wet: .5 }], scrabble: ['scrabble', .22], shiny: ['sparkle', .2, { vary: 0 }], quest: ['fanfare', .26, { vary: 0 }], select: ['button', .16],
  hurt: ['squeal', .42], squeak: ['squeak', .3], sniff: ['sniff', .3, { wet: .3 }], pant: ['pant', .13, { wet: .2 }],
  rats: ['rats', .2], squirrels: ['squirrels', .17], pigeons: ['pigeons', .2], mice: ['mice', .1], greet_rats: ['greet_rats', .3], greet_squirrels: ['greet_squirrels', .26], greet_pigeons: ['greet_pigeons', .32], greet_mice: ['greet_mice', .17],
  slam: ['foot', 1.1, { far: 130, wall: false }], whack: ['broom', 1, { far: 130, wall: false }], sweep: ['sweep', .5, { far: 90 }], whoosh: ['swing', .45, { far: 90 }], spotted: ['sting', .5, { vary: 0 }],
  snap: ['snap', 1], zap: ['zap', .5], glue: ['glue', .5], door: ['squeeze', .32], bump: ['bump', .4, { far: 50, wall: false }],
  honk: ['honk', .6, { far: 150, wall: false }], hawk: ['hawk', .5, { far: 200, wall: false }], flap: ['flap', .6, { far: 110, wall: false }], meow: ['meow', .42, { far: 110 }], yowl: ['yowl', .5, { far: 110 }],
  beep: v => { tone(3400, now(), .3, .05 * v, 'square', 2900); tone(3460, now(), .3, .04 * v, 'square', 2950); },
};
const GAP = { mice: .08, rats: .1, squirrels: .1, pigeons: .19 }, lastAt = {}; // talk comes as syllables, which must not pile up
export const audible = () => ready();
const ready = () => ac && !muted && ac.state === 'running';
// p: where it happens, if that is not at Pip's own feet.
export function sfx(n, v = 1, p = null) {
  const s = SFX[n]; if (!s || !ready()) return; if (typeof s === 'function') { s(v); return; }
  if (GAP[n]) { if (now() - (lastAt[n] ?? -9) < GAP[n]) return; lastAt[n] = now(); } const o = s[2] || {}; play(s[0], { ...o, v: s[1] * v, p: p && { x: p.x, y: (p.y || 0) + (p.eye || 1), z: p.z }, wall: o.wall ?? true });
}
// Lub-dub. The low part is felt on good speakers; the part near 150 Hz is what a laptop or phone can play.
export function heartbeat(v, gap) {
  if (!ready()) return;
  for (const [d, k, f] of [[0, 1, 74], [Math.min(.24, gap * .36), .7, 88]]) { const t = now() + d, a = v * k; tone(f, t, .17, .75 * a, 'sine', f * .55); tone(f * 2.1, t, .09, .3 * a, 'triangle', f * 1.2); noise(t, .045, .3 * a, 210, .7, 'lowpass'); }
}
// A heavy foot: heel, then toe, then sometimes a floorboard. cut is how much gets through the wall or floor (Hz), pan is -1 left to 1 right.
export function footfall({ v, pan = 0, cut = 4000, creak = 0 }) {
  if (!ready() || v < .01) return;
  const t = now(), wall = ac.createBiquadFilter(), side = ac.createStereoPanner(); wall.type = 'lowpass'; wall.frequency.value = cut; side.pan.value = pan; wall.connect(side).connect(world); side.connect(echoIn);
  const f = 78 + Math.random() * 14, toe = t + .1 + Math.random() * .04;
  tone(f, t, .24, .8 * v, 'sine', f * .48, wall); tone(f * 1.9, t, .13, .4 * v, 'triangle', f, wall); noise(t, .09, .5 * v, 300, .6, 'lowpass', 120, wall); noise(t, .03, .12 * v, 1900, .8, 'bandpass', 900, wall);
  tone(f * 1.25, toe, .12, .28 * v, 'sine', f * .7, wall); noise(toe, .12, .07 * v, 1300, .6, 'bandpass', 700, wall);
  if (Math.random() < creak) { const o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(), c = t + .14, d = .35 + Math.random() * .4; o.type = 'sawtooth'; o.frequency.setValueAtTime(34, c); o.frequency.linearRampToValueAtTime(58 + Math.random() * 20, c + d * .6); o.frequency.linearRampToValueAtTime(40, c + d); b.type = 'bandpass'; b.Q.value = 7; b.frequency.setValueAtTime(420, c); b.frequency.linearRampToValueAtTime(640, c + d); g.gain.setValueAtTime(.0001, c); g.gain.linearRampToValueAtTime(.35 * Math.sqrt(v), c + d * .4); g.gain.linearRampToValueAtTime(.0001, c + d); o.connect(b).connect(g).connect(side); o.start(c); o.stop(c + d); }
  setTimeout(() => side.disconnect(), 1500);
}
// 0 calm, 1 chased: the band sinks under water and a low drone comes up.
let dread = -1;
export function setDread(k) { if (!ac || Math.abs(k - dread) < .01 && (k || !dread)) return; dread = k; const t = now(); music.gain.setTargetAtTime(.34 * (1 - .55 * k), t, .12); muffle.frequency.setTargetAtTime(OPEN * (600 / OPEN) ** k, t, .12); drone.gain.setTargetAtTime(.11 * k * k, t, .25); }
// A small pizzicato band: walking bass, plucks, brushed hat. Each place has its own scale and tempo.
const M = {
  home: { b: 84, r: 53, c: [[0, 4, 7, 9], [5, 9, 12, 14], [2, 5, 9, 12], [7, 11, 14, 17]], d: .5 }, sneak: { b: 96, r: 45, c: [[0, 3, 7, 10], [0, 3, 6, 10], [5, 8, 12, 15], [7, 10, 13, 16]], d: .34 },
  street: { b: 112, r: 48, c: [[0, 3, 7, 10], [5, 8, 12, 14], [10, 14, 17, 20], [7, 11, 14, 17]], d: .5 }, heap: { b: 88, r: 40, c: [[0, 3, 7, 9], [0, 3, 7, 10], [5, 8, 12, 14], [7, 11, 14, 17]], d: .44 },
  park: { b: 78, r: 50, c: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 19]], d: .4 }, subway: { b: 104, r: 43, c: [[0, 3, 7, 10], [0, 3, 7, 10], [8, 12, 15, 19], [7, 11, 14, 17]], d: .4 }, heist: { b: 120, r: 45, c: [[0, 3, 7, 11], [0, 3, 7, 10], [0, 3, 6, 9], [7, 10, 13, 16]], d: .42 },
};
const hz = m => 440 * 2 ** ((m - 69) / 12);
export function setMood(m) { mood = M[m] || null; step = 0; }
export function tickMusic(tension = 0) {
  if (!ac || !mood || muted || ac.state !== 'running') return;
  if (next < now()) next = now() + .05;
  while (next < now() + .15) {
    const e = 30 / (mood.b * (1 + tension * .25)), bar = (step >> 3) % 4, ch = mood.c[bar], s = step % 8, t = next + (s % 2 ? e * .16 : 0);
    if (s % 2 === 0) tone(hz(mood.r - 12 + [ch[0], ch[2], ch[0] + 12, ch[1]][s / 2]), t, .42, .34, 'triangle', undefined, music);
    if (Math.random() < mood.d) { const n = mood.r + 24 + ch[Math.random() * 4 | 0]; tone(hz(n), t, .3, .13, 'triangle', undefined, music); tone(hz(n + 12), t, .12, .04, 'sine', undefined, music); }
    if (s === 0 && bar % 2 === 0) ch.forEach((n, i) => tone(hz(mood.r + 12 + n), t + i * .03, 1.6, .05, 'sine', undefined, music));
    if (tension > .4) tone(hz(mood.r - 24), t, .1, .3 * tension, 'square', undefined, music);
    next += e; step++;
  }
}
