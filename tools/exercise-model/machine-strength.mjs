import { createAuthor, cues, lerp, pitch, q, rep, sides, up, v, yaw } from './barbell-standing-more.mjs';

export const groupLabel = 'Machine strength';
const chest = ['Chest'];
const back = ['Upper back'];
const arms = ['Shoulders', 'Triceps'];
const calves = ['Calves'];
const hamstrings = ['Hamstrings'];
const quadriceps = ['Quadriceps'];
const posterior = ['Glutes', 'Hamstrings'];
const biceps = ['Biceps'];
const shoulders = ['Shoulders'];

const metadata = {
  Ab_Crunch_Machine: ['Ab Crunch Machine', ['Core'], []],
  Butterfly: ['Butterfly', chest, []],
  Calf_Press: ['Calf Press', calves, []],
  Calf_Press_On_The_Leg_Press_Machine: ['Calf Press On The Leg Press Machine', calves, []],
  Dip_Machine: ['Dip Machine', ['Triceps'], ['Chest', 'Shoulders']],
  Leg_Extensions: ['Leg Extensions', quadriceps, []],
  Leg_Press: ['Leg Press', quadriceps, ['Calves', ...posterior]],
  Leverage_Chest_Press: ['Leverage Chest Press', chest, arms],
  Leverage_Deadlift: ['Leverage Deadlift', quadriceps, posterior],
  Leverage_Decline_Chest_Press: ['Leverage Decline Chest Press', chest, arms],
  Leverage_High_Row: ['Leverage High Row', back, []],
  Leverage_Incline_Chest_Press: ['Leverage Incline Chest Press', chest, arms],
  Leverage_Iso_Row: ['Leverage Iso Row', back, biceps],
  Leverage_Shoulder_Press: ['Leverage Shoulder Press', shoulders, ['Triceps']],
  Leverage_Shrug: ['Leverage Shrug', back, ['Forearms']],
  Lying_Leg_Curls: ['Lying Leg Curls', hamstrings, []],
  'Lying_T-Bar_Row': ['Lying T-Bar Row', back, biceps],
  Machine_Bench_Press: ['Machine Bench Press', chest, arms],
  Machine_Bicep_Curl: ['Machine Bicep Curl', biceps, []],
  Machine_Preacher_Curls: ['Machine Preacher Curls', biceps, []],
  Machine_Shoulder_Military_Press: ['Machine Shoulder (Military) Press', shoulders, ['Triceps']],
  Machine_Triceps_Extension: ['Machine Triceps Extension', ['Triceps'], []],
  Narrow_Stance_Leg_Press: ['Narrow Stance Leg Press', quadriceps, ['Calves', ...posterior]],
  Reverse_Hyperextension: ['Reverse Hyperextension', hamstrings, ['Calves', 'Glutes']],
  Reverse_Machine_Flyes: ['Reverse Machine Flyes', shoulders, []],
  Seated_Calf_Raise: ['Seated Calf Raise', calves, []],
  Seated_Leg_Curl: ['Seated Leg Curl', hamstrings, []],
  'Single-Leg_Leg_Extension': ['Single-Leg Leg Extension', quadriceps, []],
  Standing_Leg_Curl: ['Standing Leg Curl', hamstrings, []],
  Thigh_Abductor: ['Thigh Abductor', ['Glutes'], []],
  Thigh_Adductor: ['Thigh Adductor', ['Adductors'], posterior],
};

const box = (name, size, at, material = 'steel', angle = 0, follow, lifted = false) =>
  ({ name, size, at, material, angle, follow, ...(lifted && { lifted: true }) });
const beam = (name, from, to, width = .052, material = 'steel') => ({ name, size: [width, width], from, to, material });
const roller = (name, from, to, radius, material = 'pad') => ({ name, radius, from, to, material });
const pad = (name, size, at, angle = 0, follow) => box(name, size, at, 'pad', angle, follow);
const boneAt = (bone, ...offset) => ({ bone, offset });
const handleAt = (side, x = 0) => ({ bone: 'Hand' + side, offset: [x, 0, 0], grip: true });
const between = (from, to, fraction, shift = [0, 0, 0]) => ({ from, to, fraction, shift });
const translated = (at, shift) => ({ at, shift });
const lifted = (at) => ({ lifted: at });
const cable = (from, to) => roller('Drive cable', from, to, .0055, 'cable');
const pulley = (x, y, z, axis = 'X') => {
  const half = axis === 'Z' ? [0, 0, .012] : [.012, 0, 0];
  const pinHalf = axis === 'Z' ? [0, 0, .022] : [.022, 0, 0];
  return [
    roller('Pulley wheel', [x - half[0], y, z - half[2]], [x + half[0], y, z + half[2]], .044, 'pulley'),
    roller('Pulley hub', [x - pinHalf[0], y, z - pinHalf[2]], [x + pinHalf[0], y, z + pinHalf[2]], .012, 'pin'),
  ];
};
const leverPlates = (pivot, mount, s, radius, fraction = .35) => [
  roller('Plate horn',
    between(pivot, mount, fraction, [s * .02, 0, 0]),
    between(pivot, mount, fraction, [s * .21, 0, 0]), .017, 'chrome'),
  roller('Leverage plates',
    between(pivot, mount, fraction, [s * .07, 0, 0]),
    between(pivot, mount, fraction, [s * .185, 0, 0]), radius, 'weight'),
];
const gripPart = (side, radius = .017) => roller('Hand grip ' + side, handleAt(side, -.068), handleAt(side, .068), radius);
const base = (width, rear, front) => [
  ...[-1, 1].map((side) => box('Base rail', [.069, .052, front - rear], [side * (width - .069) / 2, .026, (front + rear) / 2])),
  ...[rear + .048, front - .048].map((z) => box('Base crossmember', [width, .041, .085], [0, .0205, z])),
  box('Base spine', [.083, .037, front - rear], [0, .0185, (front + rear) / 2]),
];
const pedestal = (x, z, y, name = 'Frame upright', w = .075) => box(name, [w, y, w], [x, y / 2, z]);
const axle = (x, y, z) => roller('Pivot hub', [x - .035, y, z], [x + .035, y, z], .054, 'pin');
const stack = (x, z, y = 1.20, route = null) => {
  const parts = [
    box('Weight guide', [.036, y, .042], [x - .118, y / 2, z]),
    box('Weight guide', [.036, y, .042], [x + .118, y / 2, z]),
    roller('Stack guide rod', [x - .062, .04, z], [x - .062, y, z], .009, 'chrome'),
    roller('Stack guide rod', [x + .062, .04, z], [x + .062, y, z], .009, 'chrome'),
    ...Array.from({ length: 6 }, (_, i) =>
      box('Weight plate', [.205, .034, .155], [x, .095 + i * .042, z], 'weight', 0, undefined, i >= 2)),
    box('Selector pin', [.022, .016, .075], [x, .095 + 2 * .042, z + .095], 'pin', 0, undefined, true),
    box('Selector stem', [.024, .18, .024], [x, .32, z], 'chrome', 0, undefined, true),
    box('Stack crossmember', [.30, .052, .095], [x, y, z]),
    ...pulley(x, y - .045, z, 'Z'),
    cable(lifted([x, .40, z]), [x, y - .045, z]),
  ];
  if (route) {
    const { over, drop, lowPulley } = route;
    const boomY = y;
    const pulleyY = y - .045;
    if (over) {
      const [ox, oz] = over;
      parts.push(
        beam('Cable boom', [x, boomY, z], [ox, boomY, oz], .040),
        ...pulley(ox, pulleyY, oz, 'X'),
        cable([x, pulleyY, z], [ox, pulleyY, oz]),
      );
      if (lowPulley) {
        const [lx, ly, lz] = lowPulley;
        parts.push(
          ...pulley(lx, ly, lz, 'X'),
          cable([ox, pulleyY, oz], [lx, ly, lz]),
          cable([lx, ly, lz], drop),
        );
      } else {
        parts.push(cable([ox, pulleyY, oz], drop));
      }
    } else if (lowPulley) {
      const [lx, ly, lz] = lowPulley;
      parts.push(
        ...pulley(lx, ly, lz, 'Z'),
        cable([x, pulleyY, z], [lx, ly, lz]),
        cable([lx, ly, lz], drop),
      );
    } else if (drop) {
      parts.push(cable([x, pulleyY, z], drop));
    }
  }
  return parts;
};
const seat = (y, z, depth = .40) => [
  pad('Seat pad', [.36, .073, depth], [0, y, z]),
  pedestal(0, z, y, 'Seat support'),
];
function backrest(hip, angle = 0) {
  const [x, y, z] = v(0, .27, -.113).applyQuaternion(pitch(angle)).add(v(...hip));
  return [
    pad('Backrest', [.34, .50, .078], [x, y, z], angle),
    beam('Backrest brace', [0, .05, z - .21], [0, y, z - .03], .077),
  ];
}
const restingHands = (x, y, z) => sides.flatMap(([side, s]) => [
  pedestal(s * x, z, y, 'Grab rail mount'),
  gripPart(side),
]);
const acrossBone = (name, joint, radius, halfWidth, y, z) => roller(name,
  boneAt(joint, -halfWidth, y, z), boneAt(joint, halfWidth, y, z), radius);
