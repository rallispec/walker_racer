// Physics audit: is the solver right, for any leg count? Momentum and energy are recomputed here from positions and link velocities, not taken from the solver.
import { pool } from './pool.mjs'; import { isMainThread } from 'node:worker_threads'; import { Walker, CAM, ENG, LEG } from '../src/sim/walker.js'; import { MACHINES } from '../src/sim/spec.js';
const X = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], add = (a, b, k = 1) => a.map((x, i) => x+k*b[i]), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], len = a => Math.hypot(...a);
const flat = { height: () => 0, normal: (x, y, o) => { o[0]=o[1]=0;o[2]=1; return o; }, mu: () => 1.4 }, space = { ...flat, height: () => 0 };
function bodies(w) {                       // [mass, com, vel, omega, I*omega]
  const s = w.spec, v = w.v, om = [v[3],v[4],v[5]], R = w.R, loc = [0,1,2].map(k => (R[k]*om[0]+R[3+k]*om[1]+R[6+k]*om[2])*s.inertia[k]);
  const out = [[s.mass, [...w.p], [v[0],v[1],v[2]], om, [0,1,2].map(a => R[a*3]*loc[0]+R[a*3+1]*loc[1]+R[a*3+2]*loc[2])]];
  for (const L of w.legs) { const c = LEG+L.i*3, w1 = add(om, L.A, v[c]), w2 = add(w1, L.Y, v[c+1]), w3 = add(w2, L.Y, v[c+2]), vo = add([v[0],v[1],v[2]], X(om, add(L.o, w.p, -1))), vk = add(vo, X(w2, add(L.knee, L.o, -1)));
    for (const [m, l, d, o, com, vv, ww] of [[s.mThigh, s.L1, L.d1, L.o, L.c1, vo, w2], [s.mShin, s.L2, L.d2, L.knee, L.c2, vk, w3]]) { const I = m*l*l/12, q = dot(d, ww); out.push([m, [...com], add(vv, X(ww, add(com, o, -1))), ww, ww.map((x, k) => I*(1.05*x-d[k]*q))]); } }
  return out;
}
export function state(w) { const B = bodies(w), M = B.reduce((a, b) => a+b[0], 0), s = w.spec; let c = [0,0,0], P = [0,0,0], H = [0,0,0], E = 0; for (const b of B) { c = add(c, b[1], b[0]/M); P = add(P, b[2], b[0]); } for (const b of B) { H = add(H, X(add(b[1], c, -1), b[2]), b[0]); H = add(H, b[4]); E += .5*b[0]*dot(b[2], b[2]) + .5*dot(b[3], b[4]) + b[0]*9.81*b[1][2]; }
  for (let i = 0; i < w.n; i++) E += .5*(s.Jyaw*w.v[LEG+i*3]**2 + .3*w.v[LEG+i*3+1]**2 + .15*w.v[LEG+i*3+2]**2); return { M, c, P, H, E }; }
