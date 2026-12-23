// Reduced-coordinate rigid-body walker: chassis (6) + camshaft + engine + legs x (yaw, hip, knee). 20 DOF with four legs, 26 with six, 32 with eight.
// Legs are never posed. Cams push the feet through springs, and every newton on a foot is felt by the camshaft.
import { SPEC } from './spec.js';
// State order: chassis 0-5, camshaft, engine, then three joints per leg. Any number of legs.
const CAM = 6, ENG = 7, LEG = 8, G0 = 9.81, TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const cross = (o, a, b) => { const x = a[1]*b[2]-a[2]*b[1], y = a[2]*b[0]-a[0]*b[2]; o[2] = a[0]*b[1]-a[1]*b[0]; o[0] = x; o[1] = y; return o; };
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const V = () => [0, 0, 0];

// Cam lobes, per unit stroke / unit lift (z > 0 swing) or unit push (z < 0 stance), against phase p in [0,1). Returns [x, dx/dp, z, dz/dp].
// The foot keeps matching ground speed for OV of a turn either side of stance, so an early or late contact never drags.
export function lobes(p, duty, out, OV = 0.05, ON = OV) {      // ON = the same margin before landing: the foot is already sweeping back when it touches
  if (p < duty) { const a = Math.PI*p/duty; out[2] = -Math.sin(a); out[3] = -Math.cos(a)*Math.PI/duty; }
  else { const w = 1 - duty, s = (p - duty)/w, sn = Math.max(Math.sin(Math.PI*s), 0), r = Math.sqrt(sn); out[2] = sn*r; out[3] = 1.5*r*Math.PI*Math.cos(Math.PI*s)/w; }
  const e = p > 1 - ON ? p - 1 : p, k = 1/duty;
  if (e <= duty + OV) { out[0] = 0.5 - e*k; out[1] = -k; return out; }
  const w = 1 - duty - OV - ON, s = (p - duty - OV)/w, A = 0.5 + (OV+ON)/2*k, off = (ON-OV)/2*k, m = -Math.min(w*k, 1.3), s2 = s*s, s3 = s2*s;
  out[0] = off + A*(-4*s3 + 6*s2 - 1) + m*(2*s3 - 3*s2 + s);
  out[1] = (A*(12*s - 12*s2) + m*(6*s2 - 6*s + 1))/w; return out;
}

export class Walker {
  constructor(world, spec = SPEC) {
    this.world = world; this.spec = spec;
    const n = this.n = spec.hip.length, N = this.N = LEG + 3*n; this.gaits = spec.gaits;
    this.last = Array.from({ length: N }, (_, i) => i < LEG ? N : LEG + 3*(Math.floor((i-LEG)/3)+1));   // legs only couple through the chassis and camshaft
    this.p = V(); this.q = [0, 0, 0, 1]; this.R = new Float64Array(9);
    this.j = new Float64Array(3*n); this.v = new Float64Array(N);
    this.A = new Float64Array(N*N); this.M = new Float64Array(N*N); this.rhs = new Float64Array(N); this.D = new Float64Array(N);
    this.input = { throttle: 0, brake: 0, steer: 0, strafe: 0, jump: 0 };
    this.legs = spec.hip.map((_, i) => ({ i, mount: spec.mount ? spec.mount[i] : 0, ax: spec.direct ? spec.foot[i][0] : spec.hip[i][0], ay: spec.direct ? spec.foot[i][1] : spec.hip[i][1], tx: 0, ty: 0, o: V(), X: V(), Y: V(), Z: V(), A: V(), knee: V(), foot: V(), c1: V(), c2: V(), d1: V(), d2: V(),
      phase: 0, duty: 0.6, stroke: 0, yawT: 0, ext: 0, lobe: [0,0,0,0], fx: 0, fz: 0, load: 0, slip: 0, contact: false, impact: 0, groundZ: 0, lam: V(), strain: 0, shove: 0, block: 0, tied: 0, ghost: 0, face: 0, skid: 0, why: [0, 0, 0, 0], limp: 0, give: 1, press: 0 }));
    this.J9 = Array.from({ length: 9 }, () => new Float64Array(6));
    this.contacts = Array.from({ length: 2*n + 8 }, () => ({ rows: [0,1,2].map(() => new Float64Array(N)), sol: [0,1,2].map(() => new Float64Array(N)),
      diag: [0,0,0], lam: V(), bias: 0, mu: 1, lo: 0, hi: 1e9, grab: 0, sink: 0, leg: -1, n: V(), t1: V(), t2: V() }));
    this.reset([0, 0], 0);
  }
  reset(xy, heading) {
    const s = this.spec; this.v.fill(0); this.q = [0, 0, Math.sin(heading/2), Math.cos(heading/2)];
    this.p = [xy[0], xy[1], this.world.height(xy[0], xy[1]) + s.ride - s.hip[0][2] + s.footR];
    for (let i = 0; i < this.n; i++) { const [h, k] = this.ik(s.direct && !s.hipRoll ? Math.hypot(s.foot[i][0]-s.hip[i][0], s.foot[i][1]-s.hip[i][1]) : 0, -s.ride, i); this.j[i*3] = 0; this.j[i*3+1] = h; this.j[i*3+2] = k; }
    this.phi = 0; this.gait = 1; this.phases = [...this.gaits[1].phase]; this.duty = this.gaits[1].duty; this.pushG = this.gaits[1].push; this.overlap = this.gaits[1].overlap; this.early = this.gaits[1].early ?? this.overlap; this.side = 0; this.vMem = 0; this.slide = 0; this.edge = 0; this.leanIn = 0; this.lift = 0;
    this.ratio = 0; this.live = 0; this.v[ENG] = 5; this.kappa = 0; this.pivot = 0; this.latF = 0; this.slope = [0, 0, 1];
    this.squat = 0; this.light = 1; this.leap = 0; this.gyroT = [0, 0]; this.gyroH = [0, 0]; this.ext = [0, 0, 0, 0, 0, 0]; this.kEff = 0; this.yawI = 0; this.weight = (s.mass + this.n*(s.mThigh+s.mShin))*G0; this.power = 0; this.upset = 0; this.time = 0; this.charge = 0; this.boost = 0; this.pend = 0; this.power2 = 0; this.air = 0; this.buckles = 0; this.causes = [0, 0, 0, 0]; this.sides = new Map(); for (const L of this.legs) { L.shove = L.block = L.tied = L.ghost = 0; L.strain = L.limp = L.press = 0; L.give = 1; } this.kin();
  }
  ik(x, z, i) {
    const { L1, L2 } = this.spec, r = clamp(Math.hypot(x, z), 0.35, (L1+L2)*0.985), a = Math.atan2(-x, -z);
    const k = Math.acos(clamp((r*r-L1*L1-L2*L2)/(2*L1*L2), -1, 1)), b = Math.acos(clamp((r*r+L1*L1-L2*L2)/(2*r*L1), -1, 1));
    return this.spec.knee[i] > 0 ? [a - b, k] : [a + b, -k];
  }
  setGait(g) {
    g = clamp(g, 0, 4); if (g === this.gait) return;
    if ((g === 0) !== (this.gait === 0) && Math.abs(this.speed) > 1.5) return;   // the throw must pass through zero
    this.gait = g;
  }
  get speed() { return this.v[0]*this.R[0] + this.v[1]*this.R[3] + this.v[2]*this.R[6]; }
  get cadence() { return this.v[CAM]/TAU; }
  get rpm() { return this.v[ENG]*this.spec.reduction*60/TAU; }

