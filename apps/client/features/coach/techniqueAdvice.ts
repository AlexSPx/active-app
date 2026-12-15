import { exerciseCatalog } from '../../lib/exercises/catalog'
import { catalogExerciseAliases, normalizeHistoryName } from './historyQuery'

const technique = /\b(?:form|technique|cues?|pointers?|how (?:do|should|can) i (?:do|perform|execute)|properly|correctly|what (?:should|do) i (?:focus on|think about|watch for)|(?:what|thing) to (?:focus on|think about|watch for))\b/
const topics = [
  ['hinge', /\b(?:hips?|hinge|fold|knees?|shins?)\b/],
  ['depth', /\b(?:depth|deep|range of motion|how far|bottom)\b/],
  ['torso', /\b(?:torso|posture|chest|lower back|upright|lean\w*|swing\w*|rock\w*|sag\w*|upper body|trunk|belly|arch\w*)\b/],
  ['arms', /\b(?:elbows?|arms?|forearms?|shoulders?|tuck\w*|flar\w*)\b/],
  ['placement', /\b(?:feet|foot|stance|toes?|ankles?)\b/],
  ['descent', /\b(?:lower(?! back)\w*|descent|way down|eccentric|going down|go down)\b/],
  ['return', /\b(?:return\w*|back down|back to (?:the )?start)\b/],
  ['ascent', /\b(?:press up|pull up|way up|ascent|top|finish|launch\w*)\b/],
  ['breathing', /\b(?:breath\w*|inhal\w*|exhal\w*)\b/],
  ['lockout', /\b(?:lockout|lock(?:ing)?(?: out)?)\b/],
  ['hands', /\b(?:wrists?|grip|palms?|hands?|fists?)\b/],
  ['direction', /\b(?:aim\w*|where (?:should|do|are)|which way)\b/],
  ['core', /\b(?:core|brac\w*|(?:my|your) middle|rotat\w*|twist\w*|turn (?:me|away|toward)|stay square)\b/],
  ['tempo', /\b(?:tempo|speed|fast|slow\w*)\b/],
] as const
type Topic = (typeof topics)[number][0]
type Cue = { text: string; topics: Topic[] }

// Reviewed paraphrases for cues whose meaning depends on more than a clean catalog sentence.
const cues: Record<string, Cue[]> = {
  Pallof_Press: [
    { text: 'Brace your core and keep your torso facing forward as you press both hands away from your chest.', topics: ['core', 'hands', 'torso', 'arms'] },
  ],
  Seated_Leg_Curl: [
    { text: 'Keep your torso still against the back pad as you bend your knees to curl the lever.', topics: ['torso', 'hinge'] },
  ],
  'Step-up_with_Knee_Raise': [
    { text: 'Stand up by extending the hip and knee of the leg planted on the box, then lift the trailing knee.', topics: ['placement', 'hinge', 'ascent'] },
  ],
  Seated_Side_Lateral_Raise: [
    { text: 'Keep your torso still and raise the dumbbells out to the sides with a slight bend in your elbows.', topics: ['torso', 'arms', 'ascent'] },
  ],
  Standing_Calf_Raises: [
    { text: 'Raise and lower your heels by moving at your ankles, keeping a soft, steady bend in your knees.', topics: ['hinge', 'placement', 'ascent', 'descent', 'lockout'] },
  ],
  Romanian_Deadlift: [
    { text: 'Push your hips back as you lower, keeping a slight bend in your knees.', topics: ['hinge', 'descent'] },
    { text: 'Keep your back straight as you push your hips back to lower the bar.', topics: ['torso', 'hinge', 'descent'] },
  ],
  Goblet_Squat: [
    { text: 'Keep your chest up and your back straight as you squat down.', topics: ['torso'] },
  ],
  Barbell_Squat: [
    { text: 'Start with your feet about shoulder-width apart and your toes angled slightly out.', topics: ['placement'] },
    { text: 'Bend your hips and knees together to lower under control.', topics: ['hinge', 'descent'] },
    { text: 'Keep your back straight as you bend at the hips and knees.', topics: ['torso', 'hinge', 'descent'] },
  ],
  Front_Barbell_Squat: [
    { text: 'Keep your elbows high so your upper arms stay just above parallel to the floor.', topics: ['arms'] },
  ],
  Trap_Bar_Deadlift: [
    { text: 'Push through your heels and extend your hips and knees as you stand.', topics: ['hinge', 'ascent', 'placement'] },
    { text: 'Lower the bar to the ground under control.', topics: ['descent', 'return'] },
  ],
  Plank: [
    { text: 'Keep your body in a straight line as you hold the position.', topics: ['torso', 'hinge'] },
    { text: 'Set your elbows directly under your shoulders.', topics: ['arms'] },
  ],
  Pushups: [
    { text: 'Lower your chest until it nearly touches the floor.', topics: ['depth', 'descent'] },
    { text: 'Breathe out as you press away from the floor.', topics: ['breathing'] },
  ],
  Pullups: [
    { text: 'Drive your upper arms down and back to pull yourself up.', topics: ['arms', 'ascent'] },
    { text: 'Keep your torso steady as you pull up.', topics: ['torso', 'ascent'] },
  ],
  Seated_Cable_Rows: [
    { text: 'Keep your torso still as you pull the handles toward your abdomen.', topics: ['torso'] },
    { text: 'Keep your upper arms close to your sides as you pull.', topics: ['arms'] },
  ],
  Dumbbell_Bicep_Curl: [
    { text: 'Keep your upper arms still and your elbows close to your sides as you curl.', topics: ['arms', 'torso'] },
    { text: 'Lower the dumbbells slowly back to the starting position.', topics: ['descent'] },
  ],
  Dumbbell_Floor_Press: [
    { text: 'Lower until your upper arms touch the floor, then pause briefly.', topics: ['depth', 'descent'] },
  ],
  Dumbbell_Bench_Press: [
    { text: 'Lie on a flat bench and hold the dumbbells at shoulder width just to the sides of your chest with your palms facing away from you.', topics: ['placement', 'hands', 'arms'] },
    { text: 'Breathe out as you press the dumbbells up.', topics: ['breathing', 'ascent'] },
    { text: 'Lower the dumbbells slowly and keep them under control.', topics: ['descent', 'return', 'tempo'] },
  ],
  'Barbell_Bench_Press_-_Medium_Grip': [
    { text: 'Lower the bar slowly toward the middle of your chest.', topics: ['descent', 'depth'] },
    { text: 'Breathe out as you press the bar back up.', topics: ['breathing'] },
  ],
  Dumbbell_Lunges: [
    { text: 'Keep your torso upright as you step forward and lower.', topics: ['torso', 'descent'] },
  ],
  Leg_Press: [
    { text: 'Place your feet about shoulder-width apart on the platform.', topics: ['placement'] },
    { text: 'Keep a slight bend in your knees at the top of the press.', topics: ['hinge', 'ascent', 'lockout'] },
  ],
  Bent_Over_Barbell_Row: [
    { text: 'Keep your torso still as you pull the bar toward you.', topics: ['torso'] },
    { text: 'Keep your elbows close to your sides as you pull.', topics: ['arms'] },
  ],
  Single_Leg_Glute_Bridge: [
    { text: 'Drive through the heel of your planted foot to lift your hips.', topics: ['placement', 'hinge', 'ascent'] },
  ],
  Dumbbell_Shoulder_Press: [
    { text: 'Lower the dumbbells slowly back to shoulder height.', topics: ['descent'] },
    { text: 'Breathe out as you press the dumbbells up.', topics: ['breathing'] },
  ],
}