export function audit(id) {
  const base = MACHINES[id], off = { airGyro: { kp: 0, kd: 0, torque: 0, store: 1 }, gyro: { kp: 0, kd: 0, torque: 0, store: 1 }, cda: 0 }, out = [], ok = (name, val, lim, unit) => out.push(`${val <= lim ? 'pass' : 'FAIL'}  ${name.padEnd(52)} ${val.toPrecision(3)} ${unit} (limit ${lim})`);
  { // linear solver against the matrix it was given
    const w = new Walker(flat, base); let worst = 0, n = 0; const F = w.factor.bind(w); w.factor = () => { const A = Float64Array.from(w.A), N = w.N; F(); if (n++%50) return; const b = Float64Array.from({ length: N }, (_, i) => Math.sin(i*7+n)), x = Float64Array.from(b); w.solve(x); for (let i = 0; i < N; i++) { let r = -b[i]; for (let j = 0; j < N; j++) r += A[i*N+j]*x[j]; worst = Math.max(worst, Math.abs(r)); } }; w.input.throttle = 1; for (let i = 0; i < 2000; i++) w.step(1/960); ok('matrix solve residual', worst, 1e-8, ''); }
  { // legs thrashing in mid-air: only gravity may change momentum
    const run = h => { const w = new Walker(space, { ...base, ...off }); w.p[2] = 500; w.kin(); w.setGait(3); w.v.set([3, 1, 0, .4, -.3, .5]); const a = state(w), Hm = len(a.H); let swing = 0, t = 0; for (; t < 1.5-1e-9; t += h) { w.input.throttle = 1; w.input.steer = Math.sin(t*5); w.step(h); for (const b of bodies(w).slice(1)) swing = Math.max(swing, b[0]*len(add(b[2], [w.v[0],w.v[1],w.v[2]], -1))); } const b = state(w), dP = add(b.P, a.P, -1); dP[2] += a.M*9.81*t; return { p: len(dP)/a.M, h: len(add(b.H, a.H, -1)), Hm, swing }; };
    const a = run(1/960), b = run(1/3840); ok('mid-air, legs running: stray velocity of whole machine', a.p, .05, 'm/s'); ok('   same at 4x finer steps', b.p, .015, 'm/s'); ok('mid-air: stray spin, as share of chassis inertia', a.h/base.inertia[1], .06, 'rad/s'); ok('   same at 4x finer steps', b.h/base.inertia[1], .02, 'rad/s'); }
  { // limp machine tumbling: energy must stay put, and the error must shrink with the step
    const run = h => { const w = new Walker(space, { ...base, ...off, Kx: 0, Dx: 0, Ky: 0, Dy: 0, Kz: 1e-6, Dz: 0, DzSwing: 0, Kyaw: 0, Dyaw: 0 }); w.p[2] = 500; w.kin(); w.weight = 0; w.v.set([0, 0, 0, 1.0, .8, -1.2]); const e0 = state(w).E, z0 = state(w).c[2], k0 = e0 - state(w).M*9.81*z0; for (let t = 0; t < .5-1e-9; t += h) w.step(h); return Math.abs(state(w).E-e0)/k0; };
    ok('limp tumble: energy drift', run(1/960)*100, 3, '%'); ok('   same at 4x finer steps', run(1/3840)*100, .8, '%'); }
  { const w = new Walker(flat, base); for (let i = 0; i < 2880; i++) w.step(1/960); ok('standing: foot loads vs weight', Math.abs(w.legs.reduce((a, L) => a+L.load, 0)/w.weight-1)*100, .5, '%'); }
  { const w = new Walker(flat, base); let F = 0, n = 0, z0 = 0; for (let i = 0; i < 20*960; i++) { w.setGait(Math.min(3, 1+(i/1500|0))); w.input.throttle = .8; if (i === 4*960) z0 = w.v[2]; w.step(1/960); if (i >= 4*960) { for (const L of w.legs) F += L.load; F += w.scrape; n++; } } ok('running: average ground force vs weight', Math.abs(F/n/w.weight-1)*100, 2, '%'); }
  { const run = h => { const w = new Walker(flat, base); w.setGait(3); for (let t = 0; t < 4; t += h) { w.input.throttle = 1; w.step(h); } return w.p[0]; }; const a = run(1/960), b = run(1/1920); ok('ground covered in 4 s, normal vs half step', Math.abs(a/b-1)*100, 6, '%'); }
  { const w = new Walker(flat, base); w.input.throttle = 1; for (let i = 0; i < 2000; i++) w.step(1/960); const t = performance.now(); for (let i = 0; i < 6000; i++) w.step(1/960); out.push(`      cost ${((performance.now()-t)/6).toFixed(0)} us a step, ${w.N} degrees of freedom`); }
  return `\n${base.name}, ${base.hip.length} legs\n` + out.join('\n');
}
if (isMainThread && process.argv[1].endsWith('physics.mjs')) { const r = (await pool(import.meta.url, 'audit', Object.keys(MACHINES).map(k => [k]))).join('\n'); console.log(r); if (r.includes('FAIL')) process.exitCode = 1; }
