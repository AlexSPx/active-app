import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { attachDumbbells, createExerciseGroups, dumbbellGripTransform } from './clips.mjs';
import { createBarbell } from './barbell.mjs';
import { createBodyweightSupport } from './bodyweight-support.mjs';
import { createDeclineBench } from './decline-bench-training.mjs';
import { createFinalConditioningFixture } from './final-conditioning-fixtures.mjs';
import { createFinalStrengthFixture } from './final-strength-fixtures.mjs';
import { createFinalApparatusFixture } from './final-apparatus-fixtures.mjs';
import { createMachineGuidedFixture } from './machine-guided-fixtures.mjs';
import { createMachineStrengthFixture } from './machine-strength-fixtures.mjs';
import { createMobilityBallFixture } from './mobility-ball-fixtures.mjs';
import { createSupplementalFixture } from './supplemental-fixtures.mjs';
import { createResistanceFixture } from './resistance-fixtures.mjs';
import { createDipStation } from './dip-station.mjs';
import { createStepPlatform } from './dumbbell-expansion.mjs';
import { createDumbbell } from './dumbbell.mjs';
import { createEzCurlBar } from './ez-curl-bar.mjs';
import { createFlatBench } from './flat-bench.mjs';
import { createInclineBench } from './incline-bench.mjs';
import { createKettlebell } from './kettlebell.mjs';
import { createPullUpBar } from './pull-up-bar.mjs';
import { createSquatRack } from './squat-rack.mjs';

const byId = (id) => document.getElementById(id);
const stage = byId('stage');
const status = byId('status');
const params = new URLSearchParams(location.hash.slice(1));
const mode = params.get('mode');
const initialExercise = params.get('exercise') ?? 'local:exercise:Bodyweight_Squat';
const play = byId('play');
const timeline = byId('timeline');
const speed = byId('speed');
const time = byId('time');
const phase = byId('phase');
const picker = byId('muscle');
const exercisePicker = byId('exercise');
const previousExercise = byId('previous-exercise');
const nextExercise = byId('next-exercise');
const legend = byId('legend');
const cues = byId('cues');
const viewButtons = [...document.querySelectorAll('[data-view]')];
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
const context = document.createElement('canvas').getContext('webgl2', { alpha: true, antialias: true });
if (!context) {
  status.textContent = 'The 3D demo is unavailable on this device.';
  throw new Error('WebGL 2 is unavailable');
}
const renderer = new THREE.WebGLRenderer({ canvas: context.canvas, context, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, mode === 'app' ? 1.5 : 2));
renderer.setClearAlpha(0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnvironment = new RoomEnvironment();
scene.environment = pmrem.fromScene(roomEnvironment, 0.04).texture;
scene.environmentIntensity = 0.55;
roomEnvironment.dispose();
pmrem.dispose();
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label',
  'Rotatable anatomical figure. Camera, playback and muscle controls follow.');
stage.insertBefore(renderer.domElement, status);

let renderFrame;
function render() {
  renderFrame ??= requestAnimationFrame(() => {
    renderFrame = undefined;
    renderer.render(scene, camera);
  });
}


const controls = new OrbitControls(camera, renderer.domElement);
controls.enabled = mode !== 'app';
controls.enablePan = false;
controls.minDistance = 1.4;
controls.maxDistance = 8.0;
controls.minPolarAngle = .18;
controls.maxPolarAngle = Math.PI / 2 - .02;
const bounds = new THREE.Box3(new THREE.Vector3(-.52, 0, -.30), new THREE.Vector3(.52, 1.9, .30));
const sceneBounds = bounds.clone();
bounds.getCenter(controls.target);
let framing;
let setupHeading = 0;
let bestAngleOffset = THREE.MathUtils.degToRad(35);
let currentView = 'angle';
const currentViewDir = new THREE.Vector3(1.62, .36, 2.35).normalize();
let assetLoaded = false;

const viewAzimuths = {
  front: 0,
  side: Math.PI / 2,
  back: Math.PI,
};
const standardAngles = [35, -35, 142, -142].map(THREE.MathUtils.degToRad);
const profileAngles = [55, -55, 125, -125].map(THREE.MathUtils.degToRad);
const posteriorMuscles = new Set(['Upper back', 'Lower back', 'Glutes', 'Hamstrings', 'Triceps', 'Calves']);
const anteriorMuscles = new Set(['Chest', 'Core', 'Quadriceps', 'Biceps', 'Adductors', 'Sartorius']);
const raycaster = new THREE.Raycaster();

const sideOccluders = new Set([
  'Pulley mast', 'Weight stack', 'Low-pulley steel frame', 'Pulley slot',
  'Smith upright', 'Polished guide rail', 'Guide rail mount', 'Rack notch',
  'Bar carriage', 'Smith hook', 'Smith safety stop',
  'Rack upright', 'Chain suspension mount', 'Overhead band mount',
  'Shaft collar', 'Plate',
]);
const structuralOccluderPattern = /upright|post|wall|mast|stack|frame|pillar|tower|column|panel|rail|rack|cage|support/i;
const fadedMaterials = new Map();

function restoreFadedMaterials() {
  for (const [mesh, { material, castShadow }] of fadedMaterials) {
    mesh.material.dispose();
    mesh.material = material;
    mesh.castShadow = castShadow;
  }
  fadedMaterials.clear();
}

function fadeOccluderMesh(mesh, opacity) {
  if (fadedMaterials.has(mesh)) return;
  fadedMaterials.set(mesh, { material: mesh.material, castShadow: mesh.castShadow });
  mesh.material = mesh.material.clone();
  mesh.material.transparent = true;
  mesh.material.opacity = opacity;
  mesh.material.depthWrite = false;
  mesh.castShadow = false;
}

function computeViewDirection(view, angleOffset = bestAngleOffset) {
  const azimuth = (view === 'angle' ? angleOffset : viewAzimuths[view]) + setupHeading;
  const radius = 2.85;
  const elevation = framing === 'floor' || framing === 'bench'
    ? (view === 'angle' ? .85 : .45)
    : (view === 'angle' ? .36 : .14);
  return new THREE.Vector3(Math.sin(azimuth) * radius, elevation, Math.cos(azimuth) * radius).normalize();
}

function fitPerspectiveDistance(box, target, viewDir, aspect) {
  const worldUp = new THREE.Vector3(0, 1, 0);
  const camRight = new THREE.Vector3().crossVectors(worldUp, viewDir);
  if (camRight.lengthSq() < 1e-6) camRight.set(1, 0, 0);
  else camRight.normalize();
  const camUp = new THREE.Vector3().crossVectors(viewDir, camRight).normalize();
  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanHalfH = tanHalfV * Math.max(aspect, 0.25);
  const margin = 1.16;
  const rel = new THREE.Vector3();
  let distance = 0.8;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        rel.set(x - target.x, y - target.y, z - target.z);
        const rx = Math.abs(rel.dot(camRight));
        const ry = Math.abs(rel.dot(camUp));
        const rz = rel.dot(viewDir);
        const needH = rz + (rx * margin) / tanHalfH;
        const needV = rz + (ry * margin) / tanHalfV;
        distance = Math.max(distance, needH, needV);
      }
    }
  }
  return distance;
}

