import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { chromium } from 'playwright-core';
import { createExerciseGroups, dumbbellGripTransform } from './clips.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));

// Part 1: Verify shared upper-arm rotation stability across all createAuthor groups.
const bytes = Uint8Array.from(await readFile(path.join(dir, 'anatomy.glb')));
const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
const groups = createExerciseGroups(asset);
const demos = Object.assign({}, ...groups.map(([, entries]) => entries));

const sharedGroups = new Set([
  'Standing barbell techniques', 'Supported barbell techniques', 'Kettlebell techniques',
  'Bodyweight skills and stretches', 'Dumbbell isolation and swings', 'Barbell lifts and support work',
  'Kettlebell pairs and combinations', 'Cable training', 'Resistance band training', 'Decline bench training',
  'Bodyweight support drills', 'Barbell overload and technique', 'Cable accessories and support',
  'Bench accessories and kettlebell drills', 'Exercise ball stability and strength',
  'Plate, band and medicine ball accessories', 'Smith, guided machines and cardio',
  'Machine strength', 'Foam rolling, mobility and medicine ball',
  'Conditioning and agility', 'Strongman and specialty strength', 'Suspension, apparatus and assisted mobility',
]);

const boneNames = ['Pelvis', 'Lumbar', 'Chest', 'Head', 'ArmL', 'ForearmL', 'HandL', 'ArmR', 'ForearmR', 'HandR'];
const bones = Object.fromEntries(boneNames.map((n) => [n, asset.scene.getObjectByName(n)]));
const restPos = Object.fromEntries(boneNames.map((n) => [n, bones[n].position.clone()]));
const restQuat = Object.fromEntries(boneNames.map((n) => [n, bones[n].quaternion.clone()]));
const mixer = new THREE.AnimationMixer(asset.scene);

function measureClipArmTwist(entry) {
  const action = mixer.clipAction(entry.clip).setLoop(THREE.LoopOnce, 1);
  action.play().paused = true;
  let maxAxial72 = 0;
  let maxAxialAt = 0;
  let maxAxialSide = '';
  const prev = {};
  const startQ = {};
  const endQ = {};
  const startPelvis = new THREE.Vector3();
  const endPelvis = new THREE.Vector3();

  for (let s = 0; s <= 72; s++) {
    const t = (entry.clip.duration * s) / 72;
    action.time = t;
    mixer.update(0);
    asset.scene.updateMatrixWorld(true);
    if (s === 0) bones.Pelvis.getWorldPosition(startPelvis);
    if (s === 72) bones.Pelvis.getWorldPosition(endPelvis);
    for (const side of ['L', 'R']) {
      const pA = bones['Arm' + side].getWorldPosition(new THREE.Vector3());
      const pF = bones['Forearm' + side].getWorldPosition(new THREE.Vector3());
      const qA = bones['Arm' + side].getWorldQuaternion(new THREE.Quaternion());
      const upperDir = pF.sub(pA).normalize();
      if (s === 0) startQ[side] = qA.clone();
      if (s === 72) endQ[side] = qA.clone();
      if (prev[side]) {
        const dq = qA.clone().multiply(prev[side].clone().invert());
        const proj = new THREE.Vector3(dq.x, dq.y, dq.z).dot(upperDir);
        const twistDeg = THREE.MathUtils.radToDeg(2 * Math.atan2(Math.abs(proj), Math.abs(dq.w)));
        if (twistDeg > maxAxial72) {
          maxAxial72 = twistDeg;
          maxAxialAt = t;
          maxAxialSide = side;
        }
      }
      prev[side] = qA.clone();
    }
  }
  const pelvisDrift = Math.hypot(endPelvis.x - startPelvis.x, endPelvis.z - startPelvis.z);
  const loopGapDeg = !entry.oneShot && pelvisDrift <= 0.5
    ? Math.max(THREE.MathUtils.radToDeg(startQ.L.angleTo(endQ.L)), THREE.MathUtils.radToDeg(startQ.R.angleTo(endQ.R)))
    : 0;
  action.stop();
  for (const n of boneNames) {
    bones[n].position.copy(restPos[n]);
    bones[n].quaternion.copy(restQuat[n]);
  }
  return { maxAxial72, maxAxialAt, maxAxialSide, loopGapDeg };
}

