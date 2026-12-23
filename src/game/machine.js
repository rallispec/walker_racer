// What a walker looks like. Every moving part is placed from the physics state; nothing is keyframed.
import * as T from 'three';
import { lobes, ENG } from '../sim/walker.js';
const Zup = new T.Vector3(0, 0, 1), A = new T.Vector3(), B = new T.Vector3(), Q = new T.Quaternion(), M4 = new T.Matrix4();
const std = (color, metalness = 0.1, roughness = 0.6, x = {}) => new T.MeshStandardMaterial({ color, metalness, roughness, ...x });
const STEEL = std(0x8d9196, 0.85, 0.38), DARK = std(0x24262a, 0.5, 0.55), BRASS = std(0xc79a4b, 0.9, 0.32), RUBBER = std(0x17181a, 0, 0.95), GLASS = std(0x101418, 0.3, 0.12), SPRING = std(0xe8e2d0, 0.3, 0.45);
function plate(pts, w, mat, bevel = 0.02) {      // side profile (x,z) extruded across y
  const s = new T.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, z) : s.moveTo(x, z)); const g = new T.ExtrudeGeometry(s, { depth: w - 2*bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -(w/2 - bevel)); g.rotateX(Math.PI/2); const m = new T.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
const rod = (r, mat, r2 = r, seg = 10) => { const g = new T.CylinderGeometry(r2, r, 1, seg); g.rotateX(Math.PI/2); g.translate(0, 0, 0.5); const m = new T.Mesh(g, mat); m.castShadow = true; return m; };
const place = (m, a, b) => { m.position.copy(a); B.copy(b).sub(a); const l = B.length(); m.quaternion.setFromUnitVectors(Zup, B.divideScalar(l || 1)); m.scale.z = l; };
const tube = (pts, r, mat) => { const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', 0.08), 36, r, 8), mat); m.castShadow = true; return m; };
const cylY = (r, w, mat, seg = 24) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, w, seg), mat); m.castShadow = true; return m; };
const cylX = (r, w, mat, seg = 24) => { const m = cylY(r, w, mat, seg); m.geometry.rotateZ(Math.PI/2); return m; };
class Helix extends T.Curve { getPoint(t, o = new T.Vector3()) { const a = t*Math.PI*2*6; return o.set(Math.cos(a)*0.062, Math.sin(a)*0.062, t); } }
const helix = new T.TubeGeometry(new Helix(), 110, 0.011, 5);
function numberTex(n, bg, fg) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 128, 128); g.fillStyle = fg; g.font = '700 96px "Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 70); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