const activeEquipmentPattern = /^(Hand grip|Cable|Elastic band|Straight bar|Rope|Stirrup|V-bar|Handle)/i;
const frontSupportPadPattern = /preacher|arm pad/i;

function collectOccluders(figureRoot, excludeActiveEquipment = false) {
  const meshes = [];
  const handheld = excludeActiveEquipment
    ? new Set([left, right, barbell, kettlebell, secondKettlebell, ezCurlBar, cradleDumbbell])
    : null;
  scene.traverseVisible((obj) => {
    if (!obj.isMesh || obj.userData.isStudioFloor) return;
    let ancestor = obj;
    while (ancestor) {
      if (ancestor === figureRoot || (handheld && handheld.has(ancestor))) return;
      ancestor = ancestor.parent;
    }
    if (excludeActiveEquipment && activeEquipmentPattern.test(obj.name)) return;
    meshes.push(obj);
  });
  return meshes;
}

function isStaticStructuralOccluder(mesh) {
  if (sideOccluders.has(mesh.name) || structuralOccluderPattern.test(mesh.name)) return true;
  let ancestor = mesh;
  while (ancestor && ancestor !== scene) {
    if (ancestor === rack || ancestor === pullUpBar || ancestor === dipStation ||
      ancestor === bodyweightSupport || ancestor === resistanceFixture?.root) return true;
    ancestor = ancestor.parent;
  }
  return false;
}

function fadeAngleForegroundOccluders() {
  if (!assetLoaded) return;
  const occluders = collectOccluders(asset.scene).filter(isStaticStructuralOccluder);
  if (!occluders.length) return;
  scene.updateMatrixWorld(true);
  const targetBones = ['Chest', 'Head']
    .map((name) => asset.scene.getObjectByName(name))
    .filter(Boolean);
  const bonePos = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  for (const bone of targetBones) {
    bone.getWorldPosition(bonePos);
    rayDir.subVectors(bonePos, camera.position);
    const dist = rayDir.length();
    if (dist < 0.2) continue;
    rayDir.divideScalar(dist);
    raycaster.set(camera.position, rayDir);
    raycaster.near = 0.05;
    raycaster.far = Math.max(0.1, dist - 0.08);
    for (const hit of raycaster.intersectObjects(occluders, false)) {
      const mat = hit.object.material;
      if (mat && !Array.isArray(mat) && (!mat.transparent || mat.opacity > 0.25)) {
        fadeOccluderMesh(hit.object, .22);
      }
    }
  }
}

function applyCameraFit(width, height) {
  const aspect = width / height;
  camera.aspect = aspect;
  if (currentView) {
    const distance = fitPerspectiveDistance(bounds, controls.target, currentViewDir, aspect);
    camera.position.copy(controls.target).addScaledVector(currentViewDir, distance);
    camera.near = Math.max(0.05, distance * 0.04);
    camera.far = Math.max(40, distance * 6);
    controls.minDistance = distance * 0.45;
    controls.maxDistance = distance * 1.9;
    camera.updateProjectionMatrix();
    controls.update();
  } else {
    camera.updateProjectionMatrix();
  }
}

function setView(view) {
  currentView = view;
  for (const button of viewButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
  restoreFadedMaterials();
  if (view === 'side') {
    scene.traverseVisible((mesh) => {
      if (!mesh.isMesh || mesh.userData.isStudioFloor) return;
      const post = mesh.name === 'Upright' &&
        (mesh.parent.name === 'Squat rack' || mesh.parent.children.some(({ name }) => name === 'Shaft collar'));
      if (!post && !sideOccluders.has(mesh.name)) return;
      fadeOccluderMesh(mesh, .18);
    });
  }
  if (!view) {
    render();
    return;
  }
  currentViewDir.copy(computeViewDirection(view));
  resize();
  if (view === 'angle') {
    fadeAngleForegroundOccluders();
    render();
  }
}

const key = new THREE.DirectionalLight(0xfffaf2, 2.05);
key.position.set(2.8, 4.8, 3.2);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.radius = 3;
const rim = new THREE.DirectionalLight(0xdce8ff, 1.05);
rim.position.set(-2.6, 2.6, -2.8);
const hemi = new THREE.HemisphereLight(0xf4f8ff, 0xb6c2cf, 1.05);
scene.add(hemi, key, key.target, rim);

function updateStudioLighting(box, viewDir) {
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(1.25, Math.hypot(size.x, size.y, size.z) * 0.58);
  const viewAzimuth = Math.atan2(viewDir.x, viewDir.z);
  const keyAzimuth = viewAzimuth + THREE.MathUtils.degToRad(22);
  const rimAzimuth = viewAzimuth - THREE.MathUtils.degToRad(152);
  const keyDist = Math.max(4.4, radius * 2.5);
  key.target.position.set(center.x, Math.max(0, box.min.y), center.z);
  key.position.set(
    center.x + Math.sin(keyAzimuth) * keyDist * 0.64,
    center.y + keyDist * 0.92,
    center.z + Math.cos(keyAzimuth) * keyDist * 0.64,
  );
  rim.position.set(
    center.x + Math.sin(rimAzimuth) * keyDist * 0.78,
    center.y + keyDist * 0.52,
    center.z + Math.cos(rimAzimuth) * keyDist * 0.78,
  );
  const half = radius * 1.18;
  key.shadow.camera.left = -half;
  key.shadow.camera.right = half;
  key.shadow.camera.top = half;
  key.shadow.camera.bottom = -half;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = keyDist * 2.6 + radius * 2.4;
  key.shadow.camera.updateProjectionMatrix();
  key.target.updateMatrixWorld();
  key.updateMatrixWorld();
}

function createStudioFloor() {
  const group = new THREE.Group();
  group.name = 'Studio floor';
  group.userData.isStudioFloor = true;

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.ShadowMaterial({ opacity: 0.19, depthWrite: false }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0;
  shadowPlane.receiveShadow = true;
  shadowPlane.userData.isStudioFloor = true;
  group.add(shadowPlane);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 256;
    const cy = 256;
    const gradient = ctx.createRadialGradient(cx, cy, 24, cx, cy, 248);
    gradient.addColorStop(0, 'rgba(118, 136, 154, 0.085)');
    gradient.addColorStop(0.58, 'rgba(118, 136, 154, 0.04)');
    gradient.addColorStop(0.92, 'rgba(118, 136, 154, 0.01)');
    gradient.addColorStop(1, 'rgba(118, 136, 154, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(115, 134, 153, 0.17)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 152, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(115, 134, 153, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(115, 134, 153, 0.14)';
    ctx.lineWidth = 1.5;
    for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * 218, cy + Math.sin(angle) * 218);
      ctx.lineTo(cx + Math.cos(angle) * 238, cy + Math.sin(angle) * 238);
      ctx.stroke();
    }
  }
  const matTexture = new THREE.CanvasTexture(canvas);
  matTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const floorMat = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: matTexture, transparent: true, depthWrite: false }),
  );
  floorMat.rotation.x = -Math.PI / 2;
  floorMat.position.y = -0.002;
  floorMat.userData.isStudioFloor = true;
  group.add(floorMat);

  return { group, shadowPlane, floorMat };
}
const studioFloor = createStudioFloor();
scene.add(studioFloor.group);

