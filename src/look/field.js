// A race: grid, countdown, laps, finishing order, rivals that move over to pass, and everything solid beside the course. No graphics, so tools/race.mjs can run whole races.
import { Rival, putOnTrack } from '../sim/driver.js'; import { stepAll, bump } from '../sim/tangle.js'; import { Boiler, BOOST } from '../sim/boiler.js'; import { Arms } from './arms.js';
export const H = 1/960, LAPS = 2, COUNT = 3.4; const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Racer extends Rival {                                            // drives like a Rival, but picks its own way through: round trunks and boulders, past other machines, over ravines
  constructor(w, world, t) { super(w, world, t); this.home = this.lane; this.goal = this.lane; this.think = 0; this.calm = 1; this.grip = .66; }
  plan(dt, c, cars, world, field) {
    const v = Math.max(c.w.speed, 3), lim = Math.max(world.half(c.s+8)-1.9, 1.2), hole = world.jumps.map(j => [world.gap(j.rs, c.s), j]).find(([d]) => d > -8 && d < 46); this.think -= dt;
    if (this.think <= 0) { this.think = .12; const see = this.fog > .25 ? 6 : 7+v*1.15, stuff = [], b = Math.floor(c.s/10), n = Math.ceil(world.N/10); for (let i = 0; i <= Math.ceil(see/10)+1; i++) for (const q of world.ahead[(b+i)%n] || []) { const d = world.gap(q.s, c.s); if (d > -2 && d < see) stuff.push([d, q.lat, q.r+c.w.spec.girth, 9]); }
      for (const o of cars) if (o !== c) { const d = world.gap(o.s, c.s); if (d > -1 && d < 18 && c.w.speed > o.w.speed-1.5) stuff.push([d, o.lat, 2.9, 4]); }
      let best = 1e9; for (let l = -lim; l <= lim+.01; l += .7) { let q = Math.abs(l-this.home*lim*.15)*.09+Math.max(0, Math.abs(l)/lim-.45)**2*4+Math.abs(l-c.lat)*.06+Math.abs(l-this.goal)*.10; for (const [d, y, r, k] of stuff) { const at = c.lat+(l-c.lat)*Math.min(1, d/(4+v*.55)), m = r-Math.abs(at-y); if (m > 0) q += k*(.4+m/r)*(1.3-d/see); } if (hole && hole[1].side && v < 10 && hole[0] > 0) q += Math.abs(l-hole[1].side*lim)*.6; if (q < best) { best = q; this.goal = l; } } this.cost = best; }
    this.lane += clamp(this.goal-this.lane, -(3+v*.22)*dt, (3+v*.22)*dt); this.calm = this.cost > 3.4 ? .6 : 1;
    // wind up on the way to the lip and let go just before it
    let jump = 0; if (hole && v > 9) { const T = (hole[0]-1.2)/v; jump = T > (this.lead ?? .35) && T < (this.lead ?? .35)+.5 ? 1 : 0; } // hung up on something: hop off it
    this.slow = c.w.speed < 1.6 && c.w.upset === 0 ? (this.slow || 0)+dt : 0; if (this.slow > .9) { jump = (this.slow-.9)%1.1 < .5 ? 1 : 0; } this.jump = jump;
    // boost on the way out of slow places when there is room to use it, and let go in good time
    const B = c.boiler, clear = this.cost < 1.5 && !hole && Math.abs(c.w.input.steer) < .35 && this.vt-c.w.speed > 3; const push = clear && c.w.speed > 5 && (c.boost ? B.heat < BOOST.warn : B.heat < .34); field.arms.think(c, push, dt);
  }
  update(dt) { const r = super.update(dt), w = this.w; w.input.jump = this.jump || 0; if (this.fog > .25 && w.speed > 9) { w.input.throttle *= .15; w.input.brake = Math.max(w.input.brake, .3*this.fog); }      // cannot see the track: feel the way
    if (this.calm < 1 && w.speed > 8) { w.input.throttle *= .3; w.input.brake = Math.max(w.input.brake, .35); } return r; }
}
export class Field {
  constructor(world) { this.world = world; this.cars = []; this.grid = new Map(); this.go = 0; this.clock = 0; this.best = {}; this.F = [0, 0]; this.on = {}; this.racing = false; this.arms = new Arms(this); }
  // upright solid things: [x, y, , radius]
  solids(list) { this.grid.clear(); for (const q of list) { const l = this.world.locate(q[0], q[1]); if (l.s < 0 || Math.abs(l.lat) > 40) continue; const k = Math.floor(q[0]/12)*4096+Math.floor(q[1]/12); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(q); } }
  around(p) { const o = [], i = Math.floor(p[0]/12), j = Math.floor(p[1]/12); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.grid.get((i+a)*4096+j+b) || []) if (Math.hypot(q[0]-p[0], q[1]-p[1]) < 3.6+q[3]) o.push(q); return o; }
  // cars: [{ w, t: { lane, skill }, me }]; the player starts at the back
  start(cars, race = true) { const { world } = this; this.cars = cars; this.racing = race; this.clock = 0; this.go = race ? -COUNT : 0; const n = cars.length;
    cars.forEach((c, i) => { const slot = c.me ? n-1 : i-(cars.findIndex(x => x.me) < i && cars.some(x => x.me) ? 1 : 0); Object.assign(c, { laps: 0, prog: 0, times: [], lapT: 0, done: 0, place: 0, near: [], knock: 0, resets: 0, boost: false, act: false, item: 0, boiler: new Boiler(), far: -1e9, farT: 0, ai: c.me ? null : new Racer(c.w, world, c.t) });
      const s = race ? world.N-7-slot*6 : world.N-7; putOnTrack(c.w, world, s, race ? (slot%2 ? -2.9 : 2.9) : 0); c.w.input = { throttle: 0, brake: 1, steer: 0, strafe: 0, jump: 0 }; c.w.sides.clear(); if (c.ai) c.ai.lane = slot%2 ? -2.9 : 2.9; this.where(c); c.prog = c.s-world.N; c.laps = -1; }); this.arms.clear(); }
  where(c) { const l = this.world.locate(c.w.p[0], c.w.p[1]); c.lat = l.lat; if (l.s >= 0) c.s = l.s; return l; }
  back(c) { const { world, cars } = this, h = Math.min(3.6, world.half(c.s)-1.5); for (const j of world.jumps) { const d = world.gap(j.rs, c.s); if (d > -7 && d < 24) c.s = ((j.rs-26)%world.N+world.N)%world.N; }      // a run-up, not the edge of a hole
    let best = 0, room = -1; for (const y of [clamp(c.ai ? c.ai.lane : 0, -h, h), 0, h, -h]) { const [x, z] = world.pos(c.s, y); let r = 6; for (const q of this.around([x, z])) r = Math.min(r, Math.hypot(q[0]-x, q[1]-z)-q[3]-1); for (const o of cars) if (o !== c) r = Math.min(r, Math.hypot(o.w.p[0]-x, o.w.p[1]-z)); if (r > room+.5) { room = r; best = y; } } putOnTrack(c.w, world, c.s, best); c.w.sides.clear(); for (const o of cars) o.w.sides.delete(c.w); if (c.ai) { c.ai.stuck = 0; c.ai.lane = best; } c.resets++; this.where(c); }
  // lost: far from the course, or back on it somewhere else. No credit for cutting across
  progress(c, dt) { const { world } = this, was = c.s, l = this.where(c); if (l.s >= 0) { const d = world.gap(c.s, was); c.lost = Math.abs(d) >= 40; if (!c.lost) c.prog += d; else c.s = was; } else c.lost = true; if (this.go >= 0 && !c.done && c.laps >= 0) c.lapT += dt;
    const n = Math.floor(c.prog/world.N); if (n > c.laps) { c.laps = n; if (n > 0 && !c.done) { c.times.push(c.lapT); const b = this.best[c.w.spec.id]; if (c.me && (!b || c.lapT < b)) this.best[c.w.spec.id] = c.lapT; } c.lapT = 0; if (this.racing && n >= LAPS && !c.done) { c.done = this.go; c.place = this.cars.filter(x => x.done).length; this.on.finish?.(c); } else if (n > 0) this.on.lap?.(c); } }
  order() { return [...this.cars].sort((a, b) => (b.done ? 1e7-b.place : b.prog)-(a.done ? 1e7-a.place : a.prog)); }
  // n physics steps. Call often: rivals think once per call
  run(n) {
    const { cars, world, F, on } = this, dt = n*H; this.clock += dt; this.go += dt;
    for (const c of cars) { if (c.ai) { if (this.go < 0) Object.assign(c.w.input, { throttle: 0, brake: 1, steer: 0 }); else { c.ai.fog = this.arms.fog(c.w.p[0]+c.w.R[0]*5, c.w.p[1]+c.w.R[3]*5, c); c.ai.plan(dt, c, cars, world, this); if (c.prog > (c.far ?? -1e9)+14) { c.far = c.prog; c.farT = 0; } else c.farT = (c.farT || 0)+dt; if (c.ai.update(dt) || c.farT > 7) { c.farT = 0; this.back(c); } if (c.done) { const v = c.w.speed; c.w.input.throttle = Math.min(c.w.input.throttle, v > 12 ? 0 : .5); if (v > 14) c.w.input.brake = Math.max(c.w.input.brake, .3); } } } c.near = this.around(c.w.p); }
    this.arms.tick(dt); for (const c of cars) { const w = c.w; w.input.steam = c.boiler.tick(dt, c.boost && this.go >= 0 && !c.done, w.input.throttle, w.p[2]-w.spec.ride < .15 && world.ground(w.p[0], w.p[1]) < -.02); if (c.boiler.pop) { c.boiler.pop = false; c.pops = (c.pops || 0)+1; on.blow?.(c); } }
    const ws = cars.map(c => c.w);
    for (let i = 0; i < n; i++) {
      for (const c of cars) { const w = c.w, e = w.ext; e.fill(0); for (const q of c.near) this.post(c, q); for (const s of [.8, -.8]) { const dx = w.R[0]*s, dy = w.R[3]*s, hit = world.rail(w.p[0]+dx, w.p[1]+dy, w.v[0]-w.v[5]*dy, w.v[1]+w.v[5]*dx, F); if (F[0] || F[1]) { const a = F[0]*.6, b = F[1]*.6; e[0] += a; e[1] += b; e[5] += dx*b-dy*a; if (hit) this.knock(c, hit); } } }
      for (let a = 0; a < ws.length; a++) for (let b = a+1; b < ws.length; b++) bump(ws[a], ws[b]);
      if (ws.length > 1) stepAll(ws, H); else ws[0].step(H); if (on.step) for (const c of cars) on.step(c, H);
    }
    for (const c of cars) { this.progress(c, dt); const p = c.w.p; if (!isFinite(p[0]) || p[2] < -3 || (c.lat > 90 || c.lat < -90)) this.back(c); }
  }
  post(c, [x, y, , r]) { const w = c.w; for (const s of [.95, 0, -.95]) { const dx = w.R[0]*s, dy = w.R[3]*s, X = w.p[0]+dx-x, Y = w.p[1]+dy-y, l = Math.hypot(X, Y) || 1, pen = r+.5-l; if (pen <= 0) continue; const nx = X/l, ny = Y/l, vn = (w.v[0]-w.v[5]*dy)*nx+(w.v[1]+w.v[5]*dx)*ny, f = clamp(pen*60000-vn*3500, 0, 45000), e = w.ext; e[0] += f*nx; e[1] += f*ny; e[5] += dx*f*ny-dy*f*nx; if (vn < -3) this.knock(c, -vn); } }
  knock(c, v) { if (this.clock > c.knock) { c.knock = this.clock+.4; this.on.knock?.(c, v); } }
}
// the field: you, and one rival of each kind
export const RIVALS = [{ id: 'huntsman', name: 'Pawl', number: '12', color: 0x3d2c52, css: '#b79be0', lane: 2.2, skill: .6 }, { id: 'roach', name: 'Tappet', number: '31', color: 0x8a5a16, css: '#e0a94a', lane: -2.2, skill: 1.02 }, { id: 'hound', name: 'Ratchet', number: '88', color: 0x1d4a50, css: '#6fc3c9', lane: 0, skill: 1 }];
