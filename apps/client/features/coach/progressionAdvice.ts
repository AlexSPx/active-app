import { catalogExerciseSpans, normalizeHistoryName } from './historyQuery'

export function progressionDefinition(question: string): string | undefined {
  const trimmed = question.trim()
  if (/^(?:(?:can you |please )?(?:explain|define)|what(?: is|['’]s)|what does) double progression(?: mean| in (?:strength |weight )?training)?[?!.]*$/i.test(trimmed)) {
    return 'Double progression means building reps first, then increasing the load. For example, work from 8 to 12 reps at the same weight. Once all sets reach 12 with good control, add a small amount of weight and start near 8 reps again.'
  }
  if (/^(?:(?:can you |please )?(?:explain|define)|what(?: is|['’]s)|what does) progressive overload(?: mean| in (?:strength |weight )?training)?[?!.]*$/i.test(trimmed)) {
    return 'Progressive overload means gradually increasing the demands of training as you adapt. For example, when you can complete 8 reps with good control, try 9 at the same weight. Once you reach the top of your target range across all sets, consider a small weight increase.'
  }
  if (/^(?:(?:can you |please )?(?:explain|define)|what(?: is|['’]s)|what does) (?:rpe|rating of perceived exertion)(?:\s*\((?:rpe|rating of perceived exertion)\))?(?: mean| stand for| in (?:strength |weight |resistance )?training)?[?!.]*$/i.test(trimmed)) {
    return 'RPE stands for Rating of Perceived Exertion, a 1–10 scale for how hard a set feels. In strength training, RPE 8 means the set felt challenging with roughly 2 reps in reserve (RIR) left with good form, while RPE 10 means maximal effort with no reps left.'
  }
  if (/^(?:(?:can you |please )?(?:explain|define)|what(?: is| are|['’]s)|what (?:does|do)) (?:rir|reps? in reserve|repetitions? in reserve)(?:\s*\((?:rir|reps? in reserve|repetitions? in reserve)\))?(?: mean| stand for| in (?:strength |weight |resistance )?training)?[?!.]*$/i.test(trimmed)) {
    return 'RIR stands for Reps in Reserve — how many additional repetitions you estimate you could perform with good form before reaching failure. For example, stopping a set at 2 RIR means you could likely perform two more clean reps, which corresponds closely to RPE 8.'
  }
  if (/^(?:(?:is|are)\s+(?:muscle\s+)?(?:soreness|doms)|do\s+(?:i|you|we)\s+(?:need|have)\s+to\s+(?:be|get|feel)\s+sore|does\s+(?:muscle\s+)?(?:soreness|doms)\s+(?:mean|indicate|equal|matter\s+for))\b[^?!.]*\b(?:muscle\s+growth|hypertrophy|build(?:ing)?\s+muscle|gain(?:ing)?\s+muscle|strength|good\s+workout|effective|progress|working)\b[?!.]*$/i.test(trimmed)) {
    return 'No — muscle soreness (DOMS) is not required for muscle growth or strength gains. Soreness mainly reflects unfamiliar training or eccentric stress and often decreases as you adapt, while consistent progressive training and adequate recovery drive hypertrophy and strength.'
  }
  return undefined
}

const loadUnit = String.raw`(?:kg|kilos?|kilograms?|lbs?|pounds?)`
const quantity = String.raw`\d+(?:(?:,\d{3})+|[.,]\d+)?`
const loadPattern = new RegExp(
  String.raw`\b(${quantity})(?:\s*[-–—]\s*(${quantity})|\s+to\s+(${quantity}))?\s*(${loadUnit})\b`,
  'gi',
)

const smallNumbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const tens = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const spokenLoad = new RegExp(
  String.raw`\b(?:(${tens.join('|')})(?:[- ](${smallNumbers.slice(1, 10).join('|')}))?|(\w+) (hundred|thousand)|(${smallNumbers.join('|')}))(?=\s+${loadUnit}\b)`,
  'gi',
)

function normalizeSpokenLoads(text: string): string {
  return text.replace(spokenLoad, (original, ten, one, multiple, scale, small) => {
    if (ten) return String(20 + tens.indexOf(ten.toLowerCase()) * 10 + (one ? smallNumbers.indexOf(one.toLowerCase()) : 0))
    if (small) return String(smallNumbers.indexOf(small.toLowerCase()))
    const factor = smallNumbers.indexOf(multiple.toLowerCase())
    return factor > 0 ? String(factor * (scale.toLowerCase() === 'hundred' ? 100 : 1000)) : original
  })
}

function loadNumber(value: string): number {
  return Number(value.replace(/,(?=\d{3}(?:,|$))/g, '').replace(',', '.'))
}

function canonicalUnit(unit: string): string {
  return /^k/i.test(unit) ? 'kg' : 'lb'
}

function loadValues(values: (string | undefined)[], unit: string): string[] {
  return values.filter(value => value !== undefined).map(value => loadNumber(value) + canonicalUnit(unit))
}

function sentences(text: string): string[] {
  return text.replace(/\b(lbs?|kg)\.(?=\s+[a-z])/g, '$1')
    .split(/[!?;\n]+|\.(?!\d)/).map(sentence => sentence.trim()).filter(Boolean)
}

export function unsupportedLoadAdvice(answer: string, question: string): boolean {
  const loadSentences = sentences(normalizeSpokenLoads(question)).filter(sentence =>
    !/\b(?:i weigh|(?:my )?body\s*weight (?:is|of)|my weight is)\b/i.test(sentence) && Array.from(sentence.matchAll(loadPattern)).length > 0)
  const mentionedExercises = loadSentences.length ? new Set(catalogExerciseSpans(question).map(normalizeHistoryName)) : new Set<string>()
  const loadsFor = (sentence: string) => {
    const exercises = mentionedExercises.size > 1 ? catalogExerciseSpans(sentence).map(normalizeHistoryName) : []
    const relevant = mentionedExercises.size <= 1 ? loadSentences : exercises.length === 1
      ? loadSentences.filter(source => {
        const sourceExercises = catalogExerciseSpans(source).map(normalizeHistoryName)
        return sourceExercises.length === 1 && sourceExercises[0] === exercises[0]
      }) : []
    return new Set(relevant.flatMap(source => Array.from(source.matchAll(loadPattern), ([, first, second, third, unit]) =>
      loadValues([first, second, third], unit)).flat()))
  }
  const asksForEducation = /^(?:what (?:is|are|does|do)|(?:can you |please )?(?:explain|define)|how does)\b/i.test(question.trim())
    && !/\b(?:i|me|my|should|recommend|best|ideal|suitable|right (?:weight|load)|starting (?:weight|load))\b/i.test(question)
  const asksAboutLoad = /\b(?:weights?|loads?|dumbbells?|kettlebells?|barbell|plates?)\b/i.test(question)
  return sentences(normalizeSpokenLoads(answer)).some(sentence => {
    const example = asksForEducation && /^(?:for (?:example|instance)[,:]?|suppose|imagine|(?:if|when) (?:a lifter|someone|an athlete))\s/i.test(sentence)
      && (!/\b(?:you|your)\b/i.test(sentence) || /^for (?:example|instance)[,:]? if you\b/i.test(sentence))
    if (example) return false
    const stated = loadsFor(sentence)
    for (const match of sentence.matchAll(loadPattern)) {
      const [, first, second, third, unit] = match
      const before = sentence.slice(0, match.index)
      if (/\b(?:avoid|don't|do not|never)\s+(?:(?:try|use|lift|jump|increase|start|go)\w*\s+)?(?:(?:straight |right )?to |at )?$/i.test(before)) continue
      if (stated.size === 1 && /\b(?:increas(?:e|ing)|rais(?:e|ing)|decreas(?:e|ing)|reduc(?:e|ing)|lower(?:ing)?|drop(?:ping)?)\s+(?:(?:the |your )?(?:load|weight)\s+)?to\s+$/i.test(before)) return true
      // A load used in training is not evidence that the same amount is a suitable increment.
      if (/\b(?:add|subtract|increase|decrease|reduce|drop|raise|lower)\s+(?:(?:the |your )?(?:load|weight)\s+)?(?:by\s+)?$/i.test(before) ||
          loadValues([first, second, third], unit).some(load => !stated.has(load))) return true
    }
    const withoutUnitLoads = sentence.replace(loadPattern, ' [load] ')
    return asksAboutLoad && /\b(?:try|start (?:at|with)|move (?:up |down )?to|switch to|(?:increase|drop|reduce|raise|lower)(?: (?:the |your )?(?:load|weight))? (?:to|by)|add)\s+\d+(?:[.,]\d+)?\b(?![.,]?\d|\s*%\s+of\b|\s*(?:more\s+)?(?:reps?|sets?|seconds?|minutes?|days?|weeks?|times?|exercises?|steps?)\b)/i.test(withoutUnitLoads)
  })
}

export function repetitiveAdvice(answer: string): boolean {
  const clauses = sentences(answer).flatMap(sentence => sentence.split(/,\s*(?:and\s+)?then\s+|,\s+(?=\d+\s+reps?\b)/i))
    .map(clause => clause.toLowerCase().replace(/\s+/g, ' ').trim())
  const instructions = clauses.filter(clause => /\b(?:\d+\s+reps?|rest|repeat|increase|add|hold|keep|try|use|aim)\b/i.test(clause))
  return new Set(instructions).size < instructions.length
}

export function inconsistentLoadDirection(answer: string): boolean {
  const change = new RegExp(
    String.raw`\b(increase|raise|decrease|reduce|lower|drop)\b(?:\s+(?:the|your|load|weight))*\s+from\s+(${quantity})\s*(${loadUnit})?\s+to\s+(${quantity})\s*(${loadUnit})\b`,
    'gi',
  )
  return Array.from(answer.matchAll(change)).some(([, direction, from, sourceUnit, to, targetUnit]) => {
    if (canonicalUnit(sourceUnit ?? targetUnit) !== canonicalUnit(targetUnit)) return false
    const difference = loadNumber(to) - loadNumber(from)
    return /^(increase|raise)$/i.test(direction) ? difference <= 0 : difference >= 0
  })
}

export function groundedProgressionFallback(question: string): string | undefined {
  const normalized = normalizeSpokenLoads(question)
  const loads = Array.from(normalized.matchAll(loadPattern)).map(([, first, second, third, unit]) =>
    second || third ? `${first}–${second ?? third} ${canonicalUnit(unit)}` : `${first} ${canonicalUnit(unit)}`
  )
  const hasReps = /\b\d+\s*(?:reps?|repetitions?)\b|\b\d+\s*[x×]\s*\d+\b/i.test(normalized)
  const rirMatch = /\b(\d+(?:\.\d+)?)\s*(?:rir|reps?\s+in\s+reserve|repetitions?\s+in\s+reserve)\b|\brir\s*(?:of\s*)?(\d+(?:\.\d+)?)\b/i.exec(normalized)
  const rpeMatch = /\brpe\s*(?:of\s*)?(\d+(?:\.\d+)?)\b/i.exec(normalized)
  if (!loads.length || !hasReps || (!rirMatch && !rpeMatch)) return undefined
  const uniqueLoads = [...new Set(loads)]
  const loadRef = uniqueLoads.length === 1 ? uniqueLoads[0] : 'your current load'
  const rir = rirMatch ? Number(rirMatch[1] ?? rirMatch[2]) : undefined
  const rpe = rpeMatch ? Number(rpeMatch[1]) : undefined
  const plentyLeft = (rir !== undefined && rir >= 3) || (rpe !== undefined && rpe <= 7)
  if (plentyLeft) {
    return `With solid form and several reps in reserve at ${loadRef}, you have room to progress. Make one small weight increase next session using the smallest plate jump available, or stay at ${loadRef} and add reps until you reach the top of your target rep range.`
  }
  return `With your completed reps and effort at ${loadRef}, you are ready to progress if you have reached the top of your target rep range with good form. Make one small weight increase next session using the smallest plate jump available and rebuild your reps, or stay at ${loadRef} and add a rep per set before adding weight.`
}
