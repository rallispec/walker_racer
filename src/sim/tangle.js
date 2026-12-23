// Machines touching each other. Thighs, shins and chassis are solid capsules: when two machines meet, their contacts go into one shared solve,
// with exactly the push needed to stop them sinking into each other, equal and opposite. Each crossed pair remembers which side it is on,
// so a leg cannot come out the far side of another one. That is what lets legs really knot.
import { LEG } from './walker.js';
const LIMB = 0.075, BODY = 0.42, NEAR = 0.6, MARGIN = 0.09, MOST = 40, MU = 0.35, ROUNDS = 14;
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], len = a => Math.hypot(a[0], a[1], a[2]), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const cl = x => x < 0 ? 0 : x > 1 ? 1 : x, along = (w, x) => [w.p[0]+w.R[0]*x, w.p[1]+w.R[3]*x, w.p[2]+w.R[6]*x];
export function closest(p1, q1, p2, q2, out) {                               // nearest points of two segments
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a*e-b*b;
  let s = den > 1e-9 ? cl((b*f-c*e)/den) : 0, t = (b*s+f)/e; if (t < 0) { t = 0; s = cl(-c/a); } else if (t > 1) { t = 1; s = cl((b-c)/a); }
  for (let k = 0; k < 3; k++) { out[0][k] = p1[k]+d1[k]*s; out[1][k] = p2[k]+d2[k]*t; } out.s = s; out.t = t;
}
// the solid parts of a machine: two per leg, then the chassis. id is unique within the machine
export const parts = w => { const o = []; for (const L of w.legs) if (L.ghost <= 0) o.push({ L, seg: 0, a: L.o, b: L.knee, r: LIMB, id: L.i*2 }, { L, seg: 1, a: L.knee, b: L.foot, r: LIMB, id: L.i*2+1 }); o.push({ L: null, seg: 0, a: along(w, -1), b: along(w, 1), r: BODY, id: 63 }); return o; };
const pool = []; let used = 0;
const take = () => pool[used] || (pool[used] = { ja: [0,1,2].map(() => new Float64Array(64)), jb: [0,1,2].map(() => new Float64Array(64)), sa: [0,1,2].map(() => new Float64Array(64)), sb: [0,1,2].map(() => new Float64Array(64)), diag: [0,0,0], lam: [0,0,0], bias: 0 });
function row(w, P, p, D, sgn, J) {                                           // how the machine's own speeds move point p of part P along D
  const N = w.N; for (let k = 0; k < N; k++) J[k] = 0; const m = cross(sub(p, w.p), D); for (let k = 0; k < 3; k++) { J[k] = sgn*D[k]; J[3+k] = sgn*m[k]; }
  if (P.L) { const L = P.L, c0 = LEG+L.i*3; for (let q = 0; q < 2+P.seg; q++) J[c0+q] = sgn*dot(q ? L.Y : L.A, cross(sub(p, q === 2 ? L.knee : L.o), D)); }
}
const Q = [[0,0,0],[0,0,0]];
function meet(a, b, h) {
  const D = Math.hypot(a.p[0]-b.p[0], a.p[1]-b.p[1], a.p[2]-b.p[2]); let mem = a.sides.get(b); if (D > 7) { if (mem) a.sides.delete(b); return; }
  if (!mem) a.sides.set(b, mem = new Map()); const A = parts(a), B = parts(b), next = new Map();
  for (const p of A) for (const q of B) { if (!p.L && !q.L) continue;       // chassis on chassis is bump()
    if (Math.abs(p.a[0]+p.b[0]-q.a[0]-q.b[0]) + Math.abs(p.a[1]+p.b[1]-q.a[1]-q.b[1]) > 8) continue;
    closest(p.a, p.b, q.a, q.b, Q); const n = sub(Q[0], Q[1]); let d = len(n); if (d > NEAR || d < 1e-7) continue; for (let k = 0; k < 3; k++) n[k] /= d;
    const id = p.id*64+q.id, was = mem.get(id), R = p.r+q.r; if (was && dot(n, was.n) < 0 && d < R*1.2) { for (let k = 0; k < 3; k++) n[k] = -n[k]; d = -d; }      // it has been pushed through: still on the old side
    const e = { n, on: was ? was.on : 0 }; next.set(id, e); e.on = Math.max(0, e.on-h); const gap = d-R; if (gap > MARGIN || used >= MOST) continue;
    const C = take(); used++; C.a = a; C.b = b; C.p = p; C.q = q; C.e = e; C.at = [0,1,2].map(k => Q[1][k]+(Q[0][k]-Q[1][k])*(q.r/R)); C.bias = gap > 0 ? gap/h : Math.max(gap*0.15/h, -3); C.lam[0] = C.lam[1] = C.lam[2] = 0;
    C.mu = (p.L && p.L.limp > 0) || (q.L && q.L.limp > 0) ? 0.05 : MU;       // a folded leg goes slack and slides out
    const u = Math.abs(n[2]) < 0.8 ? [0,0,1] : [1,0,0], t1 = cross(n, u), l = len(t1); for (let k = 0; k < 3; k++) t1[k] /= l; const dirs = [n, t1, cross(n, t1)];
    for (let k = 0; k < 3; k++) { row(a, p, C.at, dirs[k], 1, C.ja[k]); row(b, q, C.at, dirs[k], -1, C.jb[k]); C.sa[k].set(C.ja[k]); C.sb[k].set(C.jb[k]); a.solve(C.sa[k]); b.solve(C.sb[k]); let g = 1e-7; for (let i = 0; i < a.N; i++) g += C.ja[k][i]*C.sa[k][i]; for (let i = 0; i < b.N; i++) g += C.jb[k][i]*C.sb[k][i]; C.diag[k] = g; }
    C.hit = speed(C, 0);
  }
  a.sides.set(b, next);
}
const speed = (C, k) => { let v = 0; const x = C.a.rhs, y = C.b.rhs, j = C.ja[k], l = C.jb[k]; for (let i = 0, N = C.a.N; i < N; i++) v += j[i]*x[i]; for (let i = 0, N = C.b.N; i < N; i++) v += l[i]*y[i]; return v; };
const kick = (C, k, d) => { if (d) { C.a.kick(C.sa[k], d); C.b.kick(C.sb[k], d); } };
function relax(C) {
  const o = C.lam, n = Math.max(0, o[0]-(speed(C, 0)+C.bias)/C.diag[0]); kick(C, 0, n-o[0]); o[0] = n;
  let x = o[1]-speed(C, 1)/C.diag[1], y = o[2]-speed(C, 2)/C.diag[2]; const m = C.mu*n, g = Math.hypot(x, y); if (g > m) { x *= m/(g||1); y *= m/(g||1); } kick(C, 1, x-o[1]); kick(C, 2, y-o[2]); o[1] = x; o[2] = y;
}
// Advance a whole field by one step. A machine that touches nobody gets exactly the same answer as w.step(h).
export function stepAll(ws, h) {
  for (const w of ws) w.begin(h); used = 0;
  for (let i = 0; i < ws.length; i++) for (let j = i+1; j < ws.length; j++) meet(ws[i], ws[j], h);
  for (let r = 0; r < ROUNDS; r++) { for (const w of ws) w.relax(); for (let c = 0; c < used; c++) relax(pool[c]); }
  for (let c = 0; c < used; c++) { const C = pool[c], F = C.lam[0]/h; if (F < 1) continue; for (const P of [C.p, C.q]) if (P.L) P.L.shove += F;
    if (!C.e.on && C.hit < -2.5) C.a.clash = { p: C.at, F: -C.hit*1400 }; C.e.on = 0.25; }                // newly met, and hard: sparks and a clack
  for (const w of ws) w.finish(h); return used;
}
// Two bodies bumping: a pair of spheres each, about the size of the real chassis. Clear ext first.
function push(w, p, F) { const x = p[0]-w.p[0], y = p[1]-w.p[1], z = p[2]-w.p[2], e = w.ext; e[0] += F[0]; e[1] += F[1]; e[2] += F[2]; e[3] += y*F[2]-z*F[1]; e[4] += z*F[0]-x*F[2]; e[5] += x*F[1]-y*F[0]; }
export function bump(A, B) {
  if (Math.hypot(A.p[0]-B.p[0], A.p[1]-B.p[1]) > 4) return;
  for (const s of [.8, -.8]) for (const t of [.8, -.8]) { const p = along(A, s), q = along(B, t), n = sub(p, q), l = len(n) || 1, pen = 1.15-l; if (pen <= 0) continue; for (let k = 0; k < 3; k++) n[k] /= l; const F = Math.min(20000, Math.max(0, pen*42000 - dot(sub(A.v, B.v), n)*2600)), m = p.map((x, k) => (x+q[k])/2); push(A, m, n.map(x => x*F)); push(B, m, n.map(x => -x*F)); }
}
