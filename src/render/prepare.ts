import * as THREE from 'three/webgpu';
import { allMaterials } from '../materials';
import { createBody } from '../physics/body';
import { BlobMesh } from './blobMesh';
import { shadowMaterial } from './showcase';
import type { Stage } from './renderer';

/** Build every shader before play starts, so the first merge of each kind does not stutter. */
export async function prepareMaterials(stage: Stage): Promise<void> {
  const blob = new BlobMesh(createBody(1, 0, -50, 0.5));
  blob.update(1, 0);
  const sample = blob.group.children[0] as THREE.Mesh, group = new THREE.Group();
  for (const material of [...allMaterials(), shadowMaterial()]) {
    const mesh = new THREE.Mesh(sample.geometry, material);
    mesh.userData = sample.userData;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  stage.scene.add(group);
  await stage.renderer.compileAsync(stage.scene, stage.camera);
  stage.draw(); // also builds the versions for the reflection picture
  stage.scene.remove(group);
  blob.dispose();
}