const activeMuscles = new Set();
const materials = new Map();
const lowerBackExerciseIds = new Set([
  'local:exercise:Atlas_Stone_Trainer',
  'local:exercise:Atlas_Stones',
  'local:exercise:Axle_Deadlift',
  'local:exercise:Barbell_Deadlift',
  'local:exercise:Cat_Stretch',
  'local:exercise:Childs_Pose',
  'local:exercise:Crossover_Reverse_Lunge',
  'local:exercise:Dancers_Stretch',
  'local:exercise:Deadlift_with_Bands',
  'local:exercise:Deadlift_with_Chains',
  'local:exercise:Deficit_Deadlift',
  'local:exercise:Hug_A_Ball',
  'local:exercise:Hug_Knees_To_Chest',
  'local:exercise:Hyperextensions_Back_Extensions',
  'local:exercise:Hyperextensions_With_No_Hyperextension_Bench',
  'local:exercise:Keg_Load',
  'local:exercise:Lower_Back-SMR',
  'local:exercise:Pelvic_Tilt_Into_Bridge',
  'local:exercise:Pyramid',
  'local:exercise:Rack_Pull_with_Bands',
  'local:exercise:Rack_Pulls',
  'local:exercise:Reverse_Band_Deadlift',
  'local:exercise:Seated_Good_Mornings',
  'local:exercise:Standing_Pelvic_Tilt',
  'local:exercise:Stiff_Leg_Barbell_Good_Morning',
  'local:exercise:Superman',
  'local:exercise:Weighted_Ball_Hyperextension',
]);
let currentExerciseId = initialExercise;
const primaryColor = '#dc3c22';
const supportingColor = '#df9620';
const neckHighlight = { value: 0 };
const neckColor = { value: new THREE.Color(primaryColor) };
const lowerBackHighlight = { value: 0 };
const lowerBackColor = { value: new THREE.Color(primaryColor) };

