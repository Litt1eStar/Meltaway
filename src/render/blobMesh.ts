import * as THREE from 'three/webgpu';
import { materialFor, meltingInto, WAVES } from '../materials';
import { config } from '../config';
import { TOP_TIER } from '../game/tiers';
import type { GameEvent } from '../game/game';
import { centroid, createBody, type Body } from '../physics/body';

/** Smooth points drawn between two physics points. */
const SMOOTH = 4;
/** Rings from the edge to the middle. They let the surface turn smoothly even when a blob is squashed flat. */
const RINGS = [1, 0.94, 0.82, 0.62, 0.36];
const RING_SHARES = RINGS.slice(1);
const RING_FADES = RINGS.slice(1).map((r, i) => r / RINGS[i]);

/** Precomputed Catmull-Rom weights for j = 1 .. SMOOTH - 1 (j = 0 copies p[b] directly). */
const CR_WEIGHTS = Array.from({ length: SMOOTH }, (_, j) => {
  const t = j / SMOOTH, t2 = t * t, t3 = t2 * t;
  return [
    (-t3 + 2 * t2 - t) * 0.5,
    (3 * t3 - 5 * t2 + 2) * 0.5,
    (-3 * t3 + 4 * t2 + t) * 0.5,
    (t3 - t2) * 0.5,
  ] as const;
});

/** Cached index topology per physics point count `n`. Shared as typed array backing (never shared BufferAttribute). */
const INDEX_CACHE = new Map<number, Uint16Array>();
function indexFor(n: number): Uint16Array {
  let cached = INDEX_CACHE.get(n);
  if (!cached) {
    const count = n * SMOOTH;
    const total = count * (RINGS.length - 1) * 6 + count * 3;
    cached = new Uint16Array(total);
    let w = 0;
    for (let ring = 0; ring < RINGS.length; ring++) {
      const a = ring * count, b = a + count;
      if (ring === RINGS.length - 1) {
        for (let i = 0; i < count; i++) {
          const j = i + 1 === count ? 0 : i + 1;
          cached[w++] = b; cached[w++] = a + i; cached[w++] = a + j;
        }
      } else {
        for (let i = 0; i < count; i++) {
          const j = i + 1 === count ? 0 : i + 1;
          cached[w++] = a + i; cached[w++] = a + j; cached[w++] = b + i;
          cached[w++] = b + i; cached[w++] = a + j; cached[w++] = b + j;
        }
      }
    }
    INDEX_CACHE.set(n, cached);
  }
  return cached;
}

/** 1-D periodic smoothing pass with half-width `wide` (in array elements). */
function smoothRing(src: Float32Array, dst: Float32Array, srcOff: number, dstOff: number, m: number, wide: number, scale: number): void {
  for (let k = 0; k < wide; k++) {
    dst[dstOff + k] = (src[srcOff + k] * 0.5 + (src[srcOff + k + m - wide] + src[srcOff + k + wide]) * 0.25) * scale;
  }
  const midEnd = m - wide;
  for (let k = wide; k < midEnd; k++) {
    dst[dstOff + k] = (src[srcOff + k] * 0.5 + (src[srcOff + k - wide] + src[srcOff + k + wide]) * 0.25) * scale;
  }
  for (let k = midEnd; k < m; k++) {
    dst[dstOff + k] = (src[srcOff + k] * 0.5 + (src[srcOff + k - wide] + src[srcOff + k + wide - m]) * 0.25) * scale;
  }
}

/** Draws one blob: its outline, and rings inside it that carry the direction of the surface. */
export class BlobMesh {
  readonly group = new THREE.Group();
  body: Body;
  /** 1 right after a hard hit, fading to 0. */
  impact = 0;
  /** How close this blob is to ending the run, 0 to 1. It glows with it. */
  alarm = 0;
  /** A ripple that will arrive after `wait` seconds. */
  private coming = 0;
  private comingX = 0;
  private comingY = 0;
  private wait = 0;
  private readonly mesh: THREE.Mesh;
  private readonly position: THREE.BufferAttribute;
  private readonly tilt: THREE.BufferAttribute;
  private readonly smooth: Float32Array;
  private readonly normals: Float32Array;
  private readonly ringWides: number[];
  private lastVersion = -1;
  private lastBlend = -1;

