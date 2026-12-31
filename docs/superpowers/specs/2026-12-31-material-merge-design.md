# Meltaway: Design Document

*The name is Meltaway. "Meld" was the working title, and saved scores still use it as a prefix. Date: 2026-12-31. Version 3 (hyper-real look, section 0). Status: direction and sound approved, all ten materials waiting for review.*

## 0. Version 3: hyper-real

This section replaces anything below that disagrees with it.

- **Direction: luxury product photo.** Dark studio, large soft lamps, thick polished glass on a black mirror table. It should look like an extreme close-up photo of materials that cannot exist.
- **Real light.** Clear materials follow each ray through a round body with the real bending strength of water (1.333) and honey (1.49). Mirrors show the studio lamps.
- **Blobs see each other.** The scene is first drawn into a small picture. Every blob, the glass and the table reflect or bend that picture. It is one frame old, so a mirror inside a mirror works too.
- **No splash on hits.** The small beads and the Ultra fluid are gone. A hit shows in the blob itself: squash, and waves that run from the place that was hit.
- **Strands.** Merges into tier 3 and above throw out a few liquid necks. They stretch, snap, and the drops are pulled back in.
- **Sound.** Wet sounds are calculated from air bubbles, which is why real liquids sound wet. A merge is a squish, a deep pop and a note. Merges that follow each other climb in pitch and add bells. From tier 5 there is a blink of silence, then a heavy hit. Matching blobs that almost touch hum.
- **Depth.** Patterns in jade, ink, opal, storm and aurora sit at several depths and slide behind the surface.
- **Quality levels.** Light and Standard only.

### More fun (added after the second review)

- **Hits** depend on speed, weight, angle and material. Most stay small.
- **Score** rolls like a counter. Points fly to it from the merge.
- **Keep slot.** Tap the launcher or the slot to keep one blob for later, or trade it back. No limit, only the normal reload time.
- **Powers** happen when a merge makes the material. The targets are always the nearest or touching blobs, never random. Metal pulls the nearest metal. Ink drinks touching water and honey. Lava melts touching blobs up to jade. Storm upgrades the two nearest smaller blobs. An upgraded blob does not use its own power.
- **Cinema.** Lamps switch on at the start. The room takes the mood of the highest material. Opal and above get a camera push, a dark room and light on the merge. At the end the camera pulls away.

### Discovery, music, settings and ending (added after the third review)

- **Discovery.** A new player only has water. The launcher loads a material (up to jade) once it was made. The first time ever stops the game and shows the material. The first time in a run only shows its name.
- **Collection.** All ten materials, unknown ones as dark shadows with a lock.
- **Start.** No tutorial: the user tried one and removed it. Two short hints until the first shot.
- **Settings.** Two sliders, music and sounds. Nothing else.
- **Music.** Made in code, in the same notes as the merges. Every new material of the run adds a layer. Danger makes it thin.
- **Ending.** Best material, rolling score, longest chain, and how close the next material was.
- **Chains** of five or more clear small blobs around the new one.
- **Not wanted by the user:** sharing, a daily game, coins, a shop, levels.

### After the independent review (2027-01-01)

- **Sizes.** Every material is 1.235 times as big as the one before (was 1.26), so a merge frees about 24% of the space and Aurora can be reached. This replaces the radii in 2.3 and the 20% in 2.4.
- **Aurora** is the goal of the game, and making one is its biggest moment. Two of them still vanish, but the game no longer promises it.
- **A run is never lost.** It is saved when the page is hidden and goes on later. The best score is saved at once.
- **Early taps count.** A shot or a keep during reloading happens as soon as the launcher is ready.
- **Danger** also lights the blob that is above the line.
- **Passing the best score** is a golden moment during play.
- **Keep** is explained once, when it first makes sense, and no longer on the start screen.
- **Keyboard:** arrows, Space, Up and Escape.

## 1. Summary

Meltaway is a cozy drop and merge game that runs in the browser. You aim from the top centre of a container and shoot soft blobs into it. They squash, bulge and press flat against each other. When two of the same kind touch, they melt together and transform into the next material.

There are no characters and no drawn art. **The materials are the stars:** water, honey, liquid metal and more, all made with shaders, simulation and particles.

- **Goal:** a technical-art showpiece that is satisfying to watch in a short silent clip, and playable straight from a link. It is not made for money.
- **Quality:** AAA-level polish on one small scene (see section 4).
- **Feel:** mochi body (soft, but always returns to a clear shape) and slime merge (gooey melt).
- **Technology:** Three.js and TypeScript, on phone and desktop browsers.
- **First step:** a prototype with three finished materials that proves the squish feels great.

### What changed since we talked

