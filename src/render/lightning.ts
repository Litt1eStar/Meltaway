import * as THREE from 'three/webgpu';
import { abs, exp, float, uniform, uv, vec3, vec4 } from 'three/tsl';
import type { Node } from '../materials/types';
import { HELPERS } from './renderer';

const POINTS = 14, LIFE = 0.34;

/** A bolt from a new storm to a blob that it upgrades: a thin white core with a soft blue glow. */
export class Lightning {
  readonly group = new THREE.Group();
  private readonly bolts: { mesh: THREE.Mesh; from: { x: number; y: number }; to: { x: number; y: number }; time: number; shape: number }[] = [];

  constructor() {
    for (let i = 0; i < 2; i++) {
      const strength = uniform(0), across: Node = abs((uv() as Node).x.sub(0.5)).mul(2);
      const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const glow = vec3(0.95, 0.98, 1).mul(exp(across.mul(across).mul(-160))).add(vec3(0.22, 0.42, 1).mul(exp(across.mul(-5)).sub(exp(float(-5)))).mul(0.7));
      material.outputNode = vec4(glow.mul(strength as Node), 1);
      const geometry = new THREE.PlaneGeometry(1, 1, 1, POINTS - 1), mesh = new THREE.Mesh(geometry, material);
      mesh.userData.strength = strength;
      mesh.frustumCulled = false;
      mesh.position.z = 1.5;
      mesh.layers.set(HELPERS); // never drawn in the reflection picture
      this.group.add(mesh); // visible at first, so its shader is built before play
      this.bolts.push({ mesh, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, time: LIFE, shape: 0 });
    }
  }

  strike(index: number, from: { x: number; y: number }, to: { x: number; y: number }): void {
    Object.assign(this.bolts[index % this.bolts.length], { from, to, time: 0, shape: 0 });
  }

  update(dt: number): void {
    for (const b of this.bolts) {
      b.time += dt;
      b.mesh.visible = b.time < LIFE;
      if (!b.mesh.visible) continue;
      b.mesh.userData.strength.value = (1 - b.time / LIFE) ** 1.5 * 1.3;
      // A new path a few times during its short life.
      if ((b.shape -= dt) > 0) continue;
      b.shape = 0.07;
      const dx = b.to.x - b.from.x, dy = b.to.y - b.from.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const place = b.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      let off = 0;
      for (let i = 0; i < POINTS; i++) {
        const t = i / (POINTS - 1), ends = Math.sin(t * Math.PI);
        off = off * 0.55 + (Math.random() - 0.5) * 0.9;
        const x = b.from.x + dx * t + nx * off * ends, y = b.from.y + dy * t + ny * off * ends;
        place.setXY(2 * i, x - nx * 0.4, y - ny * 0.4);
        place.setXY(2 * i + 1, x + nx * 0.4, y + ny * 0.4);
      }
      place.needsUpdate = true;
    }
  }
}
