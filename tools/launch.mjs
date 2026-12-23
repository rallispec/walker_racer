// Flat-out launch: how fast, how soon, and how quickly the legs turn. node tools/launch.mjs [machine|all] ['{overrides}'] 
import { pool } from './pool.mjs'; import { isMainThread } from 'node:worker_threads';
import { Walker } from '../src/sim/walker.js'; import { MACHINES } from '../src/sim/spec.js'; import { autoGait } from '../src/sim/driver.js';
const g0 = { height: () => 0, normal: (x, y, o) => { o[0]=0;o[1]=0;o[2]=1; return o; }, mu: () => 1.15 }, h = 1/960, M = 2.237;
export function launch(id, over = {}, T = 16, k = 0) {
  const S = { ...MACHINES[id], ...over }; if (over.top) S.gaits = S.gaits.map((g, i) => i === 4 ? { ...g, ...over.top } : g); if (over.up3) S.shift = { up: S.shift.up.map((v, i) => i === 3 ? over.up3 : v), down: S.shift.down.map((v, i) => i === 4 ? over.up3*.78 : v) };
  const w = new Walker(g0, S), t = {}; let W = 0, n = 0, up = 1, f = 0, z0 = 9, z1 = -9, air = 0; w.v[5] = .01*k;
  for (let i = 0; i < T*960; i++) { if (i%16 === 0) autoGait(w, 1/60, 1); w.input.throttle = 1; w.step(h); const v = w.speed*M; for (const m of [30, 60, 90]) if (v > m && !t[m]) t[m] = i*h; up = Math.min(up, w.R[8]);
    if (i > (T-4)*960) { W += w.R[6]**2+w.R[7]**2; f += w.cadence; n++; z0 = Math.min(z0, w.p[2]); z1 = Math.max(z1, w.p[2]); } }
  return { v: w.speed*M, t, f: f/n, wob: Math.sqrt(W/n)*57.3, bob: z1-z0, y: Math.atan2(w.R[3], w.R[0])*57.3, up, gait: w.gait };
}
export const line = r => `top ${r.v.toFixed(0)}mph gait${r.gait}  0-30 ${(r.t[30]||0).toFixed(1)}s 0-60 ${(r.t[60]||0).toFixed(1)}s 0-90 ${(r.t[90]||0).toFixed(1)}s  ${r.f.toFixed(1)} strides/s  wobble ${r.wob.toFixed(1)}° bob ${(r.bob*100).toFixed(0)}cm heading ${r.y.toFixed(0)}° upright ${r.up.toFixed(2)}`;
if (isMainThread && process.argv[1].endsWith('launch.mjs')) { const id = process.argv[2] || 'all', ids = id === 'all' ? Object.keys(MACHINES) : [id], o = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  const R = await pool(import.meta.url, 'launch', ids.map(i => [i, o])); ids.forEach((i, k) => console.log(i.padEnd(9), line(R[k]))); }
