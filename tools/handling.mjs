// Does full lock spin the machine? Every gait at several speeds, held and flicked, several timings each.
import { pool } from './pool.mjs'; import { isMainThread } from 'node:worker_threads'; import { Walker } from '../src/sim/walker.js'; import { MACHINES } from '../src/sim/spec.js';
const g0 = { height: () => 0, normal: (x, y, o) => { o[0]=0;o[1]=0;o[2]=1; return o; }, mu: () => 1.4 }, h = 1/960;
export function corner(g, v0, flick, over = {}, id = 'hound', K = 4) {
  const SPEC = { ...MACHINES[id], ...over }, GAITS = SPEC.gaits;
  let spins = 0, lat = 0, out = 0, rolls = 0;
  for (let k = 0; k < K; k++) { const w = new Walker(g0, { ...SPEC, ...over }), G = GAITS[g], f = v0/(SPEC.strokeMax/G.duty*.8); w.gait = g; w.phases = [...G.phase]; w.duty = G.duty; w.pushG = G.push; w.overlap = G.overlap; w.early = G.early ?? G.overlap; w.live = 1; w.lift = G.lift; w.v[0] = v0; w.phi = k*1.57; w.v[6] = w.v[7] = f*6.283; w.ratio = v0/f;
    let sp = 0, L = 0, n = 0; for (let t = 0; t < 5; t += h) { w.input.throttle = .6; const s = k%2 ? -1 : 1; w.input.steer = t < 1 ? 0 : flick ? (t < 2.2 ? s : t < 3.4 ? -s : 0) : s; w.step(h); const sv = Math.hypot(w.v[0], w.v[1]), side = Math.abs(-w.R[3]*w.v[0] + w.R[0]*w.v[1]); if (sv > 2 && (side/sv > .7 || w.speed < 0)) sp = 1; if (t > 1.3 && t < (flick ? 2.2 : 5)) { L += Math.abs(w.speed*w.v[5])/9.81; n++; } if (w.R[8] < .5) { rolls++; break; } }
    spins += sp; lat += L/n/K; out += w.speed/K; }
  return { spins, rolls, lat, out };
}
if (isMainThread && process.argv[2] === 'sweep') {
  const cs = []; for (const vMemFall of [2.5, 5]) for (const airLock of [.1, .25, .4]) for (const c of [.1, .18]) for (const yawGyro of [.58, 1.2]) cs.push({ vMemFall, airLock, catch: c, yawGyro });
  const E = [[3,9,0],[3,14,1],[4,14,0],[4,21,1],[4,21,0]], r = await pool(import.meta.url, 'corner', cs.flatMap(c => E.map(e => [...e, c, process.argv[3] || 'hound'])));
  cs.map((c, i) => { const q = r.slice(i*5, i*5+5), a = k => q.reduce((s, x) => s+x[k], 0); return { c, sp: a('spins'), ro: a('rolls'), lat: a('lat')/5, out: a('out')/5*2.237 }; }).sort((a, b) => a.sp-b.sp || b.lat-a.lat).slice(0, 9).forEach(x => console.log(`spins ${x.sp}/20 rolls ${x.ro} lat ${x.lat.toFixed(2)}g out ${x.out.toFixed(0)}mph`, JSON.stringify(x.c)));
} else if (isMainThread && process.argv[1].endsWith('handling.mjs')) {
  const id = process.argv[2] || 'hound', GAITS = MACHINES[id].gaits, over = JSON.parse(process.argv[3] || '{}'), J = []; console.log(MACHINES[id].name); for (const [g, vs] of (id === 'hound' ? [[1,[3,5]],[2,[6,9]],[3,[9,14]],[4,[21,38]]] : [[1,[2,3]],[2,[4,6]],[3,[7,11]],[4,[20,36]]])) for (const v of vs) for (const fl of [0, 1]) J.push([g, v, fl, over, id]);
  const r = await pool(import.meta.url, 'corner', J); let S = 0, R = 0; r.forEach((q, i) => { S += q.spins; R += q.rolls; console.log(`${GAITS[J[i][0]].name.padEnd(7)} ${(J[i][1]*2.237).toFixed(0).padStart(3)}mph ${J[i][2] ? 'flick' : 'held '} spins ${q.spins}/4 rolls ${q.rolls}/4 lat ${q.lat.toFixed(2)}g leaves at ${(q.out*2.237).toFixed(0)}mph`); }); console.log(`total spins ${S}/64 rolls ${R}/64`);
}