  constructor(body: Body) {
    this.body = body;
    const count = body.n * SMOOTH;
    this.smooth = new Float32Array(2 * body.n);
    this.normals = new Float32Array(2 * count);
    this.ringWides = RING_SHARES.map((_, i) => 2 * Math.round(count * 0.035 * (i + 1)));
    this.position = new THREE.BufferAttribute(new Float32Array(3 * (count * RINGS.length + 1)), 3).setUsage(THREE.DynamicDrawUsage);
    this.tilt = new THREE.BufferAttribute(new Float32Array(2 * (count * RINGS.length + 1)), 2).setUsage(THREE.DynamicDrawUsage);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('tilt', this.tilt);
    geometry.setIndex(new THREE.BufferAttribute(indexFor(body.n), 1));
    this.mesh = new THREE.Mesh(geometry, materialFor(body.tier));
    this.mesh.userData = { radius: body.radius, centre: new THREE.Vector2(), hit: new THREE.Vector2(), push: new THREE.Vector2(), age: 9, impact: 0, alarm: 0, melt: body.melt, seed: (body.id * 0.618) % 1 };
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  /** Reuse this mesh for another body with the same point count `n`. */
  rebind(body: Body): void {
    this.body = body;
    this.impact = this.alarm = 0;
    this.coming = 0;
    this.comingX = 0;
    this.comingY = 0;
    this.wait = 0;
    this.covered = null;
    this.lastVersion = -1;
    this.lastBlend = -1;
    this.group.position.set(0, 0, 0);
    this.group.scale.setScalar(1);
    this.group.visible = true;
    const data = this.mesh.userData;
    data.radius = body.radius;
    data.centre.set(0, 0);
    data.hit.set(0, 0);
    data.push.set(0, 0);
    data.age = 9;
    data.impact = data.alarm = 0;
    data.melt = body.melt;
    data.seed = (body.id * 0.618) % 1;
    this.mesh.material = materialFor(body.tier);
  }

  private covered: THREE.Material | null = null;
  /** Always draw with this material instead of its own. */
  cover(material: THREE.Material): void { this.covered = material; }

  /** Waves start at (x, y) in the world. (px, py), up to length 1, pushes them to one side. */
  hit(x: number, y: number, strength: number, px = 0, py = 0): void {
    if (strength < this.impact) return;
    const { centre, hit, push } = this.mesh.userData;
    push.set(px, py);
    this.impact = strength;
    this.mesh.userData.age = 0;
    hit.set(x, y).sub(centre).divideScalar(this.body.radius).clampLength(0, 1);
  }

  /** React to something nearby after a short delay. */
  rippleIn(seconds: number, strength: number, x: number, y: number): void {
    if (strength <= Math.max(this.coming, this.impact)) return;
    this.coming = strength;
    this.wait = seconds;
    this.comingX = x;
    this.comingY = y;
  }

  /** Redraw the outline. `blend` is the position between the last two physics steps. */
  update(blend: number, dt: number, version = -1, asleep = false): void {
    this.impact *= Math.exp(-WAVES[this.body.tier].fade * dt);
    if (this.coming > 0 && (this.wait -= dt) <= 0) {
      this.hit(this.comingX, this.comingY, this.coming);
      this.coming = 0;
    }
    const data = this.mesh.userData, { melt, tier } = this.body;
    data.impact = this.impact;
    data.alarm += (this.alarm - data.alarm) * Math.min(1, dt * 8);
    data.age += dt;
    data.melt = melt;
    this.mesh.material = this.covered ?? (melt < 1 && tier > 1 ? meltingInto(tier) : materialFor(tier));

    if (version >= 0 && version === this.lastVersion && (asleep || blend === this.lastBlend)) return;
    this.lastVersion = version;
    this.lastBlend = blend;

    const { n, pos, last } = this.body, p = this.smooth, out = this.position.array as Float32Array;
    const m2 = 2 * n;
    let cx = 0, cy = 0;
    for (let i = 0; i < m2; i += 2) {
      const lx = last[i], ly = last[i + 1];
      const px = lx + (pos[i] - lx) * blend;
      const py = ly + (pos[i + 1] - ly) * blend;
      p[i] = px; p[i + 1] = py;
      cx += px; cy += py;
    }
    const w1 = CR_WEIGHTS[1], w2 = CR_WEIGHTS[2], w3 = CR_WEIGHTS[3];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = 2 * (i === 0 ? n - 1 : i - 1);
      const b = 2 * i;
      const c = i + 1 === n ? 0 : b + 2;
      const d = i + 2 >= n ? 2 * (i + 2 - n) : b + 4;
      const pax = p[a], pay = p[a + 1], pbx = p[b], pby = p[b + 1];
      const pcx = p[c], pcy = p[c + 1], pdx = p[d], pdy = p[d + 1];
      out[k] = pbx; out[k + 1] = pby;
      out[k + 3] = w1[0] * pax + w1[1] * pbx + w1[2] * pcx + w1[3] * pdx;
      out[k + 4] = w1[0] * pay + w1[1] * pby + w1[2] * pcy + w1[3] * pdy;
      out[k + 6] = w2[0] * pax + w2[1] * pbx + w2[2] * pcx + w2[3] * pdx;
      out[k + 7] = w2[0] * pay + w2[1] * pby + w2[2] * pcy + w2[3] * pdy;
      out[k + 9] = w3[0] * pax + w3[1] * pbx + w3[2] * pcx + w3[3] * pdx;
      out[k + 10] = w3[0] * pay + w3[1] * pby + w3[2] * pcy + w3[3] * pdy;
      k += 12;
    }
    cx /= n; cy /= n;
    data.centre.set(cx, cy);
    const count = n * SMOOTH, stride = 3 * count;
    for (let ring = 0; ring < RING_SHARES.length; ring++) {
      const share = RING_SHARES[ring], start = stride * (ring + 1);
      for (let q = 0; q < stride; q += 3) {
        out[start + q] = cx + (out[q] - cx) * share;
        out[start + q + 1] = cy + (out[q + 1] - cy) * share;
      }
    }
    out[out.length - 3] = cx;
    out[out.length - 2] = cy;
    this.position.needsUpdate = true;
    this.updateTilt();
  }