- **The controls are now a shooter,** not drag and drop (see 2.2).
- **The capybara, faces and hot spring are gone.** The materials replace them.
- **"Two colours swirling together" was wrong.** Merging blobs are always the same tier, so they have the same colour. Instead, the merge is a **transformation**: two waters fuse, then honey spreads through the fused body from the point where they touched.
- **The new blob is slightly smaller than its two parents combined** (see 2.4). It rounds out and settles; it does not inflate past them.

## 2. Game design

### 2.1 Core loop

1. Aim the launcher at the top centre of the container.
2. Shoot. The next blob is ready after about 0.4 seconds, even if a merge is still playing.
3. Matching blobs merge on contact. Chains can follow.
4. The run ends when the pile stays above the line.

### 2.2 Aiming and shooting

- **The launcher is fixed** at the top centre, above the losing line. Only its angle changes, up to about 80 degrees to each side.
- **Phone:** touch and slide to aim, lift to shoot. **Desktop:** move the mouse to aim, click to shoot. Sliding back onto the launcher cancels.
- **Every shot has the same power.** The skill is in the angle and timing. There is no charge bar.
- **Gravity bends the shot,** so blobs fly in an arc. They can **bounce off the side walls**, which allows bank shots into awkward gaps.
- **A dotted guide** shows the path up to the first blob it would hit, including one wall bounce. It uses the same physics as the real shot.
- **Impact matters.** A shot hits harder than a drop, so it can squash the pile, nudge blobs together and start chains. Impact strength is a slider, because too much would make the game feel random.
- **The launcher feels alive:** the loaded blob stretches toward the aim, snaps back when fired, and the next one wobbles into place.

### 2.3 Tiers

| Tier | Material | Radius | Milestone |
|---|---|---|---|
| 1 | Water | 0.50 | M1 |
| 2 | Honey | 0.63 | M1 |
| 3 | Liquid metal | 0.79 | M1 |
| 4 | Jade | 1.00 | M2 |
| 5 | Pearl | 1.26 | M2 |
| 6 | Ink | 1.59 | M2 |
| 7 | Opal | 2.00 | M2 |
| 8 | Lava | 2.52 | M2 |
| 9 | Storm | 3.18 | M2 |
| 10 | Aurora | 4.00 | M2 |

- The container is 10 units wide and the line is 12 units above the floor. These are starting values to tune.
- **The prototype uses all ten sizes.** Tiers 4 to 10 are plain-colour placeholders, because three sizes alone cannot test a real pile.
- Only tiers 1 to 4 are loaded into the launcher, with smaller ones more likely.

### 2.4 Merge rules

- Two blobs of the same tier merge when they touch. A blob can only be in one merge at a time.
- Each tier has about 1.6 times the area of the one before. Two parents have 2 times, so **every merge frees about 20% of the space**. This number is the main difficulty control.
- Two Auroras merging is almost impossible. If it happens, both dissolve into light, clear their space and give a large bonus.

### 2.5 Losing

- The run ends if a settled blob stays above the line for **3 seconds without a break**.
- A gentle warning glow starts after 1 second.
- A flying blob does not count until it has touched the floor or another blob.
- Game over is calm: the pile dims, the score appears, and one tap restarts.

### 2.6 Score (M2)

Making tier *n* gives `n × (n + 1) / 2` points. Merges in the same chain add a growing bonus. The best score is saved on the device.

### 2.7 Our own identity

This is a well-known genre, and *Slime Merge* was a reference for the squeeze. Meltaway has its own name, tiers and look. Aiming from the top is now something the two games share. Ours differs by using one fixed power and bank shots instead of pull-back charging, and it has no faces and no shake power.

I only saw three still frames of that video, so I cannot claim to match its motion. We will tune the squish together with sliders.

### 2.8 Not included

Shops, levels, accounts, ads, online leaderboards, daily challenges and app store versions.

## 3. Look and feel

### 3.1 The scene

One calm, dark container with soft, large lights. All materials share the same lighting so they look like one family. The backdrop has a subtle gradient and a few soft light shapes, because **water and honey need something to bend and metal needs something to reflect**. Every material has a bright rim so its edge stays readable.

### 3.2 The first three materials

| | Water | Honey | Liquid metal |
|---|---|---|---|
| **Surface** | Clear, bends the backdrop, sharp highlights, light pattern on the floor | Amber, darker where thick, warm inner glow, slow highlights | Mirror-like, strong reflections that slide as it wobbles |
| **Movement** | Light, quick ripples | Heavy, slow, strongly damped | Dense, tight fast wobble |
| **Particles** | Small droplets | Slow, thick drops | Shiny beads |
| **Sound (M2)** | Plip | Low, sticky "blup" | Soft, deep ring |

### 3.3 The merge, about 0.35 seconds

