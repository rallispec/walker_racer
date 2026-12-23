// Driver inputs (keyboard + gamepad) and sound.
export class Input {
  constructor() { this.k = new Set(); this.hit = new Set(); this.steer = 0; this.side = 0; this.thr = 0; this.brk = 0; this.pb = []; this.pad = false;
    addEventListener('keydown', e => { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); if (!e.repeat) { this.k.add(e.code); this.hit.add(e.code); } }); addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear()); }
  poll(dt) {
    const h = (...c) => c.some(x => this.k.has(x)) ? 1 : 0, go = (a, b, up, dn) => a + Math.max(-dn*dt, Math.min(up*dt, b-a));
    const tgt = h('KeyA','ArrowLeft') - h('KeyD','ArrowRight'); this.steer = go(this.steer, tgt, tgt === 0 || tgt*this.steer < 0 ? 11 : 5.5, tgt === 0 || tgt*this.steer < 0 ? 11 : 5.5);
    this.thr = go(this.thr, h('KeyW','ArrowUp'), 5, 8); this.brk = go(this.brk, h('KeyS','ArrowDown'), 4, 9);
    this.side = go(this.side, h('KeyZ')-h('KeyX'), 5, 5); let side = this.side, s = this.steer, t = this.thr, b = this.brk; this.slow = h('KeyF'); let act = h('ShiftLeft','ShiftRight'); let jump = h('Space');
    const p = [...(navigator.getGamepads?.() || [])].find(x => x && x.mapping === 'standard'); 
    if (p) { const dz = x => Math.abs(x) < .1 ? 0 : (x - Math.sign(x)*.1)/.9, x = dz(p.axes[0]); if (x) s = -Math.sign(x)*Math.abs(x)**1.5; const y = dz(p.axes[2]); if (y) side = -y; t = Math.max(t, p.buttons[7].value); b = Math.max(b, p.buttons[6].value); this.slow ||= p.buttons[10].pressed; jump ||= +p.buttons[0].pressed; act ||= +p.buttons[2].pressed;
      const map = { 5: 'KeyE', 4: 'KeyQ', 3: 'KeyC', 1: 'KeyR', 2: 'KeyT', 9: 'Escape', 12: 'KeyH' }; for (const i in map) { const d = p.buttons[i]?.pressed; if (d && !this.pb[i]) this.hit.add(map[i]); this.pb[i] = d; } }
    const hit = this.hit; this.hit = new Set(); return { steer: s, strafe: side, throttle: t, brake: b, jump, act, hit, slow: this.slow };
  }
}
export class Sound {
  start() { if (this.c) { this.c.resume(); return; } let c; try { c = this.c = new AudioContext(); } catch { return; } this.out = c.createGain(); this.out.gain.value = .5; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.eg = c.createGain(); this.eg.gain.value = 0; this.lp.connect(this.eg).connect(this.out);
    this.os = [['sawtooth', .5, .5], ['square', 1, .22], ['sawtooth', 1.503, .2]].map(([t, m, g]) => { const o = c.createOscillator(), a = c.createGain(); o.type = t; a.gain.value = g; o.connect(a).connect(this.lp); o.start(); return [o, m]; });
    const n = this.noise = c.createBuffer(1, c.sampleRate*.3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; }
  engine(rpm, load) { if (!this.c) return; const t = this.c.currentTime; for (const [o, m] of this.os) o.frequency.setTargetAtTime(Math.max(18, rpm/60*2*m), t, .02); this.lp.frequency.setTargetAtTime(260 + rpm*.12 + load*1900, t, .04); this.eg.gain.setTargetAtTime(.07 + .13*load, t, .05); }
  thump(p, dist) { if (!this.c || dist > 45) return; const c = this.c, t = c.currentTime, g = c.createGain(), v = p/(1+dist*.16); g.gain.setValueAtTime(.55*v, t); g.gain.exponentialRampToValueAtTime(.001, t+.16); g.connect(this.out);
    const o = c.createOscillator(); o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(42, t+.12); o.connect(g); o.start(t); o.stop(t+.17); const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 900; s.connect(f).connect(g); s.start(t); s.stop(t+.1); }
  clack(p, dist) { if (!this.c || dist > 45) return; const c = this.c, t = c.currentTime, g = c.createGain(), v = p/(1+dist*.14); g.gain.setValueAtTime(.45*v, t); g.gain.exponentialRampToValueAtTime(.001, t+.22); g.connect(this.out); for (const f of [640, 1010, 1730]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f*(.94+Math.random()*.12); o.connect(g); o.start(t); o.stop(t+.23); } }      // metal on metal
  crack(p, dist) { if (!this.c || dist > 45) return; const c = this.c, t = c.currentTime, g = c.createGain(), v = p/(1+dist*.14); g.gain.setValueAtTime(.7*v, t); g.gain.exponentialRampToValueAtTime(.001, t+.28); g.connect(this.out);      // a leg letting go
    const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(500, t+.2); s.connect(f).connect(g); s.start(t); s.stop(t+.29); const o = c.createOscillator(), a = c.createGain(); o.type = 'square'; a.gain.value = .3; o.frequency.setValueAtTime(310, t); o.frequency.exponentialRampToValueAtTime(70, t+.2); o.connect(a).connect(g); o.start(t); o.stop(t+.25); }
  spring(p) { if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(420, t+.16); g.gain.setValueAtTime(.4*p, t); g.gain.exponentialRampToValueAtTime(.001, t+.3); o.connect(g).connect(this.out); o.start(t); o.stop(t+.31); }
  mute() { if (this.out) this.out.gain.value = this.out.gain.value ? 0 : .5; }
  quiet() { if (this.c) this.eg.gain.setTargetAtTime(0, this.c.currentTime, .1); }
}
