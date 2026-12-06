import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { measureBoneBounds } from './bone-bounds.mjs';
import { createExerciseGroups } from './clips.mjs';

const bytes = Uint8Array.from(await readFile(new URL('./anatomy.glb', import.meta.url)));
const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
const boneBounds = Array.from(measureBoneBounds(asset.scene), ([bone, box]) => {
  assert.equal(asset.scene.getObjectByName(bone.name), bone);
  return [bone.name, box.min.toArray(), box.max.toArray()];
});
const index = createExerciseGroups(asset).map(([label, entries]) => [label, Object.keys(entries)]);
const catalog = JSON.parse(await readFile(new URL('../../apps/client/lib/data/exercise-catalog.json', import.meta.url)));
assert.deepEqual(index.flatMap(([, ids]) => ids).sort(), catalog.map(({ id }) => id).sort());
process.stdout.write(JSON.stringify({ index, boneBounds }));
