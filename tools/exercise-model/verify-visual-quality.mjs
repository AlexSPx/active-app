import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createExerciseGroups, dumbbellGripTransform } from './clips.mjs';

const bytes = Uint8Array.from(await readFile(new URL('./anatomy.glb', import.meta.url)));
const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
const catalog = JSON.parse(await readFile(new URL('../../apps/client/lib/data/exercise-catalog.json', import.meta.url)));
const catalogById = new Map(catalog.map((c) => [c.id, c]));
const groups = createExerciseGroups(asset);

const muscleMap = {
  quadriceps: 'Quadriceps',
  glutes: 'Glutes',
  adductors: 'Adductors',
  abductors: 'Glutes',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
  abdominals: 'Core',
  lower_back: 'Upper back',
  middle_back: 'Upper back',
  lats: 'Upper back',
  traps: 'Upper back',
  chest: 'Chest',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  neck: 'Other anatomy',
};

const boneNames = [
  'Pelvis', 'Lumbar', 'Chest', 'Head',
  'ThighL', 'ShinL', 'FootL', 'ArmL', 'ForearmL', 'HandL',
  'ThighR', 'ShinR', 'FootR', 'ArmR', 'ForearmR', 'HandR',
];
const bones = Object.fromEntries(boneNames.map((n) => [n, asset.scene.getObjectByName(n)]));
const restPos = Object.fromEntries(boneNames.map((n) => [n, bones[n].position.clone()]));
const restQuat = Object.fromEntries(boneNames.map((n) => [n, bones[n].quaternion.clone()]));

const mixer = new THREE.AnimationMixer(asset.scene);
const nanIds = [];
const missingMuscleIds = [];
const shoulderDetachIds = [];

for (const [, entries] of groups) {
  for (const [id, entry] of Object.entries(entries)) {
    const cat = catalogById.get(id);
    const expectedPrimary = [...new Set((cat?.primaryMuscles ?? []).map((m) => muscleMap[m]).filter(Boolean))];
    const missing = expectedPrimary.filter((m) => !(entry.primary ?? []).includes(m) && !(entry.supporting ?? []).includes(m));
    if (missing.length) missingMuscleIds.push(`${id} (${missing.join(',')})`);

    for (const clip of [entry.clip, entry.propClip, entry.secondPropClip].filter(Boolean)) {
      for (const track of clip.tracks) {
        if (track.values.some((v) => !Number.isFinite(v))) nanIds.push(`${id}:${track.name}`);
      }
    }

    const action = mixer.clipAction(entry.clip).setLoop(THREE.LoopOnce, 1);
    action.play().paused = true;
    let maxShoulderShift = 0;
    // Sample at a consistent interval. A dozen poses across a long clip
    // can miss an elbow or wrist flipping between two adjacent keys.
    const steps = Math.ceil(entry.clip.duration * 40);
    const previous = boneNames.map(() => new THREE.Quaternion());
    const current = new THREE.Quaternion();
    const start = boneNames.map(() => new THREE.Vector3());
    for (let s = 0; s <= steps; s++) {
      action.time = entry.clip.duration * s / steps;
      mixer.update(0);
      asset.scene.updateMatrixWorld();
      for (const [i, name] of boneNames.entries()) {
        const matrix = bones[name].matrixWorld;
        if (matrix.elements[13] < -.001) {
          assert.fail(`${id} ${name} below the floor at ${action.time.toFixed(3)}s`);
        }
        current.setFromRotationMatrix(matrix);
        if (!s) start[i].setFromMatrixPosition(matrix);
        else if (previous[i].angleTo(current) > THREE.MathUtils.degToRad(35)) {
          assert.fail(`${id} ${name} turned over 35° in 25 ms at ${action.time.toFixed(3)}s`);
        }
        previous[i].copy(current);
      }
      for (const side of ['L', 'R']) {
        const shift = bones['Arm' + side].position.distanceTo(restPos['Arm' + side]);
        if (shift > maxShoulderShift) maxShoulderShift = shift;
      }
    }
    const delta = bones.Pelvis.getWorldPosition(new THREE.Vector3()).sub(start[boneNames.indexOf('Pelvis')]);
    if (!entry.oneShot && Math.hypot(delta.x, delta.z) <= .5) {
      for (const [i, name] of boneNames.entries()) {
        const gap = bones[name].getWorldPosition(new THREE.Vector3()).distanceTo(start[i]);
        assert(gap < .01, `${id} ${name} jumped ${gap.toFixed(3)}m across the loop`);
      }
    }
    if (maxShoulderShift > 0.038) {
      shoulderDetachIds.push(`${id} (${(maxShoulderShift * 100).toFixed(1)}cm)`);
    }
    action.stop();
    for (const n of boneNames) {
      bones[n].position.copy(restPos[n]);
      bones[n].quaternion.copy(restQuat[n]);
    }
  }
}