  /** Outline directions, softened so that sharp corners do not show as streaks. */
  private updateTilt(): void {
    const p = this.position.array as Float32Array, out = this.tilt.array as Float32Array;
    const count = this.body.n * SMOOTH, m = 2 * count, soft = this.normals;
    const lastIdx = 3 * (count - 1);
    for (let i = 0; i < count; i++) {
      const a = i === 0 ? lastIdx : 3 * (i - 1);
      const b = i === count - 1 ? 0 : 3 * (i + 1);
      const x = p[b + 1] - p[a + 1], y = p[a] - p[b], len = Math.sqrt(x * x + y * y) || 1;
      const inv = 1 / len;
      out[2 * i] = x * inv; out[2 * i + 1] = y * inv;
    }
    // Ping-pong across 3 passes: out -> soft -> out -> soft, then normalize directly from soft into out.
    smoothRing(out, soft, 0, 0, m, 2, 1);
    smoothRing(soft, out, 0, 0, m, 4, 1);
    smoothRing(out, soft, 0, 0, m, 6, 1);
    for (let k = 0; k < m; k += 2) {
      const sx = soft[k], sy = soft[k + 1];
      const len = Math.sqrt(sx * sx + sy * sy) || 1;
      const inv = 1 / len;
      out[k] = sx * inv; out[k + 1] = sy * inv;
    }
    // Deeper rings keep only the broad shape, like the surface of a real pillow.
    for (let r = 0; r < RING_FADES.length; r++) {
      smoothRing(out, out, m * r, m * (r + 1), m, this.ringWides[r], RING_FADES[r]);
    }
    this.tilt.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); }
}

/**
 * Liquid thrown out by a big merge: a round tip on a neck that gets thinner until it snaps.
 * Then the tip flies free for a moment, and its blob pulls it back in.
 */
interface Strand { mesh: BlobMesh; home: number; angle: number; size: number; wait: number; x: number; y: number; vx: number; vy: number; time: number; attached: boolean }
/** A blob that is no longer in the game and shrinks away, into `home` if it was eaten. */
interface Leaving { blob: BlobMesh; x: number; y: number; time: number; /** Seconds. */ long: number; home: Body | null }

/** Keeps one mesh for every blob in the world. */
export class BlobLayer {
  readonly group = new THREE.Group();
  /** Called when a loose drop falls back in. */
  onReturn: () => void = () => {};
  /** How close a blob is to ending the run, 0 to 1. */
  dangerOf: (id: number) => number = () => 0;
  private readonly blobs = new Map<number, BlobMesh>();
  private readonly pool = new Map<number, BlobMesh[]>();
  private readonly alive = new Set<number>();
  private strandList: Strand[] = [];
  private leaving: Leaving[] = [];
  private clearing = false;

