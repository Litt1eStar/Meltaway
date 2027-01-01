import { createGame, type GameEvent } from './game/game';
import { listenToKeys } from './input/keyboard';
import { listenToPointer } from './input/pointer';
import { BlobLayer } from './render/blobMesh';
import { Feedback } from './render/feedback';
import { LauncherView } from './render/launcherView';
import { createQualityGuard, createStage, type Stage } from './render/renderer';
import { prepareMaterials } from './render/prepare';
import { Intro } from './render/intro';
import { createPane, createSet, opened } from './render/scene';
import { Sound } from './audio/sound';
import { Showcase } from './render/showcase';
import { TIER_RADIUS, TOP_TIER } from './game/tiers';
import { config } from './config';
import { Hud, memory } from './ui/hud';
import { fadeLoader, handOver, loading, removeLoader } from './ui/loader';
import { Screens } from './ui/screens';
import { SCREEN } from './ui/texts';

/**
 * A device may take the graphics away, for example a phone after switching apps. The picture then stays black,
 * so load the page again, once the player can see it. If it happens again at once, say so instead of trying for ever.
 */
function recoverGraphics(stage: Stage, save: () => void): void {
  const { renderer } = stage, report = renderer.onDeviceLost;
  let leaving = false;
  window.addEventListener('pagehide', () => { leaving = true; });
  window.addEventListener('pageshow', () => { leaving = false; });
  renderer.onDeviceLost = (info) => {
    report.call(renderer, info);
    if (leaving) return;
    save();
    const again = (): void => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', again);
      if (Date.now() - Number(memory.get('lost')) < 15000) {
        renderer.domElement.style.visibility = 'hidden';
        showMessage('The graphics stopped working. Please close other tabs or apps and open the game again.');
        return;
      }
      memory.set('lost', String(Date.now()));
      location.reload();
    };
    document.addEventListener('visibilitychange', again);
    again();
  };
}