let sharedClipCount = 0;
const excessiveTwist = [];
let worstTwist = { id: '', maxAxial72: 0 };
for (const [label, entries] of groups) {
  if (!sharedGroups.has(label)) continue;
  for (const [id, entry] of Object.entries(entries)) {
    sharedClipCount++;
    const m = measureClipArmTwist(entry);
    const shortId = id.replace('local:exercise:', '');
    if (m.maxAxial72 > worstTwist.maxAxial72) worstTwist = { id: shortId, ...m };
    if (m.maxAxial72 > 20) excessiveTwist.push(`${shortId}:${m.maxAxial72.toFixed(1)}°`);
    assert(m.loopGapDeg < 1.5, `${shortId} upper-arm loop gap ${m.loopGapDeg.toFixed(2)}° exceeds 1.5°`);
  }
}
assert.deepEqual(excessiveTwist, [], `Shared-solver clips exceeding 20° axial twist per 1/72 step: ${excessiveTwist.join(', ')}`);

const armChecks = [
  ['Standing_Front_Barbell_Raise_Over_Head', 5],
  ['Cable_Incline_Pushdown', 5],
  ['Full_Range-Of-Motion_Lat_Pulldown', 8],
  ['Lying_Close-Grip_Bar_Curl_On_High_Pulley', 5],
  ['Cable_Russian_Twists', 8],
  ['Rope_Climb', 10],
  ['London_Bridges', 10],
  ['Kettlebell_Halo', 15],
  ['Kettlebell_Halo_With_Overhead_Extension', 18],
  ['Decline_EZ_Bar_Triceps_Extension', 5],
];
const armSummary = [];
for (const [key, limit] of armChecks) {
  const m = measureClipArmTwist(demos['local:exercise:' + key]);
  assert(m.maxAxial72 < limit, `${key} axial twist ${m.maxAxial72.toFixed(1)}° >= ${limit}°`);
  armSummary.push(`${key}=${m.maxAxial72.toFixed(1)}°`);
}
console.log(`Upper-arm stability passed across ${sharedClipCount} shared-solver clips (0 > 20°; worst=${worstTwist.id} ${worstTwist.maxAxial72.toFixed(1)}°).`);
console.log(`  Key clips: ${armSummary.join(', ')}`);

