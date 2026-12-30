import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createExerciseGroups } from './clips.mjs';

const bytes = Uint8Array.from(await readFile(new URL('./anatomy.glb', import.meta.url)));
const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
const entries = Object.assign({}, ...createExerciseGroups(asset).map(([, group]) => group));
const mixer = new AnimationMixer(asset.scene);
const meshes = [];
asset.scene.traverse((object) => {
  if (!object.isSkinnedMesh) return;
  const { position, skinIndex } = object.geometry.attributes;
  const head = [];
  const torso = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const name = object.skeleton.bones[skinIndex.getX(i)].name;
    if (name === 'Head') head.push(i);
    torso[i] = ['Pelvis', 'Lumbar', 'Chest'].includes(name);
  }
  meshes.push({ mesh: object, head, torso });
});

// Feet or fingers can hide a floating torso when only the lowest vertex is checked.
const supportedTorso = new Set([
  'Russian_Twist', '3_4_Sit-Up', 'Janda_Sit-Up', 'Sit-Up', 'Butt_Lift_Bridge', 'Single_Leg_Glute_Bridge',
  'Pelvic_Tilt_Into_Bridge', 'Crunches', 'Crunch_-_Hands_Overhead', 'Cross-Body_Crunch', 'Reverse_Crunch',
  'Supine_One-Arm_Overhead_Throw', 'Supine_Two-Arm_Overhead_Throw', 'Adductor_Groin',
  'Extended_Range_One-Arm_Kettlebell_Floor_Press', '90_90_Hamstring', 'Intermediate_Groin_Stretch',
  'Dead_Bug', 'Superman', 'Lower_Back_Curl', 'Jackknife_Sit-Up', 'Hug_Knees_To_Chest',
  'Hamstring_Stretch', 'Lying_Prone_Quadriceps', 'Air_Bike',
]);
const floor = [
  ...supportedTorso, 'Adductor', 'Quadriceps-SMR', 'Anti-Gravity_Press', 'Lying_Rear_Delt_Raise',
  'Dumbbell_Lying_Rear_Lateral_Raise', 'Dumbbell_Lying_One-Arm_Rear_Lateral_Raise',
  'Straight_Raises_on_Incline_Bench', 'Lying_High_Bench_Barbell_Curl', 'Incline_Bench_Pull',
  'Alternating_Renegade_Row', 'Barbell_Ab_Rollout',
];
const barbell = [
  'Lying_High_Bench_Barbell_Curl', 'Standing_Bradford_Press', 'Bradford_Rocky_Presses', 'Push_Press_-_Behind_the_Neck',
  'Clean', 'Hang_Clean', 'Split_Clean', 'Power_Clean', 'Clean_and_Press', 'Clean_and_Jerk', 'Hang_Clean_-_Below_the_Knees',
  'Snatch', 'Power_Snatch', 'Split_Snatch', 'Hang_Snatch', 'Hang_Snatch_-_Below_Knees', 'Muscle_Snatch',
];

const failures = [];
const vertex = new Vector3();
function inspect(key, checkBar) {
  const { clip, propClip } = entries['local:exercise:' + key];
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
  action.play().paused = true;
  const shaft = checkBar && propClip.tracks.find((track) => track.name === '.position').createInterpolant();
  // Sample bar paths at 50 Hz and floor contact at eighths of a rep.
  const times = shaft ? Array.from({ length: Math.ceil(clip.duration * 50) }, (_, i) => i / 50)
    : Array.from({ length: 8 }, (_, i) => clip.duration * i / 8);
  const distances = times.map((time) => {
    action.time = time;
    mixer.update(0);
    asset.scene.updateMatrixWorld();
    const bar = shaft && shaft.evaluate(time);
    let minimum = Infinity;
    let back = Infinity;
    for (const { mesh, head, torso } of meshes) {
      const count = bar ? head.length : mesh.geometry.attributes.position.count;
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(bar ? head[i] : i, vertex).applyMatrix4(mesh.matrixWorld);
        // Each selected shaft runs along world X. Exclude vertices beyond the ends.
        if (bar && Math.abs(vertex.x - bar[0]) > .655) continue;
        const distance = bar ? Math.hypot(vertex.y - bar[1], vertex.z - bar[2]) : vertex.y;
        minimum = Math.min(minimum, distance);
        if (!bar && torso[i]) back = Math.min(back, vertex.y);
      }
    }
    const label = key + ' at ' + time.toFixed(2) + 's';
    if (supportedTorso.has(key) && back > .015) failures.push(label + ' torso lost floor contact');
    if (!bar && (!Number.isFinite(minimum) || minimum < -.003 || minimum > .015)) failures.push(label + ' outside floor tolerance');
    if (bar && (!Number.isFinite(minimum) || minimum <= .01425)) failures.push(label + ' shaft intersects head');
    return minimum * 1000;
  });
  const closest = Math.min(...distances);
  const time = times[distances.indexOf(closest)];
  console.log(key, shaft ? `head to shaft axis: ${closest.toFixed(2)} mm at ${time.toFixed(2)} s`
    : `lowest vertex above floor (mm): ${distances.map(Math.round).join(' ')}`);
  action.stop();
}

for (const key of floor) inspect(key, false);
for (const key of barbell) inspect(key, true);
assert.deepEqual(failures, [], 'Contact failures: ' + failures.join(', '));