1. **Reach:** matching blobs that are nearly touching lean slightly toward each other.
2. **Fuse:** a neck forms and the two outlines become one.
3. **Transform:** the new material spreads outward from the contact point.
4. **Settle:** the body rounds out and wobbles, and a soft ripple pushes the pile.

Small merges stay quiet. Glow, particle count and camera movement grow with the tier, so only big merges put on a show.

## 4. Quality bar

"AAA quality" here means **AAA polish on one small scene**. We cannot match the amount of content a large studio makes, and we do not need to. We can make one screen that feels finished in every detail.

**Rules for every feature**
- **Everything reacts.** Aiming, shooting, hitting, squashing, merging, warning and losing each get a visual and a motion response, plus sound from M2.
- **It responds at once.** Aiming follows the finger on the next frame. No animation ever blocks the player.
- **Nothing looks like a default.** No stock lighting, fonts, buttons or easing.
- **Fun comes before beauty.** If a beautiful effect hides the pile or slows play, it goes.

**Graphics targets**
- High dynamic range lighting, film-like colour, controlled glow and fine grain, so highlights shine without washing out.
- Materials that respond to thickness, pressure and movement, not only to light.
- Light passing through water and honey, and falling on the floor.
- A brief slow-motion moment for the largest merges.

**Quality levels**

| Level | For | Adds |
|---|---|---|
| Light | Older phones | Core look, fewer particles |
| Standard | Most devices | The full intended look |
| Ultra (M3) | Strong computers with WebGPU | Real-time fluid splashes and thousands of particles; used for recording clips |

**Review gate:** each material is approved by you from a still image, a silent clip and hands-on play. "Good enough" is not a pass.

## 5. Technical design

### 5.1 Modules

| Module | Job | Depends on |
|---|---|---|
| `physics` | Soft bodies, contacts, resting | Nothing |
| `game` | Aiming, shots, merges, score, losing | `physics` |
| `render` | Scene, blob meshes, quality levels | Three.js, reads game state |
| `materials` | One file per material | Three.js |
| `particles` | Droplets and beads | Three.js |
| `input` | Touch and mouse | Nothing |
| `tuning` | Slider panel, development only | All settings |
| `audio` (M2) | Sound | Browser audio |

`physics` and `game` contain no graphics code. They can run without a screen, so we can test thousands of shots automatically. `game` sends events such as `impact` and `merge`; graphics, particles and sound react to them.

### 5.2 Soft-body physics

- Each blob is a **ring of 16 to 48 points**, with more points on bigger blobs.
- Three rules act on the ring: keep the edge length, keep the area (this makes it bulge), and return toward a circle (this is the mochi feel).
- The solver is position-based (XPBD), chosen because it stays stable when bodies are strongly compressed.
- It runs at a fixed 60 steps per second, each split into 8 smaller steps, with interpolation for faster screens. The random seed is fixed in tests.
- Points collide with the walls and with the edges of nearby blobs. A grid avoids checking every pair.
- **Resting:** damping plus sleep. A calm blob stops simulating and wakes when something disturbs it.
- **Fast shots:** speed is capped at 60 units per second, so a point moves at most a quarter of the smallest radius in each small step and cannot skip through anything.
- **Safety:** A blob that turns inside out or gets invalid numbers is reset to a circle at its last good position.
- It runs on the CPU, so gameplay does not depend on the graphics system.

### 5.3 How a merge works

At contact, the two bodies are replaced by **one body whose outline is the fused, peanut-like shape** with a neck. Momentum is kept. The target shape then eases to a circle and the area eases to the new tier's size.

The physics and the picture therefore always match, and the merge needs no separate rendering path. If the neck does not look gooey enough, the fallback is a blended-surface shader for the merging pair only. We will not blend all blobs, because neighbours must press flat and stay separate.

### 5.4 Rendering

- Each blob is a mesh built from its smoothed outline, with inner rings that rise toward the centre. This gives a flat shape a rounded 3D surface for light to play on.
- The backdrop is drawn to its own texture. Water and honey bend that texture. They do not show other blobs through them, which is cheaper and easier to read.
- Metal reflects a small light environment designed for it.
- Every material follows one shared interface: surface, movement settings, particles and sound.

### 5.5 WebGPU and WebGL 2

- We use Three.js `WebGPURenderer`, which switches to WebGL 2 automatically when WebGPU is missing. Shaders are written once in TSL, the Three.js shader language.
- **The full core look must work on WebGL 2.** Compute there is emulated with limits, and some features are WebGPU-only, so nothing essential may use compute.
- M1 particles are simple and run on the CPU. The richer WebGPU effects are the Ultra level in M3.
- A `forceWebGL` switch lets us test both on one computer.

