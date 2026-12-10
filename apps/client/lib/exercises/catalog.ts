import { rawExerciseCatalog, type RawCatalogExercise } from '../data/exercises'

// Reviewed against the catalog instructions for the setup-dependent DEV examples.
const reviewedSetup: Record<string, { anchors?: string[]; supports?: string[]; blocks?: string[]; minimumEquipmentQuantity?: number; fixedLoadsKg?: number[] }> = {
  External_Rotation_with_Band: { anchors: ['fixed post'] },
  Internal_Rotation_with_Band: { anchors: ['fixed post'] },
  'Back_Flyes_-_With_Bands': { anchors: ['fixed post'] },
  Band_Hip_Adductions: { anchors: ['fixed post'] },
  Band_Skull_Crusher: { anchors: ['fixed anchor'], supports: ['bench'] },
  Alternating_Floor_Press: { minimumEquipmentQuantity: 2 },
  Leg_Lift: { supports: ['stable support surface'] },
  '3_4_Sit-Up': { supports: ['secured feet'] },
  'Dumbbell_Seated_One-Leg_Calf_Raise': { supports: ['bench'], blocks: ['elevated block'] },
  Alternate_Hammer_Curl: { minimumEquipmentQuantity: 2 },
  Alternate_Incline_Dumbbell_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  'Close-Grip_Dumbbell_Press': { supports: ['bench'], minimumEquipmentQuantity: 1 },
  Concentration_Curls: { supports: ['bench'], minimumEquipmentQuantity: 1 },
  Decline_Dumbbell_Triceps_Extension: { supports: ['bench', 'secured feet'], minimumEquipmentQuantity: 2 },
  Dumbbell_Alternate_Bicep_Curl: { minimumEquipmentQuantity: 2 },
  Dumbbell_Bicep_Curl: { minimumEquipmentQuantity: 2 },
  'Dumbbell_Tricep_Extension_-Pronated_Grip': { supports: ['bench'], minimumEquipmentQuantity: 2 },
  Incline_Dumbbell_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  Incline_Inner_Biceps_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  Lying_Supine_Dumbbell_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  One_Arm_Dumbbell_Preacher_Curl: { supports: ['bench'], minimumEquipmentQuantity: 1 },
  One_Arm_Pronated_Dumbbell_Triceps_Extension: { supports: ['bench'], minimumEquipmentQuantity: 1 },
  One_Arm_Supinated_Dumbbell_Triceps_Extension: { supports: ['bench'], minimumEquipmentQuantity: 1 },
  'Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench': { supports: ['bench'], minimumEquipmentQuantity: 2 },
  'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench': { supports: ['bench'], minimumEquipmentQuantity: 2 },
  Preacher_Hammer_Dumbbell_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  'Seated_Bent-Over_One-Arm_Dumbbell_Triceps_Extension': { supports: ['bench'], minimumEquipmentQuantity: 1 },
  Seated_Dumbbell_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  Seated_Dumbbell_Inner_Biceps_Curl: { supports: ['bench'], minimumEquipmentQuantity: 2 },
  'Seated_Dumbbell_Palms-Down_Wrist_Curl': { supports: ['bench'], minimumEquipmentQuantity: 2 },
  'Seated_Dumbbell_Palms-Up_Wrist_Curl': { supports: ['bench'], minimumEquipmentQuantity: 2 },
  'Seated_One-Arm_Dumbbell_Palms-Up_Wrist_Curl': { supports: ['bench'], minimumEquipmentQuantity: 1 },
  Seated_Triceps_Press: { supports: ['bench'], minimumEquipmentQuantity: 1 },
  'Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension': { minimumEquipmentQuantity: 1 },
  'Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension': { minimumEquipmentQuantity: 2 },
  Standing_Concentration_Curl: { minimumEquipmentQuantity: 1 },
  Standing_Dumbbell_Triceps_Extension: { minimumEquipmentQuantity: 1 },
  'Standing_One-Arm_Dumbbell_Curl_Over_Incline_Bench': { supports: ['bench'], minimumEquipmentQuantity: 1 },
  'Standing_One-Arm_Dumbbell_Triceps_Extension': { minimumEquipmentQuantity: 1 },
  Tricep_Dumbbell_Kickback: { minimumEquipmentQuantity: 2 },
  'Two-Arm_Dumbbell_Preacher_Curl': { supports: ['bench'], minimumEquipmentQuantity: 2 },
  Cross_Body_Hammer_Curl: { minimumEquipmentQuantity: 2 },
  Hammer_Curls: { minimumEquipmentQuantity: 2 },
  Incline_Hammer_Curls: { supports: ['bench'], minimumEquipmentQuantity: 2 },
}

