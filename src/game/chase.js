// Stabilised chase camera. It never looks at the body directly: it follows a smooth stand-in that knows the machine's speed and turn rate,
// so it keeps up without lag but cannot follow anything as quick as a footfall. No graphics in here, so tools/camera.mjs can measure it.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Chase {
  constructor() { this.t = null; }
  reset(w) { this.t = w.time; this.a = [...w.p]; this.v = [w.v[0], w.v[1], w.v[2]]; this.dv = [0, 0, 0]; this.yaw = Math.atan2(w.R[3], w.R[0]); this.rate = 0; this.lift = 0; this.want = 0; this.slope = 0; this.sp = Math.hypot(w.v[0], w.v[1]); this.who = w; }
  update(w, height) {
    if (this.t === null || this.who !== w || w.time < this.t || Math.hypot(w.p[0]-this.a[0], w.p[1]-this.a[1]) > 14) this.reset(w);
    let left = Math.min(w.time - this.t, .1); this.t = w.time;                    // simulated time, so the camera and the machine never disagree about how long a frame was
    while (left > 1e-6) { const h = Math.min(left, 1/240); left -= h;
      for (let k = 0; k < 3; k++) { const q = k < 2 ? 7 : 3.5, g = k < 2 ? 3 : 2.2;      // up and down is calmer than along
        this.dv[k] += (q*q*(w.v[k]-this.v[k]) - 2*q*this.dv[k])*h; this.v[k] += this.dv[k]*h; this.a[k] += (this.v[k] + (w.p[k]-this.a[k])*g)*h; }
      let e = Math.atan2(w.R[3], w.R[0]) - this.yaw; e -= 2*Math.PI*Math.round(e/(2*Math.PI)); const q = 6; this.rate += (q*q*e - 2*q*this.rate)*h; this.yaw += this.rate*h;
      this.sp += (Math.hypot(this.v[0], this.v[1]) - this.sp)*h*3; this.slope += ((this.sp > 2 ? clamp(this.v[2]/this.sp, -.4, .4) : 0) - this.slope)*h*1.5;
    }
    const { a, sp } = this, big = w.spec.sprawl, d = (big ? 7.4 : 6.8) + Math.min(sp, 45)*.055, c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = clamp(this.rate, -1.2, 1.2)*1.5;
    const eye = [a[0]-c*d, a[1]-s*d, a[2]+2.5-this.slope*d*.7], need = Math.max(0, height(eye[0], eye[1])+1 - eye[2]), dt = 1/60;
    this.want += (Math.max(need, this.want-.8*dt)-this.want)*(1-Math.exp(-dt*8)); this.lift += (this.want-this.lift)*(1-Math.exp(-dt*5)); const up = Math.max(this.lift, need-.6); eye[2] += up;
    this.eye = eye; this.look = [a[0]+c*5-s*k, a[1]+s*5+c*k, a[2]+.4+this.slope*5*.7+up*.7]; this.roll = clamp(sp*this.rate/9.81, -1.2, 1.2)*.045; this.fov = 58 + Math.min(sp, 45)*.42;
    return this;
  }
}