function showMessage(text: string): void {
  removeLoader();
  document.querySelector<HTMLElement>('.hud')?.style.setProperty('display', 'none');
  const message = document.getElementById('message')!;
  message.textContent = text;
  message.hidden = false;
}

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  loading(0.35);
  const stage = await createStage(params.has('gl'));
  loading(0.6);
  // ?new forgets what this player discovered, but not the best score.
  if (params.has('new')) {
    memory.set('known', '1');
    memory.set('run', '');
    memory.set('tip', '');
    history.replaceState(null, '', location.pathname);
  }
  // Development: ?known=10 starts with everything discovered.
  const forced = import.meta.env.DEV ? (params.has('speedtest') ? TOP_TIER : Number(params.get('known'))) : 0;
  const saved = forced || Math.max(1, Math.min(TOP_TIER, Number(memory.get('known')) || 1));
  const game = createGame(Number(params.get('seed')) || Date.now(), saved);
  // A run that was left half-way goes on. Not in tests that need a certain start.
  const keeps = !forced && !params.has('seed') && !params.has('speedtest');
  const loadRun = (): { before: number } | null => {
    try {
      const run = JSON.parse(memory.get('run') || 'null');
      return run && game.restore(run.game) ? { before: Number(run.before) || 0 } : null;
    } catch { return null; }
  };
  const resumed = keeps ? loadRun() : null;

  const blobs = new BlobLayer();
  const launcher = new LauncherView();
  const feedback = new Feedback(stage, blobs);
  const showcase = new Showcase(stage);
  stage.scene.add(createSet(), blobs.group, createPane(), launcher.group, feedback.lightning.group, showcase.group);
  const stored = (kind: string, usual: number): number => { const v = memory.get(`volume-${kind}`); return v === null ? usual : Number(v); };
  const sound = new Sound({ music: stored('music', 0.7), sounds: stored('sounds', 1) });
  await prepareMaterials(stage);
  // Before play starts, so the very first shot can be heard. Without sound the game still works.
  try { sound.prepare(); } catch (error) { console.warn(error); }
  loading(1);

  /** Any tap during the opening only skips it. */
  const skip = (): boolean => {
    if (!intro || intro.arrived) return false;
    intro.skip();
    return true;
  };
  const pointer = listenToPointer(stage.renderer.domElement, {
    toWorld: stage.toWorld,
    aim: game.aim,
    shoot() { if (!screens.open) game.shootSoon(); },
    swap() { if (!screens.open) game.swapSoon(); },
    skip,
  });
  const keys = listenToKeys(window, {
    angle: () => game.angle,
    aim(angle) { if (!screens.open) game.aim(angle); },
    shoot: () => game.shootSoon(),
    swap() { if (!screens.open && !skip()) game.swapSoon(); },
    skip,
    screen(key) { if (hud.waiting) { hud.begin(); return true; } return screens.key(key); },
  });

  blobs.onReturn = () => sound.plip();
  blobs.dangerOf = game.dangerOf;
  const hud = new Hud(stage, game, {
    tick: (fast) => sound.tick(fast),
    record: () => sound.record(),
    collection: () => screens.toggleCollection(),
    settings: () => screens.toggleSettings(),
  });
  if (resumed) {
    const highest = Math.max(1, ...game.world.bodies.map((b) => b.tier));
    hud.resume(resumed.before);
    feedback.resume(highest);
    sound.resume(highest);
  }
  /** Phones close hidden games without a word, so save as soon as nobody is looking. An empty run is not worth it. */
  const saveRun = (): void => {
    if (keeps && !game.over) memory.set('run', game.world.bodies.length ? JSON.stringify({ before: hud.before, game: game.snapshot() }) : '');
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveRun(); });
  window.addEventListener('pagehide', saveRun);
  recoverGraphics(stage, saveRun);
  const screens: Screens = new Screens(stage, showcase, game, {
    opened() { pointer.cancel(); game.cancel(); },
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
      guardQuality.retry();
    },
  });

  /** The opening waits for the loading screen. */
  let waiting = false;
  let guardQuality = createQualityGuard(stage);

  let playback = { speed: 1 };
  let report = (_work: number, _gap: number, _draw: number): void => {};
  if (import.meta.env.DEV) {
    const panel = await import('./tuning/panel');
    playback = panel.playback;
    if (params.has('speedtest')) {
      const { startSpeedTest } = await import('./tuning/speedTest');
      report = startSpeedTest(game, stage);
      guardQuality = { check() {}, retry() {} }; // the test sets the quality itself
    } else if (params.has('tune')) { // the panel for developers
      panel.openPanel(game);
      report = panel.showSpeed(stage);
    }
    const put = (tier: number, x: number, y: number): void => panel.put(game, tier, x, y);
    Object.assign(window, { game, launcher, pointer, stage, playback, put, blobs, feedback, hud, sound, screens, showcase });
  }

  let intro: Intro | null = null;
  const root = document.querySelector('.hud')!;
  if (params.has('speedtest') || matchMedia('(prefers-reduced-motion: reduce)').matches) { setTimeout(removeLoader, 100); if (sound.blocked && !params.has('speedtest')) hud.wait(); }
  else if (resumed) { fadeLoader(); if (sound.blocked) hud.wait(SCREEN.goOn); }
  else {
    const radius = TIER_RADIUS[game.current], middle = stage.toWorld(0, innerHeight / 2).y, side = stage.toPixels(radius, middle), at = stage.toPixels(0, middle);
    intro = new Intro({ from: middle, to: config.launcherY, radius });
    root.classList.add('opening');
    opened.value = 0;
    feedback.open();
    // The real drop is drawn behind the loading screen first, so the change cannot be seen.
    waiting = true;
    void handOver(at.x, at.y, 2 * (side.x - at.x)).then(() => { waiting = false; if (sound.blocked) hud.wait(); });
  }

  const EMPTY_EVENTS: GameEvent[] = [];
  let before = performance.now();
  stage.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const gap = now - before;
    before = now;
    // A hidden tab stops the loop, so the first frame back must not jump ahead.
    const realTime = Math.min(gap / 1000, 0.05) * playback.speed;
    const still = screens.paused || hud.waiting, dt = still ? 0 : realTime * feedback.timeSpeed;
    if (!still) keys.update(realTime);
    const events = still ? EMPTY_EVENTS : game.update(dt, realTime);
    for (const e of events) if (e.type === 'discover' && e.ever && !forced) memory.set('known', String(Math.max(Number(memory.get('known')), e.tier)));
    if (keeps && events.some((e) => e.type === 'over')) memory.set('run', '');
    blobs.swallow(events);
    blobs.update(game.world.bodies, game.blend, dt, game.world.version, game.world.asleep);
    if (!forced) screens.react(events); else screens.react(events.filter((e) => e.type !== 'discover'));
    screens.update(realTime);
    showcase.update(realTime);
    feedback.react(events, game.world.bodies);
    feedback.update(game, realTime);
    sound.react(events, screens.open ? 0 : game.danger, screens.open ? 0 : game.near, screens.covered);
    sound.watch(realTime);
    if (hud.waiting && !sound.blocked) hud.begin();
    hud.offerSound(!hud.waiting && !params.has('speedtest') && sound.silent);
    hud.react(events);
    hud.update(realTime);
    if (intro && !waiting && !hud.waiting) {
      const { landed } = intro;
      intro.update(realTime);
      if (!landed && intro.landed) { feedback.land(); sound.plip(); }
      if (intro.showTexts) root.classList.remove('opening');
      opened.value = intro.light;
    }
    if (intro && !intro.arrived) { const { y, long } = intro.pose(); launcher.open(game, y, long, realTime); }
    else launcher.update(game, pointer.aiming || keys.aiming || params.has('speedtest'), realTime);
    if (intro && opened.value > 60) { opened.value = 1000; intro = null; }
    const work = performance.now() - now;
    stage.draw();
    report(work, gap, performance.now() - now - work);
    guardQuality.check(gap);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  showMessage('Sorry, this device could not start the graphics. Please try an up-to-date browser.');
});
