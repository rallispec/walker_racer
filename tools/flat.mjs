// Straight-line and cornering bench on flat ground.
import { Walker } from '../src/sim/walker.js'; import { MACHINES } from '../src/sim/spec.js';
const flat = { height: () => 0, normal: (x, y, o) => { o[0]=0;o[1]=0;o[2]=1; return o; }, mu: () => 1.15 };
const h = 1/960, mph = 2.237;
const id = process.argv[3] || 'hound', SP = MACHINES[id], GAITS = SP.gaits, U = SP.shift.up, pick = v => v < U[1] ? 1 : v < U[2] ? 2 : v < U[3] ? 3 : 4;
function run(name, T, drive, every = 1) {
  const w = new Walker(flat, SP); let nx = every, mxP = 0, mxR = 0, scr = 0; console.log('\n' + name);
  for (let t = 0; t < T; t += h) { drive(w, t); w.step(h); const pit = Math.asin(-w.R[6])*57.3, rol = Math.asin(w.R[7])*57.3; mxP = Math.max(mxP, Math.abs(pit)); mxR = Math.max(mxR, Math.abs(rol)); if (w.scrape) scr++;
    if (t >= nx - 1e-9) { nx += every; console.log(`t${t.toFixed(1)} ${GAITS[w.gait].key} v${(w.speed*mph).toFixed(1)}mph f${w.cadence.toFixed(2)}/${w.fT.toFixed(2)} ratio${w.ratio.toFixed(2)} rpm${w.rpm.toFixed(0)} kW${(w.power/1e3).toFixed(0)} z${w.p[2].toFixed(2)} y${w.p[1].toFixed(1)} hd${(Math.atan2(w.R[3],w.R[0])*57.3).toFixed(0)} yr${w.v[5].toFixed(2)} pitch±${mxP.toFixed(1)} roll±${mxR.toFixed(1)} scrape${scr}`); mxP = mxR = scr = 0; } if (!(w.p[2] < 50)) { console.log('NaN/launch'); break; } }
  return w;
}
if (process.argv[2] === 'side') run('sidestep', 4, (w, t) => { w.input.strafe = 1; });
const which = process.argv[2] || 'all', on = k => which === 'all' || which === k;
if (on('stand')) run('stand', 2, () => {});
for (const g of [0, 1, 2, 3, 4]) if (on('g' + g) || on('gaits')) run(GAITS[g].name, 9, (w, t) => { w.gait = g; w.input.throttle = t > .5 && t < 6 ? 1 : 0; w.input.brake = t > 6 ? .8 : 0; });
if (on('shift')) run('auto shift up', 14, (w, t) => { const v = w.speed; w.gait = pick(v); w.input.throttle = t < 10 ? 1 : 0; w.input.brake = t > 10 ? 1 : 0; });
if (on('turn')) for (const g of [1, 2, 3, 4]) run('turn ' + GAITS[g].name, 9, (w, t) => { w.gait = g; w.input.throttle = .5; w.input.steer = t > 4 ? 1 : 0; });
if (on('pivot')) run('pivot', 5, (w, t) => { w.input.steer = 1; });
if (on('fast')) run('fast corner', 15, (w, t) => { const v = w.speed; w.gait = pick(v); w.input.throttle = t < 9 ? 1 : .6; w.input.steer = t > 9 && t < 11 ? .7 : t > 11 && t < 13 ? -.7 : 0; });
{ const w = new Walker(flat, SP); w.input.throttle = 1; const t0 = performance.now(); for (let i = 0; i < 9600; i++) w.step(h); console.log('\nus/step', ((performance.now()-t0)/9.6).toFixed(1)); }
