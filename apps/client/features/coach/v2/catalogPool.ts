import planningMetadata from '../../../lib/data/coach/exercise-planning-metadata.json'
import { exerciseCatalog } from '../../../lib/exercises/catalog'

type Exercise = (typeof exerciseCatalog)[number]
type MovementPattern =
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'carry'
  | 'arm_flexion'
  | 'arm_extension'
  | 'shoulder_isolation'
  | 'leg_isolation'
  | 'calf'
  | 'core'
type Role = 'main_compound' | 'secondary_compound' | 'isolation'
type TrainingArea = 'push' | 'pull' | 'legs' | 'core'
type Focus = Exclude<TrainingArea, 'core'> | 'upper' | 'lower' | 'full_body'

export type Equipment =
  | NonNullable<Exercise['equipment']>
  | 'BENCH'
  | 'INCLINE_BENCH'
  | 'DECLINE_BENCH'
  | 'BACK_SUPPORT_BENCH'
  | 'WEIGHT_PLATES'
  | 'SQUAT_RACK'
  | 'PULL_UP_BAR'
  | 'BAND_ANCHOR'
  | 'LOW_BAND_ANCHOR'
  | 'FOOT_ANCHOR'
  | 'STABLE_SUPPORT'
  | 'ELEVATED_BLOCK'

export type CoachCatalogExercise = Exercise & {
  coachTier: 'core' | 'extended' | 'excluded'
  movementPattern: MovementPattern
  role: Role
  effectiveMechanic: 'COMPOUND' | 'ISOLATION'
  contraindications: string[]
  homeSetupReviewed: boolean
}

type CatalogGroup = {
  movementPattern: MovementPattern
  area: TrainingArea
  role: Role
  contraindications?: readonly string[]
  core?: string
  extended?: string
}

