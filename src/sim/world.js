// The course: a closed loop over hills, with obstacles chosen so that every gait has somewhere it is the right one.
// Pure data + maths, shared by the game and the headless checks.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x-a)/(b-a), 0, 1); return t*t*(3-2*t); };
const CTRL = [[-120,-130],[-40,-134],[50,-130],[130,-118],[172,-70],[150,-14],[92,-8],[62,30],[96,74],[160,84],[176,126],[124,150],[40,140],[-10,104],[-28,48],[-72,28],[-112,62],[-150,108],[-190,84],[-194,20],[-160,-20],[-176,-84]];
export const HALF = 8;                       // half width of the course, m
function hash(x, y) { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0)/4294967296; }
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x-i, v = y-j, a = u*u*(3-2*u), b = v*v*(3-2*v); return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b; }
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// at = fraction of the lap where the section starts; len in metres; v = suggested entry speed, m/s
export const SECTIONS = [
  { name: 'Whoops',       at: 0.115, len: 48, v: 13, kind: 'whoops' },
  { name: 'Log yard',     at: 0.265, len: 44, v: 7.5, kind: 'logs' },
  { name: 'Tabletop',     at: 0.385, len: 34, v: 15, kind: 'table' },
  { name: 'Boulder bed',  at: 0.515, len: 42, v: 6.5, kind: 'rocks' },
  { name: 'Trenches',     at: 0.655, len: 40, v: 9, kind: 'trench' },
  { name: 'Ledges',       at: 0.845, len: 40, v: 7.5, kind: 'ledges' },
];

