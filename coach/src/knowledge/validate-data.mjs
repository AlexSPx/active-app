import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../../..')
const evidenceRoot = process.env.COACH_EVIDENCE_ROOT || resolve(root, 'apps/client')
const read = (path) => readFileSync(resolve(root, path), 'utf8')
const readReview = (path) =>
  readFileSync(resolve(evidenceRoot, 'evaluation/coach-v1/reviews/knowledge-review-01', path), 'utf8')

// The pinned authoring manifest records paths relative to the original client layout.
function authoringPath(path) {
  if (path.startsWith('features/coach/')) return path.replace('features/coach/', 'coach/src/')
  if (path.startsWith('lib/data/coach/')) return path.replace('lib/data/coach/', 'coach/data/')
  return `apps/client/${path}`
}

const json = (path) => JSON.parse(read(path))
const hash = (value) => createHash('sha256').update(value).digest('hex')
const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`
  return JSON.stringify(value)
}

export function verifyReviewArchive(readReview, trustedHash) {
  const raw = readReview('manifest.json')
  const errors = []
  if (hash(raw) !== trustedHash) errors.push('Untrusted review manifest')
  const manifest = JSON.parse(raw)
  for (const [path, expected] of Object.entries(manifest.outputs))
    if (hash(readReview(path)) !== expected) errors.push(`Review file changed: ${path}`)
  return { manifest, errors }
}

/** Returns integrity errors and release blockers separately; does not grant rights. */
export function validateCoachKnowledgeData({ localOnly = false } = {}) {
  const errors = []
  const { manifest: reviewManifest, errors: reviewErrors } = localOnly ? { manifest: null, errors: [] } : verifyReviewArchive(
    readReview,
    'f64dcea73c296de716a482d74cf6eede36871e8a7913c0f12cd046507ebc1e83'
  )
  errors.push(...reviewErrors)
  if (
    hash(canonical(json('coach/data/revision-01/decisions.json'))) !==
    '6be74f598d990bbc3cf8657c449c1bc07204c94112f1cdc02fe5ce5ad27a246d'
  )
    errors.push('Untrusted review ledger')
  const manifest = json('coach/data/authoring-manifest.json')
  const ledger = json('coach/data/revision-01/decisions.json')
  for (const [path, expected] of Object.entries(manifest.files))
    if (hash(read(authoringPath(path))) !== expected) errors.push(`Authoring file changed: ${path}`)
  if (
    !localOnly && hash(readReview('manifest.json')) !==
    ledger.review_manifest_sha256
  )
    errors.push('Review manifest changed')
  if (
    hash(read('coach/data/authoring-manifest.json')) !==
    (localOnly ? '77f0bb9dcfbab4dbeadccc02f7682735236cf9bdc08b97591d62bc218d1d4744' : reviewManifest.author_manifest_sha256)
  )
    errors.push('Authoring manifest changed')
  const review = localOnly ? ledger.rows : readReview('rows.jsonl')
    .trim()
    .split('\n')
    .map(JSON.parse)
  const cards = json('coach/src/knowledge/cards.json')
  const sources = json('coach/src/knowledge/sources.json')
  const annotations = json('coach/data/exercise-planning-metadata.json')
  const evidence = json('coach/data/revision-01/evidence.json')
  const catalog = json('apps/client/lib/data/exercise-catalog.json')
  if (
    !Array.isArray(evidence.sources) ||
    evidence.sources.some(
      (source) =>
        source.role !== 'factual_support_candidate' ||
        !source.url ||
        !source.termsUrl ||
        !source.redistribution ||
        !source.training ||
        source.clearance !== 'unverified' ||
        !source.claimIds?.length ||
        source.claimIds.some((id) => !cards.some((card) => card.id === id))
    )
  )
    errors.push('Invalid factual support candidate')
  const sourceIds = new Set(sources.map((source) => source.id))
  if (
    sourceIds.size !== sources.length ||
    cards.some((card) => card.sourceIds.some((id) => !sourceIds.has(id)))
  )
    errors.push('Invalid source references')
  if (
    sources.some(
      (source) =>
        !source.permissionBasis ||
        !source.url ||
        !source.redistributionPermission ||
        !source.trainingPermission
    )
  )
    errors.push('Missing source permission declaration')
  if (
    ledger.rows.length !== review.length ||
    review.length !== 54 ||
    new Set(ledger.rows.map((r) => `${r.kind}:${r.id}`)).size !== 54
  )
    errors.push('Review row coverage mismatch')
  for (const entry of ledger.rows) {
    const original = review.find((r) => r.kind === entry.kind && r.id === entry.id)
    const authorRow = (entry.kind === 'card' ? cards : annotations).find(
      (r) => (r.id ?? r.sourceKey) === entry.id
    )
    if (
      !original ||
      !authorRow ||
      hash(canonical(entry.raw)) !== entry.raw_sha256 ||
      canonical(authorRow) !== canonical(entry.raw) ||
      entry.raw_sha256 !== entry.manifest_sha256 ||
      ['decision', 'reason', 'common_limit', 'raw_sha256'].some(
        (key) => entry[key] !== original[key]
      )
    )
      errors.push(`Invalid lineage: ${entry.id}`)
    if (
      entry.kind === 'annotation' &&
      !catalog.some((item) => (item.sourceKey ?? item.id) === entry.id)
    )
      errors.push(`Missing catalog identity: ${entry.id}`)
    if (
      entry.decision === 'revise' &&
      (!entry.revision ||
        hash(canonical(entry.revision)) !== entry.revision_sha256 ||
        entry.revision_review_status !== 'pending_independent_review')
    )
      errors.push(`Invalid revision: ${entry.id}`)
    if (entry.decision !== 'revise' && entry.revision)
      errors.push(`Unexpected revision: ${entry.id}`)
  }
  if (ledger.rows.filter((entry) => entry.decision === 'revise').length !== 18)
    errors.push('Expected 18 revisions')
  return {
    errors,
    releaseBlockers: [
      'Factual support and applicable redistribution and training permissions are unverified.',
      'Qualified human review is outstanding for all rows.',
      'Revisions require independent model review.',
    ],
  }
}

/** Mandatory callable boundary for consumers that opt into development data or export. */
export function enforceCoachKnowledgeGate(purpose) {
  if (!['local', 'development', 'release', 'training'].includes(purpose))
    throw new Error('Unknown knowledge gate purpose')
  const { errors, releaseBlockers } = validateCoachKnowledgeData({ localOnly: purpose === 'local' })
  const blockers = purpose === 'development' || purpose === 'local' ? errors : [...errors, ...releaseBlockers]
  if (blockers.length) throw new Error(`Coach knowledge gate failed: ${blockers.join('; ')}`)
}
