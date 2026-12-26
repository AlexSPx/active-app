import * as THREE from 'three';
import { createBarbell } from './barbell.mjs';
import { createDeclineBench } from './decline-bench-training.mjs';
import { createDumbbell } from './dumbbell.mjs';
import { createEzCurlBar } from './ez-curl-bar.mjs';
import { createFlatBench } from './flat-bench.mjs';
import { createInclineBench } from './incline-bench.mjs';
import { createMachineGuidedFixture } from './machine-guided-fixtures.mjs';
import { createPullUpBar } from './pull-up-bar.mjs';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const up = v(0, 1, 0);
const material = (color, roughness = .78, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const steel = material(0x566672, .5, .32);
const pad = material(0x293e48);
const gripMaterial = material(0x18252c);
const teal = material(0x2f8186);
const webbing = material(0xd38636);
const ropeMaterial = material(0xa98259);
const ghostBody = new THREE.MeshStandardMaterial({
  color: 0x7b8f9d, roughness: .52, metalness: .08, transparent: true, opacity: .42, depthWrite: false,
});
const ghostLimb = new THREE.MeshStandardMaterial({
  color: 0x90a4b2, roughness: .48, metalness: .06, transparent: true, opacity: .42, depthWrite: false,
});
const ghostJoint = new THREE.MeshStandardMaterial({
  color: 0x6c808e, roughness: .50, metalness: .08, transparent: true, opacity: .42, depthWrite: false,
});
const signs = [1, -1];
const sides = ['L', 'R'];

function mesh(root, name, geometry, position, surface) {
  const object = new THREE.Mesh(geometry, surface);
  object.name = name;
  object.position.fromArray(position);
  root.add(object);
  return object;
}

function box(root, name, size, position, surface = steel) {
  return mesh(root, name, new THREE.BoxGeometry(...size), position, surface);
}

function cylinder(root, name, radius, width, position, surface = steel, axis = 'X') {
  const object = mesh(root, name, new THREE.CylinderGeometry(radius, radius, width, 24), position, surface);
  if (axis === 'X') object.rotation.z = -Math.PI / 2;
  if (axis === 'Z') object.rotation.x = Math.PI / 2;
  return object;
}

function segment(root, name, radius, surface, flat = false) {
  const geometry = flat ? new THREE.BoxGeometry(radius * 2, 1, .004) : new THREE.CylinderGeometry(radius, radius, 1, 12);
  const part = mesh(root, name, geometry, [0, 0, 0], surface);
  return (from, to) => {
    const axis = to.clone().sub(from);
    part.position.copy(from).addScaledVector(axis, .5);
    part.scale.y = axis.length();
    part.quaternion.setFromUnitVectors(up, axis.normalize());
  };
}

function rod(root, name, radius, from, to, surface = steel) {
  segment(root, name, radius, surface)(v(...from), v(...to));
}

function place(root, name, object, position, yaw = 0) {
  object.name = name;
  object.position.fromArray(position);
  object.rotation.y = yaw;
  root.add(object);
  return object;
}

function seat(root) {
  box(root, 'Chair seat', [.415, .040, .425], [0, .408, -.05], pad);
  box(root, 'Chair backrest', [.43, .205, .033], [0, .772, -.236], pad);
  cylinder(root, 'Chair top rail', .019, .47, [0, .894, -.219]);
  for (const x of [-.184, .184]) {
    cylinder(root, 'Seat edge grip', .016, .16, [x / .184 * .214, .453, .053], gripMaterial, 'Z');
    rod(root, 'Front chair leg', .018, [x, .02, .137], [x, .391, .137]);
    rod(root, 'Rear chair upright', .019, [x, .02, -.260], [x, .894, -.219]);
  }
}

function taperedSegment(root, name, radiusTop, radiusBottom, surface) {
  const part = mesh(root, name, new THREE.CylinderGeometry(radiusTop, radiusBottom, 1, 16), [0, 0, 0], surface);
  return (from, to) => {
    const axis = to.clone().sub(from);
    const len = axis.length();
    part.position.copy(from).addScaledVector(axis, .5);
    part.scale.y = Math.max(.0001, len);
    if (len > 1e-6) part.quaternion.setFromUnitVectors(up, axis.multiplyScalar(1 / len));
  };
}

function jointSphere(root, name, radius, position = [0, 0, 0], surface = ghostJoint) {
  return mesh(root, name, new THREE.SphereGeometry(radius, 16, 12), position, surface);
}

function rack(root, anchorX, height, z) {
  for (const x of [-anchorX, anchorX]) {
    const sign = Math.sign(x);
    box(root, 'Rack upright', [.048, height, .048], [x, height / 2, z]);
    box(root, 'Rack foot', [.062, .034, .76], [x, .017, z]);
    for (const dz of [-.36, .36]) {
      box(root, 'Rack foot cap', [.068, .038, .06], [x, .019, z + dz], gripMaterial);
    }
    rod(root, 'Rack gusset', .015, [x, height - .25, z], [x - sign * .22, height - .019, z]);
  }
  cylinder(root, 'Overhead crossmember', .026, anchorX * 2 + .04, [0, height - .019, z]);
}

function stage(root, name, height, z, depth) {
  box(root, name, [.55, height, depth], [0, height / 2, z], pad);
  box(root, 'Grip surface', [.54, .011, depth - .01], [0, height - .0055, z], gripMaterial);
}

function animatedProp(root, kind) {
  if (kind === 'dumbbell') return place(root, 'Lap dumbbell', createDumbbell(), [0, 0, 0]);
  if (kind === 'smith-bar') return place(root, 'Smith bar', createBarbell(), [0, 0, 0]);
  if (kind === 'fly-bars') return place(root, 'Rolling EZ bar', createEzCurlBar(), [0, 0, 0]);
  const prop = new THREE.Group();
  prop.name = kind;
  root.add(prop);
  if (kind === 'ab-wheel') {
    cylinder(prop, 'Wheel axle', .015, .407, [0, 0, 0]);
    for (const s of signs) {
      cylinder(prop, 'Ab wheel tread', .088, .05, [s * .033, 0, 0], gripMaterial);
      cylinder(prop, 'Wheel hub', .056, .052, [s * .034, 0, 0], teal);
      cylinder(prop, 'Wheel grip', .019, .109, [s * .148, 0, 0], gripMaterial);
    }
  } else if (kind === 'pin') {
    cylinder(prop, 'Massage roller', .041, .22, [0, 0, 0], teal);
    cylinder(prop, 'Massage axle', .012, .405, [0, 0, 0]);
    for (const s of signs) cylinder(prop, 'Roller grip', .018, .096, [s * .154, 0, 0], gripMaterial);
    for (const x of [-.08, -.04, 0, .04, .08]) cylinder(prop, 'Massage ridge', .043, .009, [x, 0, 0], pad);
  } else if (kind === 'foot-roller') {
    cylinder(prop, 'Foot roller', .033, .212, [0, 0, 0], teal);
    for (const x of [-.095, -.057, -.019, .019, .057, .095]) cylinder(prop, 'Foot roller ridge', .033, .006, [x, 0, 0], pad);
  } else if (kind === 'board') {
    cylinder(prop, 'Balance deck', .335, .036, [0, -.018, 0], teal, 'Y');
    cylinder(prop, 'Grip surface', .315, .004, [0, -.002, 0], pad, 'Y');
    const rocker = mesh(prop, 'Rounded fulcrum', new THREE.SphereGeometry(.145, 32, 16, 0, Math.PI * 2, Math.PI / 2),
      [0, -.033, 0], gripMaterial);
    rocker.scale.y = .497;
  } else if (kind === 'calf-pad') {
    box(prop, 'Tailbone pad', [.48, .085, .213], [0, 0, 0], pad);
    box(prop, 'Pad mount', [.24, .055, .16], [0, .064, 0]);
  } else if (kind === 'slider') {
    box(prop, 'Heel slider', [.16, .015, .188], [0, 0, 0], teal);
  } else if (kind === 'stick' || kind === 'cable-bar') {
    cylinder(prop, kind === 'stick' ? 'Stretching stick' : 'Cable straight bar',
      kind === 'stick' ? .016 : .015, kind === 'stick' ? 1.15 : .43, [0, 0, 0],
      kind === 'stick' ? ropeMaterial : steel);
    if (kind === 'cable-bar') cylinder(prop, 'Cable swivel', .020, .048, [0, -.018, 0], pad, 'Y');
  }
  return prop;
}

function propSampler(prop, clip) {
  const [position, orientation] = clip.tracks.map((track) => track.createInterpolant());
  return (time = 0) => {
    prop.position.fromArray(position.evaluate(time));
    prop.quaternion.fromArray(orientation.evaluate(time));
  };
}

// The secondary figure is a visual aid, not a second anatomy model. Its
// hands follow the sampled joints (or the ball), including scrubbing and
// reverse playback. Keep its silhouette distinct from the muscle overlay.
export function makeAssistant(root, scene, contact, prop, handoff) {
  const layouts = {
    // hip XYZ, facing yaw, forward lean; the low hips are kneeling.
    cross: [-.56, .40, -.12, Math.PI / 2, .42],
    glute: [-.52, .40, .38, 2.26, .40],
    groin: [-.10, .40, .70, 2.92, .42],
    hamstring: [-.48, .40, .32, 2.10, .36],
    prone: [-.48, .40, -.42, Math.PI / 2, .40],
    'seated-glute': [0, .72, -.42, 0, .40],
    'seated-hamstring': [0, .72, -.39, 0, .42],
    'seated-biceps': [0, .40, -.78, 0, .28],
    'seated-deltoid': [0, .40, -.56, 0, .32],
    triceps: [.10, .40, -.55, 0, .14],
    lat: [-.08, .40, -.53, 0, .12],
    adductor: [0, .40, .60, Math.PI, .38],
    towel: [0, .84, -.90, 0, .08],
    pass: [0, .84, -.64, Math.PI, 0],
  };
  const [x, y, z, yaw, lean] = layouts[contact];
  const hip = v(x, y, z);
  const ahead = v(Math.sin(yaw), 0, Math.cos(yaw));
  const across = v(ahead.z, 0, -ahead.x);
  const neck = hip.clone().addScaledVector(ahead, .50 * Math.sin(lean)).addScaledVector(up, .50 * Math.cos(lean));
  const joint = new Map();
  function at(name, dx = 0, dy = 0, dz = 0) {
    if (!joint.has(name)) joint.set(name, scene.getObjectByName(name));
    return joint.get(name).getWorldPosition(v()).add(v(dx, dy, dz));
  }
  const both = (part, dx, dy, dz) => sides.map((side, i) => at(part + side, signs[i] * dx, dy, dz));
  const contacts = {
    cross: () => [at('ArmL', 0, .058), at('ShinL', 0, .064)],
    glute: () => [at('FootL', 0, 0, .045), at('ShinL', 0, 0, .065)],
    groin: () => both('Shin', -.012, .057, .018).reverse(),
    hamstring: () => [at('FootL', -.044), at('ShinL', -.05, 0, .032)],
    prone: () => [at('ShinL', -.035, .045), at('FootL', -.038, .017)],
    'seated-glute': () => both('Arm', -.018, .046, -.037),
    'seated-hamstring': () => both('Arm', -.018, .046, -.037),
    'seated-biceps': () => both('Hand', .026, 0, -.024),
    'seated-deltoid': () => both('Hand', -.012, 0, -.039),
    triceps: () => [at('ForearmL', .035, .027), at('HandL', 0, 0, -.032)],
    lat: () => [at('ArmL').lerp(at('ForearmL'), .72).add(v(.049, 0, -.031)), at('HandL', 0, 0, -.033)],
    adductor: () => both('Foot', -.033, -.021, .034).reverse(),
    towel: () => signs.map((s) => prop.position.clone().add(v(s * .036, 0, 0))),
  };
  jointSphere(root, 'Partner pelvis', .105, hip.toArray(), ghostBody).scale.set(1.12, .88, .92);
  taperedSegment(root, 'Partner torso', .122, .102, ghostBody)(hip, neck);
  jointSphere(root, 'Partner chest cap', .118, neck.clone().lerp(hip, .12).toArray(), ghostBody).scale.set(1.12, .75, .90);
  taperedSegment(root, 'Partner neck', .042, .046, ghostLimb)(neck, neck.clone().addScaledVector(up, .075));
  const head = jointSphere(root, 'Partner head', .086,
    neck.clone().addScaledVector(ahead, .032).addScaledVector(up, .125).toArray(), ghostLimb);
  head.scale.set(.88, 1.16, .95);
  const shoulders = taperedSegment(root, 'Partner shoulders', .044, .044, ghostBody);
  const shoulderJoints = signs.map(() => jointSphere(root, 'Partner shoulder', .052, [0, 0, 0], ghostJoint));
  const orient = (lateral) => {
    const pts = signs.map((s, i) => {
      const p = neck.clone().addScaledVector(lateral, s * .156).addScaledVector(up, -.058);
      shoulderJoints[i].position.copy(p);
      return p;
    });
    shoulders(...pts);
  };
  orient(across);
  const arms = signs.map((s) => {
    const kneeling = y < .5;
    const hipJoint = hip.clone().addScaledVector(across, s * .082);
    const knee = hip.clone().addScaledVector(across, s * .148)
      .addScaledVector(ahead, kneeling ? .21 : .11).setY(kneeling ? .072 : .425);
    const ankle = hip.clone().addScaledVector(across, s * .162)
      .addScaledVector(ahead, kneeling ? -.17 : -.01).setY(.058);
    jointSphere(root, 'Partner hip', .062, hipJoint.toArray(), ghostJoint);
    taperedSegment(root, 'Partner thigh', .052, .064, ghostBody)(hipJoint, knee);
    jointSphere(root, 'Partner knee', .049, knee.toArray(), ghostJoint);
    taperedSegment(root, 'Partner calf', .036, .048, ghostLimb)(knee, ankle);
    jointSphere(root, 'Partner ankle', .036, ankle.toArray(), ghostJoint);
    const foot = jointSphere(root, 'Partner foot', .042,
      ankle.clone().addScaledVector(ahead, kneeling ? -.045 : .045).setY(.036).toArray(), ghostJoint);
    foot.scale.set(.88, .72, 1.95);
    foot.rotation.y = yaw;
    const upper = taperedSegment(root, 'Partner upper arm', .035, .042, ghostBody);
    const elbowJoint = jointSphere(root, 'Partner elbow', .037, [0, 0, 0], ghostJoint);
    const lower = taperedSegment(root, 'Partner forearm', .028, .035, ghostLimb);
    const hand = jointSphere(root, 'Partner hand', .038, [0, 0, 0], ghostLimb);
    return (target, lateral) => {
      const shoulder = neck.clone().addScaledVector(lateral, s * .156).addScaledVector(up, -.058);
      const axis = target.clone().sub(shoulder);
      const dist = axis.length();
      const segLen = Math.max(.31, dist * .52);
      const bend = Math.sqrt(Math.max(.002, segLen ** 2 - dist * dist * .25));
      if (dist > 1e-5) axis.multiplyScalar(1 / dist);
      const pole = lateral.clone().multiplyScalar(s * .68).addScaledVector(up, -.85).addScaledVector(ahead, -.24);
      const proj = pole.addScaledVector(axis, -pole.dot(axis));
      if (proj.lengthSq() > 1e-6) proj.normalize();
      const elbow = shoulder.clone().lerp(target, .5).addScaledVector(proj, bend);
      upper(shoulder, elbow);
      elbowJoint.position.copy(elbow);
      lower(elbow, target);
      hand.position.copy(target);
    };
  });

  return (time = 0) => {
    if (contact !== 'pass') {
      const targets = contacts[contact]();
      arms.forEach((move, i) => move(targets[i], across));
      return;
    }
    const [give, take] = handoff;
    const reach = THREE.MathUtils.smoothstep(time, give - .56, give)
      * (1 - THREE.MathUtils.smoothstep(time, take, take + .56));
    const turn = Math.atan2(-prop.position.x, -prop.position.z + z) * reach;
    const lateral = across.clone().applyAxisAngle(up, turn);
    orient(lateral);
    arms.forEach((move, i) => {
      const rest = neck.clone().addScaledVector(across, signs[i] * .197).add(v(0, -.34, -.22));
      const grip = prop.position.clone().addScaledVector(lateral, signs[i] * .102).add(v(0, -.039, -.035));
      move(rest.lerp(grip, reach), lateral);
    });
  };
}

function makePartner(root, contact, point, heel) {
  const isHeel = contact === 'heel';
  const x = isHeel ? .432 : 0;
  const z = isHeel ? -.74 : -.51;
  const hip = v(x, isHeel ? .34 : .26, z);
  const neck = v(x, isHeel ? .81 : .76, z + .07);
  jointSphere(root, 'Partner pelvis', .105, hip.toArray(), ghostBody).scale.set(1.12, .88, .92);
  taperedSegment(root, 'Partner torso', .122, .102, ghostBody)(hip, neck);
  jointSphere(root, 'Partner chest cap', .118, neck.clone().lerp(hip, .12).toArray(), ghostBody).scale.set(1.12, .75, .90);
  taperedSegment(root, 'Partner neck', .042, .046, ghostLimb)(neck, neck.clone().add(v(0, .075, 0)));
  jointSphere(root, 'Partner head', .086, neck.clone().add(v(0, .122, .02)).toArray(), ghostLimb)
    .scale.set(.88, 1.16, .95);
  const hands = signs.map((s, i) => {
    const shoulder = neck.clone().add(v(s * .154, -.075, .026));
    const hipJoint = hip.clone().add(v(s * .078, 0, 0));
    const knee = hip.clone().add(v(s * .142, isHeel ? -.20 : -.11, .23));
    const ankle = hip.clone().add(v(s * .145, -hip.y + .058, isHeel ? -.15 : .36));
    jointSphere(root, 'Partner shoulder', .052, shoulder.toArray(), ghostJoint);
    jointSphere(root, 'Partner hip', .062, hipJoint.toArray(), ghostJoint);
    taperedSegment(root, 'Partner thigh', .052, .064, ghostBody)(hipJoint, knee);
    jointSphere(root, 'Partner knee', .049, knee.toArray(), ghostJoint);
    taperedSegment(root, 'Partner calf', .036, .048, ghostLimb)(knee, ankle);
    jointSphere(root, 'Partner ankle', .036, ankle.toArray(), ghostJoint);
    const foot = jointSphere(root, 'Partner foot', .042, ankle.clone().add(v(0, -.02, .045)).toArray(), ghostJoint);
    foot.scale.set(.88, .72, 1.95);
    const upper = taperedSegment(root, 'Partner upper arm', .035, .042, ghostBody);
    const elbowJoint = jointSphere(root, 'Partner elbow', .037, [0, 0, 0], ghostJoint);
    const lower = taperedSegment(root, 'Partner forearm', .028, .035, ghostLimb);
    const hand = jointSphere(root, 'Partner hand', .038, [0, 0, 0], ghostLimb);
    return () => {
      const target = isHeel ? (i ? heel('L') : knee.clone().add(v(0, .081, 0)))
        : point('Forearm' + sides[i]).add(v(s * .017, .016, -.057));
      const elbow = shoulder.clone().lerp(target, .48).add(v(s * .11, -.15, -.035));
      upper(shoulder, elbow);
      elbowJoint.position.copy(elbow);
      lower(elbow, target);
      hand.position.copy(target);
    };
  });
  return () => hands.forEach((update) => update());
}

export function createFinalApparatusFixture(entry, scene, _bar) {
  const config = entry.finalApparatusFixture;
  const root = new THREE.Group();
  root.name = entry.name + ' equipment';
  const updates = [];
  const joints = new Map();
  function bone(name) {
    if (!joints.has(name)) joints.set(name, scene.getObjectByName(name));
    return joints.get(name);
  }
  const point = (name) => bone(name).getWorldPosition(v());
  const local = (name, x, y, z) => bone(name).localToWorld(v(x, y, z));
  const hand = (i) => local('Hand' + sides[i], ...config.gripOffsets[i]);
  const foot = (side) => local('Foot' + side, 0, -.034, .092);
  const heel = (side) => local('Foot' + side, 0, -.047, -.040);
  const animated = config.animated && animatedProp(root, config.animated);
  if (animated) updates.push(propSampler(animated, entry.propClip));
  const secondAnimated = entry.secondPropClip && place(root, 'Second rolling EZ bar', createEzCurlBar(), [0, 0, 0]);
  if (secondAnimated) updates.push(propSampler(secondAnimated, entry.secondPropClip));

  switch (config.kind) {
    case 'chair':
      seat(root);
      break;
    case 'pull-up': {
      root.add(createPullUpBar());
      if (config.step) stage(root, 'Foot support step', .488, -.03, .56);
      if (config.band) {
        const cables = signs.map(() => segment(root, 'Assistance band', .010, teal, true));
        const loop = mesh(root, 'Band knee loop', new THREE.TorusGeometry(.076, .009, 10, 24), [0, 0, 0], teal);
        loop.rotation.x = Math.PI / 2;
        updates.push(() => {
          loop.position.copy(point('ShinL')).add(v(0, -.06, -.019));
          cables.forEach((link, i) => link(v(signs[i] * .019, 2.30, 0),
            loop.position.clone().add(v(signs[i] * .072, 0, 0))));
        });
      }
      if (config.weight) {
        const belt = mesh(root, 'Dip belt', new THREE.TorusGeometry(.155, .025, 12, 40), [0, 0, 0], pad);
        belt.scale.y = .78;
        belt.rotation.x = Math.PI / 2;
        const plate = cylinder(root, 'Hanging weight plate', .128, .044, [0, 0, 0], gripMaterial, 'Z');
        const lines = signs.map(() => segment(root, 'Dip belt chain', .005, steel));
        updates.push(() => {
          belt.position.copy(local('Pelvis', 0, .050, 0));
          plate.position.copy(belt.position).add(v(0, -.306, .183));
          lines.forEach((line, i) => line(belt.position.clone().add(v(signs[i] * .112, -.011, .105)), plate.position));
        });
      }
      break;
    }
    case 'donkey': {
      stage(root, 'Forefoot block', .17, -.08, .272);
      for (const s of signs) {
        box(root, 'Side base', [.07, .06, 1.31], [s * .39, .03, .17]);
        rod(root, 'Handle post', .024, [s * .425, .06, .459], [s * .425, .86, .459]);
        cylinder(root, 'Side handle', .023, .22, [s * .315, .86, .459], gripMaterial, 'X');
      }
      // Offset weight tower to the far side (-X) so the athlete's face and torso centerline stay unobstructed.
      const tx = -.46;
      const tz = .66;
      const ty = 1.40;
      box(root, 'Weight tower base', [.28, .05, .32], [tx, .025, tz], gripMaterial);
      for (const dx of [-.10, .10]) {
        box(root, 'Pulley mast', [.036, ty, .042], [tx + dx, ty / 2, tz]);
      }
      for (let i = 0; i < 6; i++) {
        box(root, 'Weight stack', [.18, .034, .16], [tx, .10 + i * .042, tz], pad);
      }
      box(root, 'Tower crosshead', [.26, .05, .09], [tx, ty, tz]);
      rod(root, 'Cantilever pivot arm', .028, [tx, ty - .02, tz], [0, ty - .02, tz]);
      cylinder(root, 'Lever pivot hub', .042, .085, [0, ty - .02, tz], pad);
      cylinder(root, 'Stack pulley', .040, .024, [tx, ty - .06, tz], gripMaterial, 'Z');
      cylinder(root, 'Pivot pulley', .040, .024, [0, ty - .06, tz], gripMaterial, 'Z');
      rod(root, 'Overhead drive cable', .005, [tx, .34, tz], [tx, ty - .06, tz], gripMaterial);
      rod(root, 'Overhead drive cable', .005, [tx, ty - .06, tz], [0, ty - .06, tz], gripMaterial);
      const lever = segment(root, 'Padded lever arm', .030, steel);
      const hanger = segment(root, 'Pad hanger', .026, steel);
      updates.push(() => {
        const mount = animated.position.clone().add(v(0, .075, 0));
        const elbow = mount.clone().add(v(0, .225, 0));
        lever(v(0, ty - .02, tz), elbow);
        hanger(elbow, mount);
      });
      break;
    }
    case 'back-extension':
      for (const s of signs) {
        box(root, 'Upper thigh pad', [.218, .090, .229], [s * .116, .637, -.077], pad).rotation.x = -.65;
        rod(root, 'Inclined bench rail', .029, [s * .119, .341, -.71], [s * .119, .592, -.059]);
        rod(root, 'Bench upright', .039, [s * .119, .040, -.22], [s * .119, .581, -.12]);
        rod(root, 'Roller bracket', .018, [s * .119, .341, -.71], [s * .225, .341, -.685]);
        rod(root, 'Roller bracket', .018, [s * .225, .341, -.685], [s * .225, .683, -.685]);
      }
      box(root, 'Bench base', [.50, .060, .87], [0, .037, -.32]);
      cylinder(root, 'Ankle roller', .060, .45, [0, .683, -.685], pad);
      box(root, 'Footplate', [.40, .052, .242], [0, .429, -.667], pad).rotation.x = .81;
      break;
    case 'belt-stretch': {
      const loop = mesh(root, 'Foot belt loop', new THREE.TorusGeometry(.053, .007, 8, 28), [0, 0, 0], webbing);
      const tails = signs.map(() => segment(root, 'Stretch belt', .009, webbing, true));
      updates.push(() => {
        loop.position.copy(foot('L'));
        loop.quaternion.copy(bone('FootL').getWorldQuaternion(new THREE.Quaternion()));
        tails.forEach((tail, i) => tail(loop.position.clone().add(v(signs[i] * .046, .02, 0).applyQuaternion(loop.quaternion)), hand(i)));
      });
      break;
    }
    case 'suspension': {
      const topY = config.rings ? Math.max(config.anchors[0][1], 3.16) : config.anchors[0][1];
      const maxAnchorX = Math.max(...config.anchors.map(([ax]) => Math.abs(ax)));
      const rackHalfW = Math.max(.56, maxAnchorX + .24);
      rack(root, rackHalfW, topY + .019, config.anchors[0][2]);
      for (const [i, rawAnchor] of config.anchors.entries()) {
        const anchor = [rawAnchor[0], topY, rawAnchor[2]];
        const end = config.endpoint === 'hands' ? () => hand(i) : () => foot(config.endpoint === 'footR' ? 'R' : sides[i]);
        const link = segment(root, config.rings ? 'Ring strap' : 'Suspension strap', .013, webbing, true);
        const top = v(...anchor);
        cylinder(root, 'Anchor collar', .034, .036, anchor, gripMaterial);
        const loop = config.rings || config.endpoint !== 'hands';
        const radius = config.rings ? .105 : .056;
        const handle = loop
          ? mesh(root, config.rings ? 'Gymnastic ring' : 'Foot cradle', new THREE.TorusGeometry(radius, config.rings ? .012 : .008, 10, 36),
            [0, 0, 0], config.rings ? ropeMaterial : gripMaterial)
          : cylinder(root, 'Suspension handle', .020, .115, [0, 0, 0], gripMaterial, config.axis);
        const risers = loop ? [] : [-1, 1].map(() => segment(root, 'Handle riser', .008, webbing, true));
        updates.push(() => {
          const contact = end();
          const away = top.clone().sub(contact).normalize();
          if (loop) {
            handle.position.copy(contact).addScaledVector(away, radius);
            if (config.ringGripAxes) {
              const tangent = v(...config.ringGripAxes[i]).transformDirection(bone('Hand' + sides[i]).matrixWorld);
              tangent.addScaledVector(away, -tangent.dot(away)).normalize();
              handle.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, away, tangent.clone().cross(away)));
            } else {
              handle.quaternion.setFromUnitVectors(up, away);
              if (config.rings) handle.rotateY(Math.PI / 2);
            }
            link(top, contact.clone().addScaledVector(away, 2 * radius));
          } else {
            handle.position.copy(contact);
            const knot = contact.clone().addScaledVector(away, .105);
            risers.forEach((riser, j) => {
              riser(knot, contact.clone().add(config.axis === 'Z' ? v(0, 0, signs[j] * .051) : v(signs[j] * .051, 0, 0)));
            });
            link(top, knot);
          }
        });
      }
      break;
    }
    case 'rope': {
      const [x, y, z] = config.anchor;
      rack(root, .77, y + .019, z);
      cylinder(root, 'Rope anchor collar', .039, .095, [x, y, z], gripMaterial);
      const rope = segment(root, 'Climbing rope', .019, ropeMaterial);
      if (config.bridge) {
        stage(root, 'Stable box', .331, .30, .39);
        updates.push(() => rope(v(x, y, z), animated.position));
      } else {
        const wrap = ['Rope above the ankle', 'Rope around the ankle', 'Rope through the foot lock', 'Free rope tail']
          .map((name) => segment(root, name, .019, ropeMaterial));
        updates.push(() => {
          const ankle = point('FootL');
          const lock = THREE.MathUtils.smoothstep(.137 - ankle.x, .012, .080);
          const knots = [[x, y, z], [x, Math.max(.04, ankle.y + .19), z], [.099 * lock, ankle.y + .075, z + .027 * lock],
            [.068 * lock, ankle.y + .012, z + .111 * lock], [0, Math.max(.04, ankle.y - .035), z + .082 * lock], [0, .027, z]]
            .map(([x, y, z]) => v(x, y, z));
          rope(knots[0], knots[1]);
          wrap.forEach((link, i) => link(knots[i + 1], knots[i + 2]));
        });
      }
      break;
    }
    case 'captains-chair':
      box(root, 'Back support', [.33, .42, .072], [0, 1.175, -.174], pad);
      for (const s of signs) {
        const x = s * .254;
        box(root, 'Forearm pad', [.135, .076, .373], [x, 1.27, .102], pad);
        box(root, 'Back upright', [.061, 1.37, .061], [x, .706, -.144]);
        box(root, 'Station foot', [.068, .045, .71], [x, .024, .05]);
        rod(root, 'Arm support rail', .023, [x, 1.245, -.146], [x, 1.245, .314]);
        cylinder(root, 'Vertical hand grip', .022, .174, [x, 1.341, .314], gripMaterial, 'Y');
      }
      break;
    case 'seated-band': {
      place(root, 'Flat bench', createFlatBench(), [0, 0, -.045], Math.PI / 2);
      stage(root, 'Low band anchor', .10, 1.235, .16);
      for (const [i, s] of signs.entries()) {
        const anchor = v(s * .122, .089, 1.18);
        const strap = mesh(root, 'Ankle cuff', new THREE.TorusGeometry(.053, .008, 10, 24), [0, 0, 0], pad);
        strap.rotation.x = Math.PI / 2;
        const band = segment(root, 'Ankle resistance band', .011, teal, true);
        updates.push(() => {
          strap.position.copy(local('Foot' + sides[i], 0, .022, -.007));
          band(anchor, strap.position.clone().add(v(0, 0, .044)));
        });
      }
      break;
    }
    case 'quad-bench':
      place(root, 'Rear-foot bench', createFlatBench(), [0, 0, -.73], Math.PI / 2);
      break;
    case 'bench-dip':
      place(root, 'Hand support bench', createFlatBench(), [0, 0, -.264], Math.PI / 2);
      place(root, 'Heel support bench', createFlatBench(), [0, 0, .825], Math.PI / 2);
      break;
    case 'decline-band':
      root.add(createDeclineBench());
      for (const [i, s] of signs.entries()) {
        const anchor = v(s * .17, .11, -.58);
        const band = segment(root, 'Sit-up resistance band', .010, teal, true);
        const handle = cylinder(root, 'Band grip', .017, .107, [0, 0, 0], gripMaterial, 'X');
        updates.push(() => {
          const seat = hand(i);
          handle.position.copy(seat);
          handle.quaternion.copy(bone('Hand' + sides[i]).getWorldQuaternion(new THREE.Quaternion()));
          band(anchor, seat);
        });
      }
      break;
    case 'wrist-cable': {
      place(root, 'Cable curl bench', createFlatBench(), [0, 0, -.042]);
      const [x, y, z] = config.anchor;
      box(root, 'Low-pulley steel frame', [.42, 1.49, .29], [x, .764, z + .198]);
      box(root, 'Cable tower base', [.58, .071, .61], [x, .037, z + .115]);
      box(root, 'Pulley slot', [.08, 1.10, .023], [x, .721, z + .044], gripMaterial);
      cylinder(root, 'Low pulley', .060, .048, [x, y, z], pad);
      const cable = segment(root, 'Wrist curl cable', .004, steel);
      updates.push(() => cable(v(x, y, z), animated.position.clone().add(v(0, -.037, 0))));
      break;
    }
    case 'smith': {
      root.add(createInclineBench());
      const smith = createMachineGuidedFixture({ machineGuidedFixture: { kind: 'smith', z: config.z } }, scene, animated);
      root.add(smith.root);
      updates.push(smith.update);
      break;
    }
    case 'partner':
      updates.push(makePartner(root, config.contact, point, heel));
      break;
  }

  return { root, ...(animated && { animated }), ...(secondAnimated && { secondAnimated }), update(time) {
    for (const update of updates) update(time);
  } };
}