  kin() {
    const [x, y, z, w] = this.q, R = this.R, s = this.spec;
    R[0]=1-2*(y*y+z*z); R[1]=2*(x*y-z*w); R[2]=2*(x*z+y*w); R[3]=2*(x*y+z*w); R[4]=1-2*(x*x+z*z); R[5]=2*(y*z-x*w); R[6]=2*(x*z-y*w); R[7]=2*(y*z+x*w); R[8]=1-2*(x*x+y*y);
    for (const L of this.legs) {
      const h = s.hip[L.i], j = L.i*3, cy = Math.cos(L.mount+this.j[j]), sy = Math.sin(L.mount+this.j[j]), a = this.j[j+1], b = a + this.j[j+2];
      const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
      for (let k = 0; k < 3; k++) {
        const r0 = R[k*3], r1 = R[k*3+1], r2 = R[k*3+2];
        L.o[k] = this.p[k] + r0*h[0] + r1*h[1] + r2*h[2];
        if (s.hipRoll) { L.A[k] = L.X[k] = r0; L.Y[k] = r1*cy + r2*sy; L.Z[k] = -r1*sy + r2*cy; }   // first joint rolls the leg out sideways
        else { L.X[k] = r0*cy + r1*sy; L.Y[k] = -r0*sy + r1*cy; L.A[k] = L.Z[k] = r2; }              // first joint swings it fore and aft
        L.d1[k] = -sa*L.X[k] - ca*L.Z[k]; L.d2[k] = -sb*L.X[k] - cb*L.Z[k];
        L.knee[k] = L.o[k] + s.L1*L.d1[k]; L.foot[k] = L.knee[k] + s.L2*L.d2[k];
        L.c1[k] = L.o[k] + 0.4*s.L1*L.d1[k]; L.c2[k] = L.knee[k] + 0.4*s.L2*L.d2[k];
      }
      L.cy = cy; L.sy = sy; L.x = -s.L1*sa - s.L2*sb; L.z = -s.L1*ca - s.L2*cb;
      L.xh = L.z; L.xk = -s.L2*cb; L.zh = -L.x; L.zk = s.L2*sb;      // d(x,z)/d(hip,knee)
    }
  }