export const makeMachine = (w, t) => w.spec.sprawl ? new Insect(w, t) : new Machine(w, t);
export class Machine {
  constructor(walker, { color, accent, number }) {
    this.w = walker; const s = walker.spec, g = this.group = new T.Group(), b = this.body = new T.Group(); g.add(b);
    const paint = std(color, 0.25, 0.34), trim = std(accent, 0.2, 0.42), hz = s.hip[0][2], hy = s.hip[0][1];
    // hull: low tub, wedge nose, raked engine deck
    b.add(plate([[1.72,-.16],[1.78,-.04],[1.1,.18],[.62,.3],[-.62,.3],[-1.0,.36],[-1.52,.24],[-1.6,-.02],[-1.35,-.24],[1.2,-.26]], 0.86, paint));
    b.add(plate([[1.3,-.2],[1.36,-.1],[-1.3,-.06],[-1.36,-.2],[-1.1,-.3],[1.05,-.31]], 1.16, DARK));
    for (const y of [1, -1]) { const p = plate([[.66,-.18],[.74,.12],[.2,.24],[-.72,.24],[-.86,-.16]], 0.2, trim); p.position.y = y*0.5; b.add(p);
      const n = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), new T.MeshStandardMaterial({ map: numberTex(number, '#f3ead6', '#1c1a17'), roughness: 0.6 })); n.position.set(-0.32, y*0.626, 0.04); n.rotation.set(Math.PI/2*1, y > 0 ? Math.PI : 0, 0); b.add(n); }
    const screen = plate([[.72,.3],[.36,.58],[.33,.57],[.62,.28]], 0.66, GLASS, 0.005); b.add(screen);
    // roll cage, driver
    for (const y of [.36, -.36]) b.add(tube([[.78,y,.28],[.34,y*.92,.98],[-.4,y*.92,1.04],[-1.05,y,.34]], 0.028, STEEL));
    for (const [x, z] of [[.34,.98],[-.4,1.04]]) b.add(tube([[x,.33,z],[x,-.33,z]], 0.028, STEEL)); b.add(tube([[-.4,.33,1.04],[-.62,-.35,.32]], 0.022, STEEL));
    const torso = new T.Mesh(new T.CapsuleGeometry(0.17, 0.26, 4, 12), trim); torso.rotation.x = Math.PI/2; torso.position.set(-.16, 0, .44); b.add(torso);
    this.head = new T.Group(); this.head.position.set(-.12, 0, .78); const helm = new T.Mesh(new T.SphereGeometry(0.15, 20, 14), paint); helm.castShadow = true; const vis = new T.Mesh(new T.SphereGeometry(0.153, 20, 8, -0.9, 1.8, 1.2, 0.55), GLASS); vis.rotation.x = Math.PI/2; this.head.add(helm, vis); b.add(this.head);
    // engine, exhausts, CVT pulleys
    const block = plate([[-.62,.28],[-.66,.62],[-1.12,.6],[-1.2,.3]], 0.42, STEEL); b.add(block);
    for (let i = 0; i < 4; i++) for (const y of [1, -1]) { const x = -.7-.13*i; b.add(tube([[x,y*.2,.52],[x-.05,y*.36,.6],[x-.3,y*.4,.62],[-1.75,y*(.36+.02*i),.6+.03*i]], 0.026, BRASS)); }
    this.pulley = [cylY(0.16, 0.05, STEEL, 6), cylY(0.2, 0.05, STEEL, 6)]; this.pulley[0].position.set(-.95, .53, .3); this.pulley[1].position.set(-.95, .53, -.02); this.pulley.forEach(p => { for (let k = 0; k < 5; k++) { const h = cylY(0.028, 0.07, DARK, 8); h.position.set(Math.cos(k*1.2566)*.1, 0, Math.sin(k*1.2566)*.1); p.add(h); } b.add(p); });
    // main camshaft along each flank, one drum per leg
    this.shafts = [1, -1].map(y => { const m = cylX(0.035, 2.5, STEEL, 6); m.position.set(0, y*(hy-.2), hz+.06); b.add(m); return m; });
    // gyros
    this.gyros = [.5, -.5].map(x => { const c = new T.Group(); c.position.set(x*.5+.95, 0, .12); const wh = cylY(0.13, 0.1, BRASS, 20); wh.rotation.x = Math.PI/2; c.add(wh); const ring = new T.Mesh(new T.TorusGeometry(.17, .016, 8, 28), STEEL); c.add(ring); b.add(c); return c; });
    this.legs = walker.legs.map((L, i) => {
      const side = Math.sign(s.hip[i][1]), front = s.hip[i][0] > 0, o = {};
      const arm = tube([[s.hip[i][0]*.86, side*.42, .02],[s.hip[i][0], side*(hy-.16), hz]], 0.055, DARK); b.add(arm);
      o.drum = new T.Group(); o.drum.position.set(s.hip[i][0] - Math.sign(s.hip[i][0])*.3, side*(hy-.2), hz+.06); b.add(o.drum);
      // drum profile is this leg's real lift lobe, wrapped round the shaft
      const sh = new T.Shape(), lb = [0,0,0,0]; for (let k = 0; k <= 60; k++) { lobes((k%60)/60, .5, lb); const r = .125 + .045*lb[2], a = -k/60*Math.PI*2; k ? sh.lineTo(Math.cos(a)*r, Math.sin(a)*r) : sh.moveTo(r, 0); }
      const dg = new T.ExtrudeGeometry(sh, { depth: .09, bevelEnabled: false }); dg.translate(0, 0, -.045); dg.rotateY(Math.PI/2); const dm = new T.Mesh(dg, BRASS); dm.castShadow = true; o.drum.add(dm); const d2 = cylX(.1, .06, DARK, 20); d2.position.x = .09; o.drum.add(d2);
      o.carrier = new T.Group(); const kp = cylX(.085, .16, DARK, 18); kp.geometry.rotateY(Math.PI/2); o.carrier.add(kp); const hub = cylY(.115, .2, STEEL, 20); o.carrier.add(hub); const cap = cylY(.07, .23, trim, 16); o.carrier.add(cap); g.add(o.carrier);
      o.thigh = plate([[-.1,-.02],[.1,-.02],[.075,.5],[.05,.7],[-.05,.7],[-.085,.35]], .1, paint, .012); g.add(o.thigh);
      o.para = rod(.018, STEEL); o.push = rod(.02, BRASS); g.add(o.para, o.push);
      o.knee = cylY(.075, .17, STEEL, 18); g.add(o.knee);
      o.shin = plate([[-.06,-.06],[.06,-.06],[.035,.34],[.028,.68],[-.028,.68],[-.05,.3]], .07, DARK, .01); g.add(o.shin);
      o.coil = new T.Mesh(helix, SPRING); o.damp = rod(.03, trim); g.add(o.coil, o.damp);
      o.foot = new T.Group(); const pad = new T.Mesh(new T.SphereGeometry(.085, 14, 10), RUBBER); pad.scale.z = .8; pad.castShadow = true; o.foot.add(pad); for (const a of [-.55, 0, .55, Math.PI]) { const c = new T.Mesh(new T.ConeGeometry(.03, .15, 6), STEEL); c.position.set(Math.cos(a)*.1, Math.sin(a)*.1, -.03); c.rotation.set(0, 0, a - Math.PI/2); o.foot.add(c); } g.add(o.foot); o.side = side; o.front = front;
      return o;
    });
    this.spin = 0;
  }
  basis(m, x, y, z, p) { M4.makeBasis(x, y, z); m.quaternion.setFromRotationMatrix(M4); m.position.copy(p); }
  update(dt) {
    const w = this.w, s = w.spec, X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), O = new T.Vector3(), K = new T.Vector3(), F = new T.Vector3(), D = new T.Vector3(), V = new T.Vector3();
    this.body.position.set(...w.p); this.body.quaternion.set(...w.q);
    this.spin += dt*w.v[ENG]*3; this.pulley[0].rotation.y = this.spin; this.pulley[1].rotation.y = this.spin*.6; const r = Math.min(Math.abs(w.ratio)/5, 1); this.pulley[0].scale.set(.8+.4*r, 1, .8+.4*r); this.pulley[1].scale.set(1.15-.35*r, 1, 1.15-.35*r);
    for (const m of this.shafts) m.rotation.x = -w.phi;
    this.gyros.forEach((c, k) => { c.children[0].rotation.y += dt*60; c.rotation.set(w.gyroH[0]/s.gyro.store*.9, w.gyroH[1]/s.gyro.store*.9, 0); });
    this.head.rotation.z = w.input.steer*.4; this.head.position.y = -w.latF*.05;
    w.legs.forEach((L, i) => {
      const o = this.legs[i]; X.set(...L.X); Y.set(...L.Y); Z.set(...L.Z); O.set(...L.o); K.set(...L.knee); F.set(...L.foot);
      o.drum.rotation.x = -(w.phi + w.phases[i]*Math.PI*2);
      this.basis(o.carrier, X, Y, Z, O);
      // links: local z runs down the link, local y is the hinge
      D.set(...L.d1); V.crossVectors(Y, D); this.basis(o.thigh, V, Y, D, O); const kx = V.clone(), d1 = D.clone();
      D.set(...L.d2); V.crossVectors(Y, D); this.basis(o.shin, V, Y, D, K); const sx = V.clone(), d2 = D.clone();
      M4.makeBasis(X, Y, Z); o.knee.quaternion.setFromRotationMatrix(M4); o.knee.position.copy(K);
      const out = .075*o.side;
      A.copy(O).addScaledVector(X, -.13).addScaledVector(Z, .02).addScaledVector(Y, -out); const p2 = K.clone().addScaledVector(sx, -.13).addScaledVector(Y, -out); place(o.para, A.clone(), p2);
      const dr = o.drum.position.clone().applyQuaternion(this.body.quaternion).add(this.body.position); place(o.push, dr, O.clone().addScaledVector(d1, .16).addScaledVector(Y, -.09*o.side));
      const c1 = O.clone().addScaledVector(X, .16).addScaledVector(Z, .1).addScaledVector(Y, out), c2 = K.clone().addScaledVector(d1, -.14).addScaledVector(kx, .05).addScaledVector(Y, out); place(o.damp, c1, c2); place(o.coil, c1, c2);
      V.set(0, 0, 1); this.basis(o.foot, X, Y, Z, F);
    });
  }
}

