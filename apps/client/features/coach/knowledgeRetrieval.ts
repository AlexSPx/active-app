import cardsData from './knowledge/cards.json'

export type CoachKnowledgeCard = {
  id: string
  title: string
  claim: string
  applicability: string
  sourceIds: string[]
  reviewStatus: string
  aliases: string[]
}

const cards: readonly CoachKnowledgeCard[] = cardsData

const STOP_WORDS = new Set([
  'a', 'about', 'after', 'all', 'also', 'am', 'an', 'and', 'any', 'are', 'around', 'as', 'at',
  'be', 'been', 'before', 'best', 'better', 'between', 'but', 'by', 'can', 'could', 'day', 'days',
  'did', 'difference', 'do', 'does', 'during', 'each', 'every', 'explain', 'feel', 'feeling',
  'for', 'from', 'get', 'going', 'good', 'got', 'had', 'has', 'have', 'help', 'how', 'i', 'if',
  'in', 'into', 'is', 'it', 'its', 'just', 'keep', 'last', 'like', 'long', 'make', 'many', 'me',
  'mean', 'means', 'more', 'most', 'much', 'my', 'need', 'new', 'next', 'no', 'not', 'now', 'of',
  'often', 'on', 'one', 'only', 'or', 'other', 'out', 'over', 'please', 'really', 'same', 'should',
  'so', 'some', 'still', 'take', 'tell', 'than', 'that', 'the', 'their', 'them', 'then', 'there',
  'these', 'they', 'this', 'times', 'to', 'too', 'train', 'training', 'try', 'trying', 'up', 'us',
  'use', 'used', 'using', 'versus', 'very', 'want', 'was', 'we', 'week', 'well', 'what', 'when',
  'where', 'which', 'while', 'who', 'why', 'will', 'with', 'within', 'without', 'work', 'works',
  'would', 'you', 'your',
])

const SYNONYMS: Record<string, string> = {
  reps: 'rep',
  repetitions: 'rep',
  repetition: 'rep',
  sets: 'set',
  weights: 'weight',
  loads: 'load',
  muscles: 'muscle',
  workouts: 'workout',
  sessions: 'session',
  exercises: 'exercise',
  movements: 'movement',
  goals: 'goal',
  records: 'record',
  beginners: 'beginner',
  starting: 'start',
  resting: 'rest',
  rests: 'rest',
  recovering: 'recovery',
  recover: 'recovery',
  progressing: 'progression',
  progress: 'progression',
  progressive: 'progression',
  overload: 'progression',
  increasing: 'increase',
  heavier: 'increase',
  reducing: 'reduce',
  lighter: 'reduce',
  adjusting: 'adjust',
  deloading: 'deload',
  deloads: 'deload',
  plateaus: 'plateau',
  stalled: 'plateau',
  stalling: 'plateau',
  squats: 'squat',
  squatting: 'squat',
  deadlifts: 'deadlift',
  deadlifting: 'deadlift',
  rows: 'row',
  rowing: 'row',
  presses: 'press',
  pressing: 'press',
  pullups: 'pullup',
  pulldowns: 'pulldown',
  pushups: 'pushup',
  planks: 'plank',
  legs: 'leg',
  shoulders: 'shoulder',
  warmup: 'warmup',
  warmups: 'warmup',
  warm: 'warmup',
  warming: 'warmup',
  substitute: 'substitution',
  substituting: 'substitution',
  substitutions: 'substitution',
  alternative: 'substitution',
  alternatives: 'substitution',
  replacing: 'replace',
  swap: 'replace',
  swaps: 'replace',
  swapping: 'replace',
  fatigued: 'fatigue',
  tired: 'fatigue',
  sleeping: 'sleep',
  stressed: 'stress',
  stressors: 'stress',
  soreness: 'recovery',
  sore: 'recovery',
  doms: 'recovery',
  aches: 'recovery',
  aching: 'recovery',
  painful: 'pain',
  hurts: 'pain',
  hurting: 'pain',
  injured: 'injury',
  weekly: 'frequency',
  consistent: 'consistency',
  stronger: 'strength',
  strong: 'strength',
  hypertrophy: 'hypertrophy',
  growing: 'growth',
  grow: 'growth',
  building: 'muscle',
  maximally: 'maximum',
  maxing: 'max',
  '1rm': 'max',
  rpe: 'rir',
  missed: 'missed',
  skip: 'missed',
  skipped: 'missed',
  skipping: 'missed',
}

function normalizePhrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bwarm[\s-]+ups?\b/g, 'warmup')
    .replace(/\bwarming\s+up\b/g, 'warmup')
    .replace(/\bpull[\s-]+ups?\b/g, 'pullup')
    .replace(/\bpull[\s-]+downs?\b/g, 'pulldown')
    .replace(/\bpush[\s-]+ups?\b/g, 'pushup')
    .replace(/\breps?\s+in\s+reserve\b/g, 'rir')
    .replace(/\bone[\s-]+rep\s+max\b/g, 'max')
    .replace(/\b1[\s-]?rm\b/g, 'max')
    .replace(/\brest\s+intervals?\b/g, 'rest')
    .replace(/\b(?:days?|times?)\s+(?:a|per)\s+week\b|\bhow\s+often\b/g, 'frequency schedule')
    .replace(/\bbuild(?:ing)?\s+muscle\b/g, 'hypertrophy muscle')
    .replace(/\bhypertrophy\b/g, 'hypertrophy muscle')
    .replace(/\bmuscle\s+growth\b/g, 'hypertrophy muscle growth')
    .replace(/\bget(?:ting)?\s+strong(?:er)?\b/g, 'strength')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function tokenize(text: string, vocabulary?: ReadonlySet<string>): Set<string> {
  const normalized = normalizePhrase(text)
  const tokens = new Set<string>()
  for (const raw of normalized.split(' ')) {
    if (!raw || raw.length < 3 || STOP_WORDS.has(raw)) continue
    let token = SYNONYMS[raw]
    if (!token && vocabulary && raw.length > 4 && raw.endsWith('s') && !raw.endsWith('ss')) {
      const singular = raw.slice(0, -1)
      if (SYNONYMS[singular]) token = SYNONYMS[singular]
      else if (vocabulary.has(singular)) token = singular
    }
    tokens.add(token ?? raw)
  }
  return tokens
}

type IndexedCard = {
  card: CoachKnowledgeCard
  normalizedTitle: string
  aliasTokens: Set<string>
  titleTokens: Set<string>
  claimTokens: Set<string>
}

const indexedCards: readonly IndexedCard[] = cards.map((card) => ({
  card,
  normalizedTitle: normalizePhrase(card.title),
  aliasTokens: tokenize(card.aliases.join(' ')),
  titleTokens: tokenize(card.title),
  claimTokens: tokenize(card.claim),
}))

const cardVocabulary = new Set<string>()
const tokenDocumentFrequency = new Map<string, number>()
for (const entry of indexedCards) {
  const cardTokens = new Set([...entry.aliasTokens, ...entry.titleTokens, ...entry.claimTokens])
  for (const token of cardTokens) {
    cardVocabulary.add(token)
    tokenDocumentFrequency.set(token, (tokenDocumentFrequency.get(token) ?? 0) + 1)
  }
}

const GENERIC_ONLY_TOKENS = new Set([
  'exercise', 'goal', 'history', 'load', 'movement', 'rep', 'selection', 'session', 'set', 'weight', 'workout',
])

function tokenSpecificity(token: string): number {
  const df = tokenDocumentFrequency.get(token) ?? 0
  if (df === 0) return 0
  return Math.log((indexedCards.length + 1) / (df + 1)) / Math.log(indexedCards.length + 1)
}

export function retrieveKnowledgeCards(
  query: string,
  limit = 2
): CoachKnowledgeCard[] {
  if (limit <= 0) return []
  const normalizedQuery = normalizePhrase(query)
  const queryTokens = tokenize(query, cardVocabulary)
  if (!queryTokens.size) return []

  const scored: Array<{
    card: CoachKnowledgeCard
    score: number
    aliasHits: number
    matchedTokens: number
    index: number
  }> = []

  for (let index = 0; index < indexedCards.length; index++) {
    const entry = indexedCards[index]
    let score = 0
    let aliasHits = 0
    let matchedTokens = 0
    let lastMatchedToken = ''

    const titleMatch = Boolean(entry.normalizedTitle && normalizedQuery.includes(entry.normalizedTitle))
    if (titleMatch) {
      score += 6
    }
    for (const token of queryTokens) {
      let tokenWeight = 0
      if (entry.aliasTokens.has(token)) {
        tokenWeight += 3
        aliasHits += 1
      }
      if (entry.titleTokens.has(token)) {
        tokenWeight += 2
      }
      if (entry.claimTokens.has(token)) {
        tokenWeight += 1
      }
      if (tokenWeight > 0) {
        matchedTokens += 1
        lastMatchedToken = token
        score += tokenWeight * (0.45 + 0.85 * tokenSpecificity(token))
      }
    }

    if (matchedTokens === 1 && !titleMatch && GENERIC_ONLY_TOKENS.has(lastMatchedToken)) {
      continue
    }

    if (score >= 3.2) {
      scored.push({ card: entry.card, score, aliasHits, matchedTokens, index })
    }
  }

  scored.sort((a, b) =>
    b.score - a.score || b.matchedTokens - a.matchedTokens || b.aliasHits - a.aliasHits || a.index - b.index
  )

  if (!scored.length) return []
  const topScore = scored[0].score
  const filtered = scored.filter(
    (entry, rank) => rank === 0 || entry.score >= topScore * 0.45
  )

  return filtered.slice(0, limit).map((entry) => entry.card)
}

export function formatKnowledgeCardsForPrompt(
  selected: readonly CoachKnowledgeCard[]
): string | undefined {
  if (!selected.length) return undefined
  return `Reference guidance: ${selected.map((card) => `${card.title}: ${card.claim}`).join(' ')}`
}
