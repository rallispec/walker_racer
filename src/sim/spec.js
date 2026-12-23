// Everything tunable about the machine. SI units; body frame x forward, y left, z up.
export const LEGS = ['LF', 'RF', 'LH', 'RH'];

export const SPEC = {
  mass: 560, inertia: [150, 330, 400],            // chassis about its own centre of mass
  hip: [[1.2, 0.987, 0.191], [1.2, -0.987, 0.191], [-1.2, 0.987, 0.191], [-1.2, -0.987, 0.191]],
  knee: [1, 1, 1, 1],                             // sign of knee bend (+1 = shin trails)
  L1: 0.84, L2: 0.88, mThigh: 8, mShin: 3.5, footR: 0.07,
  ride: 1.12,                                     // hip height the lift cams aim for
  strokeMax: 1.95,                                // longest foot sweep in stance
  Kx: 223100, Dx: 3226,                            // drive-cam follower (stiff)
  Kz: 82000, Dz: 4863, DzSwing: 1061, slipBand: 0.8241, yawGyro: 1.8, yawInt: 2.474, // lift-cam follower = the suspension
  Kyaw: 30e3, Dyaw: 900, Jyaw: 3,                 // kingpin
  // engine, all referred to the camshaft through a fixed reduction
  reduction: 30, Je: 0.045, Jcam: 6, powerPeak: 620e3, torqueMax: 900,
  clutchD: 5000, clutchCap: 16000, camBrake: 14000,
  govern: 9, accMax: 15, brakeMax: 16, brakeBite: 4, brakeDuty: 1,                       // fastest the CVT may change foot speed, m/s^2
  level: { kp: 0.5496, kd: 0.09938, max: 0.20 },       // gyro valve trimming leg lengths
  gyro: { kp: 24000, kd: 3800, torque: 8000, store: 2600 }, // balance flywheels, N m and N m s
  lean: 0.172, leanMax: 0.25, leanAir: 0, leanLag: 0.08, crouch: 0.08, bite: 0.4, turnDuty: 0.25, counter: 0, cornerSlip: 0, rearCalm: 0,                                     // rad of lean per g of cornering
  rebound: { free: 0.5, hold: 10000, rise: 0.5, over: 1, light: 0.1 },
  tough: { load: 4.4, crush: 9, snag: 0.4, trip: 60, skid: 5, scrub: 0.5, knock: 8, hard: 2, knot: 3, out: 0.7 }, stall: 0.8,      // when a leg gives way. load, snag: times the machine's weight; skid: m/s; out: s
  jump: { wind: 0.45, squat: 0.24, reach: 0.20, time: 0.25, rise: 5.2, wait: 0.35, enough: 0.5 },
  soil: { skin: 600, bear: 9500, side: 9000, suck: 4000 },               // soft ground under one foot: N, then N per metre sunk
  airGyro: { kp: 14000, kd: 4200, torque: 7000, store: 2600 },          // insects only, and only off the ground
  cda: 0.9, latG: 0.6861, steerLag: 0.1312, vMemFall: 3, airLock: 0.3, catch: 0.24, radiusMin: 5.5,
};

