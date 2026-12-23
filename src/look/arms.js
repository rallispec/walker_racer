// What the action button does. Four things, all paid for out of the one boiler: push harder, shoot rivets, lay a wall of steam, or vent the heat in one puff. No graphics.
import { rng } from '../sim/world.js'; import { LEAK, BOOST } from '../sim/boiler.js';
export const ACTIONS = [{ id: 'boost', name: 'Boost' }, { id: 'gun', name: 'Rivet gun' }, { id: 'cloud', name: 'Steam cloud' }, { id: 'vent', name: 'Vent' }];
export const GUN = { every: .125, heat: .034, speed: 95, range: 60, reach: 48, cone: .22, spread: .020, wild: .085 };
export const VENT = { puffs: 6, gap: .16, life: 8.5, r: 5.2 };
// held down: grows from r0 to the full width of the course (and `over` more each side) in `full` seconds, heating the boiler at `heat` a second
export const CLOUD = { full: 1.6, heat: .285, gap: .24, r0: 4, over: 5, least: 12, life: [9, 20] };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), turn = a => a-2*Math.PI*Math.round(a/(2*Math.PI));
export class Arms {
  constructor(field) { this.f = field; this.R = rng((Date.now()%1e6)|0); this.clear(); }
  seed(n) { this.R = rng(n); }
  clear() { this.shots = []; this.clouds = []; for (const c of this.f.cars) Object.assign(c, { gunT: 0, was: false, aim: null, lay: null, gunNext: 10+this.R()*8, fogNext: 12+this.R()*12, burst: 0, plume: 0, plumeT: 0, plumeOn: 0, steamed: 0, hits: 0, shot: 0, laid: 0, gunYaw: 0 }); }
  muzzle(c) { const w = c.w, [x, y, z] = w.spec.gun, R = w.R; return [0, 1, 2].map(k => w.p[k]+R[k*3]*x+R[k*3+1]*y+R[k*3+2]*z); }
  // whoever is most nearly straight ahead and in reach
  target(c) { const w = c.w, h = Math.atan2(w.R[3], w.R[0]); let best = null, q = 1; for (const o of this.f.cars) { if (o === c || o.done || this.fog(o.w.p[0], o.w.p[1]) > .7) continue; const dx = o.w.p[0]-w.p[0], dy = o.w.p[1]-w.p[1], d = Math.hypot(dx, dy); if (d > GUN.reach || d < 2) continue; const a = Math.abs(turn(Math.atan2(dy, dx)-h)), s = a/GUN.cone+d/GUN.reach*.4; if (a < GUN.cone+1.2/d && s < q+.4) { q = s-.4; best = o; } } return best; }
  // how thick the steam is here, 0 to 1
  fog(x, y, own) { let a = 0; for (const q of this.clouds) { if (q.c === own && q.age < q.own) continue;      // your own cloud does not blind you as you leave it
      const d = Math.hypot(x-q.x, y-q.y)/q.r; if (d < 1) a += (1-d*d)*q.k; } return Math.min(1, a*1.5); }
  // a rival decides. Never in the first few seconds, never for long, and not again for a good while
  think(c, push, dt) { const { f } = this, B = c.boiler, t = f.go; c.act = false; if (!f.racing || t < 9 || c.done) { c.item = 0; c.act = push; return; }
    if (c.burst > 0) { c.burst -= dt; c.item = 1; c.act = !!c.aim && B.heat < BOOST.warn-.06; return; }
    if (c.plumeOn > 0) { c.plumeOn -= dt; c.item = 2; c.act = B.heat < BOOST.warn; return; }
    if (t > c.gunNext && B.heat < .42) { const o = this.target(c); if (o && !o.boiler.safe && !o.boiler.holes.length && this.fog(...o.w.p) < .3) { c.burst = .7+.5*this.R(); c.gunNext = t+11+13*this.R(); c.item = 1; c.act = true; return; } }
    if (t > c.fogNext && (B.heat < .3 || B.heat > .5) && c.w.speed > 7) for (const o of f.cars) { const d = f.world.gap(c.s, o.s); if (o !== c && !o.done && d > 5 && d < 32) { c.act = true; c.fogNext = t+26+22*this.R(); if (B.heat > .5) c.item = 3; else { c.item = 2; c.plumeOn = 1+1.1*this.R(); } return; } }
    c.item = 0; c.act = push; }
  tick(dt) { const { f, R } = this, { cars, world, on } = f;
    for (const c of cars) { const w = c.w, B = c.boiler, use = c.act && f.go >= 0 && !c.done, id = ACTIONS[c.item].id, tap = use && !c.was; c.was = use; c.boost = use && id === 'boost'; c.gunT -= dt; c.aim = c.ai && c.burst <= 0 ? null : id === 'gun' ? this.target(c) : null;
      const h = Math.atan2(w.R[3], w.R[0]), M = this.muzzle(c); let yaw = h, up = Math.asin(clamp(w.R[6], -.5, .5))*.6; if (c.aim) { const o = c.aim.w, d = Math.hypot(o.p[0]-M[0], o.p[1]-M[1]), t = d/GUN.speed; yaw = Math.atan2(o.p[1]+o.v[1]*t-M[1], o.p[0]+o.v[0]*t-M[0]); up = Math.atan2(o.p[2]+.15-M[2]+2.4*t*t, d); } c.gunYaw += clamp(turn(yaw-h-c.gunYaw), -6*dt, 6*dt);
      if (use && id === 'gun' && c.gunT <= 0) { if (B.shut || B.blown > 0 || B.holes.length > 2) { if (tap) on.dud?.(c); } else { c.gunT = GUN.every; c.shot++; B.heat += GUN.heat; const s = c.ai ? GUN.wild : GUN.spread, a = h+c.gunYaw+(R()+R()-1)*s, e = up+(R()+R()-1)*s*.7; this.shots.push({ c, p: M, v: [Math.cos(a)*Math.cos(e)*GUN.speed, Math.sin(a)*Math.cos(e)*GUN.speed, Math.sin(e)*GUN.speed], d: 0 }); on.shot?.(c, M); } }
      if (use && id === 'cloud') { if (B.shut || B.blown > 0 || B.holes.length > 2) { if (tap) on.dud?.(c); c.plume = 0; } else { c.plume = Math.min(1, c.plume+dt/CLOUD.full); c.steamed += dt; B.heat += CLOUD.heat*dt; c.plumeT -= dt; if (c.plumeT <= 0) { c.plumeT = CLOUD.gap; const g = c.plume, hw = world.half(c.s), r = CLOUD.r0+(Math.max(CLOUD.least, hw+CLOUD.over)-CLOUD.r0)*g, back = 3+r*.55, m = world.pos(c.s, 0), y = Math.abs(c.lat) < hw+4 ? g*.95 : 0;      // thrown back, and spreading toward the middle of the course
        const x0 = w.p[0]-w.R[0]*2.6, y0 = w.p[1]-w.R[3]*2.6; this.clouds.push({ c, big: true, x: x0, y: y0, z: world.ground(w.p[0], w.p[1]), dx: (m[0]-w.p[0])*y-w.R[0]*back, dy: (m[1]-w.p[1])*y-w.R[3]*back, R: r, life: CLOUD.life[0]+(CLOUD.life[1]-CLOUD.life[0])*g, own: 4, r: 1, k: 0, age: 0, seed: R() }); on.plume?.(c, g); } } } else c.plume = Math.max(0, c.plume-dt*1.5);
      if (tap && id === 'vent') { const k = B.vent(); if (k) { c.lay = { n: Math.round(3+k*(VENT.puffs-2)), t: 0 }; c.laid++; on.vent?.(c, k); } else on.dud?.(c); }
      if (c.lay) { c.lay.t -= dt; if (c.lay.t <= 0) { c.lay.t = VENT.gap; if (--c.lay.n < 0) c.lay = null; else this.clouds.push({ c, x: w.p[0]-w.R[0]*2.6, y: w.p[1]-w.R[3]*2.6, z: world.ground(w.p[0], w.p[1]), dx: 0, dy: 0, R: VENT.r, life: VENT.life, own: 2, r: 1, k: 0, age: 0, seed: R() }); } } }
    for (const q of this.clouds) { q.age += dt; const e = Math.exp(-q.age*2.2), g = Math.exp(-(q.age-dt)*2.2)-e; q.x += q.dx*g; q.y += q.dy*g; q.r = q.R*(.35+.65*(1-e))*(1+(q.big ? .012 : .05)*q.age); q.k = clamp(q.age*2.5, 0, 1)*clamp((q.life-q.age)/(q.big ? 5 : 3), 0, 1); q.x += .35*dt; q.y -= .25*dt; } this.clouds = this.clouds.filter(q => q.age < q.life);
    // rivets fly in short steps, so nothing slips between two frames. Trees, rocks and rising ground stop them
    const n = 3, H = dt/n; for (const s of this.shots) for (let k = 0; k < n && !s.end; k++) { const p = s.p = [s.p[0]+s.v[0]*H, s.p[1]+s.v[1]*H, s.p[2]+s.v[2]*H]; s.v[2] -= 4.8*H; s.d += GUN.speed*H; if (s.d > GUN.range) { s.end = 'spent'; break; }
      for (const o of cars) { if (o === s.c || o.done) continue; const w = o.w, dx = p[0]-w.p[0], dy = p[1]-w.p[1], dz = p[2]-w.p[2]; if (dx*dx+dy*dy > 6.5) continue; const R = w.R, x = R[0]*dx+R[3]*dy+R[6]*dz, y = R[1]*dx+R[4]*dy+R[7]*dz, z = R[2]*dx+R[5]*dy+R[8]*dz; if (Math.abs(x) < 1.55 && Math.abs(y) < .62 && z > -.45 && z < 1.05) { s.end = 'hit'; const ok = o.boiler.hole(); if (ok) { o.hits++; s.c.scored = (s.c.scored || 0)+1; } on.hit?.(o, s.c, [clamp(x, -1.2, 1.2), clamp(y, -.4, .4), clamp(z, 0, .8)], ok, p); break; } }
      if (s.end) break; if (world.height(p[0], p[1]) > p[2]) { s.end = 'ground'; on.miss?.(p, 'ground'); break; } for (const q of f.around(p)) if (Math.hypot(q[0]-p[0], q[1]-p[1]) < q[3]) { s.end = 'post'; on.miss?.(p, 'post'); break; } }
    this.shots = this.shots.filter(s => !s.end); }
}
