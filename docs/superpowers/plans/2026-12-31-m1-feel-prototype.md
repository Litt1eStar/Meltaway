# M1 Feel Prototype: Implementation Plan

> **For agents:** use `superpowers:executing-plans` (or `superpowers:subagent-driven-development` if the user asks for subagents). Follow `AGENTS.md`. Tick a box only when it is verified.

**Goal:** prove that shooting, squashing and merging blobs feels great, with three finished materials, on desktop and phone.

**Architecture:** a screen-free physics and game core in TypeScript, drawn by Three.js. Physics comes first with grey blobs, then merging, then a phone test, then materials.

**Tech stack:** TypeScript, Three.js (`WebGPURenderer` and TSL), Vite, Vitest, lil-gui.

**Design:** `docs/superpowers/specs/2026-12-31-material-merge-design.md`

---

## Progress

| Phase | Result you can see | Tasks | Status |
|---|---|---|---|
| 0. Setup | Project folder, agent files, Git | 0 | Done |
| 1. Grey blobs | You can aim, shoot and squash grey blobs | 1 to 8 | Done, Gate A passed |
| **Gate A** | **You decide: is the squish fun?** | | |
| 2. Merging | Blobs melt together, in all ten sizes | 9 to 12 | Done, Gate B passed |
| **Gate B** | **You decide: is the merge satisfying?** | | |
| 3. Phone | It runs well on your phone | 13 | Done, Gate C passed |
| **Gate C** | **We decide: is it fast enough for shaders?** | | |
| 4. Materials | Water, honey and liquid metal | 14 to 19 | Built and tested, judge at Gate D |
| 5. Polish | Particles, motion, final colour | 20 to 23 | Built. Left: phone speed, online link, Gate D |
| **Gate D** | **You decide: is M1 finished?** | | |

**How to read this:** `[ ]` is not done, `[x]` is done and checked. At each gate, work stops until you say yes.

**Why there is not full code here:** good squish comes from tuning, so code written now would be guesswork. The plan fixes the interfaces, methods and checks instead, and the code is written test-first in each task.

---

## Files

```
src/
  main.ts               starts everything, runs the frame loop
  config.ts             every number that affects feel
  physics/
    body.ts             one soft blob: points, area, centre
    solver.ts           moves blobs, keeps their shape and size
    contacts.ts         walls and blob-to-blob contact
    world.ts            owns all blobs, fixed time step, sleeping
  game/
    tiers.ts            the ten sizes
    rng.ts              repeatable random numbers
    launcher.ts         aim, shoot, guide path
    merge.ts            fused outline, merge timing
    game.ts             rules and events
  render/
    renderer.ts         WebGPU or WebGL 2, resize, quality level
    scene.ts            container, backdrop, lights
    blobMesh.ts         outline to rounded surface
    launcherView.ts     launcher and dotted guide
    post.ts             glow, colour, grain
  materials/
    types.ts            shared material interface
    placeholder.ts  water.ts  honey.ts  metal.ts
  particles/particles.ts
  input/pointer.ts
  tuning/panel.ts       sliders, development only
tests/                  one test file per physics and game file
```

## Shared interfaces

Later tasks rely on these names. Change them here first if they need to change.

```ts
// physics/body.ts
export interface Body {
  id: number;
  tier: number;             // 1 to 10
  n: number;                // number of points
  pos: Float32Array;        // x0, y0, x1, y1, ...
  prev: Float32Array;       // positions at the start of the small step
  vel: Float32Array;
  rest: Float32Array;       // target shape around (0, 0)
  restArea: number;
  invMass: number;          // per point
  damping: number;
  touched: boolean;         // has hit the floor or another blob
}

// physics/world.ts
export interface Contact { a: Body; b: Body | null; x: number; y: number; speed: number }
export interface World {
  bodies: Body[];
  contacts: Contact[];      // from the latest step
  asleep: boolean;          // the whole pile is calm
  add(body: Body): void;
  remove(id: number): void;
  step(): void;             // exactly 1/60 second
}

// game/game.ts
export type GameEvent =
  | { type: 'shoot'; body: Body }
  | { type: 'impact'; body: Body; x: number; y: number; speed: number }
  | { type: 'merge'; from: number; to: number; body: Body; x: number; y: number; chain: number };
export interface Game {
  world: World;
  current: number;          // tier loaded in the launcher
  next: number;
  angle: number;            // radians, 0 is straight down
  aim(angle: number): void;
  shoot(): boolean;         // false while reloading
  update(dt: number): GameEvent[];
  reset(seed: number): void;
}
```

## Commands

