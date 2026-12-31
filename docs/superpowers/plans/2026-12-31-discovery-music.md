# Discovery, collection, tutorial, music, ending, stronger chains

A step is ticked when it is verified. Branch: `feat/discovery-music`. Agreed with the user: choice A. Sharing and the daily game are **not** wanted.

## 1. Discovery
- [x] `game.known` is the highest material ever made. The launcher only loads materials up to it (at most jade). A new player starts at 1, saved on the device
- [x] First time ever: when the melt is done the game pauses, a veil darkens the pile, the blob flies to the middle, its name and one line appear, tap to go on. Several discoveries wait in a queue
- [x] First time in a run (above jade): its name appears at the merge. Nothing stops

## 2. Collection
- [x] A button beside the sound button. Ten real blobs, unknown ones are dark shadows with a lock. Tap one to read its line. The game is paused

One `Showcase` (veil and big blobs drawn in the world) serves the reveal, the collection and the ending. Texts are page elements on top.

## 3. Tutorial, first game only (removed later, see below)
- [x] Rules in `src/game/tutorial.ts`, without a screen. Steps: `shoot` (one water waits, only water is loaded, until honey is made), `keep` (honey flies into the launcher, a water waits, only keeping is possible), `match` (only water, until a second honey is made), `back` (only taking honey back is possible), `finish` (honey until metal is made)
- [x] A ghost hand shows each move, with the real aiming dots. No text except "skip". A wrong shot never blocks it
- [x] `?new` in the address forgets everything, to test it again

## 4. Music, `src/audio/music.ts`
- [x] Made in code, same five notes as the merges (C D E G A). Each material of the run adds a layer. It goes through the same input as the effects, so the silence before a big merge silences it too
- [x] Danger makes it thin and tense. Pause makes it dull. The end leaves only the pad

## 5. Ending
- [x] Best material as a real blob, rolling score, longest chain, and how many merges were missing to the next material

## 6. Stronger chains
- [x] From the fifth merge in a chain, the new blob also clears small blobs around it: up to jade at 5, up to pearl from 6. Storm upgrades one more blob for each merge in the chain
- Dropped on 2027-01-01, see `2027-01-01-make-it-perfect.md`: the simulated skilled player lasts clearly longer than the careless one (148 against 135 shots). Skill shows in the score

## Results
**Chains**, 32 simulated games per player on the same seeds, shots per game: no reward 133 careless and 144 skilled; reward from the third merge 146 and 151; reward from the fifth 143 and 157 (each about +-4). The gap of 14 instead of 11 is within the noise, so that step is **not** passed. Short chains happen by luck, so rewarding them helps careless play most.

**Speed**, 1920x1000, WebGL 2: 8.2 ms with a pile, 7.6 ms with the collection open. WebGPU at 1500x900: 166 fps in play, 154 in the collection. The iPhone is not measured.

**Music**: merges keep their level (peak 0.785 without music, 0.794 with the fullest music). Nobody has listened to it yet.

**The WebGPU freeze seen in earlier tests** happens only when one tab goes from the forced WebGL version (`?gl=1`) to WebGPU. It ends by itself. Players never do this. Tests must open WebGPU first.

## After the user's review
- [x] Tutorial removed: too hard to use. The start screen shows two short hints instead
- [x] Collection button with its name, under the container. It was hidden during the tutorial
- [x] Settings button: only two sliders, music and sounds. Saved on the device. It replaces the sound on/off button, 0 is silent
- [x] Music louder
- [x] The developer panel and the speed label only open with `?tune`

## Gate: your review
- [x] Collection and discoveries
- [x] Music and ending. The user: "looking great and perfect"
- [x] iPhone XR speed. The user: "working really smooth". Not measured in numbers

## Opening (asked for by the user after publishing)
- [x] Loading screen with one drop that grows while the game loads
- [x] The same drop falls, its landing switches the light on, and it jumps into the launcher. A tap skips it
- [x] No opening for players who ask their device for less movement, or in the speed test
- [x] When the graphics are lost, the game loads again. If that fails, a message replaces the game
- [x] The user likes it