assert.deepEqual(nanIds, [], `Found NaN clip values: ${nanIds.slice(0, 10).join(', ')}`);
assert.deepEqual(missingMuscleIds, [], `Missing primary muscle mappings: ${missingMuscleIds.join(', ')}`);
assert.deepEqual(shoulderDetachIds, [], `Shoulder detachment shifts > 3.8cm: ${shoulderDetachIds.join(', ')}`);

// Measure flexion from straight (0°) in world space, independently of rig bind angles.
const demos = Object.assign({}, ...groups.map(([, entries]) => entries));
function checkRep(key, minBend, { squat = false, feet = false, palms = false, bar, sides = ['L', 'R'] } = {}) {
  const { clip, propClip } = demos['local:exercise:' + key];
  const shaft = bar === 'moving' ? propClip.tracks.find((track) => track.name === '.position').createInterpolant() : null;
  const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
  action.play().paused = true;
  for (const side of sides) {
    const point = (name) => bones[name + side].getWorldPosition(new THREE.Vector3());
    const angles = [];
    const grip = dumbbellGripTransform(side === 'L' ? 1 : -1).position;
    let ankle, wrist;
    for (let frame = 0; frame <= 60; frame++) {
      action.time = clip.duration * frame / 60;
      mixer.update(0);
      const [start, joint, end] = (squat ? ['Thigh', 'Shin', 'Foot'] : ['Arm', 'Forearm', 'Hand']).map(point);
      angles.push(THREE.MathUtils.radToDeg(joint.clone().sub(start).angleTo(end.sub(joint))));
      ankle ??= point('Foot');
      wrist ??= point('Hand');
      const label = `${key} ${side} at ${action.time.toFixed(2)}s`;
      if (feet) assert(point('Foot').distanceTo(ankle) < .003, label + ' foot slid');
      if (palms) assert(point('Hand').distanceTo(wrist) < .003, label + ' palm slid');
      if (bar) {
        const contact = bones['Hand' + side].localToWorld(grip.clone());
        const [, y, z] = shaft ? shaft.evaluate(action.time) : [0, ...bar];
        assert(Math.hypot(contact.y - y, contact.z - z) < .003, label + ' lost bar contact');
      }
    }
    assert(Math.min(...angles) < 15, key + ' ' + side + ' missing extension');
    assert(Math.max(...angles) >= minBend, key + ' ' + side + ' missing depth');
    assert(Math.abs(angles[0] - angles.at(-1)) < 1, key + ' ' + side + ' incomplete return');
  }
  action.stop();
}

