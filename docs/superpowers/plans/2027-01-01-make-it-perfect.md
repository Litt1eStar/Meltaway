# Make the current game perfect

An independent reviewer played the game (2026-12-31) and found the gaps below. The user asked to fix all three groups. New places, levels and the capybara idea are dropped for now. A step is ticked when it is **verified**. Branch: `feat/make-it-perfect`.

## 1. Clear problems
- [x] The best score is saved at once. The whole run is saved when the page is hidden and comes back later
- [x] A shot or a keep during reloading is remembered and happens when the launcher is ready
- [x] The ending cannot vanish: the first tap shows everything, and a restart needs a calm second tap
- [x] Taps on "next" and above the launcher do nothing
- [x] A swipe closes the card of a new material
- [x] The chain label shows the length of the chain, not a wrong sum

## 2. More exciting
- [x] Smaller size steps, so that Aurora is possible. Rule, fixed before the simulations were read: Aurora in 5 to 20% of the skilled runs, and skilled runs at most 1.4 times as long as before (162 shots)
- [x] The first Aurora is the grand moment. Its line no longer promises a pair, because two do not fit
- [x] Passing the best score: a golden glow, bells, and "new best" under the score. Not in the very first run
- [x] The blob above the line glows
- [x] The keep hint appears once, when keeping first makes sense. A chain that clears small blobs says so
- [x] Target dropped: "a skilled player lasts clearly longer". Simulations show that skill pays in score, not in shots

## 3. Polish
- [x] Storm: deeper blue, more and brighter lightning, and a bolt for every blob it lifts
- [x] Bigger labels, and bigger keep and next blobs
- [x] Keyboard: arrows aim, Space shoots, Up keeps, Space, Enter and Escape close screens
- [x] After a slow moment the full picture quality is tried again once, at the next run

## 4. Sound from the first shot (asked for by the user)
- [x] Cause: the sound was only built at the first touch, and events before it was ready were dropped, so the first shot was always silent
- [x] Everything is built while the game loads. The first touch only switches it on, and a sound missed by less than 0.35 s is still played
- [x] The first shot leaves the game 83 to 196 ms after it is fired, all later ones within about 11 ms (3 runs of the recorded output with the music muted, in Chrome with the rules of phones, one with a processor slowed down 4 times). The delay of the speaker comes on top. A real phone was not measured
- [x] With only water and honey the music faded to silence for seconds (-58 dB). The chord now lasts until the next one (-29 dB or more), and the first one comes in quickly

## 5. Sound that stays away (reported by the user)
- [x] Cause: according to WebKit reports 212117 and 248265, an iPhone does not allow sound when a finger that slid is lifted, and sliding is how this game is played. Only a clean tap did it, for example on the settings button. Reproduced in Chrome with that rule: sliding shots were all silent until one clean tap
- [x] When the browser blocks the sound, the game waits with "tap to start" (or "tap to go on" for a saved run), so the first drop can already be heard. When sound is allowed, this never shows
- [x] Sound that stops later is switched on again, also when it says that it runs but stands still. When a clean tap does not help, the next one starts a new AudioContext. Meanwhile a small "tap for sound" button shows
- [ ] On a real iPhone: first start, a saved run, and coming back from another app

## Results
- **Size step 1.235**, 32 simulated runs per player: skilled 220 shots and Aurora in 4 runs (before: 162 and none), straight down 231 and 1, careless 199 and none. At 1.23 the skilled runs reach Aurora in 8 of 32, which is too easy. Two Auroras still do not fit.
- **Guide**: 486 shots at the new sizes, 485 end within 0.02 of the guide. One only grazed a blob and flew on.
- **Quick taps**, real touches: every 220 ms fires 7 of 12, every 310 ms 9 of 12. That is the most that a reload of 0.4 s allows. From 463 ms on, all of them.
- **Speed** with a pile of 24 blobs, 1920x1080, this desktop: 121 fps WebGPU, 117 fps WebGL 2. No phone was measured.
- All 103 tests pass. Behaviour checked in a real browser on WebGPU and WebGL 2.
- **Not checked**: nobody has listened to the new bells, and no person has played a whole run with the new sizes.

## Gate: your review
- [x] Size steps, storm, warning glow, golden moment (look and sound), start of the music. The user asked to merge on 2027-01-01 after the review request, without comments on single points