// Each list contains source keys. Grouping by movement and role keeps curation independent
// of the source catalog's force, mechanic, and category labels.
const groups: CatalogGroup[] = [
  {
    movementPattern: 'horizontal_push',
    area: 'push',
    role: 'main_compound',
    core: `
      Barbell_Bench_Press_-_Medium_Grip Barbell_Incline_Bench_Press_-_Medium_Grip
      Dumbbell_Bench_Press Incline_Dumbbell_Press Dumbbell_Floor_Press
      Cable_Chest_Press Machine_Bench_Press
    `,
    extended: `
      Decline_Dumbbell_Bench_Press Dumbbell_Bench_Press_with_Neutral_Grip
      Hammer_Grip_Incline_DB_Bench_Press Incline_Cable_Chest_Press Incline_Dumbbell_Bench_With_Palms_Facing_In
      Leverage_Chest_Press Leverage_Decline_Chest_Press Leverage_Incline_Chest_Press
      Smith_Machine_Bench_Press Smith_Machine_Decline_Press Smith_Machine_Incline_Bench_Press
    `,
  },
  {
    movementPattern: 'horizontal_push',
    area: 'push',
    role: 'main_compound',
    contraindications: ['wrist_extension'],
    core: 'Pushups',
  },
  {
    movementPattern: 'horizontal_push',
    area: 'push',
    role: 'secondary_compound',
    core: 'Close-Grip_Barbell_Bench_Press Dips_-_Chest_Version',
    extended: `
      Alternating_Floor_Press Close-Grip_Dumbbell_Press Decline_Smith_Press Dip_Machine
      Dips_-_Triceps_Version Extended_Range_One-Arm_Kettlebell_Floor_Press Floor_Press
      One-Arm_Kettlebell_Floor_Press One_Arm_Dumbbell_Bench_Press Smith_Machine_Close-Grip_Bench_Press
      Standing_Cable_Chest_Press
    `,
  },
  {
    movementPattern: 'horizontal_push',
    area: 'push',
    role: 'secondary_compound',
    contraindications: ['wrist_extension'],
    core: 'Incline_Push-Up Push-Ups_-_Close_Triceps_Position',
    extended: 'Decline_Push-Up Push-Up_Wide Push_Up_to_Side_Plank Single-Arm_Push-Up',
  },
  {
    movementPattern: 'horizontal_push',
    area: 'push',
    role: 'isolation',
    core: 'Butterfly Cable_Crossover Dumbbell_Flyes Incline_Dumbbell_Flyes',
    extended: `
      Cross_Over_-_With_Bands Decline_Dumbbell_Flyes Flat_Bench_Cable_Flyes Incline_Cable_Flye
      Low_Cable_Crossover One-Arm_Flat_Bench_Dumbbell_Flye Single-Arm_Cable_Crossover
    `,
  },
  {
    movementPattern: 'vertical_push',
    area: 'push',
    role: 'main_compound',
    contraindications: ['overhead'],
    core: 'Standing_Military_Press Dumbbell_Shoulder_Press Standing_Dumbbell_Press Machine_Shoulder_Military_Press',
    extended: `
      Barbell_Shoulder_Press Cable_Shoulder_Press Leverage_Shoulder_Press
      Seated_Dumbbell_Press Smith_Machine_Overhead_Shoulder_Press
    `,
  },
  {
    movementPattern: 'vertical_push',
    area: 'push',
    role: 'secondary_compound',
    contraindications: ['overhead'],
    core: 'Arnold_Dumbbell_Press Dumbbell_One-Arm_Shoulder_Press Shoulder_Press_-_With_Bands',
    extended: `
      Alternating_Cable_Shoulder_Press Alternating_Kettlebell_Press Kettlebell_Arnold_Press
      One-Arm_Kettlebell_Military_Press_To_The_Side Seated_Cable_Shoulder_Press
      Standing_Alternating_Dumbbell_Press Standing_Palm-In_One-Arm_Dumbbell_Press
      Standing_Palms-In_Dumbbell_Press Two-Arm_Kettlebell_Military_Press
    `,
  },
  {
    movementPattern: 'shoulder_isolation',
    area: 'push',
    role: 'isolation',
    core: 'Front_Dumbbell_Raise Lateral_Raise_-_With_Bands Side_Lateral_Raise Standing_Low-Pulley_Deltoid_Raise',
    extended: `
      Alternating_Deltoid_Raise Cable_Seated_Lateral_Raise Dumbbell_Scaption Front_Cable_Raise
      Front_Incline_Dumbbell_Raise Front_Plate_Raise Front_Two-Dumbbell_Raise Lying_One-Arm_Lateral_Raise
      One-Arm_Incline_Lateral_Raise One-Arm_Side_Laterals Seated_Side_Lateral_Raise Single_Dumbbell_Raise
    `,
  },
  {
    movementPattern: 'arm_extension',
    area: 'push',
    role: 'isolation',
    core: 'EZ-Bar_Skullcrusher Triceps_Pushdown Triceps_Pushdown_-_Rope_Attachment Tricep_Dumbbell_Kickback',
    extended: `
      Band_Skull_Crusher Cable_Lying_Triceps_Extension Cable_One_Arm_Tricep_Extension
      Decline_Dumbbell_Triceps_Extension Dumbbell_Tricep_Extension_-Pronated_Grip
      Lying_Dumbbell_Tricep_Extension Lying_Triceps_Press Machine_Triceps_Extension
      One_Arm_Pronated_Dumbbell_Triceps_Extension One_Arm_Supinated_Dumbbell_Triceps_Extension
      Reverse_Grip_Triceps_Pushdown Seated_Bent-Over_One-Arm_Dumbbell_Triceps_Extension
      Seated_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension
      Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension Triceps_Pushdown_-_V-Bar_Attachment
    `,
  },
  {
    movementPattern: 'arm_extension',
    area: 'push',
    role: 'isolation',
    contraindications: ['overhead'],
    core: 'Cable_Rope_Overhead_Triceps_Extension Standing_Dumbbell_Triceps_Extension',
    extended: `
      Cable_Incline_Triceps_Extension Dumbbell_One-Arm_Triceps_Extension Incline_Barbell_Triceps_Extension
      Kettlebell_Overhead_Triceps_Extension Kneeling_Cable_Triceps_Extension Low_Cable_Triceps_Extension
      Seated_Triceps_Press Standing_Low-Pulley_One-Arm_Triceps_Extension
      Standing_One-Arm_Dumbbell_Triceps_Extension Standing_Overhead_Barbell_Triceps_Extension
    `,
  },
  {
    movementPattern: 'horizontal_pull',
    area: 'pull',
    role: 'main_compound',
    core: 'Bent_Over_Barbell_Row Bent_Over_Two-Dumbbell_Row Seated_Cable_Rows T-Bar_Row_with_Handle',
    extended: 'Leverage_Iso_Row Reverse_Grip_Bent-Over_Rows Smith_Machine_Bent_Over_Row',
  },
  {
    movementPattern: 'horizontal_pull',
    area: 'pull',
    role: 'secondary_compound',
    core: 'Dumbbell_Incline_Row Lying_T-Bar_Row One-Arm_Dumbbell_Row One-Arm_Kettlebell_Row',
    extended: `
      Alternating_Kettlebell_Row Barbell_Rear_Delt_Row Bent_Over_One-Arm_Long_Bar_Row
      Bent_Over_Two-Arm_Long_Bar_Row Bent_Over_Two-Dumbbell_Row_With_Palms_In Cable_Rope_Rear-Delt_Rows
      Elevated_Cable_Rows Face_Pull Incline_Bench_Pull Inverted_Row Kneeling_High_Pulley_Row
      Kneeling_Single-Arm_High_Pulley_Row One-Arm_Long_Bar_Row Seated_One-arm_Cable_Pulley_Rows
      Shotgun_Row Suspended_Row Two-Arm_Kettlebell_Row
    `,
  },
  {
    movementPattern: 'vertical_pull',
    area: 'pull',
    role: 'main_compound',
    contraindications: ['overhead'],
    core: 'Chin-Up Close-Grip_Front_Lat_Pulldown Pullups Wide-Grip_Lat_Pulldown',
    extended: 'Leverage_High_Row V-Bar_Pulldown Weighted_Pull_Ups',
  },
  {
    movementPattern: 'vertical_pull',
    area: 'pull',
    role: 'secondary_compound',
    contraindications: ['overhead'],
    core: 'Band_Assisted_Pull-Up One_Arm_Lat_Pulldown Underhand_Cable_Pulldowns',
    extended: 'Full_Range-Of-Motion_Lat_Pulldown Mixed_Grip_Chin V-Bar_Pullup',
  },
  {
    movementPattern: 'vertical_pull',
    area: 'pull',
    role: 'isolation',
    contraindications: ['overhead'],
    core: 'Straight-Arm_Pulldown',
    extended: 'Rope_Straight-Arm_Pulldown Scapular_Pull-Up',
  },
  {
    movementPattern: 'shoulder_isolation',
    area: 'pull',
    role: 'isolation',
    core: 'Band_Pull_Apart Cable_Rear_Delt_Fly Dumbbell_Shrug Reverse_Flyes Reverse_Machine_Flyes',
    extended: `
      Back_Flyes_-_With_Bands Barbell_Shrug Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench
      Bent_Over_Low-Pulley_Side_Lateral Cable_Shrugs Dumbbell_Lying_Rear_Lateral_Raise
      External_Rotation_with_Band External_Rotation_with_Cable Leverage_Shrug Lying_Rear_Delt_Raise
      Seated_Bent-Over_Rear_Delt_Raise
    `,
  },
  {
    movementPattern: 'arm_flexion',
    area: 'pull',
    role: 'isolation',
    core: `
      Barbell_Curl Cable_Hammer_Curls_-_Rope_Attachment Concentration_Curls Dumbbell_Bicep_Curl
      EZ-Bar_Curl Hammer_Curls Incline_Dumbbell_Curl Preacher_Curl Standing_Biceps_Cable_Curl
    `,
    extended: `
      Alternate_Hammer_Curl Alternate_Incline_Dumbbell_Curl Cable_Preacher_Curl Close-Grip_EZ_Bar_Curl
      Close-Grip_Standing_Barbell_Curl Cross_Body_Hammer_Curl Drag_Curl Dumbbell_Alternate_Bicep_Curl
      Dumbbell_Prone_Incline_Curl Incline_Hammer_Curls Lying_Cable_Curl Machine_Bicep_Curl Machine_Preacher_Curls
      One_Arm_Dumbbell_Preacher_Curl Preacher_Hammer_Dumbbell_Curl Reverse_Barbell_Curl Reverse_Cable_Curl
      Seated_Dumbbell_Curl Spider_Curl Standing_Concentration_Curl Standing_Dumbbell_Reverse_Curl
      Standing_One-Arm_Cable_Curl Two-Arm_Dumbbell_Preacher_Curl Wide-Grip_Standing_Barbell_Curl Zottman_Curl
    `,
  },
  {
    movementPattern: 'carry',
    area: 'pull',
    role: 'secondary_compound',
    extended: 'Farmers_Walk',
  },
  {
    movementPattern: 'squat',
    area: 'legs',
    role: 'main_compound',
    contraindications: ['knee_flexion'],
    core: 'Barbell_Squat Dumbbell_Squat Front_Barbell_Squat Goblet_Squat Hack_Squat Leg_Press',
    extended: `
      Barbell_Full_Squat Barbell_Hack_Squat Box_Squat Front_Squats_With_Two_Kettlebells Lying_Machine_Squat
      Narrow_Stance_Hack_Squats Narrow_Stance_Leg_Press Smith_Machine_Squat Wide_Stance_Barbell_Squat
    `,
  },
  {
    movementPattern: 'squat',
    area: 'legs',
    role: 'main_compound',
    contraindications: ['knee_flexion', 'wrist_extension'],
    extended: 'Front_Squat_Clean_Grip',
  },
  {
    movementPattern: 'squat',
    area: 'legs',
    role: 'secondary_compound',
    contraindications: ['knee_flexion'],
    core: 'Bodyweight_Squat',
    extended: `
      Barbell_Squat_To_A_Bench Dumbbell_Squat_To_A_Bench Plie_Dumbbell_Squat
      Single-Leg_High_Box_Squat Squats_-_With_Bands Zercher_Squats
    `,
  },
  {
    movementPattern: 'lunge',
    area: 'legs',
    role: 'secondary_compound',
    contraindications: ['knee_flexion'],
    core: 'Dumbbell_Lunges Dumbbell_Rear_Lunge Dumbbell_Step_Ups Split_Squat_with_Dumbbells',
    extended: `
      Barbell_Lunge Barbell_Side_Split_Squat Barbell_Step_Ups Barbell_Walking_Lunge Bodyweight_Walking_Lunge
      Elevated_Back_Lunge Smith_Single-Leg_Split_Squat
    `,
  },
  {
    movementPattern: 'hinge',
    area: 'legs',
    role: 'main_compound',
    core: 'Barbell_Hip_Thrust Romanian_Deadlift Stiff-Legged_Dumbbell_Deadlift',
    extended: 'Smith_Machine_Stiff-Legged_Deadlift',
  },
  {
    movementPattern: 'hinge',
    area: 'legs',
    role: 'main_compound',
    contraindications: ['knee_flexion'],
    core: 'Barbell_Deadlift Trap_Bar_Deadlift',
    extended: 'Deficit_Deadlift Leverage_Deadlift Sumo_Deadlift',
  },
  {
    movementPattern: 'hinge',
    area: 'legs',
    role: 'secondary_compound',
    core: 'Butt_Lift_Bridge Kettlebell_One-Legged_Deadlift Pull_Through Single_Leg_Glute_Bridge',
    extended: `
      Band_Good_Morning Barbell_Glute_Bridge Cable_Deadlifts Good_Morning
      Hip_Lift_with_Band Hyperextensions_Back_Extensions Rack_Pulls Stiff-Legged_Barbell_Deadlift
    `,
  },
  {
    movementPattern: 'leg_isolation',
    area: 'legs',
    role: 'isolation',
    contraindications: ['knee_flexion'],
    core: 'Leg_Extensions Lying_Leg_Curls Seated_Leg_Curl',
    extended:
      'Ball_Leg_Curl Glute_Ham_Raise Seated_Band_Hamstring_Curl Single-Leg_Leg_Extension Standing_Leg_Curl',
  },
  {
    movementPattern: 'leg_isolation',
    area: 'legs',
    role: 'isolation',
    core: 'Thigh_Abductor Thigh_Adductor',
    extended:
      'Band_Hip_Adductions Cable_Hip_Adduction Hip_Extension_with_Bands Monster_Walk One-Legged_Cable_Kickback',
  },
  {
    movementPattern: 'leg_isolation',
    area: 'legs',
    role: 'isolation',
    contraindications: ['wrist_extension'],
    core: 'Glute_Kickback',
  },
  {
    movementPattern: 'calf',
    area: 'legs',
    role: 'isolation',
    core: 'Seated_Calf_Raise Standing_Calf_Raises Standing_Dumbbell_Calf_Raise',
    extended: `
      Barbell_Seated_Calf_Raise Calf_Press Calf_Press_On_The_Leg_Press_Machine Calf_Raises_-_With_Bands
      Dumbbell_Seated_One-Leg_Calf_Raise Smith_Machine_Calf_Raise Standing_Barbell_Calf_Raise
    `,
  },
  {
    movementPattern: 'core',
    area: 'core',
    role: 'isolation',
    contraindications: ['spinal_flexion'],
    core: 'Cable_Crunch Crunches Reverse_Crunch',
    extended: `
      3_4_Sit-Up Ab_Crunch_Machine Air_Bike Alternate_Heel_Touchers Bent-Knee_Hip_Raise Cable_Reverse_Crunch
      Cable_Seated_Crunch Cross-Body_Crunch Decline_Crunch Elbow_to_Knee Exercise_Ball_Crunch
      Jackknife_Sit-Up Oblique_Crunches_-_On_The_Floor Tuck_Crunch Weighted_Crunches
    `,
  },
  {
    movementPattern: 'core',
    area: 'core',
    role: 'isolation',
    contraindications: ['spinal_flexion', 'overhead'],
    extended: 'Crunch_-_Hands_Overhead Hanging_Leg_Raise',
  },
  {
    movementPattern: 'core',
    area: 'core',
    role: 'isolation',
    core: 'Dead_Bug Pallof_Press Plank',
    extended: 'Dumbbell_Side_Bend Pallof_Press_With_Rotation Standing_Cable_Wood_Chop',
  },
  {
    movementPattern: 'core',
    area: 'core',
    role: 'secondary_compound',
    contraindications: ['overhead'],
    extended: 'Ab_Roller Barbell_Ab_Rollout_-_On_Knees',
  },
]

