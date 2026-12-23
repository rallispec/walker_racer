import * as T from 'three';
import { World } from '../sim/world.js'; import { Walker } from '../sim/walker.js'; import { MACHINES } from '../sim/spec.js'; import { Rival, autoGait, putOnTrack } from '../sim/driver.js';
import { buildScene } from './scene.js'; import { makeMachine } from './machine.js'; import { Input, Sound } from './io.js'; import { Chase } from './chase.js'; import { stepAll, bump } from '../sim/tangle.js';
const $ = id => document.getElementById(id), H = 1/960, LAPS = 3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const world = new World(), view = buildScene(world), R = new T.WebGLRenderer({ canvas: $('c'), antialias: true }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
const cam = new T.PerspectiveCamera(62, 1, .1, 1000), size = () => { R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth/innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const input = new Input(), snd = new Sound();
const TEAM = [{ name: 'You', color: 0xd8482b, accent: 0xefe6cf, number: '7', css: '#ff6a45' }, { name: 'Pawl', color: 0x2f6f73, accent: 0xe2b144, number: '12', css: '#57c2c7', skill: 1.0, lane: 2.6 }, { name: 'Tappet', color: 0xe0b03a, accent: 0x2a2b2e, number: '31', css: '#f3c64f', skill: .94, lane: -2.6 }, { name: 'Ratchet', color: 0x49506b, accent: 0xd97fa0, number: '88', css: '#a9b4e6', skill: .88, lane: 0 }];
let mine = 'hound', field = 'mixed', cars = [], me, mode = 'menu', clock = 0, auto = true, camMode = 0, acc = 0, slow = 1, revT = 0, goT = -4, doneT = 0, best = null;
function setup(n) {
  for (const c of cars) view.root.remove(c.m.group);
  cars = TEAM.slice(0, n).map((t, i) => { const w = new Walker(world, MACHINES[i === 0 || field === 'same' ? mine : Object.keys(MACHINES)[i%3]]), m = makeMachine(w, t), c = { t, w, m, laps: 0, prog: 0, s: 0, times: [], lapT: 0 }; c.slot = [world.N - 6 - (i ? i-1 : n-1)*5.4, (i ? i-1 : n-1)%2 ? -3.4 : 3.4]; putOnTrack(w, world, ...c.slot); c.s = world.locate(w.p[0], w.p[1]).s; c.prog = c.s - world.N; if (i) c.ai = new Rival(w, world, t); view.root.add(m.group); return c; });
  me = cars[0]; clock = 0; goT = n > 1 ? -3.2 : 0; doneT = 0; auto = true; camPos = null; hist.length = 0;
  $('gate').innerHTML = me.w.gaits.map(g => `<div id="g${g.key}">${g.name}</div>`).reverse().join(''); $('dash').classList.toggle('nogyro', !me.w.spec.gyro.torque);
}
function start(n) { setup(n); mode = 'run'; $('help').style.display = 'none'; snd.start(); document.activeElement?.blur(); }
$('race').onclick = () => start(4); $('free').onclick = () => start(1);
for (const b of document.querySelectorAll('[data-m]')) b.onclick = () => { mine = b.dataset.m; pick(); setup(4); };
for (const b of document.querySelectorAll('[data-f]')) b.onclick = () => { field = b.dataset.f; pick(); setup(4); };
function pick() { for (const b of document.querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === mine); for (const b of document.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', b.dataset.f === field); }
function putBack(c) { putOnTrack(c.w, world, Math.max(c.s, 0), clamp(c.t.lane || 0, -4, 4)); if (c.ai) c.ai.stuck = 0; }
function progress(c, dt) { const l = world.locate(c.w.p[0], c.w.p[1]); if (l.s >= 0) { let d = l.s - c.s; d -= world.N*Math.round(d/world.N); if (Math.abs(d) < 40) { c.prog += d; } c.s = l.s; } if (goT >= 0 && !c.done) c.lapT += dt; const n = Math.floor(c.prog/world.N); if (n > c.laps) { c.laps = n; c.times.push(c.lapT); if (c === me && (!best || c.lapT < best)) best = c.lapT; c.lapT = 0; if (cars.length > 1 && n >= LAPS && !c.done) { c.done = clock; c.place = cars.filter(x => x.done).length; if (c === me) doneT = 1; } } }
function driverTick(dt) {
  const u = input.poll(dt), w = me.w, hit = c => u.hit.has(c); slow = u.slow ? .18 : 1;
  if (hit('Escape')) { mode = mode === 'run' ? 'menu' : cars.length ? 'run' : 'menu'; $('help').style.display = mode === 'menu' ? '' : 'none'; if (mode === 'menu') snd.quiet(); }
  if (hit('KeyC')) { camMode = (camMode+1)%4; camPos = null; } if (hit('KeyM')) snd.mute(); if (hit('KeyR')) putBack(me); if (hit('KeyT')) auto = !auto;
  if (hit('KeyE')) { auto = false; w.setGait(w.gait+1); } if (hit('KeyQ')) { auto = false; w.setGait(w.gait-1); }
  let { throttle, brake, steer, strafe, jump } = u; if (goT < 0 || me.done) { throttle = 0; brake = 1; jump = 0; steer = me.done ? steer : 0; strafe = 0; }
  if (auto && goT >= 0 && !me.done) {                             // hold the brake at rest to back up, as in a car game
    revT = brake > .5 && Math.abs(w.speed) < .5 && w.gait ? revT + dt : 0; if (revT > .35) w.setGait(0);
    if (w.gait === 0) { if (throttle > .1 && w.speed > -1.2) w.setGait(1); else [throttle, brake] = [brake, throttle]; } else autoGait(w, dt, throttle);
  }
  Object.assign(w.input, { throttle, brake, steer, strafe, jump });
}
// ---- cameras ----
let camPos = null, orbit = 2.4; const chase = new Chase(); const look = new T.Vector3(), v3 = (x, y, z) => new T.Vector3(x, z, -y);
function camera(dt) {
  if (mode === 'menu') { orbit += dt*.25; const p = me.w.p, r = 5.6, t = v3(p[0], p[1], p[2]-.1), e = v3(p[0]+Math.cos(orbit)*r, p[1]+Math.sin(orbit)*r, p[2]+1.5); cam.fov = 50; cam.position.copy(e); cam.lookAt(t); cam.setViewOffset(innerWidth, innerHeight, innerWidth > 1100 ? -innerWidth*.2 : 0, 0, innerWidth, innerHeight); cam.updateProjectionMatrix(); camPos = null; return; } if (cam.view) cam.clearViewOffset();
  const w = me.w, f = Math.atan2(w.R[3], w.R[0]), p = w.p, v = w.speed, c = Math.cos(f), s = Math.sin(f); let tp, tl, fov = 58 + clamp(v, 0, 30)*.5;
  const C = chase.update(w, (x, y) => world.ground(x, y));
  if (camMode === 0) { cam.position.copy(v3(...C.eye)); look.copy(v3(...C.look)); cam.fov = C.fov; cam.lookAt(look); cam.rotateZ(C.roll); cam.updateProjectionMatrix(); camPos = null; return; }
  else if (camMode === 1) { const e = w.spec.sprawl ? [w.spec.id === 'roach' ? .75 : .5, 0, .72] : [.5, 0, .82], q = k => p[k]+w.R[k*3]*e[0]+w.R[k*3+2]*e[2]; cam.position.copy(v3(q(0), q(1), q(2))); tl = v3(p[0]+c*14, p[1]+s*14, p[2]+w.R[6]*8-.4); look.copy(tl); cam.fov = 78; cam.lookAt(look); cam.rotateZ(-Math.asin(clamp(w.R[7], -.9, .9))*.5); cam.updateProjectionMatrix(); camPos = null; return; }
  else if (camMode === 2) { const sd = w.spec.sprawl ? 6.4 : 5.4; const q = C.a, c = Math.cos(C.yaw), s = Math.sin(C.yaw); tp = v3(q[0]+s*sd+c*.4, q[1]-c*sd+s*.4, q[2]+.35); tl = v3(q[0]+c*.2, q[1]+s*.2, q[2]-.25); fov = 48; }
  else { const S = Math.round((me.s+14)/42)*42, q = world.at(S); tp = v3(q.x-q.ty*11, q.y+q.tx*11, q.h+3); tl = v3(p[0], p[1], p[2]); fov = clamp(900/Math.max(tp.distanceTo(tl), 8), 16, 60); }
  const g = world.height(tp.x, -tp.z)+.7; if (tp.y < g) tp.y = g;
  if (!camPos || camPos.distanceTo(tp) > 40) { camPos = tp.clone(); look.copy(tl); } const hard = 60; camPos.lerp(tp, 1-Math.exp(-dt*hard)); look.lerp(tl, 1-Math.exp(-dt*(camMode === 2 ? 60 : 12)));
  cam.position.copy(camPos); cam.fov += (fov-cam.fov)*Math.min(1, dt*5); cam.lookAt(look); cam.updateProjectionMatrix();
}
// ---- HUD ----
const fc = $('feet').getContext('2d'), mc = $('map').getContext('2d'), hist = []; let hT = 0;
const fmt = t => t == null ? '–' : `${t/60|0}:${(t%60).toFixed(1).padStart(4, '0')}`;
function hud(dt) {
  const w = me.w; $('mph').textContent = Math.abs(w.speed*2.237).toFixed(0); w.gaits.forEach((g, i) => $('g'+g.key).classList.toggle('on', i === w.gait)); $('box').textContent = auto ? 'auto' : 'manual';
  const bar = (b, x, t, txt) => { $(b).style.transform = `scaleX(${clamp(x, 0, 1)})`; $(t).textContent = txt; }; bar('bR', w.rpm/11000, 'tR', `${(w.rpm/1000).toFixed(1)}k`); bar('bC', w.cadence/6, 'tC', `${Math.max(0, w.cadence).toFixed(1)} Hz`); const st = Math.abs(w.ratio*w.duty); bar('bS', st/w.spec.strokeMax, 'tS', `${st.toFixed(2)} m`); const gy = 1-Math.max(...w.gyroH.map(Math.abs))/w.spec.gyro.store; bar('bG', gy, 'tG', `${Math.max(0, gy*100).toFixed(0)}%`); $('bG').style.background = gy < .3 ? 'var(--hot)' : '';
  hT += dt; while (hT > 1/90) { hT -= 1/90; hist.push(w.legs.map(L => L.contact ? clamp(L.load/9000, .25, 1) : 0)); if (hist.length > 200) hist.shift(); }
  fc.clearRect(0, 0, 460, 168); fc.font = '600 25px "Arial Narrow",Arial,sans-serif'; fc.textBaseline = 'middle'; const rh = 168/w.n; if (w.n > 4) fc.font = `600 ${w.n > 6 ? 19 : 23}px "Arial Narrow",Arial,sans-serif`; w.spec.legNames.forEach((n, i) => { const L = w.legs[i], down = L.limp > 0; fc.fillStyle = down ? '#ff5a3c' : '#f3ead699'; fc.fillText(n, 0, rh*(i+.5), 104); fc.fillStyle = '#ffffff14'; fc.fillRect(112, rh*(i+.14), 348, rh*.72); if (L.strain > .04) { fc.fillStyle = down ? '#ff3b1fb0' : `rgba(255,59,31,${.25+.35*L.strain})`; fc.fillRect(112, rh*(i+.14), 348*(down ? 1 : L.strain), rh*.72); } }); hist.forEach((h, x) => h.forEach((q, i) => { if (q) { fc.fillStyle = `rgba(255,138,42,${q})`; fc.fillRect(112+(x+200-hist.length)*1.74, rh*(i+.14), 2.2, rh*.72); } }));
  const order = [...cars].sort((a, b) => (b.done ? 1e6-b.place : b.prog)-(a.done ? 1e6-a.place : a.prog)), pos = order.indexOf(me)+1; $('pos').innerHTML = (cars.length > 1 ? `<b>${pos}</b> of ${cars.length}<br>Lap ${Math.min(me.laps+1, LAPS)} of ${LAPS}<br>` : `Lap ${me.laps+1}<br>`) + `${fmt(me.lapT)}<br><span class="lab">Best ${fmt(best)}</span>`;
  mc.clearRect(0, 0, 380, 360); const mx = p => [(p[0]+205)*.93, 330-(p[1]+145)*1.02]; mc.lineJoin = 'round'; const path = () => { mc.beginPath(); for (let i = 0; i <= world.N; i += 4) mc.lineTo(...mx([world.at(i).x, world.at(i).y])); mc.closePath(); }; path(); mc.strokeStyle = '#1c1a17c0'; mc.lineWidth = 15; mc.stroke(); mc.strokeStyle = '#f3ead6'; mc.lineWidth = 5; mc.stroke(); mc.strokeStyle = '#ff8a2a'; mc.lineWidth = 6; for (const c of world.sections) { mc.beginPath(); for (let i = 0; i <= c.len; i += 4) mc.lineTo(...mx([world.at(c.s0+i).x, world.at(c.s0+i).y])); mc.stroke(); }
  for (const c of [...cars].reverse()) { mc.beginPath(); mc.arc(...mx(c.w.p), c === me ? 9 : 7, 0, 7); mc.fillStyle = c.t.css; mc.fill(); mc.lineWidth = 3; mc.strokeStyle = '#1c1a17'; mc.stroke(); }
  const near = world.sections.find(c => { const d = ((c.s0-me.s)%world.N+world.N)%world.N; return d < 45 || d > world.N-c.len; }); if (near) $('sec').textContent = near.name; $('sec').style.opacity = near && mode === 'run' ? 1 : 0;
  $('dash').style.visibility = $('pos').style.visibility = mode === 'menu' ? 'hidden' : ''; let msg = ''; if (mode === 'run') { if (goT < 0) msg = goT > -3 ? Math.ceil(-goT) : ''; else if (goT < .9 && cars.length > 1) msg = 'Go'; if (me.done) msg = `${['', 'First', 'Second', 'Third', 'Fourth'][me.place]}<small>${fmt(me.times.reduce((a, b) => a+b, 0))} total. Press Esc to race again.</small>`; else if (w.upset > 1) msg = '<small>On your lid. Press R to get back on course.</small>'; } if ($('msg').innerHTML !== msg) $('msg').innerHTML = msg;
}
function sim(dt) {
  acc += dt; let n = Math.min(Math.floor(acc/H), 60); acc = n === 60 ? 0 : acc - n*H; if (!n) return;
  const tick = n*H; clock += tick; goT += tick;
  for (const c of cars) { if (c.ai) { if (goT < 0) Object.assign(c.w.input, { throttle: 0, brake: 1, steer: 0 }); else if (c.ai.update(tick)) putBack(c); if (c.done) Object.assign(c.w.input, { throttle: 0, brake: 1 }); } }
  for (let i = 0; i < n; i++) { for (const c of cars) { c.w.ext.fill(0); } for (let a = 0; a < cars.length; a++) for (let b = a+1; b < cars.length; b++) { bump(cars[a].w, cars[b].w); }
    stepAll(cars.map(c => c.w), H);
    for (const c of cars) { for (const L of c.w.legs) if (L.contact && !L.was && L.air > .03) { const p = clamp(L.impact*(.4+Math.abs(c.w.speed)/22), .1, 1); view.footfall(L, p); snd.thump(p, Math.hypot(c.w.p[0]-me.w.p[0], c.w.p[1]-me.w.p[1])); } for (const L of c.w.legs) L.air = L.contact ? 0 : (L.air || 0) + H; }
    for (const c of cars) if (c.w.clash) { const { p, F } = c.w.clash; c.w.clash = null; view.spark(p[0], p[1], p[2], 14); snd.clack(clamp(F/9000, .3, 1), Math.hypot(p[0]-me.w.p[0], p[1]-me.w.p[1])); }
    for (const c of cars) { if (c.w.jumped) { c.w.jumped = false; if (c === me) snd.spring(c.w.power2); view.puff(c.w.p[0], c.w.p[1], world.height(c.w.p[0], c.w.p[1]), 10, 1.4); } for (const L of c.w.legs) if (L.broke) { L.broke = false; view.puff(L.knee[0], L.knee[1], L.knee[2]-.08, 9, 1.1); snd.crack(c === me ? 1 : .6, Math.hypot(c.w.p[0]-me.w.p[0], c.w.p[1]-me.w.p[1])); } } }
  for (const c of cars) { progress(c, tick); if (c.w.p[2] < world.height(c.w.p[0], c.w.p[1])-3 || !isFinite(c.w.p[0])) putBack(c); for (const L of c.w.legs) if (L.contact && L.slip > 1.5 && Math.random() < .3) view.puff(L.foot[0], L.foot[1], L.foot[2]-.06, 1, .8); }
}
function draw(dt) { for (const c of cars) c.m.update(dt); camera(Math.max(dt, 1e-3)); view.tick(dt); const p = me.w.p; view.sun.target.position.set(p[0], p[2], -p[1]); view.sun.position.set(p[0]-44, p[2]+38, -p[1]+40); hud(dt); R.render(view.scene, cam); }
let last = performance.now(); const perf = { sim: 0, frame: 0 };
function frame(t) { requestAnimationFrame(frame); const dt = Math.min(.05, (t-last)/1000); last = t; driverTick(dt); const a = performance.now(); if (mode === 'run') { sim(dt*slow); snd.engine(me.w.rpm, me.w.input.throttle); } const b = performance.now(); draw(mode === 'run' ? dt*slow : dt); perf.sim += ((b-a)-perf.sim)*.05; perf.frame += (dt*1000-perf.frame)*.05; }
pick(); setup(4); requestAnimationFrame(frame);
// test hook: advance deterministically without waiting for frames
window.derby = { start: (n, id, f) => { if (id) mine = id; if (f) field = f; pick(); start(n); }, pick: id => { mine = id; pick(); setup(4); }, perf, get cars() { return cars; }, get mode() { return mode; }, run(secs, drive) { for (let t = 0; t < secs; t += 1/60) { if (drive === 'ai') { me.ai2 ||= new Rival(me.w, world, { skill: 1, lane: 1 }); if (goT >= 0) { if (me.ai2.update(1/60)) putBack(me); } } else if (drive) Object.assign(me.w.input, drive); sim(1/60); } }, cam(n) { camMode = n; camPos = null; }, draw, info: () => ({ calls: R.info.render.calls, tris: R.info.render.triangles }) };
