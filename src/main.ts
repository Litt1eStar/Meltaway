import { createGame } from './game/game';
import { listenToPointer } from './input/pointer';
import { BlobLayer } from './render/blobMesh';
import { Feedback } from './render/feedback';
import { LauncherView } from './render/launcherView';
import { createQualityGuard, createStage } from './render/renderer';
import { prepareMaterials } from './render/prepare';
import { createPane, createSet } from './render/scene';
import { Sound } from './audio/sound';
import { Showcase } from './render/showcase';
import { TOP_TIER } from './game/tiers';
import { Hud, memory } from './ui/hud';
import { Screens } from './ui/screens';

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const stage = await createStage(params.has('gl'));
  // ?new forgets what this player discovered, but not the best score.
  if (params.has('new')) {
    memory.set('known', '1');
    history.replaceState(null, '', location.pathname);
  }
  // Development: ?known=10 starts with everything discovered.
  const forced = import.meta.env.DEV ? (params.has('speedtest') ? TOP_TIER : Number(params.get('known'))) : 0;
  const saved = forced || Math.max(1, Math.min(TOP_TIER, Number(memory.get('known')) || 1));
  const game = createGame(Number(params.get('seed')) || Date.now(), saved);

  const blobs = new BlobLayer();
  const launcher = new LauncherView();
  const feedback = new Feedback(stage, blobs);
  const showcase = new Showcase(stage);
  stage.scene.add(createSet(), blobs.group, createPane(), launcher.group, feedback.lightning.group, showcase.group);
  await prepareMaterials(stage);

  const pointer = listenToPointer(stage.renderer.domElement, {
    toWorld: stage.toWorld,
    aim: game.aim,
    shoot() { if (!screens.open) game.shoot(); },
    swap() { if (!screens.open) game.swap(); },
  });

  const stored = (kind: string, usual: number): number => { const v = memory.get(`volume-${kind}`); return v === null ? usual : Number(v); };
  const sound = new Sound({ music: stored('music', 0.7), sounds: stored('sounds', 1) });
  blobs.onReturn = () => sound.plip();
  const hud = new Hud(stage, game, {
    tick: (fast) => sound.tick(fast),
    collection: () => screens.toggleCollection(),
    settings: () => screens.toggleSettings(),
  });
  const screens: Screens = new Screens(stage, showcase, game, {
    opened: () => pointer.cancel(),
    shine: (tier) => sound.shine(tier),
    volume: sound.volume,
    setVolume(kind, value) {
      sound.setVolume(kind, value);
      memory.set(`volume-${kind}`, String(value));
    },
    sample: () => sound.sample(),
    finish: () => hud.finish(),
    restart() {
      blobs.clear();
      sound.restart();
      feedback.restart();
      game.reset(Date.now());
      hud.restart();
    },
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
    } else if (params.has('tune')) { // the panel for developers
      panel.openPanel(game);
      report = panel.showSpeed(stage);
    }
    const put = (tier: number, x: number, y: number): void => panel.put(game, tier, x, y);
    Object.assign(window, { game, launcher, pointer, stage, playback, put, blobs, feedback, hud, sound, screens, showcase });
  }

  let before = performance.now();
  stage.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const gap = now - before;
    before = now;
    // A hidden tab stops the loop, so the first frame back must not jump ahead.
    const realTime = Math.min(gap / 1000, 0.05) * playback.speed;
    const still = screens.paused, dt = still ? 0 : realTime * feedback.timeSpeed;
    const events = still ? [] : game.update(dt, realTime);
    for (const e of events) if (e.type === 'discover' && e.ever && !forced) memory.set('known', String(Math.max(Number(memory.get('known')), e.tier)));
    blobs.swallow(events);
    blobs.update(game.world.bodies, game.blend, dt);
    if (!forced) screens.react(events); else screens.react(events.filter((e) => e.type !== 'discover'));
    screens.update(realTime);
    showcase.update(realTime);
    feedback.react(events, game.world.bodies);
    feedback.update(game, realTime);
    sound.react(events, screens.open ? 0 : game.danger, screens.open ? 0 : game.near, screens.covered);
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