type EligibleExercise = CoachCatalogExercise & { coachTier: 'core' | 'extended' }
const catalogBySourceKey = new Map(
  exerciseCatalog.map((exercise) => [exercise.sourceKey, exercise])
)
const metadataBySourceKey = new Map(planningMetadata.map((entry) => [entry.sourceKey, entry]))

const entries = (['core', 'extended'] as const).flatMap((coachTier) =>
  groups.flatMap(({ movementPattern, role, area, contraindications = [], ...keys }) => {
    const sourceKeys = keys[coachTier]?.trim().split(/\s+/) ?? []
    return sourceKeys.flatMap((sourceKey) => {
      const source = catalogBySourceKey.get(sourceKey)
      if (!source || source.retired || !source.instructions.some((step) => step.trim())) return []
      const exercise: EligibleExercise = {
        ...source,
        coachTier,
        movementPattern,
        role,
        effectiveMechanic: role === 'isolation' ? 'ISOLATION' : 'COMPOUND',
        contraindications: [...contraindications],
        homeSetupReviewed: source.setupReviewStatus === 'reviewed',
      }
      return [{ exercise, area }]
    })
  })
)

export function getCoachCatalog(): CoachCatalogExercise[] {
  return entries.map(({ exercise }) => exercise)
}

type FilterOptions = {
  // An equipment kind grants access to the usual setup for that implement, e.g. a pair of dumbbells.
  equipment: 'full_gym' | 'bodyweight' | readonly Equipment[]
  excludeContraindications?: readonly string[]
  excludeIds?: readonly string[]
  level?: NonNullable<Exercise['level']>
  focus?: Focus
}

