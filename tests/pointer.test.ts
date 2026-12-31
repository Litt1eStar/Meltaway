import { expect, test } from 'vitest';
import { config } from '../src/config';
import { KEEP_PLACE, NEXT_PLACE } from '../src/game/launcher';
import { listenToPointer } from '../src/input/pointer';

/** Touches in world units, on a pretend page. */
function setup(skipping = false) {
  const on = new Map<string, (e: unknown) => void>(), done: string[] = [];
  const element = { addEventListener: (type: string, f: (e: unknown) => void) => on.set(type, f), setPointerCapture() {} } as unknown as HTMLElement;
  listenToPointer(element, { toWorld: (x, y) => ({ x, y }), aim() {}, shoot: () => done.push('shoot'), swap: () => done.push('swap'), skip: () => skipping });
  const send = (type: string, p: { x: number; y: number }): void => on.get(type)!({ pointerId: 1, button: 0, pointerType: 'touch', clientX: p.x, clientY: p.y });
  return { done, slide(from: { x: number; y: number }, to = from) { send('pointerdown', from); send('pointermove', to); send('pointerup', to); } };
}
const pile = { x: 1, y: 4 }, launcher = { x: 0, y: config.launcherY };

test('a lift over the container shoots', () => {
  const s = setup();
  s.slide(pile); s.slide(launcher, pile);
  expect(s.done).toEqual(['shoot', 'shoot']);
});

test('nothing happens on "next", on its label and above the launcher', () => {
  const s = setup();
  for (const p of [NEXT_PLACE, { x: NEXT_PLACE.x, y: config.launcherY - 0.2 }, { x: -3, y: config.launcherY + 1 }, { x: 0, y: config.launcherY + 4 }]) { s.slide(p); s.slide(pile, p); }
  s.slide(launcher, { x: 0, y: config.launcherY + 3 }); // pressed the launcher, but let go somewhere else
  expect(s.done).toEqual([]);
});

test('the launcher and the keep slot swap', () => {
  const s = setup();
  s.slide(launcher); s.slide(KEEP_PLACE); s.slide(pile, launcher);
  expect(s.done).toEqual(['swap', 'swap']);
});

test('during the opening every tap only skips it', () => {
  const s = setup(true);
  s.slide(pile); s.slide(launcher); s.slide({ x: 0, y: config.launcherY + 4 });
  expect(s.done).toEqual([]);
});
