// Stand-ins, made in code, for the optional swamp art (see ART.md): textures, trees, water plants, sticks and stones.
// art.js falls back to these one file at a time, so the race runs from a plain checkout. Models are z up with the base at 0.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../sim/world.js';

const TAU = Math.PI*2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), Z = new T.Vector3(0, 0, 1);

// ---- textures ----

// Noise that repeats exactly after px by py cells, so the textures tile.
function tileNoise(seed, px, py) {
  const R = rng(seed), g = Float32Array.from({ length: px*py }, () => R());
  return (u, v) => {
    const x = u*px, y = v*py, i = Math.floor(x), j = Math.floor(y);
    let f = x-i, k = y-j; f = f*f*(3-2*f); k = k*k*(3-2*k);
    const at = (a, b) => g[((b%py+py)%py)*px+(a%px+px)%px];
    return (at(i, j)*(1-f)+at(i+1, j)*f)*(1-k)+(at(i, j+1)*(1-f)+at(i+1, j+1)*f)*k;
  };
}
function layers(seed, px, py, octaves, fade = .5) {
  const l = Array.from({ length: octaves }, (_, i) => tileNoise(seed+i*17, px<<i, py<<i));
  return (u, v) => { let s = 0, w = 1, all = 0; for (const n of l) { s += n(u, v)*w; all += w; w *= fade; } return s/all; };
}
function heights(n, f) {
  const h = new Float32Array(n*n); let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = h[y*n+x] = f(x/n, y/n); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < h.length; i++) h[i] = (h[i]-lo)/(hi-lo);
  return h;
}
function paint(n, f) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), d = g.createImageData(n, n);
  for (let i = 0; i < n*n; i++) { const p = f(i); d.data[i*4] = p[0]; d.data[i*4+1] = p[1]; d.data[i*4+2] = p[2]; d.data[i*4+3] = 255; }
  g.putImageData(d, 0, 0); return c;
}
function bumps(h, n, strength) {
  return paint(n, i => {
    const x = i%n, y = i/n|0, at = (a, b) => h[((b+n)%n)*n+(a+n)%n];
    const dx = (at(x-1, y)-at(x+1, y))*strength, dy = (at(x, y-1)-at(x, y+1))*strength, l = Math.hypot(dx, dy, 1);
    return [127.5+127.5*dx/l, 127.5+127.5*dy/l, 127.5+127.5/l];
  });
}
const once = f => { let v; return () => v ??= f(); }, N = 512;
const barkH = once(() => {                                  // wandering ridges, broken into plates by cracks across them, with a rough grain
  const warp = layers(5, 5, 8, 4), ridge = layers(11, 14, 5, 2), crack = layers(23, 9, 22, 2), grain = layers(29, 48, 40, 3, .7);
  return heights(N, (u, v) => { const w = u+(warp(u, v)-.5)*.16, plate = Math.min(1, Math.abs(ridge(w, v)*2-1)*3.2), split = Math.min(1, Math.abs(crack(w, v)*2-1)*5); return plate*(.6+.25*split)+grain(u, v)*.45; });
});
const mudH = once(() => { const a = layers(31, 5, 5, 6, .6), b = layers(47, 16, 16, 3); return heights(N, (u, v) => a(u, v)+.3*Math.abs(b(u, v)*2-1)); });
const waterH = once(() => { const a = layers(61, 5, 7, 4, .45); return heights(N, a); });
const PICTURES = {
  bark_c: once(() => paint(N, i => { const h = barkH()[i], k = clamp(14+178*h, 0, 255); return [k*1.06, k, k*.86]; })),
  bark_n: once(() => bumps(barkH(), N, 2.6)),
  mud_c: once(() => paint(N, i => { const k = .72+.56*mudH()[i]; return [80*k, 60*k, 44*k]; })),
  mud_n: once(() => bumps(mudH(), N, 7)),
  water_n: once(() => bumps(waterH(), N, 2.2)),
};

// ---- pieces ----

function texture(canvas, srgb) {
  const t = new T.CanvasTexture(canvas); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = T.SRGBColorSpace; return t;
}
const bark = once(() => ({ map: texture(PICTURES.bark_c(), true), normalMap: texture(PICTURES.bark_n()) }));
const wood = color => new T.MeshStandardMaterial({ ...bark(), color, roughness: .95 });
const leaves = (canvas, color) => { const t = texture(canvas, true); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return new T.MeshStandardMaterial({ map: t, color, alphaTest: .35, side: T.DoubleSide, roughness: .9 }); };