export class World {
  constructor() {
    this.cell = 0.5; this.nx = 1000; this.ny = 840; this.x0 = -250; this.y0 = -210;
    this.buildLine(); this.buildGrid(); this.buildObstacles();
  }
  base(x, y) { return 16*noise(x/90+7.3, y/90+2.1) + 5*noise(x/34+1.7, y/34+9.2) + 1.0*noise(x/11, y/11); }
  buildLine() {
    const P = CTRL, n = P.length, raw = [];
    for (let i = 0; i < n; i++) { const [a, b, c, d] = [P[(i+n-1)%n], P[i], P[(i+1)%n], P[(i+2)%n]];
      for (let k = 0; k < 60; k++) { const t = k/60, f = q => 0.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t*t*t); raw.push([f(0), f(1)]); } }
    const cum = [0]; for (let i = 1; i <= raw.length; i++) { const p = raw[i-1], q = raw[i%raw.length]; cum.push(cum[i-1] + Math.hypot(q[0]-p[0], q[1]-p[1])); }
    const L = cum[raw.length], N = this.N = Math.round(L); this.length = N; this.line = []; let j = 0;
    for (let i = 0; i < N; i++) { const s = i*L/N; while (cum[j+1] < s) j++; const t = (s-cum[j])/(cum[j+1]-cum[j]), p = raw[j], q = raw[(j+1)%raw.length]; this.line.push({ x: p[0]+(q[0]-p[0])*t, y: p[1]+(q[1]-p[1])*t }); }
    const l = this.line, at = i => l[((i%N)+N)%N];
    for (let i = 0; i < N; i++) { const a = at(i-2), b = at(i+2), d = Math.hypot(b.x-a.x, b.y-a.y); l[i].tx = (b.x-a.x)/d; l[i].ty = (b.y-a.y)/d; l[i].h0 = this.base(l[i].x, l[i].y); }
    for (let i = 0; i < N; i++) { const a = at(i-4), b = at(i+4); let d = Math.atan2(b.ty, b.tx)-Math.atan2(a.ty, a.tx); d -= 2*Math.PI*Math.round(d/(2*Math.PI)); l[i].k = d/8; let h = 0, w = 0; for (let q = -22; q <= 22; q++) { const g = Math.exp(-q*q/200); h += at(i+q).h0*g; w += g; } l[i].h = h/w; }
    this.sections = SECTIONS.map(s => ({ ...s, s0: Math.round(s.at*N) }));
  }
  at(s) { const N = this.N; return this.line[((Math.round(s)%N)+N)%N]; }
  sectionAt(s, pad = 0) { const N = this.N; for (const c of this.sections) { const d = ((s - c.s0 + pad)%N+N)%N; if (d < c.len + pad) return c; } return null; }
  bump(s, lat) {                              // ground-shape features on the course
    const c = this.sectionAt(s); if (!c) return 0; const u = s - c.s0, edge = smooth(0, 5, u)*smooth(c.len, c.len-5, u)*(1 - smooth(HALF-1, HALF+3, Math.abs(lat)));
    if (c.kind === 'whoops') return 0.21*(1-Math.cos(2*Math.PI*u/8))*edge;
    if (c.kind === 'table') return 1.7*smooth(0, 11, u)*smooth(c.len, c.len-15, u)*(1 - smooth(HALF-1, HALF+3, Math.abs(lat)));
    if (c.kind === 'trench') { let d = 0; for (const t of [9, 20, 31]) d = Math.min(d, -0.7*smooth(1.15, 0.6, Math.abs(u-t))); return d*(1 - smooth(HALF, HALF+2, Math.abs(lat))); }
    if (c.kind === 'ledges') { const up = 0.32*(smooth(7.6,8,u)+smooth(12.6,13,u)+smooth(17.6,18,u)); return up*smooth(38, 24, u)*(1 - smooth(HALF, HALF+3, Math.abs(lat))); }
    return 0;
  }
  buildGrid() {
    const { nx, ny, cell, x0, y0, N } = this, D = new Float32Array(nx*ny).fill(1e9), S = this.S = new Float32Array(nx*ny).fill(-1), LAT = this.LAT = new Float32Array(nx*ny).fill(99);
    const r = 27, rc = Math.ceil(r/cell);
    for (let i = 0; i < N; i++) { const p = this.line[i], ci = Math.round((p.x-x0)/cell), cj = Math.round((p.y-y0)/cell);
      for (let b = Math.max(0, cj-rc); b <= Math.min(ny-1, cj+rc); b++) for (let a = Math.max(0, ci-rc); a <= Math.min(nx-1, ci+rc); a++) { const dx = x0+a*cell-p.x, dy = y0+b*cell-p.y, d = dx*dx+dy*dy, q = b*nx+a; if (d < D[q]) { D[q] = d; S[q] = (i + clamp(dx*p.tx+dy*p.ty, -0.6, 0.6) + N)%N; LAT[q] = -dx*p.ty+dy*p.tx; } } }
    const H = this.H = new Float32Array(nx*ny);
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const q = b*nx+a, x = x0+a*cell, y = y0+b*cell, B = this.base(x, y), l = Math.abs(LAT[q]);
      if (S[q] < 0) { H[q] = B + 0.25*noise(x/2.5, y/2.5); continue; }
      const s = S[q], i = Math.floor(s), t = s-i, p = this.at(i), n = this.at(i+1), w = smooth(HALF, 25, l);
      const bank = clamp(-(p.k*(1-t)+n.k*t)*LAT[q]*2.2, -0.9, 0.9)*(1 - smooth(HALF, 16, l));
      H[q] = (p.h*(1-t)+n.h*t + bank + this.bump(s, LAT[q]) + 0.07*noise(x/1.6, y/1.6))*(1-w) + (B + 0.25*noise(x/2.5, y/2.5))*w + 0.55*smooth(HALF, HALF+2.5, l)*smooth(HALF+7, HALF+3, l); }
  }
  buildObstacles() {
    this.logs = []; this.rocks = []; this.bucket = new Map(); const R = rng(41);
    const put = (o, x, y, r) => { for (let i = Math.floor((x-r)/4); i <= Math.floor((x+r)/4); i++) for (let j = Math.floor((y-r)/4); j <= Math.floor((y+r)/4); j++) { const k = i*1000+j; if (!this.bucket.has(k)) this.bucket.set(k, []); const l = this.bucket.get(k); if (!l.includes(o)) l.push(o); } };
    const pos = (s, lat) => { const p = this.at(s); return [p.x - p.ty*lat, p.y + p.tx*lat, p]; };
    for (const c of this.sections) {
      if (c.kind === 'logs') for (let i = 0; i < 7; i++) { const s = c.s0 + 4 + i*6, sk = (R()-0.5)*1.6, [ax, ay] = pos(s-sk, -HALF+0.6), [bx, by] = pos(s+sk, HALF-0.6), r = 0.15+0.05*R(); const L = { ax, ay, bx, by, r, za: this.ground(ax, ay)+r*0.4, zb: this.ground(bx, by)+r*0.4 }; this.logs.push(L); for (let t = 0; t <= 1; t += 0.1) put(L, ax+(bx-ax)*t, ay+(by-ay)*t, 2); }
      if (c.kind === 'rocks') for (let i = 0; i < 85; i++) { const [x, y] = pos(c.s0 + R()*c.len, (R()*2-1)*(HALF-0.4)), r = 0.3+0.35*R(); const K = { x, y, r, z: this.ground(x, y) - r*(0.42+0.1*R()), a: R()*6 }; this.rocks.push(K); put(K, x, y, r); }
    }
  }
  ground(x, y) {
    const u = clamp((x-this.x0)/this.cell, 0, this.nx-1.001), v = clamp((y-this.y0)/this.cell, 0, this.ny-1.001), i = u|0, j = v|0, a = u-i, b = v-j, q = j*this.nx+i, H = this.H;
    return (H[q]*(1-a)+H[q+1]*a)*(1-b)+(H[q+this.nx]*(1-a)+H[q+this.nx+1]*a)*b;
  }
  height(x, y) {
    let z = this.ground(x, y); const l = this.bucket.get(Math.floor(x/4)*1000+Math.floor(y/4)); if (!l) return z;
    for (const o of l) {
      if (o.ax === undefined) { const d = o.r*o.r-(x-o.x)**2-(y-o.y)**2; if (d > 0) z = Math.max(z, o.z+Math.sqrt(d)); continue; }
      const dx = o.bx-o.ax, dy = o.by-o.ay, L2 = dx*dx+dy*dy, t = ((x-o.ax)*dx+(y-o.ay)*dy)/L2; if (t < 0 || t > 1) continue;
      const e = (x-o.ax-dx*t)**2+(y-o.ay-dy*t)**2, d = o.r*o.r-e; if (d > 0) z = Math.max(z, o.za+(o.zb-o.za)*t+Math.sqrt(d));
    }
    return z;
  }
  normal(x, y, o) { const e = 0.09, gx = (this.height(x+e, y)-this.height(x-e, y))/(2*e), gy = (this.height(x, y+e)-this.height(x, y-e))/(2*e), l = 1/Math.hypot(gx, gy, 1); o[0] = -gx*l; o[1] = -gy*l; o[2] = l; return o; }
  locate(x, y) { const i = clamp(Math.round((x-this.x0)/this.cell), 0, this.nx-1), j = clamp(Math.round((y-this.y0)/this.cell), 0, this.ny-1), q = j*this.nx+i; return { s: this.S[q], lat: this.LAT[q] }; }
  mu(x, y) { return Math.abs(this.locate(x, y).lat) < HALF+0.5 ? 1.4 : 1.0; }
}
