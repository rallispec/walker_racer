# Camshaft Derby

A racing sim for legged machines with one engine: the Hound (four legs), the Roach (six) and the Huntsman (eight). Run it with `npm install`, then `npm run dev`, and open http://localhost:5190.

## The machine

    engine -> clutch -> camshaft -> four cam drums -> four legs
                          |
                CVT sets the throw; the gait selector sets each drum's timing

| Part | What it does | Where |
|---|---|---|
| CVT | Changes *throw*: metres of ground per camshaft turn. Works like a snowmobile belt: revs above the target lengthen the throw, revs below shorten it. Reverse is throw past zero. | `controls()` |
| Gait selector | Re-phases the four drums and changes how long each foot stays down (duty), like variable valve timing. Shorter duty means a higher top speed and less grip. | `GAITS` in `spec.js` |
| Steering | One curvature sets each foot's path directly: direction, and a longer throw for the outside legs. The legs stay in step, which a speed differential would not allow. Lock is limited by speed (`latG`), and comes back as soon as you brake. | `controls()` |
| Speed | Long strides, slow legs. The CVT lengthens the stride quickly (`govern`) and the foot is already sweeping backward before it lands (`early`), so a landing does not act as a brake. | `controls()`, `lobes()` |
| Lean | Outside legs reach, inside legs tuck, the body drops, and claws bite harder the further the body really leans into the turn (`lean`, `leanMax`, `crouch`, `bite`). Drive slip eases off in corners so the feet hold sideways (`cornerSlip`). | `controls()`, `collide()` |
| Buckling | Each leg gathers strain from overload, snags in mid-swing, sideways drag and knocks from other legs. At full strain its springs let go for 0.7 s, so it folds and trails (`tough`). | `wear()` |
| Bump launches | A planted leg can only stretch so fast, and when the body is already rising faster than the ground, planted legs go light instead of pushing on (`rebound`). Off while jumping. `tools/kick.mjs` counts launches. | `walker.js` |
| Tangling | Thighs, shins and bodies of different machines are solid. Machines that touch are solved together, and each crossed pair of legs remembers its side, so legs cannot pass through each other and can knot. A blocked leg's drive slips (`stall`) while the others keep running. A leg that stays caught for 3 s (`tough.knot`) folds and slips free. | `tangle.js`, `stepAll()` |
| Jump | Squat while held, then every planted leg fires until the machine is rising at a set speed (`jump`). The insects have small steadying gyros that only work off the ground. | `controls()` |
| Tail catch | Steers into a slide once the tail steps out (`counter`). Hound only. | `controls()` |
| Brake | Shortens the throw so the feet drag back, keeps feet down longer, and holds the camshaft. | `controls()` |
| Lift cam | Drives the planted leg down and lifts the swinging one, through a spring and a damper that only works under load. | `lobes()`, `step()` |
| Claws | Bite only when the leg is planted, so a swinging foot slides over a log. | `collide()` |
| Balance gyros | Limited torque and limited stored momentum. Use it all up and you fall over. | `spec.js` `gyro` |

## The insects

Every machine has three joints per leg, and each foot is pushed by its own cams in x, y and z, so it can be thrown in any direction, including sideways. The Hound's first joint rolls the leg outward, like a real quadruped's hip. The Roach's and Huntsman's legs sprawl and their first joint swings fore and aft, which is what drives them. The insects have no balance gyros: a wide stance and three or more planted feet do that job in every gait up to Tripod or Tetrapod. Sprint has short moments with every foot in the air.

Gaits are the ones insects and spiders use: a wave running from back to front, a ripple, then alternating tripods (or tetrapods with eight legs), and the same pattern with an airborne phase as Sprint.

To add a machine, copy `ROACH` in `spec.js`: hips, foot positions, leg lengths and gait table. The solver takes any number of legs.

## The physics

`src/sim/walker.js` solves every degree of freedom together at 960 Hz: chassis (6), camshaft, engine and three joints per leg. That is 20 with four legs, 26 with six, 32 with eight. It has no graphics in it and runs in plain Node. Legs are pushed by the cams through springs, never posed. The reaction goes back into the camshaft, so load really does pull the engine down. The driver aids (steering gyro, levelling valves, balance gyros) are extra devices with limits, and are not needed to keep the solver stable.

Simplified: feet are points, legs do not hit each other, the lower legs do not touch the ground between knee and foot, trees are scenery, and walker-to-walker contact is two soft spheres each.

## Tuning

