import * as THREE from 'three/webgpu';
import { abs, exp, float, fract, length, max, min, mix, positionWorld, sin, smoothstep, time, uniform, vec2, vec3 } from 'three/tsl';
import { config } from '../config';
import { toScreen } from '../materials';
import { backdrop } from '../materials/light';
import type { Node } from '../materials/types';

const WALL = 0.17;

/** 0 is safe, 1 is lost. Makes the line and the top of the container glow. */
export const danger = uniform(0);

/** Distance to a box with round corners. Negative inside. */
const roundBox = (p: Node, x: number, y: number, w: number, h: number, round: number): Node => {
  const d = abs(p.sub(vec2(x, y))).sub(vec2(w - round, h - round));
  return length(max(d, 0)).add(min(max(d.x, d.y), 0)).sub(round);
};

/** Backdrop, glass container and losing line, all drawn by one shader on one rectangle. */
export function createSet(): THREE.Mesh {
  const at: Node = positionWorld.xy, w = config.halfWidth, tall = config.lineY + 0.75;
  // The outer box continues above the rim and is cut off there.
  const outer = roundBox(at, 0, tall / 2 - WALL / 2 + 1, w + WALL, tall / 2 + WALL / 2 + 1, 0.34);
  const inner = max(abs(at.x).sub(w), at.y.negate());
  const below = at.y.sub(tall);
  const inside = smoothstep(0.012, -0.012, max(inner, below));
  const glass = smoothstep(0.012, -0.012, max(max(outer, inner.negate()), below));

  let c: Node = backdrop(at);
  // Outside is darker, so the eye stays in the container.
  c = c.mul(mix(0.45, 1.12, inside));
  c = c.add(vec3(0.05, 0.07, 0.13).mul(inside).mul(0.35));
  // The corners and floor of the container get a little less light.
  c = c.mul(mix(float(1), smoothstep(-0.6, 1.6, inner.negate()).mul(0.35).add(0.65), inside));

  // Glass: bright thin edges, clear in between, lit from above.
  const edges = exp(abs(inner).mul(-34)).add(exp(abs(outer).mul(-34)));
  const height = smoothstep(-1, tall, at.y);
  const shine = mix(vec3(0.1, 0.32, 0.45), vec3(0.75, 0.72, 0.8), height);
  c = mix(c, backdrop(at.mul(0.8)).mul(1.3).add(vec3(0.03, 0.045, 0.075)).add(shine.mul(edges).mul(0.55)), glass);

  // Light that leaks out below the floor.
  const pool = exp(at.y.add(WALL).mul(1.5)).mul(smoothstep(6.4, 0, abs(at.x))).mul(smoothstep(0, -0.02, at.y.add(WALL)));
  c = c.add(vec3(0.05, 0.2, 0.27).mul(pool).mul(0.5));

  // Losing line: short soft dashes that fade out toward the walls.
  const dash = smoothstep(0.16, 0.1, abs(fract(at.x.mul(2)).sub(0.5)));
  const line = smoothstep(0.03, 0.008, abs(at.y.sub(config.lineY))).mul(dash).mul(smoothstep(w, w - 1.5, abs(at.x)));
  c = c.add(vec3(0.9, 0.6, 0.5).mul(line).mul(0.3));
  // Warning: the line heats up and its light spreads, breathing slowly.
  const alarm = smoothstep(0, 0.25, danger).mul(danger.mul(0.6).add(0.4)).mul(sin(time.mul(7)).mul(0.22).add(0.78));
  const spread = exp(abs(at.y.sub(config.lineY)).mul(-1.1)).mul(0.42).add(exp(abs(at.y.sub(config.lineY)).mul(-14)).mul(0.9));
  c = c.add(vec3(1, 0.2, 0.07).mul(spread).mul(alarm).mul(max(inside, glass)));

  const material = new THREE.MeshBasicNodeMaterial();
  material.colorNode = toScreen(c);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), material);
  mesh.position.set(0, 7, -10);
  return mesh;
}
