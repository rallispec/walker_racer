// Gait selector logic (shared by the player's AUTO box and the rivals) and a simple rival driver.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export function autoGait(w, dt, throttle = 1) {
  w.shiftT = (w.shiftT || 0) - dt; if (w.gait === 0 || w.shiftT > 0) return;
  const v = w.speed, g = w.gait, { up: UP, down: DOWN } = w.spec.shift, up = UP[g]*(0.72 + 0.28*throttle);
  if (g < 4 && v > up) { w.setGait(g+1); w.shiftT = 0.5; } else if (g > 1 && v < DOWN[g]) { w.setGait(g-1); w.shiftT = 0.35; }
}
export class Rival {
  constructor(w, world, { skill = 1, lane = 0 } = {}) { Object.assign(this, { w, world, skill, lane }); this.stuck = 0; }
  update(dt) {
    const { w, world, skill } = this, v = Math.max(w.speed, 0), loc = world.locate(w.p[0], w.p[1]); this.s = loc.s >= 0 ? loc.s : this.s || 0;
    const SPEC = w.spec; let vt = SPEC.topSpeed*skill; const kmax = SPEC.latG*9.81*0.62*skill*(this.grip || 1);
    for (let d = 2; d < 150; d += 4) { const p = world.at(this.s+d), k = Math.max(Math.abs(p.k), 1e-4), c = world.sectionAt(this.s+d); vt = Math.min(vt, Math.sqrt((c ? Math.min(kmax/k, (c.v*skill)**2) : kmax/k) + 2*7*Math.max(d-4, 0))); }
    const look = 5 + 0.55*v, p = world.at(this.s+look), tx = p.x - p.ty*this.lane - w.p[0], ty = p.y + p.tx*this.lane - w.p[1];
    const hd = Math.atan2(w.R[3], w.R[0]); let a = Math.atan2(ty, tx) - hd; a -= 2*Math.PI*Math.round(a/(2*Math.PI));
    const kap = 2*Math.sin(a)/Math.hypot(tx, ty), km = w.kMax || 1/SPEC.radiusMin;
    w.input.steer = Math.abs(a) > 1.5 ? Math.sign(a) : clamp(kap/km, -1, 1);
    const e = vt - v; w.input.throttle = clamp(0.35 + e*0.45, 0, 1); w.input.brake = e < -1.2 ? clamp(-e*0.22, 0, 1) : 0;
    autoGait(w, dt, 1); this.vt = vt;
    this.stuck = v < 0.6 ? this.stuck + dt : 0;
    return w.upset > 1.6 || this.stuck > 5;
  }
}
export function putOnTrack(w, world, s, lane = 0) { const p = world.at(s); w.reset([p.x - p.ty*lane, p.y + p.tx*lane], Math.atan2(p.ty, p.tx)); }
