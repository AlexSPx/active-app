import { createAuthor, cues, down, lerp, motion, pitch, rep, sides, smoothstep, up, v, yaw } from './barbell-standing-more.mjs';
import { metadata } from './catalog-more.mjs';

export const groupLabel = 'Barbell lifts and support work';
const out = (s) => v(s, -.70, -.2);
const pullPole = (s) => v(s * .3, 0, -1);

export function createEntries(asset, helpers) {
  const { add, entries, torso, stance, leg, bar, backRack, crossedFrontRack, point, hangY, pressTop, grip, armLength, bone } =
    createAuthor(asset, helpers, metadata);
  const feet = (width = .16, raise = 0) => stance(width, 0, .16, raise);
  const key = (times, values, t) => motion(times, values, t);
  const bench = { equipment: 'bench-barbell', framing: 'floor', benchTransform: { position: [0, 0, -.19] } };
  const supine = () => {
    torso(v(0, .55, .12), pitch(-Math.PI / 2), pitch(-1.47));
    for (const [side, s] of sides) leg(side, v(s * .23, .074, .49));
  };
  const lower = (start, end) => cues(down, start, end,
    ['Return to the start', 'Keep the same grip and control the weight.']);
  const lift = (start, end) => cues(up, start, end,
    ['Lower under control', 'Reverse the movement without bouncing.']);

  // Pull from the floor or hang, receive at the prescribed depth, then return the bar.
  const olympic = [
    ['Clean', 'clean', 'floor', 'squat'], ['Power_Clean', 'clean', 'floor', 'power'],
    ['Hang_Clean', 'clean', 'high', 'squat'], ['Hang_Clean_-_Below_the_Knees', 'clean', 'low', 'squat'],
    ['Split_Clean', 'clean', 'floor', 'split'], ['Clean_and_Press', 'press', 'floor', 'squat'],
    ['Clean_and_Jerk', 'jerk', 'floor', 'squat'], ['Snatch', 'snatch', 'floor', 'squat'],
    ['Power_Snatch', 'snatch', 'floor', 'power'], ['Muscle_Snatch', 'snatch', 'high', 'tall'],
    ['Hang_Snatch', 'snatch', 'high', 'squat'], ['Hang_Snatch_-_Below_Knees', 'snatch', 'low', 'squat'],
    ['Split_Snatch', 'snatch', 'floor', 'split'],
  ];
  // Leave a small knee bend at full extension to keep the leg solver off its reach limit.
  const legLength = bone('ShinL').position.length() + bone('FootL').position.length();
  const standing = .074 + Math.sqrt(legLength ** 2 - (.156 - bone('ThighL').position.x) ** 2) - .001;
  const catchHeight = { squat: .49, power: .70, split: .66, tall: standing };
  // Rotating the rear foot onto the toes raises the ankle around the ball of the foot.
  const heelRise = (angle) => .185 * Math.sin(angle) + .074 * (Math.cos(angle) - 1);
  // Lift before moving horizontally. Recover one foot at a time after the catch.
  function step(t, takeoff, landing, [recover, planted]) {
    const travel = (start, end) => smoothstep(t, lerp(start, end, .12), lerp(start, end, .88));
    const lift = (start, end) => Math.sin(Math.PI * smoothstep(t, start, end));
    return {
      spread: travel(takeoff, landing) - travel(recover, planted),
      lift: .066 * lift(takeoff, landing) + .048 * lift(recover, planted),
    };
  }

  const shaftHeight = { floor: .226, high: .755, low: .49 };
  for (const [id, finish, start, receive] of olympic) {
    const overhead = finish === 'snatch';
    const combo = finish === 'press' || finish === 'jerk';
    const jerk = finish === 'jerk';
    const width = overhead ? .445 : .23;
    const setHeight = { floor: overhead ? .467 : .558, high: overhead ? .793 : .881, low: .708 }[start];
    const times = [0, .23, .68, .94, 1.23, 1.81, 2.06, 2.28, 2.60, 3.15, 3.40, 4.15, 4.5];
    const phases = [[0, start === 'floor' ? 'Set on the floor' : 'Set the hang'], [.23, 'Pull'], [.68, 'Extend'],
      [.94, receive === 'tall' ? 'Turn over' : 'Move under the bar'], [1.23, overhead ? 'Receive overhead' : 'Receive at shoulders'],
      [1.81, 'Stand'], ...(combo ? [[2.06, jerk ? 'Dip and drive' : 'Press'], [2.60, 'Stand at lockout']] : []),
      [3.40, 'Lower to the start']];
    add(id, phases, [[0, start === 'floor' ? 'Set the bar over midfoot' : 'Hinge into the hang',
      overhead ? 'Use a wide snatch grip.' : 'Grip just outside your legs and brace.'],
    [.68, 'Drive through your legs', 'Keep the bar close as your hips and knees extend.'],
    [1.23, receive === 'split' ? 'Land in a split stance' : receive === 'tall' ? 'Stay tall through turnover' : 'Receive with bent knees',
      overhead ? 'Fix the bar overhead with straight elbows.' : 'Turn your elbows through and support the bar at the shoulders.'],
    [3.40, 'Guide the bar back down', 'Bend your knees and hips as the bar returns.']], (t) => {
      const hip = key(times, [setHeight, setHeight, standing, receive === 'tall' ? standing : .745, catchHeight[receive], standing,
        jerk ? .741 : standing, jerk ? .67 : standing, standing, standing, standing, setHeight, setHeight], t);
      const lean = key(times, [start === 'floor' ? 1.04 : start === 'low' ? .68 : .28,
        start === 'floor' ? 1.04 : start === 'low' ? .68 : .28, .03, .05, .12, .02, .04, .02, .02, .02, .04,
        start === 'floor' ? 1.04 : start === 'low' ? .68 : .28, start === 'floor' ? 1.04 : start === 'low' ? .68 : .28], t);
      torso(v(0, hip, -.32 * lean), pitch(lean), pitch(lean * .38));
      const shoulder = point('ArmL');
      const press = overhead ? 1 : combo ? key([1.92, jerk ? 2.30 : 2.60, 2.93, 3.40], [0, 1, 1, 0], t) : 0;
      const rackY = shoulder.y + lerp(.066, overhead ? .51 : .59, press);
      const drive = .46;
      const rise = key([.23, .68, 1.04, 1.23, 3.40, 4.34], [0, drive, .87, 1, 1, 0], t);
      const height = rise < drive ? lerp(shaftHeight[start], .88, rise / drive)
        : lerp(.88, rackY, overhead ? (rise - drive) / (1 - drive) : smoothstep(rise, drive, .85));
      // Track the face as the torso hinges. Only sweep inward above the crown.
      const clear = smoothstep(height - shoulder.y, .29, .50);
      const rack = overhead ? 0 : smoothstep(rise, .55, 1) * (1 - smoothstep(press, 0, .55));
      const z = lerp(start === 'floor' ? .225 : .115, shoulder.z + lerp(.255, .025, clear),
        smoothstep(rise, 0, .60)) - .117 * rack;
      const direction = v(0, lerp(-1, .89, rise) - .89 * rack, .25 + .75 * rack);
      const barY = Math.max(height, hangY(z, width, direction));
      for (const [side, s] of sides) {
        const { spread, lift } = receive === 'split' ? step(t, .72, 1.15, s > 0 ? [1.24, 1.50] : [1.46, 1.76])
          : jerk ? step(t, 2.06, 2.28, s > 0 ? [2.30, 2.44] : [2.42, 2.59]) : { spread: 0, lift: 0 };
        leg(side, v(s * (.155 + .025 * spread), .074 + lift + (s < 0 ? heelRise(.62 * spread) : 0),
          (s > 0 ? .39 : -.46) * spread), s < 0 ? pitch(.62 * spread) : yaw(.13));
      }
      // Bring the elbows through once the bar has reached shoulder height.
      const pole = (s) => v(s * (overhead ? .36 : .68), lerp(-.2, -.9, rise), lerp(-1, .2, rise))
        .lerp(v(s * .2, 0, 1), smoothstep(rack, .32, 1));
      return bar(v(0, barY, z), width, direction, pole);
    }, { duration: 4.5 });
  }

  for (const [id, mode] of [
    ['Power_Jerk', 'power'], ['Split_Jerk', 'split'], ['Squat_Jerk', 'squat'],
    ['Jerk_Balance', 'balance'], ['Jerk_Dip_Squat', 'dip'],
    ['Heaving_Snatch_Balance', 'heave'], ['Snatch_Balance', 'snatch'],
    ['Push_Press_-_Behind_the_Neck', 'push'],
  ]) {
    const wide = ['heave', 'snatch'].includes(mode);
    const rear = wide || mode === 'push';
    const split = mode === 'split' || mode === 'balance';
    const depth = { squat: .335, power: .69, snatch: .48, heave: .60, split: .67, balance: .69, push: .86, dip: .75 }[mode];
    const times = [0, .43, .72, 1.12, 1.80, 2.26, 3.55];
    const phases = [[0, rear ? 'Back rack' : 'Front rack'], [.43, 'Dip'], [.72, mode === 'dip' ? 'Drive up' : 'Drive the bar'],
      [1.12, mode === 'dip' ? 'Stand' : 'Receive'], [1.80, 'Recover'], [2.26, 'Reset the bar']];
    add(id, phases, [[0, rear ? 'Set the bar across your upper back' : 'Support the bar at your shoulders',
      wide ? 'Use a wide snatch grip.' : 'Brace before bending your knees.'],
    [.43, 'Dip with an upright torso', 'Keep your weight centered over your feet.'],
    [1.12, mode === 'dip' ? 'Stand without pressing' : split ? 'Receive with a split stance'
      : mode === 'squat' ? 'Receive in a full squat with the bar overhead' : 'Finish with the bar overhead',
      mode === 'dip' ? 'Keep the bar on your shoulders throughout.' : 'Recover to standing before lowering the bar.']], (t) => {
      const catchDepth = mode === 'squat' ? key(times, [0, 0, 0, 1, 0, 0, 0], t) : 0;
      const base = mode === 'balance' ? .42 : 0;
      const upright = base ? .864 : standing;
      torso(v(0, key(times, [upright, .748, upright, depth, upright, upright, upright], t), -.168 * catchDepth),
        pitch(.04 + .25 * catchDepth), pitch(.04));
      for (const [side, s] of sides) {
        const moving = mode === 'squat' || (split && (s > 0 || !base));
        const { spread, lift } = moving ? step(t, .72, 1.08, s > 0 ? [1.17, 1.46] : [1.43, 1.76])
          : { spread: 0, lift: 0 };
        const widen = mode === 'squat' ? spread : 0;
        const stride = split ? lerp(base, 1, spread) : 0;
        const ankle = v(s * (.156 + .074 * widen), .074 + lift + (s < 0 ? heelRise(.68 * stride) : 0), s * .43 * stride);
        if (mode === 'squat') leg(side, ankle, yaw(s * (.16 + .26 * widen)), v(s * (.15 + .47 * catchDepth), 0, 1));
        else leg(side, ankle, s < 0 ? pitch(.68 * stride) : yaw(.16));
      }
      const a = mode === 'dip' ? 0 : key(times, [0, 0, .38, 1, 1, 1, 0], t);
      const shoulder = point('ArmL');
      return bar(v(0, shoulder.y + lerp(rear ? .066 : .082, wide ? .51 : .59, a),
        lerp(rear ? -.155 : .235, .027, smoothstep(a, .46, 1))), wide ? .511 : .244,
      v(0, 1, lerp(rear ? -.38 : .31, 0, a)), out);
    }, { duration: 3.55 });
  }

  for (const [id, mode] of [
    ['Standing_Barbell_Calf_Raise', 'standing'], ['Rocking_Standing_Calf_Raise', 'rock'],
    ['Barbell_Seated_Calf_Raise', 'seated'], ['Seated_Good_Mornings', 'hinge'],
    ['Elevated_Back_Lunge', 'lunge'], ['One_Leg_Barbell_Squat', 'single'],
    ['Speed_Box_Squat', 'box'], ['Front_Barbell_Squat_To_A_Bench', 'front'],
  ]) {
    const raised = ['standing', 'rock', 'seated'].includes(mode);
    const sits = ['seated', 'hinge'].includes(mode);
    const box = mode === 'box' || mode === 'front';
    const single = mode === 'single';
    const speedBox = mode === 'box';
    const lunge = mode === 'lunge';
    const phases = speedBox ? [[0, 'Setup'], [.25, 'Lower'], [1.65, 'Touch the box'], [1.82, 'Drive'], [2.32, 'Reset']]
      : lunge ? [[0, 'Stand on platform'], [.72, 'Step back'], [1.55, 'Lower rear knee'], [2.08, 'Drive up'], [3.35, 'Return to platform']]
        : raised ? up : down;
    const options = sits ? { ...bench, framing: 'standing', benchTransform: { position: [0, 0, -.55] } }
      : single ? { ...bench, framing: 'standing', benchTransform: { position: [0, 0, -1.11] } }
        : speedBox ? { equipment: 'barbell', barLoad: 'resisted',
          fixtures: [{ kind: 'box', size: [.56, .43, .49], position: [0, .215, -.42] }] }
          : lunge ? { equipment: 'barbell',
            fixtures: [{ kind: 'box', size: [.58, .15, .48], position: [0, .075, .24] }] }
            : box ? { ...bench, framing: 'standing', benchTransform: { position: [0, 0, -.61] } } : {};
    const liftText = mode === 'rock' ? 'Rock up onto the toes, then back onto the heels' : 'Raise the heels with control';
    const peak = raised ? liftText : mode === 'hinge' ? 'Hinge forward from the hips'
      : box ? 'Touch the pad before rising' : lunge ? 'Step back off the platform and lower the rear knee' : 'Bend the working knee and lower';
    add(id, phases, (speedBox ? (setup, bottom) => cues(phases, setup, bottom,
      ['Drive up quickly', 'Push through both feet as soon as you finish the brief pause.'])
      : lunge ? (setup, bottom) => cues(phases, setup, bottom,
        ['Drive back onto the platform', 'Push through the front foot to return to the starting position.'])
        : raised ? lift : lower)([sits ? 'Set up seated on the bench' : lunge ? 'Start with both feet on the platform' : 'Brace before moving',
      mode === 'seated' ? 'Support the bar across your thighs.'
        : mode === 'front' ? 'Cross your arms and hold the bar against the front of your shoulders.'
          : 'Keep the bar steady as you move.'],
    [peak, mode === 'single' ? 'Support the rear foot on the bench and load the front leg.'
      : lunge ? 'Keep the front foot planted on the platform as the rear knee drops toward the floor.' : 'Keep the working foot stable.']), (t) => {
      if (lunge) {
        const step = key([0, .72, 2.45, 3.35], [0, 1, 1, 0], t);
        const a = key([0, .72, 1.55, 2.08, 2.45], [0, 0, 1, 1, 0], t);
        torso(v(0, 1.017 - .11 * step - .35 * a, .24 - .34 * step - .05 * a), pitch(.04 + .16 * a), pitch(.08 * a));
        leg('L', v(.145, .224, .24), yaw(.10));
        leg('R', v(-.145, lerp(.224, .095, step) + .09 * a + .07 * Math.sin(Math.PI * step),
          lerp(.24, -.48, step) - .06 * a), yaw(-.10).multiply(pitch(.16 * step + .54 * a)));
        return backRack();
      }
      const a = rep(phases, t);
      const rocking = mode === 'rock' ? key([0, .3, 1.4, 1.85, 2.73, 3.6], [0, 0, 1, 1, -.45, 0], t) : a;
      const height = sits ? .558 - (mode === 'hinge' ? .015 : .022) * a
        : raised ? .862 + .099 * Math.max(rocking, 0) : lerp(single ? .846 : .861, mode === 'front' ? .534 : box ? .536 : .544, a);
      const tilt = mode === 'hinge' ? .80 * a : raised ? .02 : .04 + .48 * a;
      torso(v(0, height, sits ? -.058 : (mode === 'front' ? -.235 : -.177) * (raised ? 0 : a)), pitch(tilt), pitch(.15 * a));
      for (const [side, s] of sides) {
        const rearFoot = s < 0 && single;
        if (rearFoot) {
          leg(side, v(s * .115, .469, -.47), pitch(2.70));
          continue;
        }
        const heel = raised ? rocking : 0;
        const footZ = single ? .28 : sits ? .299 : -.015 * heel;
        leg(side, v(s * (single ? .115 : .177), .074 + .104 * Math.max(0, heel), footZ), pitch(.73 * heel));
      }
      if (mode === 'seated') {
        return bar(v(0, .573 + .064 * a, .275), .236, v(0, -.7, 1), out);
      }
      if (mode === 'front') return crossedFrontRack();
      return backRack();
    }, options);
  }

  for (const [id, type] of [
    ['Bradford_Rocky_Presses', 'seated'], ['Standing_Bradford_Press', 'standing'],
    ['Standing_Barbell_Press_Behind_Neck', 'behind'],
    ['Standing_Overhead_Barbell_Triceps_Extension', 'extension'],
  ]) {
    const alternates = type === 'seated' || type === 'standing';
    const phases = alternates ? [[0, 'Front rack'], [.75, 'Clear the head'], [1.48, 'Rear rack'],
      [2.36, 'Clear the head'], [3.35, 'Front rack']] : up;
    add(id, phases, [[0, alternates ? 'Start with the bar in front' : 'Take a steady stance',
      type === 'extension' ? 'Keep your upper arms beside your ears.' : 'Keep your chest lifted and your wrists over your elbows.'],
    [alternates ? .75 : 1.4, alternates ? 'Travel over the crown' : type === 'extension' ? 'Straighten your elbows' : 'Press from behind your head',
      alternates ? 'Lower to the other side of your head without tilting your torso.' : 'Stay upright and reverse the movement slowly.']], (t) => {
      const seated = type === 'seated';
      torso(v(0, seated ? .55 : .865, 0));
      if (seated) for (const [side, s] of sides) leg(side, v(s * .225, .074, .35));
      else feet();
      const shoulder = point('ArmL');
      const a = alternates ? key([0, .75, 1.48, 2.36, 3.35, 3.6], [0, 1, 0, 1, 0, 0], t) : rep(up, t);
      if (type === 'extension') {
        const angle = lerp(2.35, .06, a);
        const dir = v(0, Math.cos(angle), -Math.sin(angle));
        const upper = v(-.025, 1, .02).setLength(bone('ForearmL').position.length());
        const wrist = shoulder.clone().add(upper).addScaledVector(dir, bone('HandL').position.length() - .002);
        const { offset } = grip('L', v(-1, 0, 0), dir);
        return bar(v(0, wrist.y + offset.y, wrist.z + offset.z), .145, dir, (s) => v(s * upper.x, upper.y, upper.z));
      }
      const behind = !alternates || (t > .75 && t < 2.36);
      const z = lerp(behind ? -.19 : .23, alternates ? .04 : .018, smoothstep(a, .61, 1));
      return bar(v(0, shoulder.y + lerp(.095, alternates ? .43 : .58, a), z), .282, v(0, 1, z), out);
    }, type === 'seated' ? { ...bench, framing: 'standing', benchTransform: { position: [0, 0, -.30] } } : {});
  }

  for (const [id, type] of [
    ['Barbell_Guillotine_Bench_Press', 'neck'], ['Lying_Close-Grip_Barbell_Triceps_Press_To_Chin', 'chin'],
    ['Lying_Triceps_Press', 'forehead'], ['Reverse_Triceps_Bench_Press', 'reverse'],
    ['Neck_Press', 'wide-neck'], ['Incline_Bench_Pull', 'row'], ['Straight_Raises_on_Incline_Bench', 'raise'],
  ]) {
    const incline = type === 'row' || type === 'raise';
    const options = incline ? { equipment: 'incline-bench-barbell', framing: 'standing',
      benchTransform: { angle: Math.PI / 4, position: [0, 0, -.18], yaw: 0 } } : bench;
    const phases = incline ? up : down;
    const target = { neck: 'the base of the neck', 'wide-neck': 'the neck line', chin: 'the chin',
      forehead: 'the forehead', reverse: 'the lower chest', row: 'the underside of the pad', raise: 'eye level' }[type];
    add(id, phases, (incline ? lift : lower)([incline ? 'Set up against the incline pad' : 'Lie with your feet planted',
      type === 'reverse' ? 'Use a narrow palms-up grip.' : 'Keep your shoulders supported.'],
    ['Guide the bar toward ' + target, type === 'chin' || type === 'forehead'
      ? 'Keep your upper arms still and bend only the elbows.' : 'Keep the shaft level as both arms move.']), (t) => {
      const a = rep(phases, t);
      if (incline) {
        torso(v(0, .700, .020), pitch(Math.PI / 4), pitch(.30));
        for (const [side, s] of sides) {
          leg(side, v(s * .30, .142, -.36), pitch(.45).multiply(yaw(s * .14)), v(s * .45, -.35, -.80));
        }
        const shoulder = point('ArmL');
        if (type === 'row') {
          return bar(v(0, shoulder.y + lerp(-.48, -.21, a), shoulder.z + lerp(.16, .12, a)), .248, v(0, -1, .35), pullPole);
        }
        const angle = lerp(.32, 1.72, a);
        const direction = v(0, -Math.cos(angle), Math.sin(angle));
        const width = .248;
        const { offset } = grip('L', v(-1, 0, 0), direction);
        const across = width - shoulder.x - offset.x;
        const reach = Math.sqrt((armLength - .004) ** 2 - across ** 2);
        const center = shoulder.addScaledVector(direction, reach).add(offset).setX(0);
        return bar(center, width, direction, out);
      }
      supine();
      const shoulder = point('ArmL');
      const end = { neck: [.17, -.105], 'wide-neck': [.193, -.13], chin: [.15, -.205],
        forehead: [.18, -.29], reverse: [.147, .16] }[type];
      const width = { neck: .42, 'wide-neck': .25, chin: .147, forehead: .186, reverse: .156 }[type];
      const underhand = type === 'reverse';
      const center = pressTop(width, shoulder.z + .025, v(0, 1, 0), yaw(0), underhand)
        .lerp(v(0, shoulder.y + end[0], shoulder.z + end[1]), a);
      return bar(center, width, v(0, 1, -a * .57), out, { underhand });
    }, options);
  }
  return entries;
}
