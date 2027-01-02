// Keeps the game smooth by drawing fewer pixels when frames come too slowly, and more again when there is room.
// It only decides; js/main.js passes in how long each frame took and applies the answer.
const SPAN = .5, BEST = 60, STEP = .1; // seconds per look at the frame rate, the rate to aim for, how much sharper one step back up is
const snap = v => Math.round(v * 20) / 20;
export class Pace {
  constructor() { this.reset(); }
  // k: share of the normal resolution, 1 is all of it. Called when the quality level is chosen by hand.
  reset() { this.k = 1; this.hold = 4; this.rest(); }
  // Start looking afresh: a new place, or a quality level that has just changed.
  rest(wait = 1.5) { this.goal = BEST; this.known = 0; this.from = this.test = this.tried = null; this.settle(wait); }
  settle(wait = .15) { this.wait = wait; this.T = []; this.sum = 0; this.rough = this.calm = 0; }
  set(k, wait) { this.k = k; this.settle(wait); return 'size'; }
  // dt: seconds the last frame took. least: the smallest share allowed. Returns 'size' when k has changed, 'level' when even
  // the smallest picture is far too slow and a lower quality level is needed, and nothing otherwise.
  frame(dt, least) {
    if (dt > .4) return; if (this.wait > 0) { this.wait -= dt; return; } // the tab was away, or something has just changed
    this.T.push(dt); this.sum += dt; this.calm += dt; if (this.known > 0 && (this.known -= dt) <= 0) this.goal = BEST;
    if (this.sum < SPAN || this.T.length < 4) return;
    const S = this.T.sort((a, b) => a - b), n = Math.ceil(S.length * .9), fps = n / S.slice(0, n).reduce((a, b) => a + b, 0); this.T = []; this.sum = 0; // without the slowest tenth, so a single hitch changes nothing
    if (this.test) { // back at the larger size after the smaller one didn't seem to help: was that so?
      const { k, fps: f } = this.test; this.test = this.from = null; if (fps < f * .92) return this.set(k); this.goal = Math.min(BEST, fps); this.known = 120; this.calm = 0; return;
    }
    if (this.goal < BEST && fps > this.goal) this.goal = Math.min(BEST, fps);
    if (fps < this.goal * .9) {
      this.calm = 0; if (++this.rough < 2) return;
      if (this.tried) { const k = this.tried.k; this.hold = Math.min(60, this.hold * 2); this.tried = null; return this.set(k); } // the last step up was too much: wait longer before the next
      if (this.k > least + .01) { this.from ||= { k: this.k, fps }; return this.set(Math.max(least, snap(Math.min(this.k - .1, this.k * Math.sqrt(fps / this.goal))))); }
      const a = this.from; this.from = null; if (a && a.k - this.k > .14 && fps < a.fps * 1.08) { this.test = { k: this.k, fps }; return this.set(a.k); } // a browser held at 30, or a busy processor: a softer picture gains nothing
      this.rough = 0; if (fps < 42) return 'level'; return;
    }
    this.rough = 0; if (fps < this.goal * .95) { this.calm = 0; return; }
    if (this.calm > 3) { this.from = null; if (this.tried) { this.tried = null; this.hold = 4; } }
    if (this.k < 1 && this.calm > this.hold) { this.tried = { k: this.k }; return this.set(Math.min(1, snap(this.k + STEP))); }
  }
}
