import * as THREE from 'three/webgpu';
import { attribute, exp, float, floor, fract, length, max, mix, positionLocal, positionWorld, pow, renderOutput, screenCoordinate, select, sin, smoothstep, sqrt, time, uniform, userData, varying, vec3, vec4 } from 'three/tsl';
import { honey } from './honey';
import { forMirror, mirror } from './light';
import { metal } from './metal';
import { aurora, ink, jade, lava, opal, pearl, storm } from './rare';
import type { Material, Node, Surface } from './types';
import { water } from './water';

/** One material per tier. Index 0 is unused. */
const TIERS: Material[] = [water, water, honey, metal, jade, pearl, ink, opal, lava, storm, aurora];

/** Outline direction at the edge, zero in the middle. The mesh fills it in. */
const tilt = (): Node => varying(attribute('tilt', 'vec2'));

function surface(): Surface {
  const lean = tilt(), edge = length(lean).min(1), at: Node = positionWorld.xy;
  const centre: Node = userData('centre', 'vec2'), radius: Node = userData('radius', 'float'), impact: Node = userData('impact', 'float'), age: Node = userData('age', 'float');
  // A ball that is slightly flat in front, because it leans against the glass.
  const steep = pow(edge, 1.25).mul(0.992);
  const flat = lean.div(max(edge, 1e-4)).mul(steep);

  // Waves run over the skin, away from the place that was hit.
  const local = positionLocal.xy.sub(centre).div(radius), from = local.sub(userData('hit', 'vec2') as Node), far = length(from), behind = far.sub(age.mul(3.4));
  const wave = sin(behind.mul(12)).mul(exp(behind.mul(1.7)).min(1)).mul(smoothstep(0.1, -0.1, behind)).mul(impact);
  const n = vec3(flat.add(from.div(max(far, 0.05)).mul(wave).mul(0.55)), sqrt(float(1).sub(steep.mul(steep)))).normalize();
  return { normal: n, edge, local, thickness: n.z, at, radius, impact, seed: userData('seed', 'float') };
}

/** 1 normally. Lower dims the whole world. */
export const brightness = uniform(1);

/**
 * Turns light into the final screen colour, with a film-like limit on bright areas and fine moving grain that also hides colour steps.
 * Every material must end with this. Three.js can do it for the whole screen, but its extra pass took most of the frame on weak devices.
 */
export const toScreen = (light: Node): Node =>
  renderOutput(vec4(light.mul(brightness), 1), THREE.NeutralToneMapping, THREE.SRGBColorSpace).rgb.add(fract(sin(screenCoordinate.x.mul(12.9898).add(screenCoordinate.y.mul(78.233)).add(floor(time.mul(18)).mod(50).mul(3.7))).mul(43758.5453)).sub(0.5).mul(0.009));

/** Finish a material. `solid` is 1 for blobs and 0 for the set, so reflections can tell them apart. */
export function finish(material: THREE.NodeMaterial, light: Node, solid: number): void {
  // The reflection picture keeps real light. Very bright lamps are limited, or they would glow through everything.
  // Bright spots spread a little in every real lens.
  const glare = mirror(positionWorld.xy, 4).rgb.mul(0.022).add(mirror(positionWorld.xy, 5.5).rgb.mul(0.03));
  material.outputNode = select(forMirror.greaterThan(0.5), vec4(light.min(8), solid), vec4(toScreen(light.mul(0.985).add(glare)), 1));
}

function build(color: Node): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial();
  finish(material, color, 1);
  return material;
}

const finished = new Map<number, THREE.Material>();
const changing = new Map<number, THREE.Material>();

export function materialFor(tier: number): THREE.Material {
  let m = finished.get(tier);
  if (!m) finished.set(tier, (m = build(TIERS[tier](surface()))));
  return m;
}

/** The new material spreads outward from the point where two blobs met, behind an uneven front that catches a little light. */
export function meltingInto(tier: number): THREE.Material {
  let m = changing.get(tier);
  if (!m) {
    const s = surface(), melt: Node = userData('melt', 'float');
    const uneven = sin(s.at.x.mul(4.3).add(time.mul(3))).add(sin(s.at.y.mul(5.1).sub(time.mul(2.3)))).mul(0.055);
    const front = s.edge.add(uneven).sub(melt.mul(1.45).sub(0.2));
    const c = mix(TIERS[tier](s), TIERS[tier - 1](s), smoothstep(-0.09, 0.09, front));
    const line = exp(front.mul(front).mul(-90)).mul(smoothstep(1, 0.75, melt));
    changing.set(tier, (m = build(c.add(vec3(1, 0.86, 0.66).mul(line).mul(0.16)))));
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