| Command | Does | Expected |
|---|---|---|
| `npm run dev` | Runs the game locally | Prints a local address |
| `npm test` | Runs the automated tests | All pass |
| `npm run typecheck` | Checks types | No errors |
| `npm run build` | Makes the final files | Creates `dist/` |

**Every task ends the same way:** tests and type check pass, boxes ticked, progress table updated, commit made. The commit message is given in each task.

---

## Phase 0: Setup

### Task 0: Project foundation

- [x] Design document written and approved
- [x] `AGENTS.md`, `CLAUDE.md` and `agents/README.md` created
- [x] `.gitignore` created, Git started, first commit made

---

## Phase 1: Grey blobs

Branch: `feat/m1-phase-1-grey-blobs`

### Task 1: Empty game window

**Files:** `package.json`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/config.ts`, `src/render/renderer.ts`, `tests/config.test.ts`

- [x] Install `three`, `lil-gui`, and for development `typescript`, `vite`, `vitest`, `@types/three`. Confirm the versions work together, then keep the lock file
- [x] Add the four commands above
- [x] Put the design's starting values in `config.ts`: container 10 wide, line at 12, 60 steps per second, 8 small steps, speed cap 60
- [x] Create `WebGPURenderer` with an orthographic camera that fits the container in portrait and centres it on desktop
- [x] Add `?gl=1` to the address to force WebGL 2, and show the active mode in a corner label during development
- [x] Show a short friendly message if graphics cannot start

**Check:** the window opens with no console errors in both modes, and resizing never cuts off the container.
**Commit:** `chore: set up project and renderer`

### Task 2: One soft blob

**Files:** `src/physics/body.ts`, `src/physics/solver.ts`, `tests/body.test.ts`, `tests/solver.test.ts`

- [x] Test first: a new blob of radius 1 has the area of its ring and its centre where it was placed
- [x] Test first: a blob squashed to half its height returns to a circle, within 5%, in 2 seconds
- [x] Test first: a blob in free fall keeps its shape and falls at the speed gravity predicts, within 1%
- [x] `createBody(tier, x, y, radius, density)` makes a ring of 16 to 48 points, more for bigger blobs
- [x] Add the three shape rules, solved as XPBD constraints:
  - **Edge:** each neighbouring pair keeps its rest length
  - **Area:** the polygon area returns to `restArea`, pushing points along the area gradient
  - **Shape:** points move toward `rest`, rotated to the best-fit angle `atan2(sum of cross, sum of dot)`
- [x] Give each rule its own softness value in `config.ts`

**Check:** all three tests pass.
**Commit:** `feat: add soft body`

### Task 3: Container and falling

**Files:** `src/physics/contacts.ts`, `src/physics/world.ts`, `tests/world.test.ts`

- [x] Test first: a dropped blob ends on the floor with no point below it by more than 0.01
- [x] Test first: a blob shot at the wall at full speed bounces back and stays inside
- [x] Test first: the same start gives exactly the same result twice
- [x] Add the floor and side walls, with bounce and friction
- [x] Run 8 small steps inside each `step()`. Cap speed at 60, so a point moves at most 0.125 per small step, a quarter of the smallest radius

**Check:** all three tests pass.
**Commit:** `feat: add container and fixed time step`

### Task 4: Blobs press flat against each other

**Files:** `src/physics/contacts.ts`, `tests/contacts.test.ts`

- [x] Test first: two overlapping blobs separate, and total momentum is unchanged within 1%
- [x] Test first: two blobs squeezed together form a flat shared side (points along the contact stay within 0.05 of a straight line)
- [x] Test first: a small blob under a big one is not pushed through the floor
- [x] Find nearby pairs by comparing outline boxes (simpler than the planned grid, and fast enough for 40 blobs)
- [x] When a point is inside another blob, push it to the nearest edge and share the push by mass
- [x] Record contacts with position and speed, and set `touched`

**Check:** tests pass. **This is the squeeze from your reference video.**
**Commit:** `feat: add blob contacts`

### Task 5: Calm pile

**Files:** `src/physics/world.ts`, `tests/resting.test.ts`

- [x] Test first: a 30-blob pile is still within 3 seconds after the last impact
- [x] Test first: resting blobs keep their area within 5%
- [x] Test first: a sleeping blob wakes when hit or when its support is removed
- [x] Test first: a blob with invalid numbers or turned inside out returns to a circle at its last good position
- [x] Add damping and sleep. The whole pile sleeps and wakes together
- [x] Old overlap is corrected by position only. Turning it into speed made small blobs buzz
- [x] Measure the time of one `step()` with 30 blobs and write it here: 3.5 ms in tests on the i9-11900H while a pile settles. Phones will be slower: see Gate C

**Check:** tests pass. **This is the riskiest task.** If the pile still trembles after real tuning, stop and talk to the user.
**Commit:** `feat: add resting and recovery`

### Task 6: Launcher and guide

**Files:** `src/game/launcher.ts`, `src/game/rng.ts`, `src/game/tiers.ts`, `src/game/game.ts`, `tests/launcher.test.ts`

- [x] Test first: the angle stays within 80 degrees to each side
- [x] Test first: the guide's end point matches the real first hit, within 0.125, for 20 angles including wall bounces
- [x] Test first: `shoot()` returns `false` until 0.4 seconds after the last shot
- [x] Test first: the same seed gives the same order of blobs, all from tiers 1 to 4
- [x] The guide flies a ghost blob through the real physics (worst error measured: 0.002), stops at the first blob, and allows one wall bounce

**Check:** tests pass.
**Commit:** `feat: add launcher and guide`

### Task 7: See it and play it

**Files:** `src/render/scene.ts`, `src/render/blobMesh.ts`, `src/render/launcherView.ts`, `src/input/pointer.ts`, `src/main.ts`

- [x] Draw each blob as a smooth curve through its points, with a simple grey material and a shade per size
- [x] Draw the container, losing line, launcher and dotted guide
- [x] Touch: slide to aim, lift to shoot. Mouse: move to aim, click to shoot. Sliding back onto the launcher cancels
- [x] Smooth the motion between physics steps for fast screens
- [x] Pause when the tab is hidden

**Check:** played in Chrome in both graphics modes, with screenshots and no console errors.
**Commit:** `feat: draw and play grey blobs`

### Task 8: Slider panel

**Files:** `src/tuning/panel.ts`, `src/main.ts`

- [x] Sliders for softness, bounce, friction, damping, gravity, shot power and impact strength
- [x] Buttons for reset, fill with 30 blobs, slow motion, and copy settings
- [x] Load it only in development, so players never download it
- [x] Save the user's values in `config.ts`: springiness 6, skin 15.5, wobble 5.7, shot 24.5, impact 1.4

**Check:** sliders change the feel live, and `npm run build` output does not contain lil-gui.
**Commit:** `feat: add tuning panel`

### Gate A: is the squish fun?

**Round 1:** the user liked the feel but saw strange shapes during hits. Fixed in this phase, because shaders would make bumps more visible:
- [x] The skin now resists wrinkles. Dents after a hard hit fell from above 1.5 to under 0.1 radians, with the same squash
- [x] Wall bounce works again and is matched to the bounce the user chose
- [x] Blobs stuck deep inside each other slide apart (needed for merging)

**Round 2:** passed. New values: springiness 3.6, skin 16.5, smoothness 13, impact 2.2

- [x] **Your decision:** passed. "I like this setting and shape look great"

---

## Phase 2: Merging

Branch: `feat/m1-phase-2-merging`

### Task 9: Find matching blobs

**Files:** `src/game/merge.ts`, `src/game/game.ts`, `tests/merge.test.ts`

- [x] Test first: two touching blobs of the same tier merge, and different tiers never do
- [x] Test first: when three matching blobs touch at once, exactly one pair merges and the third stays
- [x] Test first: two tier-10 blobs both disappear
- [x] Test first: a merge caused by an earlier merge increases `chain`

**Check:** tests pass.
**Commit:** `feat: add merge rules`

### Task 10: The melt

**Files:** `src/game/merge.ts`, `tests/fuse.test.ts`

- [x] Test first: the fused outline never crosses itself, for parents in 50 random squashed shapes
- [x] Test first: total momentum before and after is equal, within 1%
- [x] Test first: when the melt ends (0.35 seconds for radius 1, longer for bigger blobs, shorter for hard hits) the area is within 5% of the new tier's size
- [x] Test first: a merge inside a tight pile makes neighbours hop by less than half the new blob's radius. (Changed from a fixed limit of 5 units per second, which did not fit all sizes: tier 6 reached 5.7, a hop of 0.67)
- [x] Build one outline around both parents by casting rays from the contact point, with a smooth neck between them
- [x] Each half keeps its parent's speed, so one flows into the other
- [x] Swap both parents for one body, then ease its shape to a circle and its area to the target

**Check:** tests pass, and the neck looks gooey in slow motion. If not, use the fallback from design section 5.3.
**Commit:** `feat: add melting merge`

### Task 11: Reach and all ten sizes

**Files:** `src/game/merge.ts`, `src/game/tiers.ts`, `src/tuning/panel.ts`

- [x] Matching blobs that nearly touch lean slightly toward each other
- [x] Give all ten tiers their own plain colour
- [x] Add sliders for melt time, neck size and reach, and a button that adds any tier

**Check:** all ten sizes seen in the browser, and you can shoot during a merge.
**Commit:** `feat: add reach and all tiers`

### Task 12: Stress test

**Files:** `tests/stress.test.ts`

- [x] Play 2,000 seeded shots without a screen, as many short games split across parallel test files so it stays quick
- [x] No blob leaves the container and no number becomes invalid
- [x] Save the seed of any failure as its own permanent test

**Check:** the test passes.
**Commit:** `test: add stress test`

**Found by the stress test, for M2:** the game is far too easy. Random aim survived 140 or more shots under the 3-second line rule in all 3 test games and reached tier 8 or 9. Likely controls: container width, how much space a merge frees, and which sizes are loaded. Decide after Gate B.

### Gate B: is the merge satisfying?

- [x] **Your decision:** approved, with melt time 0.6, neck width 0.5, reach strength 46

---

## Phase 3: Phone

Branch: `feat/m1-phase-3-phone`

### Task 13: Real phone test

**Files:** `src/render/renderer.ts`, `src/tuning/panel.ts`

- [x] Limit the pixel ratio to 2 and add the Light and Standard quality levels
- [x] Lower the quality automatically when frames stay slow
- [x] Add a small speed display, and a speed test that runs by itself (`?speedtest`)
- [x] Make physics about twice as fast (5.1 to 2.5 ms per step with 30 blobs), because a slowed-down browser showed it would be too slow
- [x] Open the game on your phone over Wi-Fi with `npm run dev -- --host`
- [x] Record results here: phone iPhone XR (WebGL 2 only), browser Safari on iOS 18.7, average frames per second with 30 blobs **60** (Standard quality, full 2x resolution). Slow frames 17 ms, game work 3.1 ms. Real play: 60, game work 1.9 ms

**Good to know:** browsers allow WebGPU only on secure (`https`) pages, so the Wi-Fi test uses WebGL 2. That is the harder case, so it is the right one to test first. The iPhone XR has no WebGPU, so WebGL 2 is also what it will use in the finished game.

**Check:** at least 50 frames per second with 30 grey blobs, and touch aiming feels immediate.
**Commit:** `feat: add quality levels`

### Gate C: fast enough for shaders?

- [x] There is clear spare time per frame for materials: about 13 ms of 16.7 ms before drawing. The cost of drawing itself was not measured separately
- [x] **Our decision:** passed. Note: the test marked this run "not valid", because there was a pause of over half a second at some point. The frame numbers themselves look normal, but the cause was not confirmed, so the next phone test must confirm them

---

## Phase 4: Materials

Branch: `feat/m1-phase-4-materials`

### Task 14: Rounded surface and material interface

**Files:** `src/materials/types.ts`, `src/materials/placeholder.ts`, `src/render/blobMesh.ts`

- [x] Make light see a rounded surface. (Changed: the shader calculates the round shape from the outline direction, so no inner rings are needed)
- [x] Give the shader thickness, distance to the edge and recent impact. (Pressure is left out until a material needs it)
- [x] Define one interface for every material: surface and movement (density, damping, spring). Particles follow in Phase 5
- [x] Move the plain colours to this interface

**Check:** blobs look round and stay smooth when badly squashed, in both graphics modes.
**Commit:** `feat: add blob surface and material interface`

### Task 15: Stage and lighting

**Files:** `src/render/scene.ts`

- [x] Dark, calm backdrop with soft light shapes that water and honey can bend. (Changed: calculated in the shader, not stored in a texture. Sharper, and no extra drawing pass)
- [x] A designed light environment for the metal to reflect
- [x] Shared lights and a shared bright rim
- [x] A container that looks designed, not like a box outline

**Check:** the empty stage already looks good in a screenshot, and you approve it.
**Commit:** `feat: add stage and lighting`

### Task 16: Water

**Files:** `src/materials/water.ts`

- [x] Bends the backdrop, sharp highlights, quick ripples after impact
- [x] Light pattern behind and below it
- [x] **Your decision on the stage and water:** water approved ("Water is ok")
- [x] First phone speed with materials, iPhone XR: 55 fps (30 blobs, Standard), 60 (Light), **48 (real play), below the target of 50**
- [x] Make drawing about 4 times faster: materials convert their own colours, so the extra full-screen pass is gone, and the backdrop is stored as an image. Heavy test on the laptop's Intel chip: 33 ms to 8 ms
- [ ] Phone speed after this fix: ______

**Check:** easy to see on a small screen, works in both modes, speed measured. **You approve the still, the motion and the play.**
**Commit:** `feat: add water`

### Task 17: Honey

**Files:** `src/materials/honey.ts`

- [x] Amber, darker where thick, warm inner glow, slow highlights
- [x] Heavy, strongly damped movement (`MOVEMENT` in `src/config.ts`; wobbles about half as much as water)
- [x] **Your decision on honey:** no objection; you asked to continue without stopping. Judge it at Gate D

**Check:** same as water, and impossible to confuse with it. **You approve it.**
**Commit:** `feat: add honey`

### Task 18: Liquid metal

**Files:** `src/materials/metal.ts`

- [x] Mirror-like reflections that slide as it wobbles
- [x] Dense, tight, fast wobble

**Check:** same as water, and all three look like one family side by side. **You approve it.**
**Commit:** `feat: add liquid metal`

### Task 19: The transformation

**Files:** `src/materials/types.ts`, `src/render/blobMesh.ts`

- [x] During a merge, the new material spreads outward from the contact point with a glowing, uneven edge
- [x] It finishes with the melt (your setting: 0.6 seconds for radius 1)

**Check:** water to honey and honey to metal both look like a change of substance. **You approve it.**
**Commit:** `feat: add material transformation`

---

## Phase 5: Polish

Branch: `feat/m1-phase-5-polish`

### Task 20: Particles

**Files:** `src/particles/pool.ts` (movement, tested), `src/particles/particles.ts` (drawing)

- [x] Droplets, thick drops and beads, driven by `impact` and `merge` events
- [x] Stronger hits throw more, with a fixed maximum and no new memory used while playing

**Check:** phone speed still meets the target, and small merges stay quiet.
**Commit:** `feat: add particles`

### Task 21: Everything reacts

**Files:** `src/render/feedback.ts`, `src/render/launcherView.ts`, `src/main.ts`

- [x] The loaded blob stretches toward the aim, snaps back when fired, and the next one wobbles in
- [x] Merges send a soft ripple through the pile
- [x] Gentle camera movement for large merges only, and short slow motion for the largest
- [x] Reduced movement for players whose device asks for it

**Check:** shooting stays immediate, and nothing delays the player.
**Commit:** `feat: add motion feedback`

### Task 22: Final image

**Files:** `src/materials/index.ts` (`toScreen`), `src/particles/particles.ts` (flashes)

- [x] High dynamic range, film-like colour, controlled glow, fine grain. (The first two are already in each material. A full-screen glow pass is expensive on phones, so there is no full-screen pass. Glow comes from the materials and from soft flashes behind merges)
- [ ] Glow is reduced on the Light level. (Not needed now: flashes are cheap. Light throws half the drops instead)

**Check:** before and after screenshots, highlights keep their detail, and the phone target still holds. **You approve it.**
**Commit:** `feat: add final image`

### Task 23: Final checks

- [x] Resting, volume, stability and aiming tests pass (55 tests, 2,000 random shots)
- [x] First download is under 1 MB compressed. Measured: **0.24 MB**
- [ ] 60 frames per second with 30 blobs on the RTX 3070: not measured (the test browser uses the Intel chip) and on the Intel chip: 165 at phone size before particles were added; at 3840x2160 with 24 to 30 moving blobs, 53 (WebGL 2) and 61 (WebGPU)
- [ ] At least 50 frames per second on your phone with materials: ______ (you asked to skip this for now. The last phone result, before the speed fix, was 48)
- [x] Correct on WebGPU and WebGL 2, also in the production build
- [ ] With your permission, put it on a private or unlisted `https` link
- [ ] Opens and plays from inside the X app on your phone

**Commit:** `chore: finish M1 checks`

**Also changed in this phase:** a pile that is almost still now settles more and more firmly (`settleGrowth`). Before, a blob balanced on another could creep for 7 seconds.

### Gate D: is M1 finished?

- [ ] You watch 5 to 10 silent seconds and want to watch again
- [ ] You would proudly show it to someone
- [ ] **Your decision:** ______

After Gate D we write the plan for M2: the other seven materials, score, losing, preview and sound.

---

## What I need from you, and when

| When | What |
|---|---|
| Gates A, B and D | You play it and tell me honestly how it feels |
| Task 13 | Your phone model, and a few minutes with it |
| Tasks 15 to 19 and 22 | Approve or reject each look |
| Task 23 | A hosting account, and permission to publish a test link |
