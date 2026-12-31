import * as THREE from 'three/webgpu';
import { abs, exp, float, Fn, fract, If, length, max, min, mix, positionWorld, sin, smoothstep, time, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { config } from '../config';
import { finish } from '../materials';
import { backdrop, mirror } from '../materials/light';
import { noise } from '../materials/noise';
import type { Node } from '../materials/types';
import { HELPERS } from './renderer';

/** Thickness of the glass walls and of the heavy glass bottom. */
const WALL = 0.2, BASE = 0.42;

/** 0 is safe, 1 is lost. Makes the line and the top of the container glow. */
export const danger = uniform(0);

/** A big moment: where it happens, its light, and how strong it is (0 to 1). The room goes dark around it. */
export const spotlight = { at: uniform(new THREE.Vector2()), color: uniform(new THREE.Vector3(1, 1, 1)), strength: uniform(0) };

/** How far the light has spread from the first landing. Far more than the room once the game has started. */
export const opened = uniform(1000);
const openLight = (at: Node): Node => smoothstep(opened as Node, (opened as Node).mul(0.55).sub(1), length(at));

/** Distance to a box with round corners. Negative inside. */
const roundBox = (p: Node, x: number, y: number, w: number, h: number, round: number): Node => {
  const d = abs(p.sub(vec2(x, y))).sub(vec2(w - round, h - round));
  return length(max(d, 0)).add(min(max(d.x, d.y), 0)).sub(round);
};
const line = (d: Node, width: number): Node => exp(d.mul(d).mul(-1 / (width * width)));

/** The studio: paper wall, black polished table, thick glass container and losing line. One shader on one rectangle. */
export function createSet(): THREE.Mesh {
  const at: Node = positionWorld.xy, w = config.halfWidth, tall = config.lineY + 0.75;
  const outer = roundBox(at, 0, (tall - BASE) / 2 + 1, w + WALL, (tall + BASE) / 2 + 1, 0.16), inner = max(abs(at.x).sub(w), at.y.negate()), below = at.y.sub(tall);
  const inside = smoothstep(0.012, -0.012, max(inner, below));
  const glass = smoothstep(0.012, -0.012, max(max(outer, inner.negate()), below));

  // Every pixel only calculates the part it shows. The set fills the whole screen, so this matters most for speed.
  const drawn: Node = (Fn(() => {
    const c = vec3(0).toVar();
    const deep = float(-BASE).sub(at.y);
    If(deep.lessThan(0.01), () => {
      c.assign(backdrop(at).mul(mix(float(0.8), float(1.12), inside)));
      If(inside.greaterThan(0), () => {
        // Blobs block the light on the wall behind them, and tint what passes through.
        const shade = mirror(at.add(vec2(-0.32, 0.5)), 4.5).add(mirror(at.add(vec2(-0.1, 0.95)), 5.5)).mul(0.5).toVar();
        c.assign(c.mul(mix(float(1), float(1).sub(shade.a.mul(0.72)), inside)).add(shade.rgb.mul(shade.a).mul(inside).mul(0.09)));
      });
    });

    // Table: a dark mirror. The reflection fades and softens with distance.
    If(deep.greaterThan(-0.01), () => {
      const base = vec3(0.005, 0.0055, 0.007).toVar();
      If(abs(at.x).lessThan(6), () => {
        const image = mirror(vec2(at.x, deep.sub(BASE)), deep.max(0).mul(1.7).add(1.7)).rgb.min(3);
        base.addAssign(image.mul(exp(deep.max(0).mul(-1.15))).mul(0.42).mul(smoothstep(6, 5, abs(at.x))));
      });
      const contact = smoothstep(0.16, 0, deep).mul(smoothstep(w + 0.5, w, abs(at.x)));
      c.assign(mix(c, base.mul(float(1).sub(contact.mul(0.75))), smoothstep(-0.01, 0.01, deep)));
    });

    // Glass: the edges squeeze a mirrored picture of the inside into a narrow band.
    If(glass.greaterThan(0), () => {
      const wall = abs(at.x).sub(w).max(0), floor = at.y.negate().max(0), height = smoothstep(-0.5, tall, at.y);
      const squeezed = mirror(vec2(at.x.sign().mul(min(abs(at.x), w).sub(wall.mul(3.4)).sub(0.06)), at.y.max(0).add(floor.mul(2)).add(0.05)), 1.4).rgb;
      // Polished edges catch the strip lights. The left lamp is warmer and weaker.
      const lamp = mix(vec3(0.62, 0.58, 0.54), vec3(0.82, 0.9, 1), smoothstep(-1, 1, at.x)).mul(height.mul(0.8).add(0.2));
      const g = squeezed.mul(0.62).mul(vec3(0.9, 0.97, 0.96)).add(backdrop(at.mul(0.8)).mul(0.35))
        .add(lamp.mul(line(outer.add(0.03), 0.017).mul(0.85).add(line(inner.sub(0.022), 0.012).mul(0.34)).add(line(outer.add(0.085), 0.008).mul(0.2))))
        // The rim is ground flat and shines.
        .add(vec3(0.95, 0.97, 1).mul(line(below.add(0.03), 0.02)).mul(0.75));
      c.assign(mix(c, g, glass));
    });

    const k = spotlight.strength as Node;
    If(k.greaterThan(0), () => {
      const away = length(at.sub(spotlight.at));
      c.assign(c.mul(float(1).sub(k.mul(0.78))).add((spotlight.color as Node).mul(exp(away.mul(away).mul(-0.07))).mul(k).mul(inside.mul(0.8).add(0.2)).mul(0.16)));
    });

    // Losing line: engraved dashes that fade out toward the walls.
    const up = at.y.sub(config.lineY);
    If(abs(up).lessThan(0.12), () => {
      const dash = smoothstep(0.16, 0.12, abs(fract(at.x.mul(2)).sub(0.5)));
      const mark = dash.mul(smoothstep(w, w - 1.5, abs(at.x)));
      c.assign(c.add(vec3(0.7, 0.72, 0.76).mul(line(up, 0.016)).mul(mark).mul(0.32)).sub(vec3(0.03).mul(line(up.sub(0.03), 0.016)).mul(mark)).max(0));
    });

    // Warning: the line heats up and its light spreads, breathing slowly.
    If(danger.greaterThan(0), () => {
      const alarm = smoothstep(0, 0.25, danger).mul(danger.mul(0.6).add(0.4)).mul(sin(time.mul(7)).mul(0.22).add(0.78));
      const spread = exp(abs(up).mul(-1.1)).mul(0.3).add(exp(abs(up).mul(-14)).mul(0.9));
      c.addAssign(vec3(1, 0.17, 0.05).mul(spread).mul(alarm).mul(max(inside, glass)));
    });

    If(opened.lessThan(999), () => {
      c.mulAssign(openLight(at));
    });
    return c;
  }) as Node)();

  const material = new THREE.MeshBasicNodeMaterial();
  finish(material, drawn, 0);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), material);
  mesh.position.set(0, 7, -10);
  // Draw after opaque blobs so hardware Early-Z skips the backdrop behind every blob.
  mesh.renderOrder = 1;
  return mesh;
}

