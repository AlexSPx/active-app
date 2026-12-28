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
  for (let i = 0; i < position.count; i++) {
    if (object.skeleton.bones[skinIndex.getX(i)].name === 'Head') head.push(i);
  }
  meshes.push({ mesh: object, head });
});

const floor = [
  'Dead_Bug', 'Superman', 'Lower_Back_Curl', 'Jackknife_Sit-Up', 'Hug_Knees_To_Chest',
  'Hamstring_Stretch', 'Alternating_Renegade_Row', 'Barbell_Ab_Rollout', 'Incline_Bench_Pull',
  'Lying_Prone_Quadriceps', 'Air_Bike',
];
const barbell = [
  'Lying_High_Bench_Barbell_Curl', 'Standing_Bradford_Press', 'Bradford_Rocky_Presses', 'Push_Press_-_Behind_the_Neck',
  'Snatch', 'Power_Snatch', 'Split_Snatch', 'Hang_Snatch', 'Hang_Snatch_-_Below_Knees', 'Muscle_Snatch',
];

const vertex = new Vector3();
for (const key of [...floor, ...barbell]) {
  const { clip, propClip } = entries['local:exercise:' + key];
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
  action.play().paused = true;
  const shaft = barbell.includes(key) && propClip.tracks.find((track) => track.name === '.position').createInterpolant();
  // Sample bar paths at 50 Hz and floor contact at eighths of a rep.
  const times = shaft ? Array.from({ length: Math.ceil(clip.duration * 50) }, (_, i) => i / 50)
    : Array.from({ length: 8 }, (_, i) => clip.duration * i / 8);
  const distances = times.map((time) => {
    action.time = time;
    mixer.update(0);
    asset.scene.updateMatrixWorld();
    const bar = shaft && shaft.evaluate(time);
    let minimum = Infinity;
    for (const { mesh, head } of meshes) {
      const count = bar ? head.length : mesh.geometry.attributes.position.count;
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(bar ? head[i] : i, vertex).applyMatrix4(mesh.matrixWorld);
        // Each selected shaft runs along world X. Exclude vertices beyond the ends.
        if (bar && Math.abs(vertex.x - bar[0]) > .655) continue;
        const distance = bar ? Math.hypot(vertex.y - bar[1], vertex.z - bar[2]) : vertex.y;
        minimum = Math.min(minimum, distance);
      }
    }
    return minimum * 1000;
  });
  const closest = Math.min(...distances);
  const time = times[distances.indexOf(closest)];
  console.log(key, shaft ? `head to shaft axis: ${closest.toFixed(2)} mm at ${time.toFixed(2)} s`
    : `lowest vertex above floor (mm): ${distances.map(Math.round).join(' ')}`);
  action.stop();
}
