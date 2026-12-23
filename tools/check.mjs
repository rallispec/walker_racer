// Headless race check: each lane drives the real course on its own core. node tools/check.mjs [seconds of sim]
import { pool } from './pool.mjs'; import { isMainThread } from 'node:worker_threads';
import { World } from '../src/sim/world.js'; import { Walker } from '../src/sim/walker.js'; import { Rival, putOnTrack } from '../src/sim/driver.js'; import { MACHINES } from '../src/sim/spec.js';
let world;
export function lap(lane, skill, T, id = 'hound') {
  const GAITS = MACHINES[id].gaits;
  world ||= new World(); const w = new Walker(world, MACHINES[id]), r = new Rival(w, world, { lane, skill }); putOnTrack(w, world, 2, lane); w.total = 0; w.sum = [0,0,0,0];
  const log = []; let resets = 0, dist = 0, last = 2, laps = [], t0 = 0, vm = 0, h = 1/960; const sec = {}, gt = [0,0,0,0,0];
  for (let i = 0; i < T*960; i++) {
    if (i % 16 === 0) { const bad = r.update(1/60); let d = r.s - last; if (d < -world.N/2) d += world.N; if (d > world.N/2) d -= world.N; dist += d; last = r.s; if (dist >= world.N*(laps.length+1)) { laps.push(+(i*h - t0).toFixed(1)); t0 = i*h; }
      const c = world.sectionAt(r.s); if (c) { const q = sec[c.name] ||= [0,0,0]; q[0] += w.speed; q[1]++; } gt[w.gait]++; vm = Math.max(vm, w.speed);
      if (bad) { resets++; const c = world.sectionAt(r.s, 6); log.push(`${c ? c.name : 'open'}@${r.s|0}${w.upset > 1 ? ' rolled' : ' stuck'}`); w.total += w.buckles; w.causes.forEach((c, i) => w.sum[i] += c); putOnTrack(w, world, r.s + 3, lane); r.stuck = 0; } }
    w.step(h); if (!isFinite(w.p[0])) { log.push('NaN'); break; }
  }
  const n = gt.reduce((a, b) => a+b); return `${id} lane ${lane} skill ${skill}: ${dist|0}m laps ${laps.join('/')||'-'}s vmax ${(vm*2.237).toFixed(0)}mph gaits ${gt.map((g, i) => GAITS[i].key + (100*g/n|0)).join(' ')} legs buckled ${w.total + w.buckles} (crushed/tripped/dragged/hit ${w.sum.map((c, i) => c+w.causes[i]).join('/')}) resets ${resets} [${log.join(', ')}]\n     ${Object.entries(sec).map(([k, q]) => `${k} ${(q[0]/q[1]*2.237).toFixed(0)}`).join(', ')} mph`;
}
if (isMainThread && process.argv[1].endsWith('check.mjs')) { const ids = process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : Object.keys(MACHINES), T = +process.argv[3] || 150, t = Date.now(), W = new World(); console.log('course', W.N, 'm, built in', Date.now()-t, 'ms, tightest radius', (1/Math.max(...W.line.map(p => Math.abs(p.k)))).toFixed(0), 'm');
  console.log((await pool(import.meta.url, 'lap', ids.flatMap(id => [[0,1,T,id],[3,.95,T,id],[-3,.9,T,id],[4.5,1.05,T,id]]))).join('\n')); process.exit(0); }