  private acquire(body: Body): BlobMesh {
    const bucket = this.pool.get(body.n);
    const recycled = bucket?.pop();
    if (recycled) {
      recycled.rebind(body);
      this.group.add(recycled.group);
      return recycled;
    }
    const created = new BlobMesh(body);
    this.group.add(created.group);
    return created;
  }

  private remove(blob: BlobMesh): void {
    this.group.remove(blob.group);
    const n = blob.body.n;
    let bucket = this.pool.get(n);
    if (!bucket) this.pool.set(n, (bucket = []));
    if (bucket.length < 16) bucket.push(blob);
    else blob.dispose();
  }

  /** Make a blob react to being hit at (x, y). */
  hit(body: Body, x: number, y: number, strength: number, px: number, py: number): void {
    this.blobs.get(body.id)?.hit(x, y, strength, px, py);
  }

  /** Blobs that a new material eats fly into it. Call before `update`, which forgets blobs that left the game. */
  swallow(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type !== 'power' || e.kind !== 'eat') continue;
      e.targets.forEach((t, i) => {
        const blob = this.blobs.get(t.id);
        if (!blob) return;
        this.blobs.delete(t.id);
        blob.group.position.z = 0.5;
        this.leaving.push({ blob, x: t.x, y: t.y, time: -0.05 * i, long: 0.3, home: e.body });
      });
    }
  }

  /** A wave that travels outward through the pile and fades with distance. */
  ripple(bodies: Body[], x: number, y: number, strength: number): void {
    for (const body of bodies) {
      const c = centroid(body), far = Math.hypot(c.x - x, c.y - y);
      this.blobs.get(body.id)?.rippleIn(far / 16, strength * Math.exp(-far / 4), x, y);
    }
  }

  /** Throw strands of liquid out of a blob, only where there is free space around it. */
  strands(body: Body, bodies: Body[], many: number): void {
    const c = centroid(body), reach = body.radius * 1.75, used: number[] = [];
    const first = Math.random() * Math.PI * 2;
    for (let i = 0, tries = 12; i < tries && used.length < many; i++) {
      const angle = first + (i / tries) * Math.PI * 2, x = c.x + Math.cos(angle) * reach, y = c.y + Math.sin(angle) * reach;
      if (Math.abs(x) > config.halfWidth || y < 0.2) continue;
      if (bodies.some((b) => { const o = centroid(b); return b !== body && Math.hypot(o.x - x, o.y - y) < b.radius + body.radius * 0.25; })) continue;
      if (used.some((other) => Math.cos(other - angle) > 0.75)) continue;
      used.push(angle);
      const mesh = this.acquire(createBody(body.tier, 0, 0, 1.6)); // many points, so the neck is smooth
      mesh.body.radius = body.radius * (0.115 + Math.random() * 0.085);
      mesh.group.position.z = -1; // it comes out from behind its blob
      mesh.group.visible = false;
      this.strandList.push({ mesh, home: body.id, angle, size: mesh.body.radius, wait: Math.random() * 0.06, x: 0, y: 0, vx: 0, vy: 0, time: -1, attached: true });
    }
  }

  /** The next time blobs disappear, let them shrink away instead of vanishing at once. */
  clear(): void { this.clearing = true; }

  update(bodies: Body[], blend: number, dt: number, version = -1, asleep = false): void {
    const alive = this.alive;
    alive.clear();
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      alive.add(body.id);
      let blob = this.blobs.get(body.id);
      if (!blob) {
        blob = this.acquire(body);
        this.blobs.set(body.id, blob);
      }
      blob.alarm = this.dangerOf(body.id);
      blob.update(blend, dt, version, asleep);
    }
    for (const [id, blob] of this.blobs) {
      if (alive.has(id)) continue;
      this.blobs.delete(id);
      if (this.clearing || blob.body.tier === TOP_TIER) { const { x, y } = centroid(blob.body); this.leaving.push({ blob, x, y, time: this.clearing ? -0.022 * Math.max(0, y) : 0, long: this.clearing ? 0.3 : 0.9, home: null }); } // two auroras take their time
      else this.remove(blob);
    }
    this.clearing = false;
    if (this.strandList.length > 0) this.moveStrands(dt);
    if (this.leaving.length > 0) {
      let keep = 0;
      for (let i = 0; i < this.leaving.length; i++) {
        const l = this.leaving[i];
        l.time += dt;
        const t = Math.max(0, l.time / l.long), size = Math.max(0.001, 1 + 0.5 * t - 1.5 * t * t * t);
        l.blob.group.scale.setScalar(size);
        const to = l.home ? centroid(l.home) : l, k = Math.min(1, t * t);
        l.blob.group.position.x = l.x * (1 - size) + (to.x - l.x) * k;
        l.blob.group.position.y = l.y * (1 - size) + (to.y - l.y) * k;
        if (t < 1) { this.leaving[keep++] = l; continue; }
        if (l.home) { this.blobs.get(l.home.id)?.hit(l.x, l.y, 0.7); this.onReturn(); }
        this.remove(l.blob);
      }
      this.leaving.length = keep;
    }
  }

  private moveStrands(dt: number): void {
    let keep = 0;
    for (let i = 0; i < this.strandList.length; i++) {
      const d = this.strandList[i];
      const home = this.blobs.get(d.home), b = d.mesh.body;
      if (!home || d.time > 1.6) { this.remove(d.mesh); continue; }
      const c = centroid(home.body), R = home.body.radius;
      if (d.time < 0) {
        // Wait until the two blobs have flowed together, so it leaves from a round shape.
        if (home.body.melt < 0.5 || (d.wait -= dt) > 0) { this.strandList[keep++] = d; continue; }
        d.time = 0;
        d.x = c.x + Math.cos(d.angle) * R * 0.8; d.y = c.y + Math.sin(d.angle) * R * 0.8;
        const speed = 7 + R * 3.6;
        d.vx = Math.cos(d.angle) * speed; d.vy = Math.sin(d.angle) * speed;
        d.mesh.group.visible = true;
      }
      d.time += dt;
      const dx = c.x - d.x, dy = c.y - d.y, far = Math.hypot(dx, dy) || 1;
      // The neck holds it back. Then the blob pulls it home, faster and faster.
      const pull = (d.attached ? 30 : 20) + 260 * d.time * d.time;
      d.vx += (dx / far) * pull * dt; d.vy += (dy / far) * pull * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.x = Math.max(-config.halfWidth + d.size, Math.min(config.halfWidth - d.size, d.x)); d.y = Math.max(d.size, d.y);
      const length = far - R * 0.8, stretch = Math.max(0, Math.min(1, length / (d.size * 9)));
      if (stretch >= 1) d.attached = false;
      if (d.attached) shapeNeck(b, d.x, d.y, -dx / far, -dy / far, d.size, Math.max(length, 0.01), stretch);
      else shapeDrop(b, d.x, d.y, d.vx, d.vy, d.size);
      d.mesh.update(1, dt);
      if (d.time < 0.12 || far > R * 0.86) { this.strandList[keep++] = d; continue; }
      home.hit(d.x, d.y, 0.65);
      this.onReturn();
      this.remove(d.mesh);
    }
    this.strandList.length = keep;
  }
}

