import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { rep } from './barbell-standing-more.mjs';

const materials = {
  steel: new MeshStandardMaterial({ color: 0x697986, metalness: .45, roughness: .46 }),
  chrome: new MeshStandardMaterial({ color: 0x9aa4ab, metalness: .62, roughness: .34 }),
  pad: new MeshStandardMaterial({ color: 0x252e36, roughness: .86 }),
  weight: new MeshStandardMaterial({ color: 0x475562, metalness: .28, roughness: .57 }),
  pin: new MeshStandardMaterial({ color: 0xb57e39, metalness: .38, roughness: .42 }),
  cable: new MeshStandardMaterial({ color: 0x1e2429, metalness: .35, roughness: .65 }),
  pulley: new MeshStandardMaterial({ color: 0x34404a, metalness: .45, roughness: .42 }),
};
const vertical = new Vector3(0, 1, 0);

export function createMachineStrengthFixture(entry, scene, _bar) {
  const root = new Group();
  root.name = entry.machineStrengthFixture.name;
  const stackLift = entry.machineStrengthFixture.stackLift;
  let liftY = 0;
  const updates = [];
  function endpoint(ref) {
    if (Array.isArray(ref)) {
      const fixed = new Vector3(...ref);
      return () => fixed.clone();
    }
    if (ref.lifted) {
      const base = endpoint(ref.lifted);
      return () => {
        const p = base();
        p.y += liftY;
        return p;
      };
    }
    if (ref.at) {
      const at = endpoint(ref.at);
      const shift = new Vector3(...ref.shift);
      return () => at().add(shift);
    }
    if (ref.from) {
      const from = endpoint(ref.from);
      const to = endpoint(ref.to);
      const shift = new Vector3(...ref.shift);
      return () => from().lerp(to(), ref.fraction).add(shift);
    }
    const bone = scene.getObjectByName(ref.bone);
    const local = new Vector3(...ref.offset);
    return () => bone.localToWorld(local.clone());
  }

  for (const { name, size, at, angle = 0, follow, from, to, radius, material = 'steel', lifted } of
    entry.machineStrengthFixture.parts) {
    const segment = Boolean(from);
    const geometry = radius ? new CylinderGeometry(radius, radius, 1, 20)
      : new BoxGeometry(...(segment ? [size[0], 1, size[1]] : size));
    const mesh = new Mesh(geometry, materials[material]);
    mesh.name = name;
    root.add(mesh);
    if (segment) {
      const start = endpoint(from);
      const end = endpoint(to);
      updates.push(() => {
        const a = start();
        const axis = end().sub(a);
        const len = axis.length();
        mesh.position.copy(a).addScaledVector(axis, .5);
        mesh.scale.y = Math.max(.0001, len);
        if (len > 1e-6) mesh.quaternion.setFromUnitVectors(vertical, axis.multiplyScalar(1 / len));
      });
    } else {
      const position = endpoint(at);
      const joint = follow && scene.getObjectByName(follow);
      const rotation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), angle);
      updates.push(() => {
        mesh.position.copy(position());
        if (lifted) mesh.position.y += liftY;
        if (joint) joint.getWorldQuaternion(mesh.quaternion).multiply(rotation);
        else mesh.quaternion.copy(rotation);
      });
    }
  }
  return {
    root,
    update: (time = 0) => {
      liftY = stackLift ? stackLift.travel * rep(stackLift.phases, time) : 0;
      updates.forEach((update) => update());
    },
  };
}