// Phase = when in the camshaft turn each foot lands, LEGS order. duty = fraction of the turn on the ground.
// push = how hard the lift cam drives the stance leg down; overlap = matched-speed margin around stance.
export const GAITS = [
  { key: 'R', name: 'Reverse', phase: [0.25, 0.75, 0.0, 0.5], duty: 0.64, lift: 0.28, push: 1.1, overlap: 0.05, f: [1.2, 2.2] },
  { key: 'W', name: 'Walk',    phase: [0.25, 0.75, 0.0, 0.5], duty: 0.64, lift: 0.46, push: 1.1, overlap: 0.05, f: [1.2, 2.4] },
  { key: 'T', name: 'Trot',    phase: [0, 0.5, 0.5, 0], duty: 0.48, lift: 0.32, push: 1.02, overlap: 0.05, f: [1.8, 3.2] },
  { key: 'C', name: 'Canter',  phase: [0.6922, 0.3753, 0.3461, 0], duty: 0.33, lift: 0.34, push: 1.12, overlap: 0.024, f: [2.2, 3.9] },
  { key: 'G', name: 'Gallop',  phase: [0.544, 0.023, 0, 0.479], duty: 0.206, lift: 0.471, push: 1.27, overlap: 0.0324, early: 0.0626, f: [2.8, 4.65] },
];
Object.assign(SPEC, {                          // hips roll sideways and swing: a real quadruped leg, so feet can be placed anywhere
  direct: true, hipRoll: true, foot: [[1.2, 1.15], [1.2, -1.15], [-1.2, 1.15], [-1.2, -1.15]], sideThrow: 0.45, Ky: 148e3, Dy: 2090, slipBand: 0.7, rearCalm: 0, yawInt: 2.8, catch: 0.25,
  latG: 1.32, lean: 0.196, leanMax: 0.3, bite: 0.5, airLock: 0.1, steerLag: 0.06, crouch: 0.07, cornerSlip: 0.38, turnDuty: 0.33, counter: 0.415, yawGyro: 2.16 });
Object.assign(SPEC, { id: 'hound', name: 'Hound', legsText: 'Four legs', gaits: GAITS, legNames: ['Left front', 'Right front', 'Left hind', 'Right hind'], pivot: 0.42, shift: { up: [0, 4.5, 10, 18, 99], down: [0, 0, 2.6, 7.5, 14] }, topSpeed: 46 });

// ---- sprawled machines ----
// mount = direction each leg points; foot = where it rests, both in the body frame. The swing joint at the body does the driving, as in an insect.
const pair = (x, y, z) => [[x, y, z], [x, -y, z]], sprawl = (hips, feet) => ({
  sprawl: true, direct: true, hipRoll: false, hip: hips.flatMap(h => pair(...h)), foot: feet.flatMap(f => pair(...f)), knee: hips.flatMap(() => [1, 1]),
  mount: hips.flatMap((h, i) => { const a = Math.atan2(feet[i][1]-h[1], feet[i][0]-h[0]); return [a, -a]; }),
});
const alt = (...left) => left.flatMap(p => [p % 1, (p + 0.5) % 1]);          // front to back on the left; the right side runs half a turn later
const noGyro = { kp: 0, kd: 0, torque: 0, store: 1 };                        // wide stance, always three or more feet to stand on

export const ROACH = { ...SPEC, id: 'roach', name: 'Roach', legsText: 'Six legs',
  mass: 520, inertia: [110, 330, 390], ...sprawl([[0.95, 0.42, 0], [0, 0.5, 0], [-0.95, 0.42, 0]], [[1.9, 1.4], [0, 1.95], [-1.9, 1.4]]),
  L1: 1.0, L2: 1.5, mThigh: 6, mShin: 3, ride: 0.8, strokeMax: 1.95, Kx: 190e3, Dx: 3000, Kz: 70e3, Dz: 4200, DzSwing: 700, Jyaw: 1.5,
  gyro: noGyro, lean: 0.17, latG: 1.6, leanMax: 0.28, bite: 0.55, steerLag: 0.06, Ky: 0, Dy: 0, turnDuty: 0.25, counter: 0, cornerSlip: 0, radiusMin: 4, pivot: 0.45, sideThrow: 0.7, airLock: 0, yawGyro: 1.2, topSpeed: 46,
  shift: { up: [0, 3.4, 7.6, 14.5, 99], down: [0, 0, 2, 5.6, 11.5] },
  legNames: ['Left front', 'Right front', 'Left mid', 'Right mid', 'Left hind', 'Right hind'],
  hull: [[1.6,.3,-.12],[1.6,-.3,-.12],[-1.7,.35,-.12],[-1.7,-.35,-.12],[0,.45,-.24],[0,-.45,-.24],[.1,.35,.8],[.1,-.35,.8]],
  gaits: [
    { key: 'R', name: 'Reverse', phase: alt(0, .5, 0),         duty: 0.55, lift: 0.30, push: 1.1, overlap: 0.05, f: [1.4, 2.8] },
    { key: 'W', name: 'Wave',    phase: alt(.667, .333, 0),    duty: 0.75, lift: 0.42, push: 1.05, overlap: 0.03, f: [1.4, 2.6] },
    { key: 'P', name: 'Ripple',  phase: alt(.6, .3, 0),        duty: 0.68, lift: 0.30, push: 1.05, overlap: 0.04, f: [1.9, 3.2] },
    { key: 'T', name: 'Tripod',  phase: alt(0, .5, 0),         duty: 0.46, lift: 0.32, push: 1.05, overlap: 0.04, f: [2.2, 4.0] },
    { key: 'S', name: 'Sprint',  phase: alt(0, .5, 0),         duty: 0.137, lift: 0.381, push: 0.927, overlap: 0.0474, early: 0.0543, f: [2.8, 4.9] },
  ] };

