import { config } from '../config';
import type { Game } from '../game/game';
import type { Quality, Stage } from '../render/renderer';
import { put } from './panel';

interface Part { name: string; quality: Quality; merging: boolean; seconds: number }

const PARTS: Part[] = [
  { name: '30 blobs, Standard', quality: 'standard', merging: false, seconds: 8 },
  { name: '30 blobs, Light', quality: 'light', merging: false, seconds: 8 },
  { name: 'Real play, Standard', quality: 'standard', merging: true, seconds: 10 },
];

/** Plays by itself for about half a minute and reports the speed. Returns a function to call every frame. */
export function startSpeedTest(game: Game, stage: Stage): (work: number, gap: number, draw: number) => void {
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:0;right:0;top:env(safe-area-inset-top);margin:0;padding:12px;background:#000a;color:#fff;font:15px/1.5 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none';
  document.body.appendChild(box);

  // 30 blobs reach above the line. A lost game would stop the test and make the numbers wrong.
  const { loseAfter } = config;
  config.loseAfter = Infinity;

  const lines: string[] = [];
  let index = -1, time = 0, gaps: number[] = [], works: number[] = [], draws: number[] = [], shots = 0, hidden = false;

  const begin = (): void => {
    const part = PARTS[++index];
    time = 0; gaps = []; works = []; draws = []; shots = 0;
    if (!part) return finish();
    config.merging = part.merging;
    stage.setQuality(part.quality);
    game.reset(7);
    if (!part.merging) for (let i = 0; i < 30; i++) put(game, 1 + ((i * 7) % 5), -3.6 + (i % 4) * 2.4 + 0.13 * (i % 3), 2 + Math.floor(i / 4) * 2.7);
  };

  const finish = (): void => {
    config.merging = true;
    config.loseAfter = loseAfter;
    game.reset(Date.now());
    const report = [`${stage.mode}, ${innerWidth}x${innerHeight} at ${devicePixelRatio}x${hidden ? ' (NOT VALID: the page was hidden for a while, please run it again)' : ''}`, ...lines].join('\n');
    box.textContent = `DONE\n${report}`;
    fetch('/speed-test-result', { method: 'POST', body: `${report}\n${navigator.userAgent}` })
      .then((answer) => {
        if (!answer.ok) throw new Error('not received');
        box.textContent += '\nResults sent. You can play now.'; })
      .catch(() => { box.textContent += '\nCould not send. Please take a screenshot.'; });
  };

  begin();
  return (work, gap, draw) => {
    const part = PARTS[index];
    if (!part) return;
    if (gap > 500 && (index > 0 || time > 1.5)) hidden = true; // the screen was locked or the tab was hidden
    time += gap / 1000;
    game.world.wake(); // never let the pile rest: we want the hardest case
    // Swing the aim all the time, so the guide is redrawn every frame too.
    game.aim(Math.sin(time * 1.7) * 0.9);
    if (part.merging && time > shots * 0.5) { game.shoot(); shots++; }
    if (time > 1.5) { gaps.push(gap); works.push(work); draws.push(draw); } // skip the start-up
    box.textContent = `Speed test ${index + 1} of ${PARTS.length}: ${part.name}\nPlease wait and do not touch.`;
    if (time < part.seconds) return;
    const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
    const slow = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)];
    lines.push(`${part.name}: ${(1000 / mean(gaps)).toFixed(0)} fps, slow frames ${slow.toFixed(0)} ms, game work ${mean(works).toFixed(1)} ms, draw calls ${mean(draws).toFixed(1)} ms`);
    begin();
  };
}