const anchorEquipment: Partial<Record<string, Equipment>> = {
  'bench press rack': 'SQUAT_RACK',
  'fixed anchor': 'BAND_ANCHOR',
  'fixed post': 'BAND_ANCHOR',
  'low anchor': 'LOW_BAND_ANCHOR',
  rack: 'SQUAT_RACK',
}
const supportEquipment: Partial<Record<string, Equipment>> = {
  bench: 'BENCH',
  'flat bench': 'BENCH',
  'secured feet': 'FOOT_ANCHOR',
  'stable support surface': 'STABLE_SUPPORT',
}
const blockEquipment: Partial<Record<string, Equipment>> = { 'elevated block': 'ELEVATED_BLOCK' }

function isHomeFeasible(exercise: CoachCatalogExercise, inventory: ReadonlySet<string>): boolean {
  if (!exercise.homeSetupReviewed) return false

  const { equipment, setupRequirements, sourceKey } = exercise
  if (equipment && equipment !== 'BODY_ONLY' && !inventory.has(equipment)) return false
  if ((equipment === 'BARBELL' || equipment === 'E_Z_CURL_BAR') && !inventory.has('WEIGHT_PLATES'))
    return false
  const availableQuantity = equipment === 'DUMBBELL' || equipment === 'KETTLEBELLS' ? 2 : 1
  if ((setupRequirements.minimumEquipmentQuantity ?? 1) > availableQuantity) return false

  const has = (required: string | undefined) => required !== undefined && inventory.has(required)
  const hasSupport = (support: string) => {
    if (support === 'bench' && /\bincline\b/i.test(exercise.name)) return has('INCLINE_BENCH')
    if (support === 'bench' && /\bdecline\b/i.test(exercise.name)) return has('DECLINE_BENCH')
    return has(supportEquipment[support])
  }
  const additionalEquipment = metadataBySourceKey.get(sourceKey)?.equipment ?? []
  return (
    additionalEquipment.every(has) &&
    setupRequirements.anchors.every((anchor) => has(anchorEquipment[anchor])) &&
    setupRequirements.supports.every(hasSupport) &&
    setupRequirements.blocks.every((block) => has(blockEquipment[block])) &&
    setupRequirements.fixedLoadsKg.length === 0
  )
}

