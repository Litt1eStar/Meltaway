import * as THREE from 'three/webgpu';
import { attribute, exp, float, floor, fract, length, max, mix, positionLocal, positionWorld, pow, renderOutput, screenCoordinate, sin, smoothstep, sqrt, time, uniform, userData, varying, vec2, vec3, vec4 } from 'three/tsl';
import { honey } from './honey';
import { metal } from './metal';
import { aurora, ink, jade, lava, opal, pearl, storm } from './rare';
import type { Material, Node, Surface } from './types';
import { water } from './water';

/** One material per tier. Index 0 is unused. */
const TIERS: Material[] = [water, water, honey, metal, jade, pearl, ink, opal, lava, storm, aurora];

/** Outline direction at the edge, zero in the middle. The mesh fills it in. */
const tilt = (): Node => varying(attribute('tilt', 'vec2'));

function surface(): Surface {
  const lean = tilt(), edge = length(lean).min(1);
  // A gentle dome in the middle that turns away quickly near the edge.
  const steep = pow(edge, 1.7).mul(0.985);
  const flat = lean.div(max(edge, 1e-4)).mul(steep);
  const z = sqrt(float(1).sub(steep.mul(steep)));
  return {
    normal: vec3(flat, z), edge,
    // Real place in the blob, so patterns do not stretch when it is squashed.
    local: positionLocal.xy.sub(userData('centre', 'vec2') as Node).div(userData('radius', 'float') as Node), thickness: z, at: positionWorld.xy,
    radius: userData('radius', 'float'), impact: userData('impact', 'float'), seed: userData('seed', 'float'),
  };
}

/** 1 normally. Lower dims the whole world. */
export const brightness = uniform(1);

/**
 * Turns light into the final screen colour, with a film-like limit on bright areas and fine moving grain that also hides colour steps.
 * Every material must end with this. Three.js can do it for the whole screen, but its extra pass took most of the frame on weak devices.
 */
export const toScreen = (light: Node): Node =>
  renderOutput(vec4(light.mul(brightness), 1), THREE.NeutralToneMapping, THREE.SRGBColorSpace).rgb.add(fract(sin(screenCoordinate.x.mul(12.9898).add(screenCoordinate.y.mul(78.233)).add(floor(time.mul(18)).mod(50).mul(3.7))).mul(43758.5453)).sub(0.5).mul(0.011));

function build(color: Node): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial();
  material.colorNode = toScreen(color);
  return material;
}

const finished = new Map<number, THREE.Material>();
const changing = new Map<number, THREE.Material>();

export function materialFor(tier: number): THREE.Material {
  let m = finished.get(tier);
  if (!m) finished.set(tier, (m = build(TIERS[tier](surface()))));
  return m;
}

/** The new material spreads outward from the point where two blobs met, behind a glowing uneven front. */
export function meltingInto(tier: number): THREE.Material {
  let m = changing.get(tier);
  if (!m) {
    const s = surface(), melt: Node = userData('melt', 'float');
    const uneven = sin(s.at.x.mul(4.3).add(time.mul(3))).add(sin(s.at.y.mul(5.1).sub(time.mul(2.3)))).mul(0.055);
    const front = s.edge.add(uneven).sub(melt.mul(1.45).sub(0.2));
    const c = mix(TIERS[tier](s), TIERS[tier - 1](s), smoothstep(-0.09, 0.09, front));
    const line = exp(front.mul(front).mul(-90)).mul(smoothstep(1, 0.75, melt));
    changing.set(tier, (m = build(c.add(vec3(1, 0.86, 0.66).mul(line).mul(0.9)))));
  }
  return m;
}

/** Soft shadow on the back wall. It uses the blob's own mesh, grown a little. */
const shadowMaterial = (() => {
  const material = new THREE.MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false });
  const lean = attribute('tilt', 'vec2') as Node;
  const grow = (userData('radius', 'float') as Node).mul(0.16).add(0.1);
  material.positionNode = positionLocal.add(vec3(lean.mul(grow).add(vec2(0.1, -0.16)), 0));
  material.opacityNode = smoothstep(1, 0.62, length(tilt())).mul(0.62);
  return material;
})();

/** Water also focuses light: a bright patch inside its shadow, on the side away from the lamp. */
const waterShadow = (() => {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const lean = attribute('tilt', 'vec2') as Node, r = userData('radius', 'float') as Node, d = length(tilt());
  material.positionNode = positionLocal.add(vec3(lean.mul(r.mul(0.16).add(0.1)).add(vec2(0.24, -0.36).mul(r.add(0.3))), 0));
  const web = sin(positionWorld.x.mul(9).add(time.mul(0.9))).add(sin(positionWorld.y.mul(8).add(positionWorld.x.mul(5)).sub(time.mul(0.7)))).mul(0.5);
  const light = smoothstep(0.95, 0.35, d);
  material.colorNode = toScreen(vec3(0.07, 0.3, 0.4).mul(light).mul(pow(float(1).sub(web.abs()), 3).mul(0.9).add(0.45)));
  material.opacityNode = smoothstep(1, 0.55, d).mul(0.6);
  return material;
})();

export const shadowFor = (tier: number): THREE.Material => (tier === 1 ? waterShadow : shadowMaterial);

/** Every material that can appear, so they can be prepared before play starts. */
export function allMaterials(): THREE.Material[] {
  const list: THREE.Material[] = [shadowMaterial, waterShadow];
  for (let tier = 1; tier < TIERS.length; tier++) {
    list.push(materialFor(tier));
    if (tier > 1) list.push(meltingInto(tier));
  }
  return list;
}