export const HUNTSMAN = { ...ROACH, id: 'huntsman', name: 'Huntsman', legsText: 'Eight legs',
  mass: 540, inertia: [130, 300, 370], ...sprawl([[0.72, 0.4, 0], [0.27, 0.52, 0], [-0.27, 0.52, 0], [-0.72, 0.4, 0]], [[2.15, 1.35], [0.75, 2.05], [-0.75, 2.05], [-2.15, 1.35]]),
  L1: 1.15, L2: 1.75, shift: { up: [0, 3.4, 7.6, 14, 99], down: [0, 0, 2, 5.6, 11] }, mThigh: 5, mShin: 2.5, ride: 0.88, strokeMax: 1.95, Kz: 56e3, Dz: 3400, DzSwing: 550,
  latG: 1.6, lean: 0.2, radiusMin: 3.6, sideThrow: 0.85, topSpeed: 42,
  legNames: ['Left 1', 'Right 1', 'Left 2', 'Right 2', 'Left 3', 'Right 3', 'Left 4', 'Right 4'],
  gaits: [
    { key: 'R', name: 'Reverse',  phase: alt(0, .5, 0, .5),     duty: 0.55, lift: 0.32, push: 1.1, overlap: 0.05, f: [1.4, 2.8] },
    { key: 'W', name: 'Wave',     phase: alt(.75, .5, .25, 0),  duty: 0.78, lift: 0.46, push: 1.05, overlap: 0.03, f: [1.4, 2.6] },
    { key: 'P', name: 'Ripple',   phase: alt(.2, .8, .4, 0),    duty: 0.62, lift: 0.40, push: 1.05, overlap: 0.04, f: [1.9, 3.2] },
    { key: 'T', name: 'Tetrapod', phase: alt(0, .5, 0, .5),     duty: 0.46, lift: 0.34, push: 1.05, overlap: 0.04, f: [2.2, 3.9] },
    { key: 'S', name: 'Sprint',   phase: alt(0, .5, 0, .5),     duty: 0.182, lift: 0.394, push: 1.11, overlap: 0.0216, early: 0.0376, f: [2.8, 4.95] },
  ] };
export const MACHINES = { hound: SPEC, roach: ROACH, huntsman: HUNTSMAN };


// Footwork found by tools/launch.mjs searches: long strides, slow legs. early = the foot is already sweeping back this much of a turn before it lands.
Object.assign(SPEC, { strokeMax: 2.05, Kx: 197000, Dx: 9000, Kz: 85600, DzSwing: 482, Dz: 2500, slipBand: 2.12, govern: 48.6, yawGyro: 1, yawInt: 4.15, L1: 0.947, L2: 1.08, ride: 1.18, cda: 0.55, accMax: 24, powerPeak: 900e3, torqueMax: 1100, mThigh: 6.5, mShin: 2.6 }); SPEC.shift = { up: [...SPEC.shift.up.slice(0, 3), 13.5, 99], down: [...SPEC.shift.down.slice(0, 4), 10.5] };
Object.assign(ROACH, { strokeMax: 2.3, Kx: 198000, Dx: 4730, Kz: 140000, DzSwing: 400, Dz: 4310, slipBand: 2.82, govern: 67.9, yawGyro: 1, yawInt: 0.28, cda: 0.55, accMax: 24, powerPeak: 900e3, torqueMax: 1100, Ky: 0, Dy: 0 }); ROACH.shift = { up: [...ROACH.shift.up.slice(0, 3), 13.8, 99], down: [...ROACH.shift.down.slice(0, 4), 10.8] };
Object.assign(HUNTSMAN, { strokeMax: 1.62, Kx: 150000, Dx: 5820, Kz: 78800, DzSwing: 400, Dz: 3350, slipBand: 2.02, govern: 59.8, yawGyro: 1, yawInt: 4.63, cda: 0.55, accMax: 24, powerPeak: 900e3, torqueMax: 1100, Ky: 0, Dy: 0 }); HUNTSMAN.shift = { up: [...HUNTSMAN.shift.up.slice(0, 3), 11.1, 99], down: [...HUNTSMAN.shift.down.slice(0, 4), 8.7] };