function geometry(P, UV, I) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
  g.setIndex(I); g.computeVertexNormals(); return g;
}
// A tapering round limb through a list of points; rad gives the radius at each.
function limb(pts, rad, sides) {
  const P = [], UV = [], I = [], a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(); let along = 0;
  pts.forEach((p, j) => {
    d.subVectors(pts[Math.min(j+1, pts.length-1)], pts[Math.max(j-1, 0)]).normalize();
    a.set(Math.abs(d.x) > .9 ? 0 : 1, Math.abs(d.x) > .9 ? 1 : 0, 0).cross(d).normalize(); b.crossVectors(d, a);
    if (j) along += p.distanceTo(pts[j-1]);
    for (let i = 0; i <= sides; i++) {
      const q = i/sides*TAU, r = rad[j], c = Math.cos(q)*r, s = Math.sin(q)*r;
      P.push(p.x+a.x*c+b.x*s, p.y+a.y*c+b.y*s, p.z+a.z*c+b.z*s); UV.push(i/sides*Math.max(1, Math.round(rad[0]*5)), along*.45);
      if (j && i) { const k = j*(sides+1)+i; I.push(k-sides-2, k-sides-1, k, k-sides-2, k, k-1); }
    }
  });
  return geometry(P, UV, I);
}
// A blade bent along its length: width follows a leaf outline, droop pulls the tip down.
function blade(from, heading, length, width, rise, droop, steps = 5) {
  const P = [], UV = [], I = [], c = Math.cos(heading), s = Math.sin(heading);
  for (let j = 0; j <= steps; j++) {
    const t = j/steps, w = width*Math.sin(Math.PI*Math.pow(clamp(t, .03, .985), .75))*.5, r = length*t, z = from.z+rise*t-droop*t*t;
    for (const q of [-1, 1]) { P.push(from.x+c*r-s*w*q, from.y+s*r+c*w*q, z+w*.25); UV.push(.5+q*.5, t); }
    if (j) { const k = j*2; I.push(k-2, k-1, k+1, k-2, k+1, k); }
  }
  return geometry(P, UV, I);
}

// ---- cards ----

function drawing(n, f) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return c; }
function leaf(g, x, y, a, l, w, fill) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(l*.4, -w, l, 0); g.quadraticCurveTo(l*.4, w, 0, 0); g.fill();
  g.strokeStyle = 'rgba(30,34,14,.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(l*.92, 0); g.stroke(); g.restore();
}
const green = (v, k = 1) => `rgb(${(70+60*v)*k|0},${(88+58*v)*k|0},${(34+26*v)*k|0})`;
// One twig fanning out from the middle of the lower edge, with leaves in pairs.
const twigCard = (seed, len, wide, stems) => once(() => drawing(512, (g, n) => {
  const R = rng(seed);
  for (let s = 0; s < stems; s++) {
    const a = -Math.PI/2+(stems > 1 ? (s/(stems-1)-.5)*2.1 : 0)+(R()-.5)*.3, L = n*(.6+.25*R()), x = t => n/2+Math.cos(a)*L*t, y = t => n*.94+Math.sin(a)*L*t+t*t*n*.06;
    g.strokeStyle = '#4a3b26'; g.lineWidth = 4; g.beginPath(); g.moveTo(x(0), y(0)); for (let t = .1; t <= 1; t += .1) g.lineTo(x(t), y(t)); g.stroke();
    for (let i = 2; i < 13; i++) for (const q of [-1, 1]) { const t = i/13; leaf(g, x(t), y(t), a+q*(.6+.5*R()), n*len*(.75+.5*R()), n*wide*(.8+.4*R()), green(R(), .75+.4*t)); }
    leaf(g, x(1), y(1), a, n*len, n*wide, green(.7));
  }
}));
const broadCard = twigCard(7, .17, .045, 5), narrowCard = twigCard(19, .15, .018, 7);
const bladeCard = once(() => drawing(256, (g, n) => {      // a whole leaf surface, for plants whose outline is modelled
  const s = g.createLinearGradient(0, n, 0, 0); s.addColorStop(0, green(.1)); s.addColorStop(1, green(.9)); g.fillStyle = s; g.fillRect(0, 0, n, n);
  g.strokeStyle = 'rgba(210,214,140,.35)'; g.lineWidth = 5; g.beginPath(); g.moveTo(n/2, n); g.lineTo(n/2, 0); g.stroke();
  g.lineWidth = 1.5; for (let y = -n*.4; y < n; y += 15) for (const q of [-1, 1]) { g.beginPath(); g.moveTo(n/2, y+n*.4); g.lineTo(n/2+q*n/2, y); g.stroke(); }
}));

// ---- models ----