const focusAreas: Record<Focus, readonly TrainingArea[]> = {
  push: ['push'],
  pull: ['pull'],
  legs: ['legs'],
  upper: ['push', 'pull'],
  lower: ['legs'],
  full_body: ['push', 'pull', 'legs', 'core'],
}
const levelRank = { BEGINNER: 1, INTERMEDIATE: 2, EXPERT: 3 }

export function filterCoachCatalog(options: FilterOptions): CoachCatalogExercise[] {
  const { equipment, focus = 'full_body', level, excludeContraindications, excludeIds } = options
  const inventory =
    equipment === 'full_gym'
      ? null
      : new Set<Equipment>(equipment === 'bodyweight' ? [] : equipment)
  const excludedTags = new Set(excludeContraindications)
  const excludedIds = new Set(excludeIds)

  return entries
    .filter(
      ({ exercise, area }) =>
        focusAreas[focus].includes(area) &&
        (!level || (exercise.level !== null && levelRank[exercise.level] <= levelRank[level])) &&
        !excludedIds.has(exercise.id) &&
        !exercise.contraindications.some((tag) => excludedTags.has(tag)) &&
        (inventory === null || isHomeFeasible(exercise, inventory))
    )
    .map(({ exercise }) => exercise)
}

const aliases: Partial<Record<string, readonly string[]>> = {
  'Barbell_Bench_Press_-_Medium_Grip': [
    'bench press',
    'barbell bench press',
    'flat barbell bench press',
  ],
  'Barbell_Incline_Bench_Press_-_Medium_Grip': [
    'incline bench press',
    'incline barbell bench press',
  ],
  'Bent_Over_Two-Dumbbell_Row': ['dumbbell row', 'bent over dumbbell row'],
  Butterfly: ['pec deck', 'machine chest fly'],
  Cable_Rear_Delt_Fly: ['rear delt cable fly'],
  'Dips_-_Chest_Version': ['dip', 'chest dip'],
  'Dips_-_Triceps_Version': ['triceps dip'],
  Dumbbell_Incline_Row: ['chest supported row', 'chest supported dumbbell row'],
  'EZ-Bar_Skullcrusher': ['skull crusher', 'skullcrusher', 'ez bar skull crusher'],
  Farmers_Walk: ['farmer carry', 'farmers carry', 'farmer walk'],
  Front_Barbell_Squat: ['front squat', 'barbell front squat'],
  Lying_Leg_Curls: ['prone leg curl', 'lying hamstring curl'],
  'Lying_T-Bar_Row': ['chest supported t bar row'],
  'One-Arm_Dumbbell_Row': ['single arm dumbbell row'],
  Reverse_Machine_Flyes: ['reverse pec deck', 'machine rear delt fly'],
  Romanian_Deadlift: ['rdl', 'barbell rdl'],
  Split_Squat_with_Dumbbells: ['bulgarian split squat', 'dumbbell bulgarian split squat'],
  Standing_Biceps_Cable_Curl: ['cable curl', 'standing cable curl'],
  'Standing_Low-Pulley_Deltoid_Raise': ['cable lateral raise'],
  Standing_Military_Press: ['ohp', 'overhead press', 'military press', 'barbell overhead press'],
  'Stiff-Legged_Dumbbell_Deadlift': ['dumbbell rdl', 'dumbbell romanian deadlift'],
  'T-Bar_Row_with_Handle': ['t bar row'],
  Trap_Bar_Deadlift: ['hex bar deadlift'],
  Triceps_Pushdown: ['pushdown', 'cable pushdown'],
  'Triceps_Pushdown_-_Rope_Attachment': ['rope pushdown', 'rope triceps pushdown'],
  'Wide-Grip_Lat_Pulldown': ['lat pulldown'],
}