const aliases: Record<string, string> = {
  rdl: 'Romanian_Deadlift',
  'barbell romanian deadlift': 'Romanian_Deadlift',
  'hex bar deadlift': 'Trap_Bar_Deadlift',
  'forearm plank': 'Plank',
  'seated cable row': 'Seated_Cable_Rows',
  'dumbbell biceps curl': 'Dumbbell_Bicep_Curl',
  'pallof': 'Pallof_Press',
  'rope face pull': 'Face_Pull',
}
const families = ['bench press', 'deadlift', 'squat', 'row', 'shoulder press', 'curl', 'lunge', 'lat pulldown', 'chest press', 'calf raise', 'step up', 'lateral raise', 'side plank', 'high plank', 'straight arm plank', 'close push up', 'close pull up']
const normalize = (text: string) => normalizeHistoryName(text)
  .replace(/\bdbs?\b/g, 'dumbbell')
  .replace(/\bbbs?\b/g, 'barbell')
  .replace(/\bkbs?\b/g, 'kettlebell')
  .replace(/\bbiceps?\b/g, 'bicep')
  .replace(/\bpush ?ups?\b/g, 'push up')
  .replace(/\bstep ?ups?\b/g, 'step up')
  .replace(/\bbox step up\b/g, 'step up')
  .replace(/\bwith the\b/g, 'with')
  .replace(/\b(curl|row|squat|lunge|deadlift|plank|pulldown|bridge|raise|pull|kickback|crossover|swing)s\b/g, '$1')
  .replace(/\bfly(?:s|es)\b/g, 'fly')
  .replace(/\bfoot plate\b/g, 'footplate')
  .replace(/\bcrunches\b/g, 'crunch')
  .replace(/\bpresses\b/g, 'press')
  .replace(/\b(?:dumbbell )?side (?:lateral )?raise\b/g, 'side lateral raise')

type Exercise = (typeof exerciseCatalog)[number]
export function exactTechniqueExercise(value: string, catalog: readonly Exercise[] = exerciseCatalog): Exercise {
  const choice = value.trim()
  const byId = catalog.find(exercise => exercise.id === choice)
  if (byId) return byId
  const matches = catalog.filter(exercise => exercise.name.toLowerCase() === choice.toLowerCase())
  if (matches.length > 1) {
    throw new Error(`Several exercises are named “${choice}”. Which catalog ID do you mean? ${matches.map(exercise => exercise.id).join(', ')}`)
  }
  const [exercise] = matches
  if (!exercise) throw new Error('Which catalog exercise do you mean? Pass an exact catalog ID or display name.')
  return exercise
}