### 5.6 Phones

- Portrait first. On desktop, the same layout is centred.
- The pixel ratio is capped at 2, and quality steps down if frames are slow: first resolution, then glow, then particles.
- The game pauses when the tab is hidden. Sound starts on the first touch, as browsers require.
- If graphics cannot start at all, a short friendly message appears.

### 5.7 Tools

TypeScript, Vite (development and build), Vitest (automated tests) and lil-gui (sliders). The result is a static site with no server.

## 6. Milestones

| | Contains | Done when |
|---|---|---|
| **M1: Feel prototype** | Shooting, physics, merging, three materials, sliders | Section 7 passes |
| **M2: Full game** | Ten materials, score, preview, losing, sound | A full run is fun from start to finish, and new players want another |
| **M3: Polish and publish** | Ultra level, extra effects, device testing, link preview image, hosting | It is live and opens from X |

**The first implementation plan covers M1 only.** M2 and M3 get their own plans, because M1 will teach us things.

M1 is built in this order, and each step must work before the next:

1. **Grey blobs:** aim, shoot, bounce, squash, press flat, rest. No materials yet.
2. **Merging,** still grey, with all ten sizes.
3. **Test on a real phone.**
4. **Water, then honey, then liquid metal.**
5. **Particles and final tuning.**

## 7. How we know M1 works

These numbers are targets, not measurements.

| Check | Target |
|---|---|
| Resting | A 30-blob pile is still within 3 seconds, with no visible trembling |
| Volume | Resting blobs keep their area within 5% |
| Stability | 2,000 seeded shots with no escaped blobs or invalid numbers |
| Aiming | The guide matches the real path up to the first hit, within a quarter of the smallest blob's radius |
| Flow | You can shoot during a merge |
| Fun | After 10 minutes with grey blobs, you still want another shot |
| Desktop speed | 60 frames per second with 30 blobs, on both graphics chips in your laptop |
| Phone speed | At least 50 frames per second on average with 30 blobs, on your phone |
| First download | Under 1 MB compressed |
| Compatibility | Correct on both WebGPU and WebGL 2 |
| Real entry point | Opens and plays inside the X app's browser |
| **The one that matters most** | You watch a silent 5 to 10 second clip and want to watch it again |

Resting, volume, stability and aiming are automated tests. The rest are checked by hand.

## 8. Risks

| Risk | What we do |
|---|---|
| The pile trembles or feels mushy | Solve it first, with grey blobs. If it fails after real tuning, we stop and rethink before making materials |
| Hard shots make the pile feel random | Impact slider, heavier large blobs, and tests with real players |
| Players cannot reach a spot they want | Wide angles and wall bounces; if still frustrating, tune gravity and power |
| Phones are too slow | Test at step 3, then use fewer points and lower quality |
| Materials look unrelated | Shared lights, shared backdrop, reviewed side by side |
| Clear blobs are hard to read | Bright rims, and squint tests on a small screen |
| Ten materials take too long | Ship with fewer tiers if needed. Eight great ones beat ten average ones |
| Too many effects | Strength follows the tier, and small merges stay quiet |

## 9. Tools

### Needed for M1

| Tool | Why | Status |
|---|---|---|
| Node.js and npm | Runs the development tools | Installed |
| Three.js, TypeScript, Vite, Vitest, lil-gui | Build, test and tune the game | Added to the project; free |
| Google Chrome | Main test browser, with WebGPU | Installed |
| **Chrome DevTools MCP** | Lets Claude open the game, take screenshots, read errors and measure speed. **The most important one** | Connected and working |
| Context7 MCP | Current Three.js documentation | Working |
| Your phone | Real touch and speed testing over your Wi-Fi | Model needed |
| Git | History and safe undo | Set up |

Your laptop has an RTX 3070 and Intel UHD graphics. The Intel chip is a useful stand-in for weaker computers.

### Useful later

| Tool | Why | When |
|---|---|---|
| ffmpeg | Turns recordings into clips for X | M1 onward; installed |
| OBS Studio | Smooth 60 fps gameplay recording | M2; not found, free |
| Blender and its MCP | Only if we want a custom light environment for the metal | Optional; Blender is installed, MCP not checked |
| Recorded sounds | Your own recordings or free CC0 sounds, if generated sound is not rich enough | M2 |
| Hosting account | Public link; also needed to test inside the X app | End of M1 |

### Not needed

Unity, Figma, Canva, paid assets, AI image generators and a server.

## 10. Open questions

None of these block M1.

- **Final name.** The folder still says "capybara", which we can rename at any time.
- **Hosting.** itch.io, GitHub Pages or your own domain, decided in M3.
- **Final list for tiers 4 to 10.** The list above is a proposal.