const normalizedWords: Partial<Record<string, string>> = {
  db: 'dumbbell',
  dumbbells: 'dumbbell',
  bb: 'barbell',
  biceps: 'bicep',
  triceps: 'tricep',
  curls: 'curl',
  dips: 'dip',
  extensions: 'extension',
  flyes: 'fly',
  flies: 'fly',
  lunges: 'lunge',
  presses: 'press',
  pulldowns: 'pulldown',
  pushdowns: 'pushdown',
  raises: 'raise',
  rows: 'row',
  shrugs: 'shrug',
  squats: 'squat',
}

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\b(pull|chin|push) ?ups?\b/g, '$1 up')
    .replace(/\b(pull|push) downs?\b/g, '$1down')
    .split(' ')
    .map((word) => (Object.hasOwn(normalizedWords, word) ? normalizedWords[word] : word))
    .join(' ')
}

type CatalogResolution =
  | { kind: 'match'; exercise: CoachCatalogExercise }
  | { kind: 'ambiguous'; choices: CoachCatalogExercise[] }
  | { kind: 'none'; suggestions: CoachCatalogExercise[] }

// Allow one insertion, deletion, substitution, or adjacent transposition in a single word.
function isOneEdit(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false
  let at = 0
  while (at < left.length && left[at] === right[at]) at++
  if (left.length > right.length) return left.slice(at + 1) === right.slice(at)
  if (right.length > left.length) return left.slice(at) === right.slice(at + 1)
  return (
    left.slice(at + 1) === right.slice(at + 1) ||
    (left[at] === right[at + 1] &&
      left[at + 1] === right[at] &&
      left.slice(at + 2) === right.slice(at + 2))
  )
}

