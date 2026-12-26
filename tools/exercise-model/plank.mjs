import { Vector3 } from 'three';

// Pivot a straight plank about planted ankles. The shoulder travels on a circle,
// so solve the straight-arm angle from wrist reach instead of guessing a hip height.
export function plankPose(bone, ankle, wrist, bentHeight, amount) {
  const length = (name) => bone(name + 'L').position.length();
  const thigh = bone('ThighL').position;
  const leg = Math.sqrt((length('Shin') + length('Foot') - .001) ** 2 - (ankle.x - thigh.x) ** 2);
  const reach = length('Forearm') + length('Hand') - .001;
  const hip = new Vector3(-ankle.x, leg - thigh.y, -thigh.z);
  const shoulder = hip.clone().add(bone('Lumbar').position)
    .add(bone('Chest').position).add(bone('ArmL').position);
  const radius = Math.hypot(shoulder.y, shoulder.z);
  const dy = wrist.y - ankle.y;
  const dz = wrist.z - ankle.z;
  const dx = wrist.x - ankle.x - shoulder.x;
  const distance = Math.hypot(dy, dz);
  const extended = Math.atan2(dz, dy) - Math.acos((radius ** 2 + distance ** 2 + dx ** 2 - reach ** 2)
    / (2 * radius * distance));
  const bent = Math.sign(dz) * Math.acos((bentHeight - ankle.y) / radius);
  const tilt = extended + (bent - extended) * amount - Math.atan2(shoulder.z, shoulder.y);
  hip.applyAxisAngle(new Vector3(1, 0, 0), tilt).add(ankle);
  return { hip, tilt };
}