// Part 2: Verify live viewer.mjs automatic camera visibility in headless Chromium (offline).
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json; charset=utf-8',
};
const baseUrl = 'https://exercise.test';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN ?? '/usr/bin/google-chrome',
  args: ['--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/^https?:/, async (route) => {
    const url = new URL(route.request().url());
    const cdn = url.pathname.match(/^\/npm\/three@[^/]+\/(.+)$/);
    const rel = url.origin === baseUrl ? url.pathname.slice(1)
      : url.hostname === 'cdn.jsdelivr.net' && cdn ? 'node_modules/three/' + cdn[1] : '';
    const contentType = mimeTypes[path.extname(rel)];
    if (!contentType || rel.includes('..')) return route.abort();
    await route.fulfill({ path: path.join(dir, rel), contentType });
  });

  await page.goto(`${baseUrl}/index.html#mode=record&exercise=local:exercise:Bodyweight_Squat`);
  await page.waitForFunction(() => Boolean(window.exerciseRecorder), null, { timeout: 60000 });

  const inspectIds = [
    ['One-Arm_Kettlebell_Row', 1.44],
    ['Triceps_Pushdown', 1.62],
    ['Triceps_Pushdown_-_Rope_Attachment', 1.62],
    ['Triceps_Pushdown_-_V-Bar_Attachment', 1.62],
    ['Preacher_Curl', 1.62],
    ['Two-Arm_Dumbbell_Preacher_Curl', 1.62],
    ['One_Arm_Dumbbell_Preacher_Curl', 1.62],
    ['Machine_Preacher_Curls', 1.62],
    ['Cable_Preacher_Curl', 1.62],
    ['Reverse_Barbell_Preacher_Curls', 1.62],
    ['Spider_Curl', 1.62],
    ['Preacher_Hammer_Dumbbell_Curl', 1.62],
    ['Zottman_Preacher_Curl', 1.62],
    ['Leverage_Shoulder_Press', 1.62],
    ['Cable_One_Arm_Tricep_Extension', 1.62],
    ['Shotgun_Row', 1.62],
    ['Seated_One-arm_Cable_Pulley_Rows', 1.62],
    ['One_Arm_Lat_Pulldown', 1.62],
    ['Front_Cable_Raise', 1.62],
    ['Standing_One-Arm_Cable_Curl', 1.62],
    ['One_Arm_Floor_Press', 1.62],
    ['Pullups', 1.70],
    ['Wide-Grip_Lat_Pulldown', 1.62],
    ['Standing_Calf_Raises', 1.62],
    ['Dumbbell_Bench_Press', 1.80],
    ['Crunches', 1.80],
    ['Dead_Bug', 1.80],
  ];

  const gripL = dumbbellGripTransform(1).position.toArray();
  const gripR = dumbbellGripTransform(-1).position.toArray();
  const report = await page.evaluate(async ({ inspectIds, gripL, gripR }) => {
    const mod = await import('./viewer.mjs');
    const THREE = await import('three');
    const bodyBoxes = [
      ['Pelvis', new THREE.Box3(new THREE.Vector3(-0.14, -0.10, -0.10), new THREE.Vector3(0.14, 0.12, 0.05))],
      ['Lumbar', new THREE.Box3(new THREE.Vector3(-0.13, 0.0, -0.08), new THREE.Vector3(0.13, 0.16, 0.09))],
      ['Chest', new THREE.Box3(new THREE.Vector3(-0.17, 0.0, -0.09), new THREE.Vector3(0.17, 0.23, 0.11))],
      ['ThighL', new THREE.Box3(new THREE.Vector3(-0.065, -0.40, -0.07), new THREE.Vector3(0.065, -0.02, 0.06))],
      ['ThighR', new THREE.Box3(new THREE.Vector3(-0.065, -0.40, -0.07), new THREE.Vector3(0.065, -0.02, 0.06))],
    ].map(([name, box]) => [mod.asset.scene.getObjectByName(name), box]);
    const inv = new THREE.Matrix4();
    const ray = new THREE.Ray();
    const hit = new THREE.Vector3();
    const isBlocked = (pt, dir) => {
      for (const [bone, box] of bodyBoxes) {
        inv.copy(bone.matrixWorld).invert();
        ray.origin.copy(pt).applyMatrix4(inv);
        if (box.containsPoint(ray.origin)) continue;
        ray.direction.copy(dir).transformDirection(inv);
        if (ray.intersectBox(box, hit) && hit.sub(ray.origin).dot(ray.direction) > 0.05) return bone.name;
      }
      return null;
    };

    const out = {};
    for (const [shortId, at] of inspectIds) {
      const id = 'local:exercise:' + shortId;
      window.exerciseRecorder.select(id);
      window.exerciseRecorder.render(at);
      mod.asset.scene.updateMatrixWorld(true);
      const center = mod.bounds.getCenter(new THREE.Vector3());
      const camDir = mod.camera.position.clone().sub(center).normalize();
      const chest = mod.asset.scene.getObjectByName('Chest').getWorldPosition(new THREE.Vector3());
      const gL = mod.asset.scene.getObjectByName('HandL').localToWorld(new THREE.Vector3(...gripL));
      const gR = mod.asset.scene.getObjectByName('HandR').localToWorld(new THREE.Vector3(...gripR));
      const mid = gL.clone().add(gR).multiplyScalar(0.5);
      const kbBell = mod.kettlebell.visible ? mod.kettlebell.localToWorld(new THREE.Vector3(0, -0.17, 0)) : null;
      out[shortId] = {
        camDir: camDir.toArray().map((n) => +n.toFixed(3)),
        azDeg: Math.round(THREE.MathUtils.radToDeg(Math.atan2(camDir.x, camDir.z))),
        gLBlocked: isBlocked(gL, camDir),
        gRBlocked: isBlocked(gR, camDir),
        midBlocked: isBlocked(mid, camDir),
        kbBlocked: kbBell ? isBlocked(kbBell, camDir) : null,
        gLDot: +gL.clone().sub(chest).dot(camDir).toFixed(3),
        gRDot: +gR.clone().sub(chest).dot(camDir).toFixed(3),
      };
    }
    return out;
  }, { inspectIds, gripL, gripR });

  assert.deepEqual(errors, [], `Viewer page errors: ${errors.join('; ')}`);

  // Cited hidden working hand / implement cases
  assert(report['One-Arm_Kettlebell_Row'].camDir[0] < 0, `One-Arm_Kettlebell_Row should view right side, got ${report['One-Arm_Kettlebell_Row'].azDeg}°`);
  assert.equal(report['One-Arm_Kettlebell_Row'].gRBlocked, null, 'One-Arm_Kettlebell_Row right hand blocked');
  assert.equal(report['One-Arm_Kettlebell_Row'].kbBlocked, null, 'One-Arm_Kettlebell_Row kettlebell blocked');

  for (const id of ['Triceps_Pushdown', 'Triceps_Pushdown_-_Rope_Attachment', 'Triceps_Pushdown_-_V-Bar_Attachment']) {
    assert(report[id].camDir[2] > 0, `${id} should use front 3/4 view, got ${report[id].azDeg}°`);
    assert.equal(report[id].midBlocked, null, `${id} handle midpoint blocked by ${report[id].midBlocked}`);
  }

  for (const id of ['Preacher_Curl', 'Two-Arm_Dumbbell_Preacher_Curl', 'One_Arm_Dumbbell_Preacher_Curl',
    'Machine_Preacher_Curls', 'Cable_Preacher_Curl', 'Reverse_Barbell_Preacher_Curls',
    'Spider_Curl', 'Preacher_Hammer_Dumbbell_Curl', 'Zottman_Preacher_Curl']) {
    assert(report[id].camDir[2] > 0, `${id} should use front 3/4 view, got ${report[id].azDeg}°`);
  }
  assert(report['One_Arm_Dumbbell_Preacher_Curl'].camDir[0] < 0,
    `One_Arm_Dumbbell_Preacher_Curl should view right working arm, got ${report['One_Arm_Dumbbell_Preacher_Curl'].azDeg}°`);

  assert(report['Leverage_Shoulder_Press'].camDir[2] > 0,
    `Leverage_Shoulder_Press should use front 3/4 view, got ${report['Leverage_Shoulder_Press'].azDeg}°`);

  // Single-arm cables and bars stay on the working-hand camera side
  for (const [id, side] of [
    ['Cable_One_Arm_Tricep_Extension', 'R'],
    ['Shotgun_Row', 'R'],
    ['Seated_One-arm_Cable_Pulley_Rows', 'R'],
    ['One_Arm_Lat_Pulldown', 'R'],
    ['Front_Cable_Raise', 'L'],
    ['Standing_One-Arm_Cable_Curl', 'R'],
    ['One_Arm_Floor_Press', 'R'],
  ]) {
    const sign = side === 'L' ? 1 : -1;
    assert(report[id].camDir[0] * sign > 0, `${id} (${side}) should place working arm on camera side, got ${report[id].azDeg}°`);
    assert.equal(report[id][side === 'L' ? 'gLBlocked' : 'gRBlocked'], null, `${id} working hand blocked`);
  }

  // Regression guards: rear posterior views & supine head-end views preserved
  assert(report['Pullups'].camDir[2] < 0, `Pullups should keep rear view, got ${report['Pullups'].azDeg}°`);
  assert(report['Wide-Grip_Lat_Pulldown'].camDir[2] < 0, `Wide-Grip_Lat_Pulldown should keep rear view, got ${report['Wide-Grip_Lat_Pulldown'].azDeg}°`);
  assert(report['Standing_Calf_Raises'].camDir[2] < 0, `Standing_Calf_Raises should keep rear view, got ${report['Standing_Calf_Raises'].azDeg}°`);
  for (const id of ['Dumbbell_Bench_Press', 'Crunches', 'Dead_Bug']) {
    assert(report[id].camDir[2] < 0, `${id} should keep supine head-end view, got ${report[id].azDeg}°`);
  }

  console.log(`Live viewer camera visibility passed (${inspectIds.length} exercises checked in Chromium, 0 page errors).`);
  for (const [id] of inspectIds.slice(0, 16)) {
    const r = report[id];
    console.log(`  ${id}: ${r.azDeg}° (gL=${r.gLBlocked ?? 'ok'}, gR=${r.gRBlocked ?? 'ok'}, mid=${r.midBlocked ?? 'ok'}${r.kbBlocked !== null ? `, kb=${r.kbBlocked}` : ''})`);
  }
} finally {
  await browser.close();
}
