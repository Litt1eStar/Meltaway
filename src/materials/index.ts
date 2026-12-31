import * as THREE from 'three/webgpu';
import { attribute, dot, exp, float, floor, Fn, fract, If, length, max, mix, positionLocal, positionWorld, pow, renderOutput, screenCoordinate, sin, smoothstep, sqrt, time, userData, varying, vec2, vec3, vec4 } from 'three/tsl';
import { honey } from './honey';
import { forMirror, mirror } from './light';
import { metal } from './metal';
import { aurora, ink, jade, lava, opal, pearl, storm } from './rare';
import type { Material, Node, Surface } from './types';
import { water } from './water';

/** One material per tier. Index 0 is unused. */
const TIERS: Material[] = [water, water, honey, metal, jade, pearl, ink, opal, lava, storm, aurora];

/** How a hit runs over each skin: how tight the waves are, how fast they travel, how high they are, and how fast they fade. */
export const WAVES: { tight: number; speed: number; high: number; fade: number }[] = [
  { tight: 12, speed: 3.4, high: 0.55, fade: 2 },
  { tight: 13, speed: 4.2, high: 0.8, fade: 1.6 }, // water: high waves that keep running
  { tight: 5, speed: 1.3, high: 0.6, fade: 2.6 }, // honey: one slow, thick wave
  { tight: 24, speed: 7.5, high: 0.42, fade: 1.5 }, // metal: fine rings that race around, like a struck bell
  { tight: 9, speed: 5, high: 0.16, fade: 5 }, // jade: almost hard
  { tight: 8, speed: 3.4, high: 0.32, fade: 2.6 }, // pearl
  { tight: 7, speed: 2, high: 0.7, fade: 1.7 }, // ink: lazy swell
  { tight: 15, speed: 5, high: 0.4, fade: 2.4 }, // opal
  { tight: 4.5, speed: 1.1, high: 0.5, fade: 2.4 }, // lava: heavy and slow
  { tight: 18, speed: 6.5, high: 0.6, fade: 1.5 }, // storm: nervous
  { tight: 6, speed: 1.9, high: 0.6, fade: 1.3 }, // aurora: long and calm
];

/** Outline direction at the edge, zero in the middle. The mesh fills it in. */
const tilt = (): Node => varying(attribute('tilt', 'vec2'));

export function surface(tier: number): Surface {
  const { tight, speed, high } = WAVES[tier];
  const lean = tilt(), edge = length(lean).min(1), at: Node = positionWorld.xy;
  const centre: Node = userData('centre', 'vec2'), radius: Node = userData('radius', 'float'), impact: Node = userData('impact', 'float'), age: Node = userData('age', 'float');
  // A ball that is slightly flat in front, because it leans against the glass.
  const steep = pow(edge, 1.25).mul(0.992);
  const flat = lean.div(max(edge, 1e-4)).mul(steep);

  // Waves run over the skin, away from the place that was hit. Guard with uniform branch so calm blobs skip it.
  const local = varying(positionLocal.xy.sub(centre).div(radius));
  const waveShift = (Fn(() => {
    const out = vec2(0).toVar();
    If(impact.greaterThan(1e-4), () => {
      const from = local.sub(userData('hit', 'vec2') as Node), far = length(from), behind = far.sub(age.mul(speed));
      const way = from.div(max(far, 0.05));
      const wave = sin(behind.mul(tight)).mul(exp(behind.mul(1.7)).min(1)).mul(smoothstep(0.1, -0.1, behind)).mul(impact)
        // A sideways hit pushes the waves forward.
        .mul(dot(way, userData('push', 'vec2') as Node).add(1));
      out.assign(way.mul(wave).mul(high));
    });
    return out;
  }) as Node)();
  const n = vec3(flat.add(waveShift), sqrt(float(1).sub(steep.mul(steep)))).normalize();
  return { normal: n, edge, local, thickness: n.z, at, radius, impact, seed: userData('seed', 'float') };
}

/**
 * Turns light into the final screen colour, with a film-like limit on bright areas and fine moving grain that also hides colour steps.
 * Every material must end with this. Three.js can do it for the whole screen, but its extra pass took most of the frame on weak devices.
 */
export const toScreen = (light: Node): Node =>
  renderOutput(vec4(light, 1), THREE.NeutralToneMapping, THREE.SRGBColorSpace).rgb.add(fract(sin(screenCoordinate.x.mul(12.9898).add(screenCoordinate.y.mul(78.233)).add(floor(time.mul(18)).mod(50).mul(3.7))).mul(43758.5453)).sub(0.5).mul(0.009));

/** Finish a material. `solid` is 1 for blobs and 0 for the set, so reflections can tell them apart. */
export function finish(material: THREE.NodeMaterial, light: Node, solid: number): void {
  // The reflection picture keeps real light. Very bright lamps are limited, or they would glow through everything.
  // Bright spots spread a little in every real lens. Uniform branch skips glare, tone mapping and grain in mirror pass.
  material.outputNode = (Fn(() => {
    const out = vec4(0).toVar();
    If(forMirror.greaterThan(0.5), () => {
      out.assign(vec4(light.min(8), solid));
    }).Else(() => {
      const glare = mirror(positionWorld.xy, 4).rgb.mul(0.022).add(mirror(positionWorld.xy, 5.5).rgb.mul(0.03));
      out.assign(vec4(toScreen(light.mul(0.985).add(glare)), 1));
    });
    return out;
  }) as Node)();
}

/** The blob that may end the run glows red from its edge, breathing like the losing line. */
function build(color: Node, s: Surface): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial();
  const alarm: Node = userData('alarm', 'float');
  finish(material, (Fn(() => {
    const out = vec3(color).toVar();
    // Calm blobs skip it.
    If(alarm.greaterThan(0.002), () => {
      out.addAssign(vec3(1, 0.17, 0.05).mul(pow(s.edge, 3).mul(1.5).add(0.1)).mul(alarm).mul(sin(time.mul(7)).mul(0.22).add(0.78)));
    });
    return out;
  }) as Node)(), 1);
  return material;
}

const finished = new Map<number, THREE.Material>();
const changing = new Map<number, THREE.Material>();

export function materialFor(tier: number): THREE.Material {
  let m = finished.get(tier);
  if (!m) { const s = surface(tier); finished.set(tier, (m = build(TIERS[tier](s), s))); }
  return m;
}

/** The new material spreads outward from the point where two blobs met, behind an uneven front that catches a little light. */
export function meltingInto(tier: number): THREE.Material {
  let m = changing.get(tier);
  if (!m) {
    const s = surface(tier), melt: Node = userData('melt', 'float');
    const uneven = sin(s.at.x.mul(4.3).add(time.mul(3))).add(sin(s.at.y.mul(5.1).sub(time.mul(2.3)))).mul(0.055);
    const front = s.edge.add(uneven).sub(melt.mul(1.45).sub(0.2));
    const c = mix(TIERS[tier](s), TIERS[tier - 1](s), smoothstep(-0.09, 0.09, front));
    const line = exp(front.mul(front).mul(-90)).mul(smoothstep(1, 0.75, melt));
    changing.set(tier, (m = build(c.add(vec3(1, 0.86, 0.66).mul(line).mul(0.16)), s)));
  }
  return m;
}

/** Every material that can appear, so they can be prepared before play starts. */
export function allMaterials(): THREE.Material[] {
  const list: THREE.Material[] = [];
  for (let tier = 1; tier < TIERS.length; tier++) {
    list.push(materialFor(tier));
    if (tier > 1) list.push(meltingInto(tier));
  }
  return list;
}
