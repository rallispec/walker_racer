// How sharply does it turn at pace? node tools/turnin.mjs [json overrides]
import { pool } from './pool.mjs'; import { isMainThread } from 'node:worker_threads'; import { Walker } from '../src/sim/walker.js'; import { MACHINES } from '../src/sim/spec.js';
const g0 = { height: () => 0, normal: (x, y, o) => { o[0]=0;o[1]=0;o[2]=1; return o; }, mu: () => 1.4 }, h = 1/960;
export function turn(id, mph, over = {}, K = 6) {
  const SPEC = { ...MACHINES[id], ...over }, v0 = mph/2.237, dn = SPEC.shift.down, g = v0 > dn[4] ? 4 : 3, G = SPEC.gaits[g], r = { t60: 0, hd1: 0, hd2: 0, lat: 0, lean: 0, out: 0, load: 0, spins: 0, rolls: 0, off: 0 };
  for (let k = 0; k < K; k++) { const w = new Walker(g0, SPEC), f = Math.max(G.f[0], v0/(SPEC.strokeMax/G.duty*.9)), s = k%2 ? -1 : 1; w.gait = g; w.phases = [...G.phase]; w.duty = G.duty; w.pushG = G.push; w.overlap = G.overlap; w.early = G.early ?? G.overlap; w.live = 1; w.lift = G.lift; w.v[0] = v0; w.phi = k*1.05; w.v[6] = w.v[7] = f*6.283; w.ratio = v0/f;
    let hd = 0, last = 0, h0 = 0, t60 = 2, n = 0, L = 0, ln = 0, spin = 0, y = 0, sm = 0; for (let t = 0; t < 4; t += h) { w.input.throttle = .8; w.input.steer = t < 1 ? 0 : s; w.step(h); const a = Math.atan2(w.R[3], w.R[0]); let d = a-last; d -= 6.283185*Math.round(d/6.283185); hd += d; last = a; if (t < 1) h0 = hd;
      const course = Math.atan2(w.v[1], w.v[0]), sv = Math.hypot(w.v[0], w.v[1]), lat = s*w.v[5]*sv/9.81; sm += (lat-sm)*h/.08; if (t > 1 && sm > .6*SPEC.latG && t60 === 2) t60 = t-1; if (sv > 2 && Math.abs(-w.R[3]*w.v[0]+w.R[0]*w.v[1])/sv > .7) spin = 1; if (w.R[8] < .5) { r.rolls++; break; }
      if (t > 1.5 && t < 3) { L += lat; ln += s*Math.asin(Math.max(-1, Math.min(1, -w.R[7])))*57.3; n++; } if (Math.abs(t-2) < h/2) { r.hd1 += s*(hd-h0)*57.3/K; } if (Math.abs(t-3) < h/2) r.hd2 += s*(hd-h0)*57.3/K; }
    r.t60 += t60/K; r.lat += L/n/K; r.lean += ln/n/K; r.out += Math.hypot(w.v[0], w.v[1])*2.237/K; r.spins += spin; }
  return r;
}
export const show = (id, mph, r) => `${id.padEnd(8)} ${mph}mph  bite in ${r.t60.toFixed(2)}s  turned ${r.hd1.toFixed(0).padStart(3)}° in 1s ${r.hd2.toFixed(0).padStart(3)}° in 2s  ${r.lat.toFixed(2)}g  lean into turn ${r.lean.toFixed(1)}°  ends at ${r.out.toFixed(0)}mph  spins ${r.spins}/6 rolls ${r.rolls}/6`;
if (isMainThread && process.argv[1].endsWith('turnin.mjs')) {
  const ids = Object.keys(MACHINES), V = [30, 45, 65, 90];
  if (process.argv[2] === 'search') {      // random search for one machine: turnin.mjs search hound 70
    const id = process.argv[3], B = { latG: [.7,1.4], lean: [.08,.28], bite: [.3,.8], airLock: [0,.3], steerLag: [.05,.12], crouch: [0,.2], turnDuty: [0,.8], counter: [.2,1.4], yawGyro: [1.5,4], cornerSlip: [0,.95], rearCalm: [0,1], catch: [.1,.3], vMemFall: [1,6] };
    let q = 7; const rnd = () => (q = (q*1664525+1013904223)>>>0)/4294967296, cs = Array.from({ length: +process.argv[4] || 70 }, () => Object.fromEntries(Object.entries(B).map(([k, [a, b]]) => [k, +(a+rnd()*(b-a)).toFixed(3)])));
    const J = cs.flatMap(c => V.map(v => [id, v, c])), R = await pool(import.meta.url, 'turn', J);
    cs.map((c, i) => { const q = R.slice(i*4, i*4+4); return { c, S: k => q.reduce((a, x) => a+x[k], 0), m: Math.min(...q.map(x => x.lat)) }; }).map(x => ({ ...x, z: x.S('hd2')/4 + .5*x.S('out')/4 - 9*x.S('spins') - 30*x.S('rolls') })).sort((a, b) => b.z-a.z).slice(0, 7).forEach(({ c, S }) => console.log(`turned ${(S('hd1')/4).toFixed(0)}°/${(S('hd2')/4).toFixed(0)}° ${(S('lat')/4).toFixed(2)}g lean ${(S('lean')/4).toFixed(0)}° out ${(S('out')/4).toFixed(0)}mph spins ${S('spins')}/24 rolls ${S('rolls')}`, JSON.stringify(c)));
  } else if (process.argv[2] === 'sweep') { const cs = []; for (const latG of [.9, 1.1, 1.3]) for (const lean of [.12, .2]) for (const bite of [.4, .7]) for (const airLock of [0, .2]) cs.push({ latG, lean, bite, airLock, steerLag: .07 });
    const J = cs.flatMap(c => ids.flatMap(id => V.map(v => [id, v, c]))), R = await pool(import.meta.url, 'turn', J);
    ids.forEach((id, m) => { console.log(id); cs.map((c, i) => { const q = R.slice(i*12+m*4, i*12+m*4+4), S = k => q.reduce((a, x) => a+x[k], 0); return { c, S }; }).sort((a, b) => (b.S('hd2') - 25*b.S('spins') - 60*b.S('rolls')) - (a.S('hd2') - 25*a.S('spins') - 60*a.S('rolls'))).slice(0, 5).forEach(({ c, S }) => console.log(`  turned ${(S('hd1')/4).toFixed(0)}°/${(S('hd2')/4).toFixed(0)}° ${(S('lat')/4).toFixed(2)}g lean ${(S('lean')/4).toFixed(0)}° out ${(S('out')/4).toFixed(0)}mph spins ${S('spins')}/24 rolls ${S('rolls')}`, JSON.stringify(c))); });
  } else { const J = ids.flatMap(id => V.map(v => [id, v, JSON.parse(process.argv[2] || '{}')])), R = await pool(import.meta.url, 'turn', J); R.forEach((r, i) => console.log(show(J[i][0], J[i][1], r))); }
}
