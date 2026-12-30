import GUI from 'lil-gui';
import { config } from '../config';
import type { Game } from '../game/game';
import { TIER_RADIUS } from '../game/tiers';
import { createBody } from '../physics/body';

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

  const contact = gui.addFolder('Contact');
  contact.add(config, 'wallBounce', 0, 1, 0.01).name('wall bounce');
  contact.add(config, 'friction', 0.1, 1, 0.01).name('friction');
  contact.add(config, 'contactDamping', 0, 6, 0.1).name('pile drag');
  contact.add(config, 'settleDamping', 0, 30, 0.5).name('settling');

  const shot = gui.addFolder('Shot');
  shot.add(config, 'gravity', 5, 50, 0.5);
  shot.add(config, 'shotSpeed', 5, 40, 0.5).name('shot power');
  shot.add(config, 'impactStrength', 0.3, 4, 0.1).name('impact strength');
  shot.add(config, 'reloadTime', 0.1, 1, 0.05).name('reload time');

  const tools = gui.addFolder('Tools');
  tools.add(playback, 'speed', 0.05, 1, 0.05).name('game speed');
  const actions = {
    clear: () => game.reset(Date.now()),
    fill: () => {
      game.reset(Date.now());
      for (let i = 0; i < 30; i++) {
        const tier = 1 + ((i * 7) % 5);
        game.world.add(createBody(tier, -3.6 + (i % 4) * 2.4 + 0.13 * (i % 3), 2 + Math.floor(i / 4) * 2.7, TIER_RADIUS[tier]));
      }
    },
    copy: () => {
      const changed = Object.fromEntries(Object.entries(config).filter(([k, v]) => start[k as keyof typeof start] !== v));
      void navigator.clipboard.writeText(JSON.stringify(changed, null, 2));
    },
    defaults: () => { Object.assign(config, start); gui.controllersRecursive().forEach((c) => c.updateDisplay()); },
  };
  tools.add(actions, 'clear').name('Empty the container');
  tools.add(actions, 'fill').name('Fill with 30 blobs');
  tools.add(actions, 'copy').name('Copy changed settings');
  tools.add(actions, 'defaults').name('Back to defaults');
  if (window.innerWidth < 700) gui.close();
}

/** Small corner label with the graphics mode and speed. */
export function showSpeed(mode: string): (work: number, gap: number) => void {
  const label = document.createElement('div');
  label.id = 'mode';
  document.body.appendChild(label);
  let frames = 0, work = 0, time = 0;
  return (w, gap) => {
    frames++; work += w; time += gap;
    if (time < 500) return;
    label.textContent = `${mode}\n${((1000 * frames) / time).toFixed(0)} fps, game work ${(work / frames).toFixed(1)} ms`;
    frames = work = time = 0;
  };
}
