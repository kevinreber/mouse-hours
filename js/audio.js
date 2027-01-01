// All sound is synthesised: no audio files.
let ac, master, music, muffle, drone, noiseBuf, mood = null, next = 0, step = 0, muted = false;
const OPEN = 18000;
export function startAudio() {
  if (ac) { ac.resume?.(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : .5; 
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 16; lim.attack.value = .002; lim.release.value = .12; master.connect(lim).connect(ac.destination); // heartbeat, stomps and a train at once must not crackle
    music = ac.createGain(); music.gain.value = .34; muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = OPEN; music.connect(muffle).connect(master);
    drone = ac.createGain(); drone.gain.value = 0; const low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 320; low.connect(drone).connect(master); for (const f of [55, 58.3, 82.4]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(low); o.start(); }
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ac = null; }
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : .5, ac.currentTime, .05); }
export function suspend(s) { if (ac) s ? ac.suspend() : ac.resume(); }
const now = () => ac.currentTime;
function tone(f, t, d, v, type = 'sine', f2, out = master) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); }
function noise(t, d, v, f = 1200, q = 1, type = 'bandpass', f2, out = master) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .8); s.stop(t + d); }
const SFX = {
  step: () => noise(now(), .03, .07, 2600 + Math.random() * 900, 3),
  jump: () => tone(420, now(), .12, .09, 'triangle', 760),
  land: () => noise(now(), .07, .16, 420, 1),
  eat: () => { for (let i = 0; i < 3; i++) noise(now() + i * .055, .04, .22, 1700 + i * 300, 2); },
  shiny: () => [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, now() + i * .055, .35, .1)),
  quest: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, now() + i * .1, .5, .14, 'triangle')),
  hurt: () => { tone(1500, now(), .22, .2, 'sawtooth', 500); noise(now(), .15, .25, 300, 1); },
  squeak: () => { tone(2100, now(), .07, .13, 'sine', 3000); tone(2600, now() + .09, .09, .11, 'sine', 1900); },
  sniff: () => { noise(now(), .11, .13, 3200, 1.2); noise(now() + .16, .11, .13, 3600, 1.2); },
  rat: () => tone(210 + Math.random() * 70, now(), .07, .1, 'sawtooth', 150),
  pigeons: () => { tone(330 + Math.random() * 40, now(), .16, .12, 'sine', 420); },
  squirrels: () => tone(1100 + Math.random() * 300, now(), .035, .08, 'square', 800),
  mice: () => tone(1500 + Math.random() * 700, now(), .05, .06, 'sine', 2100),
  slam: v => { tone(58, now(), .34, .8 * v, 'sine', 26); noise(now(), .16, .5 * v, 190, .7); noise(now() + .03, .3, .12 * v, 1400, 1); },
  whack: v => { noise(now(), .07, .8 * v, 1300, .8); tone(96, now(), .2, .6 * v, 'triangle', 40); noise(now() + .05, .22, .16 * v, 3200, 1.5); },
  sweep: () => noise(now(), .75, .3, 2400, 1.2, 'bandpass', 3800),
  whoosh: () => noise(now(), .5, .16, 300, 1.4, 'bandpass', 900),
  snap: () => { noise(now(), .09, .8, 1900, .7); tone(140, now(), .12, .35, 'square', 60); },
  spotted: () => { const t = now(); tone(98, t, .9, .4, 'sawtooth', 46); noise(t, .3, .4, 260, .8, 'lowpass', 80); [740, 784, 1047, 1109].forEach((f, i) => tone(f, t + i * .012, .75, .06, 'sawtooth', f * .94)); },
  honk: () => { tone(392, now(), .32, .1, 'sawtooth'); tone(494, now(), .32, .1, 'sawtooth'); },
  car: v => noise(now(), 1.1, .2 * v, 500, .6, 'bandpass', 190),
  train: () => { noise(now(), 5.5, .55, 130, .5, 'lowpass', 300); noise(now() + 2, 3.4, .08, 3400, 6); },
  zap: () => { for (let i = 0; i < 5; i++) noise(now() + i * .04, .04, .4, 3000 + Math.random() * 3000, 2); },
  beep: v => { tone(3400, now(), .3, .05 * v, 'square', 2900); tone(3460, now(), .3, .04 * v, 'square', 2950); },
  hawk: () => noise(now(), .8, .3, 3400, 14, 'bandpass', 1900),
  meow: () => { tone(520, now(), .5, .16, 'sawtooth', 340); tone(780, now() + .03, .4, .08, 'sine', 520); },
  vac: v => noise(now(), .3, .06 * v, 260, 2),
  select: () => tone(740, now(), .06, .08, 'triangle'),
  door: () => { noise(now(), .25, .14, 500, 1, 'bandpass', 180); },
};
const ready = () => ac && !muted && ac.state === 'running';
export function sfx(n, v = 1) { if (ready()) SFX[n]?.(v); }
// Lub-dub. The low part is felt on good speakers; the part near 150 Hz is what a laptop or phone can play.
export function heartbeat(v, gap) {
  if (!ready()) return;
  for (const [d, k, f] of [[0, 1, 74], [Math.min(.24, gap * .36), .7, 88]]) { const t = now() + d, a = v * k; tone(f, t, .17, .75 * a, 'sine', f * .55); tone(f * 2.1, t, .09, .3 * a, 'triangle', f * 1.2); noise(t, .045, .3 * a, 210, .7, 'lowpass'); }
}
// A heavy foot: heel, then toe, then sometimes a floorboard. cut is how much gets through the wall or floor (Hz), pan is -1 left to 1 right.
export function footfall({ v, pan = 0, cut = 4000, creak = 0 }) {
  if (!ready() || v < .01) return;
  const t = now(), wall = ac.createBiquadFilter(), ear = ac.createStereoPanner(); wall.type = 'lowpass'; wall.frequency.value = cut; ear.pan.value = pan; wall.connect(ear).connect(master);
  const f = 78 + Math.random() * 14, toe = t + .1 + Math.random() * .04;
  tone(f, t, .24, .8 * v, 'sine', f * .48, wall); tone(f * 1.9, t, .13, .4 * v, 'triangle', f, wall); noise(t, .09, .5 * v, 300, .6, 'lowpass', 120, wall); noise(t, .03, .12 * v, 1900, .8, 'bandpass', 900, wall);
  tone(f * 1.25, toe, .12, .28 * v, 'sine', f * .7, wall); noise(toe, .12, .07 * v, 1300, .6, 'bandpass', 700, wall);
  if (Math.random() < creak) { const o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(), c = t + .14, d = .35 + Math.random() * .4; o.type = 'sawtooth'; o.frequency.setValueAtTime(34, c); o.frequency.linearRampToValueAtTime(58 + Math.random() * 20, c + d * .6); o.frequency.linearRampToValueAtTime(40, c + d); b.type = 'bandpass'; b.Q.value = 7; b.frequency.setValueAtTime(420, c); b.frequency.linearRampToValueAtTime(640, c + d); g.gain.setValueAtTime(.0001, c); g.gain.linearRampToValueAtTime(.35 * Math.sqrt(v), c + d * .4); g.gain.linearRampToValueAtTime(.0001, c + d); o.connect(b).connect(g).connect(ear); o.start(c); o.stop(c + d); }
  setTimeout(() => ear.disconnect(), 1500);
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
