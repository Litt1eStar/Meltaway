import * as THREE from 'three/webgpu';
import { config } from '../config';
import { forMirror, MIRROR, mirrorPicture } from '../materials/light';

/** The part of the world that must always be visible. */
const VIEW = { left: -config.halfWidth - 0.6, right: config.halfWidth + 0.6, bottom: -1.75, top: config.launcherY + 1.7 };

/** Light draws fewer pixels, on the screen and in the reflection picture. */
export type Quality = 'light' | 'standard';
const MAX_PIXEL_RATIO: Record<Quality, number> = { light: 1.25, standard: 2 };
/** On a small phone screen a smaller picture looks the same. */
const MIRROR_HEIGHT: Record<Quality, number> = { light: 320, standard: globalThis.matchMedia?.('(pointer: coarse)').matches ? 560 : 960 };
/** Things on this layer are not reflected, such as the aiming dots. */
export const HELPERS = 1;

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  renderer: THREE.WebGPURenderer;
  /** "WebGPU" or "WebGL 2". */
  mode: string;
  quality: Quality;
  setQuality(quality: Quality): void;
  /** Draw the reflection picture, then the screen. */
  draw(): void;
  /** Place on the page, for texts. Ignores small camera movements. */
  toPixels(x: number, y: number): { x: number; y: number };
  toWorld(clientX: number, clientY: number): { x: number; y: number };
}

/** Goes to Light when frames stay slow for two seconds. It never goes back up during a run, so the picture does not flicker. */
export function createQualityGuard(stage: Stage): { check(gap: number): void; retry(): void } {
  let time = 0, frames = 0, tries = 1;
  const check = (gap: number): void => {
    if (stage.quality === 'light') return;
    if (gap > 250) { time = frames = 0; return; } // the tab was hidden or loading
    time += gap; frames++;
    if (time < 2000) return;
    if (time / frames > 22) stage.setQuality('light');
    time = frames = 0;
  };
  /** A new run starts: maybe it was only one slow moment. Tried once, so a slow device does not drop again in every run. */
  const retry = (): void => {
    if (stage.quality !== 'light' || tries-- <= 0) return;
    time = frames = 0;
    stage.setQuality('standard');
  };
  return { check, retry };
}

export async function createStage(forceWebGL: boolean): Promise<Stage> {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL });
  // Materials produce final screen colours themselves (see toScreen), so nothing may be converted again.
  // Set before init, because init decides from this whether the screen itself needs edge smoothing.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  await renderer.init();
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.z = 50;
  camera.layers.enable(HELPERS);

  // Two reflection pictures: one is drawn while the other, from the frame before, is being reflected.
  // So a mirror inside a mirror appears by itself, one frame later.
  const mirrorCamera = new THREE.OrthographicCamera(MIRROR.left, MIRROR.right, MIRROR.top, MIRROR.bottom, 0.1, 100);
  mirrorCamera.position.z = 50;
  const pictures = [0, 1].map(() => new THREE.RenderTarget(8, 8, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true,
  }));
  let flip = 0;
  const draw = (): void => {
    const fresh = pictures[flip], old = pictures[flip ^ 1];
    mirrorPicture.value = old.texture;
    forMirror.value = 1;
    renderer.setRenderTarget(fresh);
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    forMirror.value = 0;
    mirrorPicture.value = fresh.texture;
    renderer.render(scene, camera);
    flip ^= 1;
  };

  let viewW = window.innerWidth, viewH = window.innerHeight;
  const resize = (): void => {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    // World units per pixel: whichever side is tighter decides.
    const unit = Math.max((VIEW.right - VIEW.left) / viewW, (VIEW.top - VIEW.bottom) / viewH);
    const midY = (VIEW.top + VIEW.bottom) / 2;
    camera.left = (-viewW * unit) / 2;
    camera.right = (viewW * unit) / 2;
    camera.top = midY + (viewH * unit) / 2;
    camera.bottom = midY - (viewH * unit) / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(viewW, viewH);
  };
  const applyQuality = (quality: Quality): void => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO[quality]));
    const tall = MIRROR_HEIGHT[quality], wide = Math.round((tall * (MIRROR.right - MIRROR.left)) / (MIRROR.top - MIRROR.bottom));
    for (const picture of pictures) picture.setSize(wide, tall);
    resize();
  };
  window.addEventListener('resize', resize);
  applyQuality('standard');

  const stage: Stage = {
    scene, camera, renderer, draw,
    quality: 'standard',
    setQuality(quality) { stage.quality = quality; applyQuality(quality); },
    mode: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    toPixels: (x, y) => ({
      x: ((x - camera.left) / (camera.right - camera.left)) * viewW,
      y: ((camera.top - y) / (camera.top - camera.bottom)) * viewH,
    }),
    toWorld: (cx, cy) => ({
      x: camera.position.x + ((cx / viewW - 0.5) * (camera.right - camera.left)) / camera.zoom,
      y: camera.position.y + (camera.top + camera.bottom) / 2 + ((0.5 - cy / viewH) * (camera.top - camera.bottom)) / camera.zoom,
    }),
  };
  return stage;
}
