import * as THREE from 'three/webgpu';
import { config } from '../config';

function box(x: number, y: number, w: number, h: number, color: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicNodeMaterial({ color }));
  mesh.position.set(x, y, z);
  return mesh;
}

/** The container and the losing line. Plain on purpose: Phase 4 designs the real stage. */
export function createContainer(): THREE.Group {
  const group = new THREE.Group();
  const { halfWidth: w, lineY } = config, wall = 0.14, tall = lineY + 0.6;
  group.add(box(0, tall / 2, 2 * w, tall, 0x1a1d26, -5));
  for (const side of [-1, 1]) group.add(box(side * (w + wall / 2), tall / 2 - wall / 2, wall, tall + wall, 0x3a4052, -4));
  group.add(box(0, -wall / 2, 2 * w, wall, 0x3a4052, -4));
  for (let x = -w + 0.25; x < w; x += 0.5) group.add(box(x, lineY, 0.25, 0.035, 0x5a6178, -4));
  return group;
}
