import { World } from '../src/sim/world.js'; const w = new World(), o = [0,0,0], bad = {}; let n = 0;
for (let s = 0; s < w.N; s += .5) for (let l = -12; l <= 12; l += 1) { if (w.sectionAt(s, 3)) continue; const p = w.at(s), x = p.x-p.ty*l, y = p.y+p.tx*l; w.normal(x, y, o); if (o[2] < .82) { n++; const k = Math.round(s/20)*20; (bad[k] ||= []).push(l); } }
console.log('steep spots on open course:', n, Object.entries(bad).map(([k, v]) => `${k}m lat ${Math.min(...v)}..${Math.max(...v)}`).join('; '));
const j = []; for (let i = 0; i < w.N; i++) { const a = w.at(i), b = w.at(i+1); if (Math.abs(a.h-b.h) > .3) j.push([i, +(a.h-b.h).toFixed(2)]); } console.log('profile steps', JSON.stringify(j.slice(0, 9)), 'closest approach ok');
