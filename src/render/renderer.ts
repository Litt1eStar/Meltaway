import * as THREE from 'three/webgpu';
import { config } from '../config';

/** The part of the world that must always be visible. */
const VIEW = { left: -config.halfWidth - 0.6, right: config.halfWidth + 0.6, bottom: -0.9, top: config.launcherY + 1.7 };

/** Light draws fewer pixels and throws fewer drops. Ultra adds the fluid simulation. */
export type Quality = 'light' | 'standard' | 'ultra';
const MAX_PIXEL_RATIO: Record<Quality, number> = { light: 1.25, standard: 2, ultra: 2 };

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  renderer: THREE.WebGPURenderer;
  /** "WebGPU" or "WebGL 2". */
  mode: string;
  quality: Quality;
  setQuality(quality: Quality): void;
  /** Place on the page, for texts. Ignores small camera movements. */
  toPixels(x: number, y: number): { x: number; y: number };
  toWorld(clientX: number, clientY: number): { x: number; y: number };
}

/** Goes one level down when frames stay slow for two seconds. It never goes back up by itself, so the picture does not flicker. */
export function createQualityGuard(stage: Stage): (gap: number) => void {
  let time = 0, frames = 0;
  return (gap) => {
    if (stage.quality === 'light') return;
    if (gap > 250) { time = frames = 0; return; } // the tab was hidden or loading
    time += gap; frames++;
    if (time < 2000) return;
    if (time / frames > 22) stage.setQuality(stage.quality === 'ultra' ? 'standard' : 'light');
    time = frames = 0;
  };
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

  const resize = (): void => {
    const w = window.innerWidth, h = window.innerHeight;
    // World units per pixel: whichever side is tighter decides.
    const unit = Math.max((VIEW.right - VIEW.left) / w, (VIEW.top - VIEW.bottom) / h);
    const midY = (VIEW.top + VIEW.bottom) / 2;
    camera.left = (-w * unit) / 2;
    camera.right = (w * unit) / 2;
    camera.top = midY + (h * unit) / 2;
    camera.bottom = midY - (h * unit) / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const applyQuality = (quality: Quality): void => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO[quality]));
    resize();
  };
  window.addEventListener('resize', resize);
  applyQuality('standard');

  const stage: Stage = {
    scene, camera, renderer,
    quality: 'standard',
    setQuality(quality) { stage.quality = quality; applyQuality(quality); },
    mode: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    toPixels: (x, y) => ({
      x: ((x - camera.left) / (camera.right - camera.left)) * window.innerWidth,
      y: ((camera.top - y) / (camera.top - camera.bottom)) * window.innerHeight,
    }),
    toWorld: (cx, cy) => ({
      x: camera.left + (cx / window.innerWidth) * (camera.right - camera.left),
      y: camera.top - (cy / window.innerHeight) * (camera.top - camera.bottom),
    }),
  };
  return stage;
}