ROACH.tough = { ...SPEC.tough, load: 6.5, knock: 6 }; HUNTSMAN.tough = { ...SPEC.tough, load: 4, crush: 12, knock: 3.5 };          // the Roach's stiff legs take sharper knocks

// Tuned by tools/tune.mjs on speed, cornering and braking together.
Object.assign(SPEC, { yawGyro: 3.91, Dx: 9000, Dz: 3110, counter: 0.364, latG: 1.28, Dy: 8020, airLock: 0.08, catch: 0.222, Kz: 74200, crouch: 0.00626, cornerSlip: 0.574, vMemFall: 5.57, slipBand: 1.69, brakeBite: 3.18, bite: 0.773, steerLag: 0.0656, Kx: 194000, DzSwing: 482, strokeMax: 2.01, lean: 0.143, brakeDuty: 1.2, turnDuty: 0.339, yawInt: 4.58, rearCalm: -0.134, Ky: 108000 });
Object.assign(SPEC.gaits[3], { lift: 0.353, push: 0.967, overlap: 0.0209, early: 0.02, duty: 0.301 });
Object.assign(SPEC.gaits[4], { early: 0.0638, duty: 0.206, overlap: 0.0324, lift: 0.471, push: 1.31 });
Object.assign(ROACH, { Kz: 140000, Dz: 2870, DzSwing: 456, yawGyro: 2.66, latG: 1.69, lean: 0.11, turnDuty: 0.212, cornerSlip: 0.598, catch: 0.356, slipBand: 1.23, brakeBite: 2.34, bite: 0.31, strokeMax: 2.3, airLock: 0, steerLag: 0.067, Dx: 6150, yawInt: 0.803, rearCalm: -0.187, counter: 0.53, vMemFall: 2.4, brakeDuty: 0.917, crouch: 0.0714 });
Object.assign(ROACH.gaits[3], { push: 0.9, early: 0.0281, duty: 0.395, overlap: 0.0479, lift: 0.329 });
Object.assign(ROACH.gaits[4], { lift: 0.39, overlap: 0.0384, push: 0.919, early: 0.0493, duty: 0.15, f: [2.8,5.27] });
Object.assign(HUNTSMAN, { latG: 1.7, crouch: 0.0863, cornerSlip: 0, catch: 0.21, Kz: 85400, steerLag: 0.0496, turnDuty: 0.0733, Kx: 147000, Dz: 3200, brakeDuty: 0.594, bite: 0.713, yawInt: 5, brakeBite: 6, Dx: 6450, DzSwing: 451, rearCalm: -0.11, vMemFall: 1.63, slipBand: 2.55, airLock: 0 });
Object.assign(HUNTSMAN.gaits[3], { overlap: 0.0422, early: 0.0642, duty: 0.39, lift: 0.329 });
Object.assign(HUNTSMAN.gaits[4], { early: 0.0432, duty: 0.185, push: 1.13, overlap: 0.02, lift: 0.486, f: [2.8,4.94] });
SPEC.girth = 1.7; ROACH.girth = 2.1; HUNTSMAN.girth = 2.2;                  // how wide a gap it wants, half width: rivals use it to pick a way through

// where the rivet gun sits, in the body frame
SPEC.gun = [1.25, -.36, .78]; ROACH.gun = [1.05, -.34, .62]; HUNTSMAN.gun = [.85, -.34, .66];