// Trunk, limbs, then twigs. Each level is thinner, shorter and more crooked than its parent; leaf cards sit on the outer limbs.
function tree({ seed, height, girth, from, limbs, reach, rise, twigs = 3, crook = .1, color, card = null, tint = 0xffffff, size = 1, each = 4 }) {
  const R = rng(seed), W = [], L = [];
  const path = (p, d, l, steps, bend) => { const pts = [p.clone()], q = p.clone(), e = d.clone(); for (let i = 0; i < steps; i++) { e.x += (R()-.5)*bend; e.y += (R()-.5)*bend; e.z += (R()-.35)*bend*.6; e.normalize(); q.addScaledVector(e, l/steps); pts.push(q.clone()); } return pts; };
  const on = (pts, t) => { const f = clamp(t, 0, .999)*(pts.length-1), i = f|0; return pts[i].clone().lerp(pts[i+1], f-i); };
  const tuft = p => { for (let k = 0; k < each; k++) { const s = size*(.75+.5*R()), g = new T.PlaneGeometry(s, s); g.translate(0, s*.42, 0); g.rotateX(Math.PI/2+(R()-.5)*1.7); g.rotateZ(R()*TAU); g.translate(p.x+(R()-.5)*size*.4, p.y+(R()-.5)*size*.4, p.z+(R()-.5)*size*.3); L.push(g); } };
  const trunk = path(new T.Vector3(), Z, height*.94, 9, crook);
  W.push(limb(trunk, trunk.map((_, j) => { const t = j/9; return girth*(1-.86*t)+girth*.8*Math.exp(-t*height/.5); }), 10));
  for (let i = 0; i < limbs; i++) {
    const t = from+(1-from)*(i+R()*.6)/limbs, a = i*2.4+R()*.8, l = reach*(1.05-.65*t)*(.75+.5*R()), d = new T.Vector3(Math.cos(a), Math.sin(a), rise*(.7+.6*R())).normalize();
    const arm = path(on(trunk, t), d, l, 5, .45), r = girth*(1-.8*t)*.5; W.push(limb(arm, arm.map((_, j) => Math.max(.008, r*(1-j/5.4))), 6));
    if (card) { tuft(arm[5]); tuft(arm[3]); }
    for (let k = 0; k < twigs; k++) {
      const u = .35+.6*(k+R())/twigs, b = a+(R() < .5 ? -1 : 1)*(.5+.7*R()), e = new T.Vector3(Math.cos(b), Math.sin(b), rise+.3*R()).normalize(), tw = path(on(arm, u), e, l*(.3+.3*R()), 3, .5);
      W.push(limb(tw, tw.map((_, j) => Math.max(.005, r*.4*(1-j/3.3))), 4)); if (card) tuft(tw[3]);
    }
  }
  const out = [[mergeGeometries(W), wood(color)]]; if (card) out.push([mergeGeometries(L), leaves(card(), tint)]); return out;
}
function pads() {                                           // floating leaves on long stems; the leaves are at the top, z = 0
  const R = rng(83), G = [];
  for (let i = 0; i < 5; i++) {
    const a = i*2.4, d = i ? .24+.2*R() : 0, x = Math.cos(a)*d, y = Math.sin(a)*d, r = .12+.07*R(), turn = R()*TAU, P = [x, y, -.012], UV = [.5, .5], I = [], n = 14;
    for (let k = 0; k <= n; k++) { const q = turn+.22+(TAU-.44)*k/n, e = r*(1+.04*Math.sin(k*2.1)); P.push(x+Math.cos(q)*e, y+Math.sin(q)*e, k%2 ? 0 : -.008); UV.push(.5+.5*Math.cos(q), .5+.5*Math.sin(q)); if (k) I.push(0, k, k+1); }
    G.push(geometry(P, UV, I), limb([new T.Vector3(x, y, -.015), new T.Vector3(x*.6, y*.6, -.4), new T.Vector3(x*.2, y*.2, -.9)], [.006, .007, .008], 4));
  }
  return [[mergeGeometries(G), leaves(bladeCard(), 0x9fae78)]];
}
function broadleaf() {                                      // upright stalks, each ending in one big arrow of a leaf
  const R = rng(97), G = [];
  for (let i = 0; i < 9; i++) {
    const a = i*2.4+R()*.5, h = .45+.55*R(), o = .05+.17*R(), tip = new T.Vector3(Math.cos(a)*o, Math.sin(a)*o, h);
    G.push(limb([new T.Vector3(Math.cos(a)*.03, Math.sin(a)*.03, -.05), new T.Vector3(Math.cos(a)*o*.5, Math.sin(a)*o*.5, h*.55), tip], [.012, .01, .006], 4), blade(tip, a, .26+.14*R(), .15+.07*R(), .2, .22+.1*R()));
  }
  return [[mergeGeometries(G), leaves(bladeCard(), 0x9aa872)]];
}
function fern() {
  const R = rng(109), G = [];
  for (let i = 0; i < 11; i++) {
    const a = i*2.4+R()*.4, l = .24+.16*R(), rise = .22+.14*R(), droop = .2+.12*R();
    for (let k = 1; k < 9; k++) for (const q of [-1, 1]) { const t = k/9, p = new T.Vector3(Math.cos(a)*l*t, Math.sin(a)*l*t, rise*t-droop*t*t); G.push(blade(p, a+q*1.15, .1*Math.sin(Math.PI*Math.pow(t, .6))+.015, .03, .012, .025, 2)); }
    G.push(blade(new T.Vector3(), a, l, .012, rise, droop, 6));
  }
  const t = texture(bladeCard(), true); return [[mergeGeometries(G), new T.MeshStandardMaterial({ map: t, color: 0x7f9058, side: T.DoubleSide, roughness: .9 })]];
}
function sticks(seed, n, pile) {
  const R = rng(seed), G = [];
  for (let i = 0; i < n; i++) {
    const a = (R()-.5)*(pile ? 1.5 : .5), l = (.5+.45*R())*(i ? .8 : 1), r = .014+.018*R(), x = (R()-.5)*.25, y = (R()-.5)*(pile ? .14 : .09), z = r+(pile ? i*.018 : 0), P = [], tilt = pile ? (R()-.5)*.12 : 0;
    for (let k = 0; k <= 5; k++) { const t = k/5-.5; P.push(new T.Vector3(x+Math.cos(a)*l*t, y+Math.sin(a)*l*t+(R()-.5)*.03, Math.max(r*.6, z+tilt*t+(R()-.5)*.012))); }
    G.push(limb(P, P.map((_, k) => r*(1-.11*k)), 6));
    if (R() < .7) { const p = P[3], b = a+(R() < .5 ? -.7 : .7); G.push(limb([p, new T.Vector3(p.x+Math.cos(b)*.1, p.y+Math.sin(b)*.1, p.z+.02), new T.Vector3(p.x+Math.cos(b)*.2, p.y+Math.sin(b)*.2, p.z+.025)], [r*.6, r*.45, r*.2], 5)); }
  }
  return [[mergeGeometries(G), wood(0x8c7a63)]];
}
function stones() {
  const R = rng(131), G = [];
  for (let i = 0; i < 6; i++) {
    const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, s = i ? .025+.04*R() : .085, a = i*2.4, d = i ? .09+.05*R() : 0, k = [R()*6, R()*6, R()*6], v = new T.Vector3();
    for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); const e = 1+.13*Math.sin(v.x*2.7+k[0])+.11*Math.sin(v.y*3.1+k[1])+.09*Math.sin(v.z*3.7+v.x*2+k[2]); p.setXYZ(j, v.x*e*1.15, v.y*e*.95, v.z*e*.72); }
    g.scale(s, s, s); g.rotateZ(R()*TAU); g.translate(Math.cos(a)*d, Math.sin(a)*d, s*.45); g.computeVertexNormals(); G.push(g);
  }
  return [[mergeGeometries(G), new T.MeshStandardMaterial({ normalMap: texture(PICTURES.mud_n()), color: 0x8f8c84, roughness: .85 })]];
}
const MODELS = {
  tree_00: () => tree({ seed: 201, height: 24, girth: .42, from: .38, limbs: 17, reach: 6.2, rise: .35, twigs: 4, color: 0xa79c8c }),                                    // tall and bare
  tree_01: () => tree({ seed: 211, height: 10.6, girth: .24, from: .3, limbs: 17, reach: 4.6, rise: .5, color: 0x94897a, card: broadCard, tint: 0x9ba077, size: 1.35 }),  // broad crown
  tree_02: () => tree({ seed: 223, height: 8.4, girth: .17, from: .26, limbs: 17, reach: 2.8, rise: .8, color: 0x8d8272, card: narrowCard, tint: 0xa3a67c, size: 1.05 }),   // narrow and upright
  tree_03: () => tree({ seed: 227, height: 4.2, girth: .08, from: .28, limbs: 13, reach: 1.7, rise: .6, color: 0x8d8272, card: narrowCard, tint: 0xa3a67c, size: .65 }),   // sapling
  tree_05: () => tree({ seed: 229, height: 1.05, girth: .035, from: .08, limbs: 10, reach: .75, rise: .7, twigs: 4, crook: .5, color: 0x9a8f80 }),                        // dead scrub
  plant_02: pads, plant_03: broadleaf, plant_07: fern,
  sticks_large_00: () => sticks(241, 4, false), sticks_large_01: () => sticks(251, 9, true), rocks_small_01: stones,
};
export const standModel = name => MODELS[name](), standPicture = name => PICTURES[name]();
