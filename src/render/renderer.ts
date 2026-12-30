import * as THREE from 'three/webgpu';
import { config } from '../config';

/** The part of the world that must always be visible. */
const VIEW = { left: -config.halfWidth - 0.6, right: config.halfWidth + 0.6, bottom: -0.9, top: config.launcherY + 1.7 };

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  renderer: THREE.WebGPURenderer;
  /** "WebGPU" or "WebGL 2". */
  mode: string;
  toWorld(clientX: number, clientY: number): { x: number; y: number };
}

export async function createStage(forceWebGL: boolean): Promise<Stage> {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x12141a);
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
  window.addEventListener('resize', resize);
  resize();

  return {
    scene, camera, renderer,
    mode: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    toWorld: (cx, cy) => ({
      x: camera.left + (cx / window.innerWidth) * (camera.right - camera.left),
      y: camera.top - (cy / window.innerHeight) * (camera.top - camera.bottom),
    }),
  };
}
