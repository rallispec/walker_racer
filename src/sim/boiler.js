// The boost, and what it costs. Holding it feeds extra steam; the boiler heats fast and cools slowly. Hold on too long and the safety plug blows. Same rules for you and the rivals.
export const BOOST = { gain: 1.14, idle: .16, rise: .19, cool: .062, coast: 1.6, wet: 2.2, warn: .78, ready: .5, limp: .8, out: 3 };
export const LEAK = { seal: 1.3, each: .11, most: 5, grace: 3.5, vent: .7, ventT: .7, ventMin: .32 };      // a hole seals itself after `seal` seconds; after a bad holing the plates hold for `grace`
export class Boiler {
  constructor() { this.reset(); }
  reset() { this.heat = BOOST.idle; this.blown = 0; this.shut = false; this.on = false; this.pop = false; this.holes = []; this.safe = 0; this.sour = 0; this.ventT = 0; }
  // a rivet has gone through. Returns false if the plates held
  hole() { if (this.safe > 0) return false; this.holes.push(LEAK.seal*(.85+.3*((this.holes.length*7)%4)/3)); if (this.holes.length >= LEAK.most) this.sour = 1; return true; }
  // blow down: all the heat goes out as a cloud. Returns how big it is, 0 if there is not enough
  vent() { if (this.heat < LEAK.ventMin || this.ventT > 0) return 0; const h = this.heat; this.heat = BOOST.idle; this.shut = false; this.ventT = LEAK.ventT; return h; }
  // returns how much steam the engine gets: 1 is normal
  tick(dt, want, throttle, wet) { const B = BOOST;
    if (this.blown > 0) { this.blown -= dt; this.on = false; } else this.on = !!want && !this.shut && !this.holes.length && throttle > .2;
    if (this.on) this.heat += B.rise*dt; else this.heat = Math.max(B.idle, this.heat-B.cool*(throttle < .1 ? B.coast : 1)*(wet ? B.wet : 1)*dt);
    if (this.heat >= 1) { this.heat = 1; this.blown = B.out; this.shut = true; this.pop = true; this.on = false; }
    if (this.shut && this.heat < B.ready) this.shut = false;
    this.safe = Math.max(0, this.safe-dt); this.ventT = Math.max(0, this.ventT-dt); if (this.holes.length) { this.holes = this.holes.map(t => t-dt).filter(t => t > 0); if (this.sour && !this.holes.length) { this.sour = 0; this.safe = LEAK.grace; } }
    const leak = 1-LEAK.each*Math.min(this.holes.length, LEAK.most); return Math.min(leak, this.ventT > 0 ? LEAK.vent : 1, this.blown > 0 ? B.limp : 1)*(this.on ? B.gain : 1); }
}