/** A round tip at (x, y) pointing along (ux, uy), with a neck of the given length behind it. */
function shapeNeck(b: Body, x: number, y: number, ux: number, uy: number, size: number, length: number, stretch: number): void {
  const thin = size * (0.95 - 0.8 * stretch), front = 0.4;
  for (let i = 0; i < b.n; i++) {
    const k = i / b.n < 0.5 ? (i / b.n) * 2 : (1 - i / b.n) * 2, side = i / b.n < 0.5 ? 1 : -1;
    let along: number, wide: number;
    if (k < front) { const a = (k / front) * Math.PI * 0.5; along = Math.cos(a) * size; wide = Math.sin(a) * size; }
    else {
      const u = (k - front) / (1 - front);
      along = -u * length;
      wide = thin + (size - thin) * Math.exp(-0.7 * ((u * length) / size) ** 2) + size * 1.1 * u ** 5;
    }
    b.pos[2 * i] = b.last[2 * i] = x + ux * along - uy * wide * side;
    b.pos[2 * i + 1] = b.last[2 * i + 1] = y + uy * along + ux * wide * side;
  }
}

/** A free drop, a little longer in the direction it flies. */
function shapeDrop(b: Body, x: number, y: number, vx: number, vy: number, size: number): void {
  const speed = Math.hypot(vx, vy) || 1, ux = vx / speed, uy = vy / speed, long = 1 + Math.min(0.5, speed * 0.03);
  for (let i = 0; i < b.n; i++) {
    const a = (i / b.n) * Math.PI * 2, along = Math.cos(a) * size * long, wide = (Math.sin(a) * size) / Math.sqrt(long);
    b.pos[2 * i] = b.last[2 * i] = x + ux * along - uy * wide;
    b.pos[2 * i + 1] = b.last[2 * i + 1] = y + uy * along + ux * wide;
  }
}
