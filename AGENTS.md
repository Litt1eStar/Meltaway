# Meld: Project Instructions

The single source of truth for every agent on this project. Tool-specific files such as `CLAUDE.md` only point here.

**Meld** (working title) is a browser game where you shoot soft blobs into a container. Matching blobs melt together and become the next material. It is a technical-art showpiece: the squish, the shaders and the feel are the product.

## Read first

1. `docs/superpowers/specs/2026-12-31-material-merge-design.md`: what we are building and why.
2. `docs/superpowers/plans/2026-12-31-m1-feel-prototype.md`: what to do next, and its progress.
3. `agents/README.md`: who does what.

If the code and the design disagree, stop and ask. Do not silently pick one.

## Scope of parent instructions

The files in the parent `GameProject` folder describe **Project2026-PlantRougelike**. Its Jira process, branch workflow and `Documentation/` folder do **not** apply here. Its general coding principles do: think before coding, keep it simple, make surgical changes, verify against clear goals.

## Rules

**Architecture**
- `src/physics` and `src/game` never import Three.js or touch the browser page. They must run in tests without a screen.
- Gameplay never depends on compute shaders or on WebGPU. The full core look must work on WebGL 2.
- `game` sends events. Graphics, particles and sound react to them and never change game state.
- Numbers that affect feel live in `src/config.ts`, so the slider panel can change them.

**Quality**
- Fun comes before beauty. An effect that hides the pile or slows play is removed.
- Nothing ships looking like a default.
- Only the user can approve feel and looks. Passing tests is not approval.

**Code**
- Physics and game rules: write the failing test first.
- Visual work: check it in a real browser, on both WebGPU and WebGL 2, before calling it done.
- Look up current Three.js documentation before using an API. It changes often.
- No new dependency without asking the user.

## Tracking work

- The plan file is the only progress tracker. Tick a step when it is **verified**, not when it is written.
- Update the progress table in the same commit as the work.
- Stop at every gate and wait for the user.
- If something in the plan turns out wrong, fix the plan and tell the user what changed.

## Git

- `main` always works. Build each phase on its own branch, such as `feat/m1-phase-1-grey-blobs`.
- Merge to `main` after the user passes the gate.
- Make small commits, such as `feat: add blob contacts`. Never commit secrets, `node_modules` or build output.
- Do not push or publish anything unless the user asks.

## Talking to the user

- Use plain English and short messages. Lead with the result.
- Say what was tested and what was not. Never describe a target as a measurement.
- Raise problems early, with a recommendation.