for (const key of ['Bodyweight_Squat', 'Dumbbell_Squat', 'Barbell_Squat']) {
  checkRep(key, key === 'Bodyweight_Squat' ? 120 : 112, { squat: true, feet: true });
}
for (const key of ['Incline_Push-Up', 'Decline_Push-Up', 'Push-Ups_With_Feet_Elevated',
  'Incline_Push-Up_Close-Grip', 'Incline_Push-Up_Medium', 'Incline_Push-Up_Wide', 'Incline_Push-Up_Reverse_Grip']) {
  checkRep(key, 100, { feet: true, palms: true });
}
for (const key of ['Dumbbell_Bench_Press', 'Incline_Dumbbell_Press', 'Seated_Dumbbell_Press',
  'Barbell_Bench_Press_-_Medium_Grip', 'Decline_Barbell_Bench_Press', 'Bench_Press_with_Chains',
  'Lying_Triceps_Press', 'Reverse_Triceps_Bench_Press', 'Close-Grip_Barbell_Bench_Press',
  'Wide-Grip_Barbell_Bench_Press', 'Floor_Press', 'Floor_Press_with_Chains', 'Board_Press', 'Pin_Presses']) {
  checkRep(key, 92);
}
for (const key of ['Bent_Over_One-Arm_Long_Bar_Row', 'One-Arm_Long_Bar_Row',
  'Bent_Over_Two-Arm_Long_Bar_Row', 'T-Bar_Row_with_Handle']) {
  checkRep(key, 110, { feet: true, sides: key.includes('One-Arm') ? ['R'] : ['L', 'R'] });
}
for (const key of ['V-Bar_Pullup', 'Elevated_Cable_Rows', 'Muscle_Up', 'Kipping_Muscle_Up', 'Alternating_Renegade_Row']) {
  checkRep(key, 95);
}
checkRep('Weighted_Sissy_Squat', 105, { squat: true });
checkRep('Pullups', 130, { bar: [2.30, 0] });
checkRep('Inverted_Row', 120, { feet: true, bar: [1.043, .10] });
for (const key of ['Gironda_Sternum_Chins', 'Bodyweight_Mid_Row']) {
  checkRep(key, 120, { bar: [2.30, 0] });
}
for (const key of ['Clean_Deadlift', 'Snatch_Deadlift', 'Trap_Bar_Deadlift', 'Axle_Deadlift',
  'Rickshaw_Deadlift', 'Car_Deadlift']) {
  checkRep(key, 95, { squat: true, feet: true, bar: 'moving' });
}
for (const key of ['Barbell_Curl', 'Reverse_Barbell_Curl', 'Lying_Cambered_Barbell_Row']) {
  checkRep(key, 120, { bar: 'moving' });
}
for (const key of ['Leg_Press', 'Narrow_Stance_Leg_Press', 'Smith_Machine_Leg_Press', 'Weighted_Squat',
  'Squats_-_With_Bands']) {
  checkRep(key, 90, { squat: true });
}
for (const key of ['Ring_Dips', 'Suspended_Row', 'Inverted_Row_with_Straps', 'Suspended_Push-Up',
  'Pallof_Press', 'Pallof_Press_With_Rotation', 'Medicine_Ball_Chest_Pass', 'Supine_Chest_Throw']) {
  checkRep(key, 100);
}
for (const key of ['Bench_Dips', 'Weighted_Bench_Dip']) {
  checkRep(key, 90, { feet: true, palms: true });
}

// A smooth trajectory can still miss the rack, leave the knees bent or slide the lead foot.
for (const key of ['Clean', 'Hang_Clean', 'Power_Clean', 'Split_Clean', 'Snatch', 'Split_Snatch', 'Squat_Jerk']) {
  const { clip } = demos['local:exercise:' + key];
  const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
  action.play().paused = true;
  const pose = (time) => {
    action.time = time;
    mixer.update(0);
  };
  const point = (name) => bones[name].getWorldPosition(new THREE.Vector3());
  const jerk = key === 'Squat_Jerk';
  for (const time of jerk ? [.72, 1.80] : [.68, 1.81]) {
    pose(time);
    for (const side of ['L', 'R']) {
      const knee = point('Shin' + side);
      const bend = point('Thigh' + side).sub(knee).angleTo(knee.sub(point('Foot' + side)));
      assert(bend < THREE.MathUtils.degToRad(15), key + ' missing leg extension at ' + time);
    }
  }
  if (key.endsWith('Clean')) {
    pose(1.23);
    for (const side of ['L', 'R']) {
      const elbow = point('Forearm' + side).sub(point('Arm' + side));
      assert(elbow.z > .18 && elbow.y > -.06, key + ' low elbows in front rack');
    }
  }
  if (jerk || key.startsWith('Split_')) {
    pose(0);
    const start = point('FootL');
    pose(jerk ? .90 : .935);
    assert(point('FootL').y > start.y + .035, key + ' lead foot slid into the catch');
  }
  action.stop();
}

// A pause immediately before flight or after touchdown looks like a teleport.
const jump = demos['local:exercise:Freehand_Jump_Squat'].clip;
const hip = jump.tracks.find((track) => track.name === 'Pelvis.position').createInterpolant();
const height = (time) => hip.evaluate(time)[1];
for (const time of [1.26, 1.76]) {
  const before = (height(time) - height(time - .01)) / .01;
  const after = (height(time + .01) - height(time)) / .01;
  assert(Math.abs(before - after) < .2 && Math.abs(before) > 2, 'Jump velocity discontinuity at ' + time);
}
console.log(`Visual quality geometry gate passed for all ${catalog.length} exercises (0 NaNs, 0 missing muscles, 0 shoulder detachments). Range and contact checks passed.`);
