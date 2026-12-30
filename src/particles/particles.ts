import * as THREE from 'three/webgpu';
import { attribute, dot, exp, float, length, max, mix, pow, smoothstep, sqrt, varying, vec3 } from 'three/tsl';
import { toScreen } from '../materials';
import { bounce, fresnel, KEY, studio } from '../materials/light';
import type { Node } from '../materials/types';
import { MAX_PARTICLES, ParticlePool } from './pool';

/** Draws the whole pool with one draw call: small shiny beads, and soft flashes that add light. */
export class Particles {
  readonly pool = new ParticlePool();
  readonly mesh: THREE.Mesh;
  private readonly position = dynamic(3);
  private readonly local = dynamic(2);
  /** Red, green, blue and strength. */
  private readonly tint = dynamic(4);
  private readonly flash = dynamic(1);

  constructor() {
    const geometry = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 0; i < MAX_PARTICLES; i++) { const v = 4 * i; index.push(v, v + 1, v + 2, v, v + 2, v + 3); }
    geometry.setIndex(index);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('local', this.local);
    geometry.setAttribute('tint', this.tint);
    geometry.setAttribute('flash', this.flash);
    geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geometry, material());
    this.mesh.frustumCulled = false;
    // Behind the blobs and in front of their shadows: drops fly out from behind, and flashes become a halo.
    this.mesh.position.z = -1.5;
  }

  update(dt: number): void {
    const { pool } = this;
    pool.update(dt);
    const p = this.position.array, l = this.local.array, t = this.tint.array, f = this.flash.array;
    for (let i = 0; i < pool.count; i++) {
      const age = pool.left[i] / pool.life[i], glow = pool.glow[i];
      const speed = Math.hypot(pool.vx[i], pool.vy[i]);
      // Flying drops stretch along their path. Flashes grow while they fade.
      const dx = speed > 0.01 ? pool.vx[i] / speed : 1, dy = speed > 0.01 ? pool.vy[i] / speed : 0;
      const long = glow ? pool.size[i] * (1.35 - 0.6 * age) : pool.size[i] * (1 + Math.min(0.9, speed * 0.05)) * Math.min(1, age * 3);
      const wide = glow ? long : (pool.size[i] * pool.size[i] * Math.min(1, age * 3) ** 2) / Math.max(long, 1e-4);
      const color = pool.colorOf(i);
      for (let c = 0; c < 4; c++) {
        const v = 4 * i + c, a = c === 0 || c === 3 ? -1 : 1, b = c < 2 ? -1 : 1;
        p[3 * v] = pool.x[i] + dx * a * long - dy * b * wide;
        p[3 * v + 1] = pool.y[i] + dy * a * long + dx * b * wide;
        l[2 * v] = dx * a - dy * b;
        l[2 * v + 1] = dy * a + dx * b;
        t[4 * v] = color[0]; t[4 * v + 1] = color[1]; t[4 * v + 2] = color[2];
        t[4 * v + 3] = glow ? age * age : 1;
        f[v] = glow;
      }
    }
    this.mesh.geometry.setDrawRange(0, 6 * pool.count);
    this.mesh.visible = pool.count > 0;
    if (pool.count) this.position.needsUpdate = this.local.needsUpdate = this.tint.needsUpdate = this.flash.needsUpdate = true;
  }
}

function dynamic(size: number): THREE.BufferAttribute {
  return new THREE.BufferAttribute(new Float32Array(4 * MAX_PARTICLES * size), size).setUsage(THREE.DynamicDrawUsage);
}

function material(): THREE.MeshBasicNodeMaterial {
  const p: Node = varying(attribute('local', 'vec2')), tint: Node = varying(attribute('tint', 'vec4')), flash: Node = varying(attribute('flash', 'float'));
  const d = length(p), n = vec3(p, sqrt(max(float(1).sub(d.mul(d)), 0)));
  const far = max(dot(n.xy, KEY.xy.negate()), 0);
  const bead = tint.rgb.mul(pow(far, 1.5).mul(1.6).add(0.55)).add(studio(bounce(n)).mul(fresnel(n, 0.12)).mul(1.3));
  const cover = smoothstep(1, 0.78, d);
  const light = mix(tint.rgb, vec3(1, 0.9, 0.75), 0.35).mul(exp(d.mul(d).mul(-3.5)).mul(smoothstep(1, 0.5, d))).mul(tint.a).mul(0.95);

  // Colours are already multiplied by their cover, so one blend mode can both cover (beads) and add light (flashes).
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.colorNode = mix(toScreen(bead).mul(cover), light, flash);
  m.opacityNode = cover.mul(float(1).sub(flash));
  return m;
}
