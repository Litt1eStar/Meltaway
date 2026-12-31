import * as THREE from 'three/webgpu';
import { select, uniform, vec3, vec4 } from 'three/tsl';
import { finish, surface } from '../materials';
import { forMirror, fresnel, reflection } from '../materials/light';
import type { Node } from '../materials/types';
import { createBody } from '../physics/body';
import { BlobMesh } from './blobMesh';
import type { Stage } from './renderer';

export interface Place { x: number; y: number; r: number }
export interface Exhibit { tier: number; at: Place; /** Fly in from here instead of growing. */ from?: Place; /** Show only a dark shadow. */ hidden?: boolean }

const ease = (t: number): number => 1 - (1 - t) ** 3;
/** Ends a little too big, then right. */
const overshoot = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

let shadow: THREE.Material | null = null;
/** An unknown material: black glass with a thin light edge. */
export function shadowMaterial(): THREE.Material {
  if (!shadow) {
    const s = surface(1), material = new THREE.MeshBasicNodeMaterial();
    finish(material, vec3(0.006, 0.007, 0.012).add(reflection(s, 2, 3).mul(fresnel(s.normal, 0.012)).mul(0.5).min(0.35)), 1);
    shadow = material;
  }
  return shadow;
}

interface Shown { exhibit: Exhibit; blob: BlobMesh; start: Place; goal: Place; time: number; wait: number; leaving: boolean; phase: number }

/** Darkens the game and shows big blobs in front of it: for discoveries, the collection and the ending. */
export class Showcase {
  readonly group = new THREE.Group();
  private readonly veil: THREE.Mesh;
  private readonly dark = uniform(0);
  private goalDark = 0;
  private shown: Shown[] = [];

  constructor(private readonly stage: Stage) {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    // In the reflection picture the light goes dark too, so a big glass blob does not show the hidden pile.
    // There alpha means "a blob is here", so it must fade instead of filling up.
    material.blending = THREE.CustomBlending;
    material.blendSrc = THREE.ZeroFactor;
    material.blendDst = THREE.OneMinusSrcAlphaFactor;
    material.blendSrcAlpha = THREE.ZeroFactor;
    material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    material.outputNode = vec4(0, 0, 0, select(forMirror.greaterThan(0.5), (this.dark as Node).mul(0.96), this.dark as Node));
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), material);
    this.veil.position.z = 4;
    this.group.add(this.veil);
  }

  /** Replace what is shown. `dark` is how much of the game disappears. */
  show(exhibits: Exhibit[], dark: number): void {
    this.clear();
    this.goalDark = dark;
    exhibits.forEach((exhibit, i) => {
      const blob = new BlobMesh(createBody(exhibit.tier, 0, 0, exhibit.at.r)); // its real size on screen, or it would reflect itself
      if (exhibit.hidden) blob.cover(shadowMaterial());
      this.group.add(blob.group);
      const { at, from } = exhibit;
      this.shown.push({ exhibit, blob, goal: at, start: from ?? { ...at, r: 0 }, time: 0, wait: from ? 0 : 0.035 * i, leaving: false, phase: i * 1.7 });
    });
    this.update(0);
  }

  /** Make one blob wobble, as if touched. */
  poke(index: number): void {
    const s = this.shown[index];
    if (s) s.blob.hit(-0.4 * s.blob.body.radius, 0.5 * s.blob.body.radius, 0.9);
  }

  /** Light returns, and the blobs fly to `to` or shrink away. */
  hide(to?: Place): void {
    this.goalDark = 0;
    for (const s of this.shown) {
      const { x, y } = s.blob.group.position, r = s.blob.group.scale.x * s.blob.body.radius;
      Object.assign(s, { start: { x, y, r }, goal: to ?? { x, y, r: 0 }, time: 0, wait: 0, leaving: true });
    }
  }

  private clear(): void {
    for (const s of this.shown) { this.group.remove(s.blob.group); s.blob.dispose(); }
    this.shown = [];
  }

  update(dt: number): void {
    const { camera } = this.stage, k = 1 / camera.zoom, middle = (camera.top + camera.bottom) / 2;
    // Stay in place on the screen while the camera moves, because the texts do too.
    this.group.scale.set(k, k, 1);
    this.group.position.set(camera.position.x, camera.position.y + middle * (1 - k), 0);
    this.dark.value += (this.goalDark - this.dark.value) * Math.min(1, dt * (this.goalDark ? 6 : 5));
    if (!this.goalDark && this.dark.value < 0.004) this.dark.value = 0;
    this.veil.visible = this.dark.value > 0;
    if (this.shown.length === 0) return;
    let keep = 0;
    for (let j = 0; j < this.shown.length; j++) {
      const s = this.shown[j];
      s.time += dt;
      const long = s.exhibit.from || s.leaving ? (s.leaving ? 0.42 : 0.8) : 0.45, t = Math.max(0, Math.min(1, (s.time - s.wait) / long)), { blob, start, goal } = s, body = blob.body;
      if (s.leaving && t === 1) { this.group.remove(blob.group); blob.dispose(); continue; }
      const way = s.leaving ? t * t : ease(t), size = s.leaving ? way : overshoot(t);
      blob.group.position.set(start.x + (goal.x - start.x) * way, start.y + (goal.y - start.y) * way + (s.exhibit.from && !s.leaving ? Math.sin(t * Math.PI) * 0.8 : 0), 5);
      blob.group.scale.setScalar(Math.max(0.001, (start.r + (goal.r - start.r) * size) / body.radius));
      // It floats and breathes, and turns its skin in the light.
      s.phase += dt;
      const wide = 1 + 0.022 * Math.sin(s.phase * 1.9), lean = 0.02 * Math.sin(s.phase * 1.3);
      for (let i = 0; i < 2 * body.n; i += 2) {
        body.pos[i] = body.last[i] = body.rest[i] * wide + body.rest[i + 1] * lean;
        body.pos[i + 1] = body.last[i + 1] = body.rest[i + 1] / wide + body.rest[i] * lean;
      }
      blob.update(1, dt);
      this.shown[keep++] = s;
    }
    this.shown.length = keep;
  }
}