/** The front pane: a faint reflection of the big lamp that shows dust and smudges. Never strong enough to hide the pile. */
export function createPane(): THREE.Mesh {
  const at: Node = positionWorld.xy, w = config.halfWidth, tall = config.lineY + 0.75;
  const color = (Fn(() => {
    const slant = at.x.add(at.y.mul(0.42)), sheen = smoothstep(-2.6, -1.4, slant).mul(smoothstep(1.1, 0.2, slant)).mul(smoothstep(1.5, tall, at.y));
    const cloth = noise(at.mul(0.043)), smudge = smoothstep(0.5, 0.85, cloth.r).mul(noise(at.mul(vec2(0.31, 0.09))).g);
    const nDust = noise(at.mul(0.61));
    const dust = smoothstep(0.93, 0.99, nDust.b).mul(smoothstep(0.86, 0.87, nDust.a));
    const light = sheen.mul(smudge.mul(1.1).add(0.55)).mul(0.022).add(dust.mul(sheen.mul(0.16).add(0.02)));
    const out = vec3(0.92, 0.96, 1).mul(light).toVar();
    If(opened.lessThan(999), () => {
      out.mulAssign(openLight(at));
    });
    return out;
  }) as Node)();
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.outputNode = vec4(color.mul(1.8), 1);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, tall), material);
  mesh.position.set(0, tall / 2, 1);
  mesh.layers.set(HELPERS); // never drawn in the reflection picture
  return mesh;
}