const polar = (length, angle) => v(0, -length * Math.cos(angle), length * Math.sin(angle));
const returning = ['Return slowly', 'Keep tension on the machine as you return to the starting position.'];

export function createEntries(asset, helpers) {
  const { entries, add, bone, point, torso, world, stance, leg, arm, grip, armLength } =
    createAuthor(asset, helpers, metadata);
  const thighLength = bone('ShinL').position.length();
  const shinLength = bone('FootL').position.length();
  const upperArmLength = bone('ForearmL').position.length();
  const forearmLength = bone('HandL').position.length();
  const phase = (lift, peak, lower) => [[0, 'Setup'], [.25, lift], [1.4, peak], [1.85, lower], [3.35, 'Reset']];

  const seats = new Map(sides.map(([side, sign]) => [side, helpers.dumbbellGripTransform(sign)]));
  function pointRef(ref) {
    if (Array.isArray(ref)) return ref;
    if (ref?.lifted) return { lifted: pointRef(ref.lifted) };
    if (ref?.from) return { ...ref, from: pointRef(ref.from), to: pointRef(ref.to) };
    if (ref?.at) return { ...ref, at: pointRef(ref.at) };
    if (!ref?.grip) return ref;
    const { position, quaternion } = seats.get(ref.bone.at(-1));
    return boneAt(ref.bone, ...v(...ref.offset).applyQuaternion(quaternion).add(position));
  }

  function exercise(id, parts, setup, work, pose, phases = up) {
    const hasLift = parts.some((part) => part.lifted);
    add(id, phases, cues(phases, setup, work, returning), (t) => { pose(rep(phases, t)); },
      { equipment: '', machineStrengthFixture: {
        name: metadata[id][0] + ' station',
        ...(hasLift && { stackLift: { phases, travel: .16 } }),
        parts: parts.map((part) => part.from
          ? { ...part, from: pointRef(part.from), to: pointRef(part.to) }
          : (part.at ? { ...part, at: pointRef(part.at) } : part)),
      } });
  }

  function take(side, center, axis, direction, pole) {
    const { hand, offset } = grip(side, axis, direction);
    arm(side, center.clone().sub(offset), pole, hand);
  }

  function takeAligned(side, center, axis, direction, pole) {
    for (let pass = 0; pass < 4; pass++) {
      take(side, center, axis, direction, pole);
      direction = point('Hand' + side).sub(point('Forearm' + side));
    }
  }

  function rails(x, y, z) {
    for (const [side, s] of sides) {
      takeAligned(side, v(s * x, y, z), v(-1, 0, 0), v(0, -1, -.16), v(s * .35, -1, -.3));
    }
  }

  // A fixed upper segment and an angular lower segment keep the knee over the machine axle.
  function kneeMotion(side, upper, lower, orientation) {
    const hip = point('Thigh' + side);
    const knee = hip.clone().add(upper);
    const ankle = knee.clone().add(lower);
    const axis = ankle.clone().sub(hip).normalize();
    const pole = upper.clone().addScaledVector(axis, -upper.dot(axis));
    leg(side, ankle, orientation, pole);
  }

  const sit = (hip, tilt = 0, width = .17, feet = .36) => {
    torso(v(...hip), pitch(tilt));
    stance(width, feet, .12);
  };

  // The common pivot is equidistant from both endpoints of the lever's travel.
  function leverArc(start, finish, sweep) {
    const middle = start.clone().lerp(finish, .5);
    const chord = finish.clone().sub(start);
    const pivot = middle.add(v(0, -chord.z, chord.y).multiplyScalar(.5 / Math.tan(sweep / 2)));
    return { pivot, at: (a) => start.clone().sub(pivot).applyQuaternion(pitch(sweep * a)).add(pivot) };
  }

  for (const [id, tilt, from, to, sweep, width, style] of [
    ['Leverage_Chest_Press', -.14, [1.04, .193], [1.02, .461], .53, .294, 'lever'],
    ['Leverage_Incline_Chest_Press', -.38, [1.11, .047], [1.416, .180], .52, .275, 'lever'],
    ['Leverage_Decline_Chest_Press', .035, [1.06, .210], [.855, .500], .59, .295, 'lever'],
    ['Machine_Bench_Press', -.10, [1.04, .19], [1.04, .465], .53, .30, 'stack'],
    ['Leverage_Shoulder_Press', -.13, [1.24, .025], [1.629, -.089], .58, .305, 'lever'],
    ['Machine_Shoulder_Military_Press', -.025, [1.23, .055], [1.619, -.045], .58, .344, 'stack'],
  ]) {
    const overhead = id.includes('Shoulder');
    const incline = id.includes('Incline');
    const decline = id.includes('Decline');
    const bench = style === 'bench';
    const verticalGrip = style === 'lever' && !overhead && !incline;
    const hip = [0, bench ? .53 : .555, bench ? .20 : -.07];
    const arc = leverArc(v(0, ...from), v(0, ...to), sweep);
    const { y: pivotY, z: pivotZ } = arc.pivot;
    const outboard = style === 'lever' ? (incline || overhead ? .165 : .125) : .10;
    const leftX = width + outboard;
    const leftPivot = [leftX, pivotY, pivotZ];
    const leftMount = translated(handleAt('L'), [outboard, 0, 0]);
    const parts = [
      ...base(.94, Math.min(pivotZ - .12, bench ? -1.10 : -.68), .64),
      ...seat(.46, hip[2], bench ? .44 : .39), ...backrest(hip, tilt),
      ...(style === 'stack' ? stack(.62, -.35, Math.max(1.42, pivotY + .18), {
        over: [leftX, pivotZ],
        drop: between(leftPivot, leftMount, .30),
      }) : []),
    ];
    for (const [side, s] of sides) {
      const x = s * (width + outboard);
      const pivot = [x, pivotY, pivotZ];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(x, pivotZ, pivotY), axle(...pivot), gripPart(side),
        beam('Press lever', pivot, mount, .047),
        roller('Grip mount', handleAt(side), mount, .017, 'steel'));
      if (style === 'lever') parts.push(...leverPlates(pivot, mount, s, .105));
    }

    exercise(id, parts,
      [bench ? 'Lie back under the handles' : 'Set your back against the pad',
        overhead ? 'Start with the handles at shoulder height and keep your ribs down.'
          : 'Plant your feet and start with the handles beside your chest.'],
      [overhead ? 'Press overhead' : incline ? 'Press up and away' : decline ? 'Press down and away' : 'Press away from your chest',
        'Extend the elbows without locking them or lifting away from the support.'], (a) => {
        sit(hip, tilt, bench ? .21 : .176, bench ? .45 : .34);
        for (const [side, s] of sides) {
          const center = arc.at(a).add(v(s * width, 0, 0));
          const shaft = verticalGrip ? v(0, s, s * .18).normalize() : v(-1, 0, 0);
          const direction = overhead ? v(0, lerp(.83, .99, a), lerp(.55, .13, a))
            : v(0, bench ? .97 : incline ? .72 : decline ? -.22 : .10, bench ? .25 : incline ? .69 : .97);
          takeAligned(side, center, shaft, direction,
            overhead ? v(s * .65, -1, .08) : v(s * .73, -.52, -.19));
        }
      }, phase('Press', 'Arms extended', 'Lower'));
  }

  for (const reverse of [false, true]) {
    const id = reverse ? 'Reverse_Machine_Flyes' : 'Butterfly';
    const hip = [0, .55, -.06];
    const tilt = reverse ? .12 : -.035;
    sit(hip, tilt, .18, .36);
    const shoulderL = point('ArmL');
    const pivotY = reverse ? 1.41 : 1.46;
    const parts = [...base(.79, -.60, .56), ...seat(.45, -.06),
      ...stack(.55, -.42, pivotY + .12, {
        over: [shoulderL.x, shoulderL.z],
        drop: [shoulderL.x, pivotY, shoulderL.z],
      }),
      ...(reverse ? [
        pad('Chest pad', [.27, .32, .073], [0, .955, .138], .06),
        pedestal(0, .15, .94, 'Chest pad support'),
      ] : backrest(hip))];
    for (const [side, s] of sides) {
      const shoulder = point('Arm' + side);
      const x = shoulder.x;
      const y = pivotY;
      const z = shoulder.z;
      const pivot = [x, y, z];
      parts.push(pedestal(s * .64, -.42, y + .10),
        beam('Overhead pivot mount', [s * .64, y + .10, -.42], [x, y + .10, z]),
        roller('Fly pivot', pivot, [x, y + .10, z], .047, 'pin'));
      const { offset } = grip(side, v(0, s, 0), v(0, 0, 1));
      const gripTop = handleAt(side, s * .068);
      const overhead = translated(gripTop, [0, y - shoulder.y - offset.y - .068, 0]);
      parts.push(gripPart(side, .0145),
        beam('Fly lever', pivot, overhead, .043), beam('Grip mount', overhead, gripTop, .037));
    }
    exercise(id, parts,
      [reverse ? 'Face the chest pad' : 'Set your back against the pad', 'Take the handles with a soft bend in both elbows.'],
      [reverse ? 'Sweep the handles out' : 'Bring the handles together',
        reverse ? 'Lead with the elbows and keep your chest against the pad.' : 'Keep your shoulders down as you bring your upper arms together.'],
      (a) => {
        sit(hip, tilt, .18, .36);
        const angle = reverse ? lerp(0, 1.59, a) : lerp(1.28, -.13, a);
        for (const [side, s] of sides) {
          if (reverse) {
            // Rotate the same slightly bent arm around the shoulder on
            // both sides so the fly levers keep a constant radius.
            const reach = v(s * Math.sin(angle), 0, Math.cos(angle));
            const wrist = point('Arm' + side).addScaledVector(reach, armLength - .009);
            const { hand } = grip(side, v(0, s, 0), reach);
            arm(side, wrist, v(s * Math.cos(angle), -.25, -Math.sin(angle)), hand);
          } else {
            const upper = v(0, 0, 1).applyQuaternion(yaw(s * (angle + .35)));
            const lower = v(0, 0, 1).applyQuaternion(yaw(s * (angle - .35)));
            const wrist = point('Arm' + side).addScaledVector(upper, upperArmLength).addScaledVector(lower, forearmLength);
            const { hand } = grip(side, v(0, s, 0), lower);
            arm(side, wrist, upper, hand, true);
          }
        }
      }, phase(reverse ? 'Open' : 'Close', reverse ? 'Arms out' : 'Handles together', 'Return'));
  }

  for (const [id, high] of [['Leverage_High_Row', true], ['Leverage_Iso_Row', false]]) {
    const hip = [0, .54, -.19];
    const width = high ? .291 : .236;
    const outboard = .20;
    const arc = high
      ? leverArc(v(0, 1.393, .384), v(0, .994, .159), .82)
      : leverArc(v(0, 1.02, .530), v(0, .924, .239), -1.00);
    const { y: pivotY, z: pivotZ } = arc.pivot;
    const parts = [...base(.94, -.64, .76), ...seat(.448, -.18),
      pad('Chest support', [.28, .31, .071], [0, .91, .072], .18),
      pedestal(0, .145, .92, 'Chest pad mount')];
    for (const [side, s] of sides) {
      const x = s * (width + outboard);
      const pivot = [x, pivotY, pivotZ];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(x, pivotZ, pivotY), axle(...pivot), ...leverPlates(pivot, mount, s, .105),
        beam('Independent row lever', pivot, mount, .049),
        roller('Grip mount', handleAt(side), mount, .017, 'steel'), gripPart(side));
    }
    exercise(id, parts,
      ['Brace against the chest support', high ? 'Reach up for both handles.' : 'Take both handles with your arms reaching forward.'],
      [high ? 'Pull down and back' : 'Row toward your lower ribs',
        'Let the elbows lead while your chest stays against the pad.'],
      (a) => {
        sit(hip, .24, .21, .32);
        for (const [side, s] of sides) {
          const center = arc.at(a).add(v(s * width, 0, 0));
          takeAligned(side, center, high ? v(-1, 0, 0) : v(0, s, 0),
            high ? v(0, lerp(.6, -.04, a), .85) : v(0, -.10, 1), v(s * .32, -1, -.52));
        }
      }, phase('Pull', 'Elbows back', 'Reach'));
  }

  {
    const hip = [0, .89, -.17];
    const arc = leverArc(v(0, .474, .432), v(0, .805, .392), -.32);
    const pivot = arc.pivot.toArray();
    const handle = between(handleAt('L'), handleAt('R'), .5);
    const plate = between(pivot, handle, .72);
    const parts = [...base(.86, -.70, .99),
      pad('Inclined chest pad', [.30, .065, .38], [0, .818, .225], -.35),
      beam('Inclined pad mount', [0, .05, -.16], [0, .775, .20], .09),
      ...sides.map(([, s]) => box('Foot platform', [.24, .075, .27], [s * .22, .077, -.53], 'pad', .11)),
      pedestal(0, pivot[2], pivot[1]), axle(...pivot),
      beam('T-bar lever', pivot, handle, .063),
      beam('T-handle crosspiece', handleAt('L'), handleAt('R'), .041),
      ...sides.map(([side]) => gripPart(side)),
      beam('Plate mount', plate, translated(plate, [0, -.10, 0]), .046),
      roller('Leverage plates', translated(plate, [-.10, -.10, 0]), translated(plate, [.10, -.10, 0]), .14, 'weight')];
    exercise('Lying_T-Bar_Row', parts, ['Lie chest-down on the inclined pad', 'Brace both feet on the platforms.'],
      ['Pull the T-handle toward the pad', 'Drive your elbows back while keeping your chest supported.'], (a) => {
        torso(v(...hip), pitch(1.215));
        for (const [side, s] of sides) {
          leg(side, v(s * .215, .183, -.52), pitch(.11), v(s * .12, 0, .95));
          const center = arc.at(a).add(v(s * .219, 0, 0));
          takeAligned(side, center, v(-1, 0, 0), v(0, -1, .12), v(s * .48, .15, -.91));
        }
      }, phase('Row', 'Handles at ribs', 'Lower'));
  }

  {
    const hip = [0, .565, -.10];
    const outboard = .448 - .315;
    const leftPivot = [.448, .67, -.29];
    const leftMount = translated(handleAt('L'), [outboard, 0, 0]);
    const parts = [...base(.86, -.56, .57), ...seat(.47, -.07), ...backrest(hip, .10),
      ...stack(.63, -.40, 1.24, {
        over: [.448, -.29],
        drop: between(leftPivot, leftMount, .36),
      })];
    for (const [side, s] of sides) {
      const pivot = [s * .448, .67, -.29];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot),
        beam('Dip lever', pivot, mount, .049),
        roller('Grip mount', handleAt(side), mount, .017, 'steel'), gripPart(side));
    }
    exercise('Dip_Machine', parts, ['Sit tall with the handles at your sides', 'Keep both feet planted and your shoulders down.'],
      ['Press the handles toward the floor', 'Straighten your elbows without leaning on the handles.'], (a) => {
        sit(hip, .10, .19, .38);
        for (const [side, s] of sides) {
          const center = polar(.40, lerp(1.91, 1.080, a)).add(v(s * .315, .67, -.29));
          takeAligned(side, center, v(-1, 0, 0), v(0, -.94, .31), v(s * .30, -.20, -1));
        }
      }, phase('Press down', 'Arms extended', 'Release'));
  }

  {
    const hip = [0, .555, -.075];
    const sampleChest = (a) => {
      torso(v(...hip), q(), pitch(.56 * a));
      world('Lumbar', pitch(.33 * a));
      world('Chest', pitch(.69 * a));
      return point('Chest').add(v(0, .245, .299).applyQuaternion(pitch(.69 * a)));
    };
    const arc = leverArc(sampleChest(0), sampleChest(1), .69);
    const pivotY = arc.pivot.y;
    const pivotZ = arc.pivot.z;
    const outboard = .45 - .259;
    const leftPivot = [.45, pivotY, pivotZ];
    const leftMount = translated(handleAt('L'), [outboard, 0, 0]);
    const parts = [...base(.99, -.53, .53), ...seat(.465, -.05), ...backrest(hip),
      ...stack(.58, -.39, 1.33, {
        over: [.45, pivotZ],
        drop: between(leftPivot, leftMount, .36),
      }),
      box('Foot plate', [.55, .055, .22], [0, .028, .31], 'pad')];
    for (const [side, s] of sides) {
      const pivot = [s * .45, pivotY, pivotZ];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot),
        beam('Crunch lever', pivot, mount),
        roller('Grip mount', handleAt(side), mount, .017, 'steel'), gripPart(side));
    }
    exercise('Ab_Crunch_Machine', parts, ['Sit back and grasp the shoulder-height handles', 'Keep your hips against the seat and brace your feet.'],
      ['Curl your ribs toward your pelvis', 'Move through your trunk and keep your arms in place relative to your chest.'], (a) => {
        torso(v(...hip), q(), pitch(.56 * a));
        world('Lumbar', pitch(.33 * a));
        world('Chest', pitch(.69 * a));
        world('Head', pitch(.69 * a));
        stance(.172, .31, .12, .055);
        for (const [side, s] of sides) {
          const center = arc.at(a).add(v(s * .259, 0, 0));
          takeAligned(side, center, v(-1, 0, 0), v(0, .48, .88).applyQuaternion(pitch(.69 * a)),
            v(s * .35, -1, .18));
        }
      }, phase('Curl forward', 'Ribs down', 'Uncurl'));
  }

  for (const [id, mode] of [
    ['Machine_Bicep_Curl', 'curl'], ['Machine_Preacher_Curls', 'preacher'],
  ]) {
    const preacher = mode === 'preacher';
    const hip = [0, preacher ? .55 : .565, -.12];
    const tilt = preacher ? .26 : .125;
    const upper = v(0, preacher ? -.59 : -.76, preacher ? .81 : .65).setLength(upperArmLength);
    const [start, finish] = preacher ? [1.17, 2.65] : [.80, 2.37];
    sit(hip, tilt, .18, .39);
    const elbowL = point('ArmL').add(upper.clone().add(v(.024, 0, 0)).setLength(upperArmLength));
    const pivotY = elbowL.y;
    const pivotZ = elbowL.z;
    const outboard = .33 - elbowL.x;
    const leftPivot = [.33, pivotY, pivotZ];
    const leftMount = translated(handleAt('L'), [outboard, 0, 0]);
    const parts = [...base(.79, -.51, .60), ...seat(.465, -.12),
      ...stack(.56, -.27, 1.18, {
        over: [.33, pivotZ],
        drop: between(leftPivot, leftMount, .38),
      }),
      pad('Upper arm pad', [preacher ? .49 : .42, .057, preacher ? .285 : .226],
        [0, preacher ? .830 : .874, preacher ? .120 : .114], preacher ? .425 : .78),
      pedestal(0, preacher ? .12 : .23, preacher ? .801 : .829, 'Arm pad support')];
    for (const [side, s] of sides) {
      const pivot = [s * .33, pivotY, pivotZ];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot), gripPart(side),
        beam('Elbow lever', pivot, mount),
        roller('Grip mount', handleAt(side), mount, .016, 'steel'));
    }
    exercise(id, parts,
      ['Rest your upper arms on the pad', 'Take an underhand grip and start with your elbows softly bent.'],
      ['Curl the handles up', 'Keep the elbows on the pad as the forearms rotate up.'],
      (a) => {
        sit(hip, tilt, .18, .39);
        for (const [side, s] of sides) {
          const upperSide = upper.clone().add(v(s * .024, 0, 0)).setLength(upperArmLength);
          const lower = polar(forearmLength, lerp(start, finish, a));
          const wrist = point('Arm' + side).add(upperSide).add(lower);
          const { hand } = grip(side, v(1, 0, 0), lower);
          arm(side, wrist, upperSide, hand);
        }
      }, phase('Curl', 'Elbows bent', 'Return'));
  }

  {
    const hip = [0, .555, -.12];
    const tilt = -.06;
    const upper = v(0, -.26, .965).setLength(upperArmLength);
    const start = 3.06;
    const finish = 1.44;
    sit(hip, tilt, .18, .38);
    const elbowL = point('ArmL').add(upper.clone().add(v(.022, 0, 0)).setLength(upperArmLength));
    const pivotY = elbowL.y;
    const pivotZ = elbowL.z;
    const outboard = .34 - elbowL.x;
    const leftPivot = [.34, pivotY, pivotZ];
    const leftMount = translated(handleAt('L'), [outboard, 0, 0]);
    const parts = [
      ...base(.84, -.56, .66), ...seat(.465, -.12), ...backrest(hip, tilt),
      ...stack(.58, -.34, 1.32, {
        over: [.34, pivotZ],
        drop: between(leftPivot, leftMount, .36),
      }),
      pad('Elbow support pad', [.48, .052, .145], [0, pivotY - .052, pivotZ - .015], .04),
      pedestal(0, pivotZ - .015, pivotY - .072, 'Arm pad support', .062),
    ];
    for (const [side, s] of sides) {
      const pivot = [s * .34, pivotY, pivotZ];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(pivot[0], pivot[2], pivot[1], 'Frame upright', .062), axle(...pivot), gripPart(side),
        beam('Triceps lever', pivot, mount, .045),
        roller('Grip mount', handleAt(side), mount, .016, 'steel'));
    }
    exercise('Machine_Triceps_Extension', parts,
      ['Sit upright and rest your elbows on the pad', 'Take an overhand grip with your elbows sharply bent.'],
      ['Extend your forearms forward and down', 'Keep your upper arms still on the pad and squeeze the triceps at extension.'],
      (a) => {
        sit(hip, tilt, .18, .38);
        for (const [side, s] of sides) {
          const upperSide = upper.clone().add(v(s * .022, 0, 0)).setLength(upperArmLength);
          const lower = polar(forearmLength, lerp(start, finish, a));
          const wrist = point('Arm' + side).add(upperSide).add(lower);
          const { hand } = grip(side, v(-1, 0, 0), lower);
          arm(side, wrist, upperSide, hand);
        }
      }, phase('Extend', 'Arms extended', 'Return'));
  }

  for (const [id, shrug] of [['Leverage_Deadlift', false], ['Leverage_Shrug', true]]) {
    const sampleDeadliftHand = (a) => {
      torso(v(0, lerp(.635, .88, a), lerp(-.23, -.015, a)),
        pitch(lerp(.69, .035, a)), pitch(lerp(.42, 0, a)));
      const shoulder = point('ArmL');
      const direction = v(.245, -.982, lerp(.17, .075, a)).normalize();
      const { offset } = grip('L', v(0, 0, 1), direction);
      return shoulder.addScaledVector(direction, armLength - .006).add(offset);
    };
    const deadliftArc = !shrug ? leverArc(
      v(0, sampleDeadliftHand(0).y, sampleDeadliftHand(0).z),
      v(0, sampleDeadliftHand(1).y, sampleDeadliftHand(1).z), -.42) : null;
    const pivotY = shrug ? .89 : deadliftArc.pivot.y;
    const pivotZ = shrug ? -.52 : deadliftArc.pivot.z;
    const handleX = .32;
    const outboard = .45 - handleX;
    const parts = [...base(.94, Math.min(-.59, pivotZ - .12), .66)];
    for (const [side, s] of sides) {
      const pivot = [s * .45, pivotY, pivotZ];
      const mount = translated(handleAt(side), [s * outboard, 0, 0]);
      parts.push(pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot),
        beam('Loaded lever', pivot, mount, .056),
        roller('Grip mount', handleAt(side), mount, .017, 'steel'),
        ...leverPlates(pivot, mount, s, shrug ? .125 : .115, .42), gripPart(side));
    }
    exercise(id, parts,
      [shrug ? 'Stand tall with a neutral grip' : 'Set your hips back between the handles',
        shrug ? 'Keep your arms straight and your neck relaxed.' : 'Bend your knees and brace with your spine neutral.'],
      [shrug ? 'Lift your shoulders straight up' : 'Drive through your feet',
        shrug ? 'Pause, then lower without rolling the shoulders.' : 'Extend your hips and knees together and finish standing tall.'], (a) => {
        torso(v(0, shrug ? .879 : lerp(.635, .88, a), shrug ? -.015 : lerp(-.23, -.015, a)),
          pitch(shrug ? .035 : lerp(.69, .035, a)), pitch(shrug ? 0 : lerp(.42, 0, a)));
        stance(shrug ? .145 : .185, .026);
        for (const [side, s] of sides) {
          if (shrug) bone('Arm' + side).position.y += .030 * a;
          const shoulder = point('Arm' + side);
          if (shrug) {
            const direction = v(s * .245, -.982, .095).normalize();
            const { hand } = grip(side, v(0, 0, s), direction);
            arm(side, shoulder.addScaledVector(direction, armLength - .006), v(s * .45, 0, -.80), hand);
          } else {
            const center = deadliftArc.at(a).add(v(s * handleX, 0, 0));
            const direction = center.clone().sub(shoulder).normalize();
            take(side, center, v(0, 0, s), direction, v(s * .45, 0, -.80));
          }
        }
      }, phase(shrug ? 'Elevate' : 'Stand', shrug ? 'Shoulders high' : 'Hips extended', 'Lower'));
  }

  for (const [id, legPress, calfOnly, narrow] of [
    ['Leg_Press', true, false, false],
    ['Narrow_Stance_Leg_Press', true, false, true],
    ['Calf_Press_On_The_Leg_Press_Machine', true, true, false],
    ['Calf_Press', false, true, false],
  ]) {
    const hip = legPress ? [0, .49, -.29] : [0, .51, -.26];
    const tilt = legPress ? -.71 : -.22;
    const width = narrow ? .09 : calfOnly ? .138 : .21;
    const rake = calfOnly ? legPress ? -1.96 : -1.57 : -.99;
    const normal = v(0, -.040, 0).applyQuaternion(pitch(rake));
    // Center the carriage between the two soles, including the toe-out
    // of the wider stance. A local X offset would rotate with one foot.
    const contacts = sides.map(([side]) => boneAt('Foot' + side, 0, calfOnly ? -.059 : -.063, calfOnly ? .151 : .074));
    const plateContact = between(contacts[0], contacts[1], .5);
    const plate = translated(plateContact, [...normal]);
    const parts = [...base(1.06, -.92, 1.12), ...seat(.39, -.29, .37), ...backrest(hip, tilt),
      pad(calfOnly ? 'Forefoot plate' : 'Sled footplate', [legPress ? .60 : .43, .056, calfOnly ? .15 : .34],
        plate, rake),
      ...restingHands(.285, .504, -.17)];
    for (const [, s] of sides) {
      const x = s * (legPress && !calfOnly ? .29 : .36);
      // Rail endpoints follow the crossmember path for each footplate.
      const lower = calfOnly ? [x, legPress ? .772 : .532, .36] : [x, .16, .409];
      const upper = calfOnly ? [x, legPress ? .929 : .452, 1.00] : [x, .78, .921];
      const carriage = translated(plate, [x, legPress && !calfOnly ? -.15 : -.08, legPress && !calfOnly ? .14 : .08]);
      parts.push(
        roller('Sled rail', lower, upper, .019, 'chrome'),
        pedestal(x, upper[2], upper[1], 'Rail upright', .048),
        beam('Sled crossmember', plate, carriage, .038),
      );
      if (legPress) {
        const hornBase = translated(carriage, [s * .04, .03, .12]);
        parts.push(
          roller('Plate horn', hornBase, translated(hornBase, [s * .16, 0, 0]), .017, 'chrome'),
          roller('Sled weight plates',
            translated(hornBase, [s * .04, 0, 0]), translated(hornBase, [s * .15, 0, 0]),
            .118, 'weight'),
        );
      }
    }
    if (!legPress) {
      parts.push(...stack(.65, .60, 1.12, {
        lowPulley: [.36, .34, .60],
        drop: translated(plate, [.36, -.08, .08]),
      }));
    }
    exercise(id, parts,
      [calfOnly ? 'Set the balls of your feet on the plate' : narrow ? 'Place your feet close together' : 'Place both feet flat on the footplate',
        calfOnly ? 'Keep a soft bend in your knees and let your heels drop.' : 'Stay against the back pad as your knees bend.'],
      [calfOnly ? 'Push through the balls of your feet' : 'Drive the sled away',
        calfOnly ? 'Move at your ankles and keep the knee angle steady.' : 'Keep your knees tracking in line with your toes and avoid locking them.'],
      (a) => {
        torso(v(...hip), pitch(tilt), pitch(tilt * .72));
        rails(.285, .504, -.17);
        for (const [side, s] of sides) {
          if (calfOnly) {
            const rotation = pitch(lerp(legPress ? -2.24 : -1.88, legPress ? -1.68 : -1.33, a));
            const ankle = legPress ? v(s * width, .724 + a * .019, .465 - a * .006)
              : v(s * width, .41 + a * .019, .542);
            leg(side, ankle, rotation, v(s * .16, .94, -.24));
          } else {
            const position = v(s * width, lerp(.452, narrow ? .728 : .721, a), lerp(.265, narrow ? .493 : .487, a));
            const footRot = narrow ? pitch(rake) : yaw(s * .14).multiply(pitch(rake));
            leg(side, position, footRot, v(s * (narrow ? .08 : .30), 1, -.42));
          }
        }
      }, phase(calfOnly ? 'Raise heels' : 'Press', calfOnly ? 'Ankles extended' : 'Legs extended', 'Lower'));
  }

  for (const [id, mode] of [
    ['Leg_Extensions', 'extension'], ['Single-Leg_Leg_Extension', 'single'], ['Seated_Leg_Curl', 'curl'],
  ]) {
    const curl = mode === 'curl';
    const single = mode === 'single';
    const hip = [0, .555, -.125];
    const upper = polar(thighLength, curl ? 1.45 : 1.405);
    const pivotY = hip[1] + upper.y;
    const pivotZ = hip[2] + upper.z;
    const camSide = single ? 'R' : 'L';
    const camSign = single ? -1 : 1;
    const camPivot = [camSign * .309, pivotY, pivotZ];
    const camContact = boneAt('Shin' + camSide, camSign * .068, -.297, curl ? -.066 : .076);
    const parts = [...base(.87, -.56, .70), ...seat(.463, .01, .58), ...backrest(hip, -.085),
      ...stack(.58, -.34, 1.20, {
        over: [camSign * .309, pivotZ],
        drop: between(camPivot, camContact, .32),
      }),
      ...restingHands(.27, .52, .04)];
    if (curl) {
      parts.push(roller('Thigh restraint', [-.29, .614, .19], [.29, .614, .19], .06),
        pedestal(.29, .19, .614, 'Thigh restraint mount'));
    }
    for (const [side, s] of sides) {
      if (single && s > 0) continue;
      const pivot = [s * .309, pivotY, pivotZ];
      const contact = boneAt('Shin' + side, s * .068, -.297, curl ? -.066 : .076);
      parts.push(pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot),
        beam('Knee lever', pivot, contact),
        acrossBone(curl ? 'Heel roller' : 'Shin roller', 'Shin' + side, .056, .096, -.297, curl ? -.066 : .076));
    }
    exercise(id, parts,
      [curl ? 'Sit with your legs nearly straight' : 'Line up your knees with the pivot',
        curl ? 'Set your lower legs over the roller and secure the thigh pad.' :
          single ? 'Set the right shin behind its roller and relax the left leg.' : 'Set both shins behind the roller and hold the side handles.'],
      [curl ? 'Curl your heels under the seat' : single ? 'Straighten the right knee' : 'Straighten both knees',
        'Keep your thighs on the seat and control the roller on the way back.'], (a) => {
        torso(v(...hip), pitch(-.085), pitch(-.035));
        rails(.27, .52, .04);
        for (const [side, s] of sides) {
          const angle = curl ? lerp(1.27, -.34, a) :
            single ? (s < 0 ? lerp(-.10, 1.31, a) : 0) : lerp(-.10, 1.31, a);
          kneeMotion(side, upper, polar(shinLength, angle), pitch(-angle * .62));
        }
      }, phase(curl ? 'Curl' : 'Extend', curl ? 'Knees bent' : 'Knees nearly straight', 'Return'));
  }

  {
    const hip = [0, .725, .06];
    const upper = polar(thighLength, -1.43);
    const pivot = [.34, hip[1] + upper.y, hip[2] + upper.z];
    const contact = boneAt('ShinL', .13, -.30, -.075);
    const parts = [...base(.85, -.82, .90),
      pad('Thigh pad', [.37, .068, .41], [0, .601, -.16], .14),
      pad('Chest pad', [.37, .068, .56], [0, .619, .357], -.065),
      pedestal(0, -.14, .60), pedestal(0, .39, .61),
      ...stack(.55, -.32, 1.08, {
        over: [pivot[0], pivot[2]],
        drop: between(pivot, contact, .34),
      }),
      pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot),
      beam('Curl lever', pivot, contact),
      ...sides.flatMap(([side, s]) => [
        acrossBone('Ankle roller', 'Shin' + side, .057, .10, -.30, -.075),
        beam('Handle mount', [s * .22, .09, .68], handleAt(side)), gripPart(side),
      ])];
    exercise('Lying_Leg_Curls', parts, ['Lie face down with your knees at the hinge', 'Set the roller behind your ankles and hold the handles.'],
      ['Curl your heels toward your glutes', 'Keep the hips on the pad and lower slowly.'], (a) => {
        torso(v(...hip), pitch(1.50), pitch(1.43));
        for (const [side, s] of sides) {
          const angle = lerp(-1.40, -2.99, a);
          kneeMotion(side, upper, polar(shinLength, angle), pitch(lerp(1.43, 2.63, a)));
          takeAligned(side, v(s * .248, .56, .86), v(-1, 0, 0), v(0, -.35, .94), v(s * .55, -1, -.24));
        }
      }, phase('Curl', 'Heels up', 'Lower'));
  }

  {
    const hip = [0, .893, -.055];
    const upper = polar(thighLength, .13);
    const pivot = [-.34, hip[1] + upper.y, hip[2] + upper.z];
    const contact = boneAt('ShinR', -.07, -.30, -.072);
    const parts = [...base(.90, -.79, .60),
      ...stack(.65, -.28, 1.20, {
        over: [pivot[0], pivot[2]],
        drop: between(pivot, contact, .36),
      }),
      pad('Thigh pad', [.23, .24, .071], [-.106, .682, .077], .065),
      pedestal(-.23, .125, .72), pedestal(pivot[0], pivot[2], pivot[1]), axle(...pivot),
      beam('Standing curl lever', pivot, contact),
      acrossBone('Ankle roller', 'ShinR', .057, .10, -.30, -.072),
      ...sides.flatMap(([side, s]) => [
        beam('Grab rail mount', [s * .30, .09, .40], handleAt(side)), gripPart(side),
      ])];
    exercise('Standing_Leg_Curl', parts, ['Stand with your working thigh against the pad', 'Place the roller behind the right ankle and hold the frame.'],
      ['Curl the right heel up and back', 'Keep the right thigh against the pad and your left foot planted.'], (a) => {
        torso(v(...hip), pitch(.13));
        leg('L', v(.161, .074, .055), yaw(.19));
        const angle = lerp(-.25, -1.86, a);
        kneeMotion('R', upper, polar(shinLength, angle), pitch(lerp(-.21, 1.33, a)));
        for (const [side, s] of sides) take(side, v(s * .28, 1.064, .40), v(-1, 0, 0), v(0, .3, .95), v(s * .3, -1, -.25));
      }, phase('Curl', 'Heel up', 'Lower'));
  }

  {
    const hip = [0, .555, -.07];
    const pivotY = .56;
    const pivotZ = -.25;
    const touchL = boneAt('ThighL', 0, -.30, .109);
    const parts = [...base(.86, -.53, .66), ...seat(.46, -.07),
      box('Toe platform', [.49, .077, .153], [0, .089, .421], 'pad'),
      pedestal(.36, pivotZ, pivotY), axle(.36, pivotY, pivotZ),
      ...leverPlates([.36, pivotY, pivotZ], touchL, 1, .124, .28)];
    for (const [side, s] of sides) {
      const touch = boneAt('Thigh' + side, 0, -.30, .109);
      parts.push(acrossBone('Thigh pad', 'Thigh' + side, .055, .111, -.30, .109),
        beam('Calf lever', [s * .35, pivotY, pivotZ], touch),
        beam('Release handle mount', touch, handleAt(side)), gripPart(side));
    }
    exercise('Seated_Calf_Raise', parts, ['Set the thigh pads above your knees', 'Keep the balls of your feet on the ledge and let your heels hang.'],
      ['Raise your heels', 'Lift the thigh pads without bouncing or moving your torso.'], (a) => {
        torso(v(...hip), q());
        for (const [side, s] of sides) {
          const rotation = pitch(lerp(-.22, .44, a));
          const toe = v(s * .147, .131, .414);
          leg(side, toe.sub(v(0, -.061, .153).applyQuaternion(rotation)), rotation, v(s * .10, .20, 1));
          take(side, v(s * .267, .637 + a * .057, .226), v(-1, 0, 0), v(0, -.80, .60), v(s * .33, -1, -.30));
        }
      }, phase('Raise heels', 'Heels high', 'Lower'));
  }

  {
    const hip = [0, .94, -.035];
    torso(v(...hip), pitch(1.51), pitch(1.48));
    const hipJoint = point('ThighR');
    const pivotY = hipJoint.y;
    const pivotZ = hipJoint.z;
    const contactR = boneAt('ShinR', 0, -.315, -.071);
    const parts = [...base(.81, -.88, .78),
      pad('Hip and torso pad', [.44, .085, .59], [0, .813, .255], -.06),
      pedestal(0, .55, .78), beam('Bench brace', [0, .08, .68], [0, .73, .09], .085),
      pedestal(-.34, pivotZ, pivotY), axle(-.34, pivotY, pivotZ),
      pedestal(.34, pivotZ, pivotY), axle(.34, pivotY, pivotZ),
      ...leverPlates([-.34, pivotY, pivotZ], contactR, -1, .132, .45)];
    for (const [side, s] of sides) {
      const contact = boneAt('Shin' + side, 0, -.315, -.071);
      parts.push(beam('Reverse hyper lever', [s * .34, pivotY, pivotZ], contact),
        acrossBone('Heel cuff', 'Shin' + side, .047, .089, -.315, -.071),
        beam('Grab handle mount', [s * .29, .72, .53], handleAt(side)), gripPart(side));
    }
    exercise('Reverse_Hyperextension', parts, ['Lie face down with your hips over the end of the bench', 'Hold the front grips and place your heels in the cuff.'],
      ['Lift your legs behind you', 'Stop when your legs line up with your torso. Keep the movement at the hips.'], (a) => {
        torso(v(...hip), pitch(1.51), pitch(1.48));
        const angle = lerp(-.20, -1.46, a);
        for (const [side, s] of sides) {
          kneeMotion(side, polar(thighLength, angle), polar(shinLength, angle - .19), pitch(-angle + .25));
          take(side, v(s * .263, .827, .544), v(-1, 0, 0), v(0, .55, .83), v(s * .30, -1, -.60));
        }
      }, phase('Raise legs', 'Hips extended', 'Lower'));
  }

  for (const [id, open] of [['Thigh_Abductor', true], ['Thigh_Adductor', false]]) {
    const hip = [0, .555, -.10];
    const shinAngle = .38;
    const kneeY = shinLength * Math.cos(shinAngle);
    const kneeZ = -shinLength * Math.sin(shinAngle);
    const leftPivot = [.102, .35, -.102];
    const leftSwingEnd = boneAt('FootL', (open ? 1 : -1) * .096, kneeY - .14, kneeZ - .03);
    const parts = [...base(1.15, -.58, .69), ...seat(.46, -.03, .46), ...backrest(hip, -.09),
      ...stack(.66, -.38, 1.18, {
        lowPulley: [.34, .35, -.102],
        drop: between(leftPivot, leftSwingEnd, .38),
      }),
      ...restingHands(.274, .544, -.13)];
    for (const [side, s] of sides) {
      const pivot = [s * .102, .35, -.102];
      const padSide = open ? s : -s;
      const swingEnd = boneAt('Foot' + side, padSide * .096, kneeY - .14, kneeZ - .03);
      const padCenter = boneAt('Foot' + side, padSide * .096, kneeY + .015, kneeZ - .03);
      const pegBase = boneAt('Foot' + side, padSide * .096, -.088, .055);
      const pegOuter = boneAt('Foot' + side, -padSide * .065, -.088, .055);
      parts.push(
        pedestal(pivot[0], pivot[2], pivot[1], 'Pivot post', .052),
        roller('Pivot collar', [pivot[0], .31, pivot[2]], [pivot[0], .39, pivot[2]], .042, 'pin'),
        beam('Thigh lever', pivot, swingEnd, .044),
        beam('Pad upright', swingEnd, padCenter, .036),
        pad(open ? 'Outer knee pad' : 'Inner knee pad', [.052, .165, .14], padCenter, 0, 'Foot' + side),
        beam('Footrest strut', swingEnd, pegBase, .032),
        roller('Footrest peg', pegBase, pegOuter, .024, 'pad'),
      );
    }
    exercise(id, parts,
      [open ? 'Set the pads outside your thighs' : 'Set the pads inside your thighs',
        'Sit against the backrest and rest both feet on the footrest pegs.'],
      [open ? 'Press your knees apart' : 'Draw your knees together',
        'Move smoothly from your hips and keep your torso still.'], (a) => {
        torso(v(...hip), pitch(-.09));
        rails(.274, .544, -.13);
        const angle = open ? lerp(.18, .92, a) : lerp(1.02, .18, a);
        for (const [side, s] of sides) {
          const turn = yaw(s * angle);
          const upper = polar(thighLength, 1.375).applyQuaternion(turn);
          const lower = polar(shinLength, shinAngle).applyQuaternion(turn);
          kneeMotion(side, upper, lower, turn);
        }
      }, phase(open ? 'Open knees' : 'Close knees', open ? 'Knees apart' : 'Knees together', 'Return'));
  }

  return entries;
}