function localizeAnatomyRegions(mesh) {
  mesh.updateWorldMatrix(true, false);
  const isUpperBack = mesh.material.name === 'Upper back';
  // The packed GLB uses a mesh transform to decode its bind-pose positions to meters.
  const anatomyRestMatrix = { value: mesh.matrixWorld.clone() };
  mesh.material.customProgramCacheKey = () => (isUpperBack ? 'anatomy-upper-back' : 'anatomy-neck');
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.neckHighlight = neckHighlight;
    shader.uniforms.neckColor = neckColor;
    shader.uniforms.anatomyRestMatrix = anatomyRestMatrix;
    if (isUpperBack) {
      shader.uniforms.lowerBackHighlight = lowerBackHighlight;
      shader.uniforms.lowerBackColor = lowerBackColor;
    }
    shader.vertexShader = 'varying vec3 anatomyPosition;\nuniform mat4 anatomyRestMatrix;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nanatomyPosition = (anatomyRestMatrix * vec4(position, 1.0)).xyz;',
    );
    const extraUniforms = isUpperBack ? '\nuniform float lowerBackHighlight;\nuniform vec3 lowerBackColor;' : '';
    const lowerBackMix = isUpperBack ? `
        float lowerBack = smoothstep(0.905, 0.935, anatomyPosition.y)
          * (1.0 - smoothstep(1.195, 1.235, anatomyPosition.y))
          * (1.0 - smoothstep(0.115, 0.145, abs(anatomyPosition.x)))
          * (1.0 - smoothstep(-0.025, -0.005, anatomyPosition.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, lowerBackColor, lowerBack * lowerBackHighlight);` : '';
    shader.fragmentShader = 'varying vec3 anatomyPosition;\nuniform float neckHighlight;\nuniform vec3 neckColor;' +
      extraUniforms + '\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        // Mask the neck and lumbar erectors by bind-pose position until the atlas labels them separately.
        float neck = smoothstep(1.395, 1.425, anatomyPosition.y)
          * (1.0 - smoothstep(1.487, 1.515, anatomyPosition.y))
          * (1.0 - smoothstep(0.065, 0.105, abs(anatomyPosition.x)))
          * (1.0 - smoothstep(0.035, 0.075, anatomyPosition.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, neckColor, neck * neckHighlight);${lowerBackMix}
        #include <color_fragment>
      `);
  };
}

function usesLocalizedLowerBack(id, ex) {
  if (!ex) return false;
  const hasExplicitTag = ex.primary.includes('Lower back') || ex.supporting.includes('Lower back');
  return !hasExplicitTag && lowerBackExerciseIds.has(id) && ex.primary.includes('Upper back');
}

function updateHighlights() {
  for (const button of legend.children) {
    button.setAttribute('aria-pressed', String(!picker.value && activeMuscles.has(button.dataset.muscle)));
  }
  const hasNeck = !picker.value && activeMuscles.has('Other anatomy');
  neckHighlight.value = hasNeck ? 1 : 0;
  if (hasNeck) {
    neckColor.value.set(exercise.primary.includes('Other anatomy') ? primaryColor : supportingColor);
  }
  const explicitLowerBack = !picker.value && activeMuscles.has('Lower back');
  const localizedUpperToLower = usesLocalizedLowerBack(currentExerciseId, exercise);
  const implicitLowerBack = !picker.value && localizedUpperToLower && activeMuscles.has('Upper back');
  lowerBackHighlight.value = explicitLowerBack || implicitLowerBack ? 1 : 0;
  if (explicitLowerBack) {
    lowerBackColor.value.set(exercise.primary.includes('Lower back') ? primaryColor : supportingColor);
  } else if (implicitLowerBack) {
    lowerBackColor.value.set(primaryColor);
  }
  for (const [name, { material, gray }] of materials) {
    const skipWholeMesh = (name === 'Other anatomy' && hasNeck) || (name === 'Upper back' && implicitLowerBack);
    const color = picker.value === name ? '#226ec0'
      : !picker.value && activeMuscles.has(name) && !skipWholeMesh
        ? (exercise.primary.includes(name) ? primaryColor : supportingColor) : null;
    if (color) material.color.set(color);
    else material.color.copy(gray);
  }
  render();
}

legend.addEventListener('click', (event) => {
  const button = event.target.closest('[data-muscle]');
  if (!button) return;
  const name = button.dataset.muscle;
  if (picker.value || !activeMuscles.has(name)) activeMuscles.add(name);
  else activeMuscles.delete(name);
  picker.value = '';
  updateHighlights();
});
picker.addEventListener('change', updateHighlights);
for (const button of viewButtons) {
  button.addEventListener('click', () => setView(button.dataset.view));
}
controls.addEventListener('start', () => setView(null));
controls.addEventListener('change', render);

function resize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (!width || !height) return;
  applyCameraFit(width, height);
  renderer.setSize(width, height);
  render();
}
new ResizeObserver(resize).observe(stage);
setView('angle');

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const embedded = byId('embedded-model');
let modelUrl;
let embeddedBytes;
if (embedded) {
  const base64 = embedded.textContent;
  if (Uint8Array.fromBase64) {
    embeddedBytes = Uint8Array.fromBase64(base64);
  } else {
    const decoded = atob(base64);
    embeddedBytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) embeddedBytes[i] = decoded.charCodeAt(i);
  }
  if (!mode) {
    modelUrl = URL.createObjectURL(new Blob([embeddedBytes], { type: 'model/gltf-binary' }));
    byId('download-model').href = modelUrl;
  }
}
const asset = embeddedBytes
  ? await loader.parseAsync(embeddedBytes.buffer, '')
  : await loader.loadAsync(new URL('./anatomy.glb', import.meta.url).href);
embeddedBytes = undefined;
scene.add(asset.scene);
const boneBounds = new Map();
const point = new THREE.Vector3();
const skinIndices = new THREE.Vector4();
const skinWeights = new THREE.Vector4();
asset.scene.traverse((object) => {
  if (!object.isSkinnedMesh) return;
  object.frustumCulled = false;
  object.castShadow = true;
  object.receiveShadow = true;
  const isSkeleton = object.material.name === 'Skeleton';
  object.material.color.set(isSkeleton ? 0x7e8894 : 0x9ca6b2);
  object.material.roughness = 0.60;
  object.material.metalness = 0.02;
  materials.set(object.material.name, { material: object.material, gray: object.material.color.clone() });
  if (object.material.name === 'Other anatomy' || object.material.name === 'Upper back') localizeAnatomyRegions(object);
  const { position, skinIndex, skinWeight } = object.geometry.attributes;
  const { bones, boneInverses } = object.skeleton;
  const bindToBone = boneInverses.map((inverse) => inverse.clone().multiply(object.bindMatrix));
  const boxes = bones.map((bone) => {
    if (!boneBounds.has(bone)) boneBounds.set(bone, new THREE.Box3());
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
for (const name of [...materials.keys()].sort()) {
  if (name !== 'Skeleton' && name !== 'Other anatomy') picker.add(new Option(name, name));
}
const groupIndex = mode === 'app' && byId('exercise-group-index');
const selectedGroup = groupIndex
  ? JSON.parse(groupIndex.textContent).find(([, ids]) => ids.includes(initialExercise))?.[0] ?? null
  : undefined;
const groups = createExerciseGroups(asset, selectedGroup, selectedGroup ? initialExercise : undefined);
const entries = Object.assign({}, ...groups.map(([, entries]) => entries));
const [left, right] = attachDumbbells(asset.scene, createDumbbell);
const barbell = createBarbell();
const cradleDumbbell = createDumbbell();
const stepPlatform = createStepPlatform();
const dipStation = createDipStation();
const ezCurlBar = createEzCurlBar();
const bench = createFlatBench();
const declineBench = createDeclineBench();
const kettlebell = createKettlebell();
const secondKettlebell = createKettlebell();
const pullUpBar = createPullUpBar();
scene.add(barbell, bench, declineBench, kettlebell, secondKettlebell, pullUpBar, ezCurlBar, dipStation, cradleDumbbell, stepPlatform);
const propMixers = new Map([barbell, kettlebell, secondKettlebell, ezCurlBar, cradleDumbbell]
  .map((prop) => [prop, new THREE.AnimationMixer(prop)]));
const inclineBenches = new Map();
const racks = new Map();
const bodyweightSupports = new Map();
let inclineBench;
let rack;
let resistanceFixture;
let supplementalFixture;
let trainingFixture;
const trainingFixtureBuilders = [
  ['machineGuidedFixture', createMachineGuidedFixture],
  ['machineStrengthFixture', createMachineStrengthFixture],
  ['mobilityBallFixture', createMobilityBallFixture],
  ['finalConditioningFixture', createFinalConditioningFixture],
  ['finalStrengthFixture', createFinalStrengthFixture],
  ['finalApparatusFixture', createFinalApparatusFixture],
];
let bodyweightSupport;
let propActions = [];
const mixer = new THREE.AnimationMixer(asset.scene);
const exerciseBounds = new Map();
const exerciseAngles = new Map();
assetLoaded = true;
let stopAtFinish;
let clip;
let action;
let exercise;
let seconds = 0;
let frame = 0;
let lastFrame;

function selectFixture(previous, variants, visible, size, create, transform) {
  if (previous) previous.visible = false;
  if (!visible) return;
  if (!variants.has(size)) {
    const fixture = create(size);
    variants.set(size, fixture);
    scene.add(fixture);
  }
  const fixture = variants.get(size);
  fixture.position.fromArray(transform?.position ?? [0, 0, 0]);
  fixture.rotation.y = transform?.yaw ?? 0;
  fixture.visible = true;
  return fixture;
}

function enableFixtureShadows(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh || obj.userData.isStudioFloor) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const translucent = obj.name === 'Wall contact panel' ||
      mats.some((m) => m && m.transparent && m.opacity < 0.9);
    obj.castShadow = !translucent;
    obj.receiveShadow = !translucent;
  });
}

const gripSeats = {
  L: dumbbellGripTransform(1).position,
  R: dumbbellGripTransform(-1).position,
};
const bodyOcclusionBoxes = [
  ['Pelvis', new THREE.Box3(new THREE.Vector3(-0.14, -0.10, -0.10), new THREE.Vector3(0.14, 0.12, 0.05))],
  ['Lumbar', new THREE.Box3(new THREE.Vector3(-0.13, 0.0, -0.08), new THREE.Vector3(0.13, 0.16, 0.09))],
  ['Chest', new THREE.Box3(new THREE.Vector3(-0.17, 0.0, -0.09), new THREE.Vector3(0.17, 0.23, 0.11))],
  ['ThighL', new THREE.Box3(new THREE.Vector3(-0.065, -0.40, -0.07), new THREE.Vector3(0.065, -0.02, 0.06))],
  ['ThighR', new THREE.Box3(new THREE.Vector3(-0.065, -0.40, -0.07), new THREE.Vector3(0.065, -0.02, 0.06))],
].map(([name, box]) => [asset.scene.getObjectByName(name), box]).filter(([bone]) => Boolean(bone));
const bodyOcclusionInv = new THREE.Matrix4();
const bodyOcclusionRay = new THREE.Ray();
const bodyOcclusionHit = new THREE.Vector3();

function isOccludedByBody(point, viewDir) {
  for (const [bone, box] of bodyOcclusionBoxes) {
    bodyOcclusionInv.copy(bone.matrixWorld).invert();
    bodyOcclusionRay.origin.copy(point).applyMatrix4(bodyOcclusionInv);
    if (box.containsPoint(bodyOcclusionRay.origin)) continue;
    bodyOcclusionRay.direction.copy(viewDir).transformDirection(bodyOcclusionInv);
    if (bodyOcclusionRay.intersectBox(box, bodyOcclusionHit)) {
      if (bodyOcclusionHit.sub(bodyOcclusionRay.origin).dot(bodyOcclusionRay.direction) > 0.05) return true;
    }
  }
  return false;
}

function selectBestAngle(id) {
  // Some implements hide the working arm from the default muscle-facing view.
  if (exercise.viewAngle !== undefined) return THREE.MathUtils.degToRad(exercise.viewAngle);
  if (exerciseAngles.has(id)) return exerciseAngles.get(id);
  // A more lateral view reveals depth, but rack uprights can hide the lifter.
  const profile = framing === 'bench' || framing === 'floor' || exercise.clip.name.endsWith('Squat');
  const candidateAngleOffsets = profile && !rack ? profileAngles : standardAngles;
  const isPosterior = exercise.primary.length > 0 &&
    exercise.primary.every((m) => posteriorMuscles.has(m)) &&
    !exercise.primary.some((m) => anteriorMuscles.has(m));
  const occluders = collectOccluders(asset.scene, true);
  const chestBone = asset.scene.getObjectByName('Chest');
  const pelvisBone = asset.scene.getObjectByName('Pelvis');
  const headBone = asset.scene.getObjectByName('Head');
  const shinLBone = asset.scene.getObjectByName('ShinL');
  const shinRBone = asset.scene.getObjectByName('ShinR');
  const footLBone = asset.scene.getObjectByName('FootL');
  const footRBone = asset.scene.getObjectByName('FootR');
  const handBones = {
    L: asset.scene.getObjectByName('HandL'),
    R: asset.scene.getObjectByName('HandR'),
  };
  const keyTargets = [
    [chestBone, 1.8],
    [headBone, 1.5],
    [pelvisBone, 1.4],
    [shinLBone, 0.8],
    [shinRBone, 0.8],
  ].filter(([bone]) => Boolean(bone));
  const peakTime = exercise.phases?.length >= 4
    ? THREE.MathUtils.clamp((exercise.phases[2][0] + exercise.phases[3][0]) * 0.5, 0, clip.duration)
    : clip.duration * 0.5;
  const sampleTimes = [0, peakTime];

  const gripWorld = (side, out = new THREE.Vector3()) =>
    handBones[side].localToWorld(out.copy(gripSeats[side]));
  const chestInv = new THREE.Matrix4();
  const gripL0 = new THREE.Vector3();
  const gripR0 = new THREE.Vector3();
  const gripLP = new THREE.Vector3();
  const gripRP = new THREE.Vector3();
  let travelL = 0;
  let travelR = 0;
  if (chestBone && handBones.L && handBones.R) {
    pose(0);
    scene.updateMatrixWorld(true);
    chestInv.copy(chestBone.matrixWorld).invert();
    gripWorld('L', gripL0).applyMatrix4(chestInv);
    gripWorld('R', gripR0).applyMatrix4(chestInv);
    pose(peakTime);
    scene.updateMatrixWorld(true);
    chestInv.copy(chestBone.matrixWorld).invert();
    gripWorld('L', gripLP).applyMatrix4(chestInv);
    gripWorld('R', gripRP).applyMatrix4(chestInv);
    travelL = gripLP.distanceTo(gripL0);
    travelR = gripRP.distanceTo(gripR0);
  }

  const rawAttachmentHands = exercise.resistance?.attachment?.hands;
  const attachmentHands = Array.isArray(rawAttachmentHands)
    ? rawAttachmentHands
    : typeof rawAttachmentHands === 'string' ? [...rawAttachmentHands] : [];
  let singleHand = null;
  if (left.visible !== right.visible) {
    singleHand = left.visible ? 'L' : 'R';
  } else if (attachmentHands.length === 1) {
    singleHand = attachmentHands[0];
  } else if (kettlebell.visible && !secondKettlebell.visible && handBones.L && handBones.R) {
    const kbOrigin = kettlebell.getWorldPosition(new THREE.Vector3());
    const distL = gripWorld('L').distanceTo(kbOrigin);
    const distR = gripWorld('R').distanceTo(kbOrigin);
    if (distL + 0.12 < distR) singleHand = 'L';
    else if (distR + 0.12 < distL) singleHand = 'R';
  } else if (travelL > 0.15 && travelL > travelR * 2.5 && travelR < 0.12) {
    singleHand = 'L';
  } else if (travelR > 0.15 && travelR > travelL * 2.5 && travelL < 0.12) {
    singleHand = 'R';
  }

  const hasHandImplement = left.visible || right.visible || barbell.visible || ezCurlBar.visible ||
    kettlebell.visible || secondKettlebell.visible || cradleDumbbell.visible ||
    attachmentHands.length > 0 || Boolean(exercise.machineStrengthFixture);
  const activeHands = singleHand
    ? [singleHand]
    : (hasHandImplement || Math.max(travelL, travelR) > 0.15) ? ['L', 'R'] : [];
  const hasCentralImplement = !singleHand && (barbell.visible || ezCurlBar.visible || cradleDumbbell.visible ||
    (kettlebell.visible && !secondKettlebell.visible) || attachmentHands.length === 2);

  const scores = candidateAngleOffsets.map((offset, index) => {
    const isRear = Math.abs(offset) > Math.PI / 2;
    let score = 0;
    if (isPosterior) {
      score += isRear ? 2.2 : 0;
      if (index === 2) score += 0.15;
    } else {
      score += isRear ? 0 : 2.2;
      if (index === 0) score += 0.15;
    }
    return score;
  });
  const candidateDirs = candidateAngleOffsets.map((offset) => computeViewDirection('angle', offset));
  const origin = new THREE.Vector3();
  const bonePos = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const chestPos = new THREE.Vector3();
  const pelvisPos = new THREE.Vector3();
  const footPos = new THREE.Vector3();
  const footRPos = new THREE.Vector3();
  const handPos = new THREE.Vector3();
  const focusCenter = new THREE.Vector3();
  const kbBellLocal = new THREE.Vector3(0, -0.17, 0);
  const rayDistance = Math.max(5.5, sceneBounds.getSize(new THREE.Vector3()).length() * 1.5);

  for (let sampleIndex = 0; sampleIndex < sampleTimes.length; sampleIndex++) {
    const t = sampleTimes[sampleIndex];
    const isPeak = sampleIndex === 1;
    pose(t);
    scene.updateMatrixWorld(true);
    let horizontalTorso = false;
    if (chestBone) chestBone.getWorldPosition(chestPos);
    if (chestBone && pelvisBone && footLBone && footRBone) {
      pelvisBone.getWorldPosition(pelvisPos);
      if (chestPos.y - pelvisPos.y < 0.25) {
        horizontalTorso = true;
        footLBone.getWorldPosition(footPos);
        footRBone.getWorldPosition(footRPos);
        footPos.add(footRPos).multiplyScalar(0.5);
      }
    }

    const focusPoints = [];
    focusCenter.set(0, 0, 0);
    if (activeHands.length && handBones.L && handBones.R) {
      const sampleWeight = isPeak ? 1.6 : 0.8;
      for (const side of activeHands) {
        const gp = gripWorld(side);
        focusPoints.push([gp, singleHand ? sampleWeight * 1.5 : sampleWeight * 0.55]);
        focusCenter.add(gp);
      }
      focusCenter.divideScalar(activeHands.length);
      if (kettlebell.visible) {
        focusPoints.push([kettlebell.localToWorld(kbBellLocal.clone()), singleHand ? sampleWeight * 1.5 : sampleWeight * 0.9]);
      }
      if (secondKettlebell.visible) {
        focusPoints.push([secondKettlebell.localToWorld(kbBellLocal.clone()), sampleWeight * 0.8]);
      }
      if (hasCentralImplement) {
        const gL = gripWorld('L');
        const gR = gripWorld('R');
        const mid = gL.clone().add(gR).multiplyScalar(0.5);
        // Skip empty center gap on wide overhead bars (e.g. wide lat pulldown) so rear back views stay intact.
        if (gL.distanceTo(gR) <= 0.58 || mid.y <= chestPos.y + 0.02) {
          focusPoints.push([mid, sampleWeight * 1.3]);
        }
      }
    }

    for (let i = 0; i < candidateDirs.length; i++) {
      const dir = candidateDirs[i];
      if (horizontalTorso && footPos.clone().sub(chestPos).dot(dir) > 0.15) {
        scores[i] -= 1.35; // -2.7 across both frames to avoid foot-end views on supine/bench demos
      }
      if (singleHand && chestBone && handBones[singleHand]) {
        const sideDot = gripWorld(singleHand, handPos).sub(chestPos).dot(dir);
        if (sideDot > 0.02) {
          scores[i] += (isPeak ? 1.4 : 0.9) * (0.6 + Math.min(1.0, sideDot * 2.0));
        }
      } else if (activeHands.length && chestBone && !horizontalTorso) {
        const relDot = focusCenter.clone().sub(chestPos).dot(dir);
        if (relDot > 0.22) {
          scores[i] += isPeak ? 1.1 : 0.7;
        }
      }
      origin.copy(controls.target).addScaledVector(dir, rayDistance);
      for (const [pt, weight] of focusPoints) {
        if (isOccludedByBody(pt, dir)) {
          scores[i] -= weight * 1.45;
        } else if (occluders.length) {
          rayDir.subVectors(pt, origin);
          const dist = rayDir.length();
          rayDir.divideScalar(dist);
          raycaster.set(origin, rayDir);
          raycaster.near = 0.05;
          raycaster.far = Math.max(0.1, dist - 0.10);
          const hits = raycaster.intersectObjects(occluders, false);
          if (hits.length > 0) {
            scores[i] -= weight * (isStaticStructuralOccluder(hits[0].object) ? 0.45 : 1.0);
          }
        }
      }
      if (!occluders.length) continue;
      for (const [bone, weight] of keyTargets) {
        bone.getWorldPosition(bonePos);
        rayDir.subVectors(bonePos, origin);
        const dist = rayDir.length();
        rayDir.divideScalar(dist);
        raycaster.set(origin, rayDir);
        raycaster.near = 0.05;
        raycaster.far = Math.max(0.1, dist - 0.06);
        const hits = raycaster.intersectObjects(occluders, false);
        if (hits.length > 0) {
          const hitObject = hits[0].object;
          const firstMat = hitObject.material;
          const translucent = firstMat && !Array.isArray(firstMat) && firstMat.transparent && firstMat.opacity < 0.5;
          const autoFade = (bone === chestBone || bone === headBone) && isStaticStructuralOccluder(hitObject);
          const frontPad = (bone === chestBone || bone === pelvisBone) && frontSupportPadPattern.test(hitObject.name);
          scores[i] -= weight * (translucent ? 0.85 : autoFade ? 0.45 : frontPad ? 0.25 : 1.0);
        }
      }
    }
  }
  let bestIndex = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > scores[bestIndex]) bestIndex = i;
  }
  const chosen = candidateAngleOffsets[bestIndex];
  exerciseAngles.set(id, chosen);
  return chosen;
}

function selectExercise(id) {
  stop();
  restoreFadedMaterials();
  action?.stop();
  for (const [, action] of propActions) action.stop();
  currentExerciseId = id;
  exercise = entries[id];
  clip = exercise.clip;
  const { equipment = '', benchTransform, rackTransform, platformTransform, dumbbellOffsets, propClip, secondPropClip, oneShot } = exercise;
  if (resistanceFixture) {
    resistanceFixture.root.removeFromParent();
    resistanceFixture.root.traverse((object) => object.geometry?.dispose());
  }
  resistanceFixture = exercise.resistance
    ? createResistanceFixture(exercise.resistance, asset.scene, dumbbellGripTransform) : undefined;
  if (resistanceFixture) scene.add(resistanceFixture.root);
  if (supplementalFixture) {
    supplementalFixture.root.removeFromParent();
    supplementalFixture.root.traverse((object) => object.geometry?.dispose());
  }
  supplementalFixture = exercise.fixtures?.length || exercise.animatedFixture || exercise.barLoad
    ? createSupplementalFixture(exercise, equipment.endsWith('ez-curl-bar') ? ezCurlBar : barbell) : undefined;
  if (supplementalFixture) scene.add(supplementalFixture.root);
  if (trainingFixture) {
    trainingFixture.root.removeFromParent();
    trainingFixture.root.traverse((object) => object.geometry?.dispose());
  }
  const trainingFixtureBuilder = trainingFixtureBuilders.find(([key]) => exercise[key]);
  trainingFixture = trainingFixtureBuilder?.[1](exercise, asset.scene, barbell);
  if (trainingFixture) scene.add(trainingFixture.root);
  declineBench.visible = equipment.startsWith('decline-bench');
  bodyweightSupport = selectFixture(bodyweightSupport, bodyweightSupports, Boolean(exercise.bodyweightSupport),
    exercise.bodyweightSupport, createBodyweightSupport);
  bench.visible = equipment.startsWith('bench');
  bench.position.fromArray((bench.visible && benchTransform?.position) || [0, 0, 0]);
  bench.rotation.y = (bench.visible && benchTransform?.yaw) || 0;
  inclineBench = selectFixture(inclineBench, inclineBenches, equipment.startsWith('incline-bench'),
    benchTransform?.angle, (angle) => createInclineBench({ angle }), benchTransform);
  rack = selectFixture(rack, racks, (equipment === 'rack-barbell' || Boolean(rackTransform)), rackTransform?.hookHeight, (hookHeight) => {
    const fixture = createSquatRack({ hookHeight });
    fixture.getObjectByName('Barbell').removeFromParent();
    return fixture;
  }, rackTransform);
  stepPlatform.visible = equipment.startsWith('step-platform-') || equipment === 'bench-platform-dumbbell-right';
  stepPlatform.position.fromArray(platformTransform?.position ?? [0, 0, 0]);
  stepPlatform.rotation.y = platformTransform?.yaw ?? 0;
  cradleDumbbell.visible = equipment.endsWith('cradle-dumbbell');
  dipStation.visible = equipment === 'dip-station';
  pullUpBar.visible = equipment === 'pull-up-bar';
  left.visible = equipment.endsWith('dumbbells') || equipment.endsWith('dumbbell-left');
  right.visible = equipment.endsWith('dumbbells') || equipment.endsWith('dumbbell-right');
  [left, right].forEach((prop, i) => {
    prop.position.copy(dumbbellGripTransform(1 - 2 * i).position);
    prop.translateX(dumbbellOffsets?.[i] ?? 0);
  });
  barbell.visible = equipment.endsWith('barbell');
  kettlebell.visible = equipment === 'kettlebell' || equipment === 'two-kettlebells';
  secondKettlebell.visible = equipment === 'two-kettlebells';
  ezCurlBar.visible = equipment.endsWith('ez-curl-bar');
  for (const prop of propMixers.keys()) {
    prop.position.set(0, 0, 0);
    prop.quaternion.identity();
  }
  propActions = [...propMixers].filter(([prop]) => prop.visible).map(([prop, mixer]) => {
    const action = mixer.clipAction(prop === secondKettlebell ? secondPropClip : propClip)
      .setLoop(THREE.LoopOnce, 1);
    action.play().paused = true;
    return [mixer, action];
  });
  if (exercise.animatedFixture) {
    const fixtureMixer = new THREE.AnimationMixer(supplementalFixture.animated);
    const fixtureAction = fixtureMixer.clipAction(secondPropClip ?? propClip).setLoop(THREE.LoopOnce, 1);
    fixtureAction.play().paused = true;
    propActions.push([fixtureMixer, fixtureAction]);
  }
  action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
  action.play().paused = true;
  const stride = clip.tracks.find((track) => track.name === 'Pelvis.position');
  const start = stride && new THREE.Vector3().fromArray(stride.values);
  const finish = stride && new THREE.Vector3().fromArray(stride.values, stride.values.length - 3);
  stopAtFinish = oneShot || (stride && Math.hypot(finish.x - start.x, finish.z - start.z) > .5);
  for (const prop of [left, right, barbell, bench, kettlebell, secondKettlebell, pullUpBar, ezCurlBar, dipStation,
    inclineBench, rack, cradleDumbbell, stepPlatform, declineBench, bodyweightSupport, resistanceFixture?.root,
    supplementalFixture?.root, trainingFixture?.root]) {
    if (prop?.visible) enableFixtureShadows(prop);
  }
  framing = exercise.framing;
  if (!exerciseBounds.has(id)) exerciseBounds.set(id, measureBounds());
  const measured = exerciseBounds.get(id);
  bounds.copy(measured.framingBounds);
  sceneBounds.copy(measured.sceneBounds);
  bounds.getCenter(controls.target);
  studioFloor.group.position.set(controls.target.x, 0, controls.target.z);
  const floorFootprint = Math.hypot(sceneBounds.max.x - sceneBounds.min.x, sceneBounds.max.z - sceneBounds.min.z);
  const matScale = Math.max(0.95, Math.min(2.1, floorFootprint / 1.85));
  studioFloor.floorMat.scale.set(matScale, matScale, 1);
  document.title = exercise.name + ' · Exercise anatomy';
  byId('exercise-name').textContent = exercise.name;
  renderer.domElement.setAttribute('aria-label', mode === 'app'
    ? exercise.name + ' movement demonstration'
    : 'Rotatable anatomical figure demonstrating ' + exercise.name);
  timeline.max = clip.duration;
  picker.value = '';
  activeMuscles.clear();
  for (const name of [...exercise.primary, ...exercise.supporting]) activeMuscles.add(name);
  if (mode !== 'app') updateStudioControls(id);
  if (mode === 'app') pose(0);
  else seek(0);
  const chest = asset.scene.getObjectByName('Chest').getWorldQuaternion(new THREE.Quaternion());
  const rightward = new THREE.Vector3(1, 0, 0).applyQuaternion(chest);
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(chest);
  setupHeading = Math.hypot(rightward.x, rightward.z) > .3
    ? Math.atan2(-rightward.z, rightward.x)
    : Math.atan2(forward.x, forward.z);
  bestAngleOffset = selectBestAngle(id);
  if (mode === 'app') pose(0);
  else seek(0);
  setView('angle');
  updateStudioLighting(sceneBounds, currentViewDir);
  updateHighlights();
}

function updateStudioControls(id) {
  legend.replaceChildren();
  for (const name of activeMuscles) {
    const main = exercise.primary.includes(name);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'muscle ' + (main ? 'primary' : 'secondary');
    button.dataset.muscle = name;
    const dot = document.createElement('span');
    dot.className = 'dot';
    const role = document.createElement('span');
    role.className = 'role';
    role.textContent = main ? 'Primary' : 'Supporting';
    const label = name === 'Other anatomy' ? 'Neck'
      : (name === 'Upper back' && usesLocalizedLowerBack(id, exercise) ? 'Lower back' : name);
    button.append(dot, label, role);
    legend.append(button);
  }
  cues.replaceChildren();
  exercise.cues.forEach(([at, title, detail], index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    const number = document.createElement('span');
    number.textContent = String(index + 1).padStart(2, '0');
    const heading = document.createElement('strong');
    heading.textContent = title;
    const description = document.createElement('small');
    description.textContent = detail;
    button.append(number, heading, description);
    button.addEventListener('click', () => {
      stop();
      seek(at);
    });
    item.append(button);
    cues.append(item);
  });
  previousExercise.disabled = exercisePicker.selectedIndex <= 0;
  nextExercise.disabled = exercisePicker.selectedIndex >= exercisePicker.options.length - 1;
  byId('exercise-position').textContent = `${exercisePicker.selectedIndex + 1} / ${exercisePicker.options.length}`;
}

function pose(at) {
  action.time = at;
  mixer.update(0);
  for (const [mixer, action] of propActions) {
    action.time = at;
    mixer.update(0);
  }
  resistanceFixture?.update();
  supplementalFixture?.update();
  trainingFixture?.update(at);
}

function measureBounds() {
  const figureBox = new THREE.Box3();
  const handheldBox = new THREE.Box3();
  const sceneBox = new THREE.Box3();
  const posedBox = new THREE.Box3();
  const handheldProps = [left, right, barbell, kettlebell, secondKettlebell, ezCurlBar, cradleDumbbell];
  const staticProps = [bench, pullUpBar, dipStation, inclineBench, rack, stepPlatform, declineBench,
    bodyweightSupport, resistanceFixture?.root, supplementalFixture?.root, trainingFixture?.root];
  // Medicine ball throws can reach their apex between the usual framing samples.
  const sampleRate = trainingFixture?.boundsSampleRate ?? (exercise.mobilityBallFixture?.kind === 'ball' ? 30 : 8);
  const count = Math.ceil(clip.duration * sampleRate);
  for (let i = 0; i <= count; i++) {
    pose(clip.duration * i / count);
    scene.updateMatrixWorld(true);
    // With attached skinning, each world-space vertex is a weighted average of these bone-local positions.
    for (const [bone, box] of boneBounds) figureBox.union(posedBox.copy(box).applyMatrix4(bone.matrixWorld));
    for (const prop of handheldProps) {
      if (prop?.visible) handheldBox.expandByObject(prop);
    }
    for (const prop of staticProps) {
      if (prop?.visible) sceneBox.expandByObject(prop);
    }
  }
  handheldBox.union(figureBox);
  sceneBox.union(handheldBox);

  // Keep the athlete prominent by clamping giant static backdrops, racks, towers, and courses
  // to at most ~0.55m beyond the athlete's motion envelope while keeping active handheld props in frame.
  const clampedScene = new THREE.Box3(
    new THREE.Vector3(
      Math.max(sceneBox.min.x, figureBox.min.x - 0.55),
      Math.max(sceneBox.min.y, figureBox.min.y - 0.45),
      Math.max(sceneBox.min.z, figureBox.min.z - 0.55),
    ),
    new THREE.Vector3(
      Math.min(sceneBox.max.x, figureBox.max.x + 0.55),
      Math.min(sceneBox.max.y, figureBox.max.y + 0.45),
      Math.min(sceneBox.max.z, figureBox.max.z + 0.55),
    ),
  );
  const clampedHandheld = new THREE.Box3(
    new THREE.Vector3(
      Math.max(handheldBox.min.x, figureBox.min.x - 0.85),
      Math.max(handheldBox.min.y, figureBox.min.y - 0.45),
      Math.max(handheldBox.min.z, figureBox.min.z - 0.85),
    ),
    new THREE.Vector3(
      Math.min(handheldBox.max.x, figureBox.max.x + 0.85),
      Math.min(handheldBox.max.y, figureBox.max.y + 0.65),
      Math.min(handheldBox.max.z, figureBox.max.z + 0.85),
    ),
  );
  const framingBounds = clampedScene.union(clampedHandheld);
  return { figureBounds: figureBox, sceneBounds: sceneBox, framingBounds };
}

function seek(next) {
  seconds = next;
  pose(seconds);
  const label = exercise.phases.findLast(([start]) => seconds >= start)[1];
  const active = exercise.cues.findLastIndex(([start]) => seconds >= start);
  phase.textContent = label;
  timeline.value = seconds;
  time.value = seconds.toFixed(1) + ' / ' + clip.duration.toFixed(1) + ' s';
  timeline.setAttribute('aria-valuetext', seconds.toFixed(1) + ' seconds, ' + label);
  Array.from(cues.querySelectorAll('button')).forEach((button, index) => {
    if (index === active) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  render();
}

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastFrame = undefined;
  play.textContent = 'Play';
}

function tick(now) {
  if (lastFrame !== undefined) {
    const next = seconds + Math.min((now - lastFrame) / 1000, .1) * Number(speed.value);
    if (stopAtFinish && next >= clip.duration) {
      seek(clip.duration);
      stop();
      return;
    }
    seek(next % clip.duration);
  }
  lastFrame = now;
  frame = requestAnimationFrame(tick);
}

function start() {
  if (seconds >= clip.duration) seek(0);
  play.textContent = 'Pause';
  frame = requestAnimationFrame(tick);
}

function startAppDemo() {
  if (params.get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Give one-shot actions a beat at the finish before returning to the start pose.
  const cycle = clip.duration + (stopAtFinish ? .65 : 0);
  let startedAt;
  function animate(now) {
    startedAt ??= now;
    const elapsed = (now - startedAt) / 1000;
    pose(Math.min(elapsed % cycle, clip.duration));
    renderer.render(scene, camera);
    frame = requestAnimationFrame(animate);
  }
  frame = requestAnimationFrame(animate);
}

for (const [button, offset] of [[previousExercise, -1], [nextExercise, 1]]) {
  button.addEventListener('click', () => {
    exercisePicker.selectedIndex += offset;
    selectExercise(exercisePicker.value);
    start();
  });
}

play.addEventListener('click', () => {
  if (frame) {
    stop();
  } else {
    start();
  }
});
timeline.addEventListener('input', () => {
  stop();
  const at = timeline.valueAsNumber;
  seek(clip.duration - at < 1e-10 ? clip.duration : at);
});
if (mode !== 'app') {
  for (const [label, group] of groups) {
    const options = document.createElement('optgroup');
    options.label = label;
    for (const [id, { name }] of Object.entries(group).sort(([, a], [, b]) => a.name.localeCompare(b.name))) {
      options.append(new Option(name, id));
    }
    exercisePicker.append(options);
  }
  exercisePicker.addEventListener('change', () => selectExercise(exercisePicker.value));
}
exercisePicker.value = initialExercise;
if (Object.hasOwn(entries, initialExercise)) {
  selectExercise(initialExercise);
  exercisePicker.disabled = timeline.disabled = play.disabled = false;
  status.hidden = true;
  if (mode === 'app') startAppDemo();
} else {
  status.textContent = 'A 3D demo is unavailable for this exercise.';
}

if (mode === 'record') {
  window.exerciseRecorder = {
    ids: Object.keys(entries),
    select(id) {
      if (!Object.hasOwn(entries, id)) throw new Error(`Unknown exercise: ${id}`);
      exercisePicker.value = id;
      selectExercise(id);
      return { duration: clip.duration, stopAtFinish: Boolean(stopAtFinish) };
    },
    render(at) {
      pose(Math.min(at, clip.duration));
      renderer.render(scene, camera);
    },
  };
}

export { asset, bounds, camera, entries, left, right, barbell, bench, kettlebell, secondKettlebell, pullUpBar, ezCurlBar, dipStation,
  inclineBenches, racks, cradleDumbbell, stepPlatform, declineBench, bodyweightSupport, resistanceFixture, supplementalFixture, trainingFixture, seconds };
