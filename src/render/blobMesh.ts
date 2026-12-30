import * as THREE from 'three/webgpu';
import type { Body } from '../physics/body';

/** Smooth points drawn between two physics points. */
const SMOOTH = 4;

const material = new THREE.MeshBasicNodeMaterial({ vertexColors: true });

/** Plain stand-in colours for the ten materials. Phase 4 replaces them. */
const COLORS = [0, 0x5fb4e8, 0xe8a33a, 0xa9b1bd, 0x3fa66f, 0xe9dcc9, 0x4a4fa8, 0xe39ac4, 0xe5532d, 0x8a55d6, 0x35d0b5]
  .map((hex) => new THREE.Color(hex));

export class BlobMesh {
  readonly mesh: THREE.Mesh;
  private readonly position: THREE.BufferAttribute;
  private readonly smooth: Float32Array;
  private readonly color: THREE.BufferAttribute;
  private shown = -1;

  constructor(private readonly body: Body) {
    const count = body.n * SMOOTH;
    this.smooth = new Float32Array(2 * body.n);
    this.position = new THREE.BufferAttribute(new Float32Array(3 * (count + 1)), 3);
    this.position.setUsage(THREE.DynamicDrawUsage);

    this.color = new THREE.BufferAttribute(new Float32Array(3 * (count + 1)), 3);
    const index: number[] = [];
    for (let i = 0; i < count; i++) index.push(count, i, (i + 1) % count);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.color);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  /** Redraw the outline. `blend` is the position between the last two physics steps. */
  update(blend: number): void {
    this.paint();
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

  /** While melting, fade from the parents' colour to the new one. */
  private paint(): void {
    const { tier, melt } = this.body;
    if (melt === this.shown) return;
    this.shown = melt;
    const c = COLORS[tier].clone();
    if (melt < 1) c.lerp(COLORS[tier - 1], 1 - melt);
    const last = this.color.count - 1;
    for (let i = 0; i <= last; i++) {
      const s = i === last ? 1.15 : 0.6;
      this.color.setXYZ(i, c.r * s, c.g * s, c.b * s);
    }
    this.color.needsUpdate = true;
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
