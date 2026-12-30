import { createGame } from './game/game';
import { listenToPointer } from './input/pointer';
import { BlobLayer } from './render/blobMesh';
import { LauncherView } from './render/launcherView';
import { createQualityGuard, createStage } from './render/renderer';
import { prepareMaterials } from './render/prepare';
import { createSet } from './render/scene';

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const stage = await createStage(params.has('gl'));
  const game = createGame(Number(params.get('seed')) || Date.now());

  const blobs = new BlobLayer();
  const launcher = new LauncherView();
  stage.scene.add(createSet(), blobs.group, launcher.group);
  await prepareMaterials(stage);

  const pointer = listenToPointer(stage.renderer.domElement, {
    toWorld: stage.toWorld,
    aim: game.aim,
    shoot: () => { game.shoot(); },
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
    Object.assign(window, { game, launcher, pointer, stage, playback, put });
  }

  let before = performance.now();
  stage.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const gap = now - before;
    before = now;
    // A hidden tab stops the loop, so the first frame back must not jump ahead.
    const dt = Math.min(gap / 1000, 0.05) * playback.speed;
    const events = game.update(dt);
    blobs.update(game.world.bodies, game.blend, dt);
    for (const e of events) if (e.type === 'impact') blobs.hit(e.body, e.speed);
    launcher.update(game, pointer.aiming || params.has('speedtest'), dt);
    const work = performance.now() - now;
    stage.renderer.render(stage.scene, stage.camera);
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
