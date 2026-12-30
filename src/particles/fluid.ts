import * as THREE from 'three/webgpu';
import { atomicAdd, atomicLoad, atomicStore, dot, float, Fn, hash, If, instancedArray, instanceIndex, int, ivec2, length, Loop, max, min, positionGeometry, pow, smoothstep, sqrt, uint, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { config } from '../config';
import { toScreen } from '../materials';
import { bounce, fresnel, KEY, studio } from '../materials/light';
import type { Node } from '../materials/types';
import { centroid, type Body } from '../physics/body';

const DROPS = 12000, CELL = 0.11, HIGH = 15, SOURCES = 6, MAX_BODIES = 48;

/**
 * Ultra level, WebGPU only: thousands of drops simulated on the graphics chip.
 * Each step counts the drops in every cell of a grid. Drops then move from crowded cells to empty ones, which makes them flow and pool.
 * It is decoration: the game never reads anything back from it.
 */
export class Fluid {
  readonly mesh: THREE.Mesh;
  private readonly sources: THREE.Vector4[] = [];
  private readonly colors: THREE.Vector4[] = [];
  private readonly ranges: THREE.Vector4[] = [];
  private readonly circles: THREE.Vector4[] = [];
  private readonly bodyCount = uniform(0, 'int');
  private readonly dt = uniform(0);
  private readonly salt = uniform(0);
  private readonly passes: THREE.ComputeNode[];
  private cursor = 0;
  private used = 0;
  /** Seconds until every drop is gone. The simulation costs nothing when it is empty. */
  private alive = 0;

  constructor(private readonly renderer: THREE.WebGPURenderer) {
    for (let i = 0; i < SOURCES; i++) { this.sources.push(new THREE.Vector4()); this.colors.push(new THREE.Vector4()); this.ranges.push(new THREE.Vector4()); }
    for (let i = 0; i < MAX_BODIES; i++) this.circles.push(new THREE.Vector4());
    const source: Node = uniformArray(this.sources), color: Node = uniformArray(this.colors), range: Node = uniformArray(this.ranges), circle: Node = uniformArray(this.circles);

    // x, y, speed x, speed y
    const state: Node = instancedArray(DROPS, 'vec4');
    // red, green, blue, seconds left
    const look: Node = instancedArray(DROPS, 'vec4');
    const wall = config.halfWidth, wide = Math.ceil((2 * wall) / CELL), tall = Math.ceil(HIGH / CELL);
    const crowd: Node = (instancedArray(wide * tall, 'int') as Node).toAtomic();
    const cellOf = (p: Node): Node => ivec2(p.add(vec2(wall, 0)).div(CELL).floor());
    const read = (x: Node, y: Node): Node => float(atomicLoad(crowd.element(y.clamp(0, tall - 1).mul(wide).add(x.clamp(0, wide - 1)))) as Node);

    const clear = (Fn(() => { atomicStore(crowd.element(instanceIndex), int(0)); }) as Node)().compute(wide * tall);

    const count = (Fn(() => {
      const s = state.element(instanceIndex).toVar(), l = look.element(instanceIndex).toVar();
      // New drops take the place of the oldest ones.
      Loop(SOURCES, ({ i }: { i: Node }) => {
        const r = range.element(i), place = int(instanceIndex).sub(int(r.x)).add(DROPS).mod(DROPS);
        If(place.lessThan(int(r.y)), () => {
          const from = source.element(i), tint = color.element(i);
          const h = (n: number): Node => hash(instanceIndex.add(uint(this.salt)).add(uint(n * 7919)));
          const turn = h(1).mul(Math.PI * 2), out = vec2(turn.cos(), turn.sin()), away = vec2(r.z, r.w);
          const free = float(1).sub(length(away).min(1));
          // A burst goes all around. A splash goes mostly along the surface and a little away from it.
          const spread = out.mul(sqrt(h(2)).mul(0.6).add(0.4));
          const along = vec2(away.y.negate(), away.x).mul(h(3).sub(0.5).mul(2.4)).add(away.mul(h(4).mul(0.95).add(0.1)));
          const speed = from.w.mul(pow(h(5), 1.4).mul(0.95).add(0.12));
          s.assign(vec4(from.xy.add(out.mul(from.z).mul(free.mul(0.55).add(0.45)).mul(sqrt(h(6)).mul(0.25).add(0.75))), spread.mul(free).add(along.mul(float(1).sub(free))).mul(speed)));
          l.assign(vec4(tint.rgb.mul(h(7).mul(0.5).add(0.75)), h(8).mul(1.5).add(0.9)));
        });
      });
      state.element(instanceIndex).assign(s);
      look.element(instanceIndex).assign(l);
      If(l.w.greaterThan(0), () => {
        const c = cellOf(s.xy);
        atomicAdd(crowd.element(c.y.clamp(0, tall - 1).mul(wide).add(c.x.clamp(0, wide - 1))), int(1));
      });
    }) as Node)().compute(DROPS);

    const move = (Fn(() => {
      const l = look.element(instanceIndex);
      If(l.w.greaterThan(0), () => {
        const s = state.element(instanceIndex), p = s.xy.toVar(), v = s.zw.toVar(), dt = this.dt, c = cellOf(p);
        // Pressure: away from crowded cells. One drop per cell is comfortable.
        const press = (x: number, y: number): Node => max(read(c.x.add(x), c.y.add(y)).sub(1), 0).min(14);
        const push = vec2(press(-1, 0).sub(press(1, 0)), press(0, -1).sub(press(0, 1)));
        v.addAssign(push.mul(dt.mul(26)));
        v.y.subAssign(dt.mul(config.gravity * 0.72));
        v.mulAssign(float(1).sub(dt.mul(0.55)));
        p.addAssign(v.mul(dt));
        // Drops slide around the blobs.
        Loop(this.bodyCount, ({ i }: { i: Node }) => {
          const b = circle.element(i), d = p.sub(b.xy), far = max(length(d), 1e-4);
          If(far.lessThan(b.z), () => {
            const n = d.div(far);
            p.assign(b.xy.add(n.mul(min(b.z, far.add(dt.mul(9))))));
            v.subAssign(n.mul(min(dot(v, n), 0).mul(1.15)));
          });
        });
        If(p.x.abs().greaterThan(wall - 0.04), () => { p.x.assign(p.x.sign().mul(wall - 0.04)); v.x.mulAssign(-0.3); });
        If(p.y.lessThan(0.04), () => { p.y.assign(0.04); v.y.assign(v.y.abs().mul(0.18)); v.x.mulAssign(float(1).sub(dt.mul(2.5))); });
        s.assign(vec4(p, v));
        l.w.subAssign(dt);
      });
    }) as Node)().compute(DROPS);
    this.passes = [clear, count, move];

    // Small shiny beads, stretched along their path.
    const s: Node = state.element(instanceIndex), l: Node = look.element(instanceIndex);
    const speed = length(s.zw), along = s.zw.div(max(speed, 0.01)), dir = vec2(along.x.add(smoothstep(0.02, 0, speed)), along.y);
    const size = hash(instanceIndex.add(uint(77))).pow(2).mul(0.045).add(0.022).mul(smoothstep(0, 0.35, l.w));
    const long = min(speed.mul(0.05), 1.1).add(1), q: Node = positionGeometry.xy;
    const corner = dir.mul(q.x).add(vec2(dir.y.negate(), dir.x).mul(q.y));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.positionNode = vec3(s.xy.add(dir.mul(q.x).mul(size).mul(long)).add(vec2(dir.y.negate(), dir.x).mul(q.y).mul(size).div(sqrt(long))), 0);
    const p: Node = varying(corner), tint: Node = varying(l.rgb), d = length(p), n = vec3(p, sqrt(max(float(1).sub(d.mul(d)), 0)));
    const far = max(dot(n.xy, KEY.xy.negate()), 0);
    m.colorNode = toScreen(tint.mul(pow(far, 1.3).mul(1.2).add(0.8)).add(studio(bounce(n)).mul(fresnel(n, 0.04)).mul(0.7)));
    m.opacityNode = smoothstep(1, 0.45, d);
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.instanceCount = DROPS;
    this.mesh = new THREE.Mesh(quad, m);
    this.mesh.position.z = -1.4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** (nx, ny) points away from the surface that was hit. Leave it (0, 0) for a burst in all directions. */
  spray(x: number, y: number, radius: number, speed: number, many: number, color: readonly number[], nx = 0, ny = 0): void {
    if (this.used === SOURCES) return;
    const i = this.used++, amount = Math.min(DROPS / 3, Math.round(many));
    this.sources[i].set(x, y, radius, speed);
    this.colors[i].set(color[0], color[1], color[2], 0);
    this.ranges[i].set(this.cursor, amount, nx, ny);
    this.cursor = (this.cursor + amount) % DROPS;
    this.alive = 2.6;
  }

  update(bodies: Body[], dt: number): void {
    this.mesh.visible = this.alive > 0;
    if (this.alive <= 0) return;
    this.alive -= dt;
    this.dt.value = Math.min(dt, 1 / 50);
    this.salt.value = Math.floor(Math.random() * 1e6);
    this.bodyCount.value = Math.min(MAX_BODIES, bodies.length);
    for (let i = 0; i < this.bodyCount.value; i++) { const c = centroid(bodies[i]); this.circles[i].set(c.x, c.y, bodies[i].radius * (0.5 + 0.43 * bodies[i].melt), 0); }
    this.renderer.compute(this.passes as never);
    for (let i = 0; i < this.used; i++) this.ranges[i].y = 0;
    this.used = 0;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
