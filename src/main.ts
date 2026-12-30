import { createGame } from './game/game';
import { listenToPointer } from './input/pointer';
import { Particles } from './particles/particles';
import { BlobLayer } from './render/blobMesh';
import { Feedback } from './render/feedback';
import { LauncherView } from './render/launcherView';
import { createQualityGuard, createStage } from './render/renderer';
import { prepareMaterials } from './render/prepare';
import { createSet } from './render/scene';
import { Sound } from './audio/sound';
import { Hud, memory } from './ui/hud';
import type { Fluid } from './particles/fluid';

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const stage = await createStage(params.has('gl'));
  const game = createGame(Number(params.get('seed')) || Date.now());

  const blobs = new BlobLayer();
  const launcher = new LauncherView();
  const particles = new Particles();
  const feedback = new Feedback(stage, blobs, particles.pool);
  stage.scene.add(createSet(), blobs.group, particles.mesh, launcher.group);
  await prepareMaterials(stage);

  const pointer = listenToPointer(stage.renderer.domElement, {
    toWorld: stage.toWorld,
    aim: game.aim,
    shoot: () => { game.shoot(); },
  });

  // Ultra needs WebGPU and a computer. The code is only downloaded when it is used.
  const canUltra = stage.mode === 'WebGPU' && matchMedia('(pointer: fine)').matches;
  let fluid: Fluid | null = null;
  const setUltra = async (on: boolean): Promise<void> => {
    if (on && !fluid) {
      const { Fluid } = await import('./particles/fluid');
      fluid = new Fluid(stage.renderer);
      stage.scene.add(fluid.mesh);
    }
    stage.setQuality(on ? 'ultra' : 'standard');
  };
  const wantsUltra = canUltra && memory.get('ultra') !== '0' && !params.has('speedtest');
  if (wantsUltra) await setUltra(true);

  const sound = new Sound();
  const hud = new Hud(stage, game, {
    restart() {
      feedback.dissolve(game.world.bodies);
      sound.restart();
      game.reset(Date.now());
    },
    mute: (off) => sound.mute(off),
    ultra: canUltra ? { on: wantsUltra, set: (on) => { void setUltra(on); } } : undefined,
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
    Object.assign(window, { game, launcher, pointer, stage, playback, put, particles, feedback, hud, sound, get fluid() { return fluid; } });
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
    blobs.update(game.world.bodies, game.blend, dt);
    feedback.fluid = stage.quality === 'ultra' ? fluid : null;
    feedback.react(events, game.world.bodies);
    feedback.update(game, realTime);
    sound.react(events, game.over ? 0 : game.danger);
    hud.react(events);
    hud.update();
    particles.update(dt);
    fluid?.update(game.world.bodies, dt);
    launcher.update(game, pointer.aiming || params.has('speedtest'), realTime);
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
