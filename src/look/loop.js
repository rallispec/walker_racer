// The race course: raw bayou. No road, only a route: mud, ravines, boulders, a loose spoil hill, log jams and a ford, between the start clearing and back. Water surface is z = 0. No graphics.
// Heights are what you see; soft() is how much of the top is not solid.
import { rng } from '../sim/world.js';
const cl = (x, a, b) => x < a ? a : x > b ? b : x; export const smooth = (a, b, x) => { const t = cl((x-a)/(b-a), 0, 1); return t*t*(3-2*t); };
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0)/4294967296; };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x-i, v = y-j, a = u*u*(3-2*u), b = v*v*(3-2*v); return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b; };
export const OPEN = [325, 400];                                               // x where the trees give way to the flats
const CTRL = [[-30,2],[25,0],[80,8],[130,0],[180,-12],[230,-6],[272,8],[300,34],[330,22],[336,-18],[366,-40],[396,-12],[432,8],[480,-10],[540,-24],[590,2],[600,50],[570,84],[528,86],[500,110],[506,146],[476,166],[446,142],[410,136],[372,152],[330,150],[290,166],[240,176],[190,160],[140,150],[90,166],[35,172],[-20,152],[-58,112],[-66,62],[-62,22]];
// the sections, by the point where each starts. w = half width, z = height of the ground, rough = how uneven, v = a sensible speed in m/s (rivals use it), d = depth of soft ground
export const SECTIONS = [
  { name: 'Pumphouse clearing', at: [-30,2],  w: 10,  z: .35, rough: .5,  v: 40 },
  { name: 'Stump field',        at: [58,5],   w: 13,  z: .45, rough: .8,  v: 20, kind: 'stumps' },
  { name: 'Black Mud',          at: [140,-2], w: 9,   z: .10, rough: .25, v: 40, kind: 'mud', d: .46 },
  { name: 'First ravine',       at: [205,-10],w: 9,   z: 1.7, rough: .45, v: 21, kind: 'ravine' },
  { name: 'The Narrows',        at: [272,8],  w: 5.8, z: .5,  rough: .6,  v: 19, kind: 'narrows' },
  { name: 'Tide flats',         at: [414,0],  w: 15,  z: .16, rough: .35, v: 60, kind: 'flats' },
  { name: 'Boulder bar',        at: [594,20], w: 12,  z: .5,  rough: .7,  v: 15, kind: 'rocks' },
  { name: 'Spoil hill',         at: [545,86], w: 8,   z: 4,   rough: .7,  v: 40, kind: 'loose', d: .13 },
  { name: 'The Spine',          at: [502,140],w: 5.8, z: 9,   rough: .45, v: 16, kind: 'ridge' },
  { name: 'The Slide',          at: [440,140],w: 8,   z: 6,   rough: .7,  v: 15, kind: 'loose', d: .15 },
  { name: 'Log jam',            at: [350,151],w: 9,   z: .7,  rough: .5,  v: 14, kind: 'logs' },
  { name: 'The ford',           at: [272,170],w: 11,  z: -.22,rough: .4,  v: 40, kind: 'ford', d: .2 },
  { name: 'Cypress sweep',      at: [165,154],w: 12,  z: .4,  rough: .8,  v: 40, kind: 'trees' },
  { name: 'Washout',            at: [60,170], w: 8,   z: 1.6, rough: .6,  v: 21, kind: 'ravine' },
  { name: 'Root cellar',        at: [-30,144],w: 7.5, z: .4,  rough: .8,  v: 19, kind: 'roots', d: .2 },
];
export const DECK = { half: 0, z: -9 };
export class Loop {
  constructor() {
    this.cell = .5; this.x0 = -180; this.y0 = -150; this.nx = 1800; this.ny = 960; this.line_(); this.near_(); this.decks = []; this.logs = []; this.rocks = []; this.posts = []; this.jumps = []; this.bucket = new Map();
    this.sections = SECTIONS.map(c => ({ ...c, s0: Math.round(this.locate(...c.at).s) })); this.sections[0].s0 = 0; const n = this.sections.length; this.sections.forEach((c, i) => { c.len = (i < n-1 ? this.sections[i+1].s0 : this.N)-c.s0; });
    this.profile_(); this.ground_(); this.scatter_();
  }
  line_() {
    const P = CTRL, n = P.length, raw = []; for (let i = 0; i < n; i++) { const [a, b, c, d] = [P[(i+n-1)%n], P[i], P[(i+1)%n], P[(i+2)%n]]; for (let k = 0; k < 60; k++) { const t = k/60, t2 = t*t, t3 = t2*t, f = q => (-t3+3*t2-3*t+1)/6*a[q]+(3*t3-6*t2+4)/6*b[q]+(-3*t3+3*t2+3*t+1)/6*c[q]+t3/6*d[q]; raw.push([f(0), f(1)]); } }
    const cum = [0]; for (let i = 1; i <= raw.length; i++) { const p = raw[i-1], q = raw[i%raw.length]; cum.push(cum[i-1]+Math.hypot(q[0]-p[0], q[1]-p[1])); } const L = cum[raw.length], N = this.N = Math.round(L); this.line = []; let j = 0;
    for (let i = 0; i < N; i++) { const s = i*L/N; while (cum[j+1] < s) j++; const t = (s-cum[j])/(cum[j+1]-cum[j]), p = raw[j], q = raw[(j+1)%raw.length]; this.line.push({ x: p[0]+(q[0]-p[0])*t, y: p[1]+(q[1]-p[1])*t }); }
    const l = this.line, at = i => l[((i%N)+N)%N]; for (let i = 0; i < N; i++) { const a = at(i-2), b = at(i+2), d = Math.hypot(b.x-a.x, b.y-a.y); l[i].tx = (b.x-a.x)/d; l[i].ty = (b.y-a.y)/d; l[i].f = smooth(OPEN[0], OPEN[1], l[i].x); }
    for (let i = 0; i < N; i++) { const a = at(i-4), b = at(i+4); let d = Math.atan2(b.ty, b.tx)-Math.atan2(a.ty, a.tx); d -= 2*Math.PI*Math.round(d/(2*Math.PI)); l[i].k = d/8; }
  }
  near_() { const c = this.cc = 4, w = this.cw = Math.ceil(this.nx*this.cell/c)+1, h = this.ch = Math.ceil(this.ny*this.cell/c)+1, D = this.cd = new Float32Array(w*h).fill(1e9), S = this.cs = new Int16Array(w*h).fill(-1), r = 30;
    this.line.forEach((p, i) => { const ci = Math.round((p.x-this.x0)/c), cj = Math.round((p.y-this.y0)/c); for (let b = Math.max(0, cj-r); b <= Math.min(h-1, cj+r); b++) for (let a = Math.max(0, ci-r); a <= Math.min(w-1, ci+r); a++) { const d = (this.x0+a*c-p.x)**2+(this.y0+b*c-p.y)**2, q = b*w+a; if (d < D[q]) { D[q] = d; S[q] = i; } } }); }
  // section values blended along the course: width, height, roughness. Then a smooth field of heights for the land around it
  profile_() { const N = this.N, C = this.sections, l = this.line, raw = l.map((_, i) => this.sectionAt(i)); const blur = (get, r) => { let v = raw.map(get); for (let k = 0; k < 2; k++) { const o = new Array(N); let q = 0; for (let i = -r; i <= r; i++) q += v[(i+N)%N]; for (let i = 0; i < N; i++) { o[i] = q/(2*r+1); q += v[(i+r+1)%N]-v[(i-r+N)%N]; } v = o; } return v; };
    const W = blur(c => c.w, 5), Z = blur(c => c.z, 12), Q = blur(c => c.rough, 5); l.forEach((p, i) => { p.hw = W[i]; p.z = Z[i]; p.r = Q[i]; });
    const w = this.cw, h = this.ch, F = this.land = new Float32Array(w*h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = this.x0+i*this.cc, y = this.y0+j*this.cc; let a = 0, b = 0; for (let k = 0; k < N; k += 5) { const p = l[k], d = (x-p.x)**2+(y-p.y)**2+9, g = 1/(d*d); a += g*p.z; b += g; } F[j*w+i] = a/b; } }
  landAt(x, y) { const u = cl((x-this.x0)/this.cc, 0, this.cw-1.001), v = cl((y-this.y0)/this.cc, 0, this.ch-1.001), i = u|0, j = v|0, a = u-i, b = v-j, q = j*this.cw+i, F = this.land, w = this.cw; return (F[q]*(1-a)+F[q+1]*a)*(1-b)+(F[q+w]*(1-a)+F[q+w+1]*a)*b; }
  at(s) { const N = this.N; return this.line[((Math.round(s)%N)+N)%N]; }
  mix(s, k) { const i = Math.floor(s), t = s-i; return this.at(i)[k]*(1-t)+this.at(i+1)[k]*t; }
  pos(s, lat) { const p = this.at(s), d = s-Math.round(s); return [p.x+p.tx*d-p.ty*lat, p.y+p.ty*d+p.tx*lat]; }
  half(s) { return this.at(s).hw; }
  open(s) { return this.at(s).f; }
  openAt(x) { return smooth(OPEN[0], OPEN[1], x); }
  gap(a, b) { const N = this.N, d = a-b; return d-N*Math.round(d/N); }
  sectionAt(s) { const N = this.N, C = this.sections; s = ((s%N)+N)%N; for (let i = C.length-1; i >= 0; i--) if (s >= C[i].s0) return C[i]; return C[0]; }
  locate(x, y) { const i = cl(Math.round((x-this.x0)/this.cc), 0, this.cw-1), j = cl(Math.round((y-this.y0)/this.cc), 0, this.ch-1); let s = this.cs[j*this.cw+i]; if (s < 0) return { s: -1, lat: 150 };
    let p = this.at(s); const D = Math.hypot(x-p.x, y-p.y); if (D > 26) return { s, lat: D*Math.sign(-(x-p.x)*p.ty+(y-p.y)*p.tx || 1) };
    for (let k = 0; k < 4; k++) { p = this.at(s); s = Math.round(s)+cl((x-p.x)*p.tx+(y-p.y)*p.ty, -4, 4); } p = this.at(s); return { s: ((s%this.N)+this.N)%this.N, lat: -(x-p.x)*p.ty+(y-p.y)*p.tx }; }
  nearest(x, y) { return this.locate(x, y); }
  onDeck() { return null; }
  deck() { return -9; }
  // a ravine across the course: how far below the ground, at u metres past its near lip. One side has slumped into a ramp you can walk
  cut(c, s, lat) { const u = this.gap(s, c.rs), L = lat*c.side, slump = smooth(c.wd-5.2, c.wd-2.4, L)*smooth(c.wd+7, c.wd+3, L), n = 1+9*slump, f = 3.4+5.4*slump; if (u < -n || u > c.gap+f) return 0; return c.deep*(1-.25*slump)*smooth(-n, .25, u)*smooth(c.gap+f, c.gap, u)*smooth(34, 22, Math.abs(lat)); }
  // height of the land, how deep the soft top is, and what it is made of
  shape(x, y, out) {
    const { s, lat } = this.locate(x, y), l = Math.abs(lat), f = this.openAt(x), n1 = noise(x/17+3, y/17+8), n2 = noise(x/6+31, y/6), n3 = noise(x/2.1+5, y/2.1), n4 = noise(x/23+9, y/23+4), land = this.landAt(x, y); out[0] = 0; out[1] = 1.25;
    let swamp = -.62+1.75*Math.max(0, noise(x/13+50, y/13+20)-.5)+.3*(n2-.5)+.4*smooth(30, 80, l)*n1; const bars = .20*Math.sin(x/19+2.2*n1)+.22*(n1-.5), flats = .10+bars+.5*smooth(.30, .52, n4)-.42*smooth(.42, .25, n4)+.06*(n3-.5); let off = swamp*(1-f)+flats*f;
    if (s < 0) return off; const c = this.sectionAt(s), hw = this.mix(s, 'hw')+(n2-.5)*2.4+(noise(x/11+90, y/11+33)-.42)*(c.kind === 'ridge' ? 1.5 : 7), z = this.mix(s, 'z'), r = this.mix(s, 'r');
    // hills stand up out of the swamp, and fall away over some distance
    const high = Math.max(0, land-.9); off += high*smooth(hw+6+high*2.3, hw-1, l)*1.02; off += .45*smooth(hw+4.5, hw+1, l)*smooth(hw-2, hw+1, l)*(n2-.2);
    let on = z+r*(1.15*(noise(x/9.5+70, y/9.5)-.5)+.52*(n2-.5)+.30*(n3-.5));
    if (l < 24) for (const g of this.gullies) { const u = this.gap(s, g.s)-lat*g.skew-(n2-.5)*5; if (u > -3 && u < 3) on -= g.d*Math.exp(-u*u/(g.w*g.w))*(.55+.9*n1); }          // washed out by the rain
    if (c.kind === 'flats') on += bars*.8+.10*(1-Math.cos(this.gap(s, c.s0+70)*.72))*smooth(60, 72, s-c.s0)*smooth(135, 120, s-c.s0);
    if (c.kind === 'ford') on += .5*Math.max(0, noise(x/4.5, y/4.5+9)-.62)*2.2;
    const w = smooth(hw-1.2, hw+3, l); let h = on+(off-on)*w; for (const q of this.jumps) h -= this.cut(q, s, lat);
    // soft and loose ground
    const u = s-c.s0, ends = smooth(0, 10, u)*smooth(c.len, c.len-10, u); if (c.kind === 'mud') { const ledge = smooth(hw-3.6, hw-2.2, lat)*smooth(hw+1.5, hw-.4, lat), isl = smooth(.63, .72, noise(x/5+3, y/5+40)); const d = c.d*ends*(1-Math.max(ledge, isl))*smooth(hw+1.5, hw-1, l); h += (-.03+.13*n3-h)*smooth(0, .25, d)*.92+.16*ledge*ends; out[0] = d; out[1] = d > .05 ? .55 : 1.1; }
    else if (c.kind === 'loose') { out[0] = c.d*ends*(.55+.9*n2); out[1] = 1.25-.45*ends; } else if (c.kind === 'ford') { out[0] = c.d*ends*smooth(.10, -.10, h); out[1] = .95; } else if (c.kind === 'flats') { out[0] = .16*smooth(.56, .72, noise(x/15+80, y/15+7))*ends; out[1] = 1.2; } else if (c.kind === 'roots') { const p = smooth(.56, .66, noise(x/6+15, y/6+33))*ends; out[0] = c.d*p; out[1] = 1.2-.5*p; h -= .12*p; }
    if (l > hw+1 && z < 2) { const g = smooth(hw+1, hw+4, l)*smooth(.05, -.15, h); out[0] = Math.max(out[0], .34*g); if (g > .3) out[1] = .6; }        // off the route it is bog
    const e = Math.min(x-this.x0, this.x0+this.nx*this.cell-x, y-this.y0, this.y0+this.ny*this.cell-y); return h+(-1.4-h)*smooth(16, 1, e);
  }
  ground_() { this.gullies = []; { const R = rng(61); for (const c of this.sections) if (!['mud', 'ravine', 'narrows', 'flats', 'rocks', 'ridge', 'ford', 'logs'].includes(c.kind)) for (let s = c.s0+16; s < c.s0+c.len-8; s += 13+R()*13) if (s > 34) this.gullies.push({ s, w: .7+.7*R(), d: .2+.26*R(), skew: (R()-.5)*1.3 }); }
    const { nx, ny, cell, x0, y0 } = this, H = this.H = new Float32Array(nx*ny), D = this.SD = new Float32Array(nx*ny), M = this.MU = new Uint8Array(nx*ny).fill(125), K = 8, o = [0, 0];
    for (const c of this.sections) if (c.kind === 'ravine') { const s = c.s0+c.len*.52; this.jumps.push({ rs: s, gap: c.name === 'Washout' ? 4.6 : 5.2, deep: 1.8, side: c.name === 'Washout' ? -1 : 1, wd: this.half(s) }); } else if (c.kind === 'ridge') this.jumps.push({ rs: c.s0+c.len*.74, gap: 2.8, deep: 2, side: 1, wd: this.half(c.s0+c.len*.74) });
    for (let bj = 0; bj < ny; bj += K) for (let bi = 0; bi < nx; bi += K) { const mx = x0+(bi+K/2)*cell, my = y0+(bj+K/2)*cell, near = Math.abs(this.locate(mx, my).lat) < 42; const j1 = Math.min(ny, bj+K), i1 = Math.min(nx, bi+K);
      if (near) { for (let j = bj; j < j1; j++) for (let i = bi; i < i1; i++) { const q = j*nx+i; H[q] = this.shape(x0+i*cell, y0+j*cell, o); D[q] = o[0]; M[q] = o[1]*100; } }
      else { const c = [[0,0],[1,0],[0,1],[1,1]].map(([a, b]) => this.shape(x0+(bi+a*K)*cell, y0+(bj+b*K)*cell, o)); for (let j = bj; j < j1; j++) for (let i = bi; i < i1; i++) { const a = (i-bi)/K, b = (j-bj)/K; H[j*nx+i] = (c[0]*(1-a)+c[1]*a)*(1-b)+(c[2]*(1-a)+c[3]*a)*b; } } } }
  // everything lying about: boulders, logs, stumps, standing trees. Always leaves a way through
  scatter_() {
    const way = s => this.half(s)*.5*Math.sin(s/13), R = rng(29), rock = (s, l, r, h) => { if (h > .62 && Math.abs(l-way(s)) < r+3.7) return; const [x, y] = this.pos(s, l), k = { x, y, r, h, z: this.ground(x, y)-h*.12, a: R()*6.3, solid: h > .62 }; for (const q of this.rocks) if ((q.x-x)**2+(q.y-y)**2 < (q.r+r)**2*.5) return; this.rocks.push(k); this.drop(k, x, y, r); if (k.solid) this.posts.push([x, y, 'rock', r*.72]); }, post = (s, l, r, kind, gap = 5.4) => { if (gap > 4 && Math.abs(l-way(s)) < 3.2) return false; const [x, y] = this.pos(s, l); for (const q of this.posts) if (Math.hypot(q[0]-x, q[1]-y) < gap) return false; this.posts.push([x, y, kind, r]); return true; };
    for (const c of this.sections) { const S = () => c.s0+6+R()*(c.len-12), W = s => this.half(s);
      if (c.kind === 'stumps') { for (let i = 0; i < 90 && this.posts.length < 20; i++) { const s = S(), l = (R()*2-1)*(W(s)-.5); post(s, l, R() < .45 ? .55 : .42, R() < .45 ? 'tree' : 'stump', 6); } for (let i = 0; i < 5; i++) this.log(S(), (R()-.5)*14, .5+R()*2, 4+R()*4, .16+.08*R(), R); }
      if (c.kind === 'narrows') { for (let s = c.s0+8; s < c.s0+c.len-6; s += 5) for (const y of [1, -1]) if (R() < .8) post(s+R()*2, y*(W(s)+1.5+R()*1.4), .5, 'tree', 3); for (const u of [.3, .55, .8]) this.across(c.s0+c.len*u, R, .10, .14); }
      if (c.kind === 'flats') { for (let i = 0; i < 16; i++) { const s = S(), l = (R()*2-1)*W(s); rock(s, l, .5+.5*R(), .35+.5*R()); } }
      if (c.kind === 'rocks') { for (let i = 0; i < 170; i++) { const s = S(), l = (R()*2-1)*(W(s)+1.5), big = R() < .15; rock(s, l, big ? 1.0+.8*R() : .35+.45*R(), big ? 1.0+.9*R() : .10+.20*R()); } }
      if (c.kind === 'loose') for (let i = 0; i < 34; i++) { const s = S(), big = R() < .3 && s > c.s0+32, l = big ? (R() < .5 ? -1 : 1)*(W(s)*(.55+.6*R())) : (R()*2-1)*(W(s)+2); rock(s, l, big ? .8+.9*R() : .25+.4*R(), big ? .8+1.1*R() : .10+.22*R()); }
      if (c.kind === 'logs') { for (let s = c.s0+10; s < c.s0+c.len-8; s += 8+R()*4) { const y = R() < .5 ? 1 : -1, l = W(s)*2-3-R()*3; this.log(s, y*(W(s)-l/2+1), Math.PI/2+(R()-.5)*.5, l, .13+.11*R(), R); if (R() < .5) this.log(s+1.2, -y*(W(s)-1.5), Math.PI/2+(R()-.5)*1.3, 5, .11+.09*R(), R); } }
      if (c.kind === 'ford') for (let i = 0; i < 26; i++) { const s = S(), l = (R()*2-1)*W(s); rock(s, l, .5+.6*R(), .3+.3*R()); }
      if (c.kind === 'trees') { for (let i = 0; i < 70; i++) { const s = S(), l = (R()*2-1)*W(s); post(s, l, .5, 'tree', 9); } for (let i = 0; i < 4; i++) this.log(S(), (R()-.5)*16, R()*3, 5+R()*4, .17+.08*R(), R); }
      if (c.kind === 'roots') for (let s = c.s0+8; s < c.s0+c.len-14; s += 5+R()*4) this.across(s, R, .09, .16);
      if (c.kind === 'ravine') for (let i = 0; i < 10; i++) { const s = S(), l = (R()*2-1)*W(s); if (Math.abs(this.gap(s, c.s0+c.len*.52)-3) > 16) rock(s, l, .3+.3*R(), .16+.16*R()); }
    }
    // whole fallen trees, too big to step over: jump them or go round the open end
    this.giants = []; for (const [nm, t, y, len] of [['Stump field', .86, 1, 13], ['Cypress sweep', .4, -1, 14], ['Cypress sweep', .84, 1, 13], ['Root cellar', .42, 1, 9]]) { const c = this.sections.find(q => q.name === nm), s = Math.round(c.s0+c.len*t), W = this.half(s), l = y*(W+3-len/2), n = this.logs.length; this.log(s, l, Math.PI/2+(R()-.5)*.25, len, .44, R); const g = this.logs[n]; g.kind = 'giant'; this.giants.push(g); this.posts = this.posts.filter(q => Math.abs(this.gap(this.locate(q[0], q[1]).s, s)) > 7); }
    // posts by distance along the course, so rivals can look ahead cheaply
    this.ahead = Array.from({ length: Math.ceil(this.N/10)+1 }, () => []); for (const q of this.posts) { const o = this.locate(q[0], q[1]); if (o.s >= 0 && Math.abs(o.lat) < 24) this.ahead[Math.floor(o.s/10)].push({ s: o.s, lat: o.lat, r: q[3] }); } for (const g of this.giants) for (let i = 0; i <= 8; i++) { const o = this.locate(g.ax+(g.bx-g.ax)*i/8, g.ay+(g.by-g.ay)*i/8); this.ahead[Math.floor(o.s/10)].push({ s: o.s, lat: o.lat, r: .5 }); }
  }
  seg(a, b, r, kind) { const g = { ax: a[0], ay: a[1], bx: b[0], by: b[1], r, za: this.ground(...a)+r*(kind === 'root' ? .15 : .45), zb: this.ground(...b)+r*(kind === 'root' ? .15 : .45), kind }; this.logs.push(g); this.put(g); }
  log(s, lat, turn, len, r, R) { const p = this.at(s), h = Math.atan2(p.ty, p.tx)+turn, [x, y] = this.pos(s, lat), c = Math.cos(h)*len/2, d = Math.sin(h)*len/2; this.seg([x-c, y-d], [x+c, y+d], r, 'log'); }
  across(s, R, r0, r1) { const sk = (R()-.5)*4, hw = this.half(s)+2, a = this.pos(s-sk, -hw), b = this.pos(s+sk, hw), r = r0+(r1-r0)*R(), n = 8; let pa = a; for (let i = 1; i <= n; i++) { const t = i/n, j = i < n ? (R()-.5)*.7 : 0, pb = [a[0]+(b[0]-a[0])*t+j, a[1]+(b[1]-a[1])*t+j*.4]; this.seg(pa, pb, r, 'root'); pa = pb; } }
  drop(o, x, y, r) { for (let i = Math.floor((x-r)/4); i <= Math.floor((x+r)/4); i++) for (let j = Math.floor((y-r)/4); j <= Math.floor((y+r)/4); j++) { const k = i*1000+j; if (!this.bucket.has(k)) this.bucket.set(k, []); this.bucket.get(k).push(o); } }
  put(l) { const n = Math.ceil(Math.hypot(l.bx-l.ax, l.by-l.ay)/2)+1, k = new Set(); for (let i = 0; i <= n; i++) for (const dx of [-1, 1]) for (const dy of [-1, 1]) k.add(Math.floor((l.ax+(l.bx-l.ax)*i/n+dx*l.r)/4)*1000+Math.floor((l.ay+(l.by-l.ay)*i/n+dy*l.r)/4)); for (const q of k) { if (!this.bucket.has(q)) this.bucket.set(q, []); this.bucket.get(q).push(l); } }
  cellAt(A, x, y) { const u = cl((x-this.x0)/this.cell, 0, this.nx-1.001), v = cl((y-this.y0)/this.cell, 0, this.ny-1.001), i = u|0, j = v|0, a = u-i, b = v-j, q = j*this.nx+i; return (A[q]*(1-a)+A[q+1]*a)*(1-b)+(A[q+this.nx]*(1-a)+A[q+this.nx+1]*a)*b; }
  ground(x, y) { return this.cellAt(this.H, x, y); }
  over(x, y) { const l = this.bucket.get(Math.floor(x/4)*1000+Math.floor(y/4)); let z = -99, hit = null; if (l) for (const o of l) { if (o.ax === undefined) { const e = ((x-o.x)**2+(y-o.y)**2)/(o.r*o.r); if (e < 1) { const q = o.z+o.h*1.12*Math.sqrt(1-e); if (q > z) { z = q; hit = o; } } continue; }
    const dx = o.bx-o.ax, dy = o.by-o.ay, t = ((x-o.ax)*dx+(y-o.ay)*dy)/(dx*dx+dy*dy); if (t < 0 || t > 1) continue; const e = (x-o.ax-dx*t)**2+(y-o.ay-dy*t)**2, d = o.r*o.r-e; if (d > 0) { const q = o.za+(o.zb-o.za)*t+Math.sqrt(d); if (q > z) { z = q; hit = o; } } } this.hit = hit; return z; }
  height(x, y) { const g = this.ground(x, y), o = this.over(x, y); if (o > g) return o; this.hit = null; return g; }
  soft(x, y) { const d = this.cellAt(this.SD, x, y); return d > .01 && this.over(x, y) <= this.ground(x, y) ? d : 0; }
  mu(x, y) { if (this.over(x, y) > this.ground(x, y)) return 1.1; const i = cl(Math.round((x-this.x0)/this.cell), 0, this.nx-1), j = cl(Math.round((y-this.y0)/this.cell), 0, this.ny-1); return this.MU[j*this.nx+i]/100; }
  stuff(x, y) { const g = this.ground(x, y); if (this.over(x, y) > g) return this.hit.ax === undefined ? 'rock' : 'wood'; if (g < .02) return 'water'; const d = this.cellAt(this.SD, x, y); const k = this.sectionAt(Math.max(0, this.locate(x, y).s)).kind; return k === 'loose' ? 'gravel' : d > .06 ? 'mud' : 'earth'; }
  normal(x, y, o) { const e = .09, gx = (this.height(x+e, y)-this.height(x-e, y))/(2*e), gy = (this.height(x, y+e)-this.height(x, y-e))/(2*e), l = 1/Math.hypot(gx, gy, 1); o[0] = -gx*l; o[1] = -gy*l; o[2] = l; return o; }
  rail(x, y, vx, vy, F) { F[0] = F[1] = 0; return 0; }
}
