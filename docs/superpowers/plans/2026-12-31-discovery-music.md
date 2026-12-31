# Discovery, collection, tutorial, music, ending, stronger chains

A step is ticked when it is verified. Branch: `feat/discovery-music`. Agreed with the user: choice A. Sharing and the daily game are **not** wanted.

## 1. Discovery
- [ ] `game.known` is the highest material ever made. The launcher only loads materials up to it (at most jade). A new player starts at 1, saved on the device
- [ ] First time ever: when the melt is done the game pauses, a veil darkens the pile, the blob flies to the middle, its name and one line appear, tap to go on. Several discoveries wait in a queue
- [ ] First time in a run (above jade): its name appears at the merge. Nothing stops

## 2. Collection
- [ ] A button beside the sound button. Ten real blobs, unknown ones are dark shadows with a lock. Tap one to read its line. The game is paused

One `Showcase` (veil and big blobs drawn in the world) serves the reveal, the collection and the ending. Texts are page elements on top.

## 3. Tutorial, first game only
- [ ] Rules in `src/game/tutorial.ts`, without a screen. Steps: `shoot` (one water waits, only water is loaded, until honey is made), `keep` (honey flies into the launcher, a water waits, only keeping is possible), `match` (only water, until a second honey is made), `back` (only taking honey back is possible), `finish` (honey until metal is made)
- [ ] A ghost hand shows each move, with the real aiming dots. No text except "skip". A wrong shot never blocks it
- [ ] `?new` in the address forgets everything, to test it again

## 4. Music, `src/audio/music.ts`
- [ ] Made in code, same five notes as the merges (C D E G A). Each material of the run adds a layer. It goes through the same input as the effects, so the silence before a big merge silences it too
- [ ] Danger makes it thin and tense. Pause makes it dull. The end leaves only the pad

## 5. Ending
- [ ] Best material as a real blob, rolling score, longest chain, and how many merges were missing to the next material

## 6. Stronger chains
- [ ] From the third merge in a chain, the new blob also clears touching small blobs: water at 3, honey at 4, metal at 5. Ink, lava, metal and storm powers reach further with the chain
- [ ] The simulated skilled player lasts clearly longer than the careless one (now 148 against 135 shots)

## Gate: your review
- [ ] Tutorial, discoveries and collection
- [ ] Music and ending
- [ ] iPhone XR speed
