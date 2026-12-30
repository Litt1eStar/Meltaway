import GUI from 'lil-gui';
import { config, MOVEMENT } from '../config';
import type { Game } from '../game/game';
import { TIER_RADIUS } from '../game/tiers';
import { createBody } from '../physics/body';
import type { Stage } from '../render/renderer';

export const playback = { speed: 1 };

/** Development only. Players never download this file. */
export function openPanel(game: Game): void {
  const gui = new GUI({ title: 'Feel' });
  const start = { ...config };

  const soft = gui.addFolder('Softness');
  soft.add(config, 'shapeHz', 1, 8, 0.1).name('springiness');
  soft.add(config, 'edgeHz', 8, 25, 0.5).name('skin tightness');
  soft.add(config, 'wobbleDamping', 0.5, 15, 0.1).name('wobble fades');
  soft.add(config, 'wrinkleHz', 0, 70, 1).name('smoothness');

  const honey = gui.addFolder('Honey');
  honey.add(MOVEMENT[2], 'damping', 1, 10, 0.1).name('thickness');
  honey.add(MOVEMENT[2], 'spring', 0.4, 1.5, 0.05).name('springiness');

  const metal = gui.addFolder('Liquid metal');
  metal.add(MOVEMENT[3], 'damping', 0.3, 6, 0.1).name('thickness');
  metal.add(MOVEMENT[3], 'spring', 0.6, 2, 0.05).name('springiness');

  const contact = gui.addFolder('Contact');
  contact.add(config, 'wallBounce', 0, 1, 0.01).name('wall bounce');
  contact.add(config, 'friction', 0.1, 1, 0.01).name('friction');
  contact.add(config, 'contactDamping', 0, 6, 0.1).name('pile drag');
  contact.add(config, 'settleDamping', 0, 30, 0.5).name('settling');

  const merge = gui.addFolder('Merging');
  merge.add(config, 'merging').name('merging on');
  merge.add(config, 'meltTime', 0.1, 1.5, 0.05).name('melt time');
  merge.add(config, 'neckSize', 0.1, 0.9, 0.05).name('neck width');
  merge.add(config, 'meltSmoothHz', 0, 70, 1).name('melt smoothness');
  merge.add(config, 'reachGap', 0, 1.5, 0.05).name('reach distance');
  merge.add(config, 'reachPull', 0, 80, 1).name('reach strength');

  const shot = gui.addFolder('Shot');
  shot.add(config, 'gravity', 5, 50, 0.5);
  shot.add(config, 'shotSpeed', 5, 40, 0.5).name('shot power');
  shot.add(config, 'impactStrength', 0.3, 4, 0.1).name('impact strength');
  shot.add(config, 'reloadTime', 0.1, 1, 0.05).name('reload time');

  const tools = gui.addFolder('Tools');
  tools.add(playback, 'speed', 0.05, 1, 0.05).name('game speed');
  const pick = { tier: 5 };
  const actions = {
    clear: () => game.reset(Date.now()),
    fill: () => {
      game.reset(Date.now());
      for (let i = 0; i < 30; i++) {
        const tier = 1 + ((i * 7) % 5);
        game.world.add(createBody(tier, -3.6 + (i % 4) * 2.4 + 0.13 * (i % 3), 2 + Math.floor(i / 4) * 2.7, TIER_RADIUS[tier]));
      }
    },
    load: () => { game.current = pick.tier; },
    copy: () => {
      const changed: Record<string, unknown> = Object.fromEntries(Object.entries(config).filter(([k, v]) => start[k as keyof typeof start] !== v));
      Object.assign(changed, { honey: MOVEMENT[2], metal: MOVEMENT[3] });
      void navigator.clipboard.writeText(JSON.stringify(changed, null, 2));
    },
    defaults: () => { Object.assign(config, start); gui.controllersRecursive().forEach((c) => c.updateDisplay()); },
  };
  tools.add(actions, 'clear').name('Empty the container');
  tools.add(actions, 'fill').name('Fill with 30 blobs');
  tools.add(pick, 'tier', 1, 10, 1).name('any size');
  tools.add(actions, 'load').name('Load that size');
  tools.add(actions, 'copy').name('Copy changed settings');
  tools.add(actions, 'defaults').name('Back to defaults');
  gui.close(); // open, it covers the buttons in the corner
}

/** Add a blob anywhere. For the browser console and test scripts. */
export const put = (game: Game, tier: number, x: number, y: number): void => {
  game.world.add(createBody(tier, x, y, TIER_RADIUS[tier]));
};

/** Small corner label with the graphics mode and speed. */
export function showSpeed(stage: Stage): (work: number, gap: number) => void {
  const label = document.createElement('div');
  label.id = 'mode';
  document.body.appendChild(label);
  let frames = 0, work = 0, time = 0;
  return (w, gap) => {
    frames++; work += w; time += gap;
    if (time < 500) return;
    label.textContent = `${stage.mode}, ${stage.quality}\n${((1000 * frames) / time).toFixed(0)} fps, game work ${(work / frames).toFixed(1)} ms`;
    frames = work = time = 0;
  };
}
