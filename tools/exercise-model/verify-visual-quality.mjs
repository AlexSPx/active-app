import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createExerciseGroups } from './clips.mjs';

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
    for (let s = 0; s <= 12; s++) {
      action.time = (entry.clip.duration * s) / 12;
      mixer.update(0);
      for (const side of ['L', 'R']) {
        const shift = bones['Arm' + side].position.distanceTo(restPos['Arm' + side]);
        if (shift > maxShoulderShift) maxShoulderShift = shift;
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
console.log(`Visual quality geometry gate passed for all ${catalog.length} exercises (0 NaNs, 0 missing muscles, 0 shoulder detachments).`);