const catalogByKey = new Map(exerciseCatalog.map(exercise => [exercise.sourceKey, exercise]))
const identities = new Map<string, Set<Exercise | null>>()
for (const [name, exercise] of [
  ...exerciseCatalog.map(entry => [entry.name, entry] as const),
  ...catalogExerciseAliases.map(({ alias, sourceKey }) => [alias, catalogByKey.get(sourceKey)] as const),
  ...exerciseCatalog.flatMap(entry => {
    const name = normalize(entry.name)
    const [tool, ...movement] = name.split(' ')
    const reordered = /^(?:cable|barbell|dumbbell|kettlebell|machine|band)$/.test(tool) && movement.length >= 2
      ? [`${movement.join(' ')} on the ${tool}`, `${movement.join(' ')} with a ${tool}`]
      : []
    if (entry.equipment === 'MACHINE' && /\bsit down on\b/i.test(entry.instructions[0] ?? '')) {
      reordered.push(`seated ${name}`)
    }
    return reordered.map(phrase => [phrase, entry] as const)
  }),
  ...Object.entries(aliases).map(([name, key]) => [name, catalogByKey.get(key)] as const),
  ...families.map(name => [name, null] as const),
]) {
  if (exercise === undefined) continue
  const phrase = normalize(name)
  const entries = identities.get(phrase) ?? new Set<Exercise | null>()
  entries.add(exercise)
  identities.set(phrase, entries)
}
const phrases = [...identities].sort(([a], [b]) => b.length - a.length)
const question = /\b(?:how|where|which|what|should|do|does|can|could|give me|show me|tell me)\b/
const otherIntent = /\b(?:logged|recorded|history|progress(?:ion)?|last (?:time|session|workout)|workout plan|program\w*|substitut\w*|alternativ\w*|instead of|replace|how much (?:load|weight)|what (?:load|weight)|kg|lbs?|how many (?:sets|reps)|rest between|warm up|warmup|supplements?|creatine|protein|medic\w*|pain\w*|hurt\w*|injur\w*|numb(?:ness)?|tingl\w*|cramp\w*|tender\w*|stiff\w*|pinch\w*|twinge\w*|swell\w*|swollen|sharp|dizzy|spreadsheet|glossary|spelling)\b/
const unsupported = /\b(?:target muscles?|what muscles?|which muscles?|benefits?|activation|how (?:long|many seconds|many minutes)|where (?:should|do) i feel|balance|track\w*|bar path)\b/
const setting = /\b(?:notch|dial|pin (?:setting|position)|numbered|setting|how many (?:inches|degrees)|how (?:high|low)\b.{0,40}\b(?:seat|pad|pulley|bench|platform|box)|(?:which|what|how high)\b.{0,30}\b(?:height|hole|slot|angle)|(?:lap|thigh|shoulder) pad.{0,25}\b(?:adjust|set))\b/
const variant = /\b(?:smith|assisted|weighted|neutral grip|bear|wall|diamond|archer|rings?|plyo\w*|reverse|incline|decline|seated|standing|sitting|lying|prone|supine|wide|narrow|alternate|alternating|unilateral|bilateral|close grip|close stance|single leg|single arm|one arm|one leg|one handed|one foot|two arm|split|deficit|stiff leg\w*|snatch|sumo|conventional|paused|elevated|feet up|kneeling|on (?:my |the )?(?:knees|elbows|forearms)|(?:hands?|feet) elevated|(?:front|back|high|low) (?:bar|grip|stance))\b/
const equipment = [
  ['CABLE', /\b(?:cable(?: tower)?|pulley)\b/],
  ['MACHINE', /\b(?:machine)\b/],
  ['DUMBBELL', /\bdumbbells?\b/],
  ['BARBELL', /\bbarbells?\b/],
  ['BANDS', /\b(?:resistance )?bands?\b/],
  ['KETTLEBELLS', /\bkettlebells?\b/],
] as const
const phase = /\b(?:lift|lower|raise|pull|press|bend|extend|push|curl|keep|maintain|drive|return|hold|bring|step|roll|move|spread|place)\w*\b/i
const unsuitable = /\b(?:\d+|inches|degrees|seconds|minutes|repetitions|recommended amount|repeat|failure|as (?:high|deep|far) as (?:possible|you can)|pouring|explosiv\w*|aggressive\w*|hold your breath|select the (?:load|weight|resistance))\b/i
const direction = /\b(?:towards?|away from|separat\w*|out to|facing|edge|under|above|along|down|up)\b/i
const overviewFiller = /^(?:this (?:will be|is) your starting position|note(?: on [^:]+)?:|caution:|variation:)/i
const overviewContinuation = /^(?:continue|then|once|after|finally|now)\b/i
const suggestionStopwords = new Set([
  'how', 'do', 'does', 'did', 'should', 'can', 'could', 'would', 'to', 'for', 'on', 'in', 'of', 'with', 'at', 'by',
  'the', 'an', 'my', 'your', 'me', 'give', 'show', 'tell', 'any', 'some', 'form', 'technique', 'cue', 'cues', 'tip',
  'tips', 'pointer', 'pointers', 'perform', 'execute', 'properly', 'correctly', 'what', 'where', 'which', 'when',
  'why', 'watch', 'focus', 'think', 'about', 'during', 'while', 'is', 'are', 'put', 'keep', 'hands', 'hand', 'feet',
  'foot', 'elbows', 'elbow', 'knees', 'knee', 'hips', 'hip', 'back', 'chest', 'shoulders', 'shoulder', 'arms', 'arm',
  'legs', 'leg', 'torso', 'head', 'palms', 'palm', 'grip', 'way', 'down', 'lower', 'lowering', 'lift', 'lifting',
  'rep', 'reps', 'move', 'movement', 'exercise', 'variation', 'please', 'or', 'and',
])
const equipmentTokens = new Set(['barbell', 'dumbbell', 'kettlebell', 'cable', 'band', 'machine', 'bodyweight'])

