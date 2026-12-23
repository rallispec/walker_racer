// Workshop: procedural materials and a builder that merges hundreds of small parts into one mesh per material.
import * as T from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { rng } from '../sim/world.js';
const V = (x, y, z) => new T.Vector3(x, y, z), M4 = new T.Matrix4(), UP = V(0, 0, 1);
function canvas(n, f, srgb = false) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }
const blobs = (g, n, R, k, r0, r1, a, cols) => { for (let i = 0; i < k; i++) { const x = R()*n, y = R()*n, r = r0+R()*(r1-r0), c = cols[R()*cols.length|0]; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { if (x+dx < -r || x+dx > n+r || y+dy < -r || y+dy > n+r) continue; const q = g.createRadialGradient(x+dx, y+dy, 0, x+dx, y+dy, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x+dx-r, y+dy-r, 2*r, 2*r); } } };
const R0 = rng(5);
// roughness (green) and stain (colour) that every metal shares: smears, scratches, soot
export const rough = canvas(512, (g, n) => { g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, n, n); blobs(g, n, R0, 130, 20, 90, .3, ['70,70,70', '255,255,255', '110,110,110']); for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(${R0() < .5 ? '255,255,255' : '60,60,60'},${.06+R0()*.2})`; g.lineWidth = .6; const x = R0()*n, y = R0()*n, a = R0()*6.3, l = 8+R0()*50; g.beginPath(); g.moveTo(x, y); g.lineTo(x+Math.cos(a)*l, y+Math.sin(a)*l); g.stroke(); } });
export const stain = canvas(512, (g, n) => { g.fillStyle = '#f4f0ea'; g.fillRect(0, 0, n, n); blobs(g, n, R0, 90, 20, 110, .3, ['120,98,74', '88,80,72', '255,250,240']); blobs(g, n, R0, 160, 2, 11, .5, ['70,54,40', '50,46,42']); }, true);
export const wood = canvas(512, (g, n) => { g.fillStyle = '#8a5c36'; g.fillRect(0, 0, n, n); for (let i = 0; i < 700; i++) { const y = R0()*n, d = R0(); g.strokeStyle = `rgba(${d < .6 ? '52,30,16' : '190,136,88'},${.05+R0()*.22})`; g.lineWidth = .5+R0()*1.8; g.beginPath(); const a = 2+R0()*4, p = R0()*6; for (let x = 0; x <= n; x += 16) g.lineTo(x, y+a*Math.sin(x/n*6.2832+p)); g.stroke(); } blobs(g, n, R0, 40, 20, 80, .22, ['40,26,16', '150,110,74']); }, true);
const std = (color, metalness, roughness, x = {}) => new T.MeshStandardMaterial({ color, metalness, roughness, roughnessMap: rough, map: stain, ...x });
export const MAT = { iron: std(0x2b2927, .78, .74), black: std(0x151413, .5, .85), brass: std(0xd9a04a, 1, .36), copper: std(0xb8603a, 1, .42), steel: std(0xc4c0b6, 1, .34), enamel: std(0x74160f, .15, .42), oak: std(0xb98a5c, 0, .72, { map: wood }), leather: std(0x4a2a18, 0, .8), coat: std(0x2d2620, 0, .98), scarf: std(0xa3331f, 0, .95), skin: std(0xb98260, 0, .8), cream: std(0xe6d8b4, 0, .55), rubber: std(0x18140f, 0, .95),
  rope: std(0xb09262, 0, .95), green: new T.MeshBasicMaterial({ color: new T.Color(.08, 2.2, .5) }),
  fire: new T.MeshBasicMaterial({ color: new T.Color(9, 2.6, .45) }), lamp: new T.MeshBasicMaterial({ color: new T.Color(7, 3.6, 1.2) }), red: new T.MeshBasicMaterial({ color: new T.Color(3, .16, .04) }), glass: std(0x20262a, .4, .08) };
export function boxUV(g, k = 1) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count*2); for (let i = 0; i < p.count; i += 3) { let ax = 0, ay = 0, az = 0; for (let j = 0; j < 3; j++) { ax += n.getX(i+j); ay += n.getY(i+j); az += n.getZ(i+j); } ax = Math.abs(ax); ay = Math.abs(ay); az = Math.abs(az); for (let j = i; j < i+3; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), q = az >= ax && az >= ay ? [x, y] : ay >= ax ? [x, z] : [y, z]; uv[j*2] = q[0]*k; uv[j*2+1] = q[1]*k; } } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); return g; }
// shapes; every one is built in place, in metres, x forward, y left, z up
const AX = { x: new T.Matrix4().makeBasis(V(0,1,0), V(0,0,1), V(1,0,0)), y: new T.Matrix4().makeBasis(V(0,0,1), V(1,0,0), V(0,1,0)), z: new T.Matrix4() };      // local z becomes the named axis
export const G = {
  box: (x, y, z) => new T.BoxGeometry(x, y, z),
  cyl: (r, l, axis = 'z', seg = 16, r2 = r) => { const g = new T.CylinderGeometry(r2, r, l, seg); g.rotateX(Math.PI/2); return g.applyMatrix4(AX[axis]); },
  turn: (pts, axis = 'z', seg = 28) => { const g = new T.LatheGeometry(pts.map(([l, r]) => new T.Vector2(Math.max(r, 1e-4), l)), seg); g.rotateX(Math.PI/2); return g.applyMatrix4(AX[axis]); },
  ring: (R, r, axis = 'z', seg = 28, arc = Math.PI*2) => new T.TorusGeometry(R, r, 7, seg, arc).applyMatrix4(AX[axis]),
  ball: (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b),
  pipe: (pts, r, seg = 24, n = 8, t = .3) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', t), seg, r, n),
  bar: (a, b, r, r2 = r, seg = 8) => { const A = V(...a), d = V(...b).sub(A), l = d.length(), g = new T.CylinderGeometry(r2, r, l, seg); g.rotateX(Math.PI/2); g.translate(0, 0, l/2); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate(A.x, A.y, A.z); return g; },
  // a flat plate: outline and round holes in (x, z), thickness across y
  plate: (pts, w, holes = [], bevel = .006) => { const s = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, z))); for (const [x, z, r] of holes) { const h = new T.Path(); h.absarc(x, z, r, 0, 6.2832, true); s.holes.push(h); } const g = new T.ExtrudeGeometry(s, { depth: w-2*bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 14 }); g.translate(0, 0, -(w/2-bevel)); g.rotateX(Math.PI/2); return g; },
  gear: (r, teeth, w, axis = 'x', spokes = 6) => { const s = new T.Shape(), m = 2*r/teeth; for (let i = 0; i < teeth; i++) for (const [o, k] of [[-.27, -1.1], [-.13, .95], [.13, .95], [.27, -1.1]]) { const a = (i+o)/teeth*6.2832, q = r+m*k; i || o > -.27 ? s.lineTo(Math.cos(a)*q, Math.sin(a)*q) : s.moveTo(Math.cos(a)*q, Math.sin(a)*q); }
    const ri = r*.3, ro = r-m*2.6-.012; if (spokes) for (let i = 0; i < spokes; i++) { const a0 = i/spokes*6.2832+.035/ri*.42, a1 = (i+1)/spokes*6.2832-.035/ri*.42, b0 = i/spokes*6.2832+.02/ro, b1 = (i+1)/spokes*6.2832-.02/ro, h = new T.Path(); h.absarc(0, 0, ro, b0, b1, false); h.absarc(0, 0, ri, a1, a0, true); s.holes.push(h); }
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -w/2); return g.applyMatrix4(AX[axis]); },
  // an eccentric cam wrapped round the shaft, profile r(turn) read at the top as it spins
  cam: (f, w) => { const s = new T.Shape(); for (let i = 0; i < 64; i++) { const a = Math.PI/2+i/64*6.2832, r = f(i/64); i ? s.lineTo(Math.cos(a)*r, Math.sin(a)*r) : s.moveTo(Math.cos(a)*r, Math.sin(a)*r); } const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w/2); return g.applyMatrix4(AX.x); },
  // a curved armour plate: part of a hoop round the x axis, angles from the left side over the top
  arch: (r, l, a0, a1, t = .016) => { const s = new T.Shape(); s.absarc(0, 0, r, a0, a1, false); s.absarc(0, 0, r-t, a1, a0, true); const g = new T.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -l/2); return g.applyMatrix4(AX.x); },
  coil: (r, l, turns, wire) => { class C extends T.Curve { getPoint(t, o = V(0,0,0)) { const a = t*turns*6.2832; return o.set(Math.cos(a)*r, Math.sin(a)*r, t*l); } } return new T.TubeGeometry(new C(), turns*14, wire, 5); },
};
export class Kit {
  constructor() { this.b = new Map(); this.o = null; }
  at(x, y, z) { this.o = x || y || z ? [x, y, z] : null; return this; }                // shift everything added after this
  add(mat, g, p, r, s, raw = false) { g = raw ? g.toNonIndexed() : boxUV(g); if (r || s || p) { M4.compose(V(...(p || [0,0,0])), new T.Quaternion().setFromEuler(new T.Euler(...(r || [0,0,0]))), V(...(s || [1,1,1]))); g.applyMatrix4(M4); } if (this.o) g.translate(...this.o); const k = typeof mat === 'string' ? MAT[mat] : mat; if (!this.b.has(k)) this.b.set(k, []); this.b.get(k).push(g); return this; }
  both(mat, make) { for (const y of [1, -1]) { const g = make(y); this.add(mat, g); } return this; }
  rivets(mat, a, b, n, r = .011, dir = [0, 0, 0]) { for (let i = 0; i < n; i++) { const t = n > 1 ? i/(n-1) : 0; this.add(mat, new T.SphereGeometry(r, 6, 4), a.map((x, k) => x+(b[k]-x)*t+dir[k]*r*.2)); } return this; }
  hoop(mat, x, z0, R, n, r = .011) { for (let i = 0; i < n; i++) { const a = i/n*6.2832; this.add(mat, new T.SphereGeometry(r, 6, 4), [x, Math.cos(a)*R, z0+Math.sin(a)*R]); } return this; }
  geoms() { return [...this.b].map(([m, l]) => [m, mergeGeometries(l)]); }
  build(cast = true) { const o = new T.Group(); for (const [m, g] of this.geoms()) { const q = new T.Mesh(g, m); q.castShadow = cast && !m.isMeshBasicMaterial; q.receiveShadow = !m.isMeshBasicMaterial; o.add(q); } return o; }
}
