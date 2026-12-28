const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const { mkdtempSync, mkdirSync, rmSync, cpSync, appendFileSync } = require('node:fs')
const { tmpdir } = require('node:os')

const hash = (value) => createHash('sha256').update(value).digest('hex')
const root = path.resolve(__dirname, '../../../..')

test('review archive verifies pinned manifest and every output', async () => {
  const { verifyReviewArchive } = await import('../../../../coach/src/knowledge/validate-data.mjs')
  const output = 'synthetic review output'
  const manifest = JSON.stringify({ outputs: { 'rows.jsonl': hash(output) } })
  const files = { 'manifest.json': manifest, 'rows.jsonl': output }
  const read = (name) => {
    if (!(name in files)) throw Error(`Missing ${name}`)
    return files[name]
  }
  assert.deepEqual(verifyReviewArchive(read, hash(manifest)).errors, [])
  files['rows.jsonl'] = 'tampered'
  assert.deepEqual(verifyReviewArchive(read, hash(manifest)).errors, ['Review file changed: rows.jsonl'])
  delete files['rows.jsonl']
  assert.throws(() => verifyReviewArchive(read, hash(manifest)), /Missing rows/)
  files['rows.jsonl'] = output
  files['manifest.json'] = JSON.stringify({ outputs: { 'rows.jsonl': hash(output), other: hash('x') } })
  files.other = 'x'
  assert.deepEqual(verifyReviewArchive(read, hash(manifest)).errors, ['Untrusted review manifest'])
})

test('development and release gates fail closed without evidence', () => {
  const run = (purpose) => spawnSync(process.execPath, ['coach/scripts/gate.mjs', purpose], {
    cwd: root, encoding: 'utf8', env: { ...process.env, COACH_EVIDENCE_ROOT: path.join(root, 'missing-evidence') },
  })
  assert.notEqual(run('development').status, 0)
  assert.notEqual(run('release').status, 0)
})


test('Expo config works without external evidence', () => {
  const result = spawnSync(process.execPath, [require.resolve('expo/bin/cli'), 'config', '--json'], {
    cwd: path.join(root, 'apps/client'),
    encoding: 'utf8',
    env: { ...process.env, EAS_BUILD: '1', COACH_EVIDENCE_ROOT: path.join(root, 'missing-evidence') },
  })
  assert.equal(result.status, 0, result.stderr)
})

test('local gate rejects tampered shipped data without external evidence', () => {
  const copy = mkdtempSync(path.join(tmpdir(), 'coach-local-'))
  try {
    for (const dir of ['coach/src', 'coach/data', 'apps/client/lib/data', 'coach/scripts']) {
      mkdirSync(path.dirname(path.join(copy, dir)), { recursive: true })
      cpSync(path.join(root, dir), path.join(copy, dir), { recursive: true })
    }
    appendFileSync(path.join(copy, 'coach/data/authoring-manifest.json'), ' ')
    const result = spawnSync(process.execPath, ['coach/scripts/gate.mjs', 'local'], {
      cwd: copy, encoding: 'utf8', env: { ...process.env, COACH_EVIDENCE_ROOT: path.join(copy, 'missing') },
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /Authoring manifest changed/)
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
})

test('local gate rejects development metadata reachable from the history repository', () => {
  const copy = mkdtempSync(path.join(tmpdir(), 'coach-graph-'))
  try {
    for (const dir of ['coach/src', 'coach/data', 'apps/client/lib', 'coach/scripts']) {
      mkdirSync(path.dirname(path.join(copy, dir)), { recursive: true })
      cpSync(path.join(root, dir), path.join(copy, dir), { recursive: true })
    }
    appendFileSync(path.join(copy, 'apps/client/lib/repositories/CoachHistoryRepository.ts'), "\nimport '../../../../coach/src/historyQuery'\n")
    const result = spawnSync(process.execPath, ['coach/scripts/gate.mjs', 'local'], {
      cwd: copy, encoding: 'utf8', env: { ...process.env, COACH_EVIDENCE_ROOT: path.join(copy, 'missing') },
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /Quarantined coach data reachable from the history repository: coach\/data\/exercise-planning-metadata\.json/)
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
})
