import { createGame } from './game/game';
import { listenToPointer } from './input/pointer';
import { BlobLayer } from './render/blobMesh';
import { Feedback } from './render/feedback';
import { LauncherView } from './render/launcherView';
import { createQualityGuard, createStage } from './render/renderer';
import { prepareMaterials } from './render/prepare';
import { createPane, createSet } from './render/scene';
import { Sound } from './audio/sound';
import { Hud } from './ui/hud';

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const stage = await createStage(params.has('gl'));
  const game = createGame(Number(params.get('seed')) || Date.now());

  const blobs = new BlobLayer();
  const launcher = new LauncherView();
  const feedback = new Feedback(stage, blobs);
  stage.scene.add(createSet(), blobs.group, createPane(), launcher.group, feedback.lightning.group);
  await prepareMaterials(stage);

  const pointer = listenToPointer(stage.renderer.domElement, {
    toWorld: stage.toWorld,
    aim: game.aim,
    shoot: () => { game.shoot(); },
    swap: () => { game.swap(); },
  });

  const sound = new Sound();
  blobs.onReturn = () => sound.plip();
  const hud = new Hud(stage, game, {
    restart() {
      blobs.clear();
      sound.restart();
      feedback.restart();
      game.reset(Date.now());
    },
    mute: (off) => sound.mute(off),
    tick: (fast) => sound.tick(fast),
  });

  let guardQuality = createQualityGuard(stage);

  let playback = { speed: 1 };
  let report = (_work: number, _gap: number, _draw: number): void => {};
  if (import.meta.env.DEV) {
    const panel = await import('./tuning/panel');
    playback = panel.playback;
    if (params.has('speedtest')) {
      const { startSpeedTest } = await import('./tuning/speedTest');
      report = startSpeedTest(game, stage);
      guardQuality = () => {}; // the test sets the quality itself
    } else {
      panel.openPanel(game);
      report = panel.showSpeed(stage);
    }
    const put = (tier: number, x: number, y: number): void => panel.put(game, tier, x, y);
    Object.assign(window, { game, launcher, pointer, stage, playback, put, blobs, feedback, hud, sound });
  }

  let before = performance.now();
  stage.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const gap = now - before;
    before = now;
    // A hidden tab stops the loop, so the first frame back must not jump ahead.
    const realTime = Math.min(gap / 1000, 0.05) * playback.speed;
    const dt = realTime * feedback.timeSpeed;
    const events = game.update(dt, realTime);
    blobs.swallow(events);
    blobs.update(game.world.bodies, game.blend, dt);
    feedback.react(events, game.world.bodies);
    feedback.update(game, realTime);
    sound.react(events, game.over ? 0 : game.danger, game.over ? 0 : game.near);
    hud.react(events);
    hud.update(realTime);
    launcher.update(game, pointer.aiming || params.has('speedtest'), realTime);
    const work = performance.now() - now;
    stage.draw();
    report(work, gap, performance.now() - now - work);
    guardQuality(gap);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.getElementById('message')!;
  message.textContent = 'Sorry, this device could not start the graphics. Please try an up-to-date browser.';
  message.hidden = false;
});
