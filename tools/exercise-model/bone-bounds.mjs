import { Box3, Vector3, Vector4 } from 'three';

export function measureBoneBounds(scene) {
  const boneBounds = new Map();
  const point = new Vector3();
  const skinIndices = new Vector4();
  const skinWeights = new Vector4();
  scene.traverse((object) => {
    if (!object.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = object.geometry.attributes;
    const { bones, boneInverses } = object.skeleton;
    const bindToBone = boneInverses.map((inverse) => inverse.clone().multiply(object.bindMatrix));
    const boxes = bones.map((bone) => {
      if (!boneBounds.has(bone)) boneBounds.set(bone, new Box3());
      return boneBounds.get(bone);
    });
    for (let vertex = 0; vertex < position.count; vertex++) {
      skinIndices.fromBufferAttribute(skinIndex, vertex);
      skinWeights.fromBufferAttribute(skinWeight, vertex);
      for (let i = 0; i < 4; i++) {
        if (skinWeights.getComponent(i) === 0) continue;
        const joint = skinIndices.getComponent(i);
        boxes[joint].expandByPoint(point.fromBufferAttribute(position, vertex).applyMatrix4(bindToBone[joint]));
      }
    }
  });
  for (const [bone, box] of boneBounds) {
    if (box.isEmpty()) boneBounds.delete(bone);
  }
  return boneBounds;
}