  // ---- the driver's side: selector drum, CVT, steering box, levelling valves ----
  controls(h) {
    const s = this.spec, u = this.input, g = this.gaits[this.gait], v = this.speed, f = this.cadence, rev = this.gait === 0 ? -1 : 1;
    const thr = clamp(u.throttle, 0, 1), brk = clamp(u.brake, 0, 1), steer = clamp(u.steer, -1, 1);
    const k = 1 - Math.exp(-h/0.14);
    const strafe = s.direct ? clamp(u.strafe || 0, -1, 1) : 0;
    for (let i = 0; i < this.n; i++) { let d = g.phase[i] - this.phases[i]; d -= Math.round(d); this.phases[i] += d*k; }
    this.duty += (g.duty + Math.max(0, 0.6 - g.duty)*Math.max(s.brakeDuty*brk, s.turnDuty*Math.min(1, Math.abs(this.latF))) - this.duty)*k; this.pushG += (g.push - this.pushG)*k; this.overlap += (g.overlap - this.overlap)*k; this.early += ((g.early ?? g.overlap) - this.early)*k;
    const wantLive = thr > 0.03 || Math.abs(strafe) > 0.05 || (Math.abs(steer) > 0.4 && brk < 0.02) || Math.abs(v) > 0.7 || Math.abs(this.ratio*f) > 0.5;
    this.live = wantLive ? Math.min(1, this.live + h/0.15) : Math.max(0, this.live - h/0.3);
    this.lift += (g.lift*this.live - this.lift)*(1 - Math.exp(-h/0.08));

    // CVT governor: revs above the target lengthen the throw, revs below shorten it. The brake shortens it directly.
    this.fT = brk > 0.02 ? g.f[0] : (g.f[0] + (g.f[1]-g.f[0])*Math.max(thr, 0.6*Math.abs(strafe)))*(u.steam ?? 1);   // steam: 1 normal, more on boost, less with a blown plug
    const rMax = s.strokeMax/this.duty, fs = Math.max(f, 0.8), cur = this.ratio*rev;
    let dv = s.govern*(f - this.fT);
    if (thr < 0.03) dv = Math.min(dv, -1.5);
    if (brk > 0.02) dv = -brk*s.brakeMax;
    dv = clamp(dv, -s.brakeMax, s.accMax);
    const vb = v*rev, slipBand = s.slipBand*(1 - s.cornerSlip*Math.min(1, Math.abs(this.latF)/s.latG));                                 // belt slips rather than outrun the ground by more than this
    let vf = clamp(cur*fs + dv*h, vb - slipBand*(1 + s.brakeBite*brk), vb + slipBand);
    this.ratio = rev*clamp(vf/fs, 0, rMax);
    if (!wantLive) this.ratio *= 1 - Math.min(1, h/0.1);

    // Steering: one curvature sets all four kingpins AND the throw differential, so no foot has to scrub.
    { const gs = Math.hypot(this.v[0], this.v[1]), R = this.R; this.drift = gs > 2 ? (R[1]*this.v[0] + R[4]*this.v[1])/gs : 0; this.slide = Math.abs(this.drift); }
    this.vMem = Math.max(Math.hypot(this.v[0], this.v[1]), (this.vMem || 0) - (this.slide > 0.3 ? s.vMemFall : 25)*h);   // in a slide the steering box forgets speed slowly, so lock can't open up; otherwise braking gives lock back at once
    const air = clamp((0.5 - this.duty)/0.19, 0, 1);                  // airborne gaits get less lock
    const kMax = Math.min(1/s.radiusMin, s.latG*(1 - s.airLock*air)*G0/Math.max(this.vMem**2, 1));
    this.kMax = kMax;
    this.kappa += (steer*kMax - this.kappa)*(1 - Math.exp(-h/s.steerLag));
    // steering gyro: nudges the kingpins when the yaw rate is not the one asked for
    const yr = this.v[3]*this.R[2]+this.v[4]*this.R[5]+this.v[5]*this.R[8], ye = this.kappa*v - yr;
    this.yawI = clamp((this.yawI || 0)*(1 - h/2) + ye*h*(Math.abs(v) > 2 ? 1 : 0), -0.25, 0.25);
    const err = clamp((ye*s.yawGyro + this.yawI*s.yawInt)/Math.max(Math.abs(v), 4), -s.catch, s.catch)*Math.sign(v);
    const tail = Math.sign(this.drift)*Math.max(0, this.slide - 0.06);          // tail has stepped out: steer into it
    this.kEff = clamp(this.kappa + err + s.counter*tail*Math.sign(v), -0.22, 0.22);
    const pv = Math.abs(v) < 1.6 && brk < 0.02 && thr < 0.1 ? steer*s.pivot*(1 - Math.abs(v)/1.6) : 0;
    this.pivot += (pv - this.pivot)*(1 - Math.exp(-h/0.12));
    const lat = clamp(this.kappa*v*v/G0, -s.latG, s.latG)*(1 - Math.min(1, this.slide*1.2));
    this.latF += (lat - this.latF)*(1 - Math.exp(-h/s.leanLag));

    // Levelling: body wants to match the slope under its feet, plus some lean into the corner.
    const R = this.R, a = this.slope;
    let gx = 0, gy = 0, sxx = 0, syy = 0; for (const L of this.legs) { gx += L.groundZ*L.ax; gy += L.groundZ*L.ay; sxx += L.ax**2; syy += L.ay**2; } gx /= sxx; gy /= syy;   // plane through the last footholds
    // Rising faster than the ground it is running over? Then the planted legs go light instead of shoving on into the air. Not during a jump.
    const up = this.v[2] - v*clamp(gx, -.5, .5); this.leap = this.boost > 0 || this.charge > 0 || this.pend > 0 ? 0.3 : Math.max(0, this.leap - h); this.light = this.leap > 0 ? 1 : 1 - (1 - s.rebound.light)*clamp((up - s.rebound.rise)/s.rebound.over, 0, 1);
    const e = 1 - Math.exp(-h/0.12); a[0] += (-clamp(gx,-.5,.5)*0.85 - a[0])*e; a[1] += (-clamp(gy,-.4,.4)*0.6 - a[1])*e;
    const hd = Math.atan2(R[3], R[0]), ch = Math.cos(hd), sh = Math.sin(hd), tilt = clamp(s.lean*(1 - s.leanAir*air)*this.latF, -s.leanMax, s.leanMax), ay = a[1] + tilt;
    const ux = ch*a[0] - sh*ay, uy = sh*a[0] + ch*ay, l = 1/Math.hypot(ux, uy, 1);
    const tx = (R[0]*ux+R[3]*uy+R[6])*l, ty = (R[1]*ux+R[4]*uy+R[7])*l;
    this.leanIn = clamp((R[1]*(ch*a[0]-sh*a[1]) + R[4]*(sh*a[0]+ch*a[1]) + R[7])*-Math.sign(this.latF), -1, 1);      // how far the body really leans into the turn, against the ground
    this.edge = clamp(this.leanIn/s.leanMax, 0, 1)*Math.min(1, Math.abs(this.latF)*2.5);                            // leaned legs set their claws on edge
    const crouch = s.crouch*Math.min(1, Math.abs(this.latF));
    const wx = R[0]*this.v[3]+R[3]*this.v[4]+R[6]*this.v[5], wy = R[1]*this.v[3]+R[4]*this.v[4]+R[7]*this.v[5];
    const px = s.level.kp*tx - s.level.kd*wy, py = s.level.kp*ty + s.level.kd*wx;

    // Balance gyros: a real flywheel pair. Limited torque, limited stored momentum, and the store has to bleed back.
    const Y = this.air > 0.04 && !s.gyro.torque ? s.airGyro : s.gyro, gt = this.gyroT, gm = this.gyroH, ask = [-(Y.kp*ty) - Y.kd*wx, Y.kp*tx - Y.kd*wy];
    for (let k = 0; k < 2; k++) { let T = clamp(ask[k], -Y.torque, Y.torque) - gm[k]*0.5; if (T*gm[k] > 0) T *= Math.max(0, 1 - Math.abs(gm[k])/Y.store); gt[k] = T; gm[k] += T*h; }

    // Jump: holding it squats and winds up the lift cams; letting go fires every leg that has a foot down, for a moment.
    // Let go between footfalls and there is nothing to push against, so the cams stay wound (pend) and fire as the next foot lands.
    const J = s.jump; if (u.jump) { this.charge = Math.min(1, this.charge + h/J.wind); this.pend = 0; } else if (this.charge > 0) { if (this.charge > 0.12 && this.air < 0.3) { this.pend = J.wait; this.power2 = 0.45 + 0.55*this.charge; this.jumped = true; } this.charge = 0; }
    if (this.pend > 0) { this.pend = Math.max(0, this.pend - h); if (this.boost <= 0 && this.air === 0 && this.v[2] < J.rise*this.power2*J.enough) this.boost = J.time; }
    if (this.v[2] > J.rise*this.power2) this.boost = this.pend = 0; else this.boost = this.air > 0.05 ? 0 : Math.max(0, this.boost - h);
    this.squat += ((this.boost > 0 ? -J.reach*this.power2 : J.squat*(this.pend > 0 && this.air < 0.3 && this.v[2] < 1 ? this.power2 : this.charge)) - this.squat)*(1 - Math.exp(-h/(this.boost > 0 ? 0.02 : 0.07)));
    const ph = this.phi/TAU;
    this.side += (strafe*s.sideThrow - this.side)*(1 - Math.exp(-h/0.15));
    for (const L of this.legs) {
      const hx = L.ax, hy = L.ay, S = this.ratio*this.duty + 0.02*rev, P = this.pivot, ax = S*(1 - this.kEff*hy) - P*hy, by = S*this.kEff*(hx - (hx < 0 ? s.rearCalm*hx*Math.min(1, v*v/200) : 0)) + P*hx;   // hind legs steer less at speed
      L.duty = this.duty; L.phase = ph + this.phases[L.i]; L.phase -= Math.floor(L.phase);
      if (s.direct) {                                                   // sprawled leg: the cam pair can throw the foot in any direction
        const sy = by + this.side, m = Math.hypot(ax, sy), k = m > s.strokeMax ? s.strokeMax/m : 1; L.tx = ax*k; L.ty = sy*k; L.stroke = m*k*Math.sign(ax);
      } else {
      const lock = Math.abs(P) > 0.03 ? 0.95 : 0.6;                       // full lock opens up for turning on the spot
      L.yawT = clamp(Math.atan(by/(Math.abs(ax) > 1e-3 ? ax : 1e-3)), -lock, lock);
      L.stroke = clamp(Math.hypot(ax, by)*Math.sign(ax), -s.strokeMax*1.08, s.strokeMax*1.08);
      }
      L.ext = clamp(-(px*hx + py*hy), -s.level.max, s.level.max) - tilt*hy - crouch - this.squat;       // outside legs reach, inside legs tuck
      lobes(L.phase, L.duty, L.lobe, this.overlap, this.early);
    }
  }
  engineTorque() {                                                     // at the camshaft
    const s = this.spec, u = this.input, w = Math.max(this.v[ENG], 1), top = (this.fT || 1)*TAU*1.1, idle = this.live > 0 ? (u.brake > 0.02 ? this.fT : this.gaits[this.gait].f[0])*TAU : 4;
    const st = u.steam ?? 1; let t = (st > 1 ? 1 + 3*(st-1) : st)*clamp(u.throttle, 0, 1)*(u.brake > 0.1 ? 0 : 1)*Math.min(s.torqueMax*s.reduction, s.powerPeak/w)*clamp((top - w)/(0.1*top), 0, 1);
    t += clamp((idle - w)*900, 0, 5000);
    return t - 14*w*(1 - u.throttle*0.8);
  }

