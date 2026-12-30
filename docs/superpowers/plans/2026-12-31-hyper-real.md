# Hyper-real look and addictive sound

The design is section 0 of `docs/superpowers/specs/2026-12-31-material-merge-design.md`. A step is ticked when it is verified.

## 1. First three materials
- [x] Studio light, glass container, mirror table
- [x] Reflection picture, on both WebGPU and WebGL 2
- [x] Water, honey, liquid metal
- [x] Old splash and Ultra fluid removed
- [x] Hits: waves from the place that was hit. Merges: strands
- [x] Layered sound, checked for level and length. Nobody has listened to it yet

Drawing cost on the Intel chip, at 7.4 million pixels: old look 8.1 ms empty and 10.4 ms with six big blobs; new look 14.6 ms and 17.2 ms, and 20.6 ms with 30 blobs.

## Your first review
- [x] Sound approved
- [x] Look: "looking great", but push it further
- [x] Hits and strands: make them a bit stronger

## 2. Second round
- [x] Highlights differ per blob and slide with the aim, soft lens glow, thin rainbow edges in water and honey
- [x] Stronger hits: bigger and longer waves, a ripple through the pile, a small camera nudge
- [x] Stronger strands: thicker, faster, and already from liquid metal up
- [x] Jade, pearl, ink, opal, lava, storm and aurora rebuilt with patterns deep inside
- [x] New link preview image

## Gate: your second review
- [ ] All ten materials look real
- [ ] Hits and strands are strong enough
- [ ] iPhone XR speed

Speed on the user's laptop, 1920x1000 window, about 17-20 blobs: WebGL 2 75-110 fps, WebGPU about 90 fps, both at Standard. One WebGL 2 run fell to 38 fps on Light and did not repeat. The iPhone is not measured.
