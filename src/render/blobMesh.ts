import * as THREE from 'three/webgpu';
import type { Body } from '../physics/body';

/** Smooth points drawn between two physics points. */
const SMOOTH = 4;

const material = new THREE.MeshBasicNodeMaterial({ vertexColors: true });

/** Greys, so we judge the squish and nothing else. */
const shade = (tier: number): number => 0.3 + 0.06 * tier;

export class BlobMesh {
  readonly mesh: THREE.Mesh;
  private readonly position: THREE.BufferAttribute;
  private readonly smooth: Float32Array;

  constructor(private readonly body: Body) {
    const count = body.n * SMOOTH;
    this.smooth = new Float32Array(2 * body.n);
    this.position = new THREE.BufferAttribute(new Float32Array(3 * (count + 1)), 3);
    this.position.setUsage(THREE.DynamicDrawUsage);

    const colors = new Float32Array(3 * (count + 1));
    const index: number[] = [];
    const s = shade(body.tier);
    colors.fill(s * 0.62);
    colors.fill(s * 1.15, 3 * count);
    for (let i = 0; i < count; i++) index.push(count, i, (i + 1) % count);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  /** Redraw the outline. `blend` is the position between the last two physics steps. */
  update(blend: number): void {
    const { n, pos, last } = this.body, p = this.smooth, out = this.position.array;
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) {
      p[2 * i] = last[2 * i] + (pos[2 * i] - last[2 * i]) * blend;
      p[2 * i + 1] = last[2 * i + 1] + (pos[2 * i + 1] - last[2 * i + 1]) * blend;
      cx += p[2 * i]; cy += p[2 * i + 1];
    }
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = 2 * ((i + n - 1) % n), b = 2 * i, c = 2 * ((i + 1) % n), d = 2 * ((i + 2) % n);
      for (let j = 0; j < SMOOTH; j++, k += 3) {
        const t = j / SMOOTH, t2 = t * t, t3 = t2 * t;
        const wa = (-t3 + 2 * t2 - t) / 2, wb = (3 * t3 - 5 * t2 + 2) / 2;
        const wc = (-3 * t3 + 4 * t2 + t) / 2, wd = (t3 - t2) / 2;
        out[k] = wa * p[a] + wb * p[b] + wc * p[c] + wd * p[d];
        out[k + 1] = wa * p[a + 1] + wb * p[b + 1] + wc * p[c + 1] + wd * p[d + 1];
      }
    }
    out[k] = cx / n;
    out[k + 1] = cy / n;
    this.position.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); }
}

/** Keeps one mesh for every blob in the world. */
export class BlobLayer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<number, BlobMesh>();

  update(bodies: Body[], blend: number): void {
    const alive = new Set<number>();
    for (const body of bodies) {
      alive.add(body.id);
      let blob = this.meshes.get(body.id);
      if (!blob) {
        blob = new BlobMesh(body);
        this.meshes.set(body.id, blob);
        this.group.add(blob.mesh);
      }
      blob.update(blend);
    }
    for (const [id, blob] of this.meshes) {
      if (alive.has(id)) continue;
      this.group.remove(blob.mesh);
      blob.dispose();
      this.meshes.delete(id);
    }
  }
}