function cleanCatalogText(text: string) {
  return text
    .replace(/([,;])(?=[A-Za-z])/g, '$1 ')
    .replace(/([.!?])(?=[A-Z])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatChoiceList(items: string[]) {
  if (items.length <= 2) return items.join(' or ')
  return `${items.slice(0, -1).join(', ')}, or ${items.at(-1)}`
}

function suggestCatalogMatches(normalized: string, named: Exercise[], tools: readonly string[]) {
  const expanded = normalized.replace(/\brdl\b/g, 'romanian deadlift')
  const rawTokens = expanded.split(' ').filter(token => token.length >= 2 && !suggestionStopwords.has(token))
  const tokenSet = new Set(rawTokens)
  for (const entry of named) {
    for (const token of normalize(entry.name).split(' ')) {
      if (token.length >= 2 && !suggestionStopwords.has(token)) tokenSet.add(token)
    }
  }
  const queryTokens = [...tokenSet]
  const movementTokens = queryTokens.filter(token => !equipmentTokens.has(token))
  if (!movementTokens.length) return []

  const scored = exerciseCatalog.map(entry => {
    const entryTokens = new Set(normalize(entry.name).split(' '))
    const movementHits = movementTokens.filter(token => entryTokens.has(token)).length
    if (!movementHits) return null
    const hits = queryTokens.filter(token => entryTokens.has(token)).length
    const eqMatch = tools.length > 0 && tools.some(kind => entry.equipment === kind)
    return { entry, hits, movementHits, eqMatch }
  }).filter((item): item is NonNullable<typeof item> => item !== null)

  if (!scored.length) return []
  const maxHits = Math.max(...scored.map(item => item.hits))
  const minHits = maxHits >= 2 ? maxHits : 1
  return scored
    .filter(item => item.hits >= minHits)
    .sort((a, b) =>
      b.hits - a.hits ||
      Number(Boolean(cues[b.entry.sourceKey])) - Number(Boolean(cues[a.entry.sourceKey])) ||
      Number(b.entry.instructions.length > 0) - Number(a.entry.instructions.length > 0) ||
      Number(b.eqMatch) - Number(a.eqMatch) ||
      a.entry.name.length - b.entry.name.length,
    )
    .slice(0, 4)
    .map(item => item.entry)
}

function selectGeneralInstructions(exercise: Exercise) {
  const picked: string[] = []
  let totalLen = 0
  for (const [stepIndex, step] of exercise.instructions.entries()) {
    const rawSentences = step.match(/[^.!?]+[.!?]?/g) ?? []
    let pickedInStep = 0
    for (const raw of rawSentences) {
      const sentence = cleanCatalogText(raw)
        .replace(/^Tip:\s*/i, '')
        .replace(/^Facing [^,]+ attached,\s*/i, '')
      if (sentence.length < 20 || sentence.length > 180) continue
      if (overviewFiller.test(sentence) || unsuitable.test(sentence)) continue
      if (picked.length === 0 && overviewContinuation.test(sentence)) continue
      if (pickedInStep > 0 && /^you can\b/i.test(sentence) && exercise.instructions.length > stepIndex + 1) continue
      const withPeriod = /[.!?]$/.test(sentence) ? sentence : `${sentence}.`
      if (picked.length >= 2 && totalLen + withPeriod.length > 380) break
      picked.push(withPeriod)
      pickedInStep += 1
      totalLen += withPeriod.length + 1
      if (picked.length >= 4) break
      if (stepIndex === 0 && pickedInStep >= 1 && exercise.instructions.length >= 3) break
    }
    if (picked.length >= 4) break
  }
  return picked.length ? picked.join(' ') : undefined
}

function selectInstruction(exercise: Exercise, requested: Topic[], request: string) {
  const terms = new Set(request.match(/\b[a-z]{4,}\b/g))
  const candidates = exercise.instructions.flatMap(step => (step.match(/[^.!?]+[.!?]?/g) ?? []).map(part => cleanCatalogText(part)
    .replace(/^Tip:\s*/i, '')
    .replace(/^Facing [^,]+ attached,\s*/i, '')
    .replace(/,?\s+as you (?:exhale|inhale)(?=[.!?]?$)/i, requested.includes('breathing') ? '$&' : '')))
  return candidates
    .filter(sentence => sentence.length >= 20 && sentence.length <= 170 && phase.test(sentence) && !unsuitable.test(sentence))
    .map(sentence => {
      const normalized = normalizeHistoryName(sentence)
      const covered = topics.every(([topic, pattern]) => !requested.includes(topic) ||
        (topic === 'direction' ? direction.test(sentence) :
          pattern.test(normalized) || (topic === 'ascent' && /\b(?:raise|lift|rise|stand up)\b/i.test(sentence))))
      const overlap = new Set(normalized.split(' ').filter(word => terms.has(word))).size
      return { sentence, score: covered ? overlap + (direction.test(sentence) ? 1 : 0) : -1 }
    })
    .filter(candidate => candidate.score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.sentence
}

const machineCues = /\b(?:sled|shoulder pads?|back pad|footplate)\b/
const setupRequest = /\b(?:notch(?:es)?|numbered|pin (?:setting|position)|seat (?:height|setting)|which (?:hole|slot)|how (?:high|low)\b.{0,25}\b(?:seat|pad|pulley))\b/
const machineLoad = /\b(?:what|which|how much|starting|exact)\b.{0,25}\b(?:load|weight|kilos?)\b/
const stackLoadRequest = /\b(?:what|which|exact|numbered)\b.{0,25}\b(?:weight stack|stack (?:weight|load)|load pin)\b/
const machineContext = /\b(?:machine|sled|pec deck|seat notch|weight stack)\b/
const modelQuestion = 'Which equipment model are you using? The exact setting depends on the machine and its markings.'

function setupLabel(exercise: Exercise) {
  const setup = exercise.instructions[0] ?? ''
  if (/\bbarbell behind (?:you|your body)\b/i.test(setup)) return ' (barbell behind your body)'
  if (exercise.equipment === 'MACHINE' && /\bshoulder pads\b/i.test(setup)) return ' (machine sled with shoulder pads)'
  return exercise.equipment && !normalize(exercise.name).includes(normalize(exercise.equipment))
    ? ` (${exercise.equipment.toLowerCase().replace('body_only', 'bodyweight')})`
    : ''
}

function setupAnswer(exercise: Exercise, askLoad: boolean) {
  const fit = exercise.instructions.flatMap(step => [...step.matchAll(
    /\badjust the (?:seat|pad) (?:height|position) so (?:that )?[^.!?;]+/gi,
  )]).map(match => match[0]).find(text => !unsuitable.test(text) && !/\b(?:weight|load|resistance)\b/i.test(text))
  const limits = `The exact setting for ${exercise.name} depends on the equipment model and its markings.`
  const load = askLoad ? ' I can’t determine a starting load from your height or the machine description.' : ''
  return `${limits}${load} ${fit ? fit[0].toUpperCase() + fit.slice(1) + '.' : 'Which model or adjustment markings does your equipment have?'}`
}

const gripAcrossPhases = (request: string) => /\b(?:palms?|hands?|grip)\b/.test(request) &&
  /\b(?:way down|lower\w*|descent)\b/.test(request) &&
  /\b(?:turn|rotat\w*|way up|back up|ascent|raising)\b/.test(request)

function linkedInstruction(exercise: Exercise, request: string) {
  const steps = exercise.instructions.map(step => step.match(/[^.!?]+[.!?]?/g)?.map(line => line.trim()) ?? [])
  const lines = steps.flat()
  const usable = (line: string) => line.length <= 170 && !unsuitable.test(line)
  if (gripAcrossPhases(request)) {
    for (const [index, step] of steps.entries()) {
      const down = step.find(line => usable(line) && /\blower\w*\b.*\bpalms?\b/i.test(line))
      const turn = steps[index + 1]?.find(line => usable(line) &&
        /\b(?:turn|rotate)\b.*\bbottom\b.*\bpalms?\b/i.test(line))
      if (down && turn) return `${down.replace(/^As you (?:breathe in|inhale|exhale), /i, '')} ${turn}`
    }
    return
  }
  const contact = /\b(?:toes?|heels?|feet|forearms?)\b/.exec(request)?.[0]
  if (contact && /\b(?:press|drive|push|contact|against|stay|keep|lift\w*)\b/.test(request)) {
    for (const [index, line] of lines.entries()) {
      if (!usable(line) || !` ${normalize(line)} `.includes(` ${contact} `)) continue
      const action = line.match(/^(?:drive|press|push)\b.*?\b(?:against|into|through)\b[^.!?]*/i)?.[0]
      if (action) {
        const condition = lines[index - 1]?.match(/\bas you (?:begin|start)\b[^.!?]*/i)?.[0]
        if (!/\bas you do so\b/i.test(action)) return action
        if (condition && usable(condition)) return action.replace(/\bas you do so\b/i, condition)
      }
      if (/\b(?:stationary|still)\b.*\b(?:only movement|only .+ move)\b/i.test(line)) {
        const placement = lines.map(candidate =>
          new RegExp(`\\b${contact} (?:are |should be )?(?:resting|supported) (?:against|on) ([^.!?]+)`, 'i').exec(candidate)?.[1],
        ).find(text => text && usable(text))
        return placement ? `Keep your ${contact} supported on ${placement}. ${line}` : line
      }
    }
  }
  if (/\b(?:rock\w*|swing\w*)\b/.test(request) && /\b(?:rep|move|motion|press|pads?)\b/.test(request)) {
    for (const [index, step] of steps.entries()) {
      const steady = step.find(line => usable(line) && /\b(?:torso|upper body)\b.*\b(?:stationary|still)\b/i.test(line))
      const move = steps[index + 1]?.find(line => usable(line) && /^(?:slowly )?(?:press|pull|raise|spread)\b/i.test(line))
      if (steady && move) return `${steady} ${move}`
    }
  }
}

export function techniqueAdvice(message: string, selected?: Exercise) {
  const normalized = normalize(message.replace(
    /\b(?:turning|making) (?:the|my|each) rep into (?:a|an) (?:row|curl|squat|press|lunge)(?=\s*(?:[.?!,;]|$))/gi, ' ',
  ))
  // Descriptive seated dumbbell raises are distinct from the standing and cable variants.
  let remainder = ` ${normalized.replace(/\b(?:sitting|seated) on (?:a |the )?(?:flat )?bench (?:doing|for) (?:dumbbell )?side lateral raise\b/g, 'seated side lateral raise')} `
  const matches = new Set<Exercise | null>()
  let machineFamily: Exercise[] = []
  for (const [phrase, exercises] of phrases) {
    const span = ` ${phrase} `
    if (!remainder.includes(span)) continue
    for (const exercise of exercises) {
      matches.add(exercise)
      if (exercise?.equipment === 'MACHINE' && normalize(exercise.name) === phrase) {
        machineFamily = exerciseCatalog.filter(entry =>
          entry.equipment !== exercise.equipment && normalize(entry.name).endsWith(` ${phrase}`))
      }
    }
    while (remainder.includes(span)) remainder = remainder.replaceAll(span, '  ')
  }
  const exerciseContext = /\b(?:exercise|movement|lift|reps?|bench|machine|barbell|dumbbell|cable|band|kettlebell|seat|pad)\b/
  const adjust = setting.test(remainder) || stackLoadRequest.test(remainder)
  const askLoad = machineLoad.test(remainder)
  const machineSetup = adjust && (machineContext.test(normalized) ||
    [...matches].some(entry => entry?.equipment === 'MACHINE' || entry?.equipment === 'CABLE'))
  const intent = machineSetup && (setupRequest.test(remainder) || stackLoadRequest.test(remainder))
    ? remainder.replace(/\b(?:how much (?:load|weight)|what (?:load|weight)|kg|lbs?)\b/g, '')
    : remainder
  if (otherIntent.test(intent)) return
  if (selected) return selectedAdvice(selected, matches, normalized, remainder.trim(),
    adjust && (machineSetup || setupRequest.test(remainder) || stackLoadRequest.test(remainder) ||
      /\b(?:adjust|setting|angle|height)\b.{0,35}\b(?:seat|pad|pulley|bench|platform|box|rack)\b/.test(remainder)), askLoad)
  if (!matches.size && !machineSetup && !exerciseContext.test(remainder)) return
  const context = remainder.replace(/\b(?:shoulder|arm|hip|knee|back|chest) pads?\b/g, '')
  const lastQuestion = normalize(message.split(/[.!?]/).filter(part => part.trim()).at(-1) ?? '')
  const requestedTopics = topics.filter(([topic, pattern]) =>
    pattern.test(context) && (topic !== 'hands' || pattern.test(lastQuestion) || !/\b(?:lower|descent|way down)\b/.test(lastQuestion)),
  ).map(([topic]) => topic)
  const movementQuestion = /\b(?:how (?:to|do i|should i|can i) (?:do|perform|execute|move))\b/
  if (!technique.test(remainder) && !(question.test(remainder) && (adjust ||
    (matches.size && (requestedTopics.length || movementQuestion.test(remainder) || unsupported.test(remainder)))))) return

  const named = [...matches].filter(entry => entry !== null)
  const tools = equipment.filter(([, pattern]) => pattern.test(remainder)).map(([kind]) => kind)
  const compatible = (entry: Exercise) => (!machineCues.test(remainder) || entry.equipment === 'MACHINE') &&
    tools.every(kind => entry.equipment === kind || (kind === 'MACHINE' && entry.equipment === 'CABLE'))
  let candidates = named
  if (named.length === 1 && matches.size === 1 && machineFamily.length) {
    const family = [...named, ...machineFamily]
    candidates = family.filter(compatible)
    if (!candidates.length) candidates = family
  }
  const [exercise] = candidates
  if (candidates.length < 1 && adjust) {
    return { kind: 'clarification', question: modelQuestion } as const
  }
  if (!exercise || matches.has(null) || candidates.length !== 1 || variant.test(remainder) || !compatible(exercise)) {
    const choices = candidates.length >= 2 && candidates.length <= 4 && candidates.map(entry => `${entry.name}${setupLabel(entry)}`)
    if (choices) {
      return { kind: 'clarification', question: `Which exact exercise do you mean: ${formatChoiceList(choices)}?` } as const
    }
    if (adjust) {
      return { kind: 'clarification', question: modelQuestion } as const
    }
    const suggested = suggestCatalogMatches(normalized, named, tools)
    if (suggested.length === 1) {
      const [only] = suggested
      const question = only.instructions.length === 0 && !cues[only.sourceKey]?.length
        ? `Which exact exercise do you mean? The closest catalog match is ${only.name}, though the catalog does not include step-by-step instructions for it yet.`
        : `Which exact exercise do you mean? The closest catalog match is ${only.name}, or did you mean a different variation?`
      return { kind: 'clarification', question } as const
    }
    if (suggested.length >= 2) {
      const names = suggested.map(entry => entry.name)
      return { kind: 'clarification', question: `Which exact exercise do you mean: ${formatChoiceList(names)}?` } as const
    }
    return { kind: 'clarification', question: 'Which exact exercise and variation do you want a technique cue for?' } as const
  }
  if (exercise.sourceKey === 'Pallof_Press' && /\b(?:rotat\w*|twist\w*|turn (?:my torso|my body|away|toward))\b/.test(remainder)) {
    return { kind: 'clarification', question: 'Do you mean the plain Pallof Press, where you resist turning, or Pallof Press With Rotation, where you turn away from the pulley with your hips steady?' } as const
  }
  if (adjust) {
    return { kind: 'answer', text: setupAnswer(exercise, askLoad) } as const
  }
  const requested = requestedTopics.filter(topic => {
    if (topic === 'direction') return requestedTopics.length === 1 || requestedTopics.includes('hands')
    return true
  })
  const reviewedList = cues[exercise.sourceKey]
  const reviewed = requested.length === 0 && reviewedList?.length
    ? { text: reviewedList.slice(0, 4).map(cue => cue.text).join(' ') }
    : reviewedList?.find(cue => requested.every(topic => cue.topics.includes(topic)))
  const linked = unsupported.test(remainder) ? undefined : linkedInstruction(exercise, remainder)
  if (gripAcrossPhases(remainder) && !linked) {
    return { kind: 'clarification', question: `I don’t have checked grip cues for both phases of ${exercise.name}. Which phase and grip are you trying to check?` } as const
  }
  const text = unsupported.test(remainder)
    ? undefined
    : reviewed?.text ?? linked ?? (requested.length === 0 ? selectGeneralInstructions(exercise) : undefined) ?? selectInstruction(exercise, requested, remainder)
  if (!text) return { kind: 'answer', text: `I don’t have a checked cue for that part of ${exercise.name}.` } as const

  const sentence = text[0].toUpperCase() + text.slice(1)
  return { kind: 'answer', text: reviewed ? `For ${exercise.name}, ${text[0].toLowerCase()}${text.slice(1)}` : `For ${exercise.name}: ${sentence}${/[.!?]$/.test(sentence) ? '' : '.'}` } as const
}

// Catalog-reviewed summaries for questions spanning steps, with the source order preserved.
const selectedCues: Record<string, Cue> = {
  Zottman_Curl: { text: 'Finish the curl palms up. Turn your palms down at the top before lowering, and keep them down through the descent.', topics: ['hands', 'ascent', 'descent', 'return'] },
  Dumbbell_Scaption: { text: 'Keep your thumbs pointing up. Reverse the lift when your arms are parallel to the floor.', topics: ['hands', 'arms', 'ascent', 'depth'] },
  Cable_Wrist_Curl: { text: 'Keep your forearms supported on your thighs and still. Slowly lower back to the start by moving only at the wrists.', topics: ['arms', 'hands', 'descent', 'return', 'tempo'] },
  Donkey_Calf_Raises: { text: 'Keep your knees still as you raise your heels. Slowly lower your heels by bending at the ankles until your calves stretch.', topics: ['hinge', 'placement', 'ascent', 'descent', 'return', 'tempo'] },
  Good_Morning_off_Pins: { text: 'Extend through your hips to stand. Slowly lower the bar back onto the pins.', topics: ['hinge', 'ascent', 'descent', 'return', 'tempo'] },
  Reverse_Flyes_With_External_Rotation: { text: 'Start with palms facing down. Rotate as you lift until your palms face each other in a neutral grip.', topics: ['hands', 'ascent', 'core'] },
  Jefferson_Squats: { text: 'Bend your knees and keep your back straight as you squat down. Drive back up with your legs and let your arms hang like hooks.', topics: ['hinge', 'torso', 'ascent', 'descent', 'arms'] },
}

function selectedAdvice(
  exercise: Exercise,
  matches: ReadonlySet<Exercise | null>,
  normalized: string,
  request: string,
  adjust: boolean,
  askLoad: boolean,
) {
  if (/\b(?:swap|switch|review|did i log|latest (?:session|workout))\b/.test(request)) return
  if (!adjust && /\b(?:heavier|lighter|load|weight|training log)\b/.test(request)) return
  const requested = topics.filter(([, pattern]) => pattern.test(request)).map(([topic]) => topic)
  if (/\b(?:thumbs?|palms?)\b/.test(request)) requested.push('hands')
  if (/\b(?:stand up|lift|heels? go up|way up|drives? me up)\b/.test(request)) requested.push('ascent')
  if (/\b(?:height.{0,20}reverse|reverse.{0,20}height)\b/.test(request)) requested.push('depth')
  if (/\b(?:stays? planted|stays? still)\b/.test(request)) requested.push('arms')
  if (/\bback\b/.test(request) && /\b(?:knees and back|back and knees)\b/.test(request)) requested.push('torso')
  if (/\b(?:get|bring) back (?:to|down)\b/.test(request)) requested.push('return')
  const generic = /^(?:any |give me (?:some |a )?)?(?:form|technique|cue|cues|pointers)(?: (?:tips|please|for this (?:lift|exercise)))?$/.test(request)
  const movement = /\b(?:rep|reps|lift|lifting|lower|lowering|curl|squat|press|raise|bar|rack|movement|exercise|body|palms|thumbs|heels)\b/.test(request)
  if (!(generic || (matches.size > 0 || movement || adjust) && (technique.test(request) ||
    question.test(request) && (requested.length > 0 || adjust || unsupported.test(request))))) return

  const exerciseName = normalize(exercise.name)
  const different = [...matches].find(entry => {
    if (!entry || entry === exercise) return false
    const name = normalize(entry.name)
    // Adjacent parts of a qualified name can also be standalone catalog names.
    const [movement, qualifier] = exerciseName.split(' with ')
    const usesQualifiedName = qualifier && [`${movement} with ${qualifier}`, `${qualifier} ${movement}`]
      .some(phrase => ` ${normalized} `.includes(` ${phrase} `))
    return !usesQualifiedName || (name !== qualifier && name !== movement)
  })
  const conflictingEquipment = (machineCues.test(request) && exercise.equipment !== 'MACHINE') ||
    equipment.some(([kind, pattern]) => pattern.test(request) &&
      kind !== exercise.equipment && !(kind === 'MACHINE' && exercise.equipment === 'CABLE'))
  const modifiers = request.replace(/\breverse (?:the|my|this)\b/g, '').match(new RegExp(variant.source, 'g')) ?? []
  const setup = normalize(exercise.instructions[0] ?? '')
  const unknownVariant = modifiers.some(modifier => !` ${exerciseName} `.includes(` ${modifier} `) &&
    !` ${setup} `.includes(` ${modifier} `))
  const familyConflict = matches.has(null) && !matches.has(exercise) &&
    families.some(family => ` ${normalized} `.includes(` ${family} `) &&
      !` ${exerciseName} `.includes(` ${family} `))
  if (different || conflictingEquipment || unknownVariant || familyConflict) {
    return { kind: 'clarification', question: different
      ? `Do you mean the selected ${exercise.name} or ${different.name}?`
      : `Does your setup match the selected ${exercise.name}, or do you mean a different variation?` } as const
  }
  if (adjust) return { kind: 'answer', text: setupAnswer(exercise, askLoad) } as const

  const wanted = requested.filter(topic => topic !== 'direction' || requested.length === 1)
  const reviewed = [...(cues[exercise.sourceKey] ?? []), ...(selectedCues[exercise.sourceKey] ? [selectedCues[exercise.sourceKey]] : [])]
  const covers = (steps: Cue[]) => wanted.every(topic => steps.some(cue => cue.topics.includes(topic)))
  let text: string | undefined
  if (!unsupported.test(request)) {
    text = reviewed.find(cue => covers([cue]))?.text
    if (!text && wanted.length > 1) {
      for (const [index, first] of reviewed.entries()) {
        const second = reviewed.slice(index + 1).find(cue => covers([first, cue]))
        if (second) {
          text = `${first.text} ${second.text}`
          break
        }
      }
    }
    text ??= selectInstruction(exercise, wanted, request)
  }
  if (!text) return { kind: 'answer', text: `I don’t have a checked cue for that part of ${exercise.name}.` } as const
  return { kind: 'answer', text: `For ${exercise.name}: ${text[0].toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? '' : '.'}` } as const
}
