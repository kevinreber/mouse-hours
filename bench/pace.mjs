// Checks js/pace.js against made-up computers: node bench/pace.mjs
import { Pace } from '../js/pace.js';
import assert from 'node:assert';
// cost(k, t): milliseconds of work for one frame at size k, t seconds in. hz: the screen's rate.
function play(cost, { secs = 30, least = .65, hz = 60, p = new Pace() } = {}) {
  const log = []; let t = 0, n = 0, late = 0; while (t < secs) { const dt = Math.max(1000 / hz, cost(p.k, t) * (1 + Math.sin(n++ * 2.4) * .06)) / 1000; t += dt; const r = p.frame(dt, least); if (r) log.push([+t.toFixed(1), r, p.k]); if (t > 5 && dt > 1 / 50) late += dt; }
  return { p, log, late, sizes: log.filter(l => l[1] === 'size').length, levels: log.filter(l => l[1] === 'level').length };
}
const show = (name, r) => { console.log(name.padEnd(34), 'ends at', r.p.k, '|', r.log.slice(0, 9).map(l => `${l[0]}s ${l[1] === 'size' ? l[2] : 'LEVEL'}`).join(', ')); return r; }; let r;
r = show('fast computer', play(() => 8)); assert.equal(r.log.length, 0);
r = show('one 300 ms hitch every 2 s', play((k, t) => t % 2 < .01 ? 300 : 8)); assert.equal(r.log.length, 0);
r = show('graphics card too slow', play(k => 4 + 20 * k * k, { secs: 60 })); assert(r.log[0][0] < 3.5 && r.p.k < .9 && r.late < 8 && r.sizes < 14 && !r.levels);
r = show('busy from 5 s to 12 s', play((k, t) => t > 5 && t < 12 ? 4 + 24 * k * k : 9, { secs: 40 })); assert(r.log[0][0] < 6.6 && r.p.k === 1);
r = show('far too slow', play(k => 8 + 50 * k * k)); assert(r.levels > 0);
r = show('browser held at 30', play(() => 8, { hz: 30, secs: 90 })); assert(r.p.k === 1 && !r.levels && r.sizes < 7);
r = show('processor too slow', play(() => 26, { secs: 90 })); assert(r.p.k === 1 && !r.levels && r.sizes < 7);
r = show('50 Hz screen', play(() => 8, { hz: 50, secs: 90 })); assert(r.p.k === 1 && !r.levels && r.sizes < 7);
r = show('120 Hz screen, 80 a second', play(() => 12.5, { hz: 120 })); assert.equal(r.log.length, 0);
r = show('busier while it was shrinking', play((k, t) => t < 2.6 ? 4 + 18 * k * k : 4 + 34 * k * k, { secs: 20 })); assert(r.p.k < .8);
console.log('all good');