// Sprawled machines. One spine camshaft carries every drum; push-rods run out to a swing barrel at the root of each leg.
class Insect {
  constructor(walker, { color, accent, number }) {
    this.w = walker; const s = walker.spec, g = this.group = new T.Group(), b = this.body = new T.Group(), spider = s.id === 'huntsman'; g.add(b);
    const paint = std(color, 0.3, 0.32), trim = std(accent, 0.2, 0.42), x0 = Math.max(...s.hip.map(h => h[0])), wide = Math.max(...s.hip.map(h => h[1])), eye = spider ? .34 : .62;
    b.add(plate([[x0+.25,-.14],[x0+.3,.02],[x0-.1,.12],[-x0+.1,.12],[-x0-.25,.02],[-x0-.2,-.16],[-x0+.2,-.25],[x0-.2,-.25]], wide*1.5, DARK, .04));
    const badge = (x, y, z, sz) => { const n = new T.Mesh(new T.PlaneGeometry(sz, sz), new T.MeshStandardMaterial({ map: numberTex(number, '#f3ead6', '#1c1a17'), roughness: .6 })); n.position.set(x, y, z); n.rotation.set(Math.PI/2, y > 0 ? Math.PI : 0, 0); b.add(n); };
    const shell = (rx, ry, rz, x, z, tilt, m, cut = .5) => { const q = new T.Mesh(new T.SphereGeometry(1, 28, 12, 0, Math.PI*2, 0, Math.PI*cut), m); q.geometry.rotateX(Math.PI/2); q.scale.set(rx, ry, rz); q.position.set(x, 0, z); q.rotation.y = tilt; q.castShadow = q.receiveShadow = true; m.side = T.DoubleSide; b.add(q); return q; };
    if (spider) {                                               // round fore-body, engine slung high behind like an abdomen
      shell(.62, .5, .2, .62, .06, .12, paint); shell(.66, .52, .5, -1.25, .34, .12, paint); shell(.66, .52, .34, -1.25, .34, Math.PI+.12, DARK); b.add(tube([[-.45,0,.1],[-.8,0,.22],[-1.0,0,.36]], .13, STEEL));
      for (const k of [-.3, 0, .3]) { const r = new T.Mesh(new T.TorusGeometry(.525*Math.sqrt(1-(k/.66)**2), .02, 6, 28, Math.PI), trim); r.quaternion.setFromRotationMatrix(M4.makeBasis(new T.Vector3(0,1,0), new T.Vector3(0,0,1), new T.Vector3(1,0,0))); r.position.set(-1.25+k, 0, .34-k*.12); b.add(r); } badge(-1.2, .53, .42, .28); badge(-1.2, -.53, .42, .28);
    } else {                                                    // long and low, overlapping wing-case plates
      shell(.5, .44, .22, 1.02, .04, .16, paint); for (let i = 0; i < 4; i++) shell(.42, .5-.055*i, .36-.045*i, -.78-.3*i, .1-.012*i, -.16, i%2 ? trim : paint); badge(-.72, .5, .2, .24); badge(-.72, -.5, .2, .24);
    }
    // driver, cage, screen
    const cx = eye - .15, cz = .1; b.add(plate([[cx+.55,cz+.06],[cx+.3,cz+.42],[cx+.27,cz+.41],[cx+.45,cz+.04]], .6, GLASS, .005));
    for (const y of [.36, -.36]) b.add(tube([[cx+.62,y,cz],[cx+.2,y*.86,cz+.78],[cx-.42,y*.86,cz+.8],[cx-.78,y,cz+.06]], .026, STEEL)); for (const [x, z] of [[cx+.2,cz+.78],[cx-.42,cz+.8]]) b.add(tube([[x,.31,z],[x,-.31,z]], .026, STEEL));
    const torso = new T.Mesh(new T.CapsuleGeometry(.17, .22, 4, 12), trim); torso.rotation.x = Math.PI/2; torso.position.set(cx-.14, 0, cz+.2); b.add(torso);
    this.head = new T.Group(); this.head.position.set(cx-.1, 0, cz+.54); const helm = new T.Mesh(new T.SphereGeometry(.15, 20, 14), paint), vis = new T.Mesh(new T.SphereGeometry(.153, 20, 8, -.9, 1.8, 1.2, .55), GLASS); helm.castShadow = true; vis.rotation.x = Math.PI/2; this.head.add(helm, vis); b.add(this.head);
    for (const y of [1, -1]) { const e = spider ? .62 : .56; b.add(tube([[-e,y*.2,.3],[-e-.2,y*.3,.62],[-e-.75,y*.36,spider ? 1.0 : .66],[-e-1.15,y*.3,spider ? 1.06 : .7]], .038, BRASS)); }
    // lamps
    const lamp = std(0xfff1c8, 0, .3, { emissive: 0xffdf9a, emissiveIntensity: .7 }); for (const [y, z, r] of spider ? [[.12,.12,.06],[-.12,.12,.06],[.27,.08,.045],[-.27,.08,.045],[.07,.21,.035],[-.07,.21,.035]] : [[.2,.08,.075],[-.2,.08,.075]]) { const l = new T.Mesh(new T.SphereGeometry(r, 14, 10), lamp); l.position.set(x0+(spider ? .46 : .5), y, z); b.add(l); }
    this.shafts = []; const n = s.hip.length;
    this.legs = walker.legs.map((L, i) => {
      const o = {}, side = Math.sign(s.hip[i][1]), H = s.hip[i], M = s.L1, N2 = s.L2, bar = new T.Mesh(new T.CylinderGeometry(.095, .11, .3, 18), DARK); bar.geometry.rotateX(Math.PI/2); bar.position.set(...H); bar.castShadow = true; b.add(bar); const cap = new T.Mesh(new T.CylinderGeometry(.07, .07, .34, 16), BRASS); cap.geometry.rotateX(Math.PI/2); cap.position.set(...H); b.add(cap);
      o.drum = new T.Group(); o.drum.position.set(H[0]*.86, side*(wide*.52), .17); b.add(o.drum); const sh = new T.Shape(), lb = [0,0,0,0]; for (let k = 0; k <= 60; k++) { lobes((k%60)/60, .5, lb); const r = .1+.035*lb[2], a = -k/60*Math.PI*2; k ? sh.lineTo(Math.cos(a)*r, Math.sin(a)*r) : sh.moveTo(r, 0); }
      const dg = new T.ExtrudeGeometry(sh, { depth: .08, bevelEnabled: false }); dg.translate(0, 0, -.04); dg.rotateY(Math.PI/2); const dm = new T.Mesh(dg, BRASS); dm.castShadow = true; o.drum.add(dm);
      o.coxa = new T.Group(); const arm = plate([[-.02,-.08],[.2,-.07],[.26,0],[.2,.07],[-.02,.08]], .16, STEEL, .01); o.coxa.add(arm); g.add(o.coxa);
      o.femur = plate([[-.075,-.06],[.075,-.06],[.115,M*.3],[.075,M*.8],[.05,M+.03],[-.05,M+.03],[-.07,M*.7],[-.085,M*.25]], .11, paint, .014); g.add(o.femur); const strip = plate([[.02,M*.12],[.085,M*.3],[.05,M*.78],[.02,M*.8]], .125, trim, .004); o.femur.add(strip);
      o.knee = cylY(.072, .17, STEEL, 18); g.add(o.knee);
      o.tibia = plate([[-.05,-.1],[.05,-.1],[.07,N2*.12],[.04,N2*.5],[.018,N2-.03],[-.018,N2-.03],[-.035,N2*.5],[-.055,N2*.1]], .06, DARK, .008); g.add(o.tibia); for (const t of [.3, .45, .6, .74]) { const c = new T.Mesh(new T.ConeGeometry(.012, .09, 5), STEEL); c.position.set(-.05+.03*t, 0, N2*t); c.rotation.z = Math.PI/2; o.tibia.add(c); }
      o.damp = rod(.026, trim); o.coil = new T.Mesh(helix, SPRING); o.push = rod(.018, BRASS); g.add(o.damp, o.coil, o.push);
      o.foot = new T.Group(); const pad = new T.Mesh(new T.SphereGeometry(.065, 12, 8), RUBBER); pad.castShadow = true; o.foot.add(pad); for (const a of [-.5, .5]) { const c = new T.Mesh(new T.ConeGeometry(.024, .17, 6), STEEL); c.position.set(Math.cos(a)*.09, Math.sin(a)*.09, -.025); c.rotation.z = a-Math.PI/2; o.foot.add(c); } g.add(o.foot); o.side = side; return o;
    });
    for (const y of [1, -1]) { const m = cylX(.03, x0*2+.1, STEEL, 6); m.position.set(0, y*wide*.52, .17); b.add(m); this.shafts.push(m); }
  }
  update() {
    const w = this.w, X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), O = new T.Vector3(), K = new T.Vector3(), F = new T.Vector3(), D = new T.Vector3(), V = new T.Vector3(), C = new T.Vector3(), E = new T.Vector3();
    const basis = Machine.prototype.basis; this.body.position.set(...w.p); this.body.quaternion.set(...w.q); for (const m of this.shafts) m.rotation.x = -w.phi; this.head.rotation.z = w.input.steer*.4; this.head.position.y = -w.latF*.05;
    w.legs.forEach((L, i) => { const o = this.legs[i]; X.set(...L.X); Y.set(...L.Y); Z.set(...L.Z); O.set(...L.o); K.set(...L.knee); F.set(...L.foot);
      o.drum.rotation.x = -(w.phi + w.phases[i]*Math.PI*2); basis(o.coxa, X, Y, Z, O);
      D.set(...L.d1); V.crossVectors(Y, D); basis(o.femur, V, Y, D, O); C.copy(O).addScaledVector(X, .2).addScaledVector(Z, -.07); E.copy(O).addScaledVector(D, w.spec.L1*.52).addScaledVector(V, .07); place(o.damp, C.clone(), E); place(o.coil, C.clone(), E);
      o.knee.position.copy(K); M4.makeBasis(X, Y, Z); o.knee.quaternion.setFromRotationMatrix(M4); const dr = o.drum.position.clone().applyQuaternion(this.body.quaternion).add(this.body.position); place(o.push, dr, O.clone().addScaledVector(X, .1).addScaledVector(Z, .1));
      D.set(...L.d2); V.crossVectors(Y, D); basis(o.tibia, V, Y, D, K); basis(o.foot, X, Y, Z, F); });
  }
}