// Complete setup review is deliberately separate from partial historical annotations.
const completeSetup: Record<string, { anchors: string[]; supports: string[]; blocks: string[]; fixedLoadsKg: number[]; minimumEquipmentQuantity?: number }> = {
  'Barbell_Bench_Press_-_Medium_Grip': { anchors: ['bench press rack'], supports: ['flat bench'], blocks: [], fixedLoadsKg: [] },
  'Close-Grip_Front_Lat_Pulldown': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Leg_Press': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  // The seated curl instructions use a bench and a band secured close to the ground.
  Seated_Band_Hamstring_Curl: { anchors: ['low anchor'], supports: ['bench'], blocks: [], fixedLoadsKg: [] },
  'Seated_Leg_Curl': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Standing_Calf_Raises': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Goblet_Squat': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Kettlebell_Halo': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Extended_Range_One-Arm_Kettlebell_Floor_Press': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Kettlebell_Overhead_Triceps_Extension': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Romanian_Deadlift': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Cable_Chest_Press': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Barbell_Squat': { anchors: ['rack'], supports: [], blocks: [], fixedLoadsKg: [] },
  'Standing_Military_Press': { anchors: ['rack'], supports: [], blocks: [], fixedLoadsKg: [] },
  'Kettlebell_One-Legged_Deadlift': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Seated_Cable_Rows': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'One-Arm_Kettlebell_Row': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Cable_Crossover': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Cable_One_Arm_Tricep_Extension': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Mountain_Climbers': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Standing_Dumbbell_Calf_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Push-Ups_-_Close_Triceps_Position': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Alternate_Heel_Touchers': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Bent-Knee_Hip_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Bottoms_Up': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Cocoons': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Cross-Body_Crunch': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Crunch_-_Hands_Overhead': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Crunches': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Elbow_to_Knee': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Jackknife_Sit-Up': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Leg_Pull-In': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Oblique_Crunches': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Oblique_Crunches_-_On_The_Floor': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Plank': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Push-Up_Wide': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Push_Up_to_Side_Plank': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Pushups_Close_and_Wide_Hand_Positions': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Reverse_Crunch': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Single_Leg_Glute_Bridge': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Spider_Crawl': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Tuck_Crunch': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Band_Pull_Apart': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Calf_Raises_-_With_Bands': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Squats_-_With_Bands': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Lateral_Raise_-_With_Bands': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Upright_Row_-_With_Bands': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Alternating_Deltoid_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Bent_Over_Two-Dumbbell_Row': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Bent_Over_Two-Dumbbell_Row_With_Palms_In': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Lunges': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Scaption': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Shrug': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Squat': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Front_Dumbbell_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Front_Two-Dumbbell_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Power_Partials': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Side_Laterals_to_Front_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Stiff-Legged_Dumbbell_Deadlift': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Plie_Dumbbell_Squat': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Single_Dumbbell_Raise': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Dumbbell_Bench_Press': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Bench_Press_with_Neutral_Grip': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  Dumbbell_Floor_Press: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Flyes': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Dumbbell_Incline_Row': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Incline_Dumbbell_Press': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 2 },
  'Back_Flyes_-_With_Bands': { anchors: ['fixed post'], supports: [], blocks: [], fixedLoadsKg: [] },
  'External_Rotation_with_Band': { anchors: ['fixed post'], supports: [], blocks: [], fixedLoadsKg: [] },
  'Internal_Rotation_with_Band': { anchors: ['fixed post'], supports: [], blocks: [], fixedLoadsKg: [] },
  'Band_Hip_Adductions': { anchors: ['fixed post'], supports: [], blocks: [], fixedLoadsKg: [] },
  'Barbell_Shrug': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Barbell_Shrug_Behind_The_Back': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Bent_Over_Barbell_Row': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Flutter_Kicks': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [] },
  'Seated_Leg_Tucks': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [] },
  'Close-Grip_Dumbbell_Press': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'One_Arm_Dumbbell_Bench_Press': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'One-Arm_Flat_Bench_Dumbbell_Flye': { anchors: [], supports: ['bench'], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Standing_Concentration_Curl': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Standing_Dumbbell_Triceps_Extension': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Standing_One-Arm_Dumbbell_Triceps_Extension': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  Air_Bike: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  Bodyweight_Squat: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  'Butt-Ups': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  Butt_Lift_Bridge: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  Dead_Bug: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  Glute_Kickback: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  Pushups: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [] },
  Dumbbell_Side_Bend: { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
  'Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension': { anchors: [], supports: [], blocks: [], fixedLoadsKg: [], minimumEquipmentQuantity: 1 },
}

const floorVariationCues: Record<string, string> = {
  'Dumbbell_Floor_Press': 'Lie on the floor holding one dumbbell in each hand with your knees bent. Press both dumbbells up until your arms are extended and lower them until your upper arms rest on the floor. Use a load you can control without a bench.',
  Standing_Dumbbell_Calf_Raise: 'Stand on the flat floor with a dumbbell at each side. Raise both heels under control and lower them back to the floor. Use a load that lets you balance without an elevated surface.',
  'Push-Ups_-_Close_Triceps_Position': 'Place your hands just inside shoulder width and keep your elbows near your sides. Use your knees if needed to keep your torso steady through the prescribed reps.',
}

const ANCHOR_RE =
  /(?:fixed post|secure anchor|anchored|attach.{0,40}(?:post|anchor)|stationary post|pull-up bar|chin-up bar)/i
const SUPPORT_RE =
  /(?:sturdy support|stable support|sturdy object|secure your feet|feet secured|bench|rack at chest height)/i
const BLOCK_RE = /(?:wooden block|\d+[- ]inch block|stand on a block|block under|block beneath)/i
const FIXED_LOAD_RE =
  /(?:fixed|non-adjustable)\s+(?:weight|load)\s+(\d+(?:\.\d+)?)\s*(kg|kgs|lb|lbs|pounds?)/gi
const MIN_QTY_RE = /(?:a dumbbell in each hand|two dumbbells|pair of dumbbells)/i

type SetupRequirements = {
  anchors: string[]
  supports: string[]
  blocks: string[]
  fixedLoadsKg: number[]
  minimumEquipmentQuantity?: number
}

function buildSetupRequirements(exercise: RawCatalogExercise): SetupRequirements {
  const reviewed = reviewedSetup[exercise.sourceKey] ?? {}
  const complete = completeSetup[exercise.sourceKey] ?? {}

  const anchors = complete.anchors ?? reviewed.anchors
  const supports = complete.supports ?? reviewed.supports
  const blocks = complete.blocks ?? reviewed.blocks
  const fixedLoadsKg = complete.fixedLoadsKg ?? reviewed.fixedLoadsKg
  const minQty = complete.minimumEquipmentQuantity ?? reviewed.minimumEquipmentQuantity

  if (anchors && supports && blocks && fixedLoadsKg && minQty !== undefined) {
    return { anchors, supports, blocks, fixedLoadsKg, minimumEquipmentQuantity: minQty }
  }

  const instructions = `${exercise.name} ${exercise.instructions.join(' ')}`
  return {
    anchors: anchors ?? (ANCHOR_RE.test(instructions) ? ['fixed anchor or bar'] : []),
    supports: supports ?? (SUPPORT_RE.test(instructions) ? ['stable support surface'] : []),
    blocks: blocks ?? (BLOCK_RE.test(instructions) ? ['elevated block'] : []),
    fixedLoadsKg:
      fixedLoadsKg ??
      [...instructions.matchAll(FIXED_LOAD_RE)].map(
        (match) => Number(match[1]) * (/^lb/i.test(match[2]) ? 0.45359237 : 1)
      ),
    minimumEquipmentQuantity: minQty ?? (MIN_QTY_RE.test(instructions) ? 2 : undefined),
  }
}

export const exerciseCatalog = rawExerciseCatalog.map((exercise) => ({
  ...exercise,
  floorVariationCue: floorVariationCues[exercise.sourceKey],
  equipment:
    exercise.sourceKey === 'Mountain_Climbers'
      ? ('BODY_ONLY' as const)
      : exercise.sourceKey === 'Seated_Band_Hamstring_Curl'
        ? ('BANDS' as const)
        : exercise.equipment,
  setupReviewStatus: Object.hasOwn(completeSetup, exercise.sourceKey)
    ? ('reviewed' as const)
    : ('unknown' as const),
  get setupRequirements(): SetupRequirements {
    const value = buildSetupRequirements(exercise)
    Object.defineProperty(this, 'setupRequirements', {
      value,
      enumerable: true,
      configurable: true,
    })
    return value
  },
}))