All numbers are in `src/sim/spec.js`. Good ones to feel: `latG` (how much lock you get at speed), `steerLag`, `gyro`, `Kz` and `Dz` (suspension), `brakeBite`, and each gait's `duty`, `lift` and `f` (cadence range).

    npm test                                  physics audit, spin-outs, stopping distance and laps for every machine
    node tools/physics.mjs                    momentum, energy, weight and step-size checks against independent sums
    node tools/flat.mjs shift roach           one flat-ground scenario, printed once a second
    node tools/brake.mjs hound sweep          compare brake settings
    node tools/launch.mjs                     top speed, 0-30/60/90, strides a second
    node tools/jump.mjs                       height, length and landing of jumps
    node tools/clash.mjs                      machines tangling: momentum, leaning, four in a heap, driving alone unchanged
    node tools/camera.mjs                     how much the chase view shakes, against the old camera
    node tools/turnin.mjs                     how hard each machine turns and leans at 30, 45, 65 and 90 mph
    node tools/tune.mjs hound 50 best.json    search on speed, corners and braking together; copy the numbers you like into spec.js

The tuner carries on from the json file if it exists. Walkers are chaotic, so never trust a single run: the tools repeat each case with small changes.

## Publishing

`npm run demo` writes `dist/`, a folder of plain files with the race as its front page. Drop that folder on any static host. If you have the optional bought art it goes in as one encrypted pack: read `ART.md` first. Credits are in `public/credits.html`.

## The race

`http://localhost:5190/race.html` is the game proper: two laps of a 1 mile bayou loop with no road, against three rivals, or a free run. It uses the same physics as the original page at `/`, which is kept as it was.

| File | What it is |
| --- | --- |
| `src/look/loop.js` | The course: `SECTIONS` lists each stretch with its width, height, roughness, rival speed and depth of soft ground. Ravines, gullies, boulders, logs, stumps and trees are all placed here. `tools/course.mjs roach` times every stretch; `tools/gaps.mjs` checks rivals clear the ravines. |
| Soft ground | `soft(x, y)` on a world is how deep the top is not solid; `soil` in `src/sim/spec.js` is how much each foot it carries, drags and sucks. A world without `soft` behaves exactly as before. `tools/ground.mjs hound` gives speeds on each kind of ground. |
| `src/sim/boiler.js` | The boost and the boiler: how much it gives, how fast it heats and cools, what a blown plug costs. All in `BOOST`. Rivals follow the same rules. |
| `src/look/arms.js` | The action button: boost, rivet gun, steam cloud, vent, and when rivals use them. No graphics. Tune the gun in `GUN`, the held cloud in `CLOUD`, the puff in `VENT`, and what holes cost in `LEAK` in `boiler.js`. |
| `src/look/armsview.js` | The guns, rivets in flight and the clouds. |
| `src/look/mud.js` | Mud that gives way: a fine mesh over Black Mud and the Root cellar pools, dug by the feet, slumping back. Only for show; the physics uses `soft`. |
| `src/look/steam.js` | Sound: single exhaust beats from the camshaft, footfalls by surface, valve, whistle. No steady tones. |
| `src/look/field.js` | Race logic with no graphics: grid, laps, order, rivals that move over to pass, solid trees and posts. Rival pace is `skill` in `RIVALS`. `tools/race.mjs` runs whole races. |
| `src/look/race.js` | The page: menu, cameras, read-outs, steam and splashes. |
| `src/look/hound.js`, `insects.js`, `kit.js`, `flatten.js` | The Hound; the Roach and Huntsman; the parts builder; cheap drawing for rivals. Camshafts, gears, cams, tappets and pistons are placed from the physics state. |
| `src/look/air.js`, `water.js` | Shared haze, sky, steam and spray; reflecting water with depth and footfall rings. |
| `src/look/stage.js`, `flora.js` | Ground, boulders, name boards, lamps, pump house, gantry, pipe bridges, stranded steamer, gasholder; cypress, swamp trees, grass. |

## Art

The race runs from a plain checkout. Grass and cattails are by Nicholas-3D, CC BY 4.0; see `public/swamp/FOLIAGE-CREDIT.md`. Trees, water plants, sticks, stones and the bark, mud and water textures are made in code by `src/look/standin.js`. The original art for those was bought and cannot be shared; `ART.md` says how to use it if you own it.

## Licence

The code is MIT; see `LICENSE`. That does not cover the grass and cattails, which stay CC BY 4.0, or the bought art, which is not here.