  step(h) { this.begin(h); for (let i = 0; i < 14; i++) this.relax(); this.finish(h); }
  begin(h) {                                                          // everything up to the contacts
    this.controls(h);
    const { A, M, rhs, v, legs, J9, R, D, N } = this, s = this.spec, W = [v[3], v[4], v[5]];
    M.fill(0); rhs.fill(0); D.fill(0);
    // chassis
    M[0] = M[N+1] = M[2*N+2] = s.mass;
    const I = s.inertia, Lw = [0,0,0];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { let t = 0; for (let k = 0; k < 3; k++) t += R[a*3+k]*I[k]*R[b*3+k]; M[(3+a)*N+3+b] = t; Lw[a] += t*W[b]; }
    const gy = cross(V(), W, Lw), sp = Math.hypot(v[0], v[1], v[2]);
    for (let k = 0; k < 3; k++) { rhs[k] -= 0.6*s.cda*sp*v[k]; rhs[3+k] -= gy[k]; }
    for (let k = 0; k < 3; k++) rhs[3+k] += R[k*3]*this.gyroT[0] + R[k*3+1]*this.gyroT[1];
    for (let k = 0; k < 6; k++) { rhs[k] += this.ext[k]; }
    rhs[2] -= s.mass*G0;
    // legs
    const t = V(), r = V(), a2 = V(), al = V(), wl = V();
    for (const L of legs) {
      const c0 = LEG + L.i*3, qd = [v[c0], v[c0+1], v[c0+2]];
      for (let k = 0; k < 3; k++) r[k] = L.o[k] - this.p[k];
      const aO = cross(V(), W, cross(t, W, r));
      const w1 = V(), al1 = V(), w2 = V(), al2 = V(), w3 = V(), al3 = V();
      for (let k = 0; k < 3; k++) { w1[k] = W[k] + L.A[k]*qd[0]; t[k] = L.A[k]*qd[0]; } cross(al1, W, t);
      for (let k = 0; k < 3; k++) { w2[k] = w1[k] + L.Y[k]*qd[1]; t[k] = L.Y[k]*qd[1]; } cross(al2, w1, t); for (let k = 0; k < 3; k++) al2[k] += al1[k];
      for (let k = 0; k < 3; k++) { w3[k] = w2[k] + L.Y[k]*qd[2]; t[k] = L.Y[k]*qd[2]; } cross(al3, w2, t); for (let k = 0; k < 3; k++) al3[k] += al2[k];
      for (let k = 0; k < 3; k++) r[k] = L.knee[k] - L.o[k];
      const aK = V(), q1 = cross(V(), al2, r), q2 = cross(V(), w2, cross(t, w2, r)); for (let k = 0; k < 3; k++) aK[k] = aO[k] + q1[k] + q2[k];
      for (let b = 0; b < 2; b++) {
        const c = b ? L.c2 : L.c1, m = b ? s.mShin : s.mThigh, len = b ? s.L2 : s.L1, d = b ? L.d2 : L.d1, Ic = m*len*len/12, org = b ? L.knee : L.o, nc = b ? 9 : 8;
        const wb = b ? w3 : w2, ab = b ? al3 : al2, a0 = b ? aK : aO;
        for (let k = 0; k < 3; k++) r[k] = c[k] - org[k];
        const e1 = cross(V(), ab, r), e2 = cross(V(), wb, cross(t, wb, r)), F = V();
        for (let k = 0; k < 3; k++) F[k] = m*(a0[k] + e1[k] + e2[k]); F[2] += m*G0;
        const inr = x => { const q = dot(d, x); return [Ic*(1.05*x[0]-d[0]*q), Ic*(1.05*x[1]-d[1]*q), Ic*(1.05*x[2]-d[2]*q)]; };
        const T = inr(ab), H = cross(V(), wb, inr(wb)); for (let k = 0; k < 3; k++) T[k] += H[k];
        for (let k = 0; k < 9; k++) J9[k].fill(0);
        J9[0][0] = J9[1][1] = J9[2][2] = 1;
        for (let k = 0; k < 3; k++) r[k] = c[k] - this.p[k];
        J9[3][3] = J9[4][4] = J9[5][5] = 1; J9[3][1] = -r[2]; J9[3][2] = r[1]; J9[4][0] = r[2]; J9[4][2] = -r[0]; J9[5][0] = -r[1]; J9[5][1] = r[0];
        for (let q = 6; q < nc; q++) {
          const ax = q === 6 ? L.A : L.Y, oo = q === 8 ? L.knee : L.o; for (let k = 0; k < 3; k++) r[k] = c[k] - oo[k];
          cross(t, ax, r); const J = J9[q]; J[0]=t[0]; J[1]=t[1]; J[2]=t[2]; J[3]=ax[0]; J[4]=ax[1]; J[5]=ax[2];
        }
        for (let q = 0; q < nc; q++) {
          const J = J9[q], gi = q < 6 ? q : c0 + q - 6, y = inr([J[3], J[4], J[5]]);
          rhs[gi] -= J[0]*F[0]+J[1]*F[1]+J[2]*F[2]+J[3]*T[0]+J[4]*T[1]+J[5]*T[2];
          for (let z = 0; z <= q; z++) { const Q = J9[z], gj = z < 6 ? z : c0 + z - 6, mm = m*(J[0]*Q[0]+J[1]*Q[1]+J[2]*Q[2]) + y[0]*Q[3]+y[1]*Q[4]+y[2]*Q[5]; M[gi*N+gj] += mm; if (gi !== gj) M[gj*N+gi] += mm; }
        }
      }
      M[c0*N+c0] += s.Jyaw; M[(c0+1)*N+c0+1] += 0.3; M[(c0+2)*N+c0+2] += 0.15;
    }
    M[CAM*N+CAM] = s.Jcam; M[ENG*N+ENG] = s.Je*s.reduction*s.reduction;
    const Te = this.engineTorque(); this.power = Te*v[ENG]; rhs[ENG] += Te;
    for (let i = 0; i < N; i++) { let q = h*rhs[i]; for (let j = 0; j < N; j++) q += M[i*N+j]*v[j]; rhs[i] = q; }
    A.set(M);
    // implicit springs. idx/g describe d(error)/dv
    const spring = (idx, g, e, K, C) => { const wgt = h*C + h*h*K; for (let a = 0; a < idx.length; a++) { rhs[idx[a]] -= h*g[a]*K*e; for (let b = 0; b < idx.length; b++) A[idx[a]*N+idx[b]] += wgt*g[a]*g[b]; } };
    const sg = this.sg = legs.map(L => {
      const c0 = LEG + L.i*3, st = L.lobe[2] < 0, push = this.pushG*this.weight/(s.Kz*this.n*this.duty*0.637), amp = st ? push*this.live : this.lift, zt = -(s.ride + L.ext) + amp*L.lobe[2] - push*0.65*(1-this.live);
      if (s.direct) {                                                   // foot-space follower: body-frame x, y and z, each pushed by its own cam
        const F = s.foot[L.i], H = s.hip[L.i]; let X = F[0]-H[0] + L.tx*L.lobe[0], Y = F[1]-H[1] + L.ty*L.lobe[0], dX = L.tx*L.lobe[1]/TAU, dY = L.ty*L.lobe[1]/TAU;
        const lim = (s.L1+s.L2)*0.97, r = Math.hypot(X, Y), rm = Math.sqrt(Math.max(lim*lim - zt*zt, 0.1)); if (r > rm) { X *= rm/r; Y *= rm/r; dX = dY = 0; }
        const dz = amp*L.lobe[3]/TAU, c = L.cy, n = L.sy, roll = s.hipRoll, P = roll ? [L.x, -L.z*n, L.z*c] : [L.x*c, L.x*n, L.z];                      // foot in the body frame
        const Jx = roll ? [0, L.xh, L.xk] : [-L.x*n, L.xh*c, L.xk*c], Jy = roll ? [-L.z*c, -L.zh*n, -L.zk*n] : [L.x*c, L.xh*n, L.xk*n], Jz = roll ? [-L.z*n, L.zh*c, L.zk*c] : [0, L.zh, L.zk];
        const ex = clamp(X - P[0], -0.4, 0.4), ey = clamp(Y - P[1], -0.4, 0.4), ez = clamp(zt - P[2], -0.45, 0.45), ix = [c0, c0+1, c0+2, CAM], neg = (J, d) => [-J[0], -J[1], -J[2], d];
        const gx = neg(Jx, dX), gy = neg(Jy, dY), gz = neg(Jz, dz);
        const G = L.give, Ky = s.Ky || s.Kx, Dy = s.Dy || s.Dx; let B = G;
        if (L.block > 0.02) { const q = g => { let t = 0; for (let k = 0; k < 4; k++) t += g[k]*v[ix[k]]; return t; }, F = Math.hypot(s.Kx*ex+s.Dx*q(gx), Ky*ey+Dy*q(gy), st ? 0 : s.Kz*ez+s.DzSwing*q(gz)); B = G*(1 - L.block*(1 - Math.min(1, s.stall*this.weight/(F+1)))); }        // blocked by another leg: this one's drive slips, the rest keep running
        spring(ix, gx, ex, s.Kx*B, s.Dx*B); spring(ix, gy, ey, Ky*B, Dy*B); spring(ix, gz, ez, s.Kz*(st || L.contact ? G*this.light : B), s.DzSwing*(st ? G : B));        // give < 1: the overload clutch in this leg has let go
        const dv = (this.live < 1 ? 1 : st ? -L.lobe[2] : 0)*(this.boost > 0 ? 0.1 : 0.15+0.85*G); spring([c0+1, c0+2], [-L.zh, -L.zk], 0, 0, s.Dz*dv);
        // rebound valve: a planted leg may only stretch so fast, so a leg squashed by a bump cannot fire the machine into the air. Open during a jump.
        const out = -(L.zh*v[c0+1] + L.zk*v[c0+2]), Vr = s.rebound; if (L.contact && this.leap <= 0 && out > Vr.free) spring([c0+1, c0+2], [-L.zh, -L.zk], -Vr.hold*Vr.free, 1, Vr.hold);
        const kn = this.j[L.i*3+2]*s.knee[L.i]; if (kn < 0.3) spring([c0+2], [-s.knee[L.i]], 0.3 - kn, 9000, 60); if (kn > 2.6) spring([c0+2], [-s.knee[L.i]], 2.6 - kn, 20000, 120);       // knees stop at both ends
        return { L, ix, gx, gz, ex, ez };
      }
      let xt = L.stroke*L.lobe[0];
      const lim = (s.L1+s.L2)*0.98, z0 = Math.max(zt, -lim+0.02), xm = Math.sqrt(lim*lim - z0*z0); let dx = L.stroke*L.lobe[1]/TAU; if (Math.abs(xt) > xm) { xt = Math.sign(xt)*xm; dx = 0; }
      const dz = amp*L.lobe[3]/TAU, ex = clamp(xt - L.x, -0.4, 0.4), ez = clamp(z0 - L.z, -0.45, 0.45);
      const gx = [-L.xh, -L.xk, dx], gz = [-L.zh, -L.zk, dz], ix = [c0+1, c0+2, CAM];
      spring(ix, gx, ex, s.Kx, s.Dx); spring(ix, gz, ez, s.Kz, s.DzSwing);
      // suspension damper: valve opens with load, so it damps the chassis and not the cam
      const dv = this.live < 1 ? 1 : st ? -L.lobe[2] : 0; spring([c0+1, c0+2], [-L.zh, -L.zk], 0, 0, s.Dz*dv);
      spring([c0], [-1], L.yawT - this.j[L.i*3], s.Kyaw, s.Dyaw);
      const kn = this.j[L.i*3+2]*s.knee[L.i]; if (kn < 0.22) spring([c0+2], [-s.knee[L.i]], 0.22 - kn, 9000, 60); if (kn > 2.6) spring([c0+2], [-s.knee[L.i]], 2.6 - kn, 9000, 60);
      return { L, ix, gx, gz, ex, ez };
    });
    // dry clutch and cam brake: viscous while they hold, constant torque when they slip
    const cap = this.live > 0.02 ? s.clutchCap : 0, sl = v[ENG] - v[CAM];
    if (cap) { if (Math.abs(sl)*s.clutchD < cap) spring([ENG, CAM], [1, -1], 0, 0, s.clutchD); else { rhs[ENG] -= h*cap*Math.sign(sl); rhs[CAM] += h*cap*Math.sign(sl); } }
    const over = v[CAM] - (this.live > 0.02 ? this.fT*TAU*1.15 : 0), brk = this.live > 0.02 ? (this.input.brake > 0.02 || this.input.throttle < 0.03 ? Math.max(over, 0) : 0) : over;
    if (brk) { const T = clamp(brk*2500, -s.camBrake, s.camBrake), C = Math.abs(T/(v[CAM] || 1)); A[CAM*N+CAM] += h*C; }
    this.factor(); this.solve(rhs);
    this.nc = this.collide(h);
  }
  relax() {                                                           // one round of projected Gauss-Seidel on the ground contacts, with a friction cone
    const { rhs, N } = this;
    for (let c = 0; c < this.nc; c++) {
      const C = this.contacts[c];
      let vn = C.bias; for (let i = 0; i < N; i++) vn += C.rows[0][i]*rhs[i];
      const n0 = C.lam[0]; C.lam[0] = clamp(n0 - vn/C.diag[0], C.lo, C.hi); this.kick(C.sol[0], C.lam[0]-n0);
      const o1 = C.lam[1], o2 = C.lam[2]; let v1 = 0, v2 = 0; for (let i = 0; i < N; i++) { v1 += C.rows[1][i]*rhs[i]; v2 += C.rows[2][i]*rhs[i]; }
      let l1 = o1 - v1/C.diag[1], l2 = o2 - v2/C.diag[2]; const mx = C.mu*Math.max(C.lam[0], 0) + C.grab, mg = Math.hypot(l1, l2); if (mg > mx) { l1 *= mx/(mg||1); l2 *= mx/(mg||1); }
      C.lam[1] = l1; C.lam[2] = l2; this.kick(C.sol[1], l1-o1); this.kick(C.sol[2], l2-o2);
    }
  }
  finish(h) {
    const { rhs, v, legs, N, sg, nc } = this, s = this.spec;
    v.set(rhs);
    for (const L of legs) { L.was = L.contact; L.contact = false; L.load = 0; L.slip = 0; L.sink = 0; L.impact *= Math.exp(-h/0.08); }
    this.scrape = 0;
    for (let c = 0; c < nc; c++) { const C = this.contacts[c], F = C.lam[0]/h; if (C.leg < 0) { this.scrape += F; continue; } legs[C.leg].sink = C.sink; if (F < 1) continue;
      const L = legs[C.leg]; L.contact = true; L.load = F; L.face = -(C.n[0]*this.R[0]+C.n[1]*this.R[3])*Math.sign(this.speed); for (let k = 0; k < 3; k++) L.lam[k] = C.lam[k];
      let v1 = 0, v2 = 0; for (let i = 0; i < N; i++) { v1 += C.rows[1][i]*v[i]; v2 += C.rows[2][i]*v[i]; } L.slip = Math.hypot(v1, v2); L.skid = Math.abs((v1*C.t1[0]+v2*C.t2[0])*this.R[1] + (v1*C.t1[1]+v2*C.t2[1])*this.R[4]); L.groundZ = L.foot[2] - s.footR; if (!L.was) L.impact = Math.min(1, F/20000 + 0.2); }
    for (const G of sg) { const q = g => { let t = 0; for (let k = 0; k < g.length; k++) t += g[k]*v[G.ix[k]]; return t; }; const ax = q(G.gx), az = q(G.gz); G.L.fx = s.Kx*(G.ex+h*ax)+s.Dx*ax; G.L.fz = s.Kz*(G.ez+h*az)+s.DzSwing*az; }
    this.wear(h);
    // integrate
    for (let k = 0; k < 3; k++) this.p[k] += h*v[k];
    const [x, y, z, w] = this.q, hx = v[3]*h/2, hy = v[4]*h/2, hz = v[5]*h/2, q = this.q;
    q[0] = x + hx*w + hy*z - hz*y; q[1] = y + hy*w + hz*x - hx*z; q[2] = z + hz*w + hx*y - hy*x; q[3] = w - hx*x - hy*y - hz*z;
    const n = 1/Math.hypot(...q); for (let k = 0; k < 4; k++) q[k] *= n;
    for (let i = 0; i < 3*this.n; i++) this.j[i] += h*v[LEG+i];
    this.phi = (this.phi + h*v[CAM]) % TAU; this.time += h; this.kin();
    this.upset = this.R[8] < 0.35 ? this.upset + h : 0;
  }
  // Overload. Each leg gathers strain from carrying too much, being dragged sideways, catching something in mid-swing, or being hit by another leg.
  // At full strain its clutch lets go: the leg folds and trails until it has had time to reset.
  wear(h) {
    const T = this.spec.tough, W = this.weight; let down = 0;
    for (const L of this.legs) {
      const F = L.contact ? L.load/W : 0; if (F > 0) down = 1; L.press += (F - L.press)*(1 - Math.exp(-h/0.012));
      let g = Math.max(0, L.press - T.load)*T.crush; L.why[0] += g*h; const g0 = g; if (L.contact && this.live > 0.5) { const side = Math.hypot(L.lam[1], L.lam[2])/h/W; if (L.lobe[2] > 0.15) g += Math.max(0, side - T.snag)*T.trip*Math.min(1, Math.abs(this.speed)/18)*clamp((L.face - 0.15)*4, 0, 1);      /* only an edge that faces the foot can catch it */ else g += Math.max(0, L.skid - T.skid)*Math.min(F, 1.5)*T.scrub; L.why[L.lobe[2] > 0.15 ? 1 : 2] += (g-g0)*h; } if (!L.strain) L.why.fill(0);
      if (L.limp > 0) { L.limp -= h; if (L.limp <= 0) L.strain = 0.35; } else { L.strain = Math.max(0, L.strain + (g - 0.45)*h); if (L.strain >= 1) { L.limp = T.out; L.strain = 1; L.broke = true; this.buckles++; this.causes[L.why.indexOf(Math.max(...L.why))]++; L.why.fill(0); } }
      const want = L.limp > 0 ? 0.03 : 1; L.give += (want - L.give)*(1 - Math.exp(-h/(L.limp > 0 ? 0.015 : 0.12)));
    }
for (const L of this.legs) {                                       // leaning on another machine: strain, a stalled drive, and after a few seconds a knotted leg gives way
      const hit = L.shove/W; L.ghost = Math.max(0, L.ghost - h); L.block *= Math.exp(-h/0.04); if (hit > 0.01) { L.block = 1; if (L.limp <= 0) { const g = Math.min(hit, T.hard)*T.knock*h; L.strain += g; L.why[3] += g; } }
      L.tied = clamp(L.tied + (L.block > 0.3 ? h : -h), 0, 9); if (L.tied > T.knot) { L.tied = 0; L.limp = T.out; L.ghost = 1; L.strain = 1; L.broke = true; this.buckles++; this.causes[3]++; } L.shove = 0;
    }
    this.air = down || this.scrape ? 0 : this.air + h;
  }
  collide(h) {
    const s = this.spec, wd = this.world, N = this.N, room = this.contacts.length; let n = 0; const nr = V(), r = V(), t = V();
    const add = (pt, rad, leg, kind) => {       // kind 0 chassis, 1 knee, 2 foot
      if (n >= room) return; let z = wd.height(pt[0], pt[1]); if (pt[2] - z > rad + 0.35) return;
      const deep = wd.soft ? wd.soft(pt[0], pt[1]) : 0, top = z; wd.normal(pt[0], pt[1], nr); z -= deep; let d = (pt[2]-z)*nr[2] - rad; const sink = deep > 0.01 ? clamp(top - pt[2] + rad, 0, deep) : 0, held = sink > 0 && d > 0.008; if (d > 0.12 && !held) return;
      const C = this.contacts[n++]; C.leg = kind === 2 ? leg : -1; C.mu = kind !== 2 ? 0.4 : this.live > 0.5 && this.legs[leg].lobe[2] > 0.02 ? 0.3 : wd.mu(pt[0], pt[1])*(1 + s.bite*this.edge);   // claws only bite under stance load
      C.sink = sink; C.lo = 0; C.hi = 1e9; C.grab = 0;
      if (sink > 0) {                             // soft ground: it carries only so much for each centimetre sunk, holds a buried foot from the side, and sucks at it on the way out
        const B = s.soil, k = kind === 2 ? 1 : 4; C.grab = B.side*sink*k*h; C.lo = -B.suck*sink*k*h; if (held) { d = 0; C.hi = (B.skin + B.bear*sink)*k*h; } }
      C.bias = d > 0 ? d/h : Math.max(d*0.12/h, -2.5); C.lam[0] = C.lam[1] = C.lam[2] = 0;
      const l = Math.hypot(nr[0], nr[2]); C.n = [...nr]; C.t1 = [nr[2]/l, 0, -nr[0]/l]; cross(C.t2, nr, C.t1);
      const ds = [C.n, C.t1, C.t2];
      for (let q = 0; q < 3; q++) {
        const D = ds[q], J = C.rows[q]; J.fill(0); J[0]=D[0]; J[1]=D[1]; J[2]=D[2];
        for (let k = 0; k < 3; k++) r[k] = pt[k] - rad*nr[k] - this.p[k]; cross(t, r, D); J[3]=t[0]; J[4]=t[1]; J[5]=t[2];
        if (leg >= 0) { const L = this.legs[leg], c0 = LEG+leg*3; for (let m = 0; m < kind+1; m++) { const ax = m ? L.Y : L.A, o = m === 2 ? L.knee : L.o; for (let k = 0; k < 3; k++) r[k] = pt[k]-rad*nr[k]-o[k]; J[c0+m] = dot(cross(t, ax, r), D); } }
        C.sol[q].set(J); this.solve(C.sol[q]); let dg = 1e-7; for (let i = 0; i < N; i++) dg += J[i]*C.sol[q][i]; C.diag[q] = dg;
      }
    };
    for (const L of this.legs) add(L.foot, s.footR, L.i, 2);
    for (const L of this.legs) add(L.knee, 0.08, L.i, 1);
    const R = this.R;
    for (const [x, y, z] of s.hull || HULL) add([this.p[0]+R[0]*x+R[1]*y+R[2]*z, this.p[1]+R[3]*x+R[4]*y+R[5]*z, this.p[2]+R[6]*x+R[7]*y+R[8]*z], 0.12, -1, 0);
    return n;
  }
  kick(sol, l) { if (l) for (let i = 0, r = this.rhs, N = this.N; i < N; i++) r[i] += sol[i]*l; }
  // Cholesky from the last row up (A = U U^T). Legs are eliminated first, so they never fill in against each other and cost grows linearly with leg count.
  factor() {
    const { A, N, last } = this;
    for (let j = N-1; j >= 0; j--) {
      const e = last[j]; let d = A[j*N+j]; for (let k = j+1; k < e; k++) d -= A[j*N+k]**2; d = Math.sqrt(d); A[j*N+j] = d;
      const row = i => { let q = A[i*N+j]; for (let k = j+1; k < e; k++) q -= A[i*N+k]*A[j*N+k]; A[i*N+j] = q/d; };
      for (let i = Math.min(j, LEG)-1; i >= 0; i--) row(i); for (let i = e-3; i >= LEG && i < j; i++) row(i);
    }
  }
  solve(b) {
    const { A, N, last } = this;
    for (let i = N-1; i >= 0; i--) { let q = b[i]; for (let k = i+1, e = last[i]; k < e; k++) q -= A[i*N+k]*b[k]; b[i] = q/A[i*N+i]; }
    for (let i = 0; i < N; i++) { const x = b[i] /= A[i*N+i]; for (let k = i+1, e = last[i]; k < e; k++) b[k] -= A[i*N+k]*x; }
  }
}
const HULL = [[1.45,.35,-.2],[1.45,-.35,-.2],[-1.4,.4,-.2],[-1.4,-.4,-.2],[0,.5,-.28],[0,-.5,-.28],[.1,.4,.95],[.1,-.4,.95]];
export { HULL, TAU, clamp, CAM, ENG, LEG };
