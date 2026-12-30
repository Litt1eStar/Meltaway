import * as THREE from 'three/webgpu';
import { materialFor, meltingInto, shadowFor } from '../materials';
import { centroid, type Body } from '../physics/body';

/** Smooth points drawn between two physics points. */
const SMOOTH = 4;

/** Draws one blob: its outline filled with triangles, and a shadow behind it. */
export class BlobMesh {
  readonly group = new THREE.Group();
  /** 1 right after a hard hit, fading to 0. */
  impact = 0;
  /** A ripple that will arrive after `wait` seconds. */
  private coming = 0;
  private wait = 0;
  private readonly mesh: THREE.Mesh;
  private readonly position: THREE.BufferAttribute;
  private readonly tilt: THREE.BufferAttribute;
  private readonly smooth: Float32Array;
  private readonly normals: Float32Array;

  constructor(private readonly body: Body) {
    const count = body.n * SMOOTH;
    this.smooth = new Float32Array(2 * body.n);
    this.normals = new Float32Array(2 * count);
    this.position = new THREE.BufferAttribute(new Float32Array(3 * (count + 1)), 3).setUsage(THREE.DynamicDrawUsage);
    this.tilt = new THREE.BufferAttribute(new Float32Array(2 * (count + 1)), 2).setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    for (let i = 0; i < count; i++) index.push(count, i, (i + 1) % count);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('tilt', this.tilt);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, materialFor(body.tier));
    const shadow = new THREE.Mesh(geometry, shadowFor(body.tier));
    shadow.position.z = -3;
    this.mesh.userData = shadow.userData = { radius: body.radius, centre: new THREE.Vector2(), impact: 0, melt: 1, seed: (body.id * 0.618) % 1 };
    this.mesh.frustumCulled = shadow.frustumCulled = false;
    this.group.add(shadow, this.mesh);
  }

  /** React to something nearby after a short delay. */
  rippleIn(seconds: number, strength: number): void {
    if (strength <= Math.max(this.coming, this.impact)) return;
    this.coming = strength;
    this.wait = seconds;
  }

  /** Redraw the outline. `blend` is the position between the last two physics steps. */
  update(blend: number, dt: number): void {
    this.impact *= Math.exp(-3.2 * dt);
    if (this.coming > 0 && (this.wait -= dt) <= 0) {
      this.impact = Math.max(this.impact, this.coming);
      this.coming = 0;
    }
    const data = this.mesh.userData, { melt, tier } = this.body;
    data.impact = this.impact;
    data.melt = melt;
    this.mesh.material = melt < 1 && tier > 1 ? meltingInto(tier) : materialFor(tier);

    const { n, pos, last } = this.body, p = this.smooth, out = this.position.array;
    let cx = 0, cy = 0;
    for (let i = 0; i < 2 * n; i += 2) {
      p[i] = last[i] + (pos[i] - last[i]) * blend;
      p[i + 1] = last[i + 1] + (pos[i + 1] - last[i + 1]) * blend;
      cx += p[i]; cy += p[i + 1];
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
    data.centre.set(cx / n, cy / n);
    this.position.needsUpdate = true;
    this.updateTilt();
  }

  /** Outline directions, softened so that sharp corners do not show as streaks. */
  private updateTilt(): void {
    const p = this.position.array, out = this.tilt.array, count = out.length / 2 - 1, m = 2 * count, soft = this.normals;
    for (let i = 0; i < count; i++) {
      const a = 3 * (i === 0 ? count - 1 : i - 1), b = 3 * (i === count - 1 ? 0 : i + 1);
      const x = p[b + 1] - p[a + 1], y = p[a] - p[b], len = Math.sqrt(x * x + y * y) || 1;
      out[2 * i] = x / len; out[2 * i + 1] = y / len;
    }
    for (let pass = 0; pass < 3; pass++) {
      const wide = 2 * (pass + 1);
      for (let k = 0; k < m; k++) soft[k] = out[k] * 0.5 + (out[(k + m - wide) % m] + out[(k + wide) % m]) * 0.25;
      out.set(soft);
    }
    for (let k = 0; k < m; k += 2) {
      const len = Math.sqrt(out[k] * out[k] + out[k + 1] * out[k + 1]) || 1;
      out[k] /= len; out[k + 1] /= len;
    }
    this.tilt.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); }
}

/** Keeps one mesh for every blob in the world. */
export class BlobLayer {
  readonly group = new THREE.Group();
  private readonly blobs = new Map<number, BlobMesh>();

  /** Make a blob react to being hit. */
  hit(body: Body, speed: number): void {
    const blob = this.blobs.get(body.id);
    if (blob) blob.impact = Math.max(blob.impact, Math.min(1, speed / 22));
  }

  /** A wave that travels outward through the pile and fades with distance. */
  ripple(bodies: Body[], x: number, y: number, strength: number): void {
    for (const body of bodies) {
      const c = centroid(body), far = Math.hypot(c.x - x, c.y - y);
      this.blobs.get(body.id)?.rippleIn(far / 16, strength * Math.exp(-far / 4));
    }
  }

  update(bodies: Body[], blend: number, dt: number): void {
    const alive = new Set<number>();
    for (const body of bodies) {
      alive.add(body.id);
      let blob = this.blobs.get(body.id);
      if (!blob) {
        blob = new BlobMesh(body);
        this.blobs.set(body.id, blob);
        this.group.add(blob.group);
      }
      blob.update(blend, dt);
    }
    for (const [id, blob] of this.blobs) {
      if (alive.has(id)) continue;
      this.group.remove(blob.group);
      blob.dispose();
      this.blobs.delete(id);
    }
  }
}