export function resolveCatalogExercise(
  query: string,
  pool: readonly CoachCatalogExercise[] = getCoachCatalog()
): CatalogResolution {
  const literal = query.trim().toLowerCase()
  const target = normalize(query)
  if (!target) return { kind: 'none', suggestions: [] }

  const candidates = pool.filter(
    (exercise) => exercise.coachTier !== 'excluded' && !exercise.retired
  )
  const resolved = (matches: CoachCatalogExercise[]): CatalogResolution =>
    matches.length === 1
      ? { kind: 'match', exercise: matches[0] }
      : { kind: 'ambiguous', choices: matches }

  const identity = candidates.find(
    ({ id, sourceKey }) => id.toLowerCase() === literal || sourceKey.toLowerCase() === literal
  )
  if (identity) return { kind: 'match', exercise: identity }
  const exactNames = candidates.filter(({ name }) => name.toLowerCase() === literal)
  if (exactNames.length) return resolved(exactNames)

  const names = candidates.map((exercise) => ({
    exercise,
    labels: [
      exercise.name,
      ...(metadataBySourceKey.get(exercise.sourceKey)?.aliases ?? []),
      ...(aliases[exercise.sourceKey] ?? []),
    ].map(normalize),
  }))
  const exact = names
    .filter(({ labels }) => labels.includes(target))
    .map(({ exercise }) => exercise)
  if (exact.length) return resolved(exact)

  const partial = names
    .filter(({ labels }) => labels.some((label) => ` ${label} `.includes(` ${target} `)))
    .map(({ exercise }) => exercise)
  if (partial.length > 1) return { kind: 'ambiguous', choices: partial }
  if (partial.length === 1 || target.length < 5) return { kind: 'none', suggestions: partial }

  const words = target.split(' ')
  const vocabulary = new Set(
    names.flatMap(({ labels }) => labels.flatMap((label) => label.split(' ')))
  )
  const fuzzy = names
    .filter(({ labels }) =>
      labels.some((label) => {
        const labelWords = label.split(' ')
        if (labelWords.length !== words.length) return false
        const differences = words.flatMap((word, i) => (word === labelWords[i] ? [] : [i]))
        if (differences.length !== 1) return false
        const [i] = differences
        const word = words[i]
        return (
          word.length >= 4 &&
          labelWords[i].length >= 4 &&
          /^[a-z]+$/.test(word) &&
          !vocabulary.has(word) &&
          isOneEdit(word, labelWords[i])
        )
      })
    )
    .map(({ exercise }) => exercise)
  return fuzzy.length ? resolved(fuzzy) : { kind: 'none', suggestions: [] }
}
